import defiLocal from "./defi-local.json";

export interface AssetConfig {
  mint: string;
  reserve: string;
  decimals: number;
  priceFeedAccount: string;
  fallbackPriceUsd?: number;
}

export type SupportedAsset = keyof typeof defiLocal;
export type DeFiConfig = Record<SupportedAsset, AssetConfig>;

export const MAX_LTV_RATIO = 0.5;

export function getDeFiConfig(): DeFiConfig {
  return defiLocal as DeFiConfig;
}

export function getSupportedAssets(): SupportedAsset[] {
  return Object.keys(defiLocal) as SupportedAsset[];
}
