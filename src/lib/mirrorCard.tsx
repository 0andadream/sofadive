import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

const clip = (s: string | null | undefined, n: number) => (s ?? "").replace(/[^\p{L}\p{N} .,:%+\-'#$/()]/gu, "").slice(0, n);
type Font = { name: string; data: ArrayBuffer; weight: 400 | 600 | 800; style: "normal" };
let fonts: Promise<Font[]> | null = null;

function loadFonts(): Promise<Font[]> {
  if (!fonts) {
    const f = (pkg: string, file: string) => readFile(join(process.cwd(), "node_modules/@fontsource", pkg, "files", file)).then((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    fonts = Promise.all([
      f("bricolage-grotesque", "bricolage-grotesque-latin-800-normal.woff").then((data) => ({ name: "Bricolage", data, weight: 800 as const, style: "normal" as const })),
      f("instrument-sans", "instrument-sans-latin-400-normal.woff").then((data) => ({ name: "Instrument", data, weight: 400 as const, style: "normal" as const })),
      f("dm-mono", "dm-mono-latin-400-normal.woff").then((data) => ({ name: "DMMono", data, weight: 400 as const, style: "normal" as const })),
    ]).catch(() => []);
  }
  return fonts;
}

/**
 * The shareable Trade Mirror card. Drawn ONLY from the values passed in (which come from the share URL).
 * It never looks a wallet up, so it can't be used to profile anyone.
 */
export async function mirrorCard(input: { h?: string; a?: string; t?: string; x?: string[]; d?: string | number | null; n?: string | number | null }) {
  const handle = clip(input.h, 40) || "anon";
  const archetype = clip(input.a, 40) || "Balanced Lounger";
  const tagline = clip(input.t, 110);
  const traits = (input.x ?? []).map((s) => clip(s, 48)).filter(Boolean).slice(0, 3);
  const age = clip(input.d != null ? String(input.d) : "", 8);
  const txs = clip(input.n != null ? String(input.n) : "", 8);
  const chip = (bg: string, border: string) => ({ display: "flex", padding: "12px 24px", borderRadius: 999, background: bg, border: `1px solid ${border}`, fontSize: 26 });
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 64, color: "#f4f0e8", fontFamily: "Instrument", background: "radial-gradient(900px 500px at 85% 0%, rgba(139,92,255,0.5), transparent 60%), radial-gradient(700px 400px at 0% 100%, rgba(77,255,176,0.22), transparent 60%), #07060b" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 36, fontFamily: "Bricolage", letterSpacing: -1 }}>
            <div style={{ width: 38, height: 24, borderRadius: 12, background: "linear-gradient(180deg,#f5c15a,#ff5a2a)", display: "flex", boxShadow: "0 7px 0 -2px #8b5cff" }} />
            {"Sofadive"}
          </div>
          <div style={{ display: "flex", fontSize: 30, color: "#4dffb0", fontFamily: "DMMono" }}>{`${handle}.ai`}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 6, color: "#f5c15a", fontFamily: "DMMono" }}>{"TRADE MIRROR · I'M A"}</div>
          <div style={{ display: "flex", fontSize: 116, fontFamily: "Bricolage", letterSpacing: -5, lineHeight: 1 }}>{archetype}</div>
          <div style={{ display: "flex", fontSize: 34, color: "rgba(244,240,232,0.72)", maxWidth: 1000 }}>{tagline}</div>
        </div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {age ? <div style={chip("rgba(245,193,90,0.16)", "rgba(245,193,90,0.5)")}>{`${age} days on-chain`}</div> : null}
          {txs ? <div style={chip("rgba(245,193,90,0.16)", "rgba(245,193,90,0.5)")}>{`${txs} txs sent`}</div> : null}
          {traits.map((t) => (
            <div key={t} style={chip("rgba(255,255,255,0.06)", "rgba(255,255,255,0.18)")}>{t}</div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await loadFonts() },
  );
}
