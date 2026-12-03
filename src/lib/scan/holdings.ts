import { formatUnits, type Address, type PublicClient } from "viem";
import { CORE_TOKENS, NATIVE } from "../addresses";
import { erc20Abi } from "../abis";
import type { Holding } from "./types";

/**
 * Binance Wallet's public holdings index for one address (the endpoint the official
 * `query-address-info` skill in binance/binance-skills-hub calls). Returns every token the wallet holds,
 * with price, 24h change and whether it was bought or just arrived.
 */
const POSITIONS = "https://web3.binance.com/bapi/defi/v3/public/wallet-direct/buw/wallet/address/pnl/active-position-list/ai";

type RawPos = {
  contractAddress: string;
  symbol: string;
  name: string;
  decimals: number;
  price: string | null;
  percentChange24h: string | null;
  remainQty: string | null;
  boughtFlag: number | null;
  riskLevelInt: number | null;
  lowLiquidity: number | null;
  icon: string | null;
};

async function fetchIndex(address: Address): Promise<RawPos[] | null> {
  try {
    const url = `${POSITIONS}?address=${address}&chainId=56&offset=0`;
    const res = await fetch(url, {
      headers: { "Accept-Encoding": "identity", "User-Agent": "sofadive/0.1 (+https://github.com/0andadream/sofadive)", clienttype: "web", clientversion: "1.2.0" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    if (j?.code !== "000000") return null;
    return (j.data?.list ?? []) as RawPos[];
  } catch {
    return null;
  }
}

export async function loadHoldings(client: PublicClient, address: Address): Promise<{ holdings: Holding[]; indexed: boolean }> {
  const [index, bnbRaw, core] = await Promise.all([
    fetchIndex(address),
    client.getBalance({ address }),
    client.multicall({
      contracts: CORE_TOKENS.map((t) => ({ address: t.address, abi: erc20Abi, functionName: "balanceOf" as const, args: [address] as const })),
      allowFailure: true,
    }),
  ]);

  const map = new Map<string, Holding>();
  for (const p of index ?? []) {
    const addr = p.contractAddress.toLowerCase();
    const qty = Number(p.remainQty ?? 0);
    const price = Number(p.price ?? 0);
    if (!(qty > 0)) continue;
    let raw = "0";
    try {
      raw = BigInt(Math.floor(qty * 10 ** Math.min(p.decimals, 18))).toString() + "0".repeat(Math.max(0, p.decimals - 18));
    } catch {}
    map.set(addr, {
      address: addr,
      symbol: p.symbol,
      name: p.name,
      decimals: p.decimals,
      qty,
      raw,
      price,
      valueUsd: qty * price,
      change24h: Number(p.percentChange24h ?? 0),
      bought: p.boughtFlag === 1,
      riskLevel: p.riskLevelInt ?? 0,
      lowLiquidity: p.lowLiquidity === 1,
      icon: p.icon ? `https://bin.bnbstatic.com${p.icon}` : undefined,
    });
  }

  // Exact on-chain balances win over the index (the index is rounded and can lag a block or two).
  const bnb = map.get(NATIVE);
  const bnbQty = Number(formatUnits(bnbRaw, 18));
  if (bnb) Object.assign(bnb, { raw: bnbRaw.toString(), qty: bnbQty, valueUsd: bnbQty * bnb.price });
  else if (bnbRaw > 0n)
    map.set(NATIVE, { address: NATIVE, symbol: "BNB", name: "BNB", decimals: 18, qty: bnbQty, raw: bnbRaw.toString(), price: 0, valueUsd: 0, change24h: 0, bought: true, riskLevel: 0, lowLiquidity: false });

  CORE_TOKENS.forEach((t, i) => {
    const r = core[i];
    if (r.status !== "success") return;
    const bal = r.result as bigint;
    const key = t.address.toLowerCase();
    const h = map.get(key);
    const qty = Number(formatUnits(bal, t.decimals));
    if (h) Object.assign(h, { raw: bal.toString(), qty, valueUsd: qty * h.price });
    else if (bal > 0n)
      map.set(key, { address: key, symbol: t.symbol, name: t.symbol, decimals: t.decimals, qty, raw: bal.toString(), price: 0, valueUsd: 0, change24h: 0, bought: true, riskLevel: 0, lowLiquidity: false });
  });

  // Exact raw balances for indexed BEP-20s (multicall), so prepared transactions use real amounts.
  const erc = [...map.values()].filter((h) => h.address !== NATIVE && !CORE_TOKENS.some((c) => c.address.toLowerCase() === h.address)).slice(0, 400);
  if (erc.length) {
    const bals = await client.multicall({
      contracts: erc.map((h) => ({ address: h.address as Address, abi: erc20Abi, functionName: "balanceOf" as const, args: [address] as const })),
      allowFailure: true,
    });
    erc.forEach((h, i) => {
      const r = bals[i];
      if (r.status === "success") {
        const bal = r.result as bigint;
        h.raw = bal.toString();
        h.qty = Number(formatUnits(bal, h.decimals));
        h.valueUsd = h.qty * h.price;
      }
    });
  }

  const holdings = [...map.values()].filter((h) => BigInt(h.raw || "0") > 0n).sort((a, b) => b.valueUsd - a.valueUsd);
  return { holdings, indexed: index !== null };
}
