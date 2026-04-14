import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_SERVER_URL: z.url().default("http://localhost:3000"),
    VITE_SOLANA_RPC_URL: z.url().default("http://127.0.0.1:8899"),
  },
  runtimeEnv: (import.meta as any).env,
  emptyStringAsUndefined: true,
});
