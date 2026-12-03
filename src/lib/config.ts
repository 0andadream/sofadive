export const APP_NAME = "Sofadive";
export const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://sofadive.up.railway.app").replace(/\/$/, "");
export const BSC_CHAIN_ID = 56;
/** SofadiveGifts address once Matt deploys it. Empty until then: GiftBox shows the deploy notice. */
export const GIFTS_ADDRESS = (process.env.NEXT_PUBLIC_GIFTS_ADDRESS || "") as `0x${string}` | "";
export const GIFTS_DEPLOY_BLOCK = BigInt(process.env.NEXT_PUBLIC_GIFTS_DEPLOY_BLOCK || "0");
/** Optional Reown/WalletConnect project id. Without it only injected wallets show. */
export const WC_PROJECT_ID = process.env.NEXT_PUBLIC_WC_PROJECT_ID || "";
/**
 * Read-only preview allowlist: addresses whose scan may be shown without a sign-in signature.
 * Only the builder's own wallet. This is not a lookup tool; any other address needs proof of ownership.
 */
export const PREVIEW_ADDRESSES = (process.env.PREVIEW_ADDRESSES || "0x7ce583167c54Cf70e52dcfc6037594b2db5d5516")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
/** The public demo wallet (the builder's own). Its read-only scan is viewable without a signature; actions stay off. */
export const DEMO_ADDRESS = (process.env.NEXT_PUBLIC_DEMO_ADDRESS || "0x7ce583167c54Cf70e52dcfc6037594b2db5d5516") as `0x${string}`;
export const REPO_URL = "https://github.com/0andadream/sofadive";
