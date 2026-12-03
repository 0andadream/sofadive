"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { encodeFunctionData, getAddress, isAddress, type Hex } from "viem";
import { useAccount, useConnect } from "wagmi";
import { GIFTS_ADDRESS } from "@/lib/config";
import { giftsAbi, type GiftView } from "@/lib/gifts";
import { signLinkClaim } from "@/lib/linkClaim";
import { bawPreviewCommand, type PreparedTx } from "@/lib/txs";
import { qty, watTime } from "@/lib/format";
import { useSession } from "./Session";
import { TxRunner } from "./TxRunner";
import { CopyButton } from "./Copy";

type PublicGift = Omit<GiftView, "sender" | "claimer" | "linkSigner">;

/** `/gift/sample`: an invented gift so the claim screen can be seen before any real gift exists. Not on chain. */
const SAMPLE_GIFT: PublicGift = {
  id: "sample", token: "0x55d398326f99059fF775485246999027B3197955", tokenSymbol: "USDT", decimals: 18, amount: "5000000000000000000", amountHuman: 5,
  createdAt: 1_796_300_000_000, expiresAt: 1_798_892_000_000, kind: "handle", status: "open", fromHandle: "matt1263", toHandle: "alice", claimerHandle: "", message: "Dinner is on me.",
};

function useGift(id: string) {
  const [g, setG] = useState<PublicGift | null>(id === "sample" ? SAMPLE_GIFT : null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (id === "sample") return;
    fetch(`/api/gift/${id}`).then(async (r) => {
      const j = await r.json();
      if (!r.ok) setErr(j.error);
      else setG(j);
    }).catch(() => setErr("Couldn't load the gift."));
  }, [id]);
  return { g, err };
}

function GiftHero({ g }: { g: PublicGift }) {
  return (
    <div className="mirror-card" style={{ textAlign: "center", padding: "36px 22px" }}>
      <div style={{ fontSize: 54 }}>🎁</div>
      <div className="eyebrow" style={{ marginTop: 8 }}>A gift from {g.fromHandle}.ai</div>
      <div className="arch" style={{ marginTop: 10 }}>{qty(g.amountHuman)} {g.tokenSymbol}</div>
      {g.message && <div style={{ fontSize: 18, maxWidth: 520, margin: "0 auto" }}>&ldquo;{g.message}&rdquo;</div>}
      <div className="faint" style={{ fontSize: 13, marginTop: 14 }}>
        {g.id === "sample" ? "Sample gift" : `Gift #${g.id}`} · {g.kind === "handle" ? `for ${g.toHandle}.ai` : "claim link"} · {g.status === "open" ? `open until ${watTime(g.expiresAt)}, then the sender can take it back` : g.status}
        {g.status === "claimed" && g.claimerHandle ? ` by ${g.claimerHandle}.ai` : ""}
      </div>
    </div>
  );
}

export function GiftClaim({ id }: { id: string }) {
  const { g, err } = useGift(id);
  const { session } = useSession();
  if (!GIFTS_ADDRESS) return <div className="card">GiftBox isn&apos;t live yet. <Link href="/deploy">Contract details</Link></div>;
  if (err) return <div className="card">{err}</div>;
  if (!g) return <div className="scanning"><div className="radar" /></div>;
  const tx: PreparedTx = { id: `claim-${g.id}`, kind: "claim", label: `Claim ${qty(g.amountHuman)} ${g.tokenSymbol}`, to: GIFTS_ADDRESS, data: encodeFunctionData({ abi: giftsAbi, functionName: "claim", args: [BigInt(g.id === "sample" ? 0 : g.id)] }), value: "0" };
  return (
    <div className="stack">
      {g.id === "sample" && <div className="note">Sample gift for illustration. It is not on chain and holds no funds. Real gifts get a number and a link like <code>/gift/12</code>.</div>}
      <GiftHero g={g} />
      {g.status === "open" && g.kind === "handle" && (
        <div className="card stack">
          <b>Only {g.toHandle}.ai can claim this.</b>
          {!session || session.mode === "preview" ? (
            <Link className="btn" href="/scan">Sign in with the wallet that holds {g.toHandle}.ai</Link>
          ) : (
            <TxRunner txs={[tx]} cta="Claim" />
          )}
          <span className="faint" style={{ fontSize: 13 }}>The contract checks the Agent ID registry when you claim. Any other wallet&apos;s claim reverts.</span>
        </div>
      )}
    </div>
  );
}

