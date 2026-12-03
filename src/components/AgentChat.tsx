"use client";
import { useEffect, useRef, useState } from "react";
import type { ScanResult } from "@/lib/scan/types";
import { usd } from "@/lib/format";
import type { Tab } from "./ScanApp";

type Msg = { who: "me" | "bot"; text: string };
const SUGGEST = ["scan my wallet", "any risky approvals?", "sweep my dust", "what did I miss?", "what's my mirror?", "gift 5 usdt to alice.ai"];

/** A small on-page agent. It reads your scan and points you at the right fix. It can't sign or send anything; only your wallet can. */
export function AgentChat({ scan, setTab, rescan }: { scan: ScanResult; setTab: (t: Tab) => void; rescan: () => Promise<ScanResult | null> }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [log, setLog] = useState<Msg[]>([{ who: "bot", text: `gm${scan.handle ? ` ${scan.handle}.ai` : ""}. Ask me to scan your wallet, check approvals, sweep dust, or send a gift. I prepare things; you confirm them in your wallet.` }]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [log, open]);

  function summary(s: ScanResult) {
    const claim = s.found.filter((f) => f.status === "claimable");
    const risky = s.approvals.filter((a) => a.level !== "low");
    const dust = s.dust.items.filter((i) => i.ok);
    const parts = [
      `Wallet value ${usd(s.portfolioUsd)} across ${s.holdings.length} token${s.holdings.length === 1 ? "" : "s"}.`,
      claim.length ? `💰 ${claim.length} claimable reward${claim.length === 1 ? "" : "s"} worth ${usd(claim.reduce((a, f) => a + f.valueUsd, 0))}.` : "💰 No unclaimed farm or lending rewards.",
      risky.length ? `⚠️ ${risky.length} risky approval${risky.length === 1 ? "" : "s"}. Top: ${risky[0].tokenSymbol} → ${risky[0].spenderName} (${risky[0].risk}/100).` : `🧹 ${s.approvals.length ? `${s.approvals.length} approvals, none risky.` : "No open approvals to known spenders."}`,
      dust.length ? `✨ ${dust.length} dust token${dust.length === 1 ? "" : "s"} worth ${usd(s.dust.totalIn)} can be swapped together.` : "✨ No dust worth sweeping.",
      `🪞 Mirror says: ${s.mirror.archetype}.`,
    ];
    return parts.join("\n");
  }

  async function answer(q: string) {
    const t = q.toLowerCase();
    if (/scan|check (my )?wallet|refresh|again/.test(t)) {
      setLog((l) => [...l, { who: "bot", text: "Diving in… (read-only)" }]);
      const fresh = await rescan();
      return summary(fresh ?? scan);
    }
    if (/approv|revoke|allowance|drain|spender/.test(t)) {
      setTab("approvals");
      const risky = scan.approvals.filter((a) => a.level !== "low");
      if (!scan.approvals.length) return "No open approvals to the BNB Chain routers, farms and launchpads I check. If you use an Agentic Wallet, paste `baw approvals list` output on the Approvals tab and I'll score every spender.";
      return `${scan.approvals.length} open, ${risky.length} risky.\n${scan.approvals.slice(0, 4).map((a) => `· ${a.tokenSymbol} → ${a.spenderName}: ${a.risk}/100 (${a.allowanceHuman})`).join("\n")}\nI opened the Approvals tab. Each revoke opens in your wallet for you to confirm.`;
    }
    if (/dust|sweep|crumb|small/.test(t)) {
      setTab("dust");
      const ok = scan.dust.items.filter((i) => i.ok);
      if (!ok.length) return "No dust worth sweeping right now. Nothing between $0.02 and $10 has a live PancakeSwap route.";
      return `${ok.length} tokens worth ${usd(scan.dust.totalIn)} → about ${scan.dust.totalQuote.toFixed(4)} ${scan.dust.target}, minimum ${scan.dust.minOut.toFixed(4)} at ${(scan.dust.slippageBps / 100).toFixed(1)}% slippage. Swaps carry risk: read the warning on the Dust tab before you confirm.`;
    }
    if (/claim|reward|miss|lost|airdrop|found|unclaimed|farm|venus|cake/.test(t)) {
      setTab("found");
      const c = scan.found.filter((f) => f.status === "claimable");
      const r = scan.found.filter((f) => f.status !== "claimable");
      return [
        c.length ? `${c.length} claimable:\n${c.map((f) => `· ${f.title} (${usd(f.valueUsd)}), ${f.source}`).join("\n")}` : "Nothing claimable on PancakeSwap farms, v3 positions or Venus right now.",
        r.length ? `${r.length} token${r.length === 1 ? "" : "s"} arrived without a buy. Treat them as possible spam: don't approve anything they point you to.` : "",
      ].filter(Boolean).join("\n\n");
    }
    if (/mirror|habit|archetype|who am i|personality|card/.test(t)) {
      setTab("mirror");
      return `You're a ${scan.mirror.archetype}. ${scan.mirror.tagline}\n${scan.mirror.traits.map((x) => `· ${x}`).join("\n")}\nThe Mirror tab has a share card that never includes your address.`;
    }
    const g = t.match(/gift\s+([\d.]+)\s*(usdt|bnb)?\s*(?:to\s+)?@?([a-z0-9_-]+)(?:\.ai)?/);
    if (/gift|send|tip/.test(t)) {
      setTab("gifts");
      if (!scan.handle) return "Gifting needs an Agent ID on your wallet, so the recipient sees who it's from. Claim a .ai Agent ID first.";
      return g
        ? `Opened GiftBox. Put ${g[3]}.ai as the recipient, ${g[1]} ${(g[2] ?? "usdt").toUpperCase()} as the amount, and add a note. I'll check the name exists. The gift waits in the contract until ${g[3]}.ai claims it, and you can take it back if it's unclaimed when it expires.`
        : "Opened GiftBox. Pick an Agent ID or make a claim link, choose USDT or BNB, and add a note.";
    }
    if (/help|what can you/.test(t)) return "Try: scan my wallet · any risky approvals? · sweep my dust · what did I miss? · what's my mirror? · gift 5 usdt to alice.ai";
    if (/yield|earn|passive|apy|profit/.test(t)) return "I don't do yield or returns. I find what's already yours, clean up risk, and help you send gifts.";
    return "I can scan your wallet, check approvals, sweep dust, find rewards, read your mirror, or set up a gift. Try “scan my wallet”.";
  }

  async function send(q: string) {
    if (!q.trim()) return;
    setInput("");
    setLog((l) => [...l, { who: "me", text: q }]);
    const a = await answer(q);
    setLog((l) => [...l, { who: "bot", text: a }]);
  }

  if (!open)
    return (
      <div className="chat-fab">
        <button className="btn" onClick={() => setOpen(true)}>💬 Ask Sofadive</button>
      </div>
    );
  return (
    <div className="chat" role="dialog" aria-label="Sofadive agent">
      <div className="spread" style={{ padding: "12px 14px", borderBottom: "1px solid var(--line)" }}>
        <b>Sofadive agent</b>
        <button className="btn ghost sm" onClick={() => setOpen(false)}>Close</button>
      </div>
      <div className="log">
        {log.map((m, i) => <div key={i} className={`bubble ${m.who}`}>{m.text}</div>)}
        <div ref={end} />
      </div>
      <div className="sugg">{SUGGEST.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="input" placeholder="scan my wallet" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className="btn sm" type="submit">Send</button>
      </form>
    </div>
  );
}
