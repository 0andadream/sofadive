"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useDisconnect } from "wagmi";
import type { ScanResult, DustPlan } from "@/lib/scan/types";
import { DEMO_ADDRESS } from "@/lib/config";
import { KNOWN_SPENDERS } from "@/lib/addresses";
import { short, usd, qty, pct, watTime } from "@/lib/format";
import { authBody, SampleSession, useSession } from "./Session";
import { buildSampleScan } from "@/lib/sample";
import { ConnectGate } from "./ConnectGate";
import { TxRunner } from "./TxRunner";
import { CountUp } from "./CountUp";
import { CopyButton } from "./Copy";
import { GiftBox } from "./GiftBox";
import { AgentChat } from "./AgentChat";
import { packMirror } from "@/lib/mirrorShare";

export type Tab = "found" | "approvals" | "dust" | "mirror" | "gifts";

export function ScanApp() {
  const { session, setSession, ready } = useSession();
  const params = useSearchParams();
  useEffect(() => {
    if (ready && !session && params.get("demo")) setSession({ mode: "preview", address: DEMO_ADDRESS });
  }, [ready, session, params, setSession]);
  if (params.get("sample")) return <SampleSession address={DEMO_ADDRESS}><Dashboard key="sample" sample /></SampleSession>;
  if (!ready) return null;
  if (!session) return <main className="wrap dash"><ConnectGate /></main>;
  return <Dashboard key={session.address} />;
}