export function LinkClaim({ id }: { id: string }) {
  const { g, err } = useGift(id);
  const { address, isConnected } = useAccount();
  const { connectors, connect } = useConnect();
  const [key, setKey] = useState<Hex | null>(null);
  const [to, setTo] = useState("");
  const [tx, setTx] = useState<PreparedTx | null>(null);
  const [mode, setMode] = useState<"browser" | "agent">("browser");
  useEffect(() => {
    const k = new URLSearchParams(window.location.hash.slice(1)).get("k");
    if (k && /^0x[0-9a-fA-F]{64}$/.test(k)) setKey(k as Hex);
  }, []);
  useEffect(() => {
    if (address && mode === "browser") setTo(address);
  }, [address, mode]);
  if (!GIFTS_ADDRESS) return <div className="card">GiftBox isn&apos;t live yet.</div>;
  if (err) return <div className="card">{err}</div>;
  if (!g) return <div className="scanning"><div className="radar" /></div>;

  async function prepare() {
    if (!key || !isAddress(to)) return;
    const dest = getAddress(to);
    const sig = await signLinkClaim(key, GIFTS_ADDRESS as `0x${string}`, BigInt(g!.id), dest);
    setTx({ id: `link-${g!.id}`, kind: "claim", label: `Claim ${qty(g!.amountHuman)} ${g!.tokenSymbol} to ${dest.slice(0, 6)}…${dest.slice(-4)}`, to: GIFTS_ADDRESS as `0x${string}`, data: encodeFunctionData({ abi: giftsAbi, functionName: "claimWithLink", args: [BigInt(g!.id), dest, sig] }), value: "0", note: "The link's signature is bound to this address, so nobody can redirect it." });
  }

  return (
    <div className="stack">
      <GiftHero g={g} />
      {g.status === "open" && g.kind === "link" && (
        <div className="card stack">
          {!key ? (
            <div className="note red">This link is missing its claim key (the part after #). Ask the sender for the full link.</div>
          ) : (
            <>
              <b>Where should it go?</b>
              <div className="seg">
                <button className={mode === "browser" ? "on" : ""} onClick={() => setMode("browser")}>Browser wallet</button>
                <button className={mode === "agent" ? "on" : ""} onClick={() => setMode("agent")}>Agentic Wallet</button>
              </div>
              {mode === "browser" && !isConnected ? (
                connectors.slice(0, 2).map((c) => <button key={c.uid} className="btn ghost block" onClick={() => connect({ connector: c })}>{c.name === "Injected" ? "Connect browser wallet" : c.name}</button>)
              ) : (
                <input className="input mono" placeholder="Your BNB Chain address (0x…)" value={to} onChange={(e) => setTo(e.target.value.trim())} readOnly={mode === "browser"} />
              )}
              {!tx ? (
                <button className="btn block" disabled={!isAddress(to)} onClick={prepare}>Unwrap it</button>
              ) : mode === "browser" ? (
                <BrowserClaim tx={tx} />
              ) : (
                <div className="stack" style={{ gap: 8 }}>
                  <div className="spread"><b style={{ fontSize: 14 }}>Ask your agent to preview, then confirm</b><CopyButton text={bawPreviewCommand(getAddress(to), tx)} /></div>
                  <pre className="cmd">{bawPreviewCommand(getAddress(to), tx)}</pre>
                </div>
              )}
              <span className="faint" style={{ fontSize: 13 }}>Claiming costs a tiny bit of BNB gas. Don&apos;t have a wallet? Install any BNB Chain wallet, copy its address, and come back to this link.</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function BrowserClaim({ tx }: { tx: PreparedTx }) {
  // Link claims don't need a Sofadive sign-in: the link's key is the proof. The wallet still confirms the transaction.
  const { address } = useAccount();
  const { setSession, session } = useSession();
  useEffect(() => {
    if (address && (!session || session.mode !== "browser")) setSession({ mode: "browser", address });
  }, [address, session, setSession]);
  return <TxRunner txs={[tx]} cta="Claim to my wallet" />;
}
