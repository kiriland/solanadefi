// @ts-nocheck
import assert from "node:assert/strict";
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { createMint, getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import { Keypair, PublicKey, SystemProgram } from "@solana/web3.js";
import type { AnchorDefi } from "@my-app/anchor-client";
import { getAnchorDefiIdl } from "@my-app/anchor-client";

const PYTH_PRICE_FEEDS = {
  USDT: "HT2PLQBcG5EiCcNSaMHAjSgd9F98ecpATbk4Sk5oYuM",
  USDC: "Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX",
  bSOL: "5cN76Xm2Dtx9MnrQqBDeZZRsWruTTcw37UruznAdSvvE",
  Bonk: "DBE3N8uNjhKPRHfANdwGvCZghWXyLPdqdSbEW2XFwBiX",
} as const;

type AssetSymbol = keyof typeof PYTH_PRICE_FEEDS;

type AssetFixture = {
  symbol: AssetSymbol;
  mint: PublicKey;
  reserve: PublicKey;
  vault: PublicKey;
  priceFeed: PublicKey;
  userAta: PublicKey;
};

describe("anchor_defi cross-reserve borrow", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = new Program<AnchorDefi>(getAnchorDefiIdl(), provider);
  const connection = provider.connection;

  let borrower: Keypair;
  let assets: Record<AssetSymbol, AssetFixture>;

  before(async function () {
    for (const address of Object.values(PYTH_PRICE_FEEDS)) {
      const info = await connection.getAccountInfo(new PublicKey(address));
      if (!info) {
        this.skip();
      }
    }
  });

  beforeEach(async () => {
    borrower = Keypair.generate();
    await connection.confirmTransaction(
      await connection.requestAirdrop(borrower.publicKey, 2 * anchor.web3.LAMPORTS_PER_SOL),
      "confirmed"
    );

    assets = {} as Record<AssetSymbol, AssetFixture>;
    for (const symbol of Object.keys(PYTH_PRICE_FEEDS) as AssetSymbol[]) {
      assets[symbol] = await createAsset(symbol, borrower.publicKey);
    }
  });

  it("borrows USDC against bSOL collateral below 50% portfolio LTV", async () => {
    await depositTokens(assets.bSOL, borrower, 2_000_000_000);
    await borrowTokens(assets.USDC, borrower, 20_000_000, [assets.bSOL]);

    const debt = await fetchPosition(assets.USDC.reserve, borrower.publicKey);
    assert.equal(debt.borrowedAmount.toNumber(), 20_000_000);
  });

  it("borrows against combined collateral across reserves", async () => {
    await depositTokens(assets.bSOL, borrower, 1_000_000_000);
    await depositTokens(assets.Bonk, borrower, 500_000_000_000);
    await borrowTokens(assets.USDT, borrower, 10_000_000, [assets.bSOL, assets.Bonk]);

    const debt = await fetchPosition(assets.USDT.reserve, borrower.publicKey);
    assert.equal(debt.borrowedAmount.toNumber(), 10_000_000);
  });

  it("reduces borrow headroom when debt already exists in another reserve", async () => {
    await depositTokens(assets.bSOL, borrower, 2_000_000_000);
    await borrowTokens(assets.USDC, borrower, 10_000_000, [assets.bSOL]);

    await assert.rejects(
      borrowTokens(assets.USDT, borrower, 200_000_000, [assets.bSOL, assets.USDC]),
      /Borrow amount exceeds LTV limit/
    );
  });

  it("rejects missing active reserve triplets", async () => {
    await depositTokens(assets.bSOL, borrower, 1_000_000_000);
    await depositTokens(assets.Bonk, borrower, 100_000_000_000);

    await assert.rejects(
      borrowTokens(assets.USDC, borrower, 5_000_000, [assets.bSOL]),
      /Missing reserve needed to value the portfolio|Invalid remaining accounts/
    );
  });

  it("rejects duplicate reserve triplets", async () => {
    await depositTokens(assets.bSOL, borrower, 1_000_000_000);

    await assert.rejects(
      borrowTokens(assets.USDC, borrower, 5_000_000, [assets.bSOL, assets.bSOL]),
      /Duplicate reserve provided in borrow accounts/
    );
  });

  it("rejects wrong oracle accounts", async () => {
    await depositTokens(assets.bSOL, borrower, 1_000_000_000);

    await assert.rejects(
      borrowTokens(assets.USDC, borrower, 5_000_000, [assets.bSOL], assets.bSOL.priceFeed),
      /Invalid oracle account/
    );
  });

  it("creates a borrow position and tracks the reserve on first borrow", async () => {
    await depositTokens(assets.bSOL, borrower, 2_000_000_000);
    await borrowTokens(assets.USDC, borrower, 10_000_000, [assets.bSOL]);

    const portfolio = await fetchPortfolio(borrower.publicKey);
    const debt = await fetchPosition(assets.USDC.reserve, borrower.publicKey);

    assert.equal(debt.borrowedAmount.toNumber(), 10_000_000);
    assert.ok(portfolio.activeReserves.some((key: PublicKey) => key.equals(assets.USDC.reserve)));
  });

  it("rejects borrow above portfolio LTV", async () => {
    await depositTokens(assets.bSOL, borrower, 500_000_000);

    await assert.rejects(
      borrowTokens(assets.USDC, borrower, 5_000_000_000, [assets.bSOL]),
      /Borrow amount exceeds LTV limit/
    );
  });

  it("allows stale cloned Pyth feeds when deployed with relaxed oracle staleness", async () => {
    await depositTokens(assets.bSOL, borrower, 2_000_000_000);
    await waitForSlotAdvance(30);
    await borrowTokens(assets.USDC, borrower, 10_000_000, [assets.bSOL]);

    const debt = await fetchPosition(assets.USDC.reserve, borrower.publicKey);
    assert.equal(debt.borrowedAmount.toNumber(), 10_000_000);
  });

  async function createAsset(symbol: AssetSymbol, owner: PublicKey): Promise<AssetFixture> {
    const mint = await createMint(connection, provider.wallet.payer, provider.wallet.publicKey, null, 6);
    const [reserve] = PublicKey.findProgramAddressSync(
      [Buffer.from("reserve"), mint.toBuffer()],
      program.programId
    );
    const vault = Keypair.generate();
    const userAta = (
      await getOrCreateAssociatedTokenAccount(connection, provider.wallet.payer, mint, owner)
    ).address;

    await mintTo(connection, provider.wallet.payer, mint, userAta, provider.wallet.payer, 1_000_000_000_000);
    await program.methods
      .initialize(new PublicKey(PYTH_PRICE_FEEDS[symbol]))
      .accounts({
        authority: provider.wallet.publicKey,
        liquidityMint: mint,
        reserve,
        vault: vault.publicKey,
        tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      } as any)
      .signers([vault])
      .rpc();

    const reserveState = await program.account.reserve.fetch(reserve);
    return {
      symbol,
      mint,
      reserve,
      vault: reserveState.vault,
      priceFeed: new PublicKey(PYTH_PRICE_FEEDS[symbol]),
      userAta,
    };
  }

  async function depositTokens(asset: AssetFixture, owner: Keypair, amount: number) {
    await program.methods
      .deposit(new anchor.BN(amount))
      .accounts({
        owner: owner.publicKey,
        reserve: asset.reserve,
        userTokenAccount: asset.userAta,
        reserveVault: asset.vault,
      })
      .signers([owner])
      .rpc();
  }

  async function borrowTokens(
    asset: AssetFixture,
    owner: Keypair,
    amount: number,
    collateralAssets: AssetFixture[],
    borrowPriceFeed: PublicKey = asset.priceFeed
  ) {
    const remainingAccounts = collateralAssets
      .filter((entry) => !entry.reserve.equals(asset.reserve))
      .flatMap((entry) => {
        const [position] = PublicKey.findProgramAddressSync(
          [Buffer.from("position"), entry.reserve.toBuffer(), owner.publicKey.toBuffer()],
          program.programId
        );
        return [
          { pubkey: entry.reserve, isWritable: false, isSigner: false },
          { pubkey: position, isWritable: false, isSigner: false },
          { pubkey: entry.priceFeed, isWritable: false, isSigner: false },
        ];
      });

    return program.methods
      .borrow(new anchor.BN(amount))
      .accounts({
        owner: owner.publicKey,
        borrowReserve: asset.reserve,
        userTokenAccount: asset.userAta,
        reserveVault: asset.vault,
        borrowPriceFeed,
      })
      .remainingAccounts(remainingAccounts)
      .signers([owner])
      .rpc();
  }

  async function fetchPosition(reserve: PublicKey, owner: PublicKey) {
    const [position] = PublicKey.findProgramAddressSync(
      [Buffer.from("position"), reserve.toBuffer(), owner.toBuffer()],
      program.programId
    );
    return program.account.userPosition.fetch(position);
  }

  async function fetchPortfolio(owner: PublicKey) {
    const [portfolio] = PublicKey.findProgramAddressSync(
      [Buffer.from("portfolio"), owner.toBuffer()],
      program.programId
    );
    return program.account.userPortfolio.fetch(portfolio);
  }

  async function waitForSlotAdvance(slots: number) {
    const start = await connection.getSlot("confirmed");
    while ((await connection.getSlot("confirmed")) < start + slots) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
});
