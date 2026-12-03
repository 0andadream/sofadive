import type { Address, PublicClient } from "viem";
import { CORE_TOKENS, NATIVE } from "../addresses";
import type { Approval, Holding, Mirror } from "./types";

const STABLES = new Set(["usdt", "usdc", "busd", "fdusd", "usd1", "dai", "tusd", "usde"]);
const BLUE = new Set([...CORE_TOKENS.map((c) => c.address.toLowerCase()), NATIVE]);

/** First block where the wallet had sent a transaction (binary search on nonce over an archive node). */
async function firstActiveBlock(archive: PublicClient, address: Address, latest: bigint): Promise<bigint | null> {
  const now = await archive.getTransactionCount({ address, blockNumber: latest }).catch(() => 0);
  if (!now) return null;
  let lo = 0n;
  let hi = latest;
  for (let i = 0; i < 40 && hi - lo > 1n; i++) {
    const mid = (lo + hi) / 2n;
    const n = await archive.getTransactionCount({ address, blockNumber: mid }).catch(() => -1);
    if (n < 0) return null;
    if (n > 0) hi = mid;
    else lo = mid;
  }
  return hi;
}

async function agentIdClaimBlock(handle: string): Promise<bigint | null> {
  if (!handle) return null;
  try {
    const r = await fetch(`https://agentid.prd.space.id/v1/handles/${encodeURIComponent(handle)}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const j = await r.json();
    return j.blockNumber ? BigInt(j.blockNumber) : null;
  } catch {
    return null;
  }
}

type TxHistoryRow = { txType?: string; txTime?: string; txHashList?: { networkFee?: { feeValue?: string; feeTokenDecimals?: number }; instructions?: { send?: { tokenInfo?: { symbol?: string } }[]; receive?: { tokenInfo?: { symbol?: string } }[] } }[] };

/** Parse `baw wallet tx-history --binanceChainId 56 --size 100 --json` pasted by an Agentic Wallet user. */
export function parseAgentHistory(text: string): Mirror["history"] | undefined {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return undefined;
  }
  const rows = ((j as { data?: { transactions?: TxHistoryRow[] } })?.data?.transactions ?? []) as TxHistoryRow[];
  if (!rows.length) return undefined;
  const hours = new Array(24).fill(0);
  const tokens = new Map<string, number>();
  let trades = 0,
    sends = 0,
    receives = 0,
    fees = 0;
  for (const r of rows) {
    const t = (r.txType ?? "").toLowerCase();
    if (t.includes("swap") || t.includes("trade") || t.includes("order")) trades++;
    else if (t.includes("receive")) receives++;
    else if (t.includes("send") || t.includes("transfer")) sends++;
    if (r.txTime) {
      const d = new Date(r.txTime);
      if (!Number.isNaN(d.getTime())) hours[(d.getUTCHours() + 1) % 24]++; // WAT
    }
    for (const leg of r.txHashList ?? []) {
      const f = leg.networkFee;
      if (f?.feeValue) fees += Number(f.feeValue) / 10 ** (f.feeTokenDecimals ?? 18);
      for (const s of [...(leg.instructions?.send ?? []), ...(leg.instructions?.receive ?? [])]) {
        const sym = s.tokenInfo?.symbol;
        if (sym) tokens.set(sym, (tokens.get(sym) ?? 0) + 1);
      }
    }
  }
  const maxH = Math.max(...hours);
  return {
    trades,
    sends,
    receives,
    favoriteHourWat: maxH > 0 ? hours.indexOf(maxH) : null,
    topTokens: [...tokens.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]),
    feesBnb: fees,
  };
}

function archetype(m: Omit<Mirror, "archetype" | "tagline" | "traits">): { archetype: string; tagline: string } {
  if (m.holdings <= 1 && m.portfolioUsd < 1) return { archetype: "Fresh Cushion", tagline: "A brand-new sofa. Nothing lost down the sides yet." };
  if (m.received > m.bought && m.received >= 5) return { archetype: "Airdrop Magnet", tagline: "Stuff keeps landing in your sofa. Most of it you never asked for." };
  if (m.memeShare > 0.6) return { archetype: "Meme Diver", tagline: "You dive for the shiny ones and live with the splinters." };
  if (m.stableShare > 0.7) return { archetype: "Stable Sitter", tagline: "Feet up, dollars down. The calmest sofa in the room." };
  if (m.dustCount >= 5) return { archetype: "Crumb Collector", tagline: "A dozen tiny bags. Together they're actually something." };
  if (m.topBag && m.topBag.share > 0.75) return { archetype: "One-Cushion Loyalist", tagline: "One bag, all in, no regrets." };
  return { archetype: "Balanced Lounger", tagline: "A bit of everything, nothing on fire." };
}

export async function buildMirror(
  client: PublicClient,
  archive: PublicClient,
  address: Address,
  handle: string,
  holdings: Holding[],
  approvals: Approval[],
  dustCount: number,
  historyText?: string,
): Promise<Mirror> {
  const latest = await client.getBlockNumber();
  const [txCount, first, claimBlock] = await Promise.all([
    client.getTransactionCount({ address }).catch(() => 0),
    firstActiveBlock(archive, address, latest).catch(() => null),
    agentIdClaimBlock(handle),
  ]);
  const tsOf = async (b: bigint | null) => (b ? Number((await archive.getBlock({ blockNumber: b }).catch(() => null))?.timestamp ?? 0) * 1000 || null : null);
  const [firstTs, claimTs] = await Promise.all([tsOf(first), tsOf(claimBlock)]);

  const total = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const stable = holdings.filter((h) => STABLES.has(h.symbol.toLowerCase())).reduce((s, h) => s + h.valueUsd, 0);
  const meme = holdings.filter((h) => !BLUE.has(h.address) && !STABLES.has(h.symbol.toLowerCase())).reduce((s, h) => s + h.valueUsd, 0);
  const top = holdings[0];
  const change = total > 0 ? holdings.reduce((s, h) => s + h.valueUsd * h.change24h, 0) / total : 0;
  const base = {
    handle,
    walletAgeDays: firstTs ? Math.max(0, Math.floor((Date.now() - firstTs) / 86_400_000)) : null,
    firstSeen: firstTs ? new Date(firstTs).toISOString() : null,
    agentIdClaimed: claimTs ? new Date(claimTs).toISOString() : null,
    txCount,
    holdings: holdings.length,
    bought: holdings.filter((h) => h.bought).length,
    received: holdings.filter((h) => !h.bought).length,
    portfolioUsd: total,
    topBag: top && total > 0 ? { symbol: top.symbol, share: top.valueUsd / total } : null,
    stableShare: total > 0 ? stable / total : 0,
    memeShare: total > 0 ? meme / total : 0,
    change24hPct: change,
    dustCount,
    unlimitedApprovals: approvals.filter((a) => a.unlimited).length,
    history: historyText ? parseAgentHistory(historyText) : undefined,
  };
  const traits: string[] = [];
  if (base.walletAgeDays !== null) traits.push(base.walletAgeDays < 60 ? `${base.walletAgeDays}-day-old wallet` : `${Math.round(base.walletAgeDays / 30)} months on-chain`);
  traits.push(`${txCount} transaction${txCount === 1 ? "" : "s"} sent`);
  if (base.unlimitedApprovals) traits.push(`${base.unlimitedApprovals} unlimited approval${base.unlimitedApprovals === 1 ? "" : "s"} left open`);
  else traits.push("No unlimited approvals left open");
  if (base.received) traits.push(`${base.received} token${base.received === 1 ? "" : "s"} arrived uninvited`);
  if (base.history?.favoriteHourWat != null) traits.push(`Most active around ${String(base.history.favoriteHourWat).padStart(2, "0")}:00 WAT`);
  if (base.history?.trades) traits.push(`${base.history.trades} swaps in your recent history`);
  return { ...base, ...archetype(base), traits };
}
