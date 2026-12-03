import { authorize } from "@/lib/server-auth";
import { giftsFor } from "@/lib/gifts-server";
import { handleOf } from "@/lib/agentid";
import { bscClient } from "@/lib/chain";
import { GIFTS_ADDRESS } from "@/lib/config";
import { jsonSafe } from "@/lib/txs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Your own GiftBox: what you sent and what's waiting for your Agent ID. Signed-in wallet only. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorize(body);
  if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
  if (!GIFTS_ADDRESS) return Response.json({ live: false, sent: [], received: [] });
  try {
    const handle = await handleOf(bscClient(), auth.address).catch(() => "");
    return Response.json(jsonSafe({ live: true, handle, ...(await giftsFor(auth.address, handle)) }));
  } catch (e) {
    return Response.json({ error: (e as Error).message.slice(0, 160) }, { status: 502 });
  }
}
