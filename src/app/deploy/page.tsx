import type { Metadata } from "next";
import { DeployPanel } from "@/components/DeployPanel";

export const metadata: Metadata = { title: "Deploy GiftBox · Sofadive", robots: { index: false, follow: false } };

export default function DeployPage() {
  return (
    <main className="wrap" style={{ padding: "28px 18px 60px", maxWidth: 820 }}>
      <div className="eyebrow">One-time · open source</div>
      <h1 className="display" style={{ fontSize: "clamp(44px, 9vw, 80px)", margin: "10px 0 14px" }}>Deploy GiftBox</h1>
      <p className="muted">
        One transaction from <b>your own wallet</b> creates the GiftBox escrow on <b>BNB Chain</b>. Sofadive never sees a key or seed. You sign, and you pay the gas,
        a few US cents.
      </p>
      <DeployPanel />
    </main>
  );
}
