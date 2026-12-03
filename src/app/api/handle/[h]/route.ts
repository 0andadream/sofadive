import { bscClient } from "@/lib/chain";
import { handleExists, isPlausibleHandle, normalizeHandle } from "@/lib/agentid";

export const runtime = "nodejs";

/** Does this Agent ID exist? Returns yes/no only, never the owner's address. Sofadive is not a lookup tool. */
export async function GET(_req: Request, ctx: { params: Promise<{ h: string }> }) {
  const { h } = await ctx.params;
  const handle = normalizeHandle(decodeURIComponent(h));
  if (!isPlausibleHandle(handle)) return Response.json({ handle, exists: false, valid: false });
  try {
    return Response.json({ handle, valid: true, exists: await handleExists(bscClient(), handle) }, { headers: { "cache-control": "public, max-age=60" } });
  } catch {
    return Response.json({ handle, valid: true, exists: null, error: "Couldn't reach BNB Chain" }, { status: 502 });
  }
}
