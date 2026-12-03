import Link from "next/link";
import { GiftFriendPrompt } from "@/components/GiftFriendPrompt";

const FEATURES = [
  { n: "01", t: "Lost coins", d: "Unclaimed CAKE farm rewards, PancakeSwap v3 fees, Venus XVS and tokens that landed without you buying them. Each claim comes ready to sign." },
  { n: "02", t: "Approval Sweeper", d: "Every open allowance on your tokens, scored 0 to 100 for risk: unlimited amounts, unknown spenders, dollars in reach. One tap prepares the revoke." },
  { n: "03", t: "Dust Collector", d: "Bundle a pile of tiny balances into USDT or BNB in one PancakeSwap transaction. Live quotes, a minimum-out you choose, exact approvals only." },
  { n: "04", t: "Trade Mirror", d: "Your wallet's habits as an archetype, from wallet age to the hour you trade. Turn it into a card you can share without exposing your address." },
  { n: "05", t: "GiftBox", d: "Send USDT or BNB to any .ai Agent ID with a note. The contract checks the name on-chain and holds the gift until that Agent ID claims it." },
  { n: "06", t: "Agent mode", d: "Works from a browser wallet or a Binance Agentic Wallet. Type “scan my wallet” and Sofadive prepares the commands. Your agent previews each one and runs it only after you confirm." },
];

export default function Home() {
  return (
    <main className="wrap">
      <section className="hero">
        <div>
          <div className="eyebrow">Your wallet · BNB Chain · Agent ID</div>
          <h1 className="display" style={{ marginTop: 14 }}>
            Dive into your <em>wallet&apos;s sofa.</em>
          </h1>
          <p className="lede">
            Unclaimed rewards, forgotten approvals, crumbs of dust, gifts waiting for your name. Sofadive scans <b>your own</b> wallet, prepares every fix, and
            waits for you to confirm each one.
          </p>
          <div className="row">
            <Link href="/scan" className="btn">Scan my wallet</Link>
            <Link href="/scan?demo=1" className="btn ghost">See a live demo scan</Link>
            <Link href="/gift" className="btn ghost">Gift a friend&apos;s .ai</Link>
          </div>
          <p className="faint" style={{ fontSize: 13.5, marginTop: 14 }}>Needs an Agent ID (.ai) to take actions. Reading is free and read-only.</p>
        </div>
        <div className="sofa" aria-hidden>
          <div className="cushion back" />
          <div className="gap" />
          <div className="cushion" />
          <div className="coin" style={{ left: "18%", top: "12%" }}>CAKE</div>
          <div className="coin m" style={{ left: "46%", top: "6%", animationDelay: "-1.2s" }}>USDT</div>
          <div className="coin v" style={{ left: "72%", top: "16%", animationDelay: "-2.3s" }}>XVS</div>
          <div className="coin" style={{ left: "30%", top: "30%", width: 30, height: 30, fontSize: 9, animationDelay: "-3s" }}>BNB</div>
          <div className="coin m" style={{ left: "62%", top: "34%", width: 32, height: 32, fontSize: 9, animationDelay: "-.6s" }}>.ai</div>
        </div>
      </section>

      <section className="features">
        {FEATURES.map((f) => (
          <div key={f.n} className="card feature">
            <div className="n">{f.n}</div>
            <h3>{f.t}</h3>
            <p>{f.d}</p>
          </div>
        ))}
      </section>

      <GiftFriendPrompt />

      <section className="card" style={{ marginBottom: 20 }}>
        <div className="eyebrow">House rules</div>
        <h2 className="display" style={{ fontSize: "clamp(32px,6vw,50px)", margin: "10px 0 16px" }}>Your keys. Your clicks.</h2>
        <div className="rules">
          <div><b>Only your wallet.</b> A free read-only signature proves it&apos;s yours. There&apos;s no address search and no directory of anyone else.</div>
          <div><b>You sign everything.</b> Sofadive never holds a session that can transact. Each transaction opens in your wallet for you to confirm.</div>
          <div><b>No unlimited approvals.</b> Dust swaps approve the exact amount and nothing more. Revokes set allowances to zero.</div>
          <div><b>No owner, no fees.</b> The GiftBox contract is open source and verified, with no admin, pause or upgrade. Its code is the only rule.</div>
          <div><b>Swaps carry risk.</b> Prices move and thin pools slip. You pick the minimum you&apos;ll accept or the swap reverts.</div>
          <div><b>No yield promises.</b> Sofadive finds what&apos;s already yours. It doesn&apos;t sell returns or passive income.</div>
        </div>
      </section>
    </main>
  );
}
