import { encodeFunctionData, formatUnits, getAddress, type Address, type PublicClient } from "viem";
import { NATIVE, PANCAKE, ROUTER_ADDRESS_THIS, USDT, WBNB } from "../addresses";
import { erc20Abi, smartRouterAbi, v2RouterAbi } from "../abis";
import type { PreparedTx } from "../txs";
import type { DustItem, DustPlan, Holding } from "./types";

export const DEFAULT_DUST_MAX_USD = 10;
export const DEFAULT_SLIPPAGE_BPS = 300;
const MIN_USD = 0.02;

/** Candidates: small balances with a real price, not the target itself, not flagged risky. */
export function dustCandidates(holdings: Holding[], maxUsd = DEFAULT_DUST_MAX_USD): Holding[] {
  const skip = new Set([NATIVE, USDT.toLowerCase()]);
  return holdings.filter((h) => !skip.has(h.address) && h.valueUsd >= MIN_USD && h.valueUsd <= maxUsd && h.riskLevel < 3).slice(0, 25);
}

/** Quotes each candidate on PancakeSwap v2 (direct and via WBNB / USDT) and keeps the better route. */
export async function quoteDust(client: PublicClient, items: Holding[], target: "USDT" | "BNB", bnbPrice: number): Promise<DustItem[]> {
  const out = target === "USDT" ? USDT : WBNB;
  const mid = target === "USDT" ? WBNB : USDT;
  const routes = items.flatMap((h) => {
    const t = getAddress(h.address);
    const r: Address[][] = [];
    if (t.toLowerCase() !== out.toLowerCase()) r.push([t, out]);
    if (t.toLowerCase() !== mid.toLowerCase() && t.toLowerCase() !== out.toLowerCase()) r.push([t, mid, out]);
    return r.map((path) => ({ h, path }));
  });
  const res = await client.multicall({
    contracts: routes.map(({ h, path }) => ({ address: PANCAKE.v2Router, abi: v2RouterAbi, functionName: "getAmountsOut" as const, args: [BigInt(h.raw), path] as const })),
    allowFailure: true,
  });
  const best = new Map<string, { path: Address[]; out: bigint }>();
  routes.forEach(({ h, path }, i) => {
    const r = res[i];
    if (r.status !== "success") return;
    const amounts = r.result as readonly bigint[];
    const o = amounts[amounts.length - 1];
    const cur = best.get(h.address);
    if (!cur || o > cur.out) best.set(h.address, { path, out: o });
  });
  const outPrice = target === "USDT" ? 1 : bnbPrice;
  return items.map((h) => {
    const b = best.get(h.address);
    if (!b || b.out === 0n)
      return { token: h.address, symbol: h.symbol, qty: h.qty, raw: h.raw, valueUsd: h.valueUsd, path: [], quoteOut: "0", quoteOutHuman: 0, impactPct: 100, ok: false, reason: "No PancakeSwap v2 route" };
    const human = Number(formatUnits(b.out, 18));
    const quotedUsd = human * outPrice;
    const impactPct = h.valueUsd > 0 ? Math.max(0, (1 - quotedUsd / h.valueUsd) * 100) : 0;
    const ok = impactPct < 25;
    return {
      token: h.address,
      symbol: h.symbol,
      qty: h.qty,
      raw: h.raw,
      valueUsd: h.valueUsd,
      path: b.path.map((p) => p.toLowerCase()),
      quoteOut: b.out.toString(),
      quoteOutHuman: human,
      impactPct,
      ok,
      reason: ok ? undefined : `Quote is ${impactPct.toFixed(0)}% under market value. Pool too thin, skipped.`,
    };
  });
}

/**
 * The bundle: one exact-amount approval per token (only if the current allowance is short), then ONE
 * PancakeSwap Smart Router multicall that runs every swap with its own minimum-out. BNB as target sends
 * swap output to the router and unwraps once at the end. Tested against mainnet state in contracts/test/DustBundle.fork.t.sol.
 */
export async function buildDustPlan(
  client: PublicClient | null,
  owner: Address,
  items: DustItem[],
  target: "USDT" | "BNB",
  slippageBps = DEFAULT_SLIPPAGE_BPS,
  deadlineSec = Math.floor(Date.now() / 1000) + 20 * 60,
): Promise<DustPlan> {
  const chosen = items.filter((i) => i.ok);
  const keep = (x: bigint) => (x * BigInt(10_000 - slippageBps)) / 10_000n;
  let allowances: bigint[] = chosen.map(() => 0n);
  if (client && chosen.length) {
    const r = await client.multicall({
      contracts: chosen.map((i) => ({ address: getAddress(i.token), abi: erc20Abi, functionName: "allowance" as const, args: [owner, PANCAKE.smartRouter] as const })),
      allowFailure: true,
    });
    allowances = r.map((x) => (x.status === "success" ? (x.result as bigint) : 0n));
  }
  const txs: PreparedTx[] = [];
  chosen.forEach((i, k) => {
    if (allowances[k] >= BigInt(i.raw)) return;
    txs.push({
      id: `dust-approve-${i.token}`,
      kind: "approve",
      label: `Approve exactly ${i.qty.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${i.symbol} to PancakeSwap Smart Router`,
      to: getAddress(i.token),
      data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [PANCAKE.smartRouter, BigInt(i.raw)] }),
      value: "0",
      note: "Exact amount, not unlimited. The swap uses all of it.",
    });
  });
  const totalQuote = chosen.reduce((s, i) => s + BigInt(i.quoteOut), 0n);
  const minTotal = keep(totalQuote);
  if (chosen.length) {
    const calls =
      target === "USDT"
        ? chosen.map((i) =>
            encodeFunctionData({ abi: smartRouterAbi, functionName: "swapExactTokensForTokens", args: [BigInt(i.raw), keep(BigInt(i.quoteOut)), i.path.map((p) => getAddress(p)), owner] }),
          )
        : [
            ...chosen.map((i) =>
              encodeFunctionData({ abi: smartRouterAbi, functionName: "swapExactTokensForTokens", args: [BigInt(i.raw), 0n, i.path.map((p) => getAddress(p)), ROUTER_ADDRESS_THIS] }),
            ),
            encodeFunctionData({ abi: smartRouterAbi, functionName: "unwrapWETH9", args: [minTotal, owner] }),
          ];
    txs.push({
      id: "dust-swap",
      kind: "swap",
      label: `Swap ${chosen.length} small balance${chosen.length === 1 ? "" : "s"} to ${target} in one PancakeSwap transaction`,
      to: PANCAKE.smartRouter,
      data: encodeFunctionData({ abi: smartRouterAbi, functionName: "multicall", args: [BigInt(deadlineSec), calls] }),
      value: "0",
      note: `Reverts unless you receive at least ${Number(formatUnits(minTotal, 18)).toPrecision(5)} ${target} (${(slippageBps / 100).toFixed(1)}% slippage). Valid 20 minutes.`,
    });
  }
  return {
    target,
    slippageBps,
    items,
    totalIn: chosen.reduce((s, i) => s + i.valueUsd, 0),
    totalQuote: Number(formatUnits(totalQuote, 18)),
    minOut: Number(formatUnits(minTotal, 18)),
    txs,
  };
}
