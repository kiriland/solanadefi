import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import {
  createMint,
  getOrCreateAssociatedTokenAccount,
  mintTo
} from "@solana/spl-token";
import {
  PublicKey,
  Keypair,
  Connection
} from "@solana/web3.js";
import { getAnchorDefiIdl } from "@my-app/anchor-client";
import fs from "fs";
import { execSync } from "child_process";

const PYTH_PRICE_FEEDS: Record<string, string> = {
  USDT: "HT2PLQBcG5EiCcNSaMHAjSgd9F98ecpATbk4Sk5oYuM",
  USDC: "Dpw1EAVrSB1ibxiDQyTAW6Zip3J4Btk2x4SgApQCeFbX",
  bSOL: "5cN76Xm2Dtx9MnrQqBDeZZRsWruTTcw37UruznAdSvvE",
  Bonk: "DBE3N8uNjhKPRHfANdwGvCZghWXyLPdqdSbEW2XFwBiX",
};

const FALLBACK_PRICES_USD: Record<string, number> = {
  USDT: 1,
  USDC: 1,
  bSOL: 150,
  Bonk: 0.00002,
};

async function main() {
  const TARGET_WALLET = new PublicKey("9z1eK9Jx81LRFkpLERHfFqz9EA3rneHBECZURBk2ngxm");
  console.log(`\n🚀 Starting Local DeFi Automation...`);
  console.log(`🎯 Target Wallet: ${TARGET_WALLET.toBase58()}`);

  const connection = new Connection("http://127.0.0.1:8899", "confirmed");
  const secretKey = JSON.parse(fs.readFileSync("./my-keypair.json", "utf-8"));
  const wallet = Keypair.fromSecretKey(new Uint8Array(secretKey));

  // 1. Airdrop SOL to the deployer wallet (needed after validator --reset)
  console.log("\n💰 Step 1: Funding wallets with SOL...");
  try {
    const signature = await connection.requestAirdrop(wallet.publicKey, 10 * 10 ** 9);
    await connection.confirmTransaction(signature);
    console.log("   ✅ Airdropped 10 SOL to deployer.");
    
    // Also fund test wallet
    const targetSignature = await connection.requestAirdrop(TARGET_WALLET, 10 * 10 ** 9);
    await connection.confirmTransaction(targetSignature);
    console.log("   ✅ Airdropped 10 SOL to Target Wallet.");
  } catch (e) {
    console.log("   ⚠️ Airdrop failed or not needed (already funded).");
  }

  // 2. Deploy the Program
  console.log("\n📦 Step 2: Deploying Anchor Program to Localnet...");
  try {
    execSync("anchor build -- --features relaxed-oracle-staleness", { stdio: "inherit" });
    execSync("anchor deploy --provider.cluster localnet", { stdio: "inherit" });
  } catch (e) {
    console.error("❌ Deployment failed. Make sure solana-test-validator is running.");
    process.exit(1);
  }

  // 3. Setup Anchor Provider
  const provider = new anchor.AnchorProvider(connection, new anchor.Wallet(wallet), {
      commitment: "confirmed",
  });
  anchor.setProvider(provider);

  const program = new Program(getAnchorDefiIdl(), provider);
  const assets = ["USDT", "USDC", "bSOL", "Bonk"];
  const deployedAssets: any = {};

  // 3. Asset Setup Loop
  for (const symbol of assets) {
    console.log(`\n🛠️  Setting up ${symbol}...`);

    // Create Mint
    const mint = await createMint(
      connection,
      wallet,
      wallet.publicKey,
      wallet.publicKey,
      6
    );
    console.log(`   ✅ Mint created: ${mint.toBase58()}`);

    // Fund Target Wallet
    const userAta = await getOrCreateAssociatedTokenAccount(
      connection,
      wallet,
      mint,
      TARGET_WALLET
    );
    await mintTo(
      connection,
      wallet,
      mint,
      userAta.address,
      wallet,
      1_000 * 10 ** 6 // 1,000 tokens
    );
    console.log(`   ✅ Funded 1,000 tokens.`);

    // Initialize Reserve
    const [reservePda] = PublicKey.findProgramAddressSync(
      [Buffer.from("reserve"), mint.toBuffer()],
      program.programId
    );
    const vaultKeypair = Keypair.generate();

    try {
      await program.methods
        .initialize(new PublicKey(PYTH_PRICE_FEEDS[symbol]))
        .accounts({
          authority: wallet.publicKey,
          liquidityMint: mint,
          reserve: reservePda,
          vault: vaultKeypair.publicKey,
          tokenProgram: anchor.utils.token.TOKEN_PROGRAM_ID,
          systemProgram: anchor.web3.SystemProgram.programId,
        } as any)
        .signers([vaultKeypair])
        .rpc();

      console.log(`   ✅ Reserve initialized: ${reservePda.toBase58()}`);

      deployedAssets[symbol] = {
        mint: mint.toBase58(),
        reserve: reservePda.toBase58(),
        decimals: 6,
        priceFeedAccount: PYTH_PRICE_FEEDS[symbol],
        fallbackPriceUsd: FALLBACK_PRICES_USD[symbol],
      };
    } catch (e) {
      console.error(`   ❌ Initialization failed for ${symbol}`, e);
    }
  }

  // 4. Save Config
  const configTargets = [
    "../web/src/config/defi-local.json",
    "../../packages/anchor-client/src/defi-local.json",
  ];

  for (const configPath of configTargets) {
    const configDir = configPath.split("/").slice(0, -1).join("/");
    if (!fs.existsSync(configDir)) {
      fs.mkdirSync(configDir, { recursive: true });
    }
    fs.writeFileSync(configPath, JSON.stringify(deployedAssets, null, 2));
  }

  console.log(
    `\n✨ Automation complete! Configuration saved to ${configTargets.join(" and ")}\n`
  );
}

main().catch(console.error);