function Dashboard({ sample = false }: { sample?: boolean }) {
  const { session, setSession } = useSession();
  const { disconnect } = useDisconnect();
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>(() => (typeof window !== "undefined" && window.location.hash === "#gifts" ? "gifts" : "found"));
  const [pasteA, setPasteA] = useState("");
  const [pasteH, setPasteH] = useState("");

  const load = useCallback(
    async (opts: { fresh?: boolean; approvalsText?: string; historyText?: string } = {}) => {
      setLoading(true);
      setErr("");
      try {
        if (sample) {
          const j = await buildSampleScan();
          setScan(j);
          return j;
        }
        const r = await fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...authBody(session), ...opts }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "Scan failed");
        setScan(j);
        return j as ScanResult;
      } catch (e) {
        setErr((e as Error).message);
        return null;
      } finally {
        setLoading(false);
      }
    },
    [session, sample],
  );
  useEffect(() => {
    load();
  }, [load]);

  const blocked = scan && !scan.handle ? "Actions need an Agent ID on this wallet. Claim a .ai Agent ID first, then come back." : undefined;
  const riskyCount = scan?.approvals.filter((a) => a.level !== "low").length ?? 0;
  const claimable = scan?.found.filter((f) => f.status === "claimable") ?? [];

  const signOut = () => {
    if (session?.mode === "browser") disconnect();
    setSession(null);
  };

  if (!scan)
    return (
      <main className="wrap dash">
        {err ? (
          <div className="card stack" style={{ maxWidth: 560, margin: "40px auto" }}>
            <b>{err}</b>
            <div className="row"><button className="btn sm" onClick={() => load()}>Try again</button><button className="btn ghost sm" onClick={signOut}>Sign out</button></div>
          </div>
        ) : (
          <div className="scanning">
            <div className="radar" />
            <div className="display" style={{ fontSize: 34 }}>Diving into {short(session!.address)}…</div>
            <div className="muted">Checking farms, lending, approvals and every token you hold. About 10 seconds.</div>
          </div>
        )}
      </main>
    );

  return (
    <main className="wrap dash">
      <div className="spread" style={{ alignItems: "flex-start" }}>
        <div>
          <div className="eyebrow">
            {sample ? "Sample data · not a real wallet" : session!.mode === "preview" ? "Read-only demo · builder's own wallet" : session!.mode === "agent" ? "Agent mode · Agentic Wallet" : "Browser wallet"}{sample ? "" : ` · ${short(scan.address)}`}
          </div>
          <h1 className="gm" style={{ marginTop: 10 }}>
            gm {scan.handle ? <span>{scan.handle}.ai</span> : <span style={{ color: "var(--gold)" }}>friend</span>}
          </h1>
        </div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button className="btn ghost sm" disabled={loading} onClick={() => load({ fresh: true, approvalsText: pasteA, historyText: pasteH })}>{loading ? <span className="spin" /> : "Rescan"}</button>
          {sample ? <a className="btn ghost sm" href="/scan">Use my wallet</a> : <button className="btn ghost sm" onClick={signOut}>{session!.mode === "preview" ? "Use my wallet" : "Sign out"}</button>}
        </div>
      </div>
      {sample && (
        <div className="note">This is sample data to show every screen. The balances are made up and nothing is read from a wallet. The transactions are real calldata Sofadive would prepare, and your Agentic Wallet previews each one before you confirm.</div>
      )}
      {session!.mode === "preview" && (
        <div className="note">You&apos;re viewing a live, read-only scan of the builder&apos;s own wallet. Buttons that would send a transaction are off. Connect your own wallet to scan yours.</div>
      )}
      {!scan.handle && <div className="note red">{blocked}</div>}

      <div className="stats">
        <div className="stat"><div className="k">Wallet value</div><div className="v"><CountUp to={scan.portfolioUsd} format={usd} /></div><div className="faint" style={{ fontSize: 13 }}>{scan.holdings.length} token{scan.holdings.length === 1 ? "" : "s"}</div></div>
        <div className="stat"><div className="k">Found</div><div className="v mint"><CountUp to={claimable.reduce((s, f) => s + f.valueUsd, 0)} format={usd} /></div><div className="faint" style={{ fontSize: 13 }}>{claimable.length} claimable</div></div>
        <div className="stat"><div className="k">Risky approvals</div><div className="v" style={{ color: riskyCount ? "var(--danger)" : undefined }}>{riskyCount}</div><div className="faint" style={{ fontSize: 13 }}>{scan.approvals.length} open</div></div>
        <div className="stat"><div className="k">Dust</div><div className="v gold"><CountUp to={scan.dust.totalIn} format={usd} /></div><div className="faint" style={{ fontSize: 13 }}>{scan.dust.items.filter((i) => i.ok).length} swappable</div></div>
      </div>

      <div className="tabs" role="tablist">
        {([
          ["found", "Lost coins", scan.found.length],
          ["approvals", "Approvals", scan.approvals.length],
          ["dust", "Dust", scan.dust.items.length],
          ["mirror", "Mirror", null],
          ["gifts", "GiftBox", null],
        ] as const).map(([k, l, c]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}{c !== null && <span className="c">{c}</span>}</button>
        ))}
      </div>

      {tab === "found" && <FoundSection scan={scan} blocked={blocked} onDone={() => load({ fresh: true })} />}
      {tab === "approvals" && <ApprovalsSection scan={scan} blocked={blocked} paste={pasteA} setPaste={setPasteA} reload={(t) => load({ fresh: true, approvalsText: t, historyText: pasteH })} loading={loading} />}
      {tab === "dust" && <DustSection scan={scan} blocked={blocked} onDone={() => load({ fresh: true })} />}
      {tab === "mirror" && <MirrorSection scan={scan} paste={pasteH} setPaste={setPasteH} reload={(t) => load({ fresh: true, approvalsText: pasteA, historyText: t })} loading={loading} />}
      {tab === "gifts" && <GiftBox handle={scan.handle} holdings={scan.holdings} blocked={blocked} />}

      {scan.notes.length > 0 && <div className="faint" style={{ fontSize: 13 }}>{scan.notes.map((n) => <div key={n}>· {n}</div>)}</div>}
      <div className="faint" style={{ fontSize: 12.5 }}>Scanned {watTime(scan.scannedAt)}. Not financial advice. Sofadive prepares transactions; you decide and sign.</div>
      <AgentChat scan={scan} setTab={setTab} rescan={() => load({ fresh: true, approvalsText: pasteA, historyText: pasteH })} />
    </main>
  );
}

function Section({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub: string; children: React.ReactNode }) {
  return (
    <section className="card sec">
      <div className="eyebrow">{eyebrow}</div>
      <h2>{title}</h2>
      <p className="sub">{sub}</p>
      {children}
    </section>
  );
}

