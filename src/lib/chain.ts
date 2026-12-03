import { createPublicClient, fallback, http, type PublicClient } from "viem";
import { bsc } from "viem/chains";

/** Public BNB Chain RPCs, tried in order. Pocket is an archive node (used for wallet-age lookups). */
export const BSC_RPCS = [
  process.env.BSC_RPC_URL,
  "https://bsc-dataseed.bnbchain.org",
  "https://bsc-rpc.publicnode.com",
  "https://bsc-dataseed1.defibit.io",
  "https://bsc.api.pocket.network",
].filter(Boolean) as string[];

export const ARCHIVE_RPC = process.env.BSC_ARCHIVE_RPC_URL || "https://bsc.api.pocket.network";

let _client: PublicClient | null = null;
export function bscClient(): PublicClient {
  if (!_client) {
    _client = createPublicClient({
      chain: bsc,
      transport: fallback(BSC_RPCS.map((u) => http(u, { timeout: 12_000, retryCount: 1 }))),
      batch: { multicall: { batchSize: 1024 * 64, wait: 16 } },
    }) as PublicClient;
  }
  return _client;
}

let _archive: PublicClient | null = null;
export function archiveClient(): PublicClient {
  if (!_archive) _archive = createPublicClient({ chain: bsc, transport: http(ARCHIVE_RPC, { timeout: 15_000, retryCount: 2 }) }) as PublicClient;
  return _archive;
}
