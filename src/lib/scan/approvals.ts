import { encodeFunctionData, formatUnits, getAddress, type Address, type PublicClient } from "viem";
import { CORE_TOKENS, KNOWN_SPENDERS, NATIVE } from "../addresses";
import { erc20Abi } from "../abis";
import type { Approval, Holding } from "./types";

const UNLIMITED = 2n ** 128n;

export function revokeTx(token: string, tokenSymbol: string, spender: string, spenderName: string) {
  return {
    id: `revoke-${token}-${spender}`,
    kind: "revoke" as const,
    label: `Revoke ${tokenSymbol} approval for ${spenderName}`,
    to: getAddress(token),
    data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [getAddress(spender), 0n] }),
    value: "0",
    note: "Sets this spender's allowance to 0. Nothing else changes.",
  };
}

/**
 * Risk score, 0-100. It goes up for an unknown or launchpad spender, for an unlimited amount, for a spender
 * with no contract code (an approval to a plain wallet is almost always a drainer), and with the dollar value at risk.
 */
export function scoreApproval(a: { trust: "known" | "venus" | "launchpad" | "unknown"; unlimited: boolean; exposureUsd: number; isEoa: boolean; agentRisk?: string | null }) {
  const reasons: string[] = [];
  let risk = a.trust === "unknown" ? 40 : a.trust === "launchpad" ? 22 : 8;
  if (a.trust === "unknown") reasons.push("Spender isn't on Sofadive's list of known BNB Chain protocols");
  if (a.trust === "launchpad") reasons.push("Launchpad contract. Fine while you trade there, worth revoking after");
  if (a.isEoa) {
    risk += 40;
    reasons.push("Spender is a plain wallet, not a contract");
  }
  if (a.unlimited) {
    risk += 28;
    reasons.push("Unlimited amount");
  }
  if (a.exposureUsd > 1000) risk += 20;
  else if (a.exposureUsd > 100) risk += 12;
  else if (a.exposureUsd > 5) risk += 6;
  if (a.exposureUsd > 0.01) reasons.push(`$${a.exposureUsd.toFixed(2)} of your balance is reachable`);
  if (a.agentRisk === "high") {
    risk = Math.max(risk, 75);
    reasons.push("Binance Wallet flags this spender as high risk");
  }
  risk = Math.min(100, risk);
  const level: Approval["level"] = risk >= 65 ? "high" : risk >= 38 ? "medium" : "low";
  return { risk, level, reasons };
}

/** Reads live allowances on the wallet's tokens for every well-known BNB Chain spender. */
export async function scanApprovals(client: PublicClient, owner: Address, holdings: Holding[]): Promise<Approval[]> {
  const tokens = new Map<string, { symbol: string; decimals: number; price: number; balance: bigint }>();
  for (const c of CORE_TOKENS) tokens.set(c.address.toLowerCase(), { symbol: c.symbol, decimals: c.decimals, price: 0, balance: 0n });
  for (const h of holdings.filter((h) => h.address !== NATIVE).slice(0, 80))
    tokens.set(h.address, { symbol: h.symbol, decimals: h.decimals, price: h.price, balance: BigInt(h.raw || "0") });
  for (const [k, v] of tokens) {
    const h = holdings.find((x) => x.address === k);
    if (h) Object.assign(v, { price: h.price, balance: BigInt(h.raw || "0") });
  }

  const spenders = Object.keys(KNOWN_SPENDERS);
  const pairs: [string, string][] = [];
  for (const t of tokens.keys()) for (const s of spenders) pairs.push([t, s]);
  const res = await client.multicall({
    contracts: pairs.map(([t, s]) => ({ address: t as Address, abi: erc20Abi, functionName: "allowance" as const, args: [owner, s as Address] as const })),
    allowFailure: true,
  });

  const out: Approval[] = [];
  pairs.forEach(([t, s], i) => {
    const r = res[i];
    if (r.status !== "success") return;
    const allowance = r.result as bigint;
    if (allowance === 0n) return;
    const tk = tokens.get(t)!;
    const info = KNOWN_SPENDERS[s];
    const unlimited = allowance >= UNLIMITED;
    const reach = allowance < tk.balance ? allowance : tk.balance;
    const exposureUsd = Number(formatUnits(reach, tk.decimals)) * tk.price;
    const { risk, level, reasons } = scoreApproval({ trust: info.trust, unlimited, exposureUsd, isEoa: false });
    out.push({
      token: t,
      tokenSymbol: tk.symbol,
      spender: s,
      spenderName: info.name,
      unlimited,
      allowance: allowance.toString(),
      allowanceHuman: unlimited ? "Unlimited" : Number(formatUnits(allowance, tk.decimals)).toLocaleString("en-US", { maximumFractionDigits: 4 }),
      exposureUsd,
      risk,
      level,
      reasons,
      source: "onchain",
      tx: revokeTx(t, tk.symbol, s, info.name),
    });
  });
  return out.sort((a, b) => b.risk - a.risk);
}

