import "server-only";
import { decodeEventLog, formatUnits, getAddress, type Address, type Hex } from "viem";
import { bscClient } from "./chain";
import { GIFTS_ADDRESS } from "./config";
import { CORE_TOKENS } from "./addresses";
import { erc20Abi } from "./abis";
import { GiftKind, GiftStatus, giftsAbi, type GiftView } from "./gifts";

const ZERO = "0x0000000000000000000000000000000000000000";
const symCache = new Map<string, { symbol: string; decimals: number }>([[ZERO, { symbol: "BNB", decimals: 18 }]]);
for (const t of CORE_TOKENS) symCache.set(t.address.toLowerCase(), { symbol: t.symbol, decimals: t.decimals });

type RawGift = {
  sender: Address; token: Address; amount: bigint; linkSigner: Address; claimer: Address;
  createdAt: bigint; expiresAt: bigint; kind: number; status: number;
  fromHandle: string; toHandle: string; claimerHandle: string; message: string;
};

async function tokenMeta(token: string) {
  const k = token.toLowerCase();
  if (symCache.has(k)) return symCache.get(k)!;
  const c = bscClient();
  const [symbol, decimals] = await Promise.all([
    c.readContract({ address: token as Address, abi: erc20Abi, functionName: "symbol" }).catch(() => "TOKEN"),
    c.readContract({ address: token as Address, abi: erc20Abi, functionName: "decimals" }).catch(() => 18),
  ]);
  const m = { symbol: String(symbol), decimals: Number(decimals) };
  symCache.set(k, m);
  return m;
}

async function toView(id: bigint, g: RawGift): Promise<GiftView> {
  const m = await tokenMeta(g.token);
  return {
    id: id.toString(),
    sender: g.sender,
    token: g.token,
    tokenSymbol: m.symbol,
    decimals: m.decimals,
    amount: g.amount.toString(),
    amountHuman: Number(formatUnits(g.amount, m.decimals)),
    linkSigner: g.linkSigner,
    claimer: g.claimer,
    createdAt: Number(g.createdAt) * 1000,
    expiresAt: Number(g.expiresAt) * 1000,
    kind: GiftKind[g.kind] ?? "handle",
    status: GiftStatus[g.status] ?? "none",
    fromHandle: g.fromHandle,
    toHandle: g.toHandle,
    claimerHandle: g.claimerHandle,
    message: g.message,
  };
}

export async function getGift(id: bigint): Promise<GiftView | null> {
  if (!GIFTS_ADDRESS) return null;
  const g = (await bscClient().readContract({ address: GIFTS_ADDRESS, abi: giftsAbi, functionName: "getGift", args: [id] })) as RawGift;
  if (!g || g.status === 0) return null;
  return toView(id, g);
}

/** Public view of a gift: handles, amount, note and status. No wallet addresses. */
export function publicGift(g: GiftView) {
  const rest: Partial<GiftView> = { ...g };
  delete rest.sender;
  delete rest.claimer;
  delete rest.linkSigner;
  return rest;
}

/** Gifts sent by or addressed to this wallet / handle. The contract keeps them in an array, so this needs no log history. */
export async function giftsFor(address: Address, handle: string): Promise<{ sent: GiftView[]; received: GiftView[] }> {
  if (!GIFTS_ADDRESS) return { sent: [], received: [] };
  const c = bscClient();
  const count = (await c.readContract({ address: GIFTS_ADDRESS, abi: giftsAbi, functionName: "giftCount" })) as bigint;
  const n = Number(count > 3000n ? 3000n : count);
  const start = Number(count) - n;
  const ids = Array.from({ length: n }, (_, i) => BigInt(start + i + 1));
  const res = await c.multicall({ contracts: ids.map((id) => ({ address: GIFTS_ADDRESS as Address, abi: giftsAbi, functionName: "getGift", args: [id] })), allowFailure: true });
  const me = address.toLowerCase();
  const sent: GiftView[] = [];
  const received: GiftView[] = [];
  for (let i = 0; i < ids.length; i++) {
    const r = res[i];
    if (r.status !== "success") continue;
    const g = r.result as RawGift;
    const mine = g.sender.toLowerCase() === me;
    const toMe = handle && g.kind === 0 && g.toHandle === handle;
    const claimedByMe = g.claimer.toLowerCase() === me;
    if (!mine && !toMe && !claimedByMe) continue;
    const v = await toView(ids[i], g);
    if (mine) sent.push(v);
    if (toMe || claimedByMe) received.push(v);
  }
  return { sent: sent.reverse(), received: received.reverse() };
}

export async function giftIdFromTx(hash: Hex): Promise<string | null> {
  if (!GIFTS_ADDRESS) return null;
  const rc = await bscClient().getTransactionReceipt({ hash });
  for (const log of rc.logs) {
    if (getAddress(log.address) !== getAddress(GIFTS_ADDRESS)) continue;
    try {
      const ev = decodeEventLog({ abi: giftsAbi, data: log.data, topics: log.topics });
      if (ev.eventName === "GiftCreated") return String((ev.args as unknown as { id: bigint }).id);
    } catch {}
  }
  return null;
}
