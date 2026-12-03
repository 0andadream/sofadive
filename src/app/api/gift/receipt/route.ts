import { giftIdFromTx } from "@/lib/gifts-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Gift number from a creation tx hash. Used to finish a claim link after the sender's wallet confirms. */
export async function GET(req: Request) {
  const tx = new URL(req.url).searchParams.get("tx") ?? "";
  if (!/^0x[0-9a-fA-F]{64}$/.test(tx)) return Response.json({ error: "Need a transaction hash" }, { status: 400 });
  try {
    const id = await giftIdFromTx(tx as `0x${string}`);
    return id ? Response.json({ id }) : Response.json({ error: "That transaction didn't create a gift (or isn't mined yet)." }, { status: 404 });
  } catch {
    return Response.json({ error: "Not mined yet. Try again in a few seconds." }, { status: 404 });
  }
}
