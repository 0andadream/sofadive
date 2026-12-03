import { getAddress, type Address } from "viem";
import { archiveClient, bscClient } from "../chain";
import { handleOf } from "../agentid";
import { NATIVE } from "../addresses";
import { loadHoldings } from "./holdings";
import { findMoney, quoteUsd } from "./rewards";
import { scanApprovals, markEoaSpenders } from "./approvals";
import { buildDustPlan, dustCandidates, quoteDust } from "./dust";
import { buildMirror } from "./mirror";
import type { ScanResult } from "./types";
import { WBNB } from "../addresses";

const cache = new Map<string, { at: number; result: ScanResult }>();
const TTL = 3 * 60_000;

export async function runScan(addressIn: string, opts: { preview?: boolean; fresh?: boolean } = {}): Promise<ScanResult> {
  const address = getAddress(addressIn) as Address;
  const key = address.toLowerCase();
  const hit = cache.get(key);
  if (hit && !opts.fresh && Date.now() - hit.at < TTL) return { ...hit.result, preview: !!opts.preview };

  const client = bscClient();
  const archive = archiveClient();
  const notes: string[] = [];

  const [handle, hold] = await Promise.all([handleOf(client, address).catch(() => ""), loadHoldings(client, address)]);
  if (!hold.indexed) notes.push("Binance Wallet's holdings index didn't answer, so only BNB and major tokens were checked on-chain.");
  const holdings = hold.holdings;

  let bnbPrice = holdings.find((h) => h.address === NATIVE)?.price || 0;
  if (!bnbPrice) bnbPrice = await quoteUsd(client, WBNB);
  for (const h of holdings) if (!h.price && h.address === NATIVE) Object.assign(h, { price: bnbPrice, valueUsd: h.qty * bnbPrice });

  const [money, rawApprovals, dustItems] = await Promise.all([
    findMoney(client, address, holdings),
    scanApprovals(client, address, holdings).catch((e) => {
      notes.push(`Approval check failed: ${(e as Error).message.slice(0, 80)}`);
      return [];
    }),
    quoteDust(client, dustCandidates(holdings), "USDT", bnbPrice).catch(() => []),
  ]);
  notes.push(...money.notes);
  const approvals = await markEoaSpenders(client, rawApprovals);
  const dust = await buildDustPlan(client, address, dustItems, "USDT");
  const mirror = await buildMirror(client, archive, address, handle, holdings, approvals, dustItems.filter((d) => d.ok).length);

  const result: ScanResult = {
    address,
    handle,
    scannedAt: Date.now(),
    preview: !!opts.preview,
    bnb: holdings.find((h) => h.address === NATIVE)?.qty ?? 0,
    bnbPrice,
    portfolioUsd: holdings.reduce((s, h) => s + h.valueUsd, 0),
    holdings,
    found: money.found,
    approvals,
    dust,
    mirror,
    notes,
  };
  cache.set(key, { at: Date.now(), result });
  return result;
}
