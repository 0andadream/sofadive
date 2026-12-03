"use client";
import { useState } from "react";
import { bsc } from "wagmi/chains";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import type { Hex } from "viem";
import { bawAgentPrompt, bawPreviewCommand, type PreparedTx } from "@/lib/txs";
import { useSession } from "./Session";
import { CopyButton } from "./Copy";

type Step = { state: "idle" | "wallet" | "mining" | "done" | "error"; hash?: Hex; err?: string };

/**
 * Runs prepared transactions one by one. Browser wallet: each opens in the wallet for the user to confirm.
 * Agentic Wallet: shows the preview commands and a prompt that makes the agent preview each one and wait for "confirm".
 * Nothing is ever sent without the user's own confirmation, and nothing is batched behind their back.
 */
export function TxRunner({
  txs,
  blocked,
  cta = "Confirm in wallet",
  onDone,
  onHash,
}: {
  txs: PreparedTx[];
  blocked?: string;
  cta?: string;
  onDone?: () => void;
  onHash?: (tx: PreparedTx, hash: Hex) => void;
}) {
  const { session } = useSession();
  const { address, chainId } = useAccount();
  const { sendTransactionAsync } = useSendTransaction();
  const { switchChainAsync } = useSwitchChain();
  const pub = usePublicClient({ chainId: bsc.id });
  const [steps, setSteps] = useState<Record<string, Step>>({});
  const [showAgent, setShowAgent] = useState(false);

  if (!txs.length) return null;
  if (blocked) return <div className="note">{blocked}</div>;
  if (!session || session.mode === "preview") return <div className="note">This is the read-only demo. Connect your own wallet to act on your own scan.</div>;

  if (session.mode === "agent") {
    const prompt = bawAgentPrompt(session.address, txs);
    return (
      <div className="stack" style={{ gap: 10 }}>
        <div className="row">
          <CopyButton text={prompt} label={`Copy agent prompt (${txs.length} step${txs.length === 1 ? "" : "s"})`} className="btn sm" />
          <button className="btn ghost sm" onClick={() => setShowAgent((v) => !v)}>{showAgent ? "Hide" : "Show"} commands</button>
        </div>
        <p className="faint" style={{ margin: 0, fontSize: 13 }}>
          Paste into your Agentic Wallet agent. It runs <code>baw contract-call preview</code> for each step, shows you the balance changes and risk check, and
          only executes after you reply &ldquo;confirm&rdquo;.
        </p>
        {showAgent &&
          txs.map((t, i) => (
            <div key={t.id} className="stack" style={{ gap: 6 }}>
              <div className="spread"><b style={{ fontSize: 14 }}>{i + 1}. {t.label}</b><CopyButton text={bawPreviewCommand(session.address, t)} /></div>
              <pre className="cmd">{bawPreviewCommand(session.address, t)}</pre>
            </div>
          ))}
      </div>
    );
  }

  const wrongAccount = address && address.toLowerCase() !== session.address.toLowerCase();
  const nextIdx = txs.findIndex((t) => steps[t.id]?.state !== "done");

  async function run(t: PreparedTx) {
    setSteps((s) => ({ ...s, [t.id]: { state: "wallet" } }));
    try {
      if (chainId !== bsc.id) await switchChainAsync({ chainId: bsc.id });
      const hash = await sendTransactionAsync({ to: t.to, data: t.data, value: BigInt(t.value), chainId: bsc.id });
      onHash?.(t, hash);
      setSteps((s) => ({ ...s, [t.id]: { state: "mining", hash } }));
      const rc = await pub!.waitForTransactionReceipt({ hash, timeout: 120_000 });
      if (rc.status !== "success") throw new Error("Reverted on-chain. Nothing moved except gas.");
      setSteps((s) => ({ ...s, [t.id]: { state: "done", hash } }));
      if (txs[txs.length - 1].id === t.id) onDone?.();
    } catch (e) {
      const m = (e as Error).message.split("\n")[0];
      setSteps((s) => ({ ...s, [t.id]: { state: "error", err: /reject|denied/i.test(m) ? "You declined in your wallet." : m.slice(0, 140) } }));
    }
  }

  return (
    <div className="stack" style={{ gap: 8 }}>
      {wrongAccount && <div className="note red">Your wallet switched accounts. Switch back to the wallet you signed in with, or sign in again.</div>}
      {txs.map((t, i) => {
        const st = steps[t.id] ?? { state: "idle" };
        const busy = st.state === "wallet" || st.state === "mining";
        return (
          <div key={t.id} className="spread" style={{ alignItems: "flex-start" }}>
            <div style={{ fontSize: 14 }}>
              <b>{txs.length > 1 ? `${i + 1}. ` : ""}{t.label}</b>
              {t.note && <div className="faint" style={{ fontSize: 12.5 }}>{t.note}</div>}
              {st.hash && <a className="mono faint" style={{ fontSize: 12 }} href={`https://bscscan.com/tx/${st.hash}`} target="_blank" rel="noreferrer">{st.state === "done" ? "Confirmed" : "Pending"} ↗</a>}
              {st.err && <div className="danger" style={{ fontSize: 12.5 }}>{st.err}</div>}
            </div>
            <button className={`btn sm ${st.state === "done" ? "ghost" : ""}`} disabled={!!wrongAccount || busy || st.state === "done" || i !== nextIdx} onClick={() => run(t)}>
              {st.state === "wallet" ? "Check wallet…" : st.state === "mining" ? <span className="spin" /> : st.state === "done" ? "Done ✓" : txs.length > 1 ? `Step ${i + 1}` : cta}
            </button>
          </div>
        );
      })}
    </div>
  );
}
