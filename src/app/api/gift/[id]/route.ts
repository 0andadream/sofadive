import { getGift, publicGift } from "@/lib/gifts-server";
import { GIFTS_ADDRESS } from "@/lib/config";
import { jsonSafe } from "@/lib/txs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!GIFTS_ADDRESS) return Response.json({ error: "GiftBox isn't live yet: the contract hasn't been deployed." }, { status: 503 });
  if (!/^\d{1,12}$/.test(id)) return Response.json({ error: "Bad gift id" }, { status: 400 });
  try {
    const g = await getGift(BigInt(id));
    if (!g) return Response.json({ error: "No gift with that number." }, { status: 404 });
    return Response.json(jsonSafe(publicGift(g)));
  } catch (e) {
    return Response.json({ error: (e as Error).message.slice(0, 160) }, { status: 502 });
  }
}
