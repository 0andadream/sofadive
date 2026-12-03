import type { Address, Hex } from "viem";

/** A transaction Sofadive has prepared. The user always signs it themselves, in their own wallet. */
export type PreparedTx = {
  id: string;
  kind: "claim" | "revoke" | "approve" | "swap" | "gift";
  label: string;
  to: Address;
  data: Hex;
  value: string; // wei, decimal string (JSON-safe)
  note?: string;
};

/**
 * The Agentic Wallet route. `baw contract-call preview` simulates the call and shows risks; the user reads it
 * and only then asks their agent to run `execute`. Sofadive never runs or skips either step for them.
 */
export function bawPreviewCommand(from: Address, tx: PreparedTx): string {
  return `baw contract-call preview --binanceChainId 56 --from ${from} --to ${tx.to} --value ${tx.value} --inputData ${tx.data} --json`;
}

export function bawAgentPrompt(from: Address, txs: PreparedTx[]): string {
  const steps = txs
    .map((t, i) => `${i + 1}. ${t.label}\n   ${bawPreviewCommand(from, t)}`)
    .join("\n");
  return [
    `Sofadive prepared ${txs.length} transaction${txs.length === 1 ? "" : "s"} for my Agentic Wallet ${from} on BNB Chain (56).`,
    `For each one, in order: run the preview, show me the parsed transaction, balance changes, allowance changes and every risk item, then wait.`,
    `Only run \`baw contract-call execute --requestId <id> --json\` after I reply "confirm" for that step. Never batch confirmations, never skip a preview, and stop if any preview fails or is intercepted.`,
    ``,
    steps,
  ].join("\n");
}

export const jsonSafe = <T,>(v: T): T =>
  JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x)));
