import type { Metadata } from "next";
import Link from "next/link";
import { unpackMirror } from "@/lib/mirrorShare";

type P = { params: Promise<{ d: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { d } = await params;
  const m = unpackMirror(d);
  const title = m ? `${m.h}.ai is a ${m.a} · Sofadive` : "Trade Mirror · Sofadive";
  return { title, description: m?.t, openGraph: { title, images: [`/api/mirror-card/${d}`] }, twitter: { card: "summary_large_image", title, images: [`/api/mirror-card/${d}`] } };
}

export default async function MirrorShare({ params }: P) {
  const { d } = await params;
  const m = unpackMirror(d);
  return (
    <main className="wrap" style={{ padding: "24px 18px 40px", maxWidth: 900 }}>
      {m ? (
        <div className="stack">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/mirror-card/${d}`} alt={`${m.h}.ai: ${m.a}`} style={{ width: "100%", borderRadius: 24, border: "1px solid var(--line)" }} />
          <div className="spread">
            <span className="muted">Shared from Sofadive&apos;s Trade Mirror. No wallet address is attached.</span>
            <Link href="/scan" className="btn">Read my own wallet</Link>
          </div>
        </div>
      ) : (
        <div className="card">That card link is broken. <Link href="/scan">Make your own.</Link></div>
      )}
    </main>
  );
}
