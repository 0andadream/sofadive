/** Mirror share payload, packed into the URL path so links stay clean. It holds only what the card shows. */
export type MirrorShare = { h: string; a: string; t: string; x: string[]; d?: number | null; n?: number };

export function packMirror(m: MirrorShare): string {
  const json = JSON.stringify(m);
  const b64 = typeof btoa === "function" ? btoa(unescape(encodeURIComponent(json))) : Buffer.from(json, "utf8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unpackMirror(s: string): MirrorShare | null {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob === "function" ? decodeURIComponent(escape(atob(b64))) : Buffer.from(b64, "base64").toString("utf8");
    const j = JSON.parse(json);
    if (typeof j?.a !== "string") return null;
    return { h: String(j.h ?? "").slice(0, 40), a: j.a.slice(0, 40), t: String(j.t ?? "").slice(0, 110), x: Array.isArray(j.x) ? j.x.slice(0, 4).map((v: unknown) => String(v).slice(0, 48)) : [], d: typeof j.d === "number" ? j.d : null, n: typeof j.n === "number" ? j.n : undefined };
  } catch {
    return null;
  }
}
