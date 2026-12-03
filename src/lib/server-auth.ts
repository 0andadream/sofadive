import "server-only";
import { getAddress, isAddress, type Address, type Hex } from "viem";
import { verifySignIn } from "./auth";
import { PREVIEW_ADDRESSES } from "./config";

export type Authed = { address: Address; preview: boolean };

/**
 * A request is about the caller's OWN wallet only if it carries a valid sign-in signature for that wallet.
 * The one exception is the read-only preview allowlist (the builder's own address, for the public demo).
 */
export async function authorize(body: { address?: string; proof?: { issuedAt?: number; signature?: string } }): Promise<Authed | { error: string; status: number }> {
  const a = body?.address ?? "";
  if (!isAddress(a)) return { error: "Connect a wallet first.", status: 400 };
  const address = getAddress(a);
  if (body.proof?.signature && body.proof.issuedAt) {
    const ok = await verifySignIn({ wallet: address, issuedAt: Number(body.proof.issuedAt), signature: body.proof.signature as Hex });
    if (ok) return { address, preview: false };
    return { error: "That sign-in signature doesn't match this wallet, or it's older than 24 hours. Sign in again.", status: 401 };
  }
  if (PREVIEW_ADDRESSES.includes(address.toLowerCase())) return { address, preview: true };
  return { error: "Sofadive only scans your own wallet. Sign the free read-only message to prove it's yours.", status: 401 };
}
