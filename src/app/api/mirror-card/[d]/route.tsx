import { ImageResponse } from "next/og";
import { unpackMirror } from "@/lib/mirrorShare";

export const runtime = "nodejs";

const clip = (s: string | null, n: number) => (s ?? "").replace(/[^\p{L}\p{N} .,:%+\-'#$/()]/gu, "").slice(0, n);

/**
 * The shareable Trade Mirror card. It's drawn ONLY from what's in the URL (the share button fills it from your
 * own scan). It never looks a wallet up, so it can't be used to profile anyone.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ d: string }> }) {
  const m = unpackMirror((await ctx.params).d);
  const q = new URLSearchParams(m ? { h: m.h, a: m.a, t: m.t, x: m.x.join("|"), d: m.d != null ? String(m.d) : "", n: m.n != null ? String(m.n) : "" } : {});
  const handle = clip(q.get("h"), 40) || "anon";
  const archetype = clip(q.get("a"), 40) || "Balanced Lounger";
  const tagline = clip(q.get("t"), 110);
  const traits = (q.get("x") ?? "").split("|").map((s) => clip(s, 48)).filter(Boolean).slice(0, 4);
  const age = clip(q.get("d"), 8);
  const txs = clip(q.get("n"), 8);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, color: "#f4f0e8", fontFamily: "sans-serif", background: "radial-gradient(900px 500px at 85% 0%, rgba(139,92,255,0.45), transparent 60%), radial-gradient(700px 400px at 0% 100%, rgba(77,255,176,0.22), transparent 60%), #07060b" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 34, fontWeight: 800 }}>
            <div style={{ width: 34, height: 22, borderRadius: 12, background: "linear-gradient(180deg,#f5c15a,#ff5a2a)", display: "flex" }} />
            Sofadive · Trade Mirror
          </div>
          <div style={{ fontSize: 28, color: "#4dffb0" }}>{`${handle}.ai`}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 26, letterSpacing: 6, color: "#f5c15a", textTransform: "uppercase" }}>{"I'm a"}</div>
          <div style={{ fontSize: 104, fontWeight: 800, letterSpacing: -4, lineHeight: 1 }}>{archetype}</div>
          <div style={{ fontSize: 34, color: "rgba(244,240,232,0.72)", maxWidth: 1000 }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          {age ? <div style={{ display: "flex", padding: "12px 22px", borderRadius: 999, background: "rgba(245,193,90,0.16)", border: "1px solid rgba(245,193,90,0.5)", fontSize: 26 }}>{`${age} days on-chain`}</div> : null}
          {txs ? <div style={{ display: "flex", padding: "12px 22px", borderRadius: 999, background: "rgba(245,193,90,0.16)", border: "1px solid rgba(245,193,90,0.5)", fontSize: 26 }}>{`${txs} txs`}</div> : null}
          {traits.map((t) => (
            <div key={t} style={{ display: "flex", padding: "12px 22px", borderRadius: 999, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.18)", fontSize: 26 }}>{t}</div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
