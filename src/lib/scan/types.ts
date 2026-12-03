import type { PreparedTx } from "../txs";

export type Holding = {
  address: string; // lowercased; native BNB = 0xeeee…
  symbol: string;
  name: string;
  decimals: number;
  qty: number;
  raw: string; // smallest unit
  price: number;
  valueUsd: number;
  change24h: number;
  bought: boolean; // false = it arrived without a buy (airdrop / transfer / spam)
  riskLevel: number;
  lowLiquidity: boolean;
  icon?: string;
};

export type Finding = {
  id: string;
  source: string; // "PancakeSwap MasterChef v2" …
  title: string;
  detail: string;
  valueUsd: number;
  tokenSymbol: string;
  amount: number;
  status: "claimable" | "review" | "info";
  tx?: PreparedTx;
};

export type Approval = {
  token: string;
  tokenSymbol: string;
  spender: string;
  spenderName: string;
  unlimited: boolean;
  allowance: string;
  allowanceHuman: string;
  exposureUsd: number;
  risk: number; // 0-100
  level: "high" | "medium" | "low";
  reasons: string[];
  source: "onchain" | "agent";
  tx: PreparedTx;
};

export type DustItem = {
  token: string;
  symbol: string;
  qty: number;
  raw: string;
  valueUsd: number;
  path: string[];
  quoteOut: string; // in target smallest unit
  quoteOutHuman: number;
  impactPct: number; // quote vs index value
  ok: boolean;
  reason?: string;
};

export type DustPlan = {
  target: "USDT" | "BNB";
  slippageBps: number;
  items: DustItem[];
  totalIn: number;
  totalQuote: number;
  minOut: number;
  txs: PreparedTx[];
};

export type Mirror = {
  handle: string;
  archetype: string;
  tagline: string;
  walletAgeDays: number | null;
  firstSeen: string | null;
  agentIdClaimed: string | null;
  txCount: number;
  holdings: number;
  bought: number;
  received: number;
  portfolioUsd: number;
  topBag: { symbol: string; share: number } | null;
  stableShare: number;
  memeShare: number;
  change24hPct: number;
  dustCount: number;
  unlimitedApprovals: number;
  traits: string[];
  history?: {
    trades: number;
    sends: number;
    receives: number;
    favoriteHourWat: number | null;
    topTokens: string[];
    feesBnb: number;
  };
};

export type ScanResult = {
  address: string;
  handle: string; // "" when the wallet has no Agent ID
  scannedAt: number;
  preview: boolean;
  bnb: number;
  bnbPrice: number;
  portfolioUsd: number;
  holdings: Holding[];
  found: Finding[];
  approvals: Approval[];
  dust: DustPlan;
  mirror: Mirror;
  notes: string[];
};
