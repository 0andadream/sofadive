import { authorize } from "@/lib/server-auth";
import { runScan } from "@/lib/scan";
import { markEoaSpenders, parseAgentApprovals } from "@/lib/scan/approvals";
import { parseAgentHistory } from "@/lib/scan/mirror";
import { bscClient } from "@/lib/chain";
import { jsonSafe } from "@/lib/txs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const auth = await authorize(body);
  if ("error" in auth) return Response.json({ error: auth.error }, { status: auth.status });
  try {
    const r = structuredClone(await runScan(auth.address, { preview: auth.preview, fresh: !!body.fresh }));
    r.preview = auth.preview;
    if (typeof body.approvalsText === "string" && body.approvalsText.trim()) {
      const extra = await markEoaSpenders(bscClient(), parseAgentApprovals(body.approvalsText, r.holdings));
      const seen = new Set(r.approvals.map((a) => `${a.token}:${a.spender}`));
      r.approvals = [...r.approvals, ...extra.filter((a) => !seen.has(`${a.token}:${a.spender}`))].sort((a, b) => b.risk - a.risk);
      r.mirror.unlimitedApprovals = r.approvals.filter((a) => a.unlimited).length;
      if (!extra.length) r.notes.push("The pasted approvals list had no BNB Chain approvals in it.");
    }
    if (typeof body.historyText === "string" && body.historyText.trim()) {
      const h = parseAgentHistory(body.historyText);
      if (h) {
        r.mirror.history = h;
        if (h.favoriteHourWat != null) r.mirror.traits.push(`Most active around ${String(h.favoriteHourWat).padStart(2, "0")}:00 WAT`);
        if (h.trades) r.mirror.traits.push(`${h.trades} swaps in your recent history`);
      } else r.notes.push("Couldn't read the pasted history. Paste the full JSON from `baw wallet tx-history --json`.");
    }
    return Response.json(jsonSafe(r));
  } catch (e) {
    return Response.json({ error: `Scan failed: ${(e as Error).message.slice(0, 160)}` }, { status: 502 });
  }
}
