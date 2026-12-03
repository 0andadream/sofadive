import { getAddress, recoverTypedDataAddress, type Address, type Hex } from "viem";

/**
 * Sign-in proof. A free EIP-712 signature (no transaction, no gas) that proves the scanner is the wallet's owner.
 * Browser wallets sign it with eth_signTypedData_v4; an Agentic Wallet signs the same payload with
 * `baw sign-message preview/execute --signType EIP712`. Valid for 24 hours. Nothing is stored server-side.
 */
export const SIGNIN_TTL_MS = 24 * 60 * 60 * 1000;

export const signInDomain = { name: "Sofadive", version: "1", chainId: 56 } as const;
export const signInTypes = {
  SignIn: [
    { name: "wallet", type: "address" },
    { name: "statement", type: "string" },
    { name: "issuedAt", type: "uint256" },
  ],
} as const;
export const SIGNIN_STATEMENT = "Scan my own wallet with Sofadive. Read-only: this signature cannot move funds.";

export type SignInProof = { wallet: Address; issuedAt: number; signature: Hex };

export function signInMessage(wallet: Address, issuedAt: number) {
  return { wallet: getAddress(wallet), statement: SIGNIN_STATEMENT, issuedAt: BigInt(issuedAt) };
}

/** The exact JSON-RPC payload `baw sign-message preview --message` expects. */
export function bawTypedDataPayload(wallet: Address, issuedAt: number): string {
  const typed = {
    types: {
      EIP712Domain: [
        { name: "name", type: "string" },
        { name: "version", type: "string" },
        { name: "chainId", type: "uint256" },
      ],
      ...signInTypes,
    },
    domain: signInDomain,
    primaryType: "SignIn",
    message: { wallet: getAddress(wallet), statement: SIGNIN_STATEMENT, issuedAt: String(issuedAt) },
  };
  return JSON.stringify({ method: "eth_signTypedData_v4", params: [getAddress(wallet), JSON.stringify(typed)] });
}

/**
 * Accepts a 65-byte 0x signature, or baw's `signature` (r||s, 128 hex chars, maybe without 0x)
 * plus `signatureRecovery` ("00"/"01"/"1b"/"1c").
 */
export function normalizeSignature(sig: string, recovery?: string): Hex | null {
  let s = sig.trim().replace(/^0x/i, "");
  if (!/^[0-9a-fA-F]+$/.test(s)) return null;
  if (s.length === 128) {
    if (!recovery) return null;
    let v = parseInt(recovery.trim().replace(/^0x/i, ""), 16);
    if (Number.isNaN(v)) return null;
    if (v < 27) v += 27;
    s = s + v.toString(16).padStart(2, "0");
  }
  if (s.length !== 130) return null;
  return `0x${s}` as Hex;
}

export async function verifySignIn(p: SignInProof, now = Date.now()): Promise<boolean> {
  if (!p?.wallet || !p.signature || !p.issuedAt) return false;
  if (p.issuedAt > now + 5 * 60_000 || now - p.issuedAt > SIGNIN_TTL_MS) return false;
  try {
    const signer = await recoverTypedDataAddress({
      domain: signInDomain,
      types: signInTypes,
      primaryType: "SignIn",
      message: signInMessage(p.wallet, p.issuedAt),
      signature: p.signature,
    });
    return signer.toLowerCase() === p.wallet.toLowerCase();
  } catch {
    return false;
  }
}
