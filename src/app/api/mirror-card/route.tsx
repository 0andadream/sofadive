import { mirrorCard } from "@/lib/mirrorCard";

export const runtime = "nodejs";

/** Card from plain query params (h, a, t, x=a|b|c, d, n). Same rules as /api/mirror-card/<packed>: no lookups. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return mirrorCard({ h: q.get("h") ?? "", a: q.get("a") ?? "", t: q.get("t") ?? "", x: (q.get("x") ?? "").split("|"), d: q.get("d"), n: q.get("n") });
}
