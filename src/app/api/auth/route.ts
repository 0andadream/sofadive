import { authorize } from "@/lib/server-auth";

export const runtime = "nodejs";

/** Checks a sign-in signature. Stateless: nothing is stored, the browser keeps the proof for this tab only. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!body?.proof) return Response.json({ ok: false, error: "No signature" }, { status: 400 });
  const a = await authorize(body);
  if ("error" in a) return Response.json({ ok: false, error: a.error }, { status: a.status });
  return Response.json({ ok: true });
}
