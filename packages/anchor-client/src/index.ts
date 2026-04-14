import { PublicKey } from "@solana/web3.js";
import AnchorDefiIDL from "./anchor_defi.json";
import type { AnchorDefi } from "./anchor_defi";

export const ANCHOR_DEFI_PROGRAM_ID = new PublicKey(
  "4ac38Ty8FdWQC9DPx6abgSiQgUGNxgQ8dDdhGpk49vc6"
);

export const getAnchorDefiIdl = () => AnchorDefiIDL as AnchorDefi;

export type { AnchorDefi };
export * from "./defiConfig";
export * from "./oracle";
