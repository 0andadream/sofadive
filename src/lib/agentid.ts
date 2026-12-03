import type { Address, PublicClient } from "viem";
import { AGENT_ID_REGISTRY } from "./addresses";

export const agentIdAbi = [
  { type: "function", name: "handleOf", stateMutability: "view", inputs: [{ name: "owner", type: "address" }], outputs: [{ type: "string" }] },
  { type: "function", name: "ownerOfHandle", stateMutability: "view", inputs: [{ name: "handle", type: "string" }], outputs: [{ type: "address" }] },
] as const;

/** Normalise what a person types: strip a trailing `.ai`, an `@`, whitespace and zero-width chars, lowercase. */
export function normalizeHandle(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .trim()
    .replace(/^@/, "")
    .replace(/\.ai$/i, "")
    .toLowerCase();
}

export const isPlausibleHandle = (h: string) => /^[a-z0-9_-]{1,64}$/.test(h);

export async function handleOf(client: PublicClient, who: Address): Promise<string> {
  return client.readContract({ address: AGENT_ID_REGISTRY, abi: agentIdAbi, functionName: "handleOf", args: [who] });
}

/** Existence check only. Sofadive never shows the address behind someone else's handle. */
export async function handleExists(client: PublicClient, handle: string): Promise<boolean> {
  const owner = await client.readContract({ address: AGENT_ID_REGISTRY, abi: agentIdAbi, functionName: "ownerOfHandle", args: [handle] });
  return owner !== "0x0000000000000000000000000000000000000000";
}
