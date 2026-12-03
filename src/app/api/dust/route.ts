import { authorize } from "@/lib/server-auth";
import { runScan } from "@/lib/scan";
import { bscClient } from "@/lib/chain";
import { buildDustPlan, dustCandidates, quoteDust } from "@/lib/scan/dust";
import { jsonSafe } from "@/lib/txs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Fresh quotes + a rebuilt bundle for the chosen target, slippage, size cap and token selection. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorize(body);
  if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
  const target = body.target === "BNB" ? "BNB" : "USDT";
  const slippageBps = Math.min(1500, Math.max(10, Math.round(Number(body.slippageBps) || 300)));
  const maxUsd = Math.min(100, Math.max(0.5, Number(body.maxUsd) || 10));
  const skip = new Set<string>(Array.isArray(body.skip) ? body.skip.map((s: string) => String(s).toLowerCase()) : []);
  try {
    const scan = await runScan(auth.address);
    const client = bscClient();
    const items = await quoteDust(client, dustCandidates(scan.holdings, maxUsd), target, scan.bnbPrice);
    const marked = items.map((i) => (skip.has(i.token) ? { ...i, ok: false, reason: "You left this one out" } : i));
    return Response.json(jsonSafe(await buildDustPlan(client, auth.address, marked, target, slippageBps)));
  } catch (e) {
    return Response.json({ error: `Quote failed: ${(e as Error).message.slice(0, 160)}` }, { status: 502 });
  }
}
