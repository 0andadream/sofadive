import { encodeFunctionData, formatUnits, maxUint128, type Address, type PublicClient } from "viem";
import { CAKE, NATIVE, PANCAKE, VENUS, XVS } from "../addresses";
import { erc20Abi, masterChefV2Abi, masterChefV3Abi, positionManagerAbi, venusComptrollerAbi } from "../abis";
import type { Finding, Holding } from "./types";

const priceOf = (holdings: Holding[], token: string, fallback = 0) => holdings.find((h) => h.address === token.toLowerCase())?.price || fallback;

async function symbolOf(client: PublicClient, token: Address): Promise<{ symbol: string; decimals: number }> {
  const [s, d] = await client.multicall({
    contracts: [
      { address: token, abi: erc20Abi, functionName: "symbol" },
      { address: token, abi: erc20Abi, functionName: "decimals" },
    ],
    allowFailure: true,
  });
  return { symbol: s.status === "success" ? (s.result as string) : "token", decimals: d.status === "success" ? Number(d.result) : 18 };
}

/** PancakeSwap MasterChef v2 farms: pending CAKE on every pool the wallet has staked in. Claim = deposit(pid, 0). */
async function masterChefV2(client: PublicClient, user: Address, cakePrice: number): Promise<Finding[]> {
  const len = Number(await client.readContract({ address: PANCAKE.masterChefV2, abi: masterChefV2Abi, functionName: "poolLength" }));
  const pids = Array.from({ length: len }, (_, i) => BigInt(i));
  const infos = await client.multicall({
    contracts: pids.map((pid) => ({ address: PANCAKE.masterChefV2, abi: masterChefV2Abi, functionName: "userInfo" as const, args: [pid, user] as const })),
    allowFailure: true,
  });
  const staked = pids.filter((_, i) => infos[i].status === "success" && (infos[i].result as readonly bigint[])[0] > 0n);
  if (!staked.length) return [];
  const pend = await client.multicall({
    contracts: staked.map((pid) => ({ address: PANCAKE.masterChefV2, abi: masterChefV2Abi, functionName: "pendingCake" as const, args: [pid, user] as const })),
    allowFailure: true,
  });
  return staked.flatMap((pid, i) => {
    const r = pend[i];
    if (r.status !== "success" || (r.result as bigint) === 0n) return [];
    const amount = Number(formatUnits(r.result as bigint, 18));
    return [
      {
        id: `mcv2-${pid}`,
        source: "PancakeSwap Farms (MasterChef v2)",
        title: `${amount.toFixed(4)} CAKE pending in farm #${pid}`,
        detail: "Harvest sends pending CAKE to your wallet. Your staked LP stays where it is.",
        valueUsd: amount * cakePrice,
        tokenSymbol: "CAKE",
        amount,
        status: "claimable" as const,
        tx: {
          id: `mcv2-${pid}`,
          kind: "claim" as const,
          label: `Harvest ${amount.toFixed(4)} CAKE from PancakeSwap farm #${pid}`,
          to: PANCAKE.masterChefV2,
          data: encodeFunctionData({ abi: masterChefV2Abi, functionName: "deposit", args: [pid, 0n] }),
          value: "0",
        },
      },
    ];
  });
}

async function nftIds(client: PublicClient, nft: Address, user: Address, max = 30): Promise<bigint[]> {
  const n = Number(await client.readContract({ address: nft, abi: masterChefV3Abi, functionName: "balanceOf", args: [user] }));
  if (!n) return [];
  const res = await client.multicall({
    contracts: Array.from({ length: Math.min(n, max) }, (_, i) => ({ address: nft, abi: masterChefV3Abi, functionName: "tokenOfOwnerByIndex" as const, args: [user, BigInt(i)] as const })),
    allowFailure: true,
  });
  return res.filter((r) => r.status === "success").map((r) => r.result as bigint);
}

