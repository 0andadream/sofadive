"use client";
import { useEffect, useMemo, useState } from "react";
import { buildGiftFriendPrompt, giftPromptProblem, type GiftToken } from "@/lib/giftPrompt";
import { isPlausibleHandle, normalizeHandle } from "@/lib/agentid";
import { CopyButton } from "./Copy";

const DEFAULTS = { toHandle: "alice.ai", token: "USDT" as GiftToken, amount: "1", message: "A gift from your sofa." };

/** Prominent copy-paste box: fills a tested Agentic Wallet prompt from the friend's .ai, token and amount. */
export function GiftFriendPrompt({ id = "gift-prompt" }: { id?: string }) {
  const [toHandle, setToHandle] = useState(DEFAULTS.toHandle);
  const [token, setToken] = useState<GiftToken>(DEFAULTS.token);
  const [amount, setAmount] = useState(DEFAULTS.amount);
  const [message, setMessage] = useState(DEFAULTS.message);
  const [exists, setExists] = useState<boolean | null>(null);

  const handle = normalizeHandle(toHandle);
  const problem = giftPromptProblem({ toHandle, token, amount, message });
  const prompt = useMemo(() => {
    if (problem) return "";
    try {
      return buildGiftFriendPrompt({ toHandle, token, amount, message });
    } catch {
      return "";
    }
  }, [toHandle, token, amount, message, problem]);

  useEffect(() => {
    setExists(null);
    if (!isPlausibleHandle(handle)) return;
    const t = setTimeout(() => {
      fetch(`/api/handle/${encodeURIComponent(handle)}`)
        .then((r) => r.json())
        .then((j) => setExists(j?.exists ?? null))
        .catch(() => setExists(null));
    }, 350);
    return () => clearTimeout(t);
  }, [handle]);

  return (
    <section id={id} className="card glow gift-prompt">
      <div className="eyebrow">GiftBox · Agentic Wallet</div>
      <h2 className="display" style={{ fontSize: "clamp(36px, 7vw, 64px)", margin: "8px 0 10px" }}>
        Gift a friend&apos;s .ai
      </h2>
      <p className="muted" style={{ margin: "0 0 18px", maxWidth: 640 }}>
        Fill in the name, token and amount, copy the prompt, and paste it into your Binance Agentic Wallet agent. The agent
        checks that {handle || "your friend"}.ai exists, approves exactly the USDT if needed, calls GiftBox, and gives you the
        claim link. You confirm every step in your own wallet.
      </p>

      <div className="stack" style={{ gap: 12 }}>
        <label className="stack" style={{ gap: 6 }}>
          <span className="faint" style={{ fontSize: 13 }}>Friend&apos;s Agent ID</span>
          <input className="input" placeholder="alice.ai" value={toHandle} onChange={(e) => setToHandle(e.target.value)} autoCapitalize="none" spellCheck={false} />
          <span style={{ fontSize: 13 }} className={exists ? "mint" : "faint"}>
            {exists === true
              ? `✓ ${handle}.ai is a real Agent ID`
              : exists === false
                ? `✗ ${handle}.ai isn't registered yet`
                : "Checked against the Agent ID registry. The prompt never asks for, or shows, the wallet behind the name."}
          </span>
        </label>

        <div className="row" style={{ flexWrap: "nowrap", alignItems: "flex-end" }}>
          <label className="stack" style={{ gap: 6, flex: 1 }}>
            <span className="faint" style={{ fontSize: 13 }}>Amount</span>
            <input className="input" inputMode="decimal" placeholder="1" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
          </label>
          <div className="seg" style={{ marginBottom: 2 }}>
            {(["USDT", "BNB"] as const).map((t) => (
              <button key={t} type="button" className={token === t ? "on" : ""} onClick={() => setToken(t)}>
                {t}
              </button>
            ))}
          </div>
        </div>

        <label className="stack" style={{ gap: 6 }}>
          <span className="faint" style={{ fontSize: 13 }}>Note (optional, public on-chain)</span>
          <input className="input" placeholder="A gift from your sofa." value={message} onChange={(e) => setMessage(e.target.value)} maxLength={280} />
        </label>

        {problem ? (
          <div className="note">{problem}</div>
        ) : (
          <>
            <div className="spread" style={{ alignItems: "center" }}>
              <span className="faint" style={{ fontSize: 13 }}>Prompt for your Agentic Wallet</span>
              <CopyButton text={prompt} label="Copy prompt" className="btn sm" />
            </div>
            <pre className="cmd prompt-box">{prompt}</pre>
            <p className="faint" style={{ margin: 0, fontSize: 13.5 }}>
              This prompt only ever asks for signatures in your own wallet. It never asks for a seed phrase, recovery phrase, or private key.
              Developer Mode has to be on. Your agent previews each call and waits for you to type &ldquo;confirm&rdquo;.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