function FoundSection({ scan, blocked, onDone }: { scan: ScanResult; blocked?: string; onDone: () => void }) {
  const claim = scan.found.filter((f) => f.status === "claimable");
  const other = scan.found.filter((f) => f.status !== "claimable");
  return (
    <Section eyebrow="01 · Lost coins" title="Down the cushions" sub="Rewards that are already yours but still sitting in a contract, plus tokens that arrived without you buying them.">
      {!scan.found.length && (
        <div className="empty"><div className="big">🛋️</div><b>Nothing stuck in the cushions.</b><div>No pending CAKE farm rewards, PancakeSwap v3 fees or Venus XVS for this wallet right now.</div></div>
      )}
      <div className="list">
        {claim.map((f) => (
          <div key={f.id} className="item">
            <div className="spread"><span className="t">{f.title}</span><span className="mint mono">{usd(f.valueUsd)}</span></div>
            <div className="faint" style={{ fontSize: 13.5 }}>{f.source} · {f.detail}</div>
            {f.tx && <TxRunner txs={[f.tx]} blocked={blocked} cta="Claim" onDone={onDone} />}
          </div>
        ))}
      </div>
      {other.length > 0 && (
        <>
          <hr className="sep" />
          <div className="eyebrow" style={{ color: "var(--muted)" }}>Arrived without a buy · review before touching</div>
          <p className="faint" style={{ fontSize: 13.5 }}>Unrequested tokens are often spam bait. Never approve or visit a site a token name tells you to. Sofadive won&apos;t auto-claim or auto-sell these.</p>
          <div className="list">
            {other.slice(0, 30).map((f) => (
              <div key={f.id} className="item" style={{ gridTemplateColumns: "1fr auto", alignItems: "center" }}>
                <div><div className="t" style={{ fontSize: 14.5 }}>{f.title}</div><div className="faint" style={{ fontSize: 12.5 }}>{f.detail}</div></div>
                <span className="mono faint" style={{ fontSize: 13 }}>{usd(f.valueUsd)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </Section>
  );
}

function ApprovalsSection({ scan, blocked, paste, setPaste, reload, loading }: { scan: ScanResult; blocked?: string; paste: string; setPaste: (s: string) => void; reload: (t: string) => void; loading: boolean }) {
  const { session } = useSession();
  const risky = scan.approvals.filter((a) => a.level !== "low");
  return (
    <Section eyebrow="02 · Approval Sweeper" title="Who can spend your tokens" sub="Every live allowance Sofadive can see, scored 0–100. Revoking sets it to zero and costs a little gas.">
      {!scan.approvals.length && (
        <div className="empty"><div className="big">🧹</div><b>No open approvals found.</b><div>None of your tokens has an allowance to the {Object.keys(KNOWN_SPENDERS).length} BNB Chain routers, farms, lending markets and launchpads Sofadive checks.</div></div>
      )}
      {risky.length > 1 && !blocked && (
        <div className="note" style={{ marginBottom: 12 }}>
          {risky.length} risky approvals. Each revoke is its own transaction and opens in your wallet in turn.
          <div style={{ marginTop: 10 }}><TxRunner txs={risky.map((a) => a.tx)} blocked={blocked} /></div>
        </div>
      )}
      <div className="list">
        {scan.approvals.map((a) => (
          <div key={a.token + a.spender} className="item">
            <div className="spread">
              <span className="t">{a.tokenSymbol} → {a.spenderName}</span>
              <span className={`chip ${a.level}`}>{a.level} · {a.risk}</span>
            </div>
            <div className="meter"><i style={{ width: `${a.risk}%`, background: a.level === "high" ? "var(--danger)" : a.level === "medium" ? "var(--gold)" : "var(--mint)" }} /></div>
            <div className="faint" style={{ fontSize: 13 }}>
              Allowance {a.allowanceHuman} · {usd(a.exposureUsd)} in reach · {a.source === "agent" ? "from your Agentic Wallet" : "read on-chain"}
              <br />{a.reasons.join(" · ")}
            </div>
            <TxRunner txs={[a.tx]} blocked={blocked} cta="Revoke" />
          </div>
        ))}
      </div>
      {session?.mode === "agent" && (
        <>
          <hr className="sep" />
          <b style={{ fontSize: 14 }}>See every spender, not just known ones</b>
          <p className="faint" style={{ fontSize: 13.5, margin: "4px 0 8px" }}>Run this with your Agentic Wallet and paste the output. Sofadive scores each one and prepares the revoke.</p>
          <div className="spread"><pre className="cmd" style={{ flex: 1 }}>baw approvals list --binanceChainId 56 --json</pre><CopyButton text="baw approvals list --binanceChainId 56 --json" /></div>
          <textarea className="input" style={{ marginTop: 8 }} placeholder="Paste the JSON output" value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button className="btn sm" style={{ marginTop: 8 }} disabled={!paste.trim() || loading} onClick={() => reload(paste)}>Score these</button>
        </>
      )}
    </Section>
  );
}

function DustSection({ scan, blocked, onDone }: { scan: ScanResult; blocked?: string; onDone: () => void }) {
  const { session } = useSession();
  const [plan, setPlan] = useState<DustPlan>(scan.dust);
  const [target, setTarget] = useState<"USDT" | "BNB">("USDT");
  const [slip, setSlip] = useState(300);
  const [maxUsd, setMaxUsd] = useState(10);
  const [skip, setSkip] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ack, setAck] = useState(false);
  const dirty = target !== scan.dust.target || slip !== scan.dust.slippageBps || maxUsd !== 10 || skip.length > 0;

  async function requote() {
    setBusy(true);
    setErr("");
    setAck(false);
    try {
      const r = await fetch("/api/dust", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...authBody(session), target, slippageBps: slip, maxUsd, skip }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setPlan(j);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (dirty) requote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, slip, maxUsd, skip.join(",")]);

  const ok = plan.items.filter((i) => i.ok);
  return (
    <Section eyebrow="03 · Dust Collector" title="Sweep up the crumbs" sub="Small balances, quoted live on PancakeSwap and swapped together in one transaction.">
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="seg">{(["USDT", "BNB"] as const).map((t) => <button key={t} className={target === t ? "on" : ""} onClick={() => setTarget(t)}>To {t}</button>)}</div>
        <div className="seg">{[50, 100, 300, 500].map((b) => <button key={b} className={slip === b ? "on" : ""} onClick={() => setSlip(b)}>{b / 100}%</button>)}</div>
        <div className="seg">{[1, 10, 25].map((m) => <button key={m} className={maxUsd === m ? "on" : ""} onClick={() => setMaxUsd(m)}>≤${m}</button>)}</div>
        {busy && <span className="spin" />}
      </div>
      {err && <div className="danger">{err}</div>}
      {!plan.items.length ? (
        <div className="empty"><div className="big">✨</div><b>No dust.</b><div>No token in this wallet is worth between $0.02 and ${maxUsd} with a live PancakeSwap price.</div></div>
      ) : (
        <div className="list">
          {plan.items.map((i) => (
            <label key={i.token} className="item" style={{ gridTemplateColumns: "auto 1fr auto", alignItems: "center", opacity: i.ok ? 1 : 0.55, cursor: "pointer" }}>
              <input type="checkbox" checked={i.ok && !skip.includes(i.token)} disabled={!i.ok && !skip.includes(i.token)} onChange={(e) => setSkip((s) => (e.target.checked ? s.filter((x) => x !== i.token) : [...s, i.token]))} />
              <div>
                <div className="t" style={{ fontSize: 14.5 }}>{qty(i.qty)} {i.symbol}</div>
                <div className="faint" style={{ fontSize: 12.5 }}>{i.ok ? `≈ ${qty(i.quoteOutHuman)} ${target} · ${i.impactPct.toFixed(1)}% under market` : i.reason}</div>
              </div>
              <span className="mono" style={{ fontSize: 13 }}>{usd(i.valueUsd)}</span>
            </label>
          ))}
        </div>
      )}
      {ok.length > 0 && (
        <div className="stack" style={{ marginTop: 14 }}>
          <div className="spread"><span className="muted">You send</span><b>{usd(plan.totalIn)} across {ok.length} tokens</b></div>
          <div className="spread"><span className="muted">Quoted</span><b>{qty(plan.totalQuote)} {plan.target}</b></div>
          <div className="spread"><span className="muted">Minimum you accept</span><b className="gold">{qty(plan.minOut)} {plan.target}</b></div>
          <div className="note red">
            <b>Swap risk.</b> Quotes come from PancakeSwap pools right now and can move before your transaction lands. Thin pools can fill worse than the price
            shown. If you&apos;d get less than the minimum, the whole swap reverts and you only lose gas. Dust tokens may be illiquid or malicious, so untick anything you
            don&apos;t recognise. This isn&apos;t financial advice.
            <label className="row" style={{ marginTop: 8, cursor: "pointer" }}><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I understand and want to swap these.</label>
          </div>
          <TxRunner txs={plan.txs} blocked={blocked ?? (!ack ? "Tick the risk box above to unlock the swap." : undefined)} onDone={onDone} />
        </div>
      )}
    </Section>
  );
}

function MirrorSection({ scan, paste, setPaste, reload, loading }: { scan: ScanResult; paste: string; setPaste: (s: string) => void; reload: (t: string) => void; loading: boolean }) {
  const { session } = useSession();
  const m = scan.mirror;
  const share = useMemo(() => packMirror({ h: m.handle || "anon", a: m.archetype, t: m.tagline, x: m.traits.filter((t) => !/day-old wallet|months on-chain|transactions? sent/.test(t)).slice(0, 3), d: m.walletAgeDays, n: m.txCount }), [m]);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = `${origin}/m/${share}`;
  const tweet = `I'm a ${m.archetype} on BNB Chain. ${m.tagline}\n\nDive into your own wallet's sofa:`;
  return (
    <Section eyebrow="04 · Trade Mirror" title="What your wallet says about you" sub="Built from your holdings, approvals and on-chain history. The share card carries only what you see here, never your address.">
      <div className="grid2">
        <div className="mirror-card">
          <div className="spread"><span className="eyebrow">Trade Mirror</span><span className="mint mono" style={{ fontSize: 14 }}>{m.handle ? `${m.handle}.ai` : "no Agent ID"}</span></div>
          <div className="faint" style={{ marginTop: 18, fontFamily: "var(--mono)", fontSize: 12, letterSpacing: ".16em" }}>I&apos;M A</div>
          <div className="arch">{m.archetype}</div>
          <div className="muted">{m.tagline}</div>
          <div className="traits">{m.traits.map((t) => <span key={t}>{t}</span>)}</div>
        </div>
        <div className="stack">
          <div className="stats" style={{ gridTemplateColumns: "repeat(2,1fr)" }}>
            <div className="stat"><div className="k">On-chain since</div><div className="v" style={{ fontSize: 22 }}>{m.firstSeen ? new Date(m.firstSeen).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" }) : "—"}</div></div>
            <div className="stat"><div className="k">Txs sent</div><div className="v" style={{ fontSize: 22 }}>{m.txCount}</div></div>
            <div className="stat"><div className="k">Bought / arrived</div><div className="v" style={{ fontSize: 22 }}>{m.bought} / {m.received}</div></div>
            <div className="stat"><div className="k">24h move</div><div className="v" style={{ fontSize: 22, color: m.change24hPct >= 0 ? "var(--mint)" : "var(--danger)" }}>{pct(m.change24hPct)}</div></div>
            <div className="stat"><div className="k">Stables</div><div className="v" style={{ fontSize: 22 }}>{Math.round(m.stableShare * 100)}%</div></div>
            <div className="stat"><div className="k">Top bag</div><div className="v" style={{ fontSize: 22 }}>{m.topBag ? `${m.topBag.symbol} ${Math.round(m.topBag.share * 100)}%` : "—"}</div></div>
          </div>
          {m.agentIdClaimed && <div className="faint" style={{ fontSize: 13 }}>Agent ID claimed {watTime(new Date(m.agentIdClaimed).getTime())}</div>}
          {m.history && <div className="faint" style={{ fontSize: 13 }}>From your pasted history: {m.history.trades} swaps, {m.history.sends} sends, {m.history.receives} receives{m.history.topTokens.length ? `, mostly ${m.history.topTokens.join(", ")}` : ""}. Fees {m.history.feesBnb.toPrecision(3)} BNB.</div>}
          <div className="row">
            <a className="btn sm" href={`/api/mirror-card/${share}`} target="_blank" rel="noreferrer">Open card image</a>
            <CopyButton text={shareUrl} label="Copy share link" />
            <a className="btn ghost sm" href={`https://x.com/intent/post?text=${encodeURIComponent(tweet)}&url=${encodeURIComponent(shareUrl)}`} target="_blank" rel="noreferrer">Post on X</a>
          </div>
        </div>
      </div>
      {session?.mode === "agent" && (
        <>
          <hr className="sep" />
          <b style={{ fontSize: 14 }}>Sharpen it with your trade history</b>
          <p className="faint" style={{ fontSize: 13.5, margin: "4px 0 8px" }}>Paste the output and Sofadive adds your swap count, favourite hour and top tokens. It&apos;s used for this scan only.</p>
          <div className="spread"><pre className="cmd" style={{ flex: 1 }}>baw wallet tx-history --binanceChainId 56 --size 100 --json</pre><CopyButton text="baw wallet tx-history --binanceChainId 56 --size 100 --json" /></div>
          <textarea className="input" style={{ marginTop: 8 }} placeholder="Paste the JSON output" value={paste} onChange={(e) => setPaste(e.target.value)} />
          <button className="btn sm" style={{ marginTop: 8 }} disabled={!paste.trim() || loading} onClick={() => reload(paste)}>Add to my mirror</button>
        </>
      )}
    </Section>
  );
}