/** Staked PancakeSwap v3 positions: pending CAKE. Claim = harvest(tokenId, you). */
async function masterChefV3(client: PublicClient, user: Address, cakePrice: number): Promise<Finding[]> {
  const ids = await nftIds(client, PANCAKE.masterChefV3, user);
  if (!ids.length) return [];
  const pend = await client.multicall({
    contracts: ids.map((id) => ({ address: PANCAKE.masterChefV3, abi: masterChefV3Abi, functionName: "pendingCake" as const, args: [id] as const })),
    allowFailure: true,
  });
  return ids.flatMap((id, i) => {
    const r = pend[i];
    if (r.status !== "success" || (r.result as bigint) === 0n) return [];
    const amount = Number(formatUnits(r.result as bigint, 18));
    return [
      {
        id: `mcv3-${id}`,
        source: "PancakeSwap v3 Farms",
        title: `${amount.toFixed(4)} CAKE pending on position #${id}`,
        detail: "Harvest sends the CAKE to your wallet. The position stays staked.",
        valueUsd: amount * cakePrice,
        tokenSymbol: "CAKE",
        amount,
        status: "claimable" as const,
        tx: {
          id: `mcv3-${id}`,
          kind: "claim" as const,
          label: `Harvest ${amount.toFixed(4)} CAKE from v3 position #${id}`,
          to: PANCAKE.masterChefV3,
          data: encodeFunctionData({ abi: masterChefV3Abi, functionName: "harvest", args: [id, user] }),
          value: "0",
        },
      },
    ];
  });
}

/** Unstaked PancakeSwap v3 LP positions: uncollected swap fees, read by simulating collect() as you. */
async function v3Fees(client: PublicClient, user: Address, holdings: Holding[]): Promise<Finding[]> {
  const ids = await nftIds(client, PANCAKE.positionManager, user);
  const out: Finding[] = [];
  for (const id of ids) {
    try {
      const pos = await client.readContract({ address: PANCAKE.positionManager, abi: positionManagerAbi, functionName: "positions", args: [id] });
      const params = { tokenId: id, recipient: user, amount0Max: maxUint128, amount1Max: maxUint128 };
      const sim = await client.simulateContract({ address: PANCAKE.positionManager, abi: positionManagerAbi, functionName: "collect", args: [params], account: user });
      const [a0, a1] = sim.result as readonly [bigint, bigint];
      if (a0 === 0n && a1 === 0n) continue;
      const [t0, t1] = await Promise.all([symbolOf(client, pos[2]), symbolOf(client, pos[3])]);
      const q0 = Number(formatUnits(a0, t0.decimals));
      const q1 = Number(formatUnits(a1, t1.decimals));
      const usd = q0 * priceOf(holdings, pos[2]) + q1 * priceOf(holdings, pos[3]);
      out.push({
        id: `v3fees-${id}`,
        source: "PancakeSwap v3 LP fees",
        title: `Uncollected fees on position #${id}: ${q0.toPrecision(4)} ${t0.symbol} + ${q1.toPrecision(4)} ${t1.symbol}`,
        detail: "Collect sends the earned fees to your wallet. Liquidity is not touched.",
        valueUsd: usd,
        tokenSymbol: `${t0.symbol}/${t1.symbol}`,
        amount: q0 + q1,
        status: "claimable",
        tx: {
          id: `v3fees-${id}`,
          kind: "claim",
          label: `Collect fees from PancakeSwap v3 position #${id}`,
          to: PANCAKE.positionManager,
          data: encodeFunctionData({ abi: positionManagerAbi, functionName: "collect", args: [params] }),
          value: "0",
        },
      });
    } catch {
      // closed or burned position
    }
  }
  return out;
}

