import { encodeFunctionData, getAddress, type Address } from "viem";
import { masterChefV2Abi, venusComptrollerAbi } from "./abis";
import { DEMO_ADDRESS } from "./config";
import { PANCAKE, VENUS, USDT, WBNB, CAKE, XVS } from "./addresses";
import { revokeTx, scoreApproval } from "./scan/approvals";
import { buildDustPlan } from "./scan/dust";
import type { Approval, DustItem, Finding, Holding, ScanResult } from "./scan/types";

/**
 * SAMPLE DATA, never a real wallet. `/scan?sample=1` shows what a busy sofa looks like so people can see every
 * screen without connecting anything. The calldata is real (same builders as a live scan); the balances are made up
 * and the page says so. Nothing here reads the chain or sends anything.
 */
export const SAMPLE_HANDLE = "matt1263";

const H = (symbol: string, name: string, address: string, qty: number, price: number, change24h: number, extra: Partial<Holding> = {}): Holding => ({
  address: address.toLowerCase(),
  symbol,
  name,
  decimals: 18,
  qty,
  raw: BigInt(Math.round(qty * 1e6)) * 10n ** 12n + "",
  price,
  valueUsd: qty * price,
  change24h,
  bought: true,
  riskLevel: 0,
  lowLiquidity: false,
  ...extra,
});

const harvest = (pid: bigint, amt: number, price: number): Finding => ({
  id: `mcv2-${pid}`,
  source: "PancakeSwap Farms (MasterChef v2)",
  title: `${amt.toFixed(4)} CAKE pending in farm #${pid}`,
  detail: "Harvest sends pending CAKE to your wallet. Your staked LP stays where it is.",
  valueUsd: amt * price,
  tokenSymbol: "CAKE",
  amount: amt,
  status: "claimable",
  tx: {
    id: `mcv2-${pid}`,
    kind: "claim",
    label: `Harvest ${amt.toFixed(4)} CAKE from PancakeSwap farm #${pid}`,
    to: PANCAKE.masterChefV2,
    data: encodeFunctionData({ abi: masterChefV2Abi, functionName: "deposit", args: [pid, 0n] }),
    value: "0",
  },
});

function approval(token: Address, symbol: string, spender: Address, name: string, trust: "known" | "launchpad" | "unknown", unlimited: boolean, allowanceHuman: string, exposureUsd: number, isEoa = false): Approval {
  const { risk, level, reasons } = scoreApproval({ trust, unlimited, exposureUsd, isEoa });
  return {
    token: token.toLowerCase(),
    tokenSymbol: symbol,
    spender: spender.toLowerCase(),
    spenderName: name,
    unlimited,
    allowance: unlimited ? (2n ** 255n).toString() : "0",
    allowanceHuman: unlimited ? "Unlimited" : allowanceHuman,
    exposureUsd,
    risk,
    level,
    reasons,
    source: "onchain",
    tx: revokeTx(token, symbol, spender, name),
  };
}

export async function buildSampleScan(): Promise<ScanResult> {
  const bnbPrice = 612;
  const cakePrice = 2.31;
  const xvsPrice = 5.8;
  const holdings: Holding[] = [
    H("BNB", "BNB", "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee", 1.42, bnbPrice, -2.1),
    H("USDT", "Tether USD", USDT, 214.5, 1, 0),
    H("CAKE", "PancakeSwap Token", CAKE, 38.2, cakePrice, 1.4),
    H("XVS", "Venus", XVS, 1.9, xvsPrice, 0.6),
    H("FLOKI", "FLOKI", "0xfb5b838b6cfeedc2873ab27866079ac55363d37e", 61000, 0.00007, -4.2),
    H("TWT", "Trust Wallet Token", "0x4b0f1812e5df2a09796481ff14017e6005508003", 5.1, 0.9, 1.1),
    H("SFM", "SafeMoon", "0x42981d0bfbaf196529376ee702f2a9eb9092fcb5", 14000, 0.00031, -1.8),
  ];
  const dustItems: DustItem[] = [
    { src: holdings[4], out: 4.2 },
    { src: holdings[5], out: 4.52 },
    { src: holdings[6], out: 4.3 },
  ].map(({ src, out }) => ({
    token: src.address,
    symbol: src.symbol,
    qty: src.qty,
    raw: src.raw,
    valueUsd: src.valueUsd,
    path: [src.address, WBNB.toLowerCase(), USDT.toLowerCase()],
    quoteOut: (BigInt(Math.round(out * 1e6)) * 10n ** 12n).toString(),
    quoteOutHuman: out,
    impactPct: Math.max(0, (1 - out / src.valueUsd) * 100),
    ok: true,
  }));
  const dust = await buildDustPlan(null, DEMO_ADDRESS, dustItems, "USDT", 300, Math.floor(Date.now() / 1000) + 20 * 60);
  const portfolioUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);
  return {
    address: DEMO_ADDRESS,
    handle: SAMPLE_HANDLE,
    scannedAt: Date.now(),
    preview: false,
    bnb: 1.42,
    bnbPrice,
    portfolioUsd,
    holdings,
    found: [
      harvest(39n, 6.8421, cakePrice),
      harvest(112n, 3.1187, cakePrice),
      {
        id: "venus-xvs",
        source: "Venus",
        title: "2.4410 XVS accrued",
        detail: "Claiming also settles any XVS that accrued since your last Venus action, so you may receive a bit more.",
        valueUsd: 2.441 * xvsPrice,
        tokenSymbol: "XVS",
        amount: 2.441,
        status: "claimable",
        tx: {
          id: "venus-xvs",
          kind: "claim",
          label: "Claim 2.4410 XVS from Venus",
          to: VENUS.comptroller,
          data: encodeFunctionData({ abi: venusComptrollerAbi, functionName: "claimVenus", args: [getAddress(DEMO_ADDRESS)] }),
          value: "0",
        },
      },
    ],
    approvals: [
      approval(USDT, "USDT", "0x5c952063c7fc8610ffdb798152d69f0b9550762b", "four.meme TokenManager", "launchpad", true, "", 214.5),
      approval(CAKE, "CAKE", "0x000000000000000000000000000000000000dEaD", "Unknown spender (plain wallet)", "unknown", true, "", 88.24, true),
      approval(USDT, "USDT", PANCAKE.v2Router, "PancakeSwap V2 Router", "known", true, "", 214.5),
      approval(CAKE, "CAKE", PANCAKE.masterChefV2, "PancakeSwap MasterChef v2", "known", false, "40", 88.24),
    ].sort((a, b) => b.risk - a.risk),
    dust,
    mirror: {
      handle: SAMPLE_HANDLE,
      archetype: "Crumb Collector",
      tagline: "A dozen tiny bags. Together they're actually something.",
      walletAgeDays: 212,
      firstSeen: new Date(Date.now() - 212 * 86_400_000).toISOString(),
      agentIdClaimed: new Date(Date.now() - 12 * 86_400_000).toISOString(),
      txCount: 187,
      holdings: holdings.length,
      bought: 6,
      received: 1,
      portfolioUsd,
      topBag: { symbol: "BNB", share: (1.42 * bnbPrice) / portfolioUsd },
      stableShare: 214.5 / portfolioUsd,
      memeShare: 0.04,
      change24hPct: -1.3,
      dustCount: 3,
      unlimitedApprovals: 3,
      traits: ["7 months on-chain", "187 transactions sent", "3 unlimited approvals left open"],
    },
    notes: ["Sample data. Nothing here was read from a real wallet."],
  };
}
