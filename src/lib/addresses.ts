import type { Address } from "viem";

export const AGENT_ID_REGISTRY: Address = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
export const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";
export const CREATE2_DEPLOYER: Address = "0x4e59b44847b379578588920cA78FbF26c0B4956C";

export const WBNB: Address = "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c";
export const USDT: Address = "0x55d398326f99059fF775485246999027B3197955";
export const USDC: Address = "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d";
export const CAKE: Address = "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82";
export const XVS: Address = "0xcF6BB5389c92Bdda8a3747Ddb454cB7a64626C63";
export const NATIVE = "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee";

export const PANCAKE = {
  v2Router: "0x10ED43C718714eb63d5aA57B78B54704E256024E" as Address,
  smartRouter: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4" as Address,
  masterChefV2: "0xa5f8C5Dbd5F286960b9d90548680aE5ebFf07652" as Address,
  masterChefV3: "0x556B9306565093C855AEA9AE92A594704c2Cd59e" as Address,
  positionManager: "0x46A15B0b27311cedF172AB29E4f4766fbE7F4364" as Address,
};

export const VENUS = {
  comptroller: "0xfD36E2c2a6789Db23113685031d7F16329158384" as Address,
};

/** Smart Router constant: "send output to the router itself" (used before unwrapWETH9). */
export const ROUTER_ADDRESS_THIS: Address = "0x0000000000000000000000000000000000000002";

/** Tokens Sofadive always checks, on top of whatever the holdings index returns. */
export const CORE_TOKENS: { address: Address; symbol: string; decimals: number }[] = [
  { address: USDT, symbol: "USDT", decimals: 18 },
  { address: USDC, symbol: "USDC", decimals: 18 },
  { address: WBNB, symbol: "WBNB", decimals: 18 },
  { address: CAKE, symbol: "CAKE", decimals: 18 },
  { address: XVS, symbol: "XVS", decimals: 18 },
  { address: "0xe9e7CEA3DedcA5984780Bafc599bD69ADd087D56", symbol: "BUSD", decimals: 18 },
  { address: "0xc5f0f7b66764F6ec8C8Dff7BA683102295E16409", symbol: "FDUSD", decimals: 18 },
  { address: "0x2170Ed0880ac9A755fd29B2688956BD959F933F8", symbol: "ETH", decimals: 18 },
  { address: "0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", symbol: "BTCB", decimals: 18 },
];

export type SpenderInfo = { name: string; trust: "known" | "venus" | "launchpad" };

/** Well-known spenders on BNB Chain. Anything not on this list is scored as unknown. */
export const KNOWN_SPENDERS: Record<string, SpenderInfo> = {
  "0x10ed43c718714eb63d5aa57b78b54704e256024e": { name: "PancakeSwap V2 Router", trust: "known" },
  "0x13f4ea83d0bd40e75c8222255bc855a974568dd4": { name: "PancakeSwap Smart Router", trust: "known" },
  "0x1b81d678ffb9c0263b24a97847620c99d213eb14": { name: "PancakeSwap V3 Router", trust: "known" },
  "0x1a0a18ac4becddbd6389559687d1a73d8927e416": { name: "PancakeSwap Universal Router", trust: "known" },
  "0xd9c500dff816a1da21a48a732d3498bf09dc9aeb": { name: "PancakeSwap Universal Router v2", trust: "known" },
  "0x31c2f6fcff4f8759b3bd5bf0e1084a055615c768": { name: "PancakeSwap Permit2", trust: "known" },
  "0x000000000022d473030f116ddee9f6b43ac78ba3": { name: "Uniswap Permit2", trust: "known" },
  "0xa5f8c5dbd5f286960b9d90548680ae5ebff07652": { name: "PancakeSwap MasterChef v2", trust: "known" },
  "0x556b9306565093c855aea9ae92a594704c2cd59e": { name: "PancakeSwap MasterChef v3", trust: "known" },
  "0x46a15b0b27311cedf172ab29e4f4766fbe7f4364": { name: "PancakeSwap Position Manager", trust: "known" },
  "0x1111111254eeb25477b68fb85ed929f73a960582": { name: "1inch Router v5", trust: "known" },
  "0x111111125421ca6dc452d289314280a0f8842a65": { name: "1inch Router v6", trust: "known" },
  "0xdef1c0ded9bec7f1a1670819833240f027b25eff": { name: "0x Exchange Proxy", trust: "known" },
  "0x6131b5fae19ea4f9d964eac0408e4408b66337b5": { name: "KyberSwap Router", trust: "known" },
  "0x216b4b4ba9f3e719726886d34a177484278bfcae": { name: "ParaSwap v5 Proxy", trust: "known" },
  "0x6a000f20005980200259b80c5102003040001068": { name: "ParaSwap v6.2", trust: "known" },
  "0x5c952063c7fc8610ffdb798152d69f0b9550762b": { name: "four.meme TokenManager", trust: "launchpad" },
  "0xfd5840cd36d94d7229439859c0112a4185bc0255": { name: "Venus vUSDT", trust: "venus" },
  "0xeca88125a5adbe82614ffc12d0db554e2e2867c8": { name: "Venus vUSDC", trust: "venus" },
  "0x95c78222b3d6e262426483d42cfa53685a67ab9d": { name: "Venus vBUSD", trust: "venus" },
  "0x882c173bc7ff3b7786ca16dfed3dfffb9ee7847b": { name: "Venus vBTC", trust: "venus" },
  "0xf508fcd89b8bd15579dc79a6827cb4686a3592c8": { name: "Venus vETH", trust: "venus" },
  "0x86ac3974e2bd0d60825230fa6f355ff11409df5c": { name: "Venus vCAKE", trust: "venus" },
  "0x151b1e2635a717bcdc836ecd6fbb62b674fe3e1d": { name: "Venus vXVS", trust: "venus" },
};