/** Venus: XVS already accrued to the wallet. Claim = claimVenus(you). Shown as a floor; more accrues each block. */
async function venus(client: PublicClient, user: Address, xvsPrice: number): Promise<Finding[]> {
  const accrued = await client.readContract({ address: VENUS.comptroller, abi: venusComptrollerAbi, functionName: "venusAccrued", args: [user] });
  if (accrued === 0n) return [];
  const amount = Number(formatUnits(accrued, 18));
  return [
    {
      id: "venus-xvs",
      source: "Venus",
      title: `${amount.toFixed(4)} XVS accrued`,
      detail: "Claiming also settles any XVS that accrued since your last Venus action, so you may receive a bit more.",
      valueUsd: amount * xvsPrice,
      tokenSymbol: "XVS",
      amount,
      status: "claimable",
      tx: {
        id: "venus-xvs",
        kind: "claim",
        label: `Claim ${amount.toFixed(4)} XVS from Venus`,
        to: VENUS.comptroller,
        data: encodeFunctionData({ abi: venusComptrollerAbi, functionName: "claimVenus", args: [user] }),
        value: "0",
      },
    },
  ];
}

/** Tokens that showed up without a buy. Real airdrops and spam look the same on-chain, so these are flagged for review, never auto-claimed. */
function unsolicited(holdings: Holding[]): Finding[] {
  return holdings
    .filter((h) => h.address !== NATIVE && !h.bought)
    .map((h) => ({
      id: `drop-${h.address}`,
      source: "Arrived without a buy",
      title: `${h.qty.toLocaleString("en-US", { maximumFractionDigits: 4 })} ${h.symbol}`,
      detail:
        h.riskLevel >= 3 || h.lowLiquidity
          ? "Flagged risky or illiquid. Don't approve it anywhere or visit links in its name. Ignore it."
          : h.valueUsd >= 0.01
            ? "Looks sellable. Sweep it with the Dust Collector, or keep it."
            : "No real market. Probably spam, so leave it alone.",
      valueUsd: h.riskLevel >= 3 ? 0 : h.valueUsd,
      tokenSymbol: h.symbol,
      amount: h.qty,
      status: (h.riskLevel >= 3 || h.lowLiquidity ? "info" : "review") as Finding["status"],
    }));
}

export async function findMoney(client: PublicClient, user: Address, holdings: Holding[]): Promise<{ found: Finding[]; notes: string[] }> {
  const notes: string[] = [];
  const cakePrice = priceOf(holdings, CAKE, 0) || (await quoteUsd(client, CAKE));
  const xvsPrice = priceOf(holdings, XVS, 0) || (await quoteUsd(client, XVS));
  const jobs: [string, Promise<Finding[]>][] = [
    ["PancakeSwap farms", masterChefV2(client, user, cakePrice)],
    ["PancakeSwap v3 farms", masterChefV3(client, user, cakePrice)],
    ["PancakeSwap v3 LP fees", v3Fees(client, user, holdings)],
    ["Venus XVS", venus(client, user, xvsPrice)],
  ];
  const settled = await Promise.allSettled(jobs.map((j) => j[1]));
  const found: Finding[] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") found.push(...s.value);
    else notes.push(`${jobs[i][0]} check failed this time: ${(s.reason as Error)?.message?.slice(0, 80) ?? "rpc error"}`);
  });
  found.push(...unsolicited(holdings));
  found.sort((a, b) => (a.status === "claimable" ? 0 : 1) - (b.status === "claimable" ? 0 : 1) || b.valueUsd - a.valueUsd);
  return { found, notes };
}

/** USD price via a 1-token PancakeSwap v2 quote into USDT. */
export async function quoteUsd(client: PublicClient, token: Address): Promise<number> {
  try {
    const { USDT, WBNB } = await import("../addresses");
    const { v2RouterAbi } = await import("../abis");
    const path = token.toLowerCase() === WBNB.toLowerCase() ? [WBNB, USDT] : [token, WBNB, USDT];
    const out = await client.readContract({ address: PANCAKE.v2Router, abi: v2RouterAbi, functionName: "getAmountsOut", args: [10n ** 18n, path] });
    return Number(formatUnits(out[out.length - 1], 18));
  } catch {
    return 0;
  }
}
