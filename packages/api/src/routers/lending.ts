import {
  getDeFiConfig,
  getSupportedAssets,
  parseOraclePriceData,
} from "@my-app/anchor-client";
import { Connection, PublicKey } from "@solana/web3.js";

import { publicProcedure, router } from "../index.js";

interface ReserveAccount {
  authority: PublicKey;
  liquidityMint: PublicKey;
  vault: PublicKey;
  priceFeed: PublicKey;
  totalDeposits: bigint;
  totalBorrows: bigint;
  decimals: number;
  bump: number;
}

function getRpcEndpoint() {
  return process.env.SOLANA_RPC_URL || "http://127.0.0.1:8899";
}

function toTokenAmount(value: bigint, decimals: number) {
  return Number(value) / 10 ** decimals;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function supplyApyFromUtilization(utilizationRate: number) {
  return clamp(0.018 + utilizationRate * 0.12, 0.01, 0.18);
}

function borrowApyFromUtilization(utilizationRate: number) {
  return clamp(0.035 + utilizationRate * 0.16, 0.02, 0.24);
}

function readPubkey(data: Uint8Array, offset: number) {
  if (offset + 32 > data.length) return null;
  return new PublicKey(data.slice(offset, offset + 32));
}

function readU64(data: Uint8Array, offset: number) {
  if (offset + 8 > data.length) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getBigUint64(offset, true);
}

function parseReserveAccount(data: Uint8Array): ReserveAccount | null {
  if (data.length < 154) return null;

  const authority = readPubkey(data, 8);
  const liquidityMint = readPubkey(data, 40);
  const vault = readPubkey(data, 72);
  const priceFeed = readPubkey(data, 104);
  const totalDeposits = readU64(data, 136);
  const totalBorrows = readU64(data, 144);
  const decimals = data.at(152);
  const bump = data.at(153);

  if (
    !authority ||
    !liquidityMint ||
    !vault ||
    !priceFeed ||
    totalDeposits === null ||
    totalBorrows === null ||
    decimals === undefined ||
    bump === undefined
  ) {
    return null;
  }

  return {
    authority,
    liquidityMint,
    vault,
    priceFeed,
    totalDeposits,
    totalBorrows,
    decimals,
    bump,
  };
}

export interface LendingMarket {
  symbol: string;
  mint: string;
  reserve: string;
  priceFeedAccount: string;
  priceUsd: number | null;
  decimals: number;
  totalDepositsTokens: number;
  totalBorrowsTokens: number;
  liquidityTokens: number;
  totalDepositsUsd: number;
  totalBorrowsUsd: number;
  availableLiquidityUsd: number;
  utilizationRate: number;
  supplyApy: number;
  borrowApy: number;
  isBoosted: boolean;
}

export interface LendingMarketSnapshot {
  rpcEndpoint: string;
  protocol: {
    totalDepositsUsd: number;
    totalBorrowsUsd: number;
    availableLiquidityUsd: number;
    utilizationRate: number;
    marketSentimentLabel: string;
  };
  featuredMarkets: LendingMarket[];
  markets: LendingMarket[];
  updatedAt: string;
}

export const lendingRouter = router({
  marketSnapshot: publicProcedure.query(async (): Promise<LendingMarketSnapshot> => {
    const connection = new Connection(getRpcEndpoint(), "confirmed");
    const config = getDeFiConfig();
    const assets = getSupportedAssets();
    const reserveKeys = assets.map((asset) => new PublicKey(config[asset].reserve));
    const priceKeys = assets.map((asset) => new PublicKey(config[asset].priceFeedAccount));

    const [reserveAccounts, priceAccounts] = await Promise.all([
      connection.getMultipleAccountsInfo(reserveKeys, "confirmed"),
      connection.getMultipleAccountsInfo(priceKeys, "confirmed"),
    ]);

    const markets: LendingMarket[] = assets.map((asset, index) => {
      const assetConfig = config[asset];
      const reserveAccount = reserveAccounts[index];
      const priceAccount = priceAccounts[index];

      const reserve = reserveAccount ? parseReserveAccount(reserveAccount.data) : null;

      let priceUsd: number | null = assetConfig.fallbackPriceUsd ?? null;
      if (priceAccount) {
        priceUsd = parseOraclePriceData(priceAccount.data)?.priceUsd ?? assetConfig.fallbackPriceUsd ?? null;
      }

      const totalDepositsTokens = reserve ? toTokenAmount(reserve.totalDeposits, assetConfig.decimals) : 0;
      const totalBorrowsTokens = reserve ? toTokenAmount(reserve.totalBorrows, assetConfig.decimals) : 0;
      const liquidityTokens = Math.max(totalDepositsTokens - totalBorrowsTokens, 0);
      const utilizationRate = totalDepositsTokens > 0 ? totalBorrowsTokens / totalDepositsTokens : 0;
      const totalDepositsUsd = priceUsd === null ? 0 : totalDepositsTokens * priceUsd;
      const totalBorrowsUsd = priceUsd === null ? 0 : totalBorrowsTokens * priceUsd;
      const availableLiquidityUsd = priceUsd === null ? 0 : liquidityTokens * priceUsd;
      const supplyApy = supplyApyFromUtilization(utilizationRate);
      const borrowApy = borrowApyFromUtilization(utilizationRate);

      const market: LendingMarket = {
        symbol: asset,
        mint: assetConfig.mint,
        reserve: assetConfig.reserve,
        priceFeedAccount: assetConfig.priceFeedAccount,
        priceUsd,
        decimals: assetConfig.decimals,
        totalDepositsTokens,
        totalBorrowsTokens,
        liquidityTokens,
        totalDepositsUsd,
        totalBorrowsUsd,
        availableLiquidityUsd,
        utilizationRate,
        supplyApy,
        borrowApy,
        isBoosted: utilizationRate >= 0.45,
      };

      return market;
    });

    const totalDepositsUsd = markets.reduce((sum: number, market: LendingMarket) => sum + market.totalDepositsUsd, 0);
    const totalBorrowsUsd = markets.reduce((sum: number, market: LendingMarket) => sum + market.totalBorrowsUsd, 0);
    const availableLiquidityUsd = markets.reduce((sum: number, market: LendingMarket) => sum + market.availableLiquidityUsd, 0);
    const utilizationRate = totalDepositsUsd > 0 ? totalBorrowsUsd / totalDepositsUsd : 0;
    const featuredMarkets = [...markets]
      .sort((a, b) => b.supplyApy - a.supplyApy || b.totalDepositsUsd - a.totalDepositsUsd)
      .slice(0, 2);

    return {
      rpcEndpoint: getRpcEndpoint(),
      protocol: {
        totalDepositsUsd,
        totalBorrowsUsd,
        availableLiquidityUsd,
        utilizationRate,
        marketSentimentLabel: utilizationRate >= 0.55 ? "Bullish Activity" : "Balanced Flows",
      },
      featuredMarkets,
      markets,
      updatedAt: new Date().toISOString(),
    };
  }),
});