/** Parse the JSON an Agentic Wallet prints for `baw approvals list --binanceChainId 56 --json`. It catches spenders no allowlist can. */
export function parseAgentApprovals(text: string, holdings: Holding[]): Approval[] {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return [];
  }
  const list = ((j as { data?: { list?: unknown[] } })?.data?.list ?? []) as {
    tokenSymbol: string;
    tokenContract: string;
    tokenDecimals: number;
    spender: string;
    spenderName?: string;
    amount: string;
    riskyLevel?: string;
    binanceChainId?: string;
    type?: string;
  }[];
  return list
    .filter((a) => (a.binanceChainId ?? "56") === "56" && a.type !== "permit2" && /^0x[0-9a-fA-F]{40}$/.test(a.spender) && /^0x[0-9a-fA-F]{40}$/.test(a.tokenContract))
    .map((a) => {
      const token = a.tokenContract.toLowerCase();
      const spender = a.spender.toLowerCase();
      const known = KNOWN_SPENDERS[spender];
      const h = holdings.find((x) => x.address === token);
      const unlimited = a.amount === "unlimited";
      const amt = unlimited ? Infinity : Number(a.amount);
      const exposureUsd = h ? Math.min(amt, h.qty) * h.price : 0;
      const { risk, level, reasons } = scoreApproval({ trust: known?.trust ?? "unknown", unlimited, exposureUsd, isEoa: false, agentRisk: a.riskyLevel });
      const spenderName = known?.name ?? a.spenderName ?? `${spender.slice(0, 6)}…${spender.slice(-4)}`;
      return {
        token,
        tokenSymbol: a.tokenSymbol,
        spender,
        spenderName,
        unlimited,
        allowance: unlimited ? "unlimited" : a.amount,
        allowanceHuman: unlimited ? "Unlimited" : a.amount,
        exposureUsd,
        risk,
        level,
        reasons,
        source: "agent" as const,
        tx: revokeTx(token, a.tokenSymbol, spender, spenderName),
      };
    });
}

/** Re-score unknown spenders: an approval to an address with no code gets the drainer penalty. */
export async function markEoaSpenders(client: PublicClient, approvals: Approval[]): Promise<Approval[]> {
  const unknown = [...new Set(approvals.filter((a) => !KNOWN_SPENDERS[a.spender]).map((a) => a.spender))];
  const codes = await Promise.all(unknown.map((s) => client.getCode({ address: s as Address }).catch(() => "0x")));
  const eoa = new Set(unknown.filter((_, i) => !codes[i] || codes[i] === "0x"));
  return approvals.map((a) => {
    if (!eoa.has(a.spender)) return a;
    const { risk, level, reasons } = scoreApproval({ trust: "unknown", unlimited: a.unlimited, exposureUsd: a.exposureUsd, isEoa: true });
    return { ...a, risk, level, reasons };
  });
}
