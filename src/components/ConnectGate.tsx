"use client";
import { useMemo, useState } from "react";
import { getAddress, isAddress, type Address } from "viem";
import { useAccount, useConnect, useDisconnect, useSignTypedData } from "wagmi";
import { bawTypedDataPayload, normalizeSignature, signInDomain, signInMessage, signInTypes } from "@/lib/auth";
import { DEMO_ADDRESS } from "@/lib/config";
import { short } from "@/lib/format";
import { useSession } from "./Session";
import { CopyButton } from "./Copy";

function findSig(text: string): { signature?: string; recovery?: string } {
  const t = text.trim();
  try {
    const j = JSON.parse(t);
    const walk = (o: unknown): { signature?: string; recovery?: string } => {
      if (!o || typeof o !== "object") return {};
      const r = o as Record<string, unknown>;
      if (typeof r.signature === "string") return { signature: r.signature, recovery: typeof r.signatureRecovery === "string" ? r.signatureRecovery : undefined };
      for (const v of Object.values(r)) {
        const f = walk(v);
        if (f.signature) return f;
      }
      return {};
    };
    return walk(j);
  } catch {
    return { signature: t };
  }
}

export function ConnectGate() {
  const { setSession } = useSession();
  const [tab, setTab] = useState<"browser" | "agent">("browser");
  return (
    <div className="card glow stack" style={{ maxWidth: 640, margin: "0 auto", gap: 16 }}>
      <div>
        <div className="eyebrow">Step 1 · prove it&apos;s your wallet</div>
        <h2 className="display" style={{ fontSize: "clamp(34px,7vw,52px)", margin: "8px 0 6px" }}>Connect to dive</h2>
        <p className="muted" style={{ margin: 0 }}>
          A free sign-in signature (no gas, can&apos;t move funds) shows you own the wallet. Sofadive only ever scans that wallet.
        </p>
      </div>
      <div className="seg" role="tablist">
        <button className={tab === "browser" ? "on" : ""} onClick={() => setTab("browser")}>Browser wallet</button>
        <button className={tab === "agent" ? "on" : ""} onClick={() => setTab("agent")}>Agentic Wallet</button>
      </div>
      {tab === "browser" ? <BrowserConnect /> : <AgentConnect />}
      <hr className="sep" style={{ margin: "4px 0" }} />
      <div className="spread">
        <span className="faint" style={{ fontSize: 13.5 }}>Just looking? The builder&apos;s own wallet has a read-only demo.</span>
        <button className="btn ghost sm" onClick={() => setSession({ mode: "preview", address: DEMO_ADDRESS })}>Open demo</button>
      </div>
    </div>
  );
}

function BrowserConnect() {
  const { setSession } = useSession();
  const { address, isConnected, connector } = useAccount();
  const { connectors, connect, isPending, error } = useConnect();
  const { disconnect } = useDisconnect();
  const { signTypedDataAsync, isPending: signing } = useSignTypedData();
  const [err, setErr] = useState("");

  const list = useMemo(() => {
    const seen = new Set<string>();
    return connectors.filter((c) => (seen.has(c.name) ? false : (seen.add(c.name), true)));
  }, [connectors]);

  async function signIn() {
    if (!address) return;
    setErr("");
    const issuedAt = Date.now();
    try {
      const signature = await signTypedDataAsync({ domain: signInDomain, types: signInTypes, primaryType: "SignIn", message: signInMessage(address, issuedAt) });
      setSession({ mode: "browser", address: getAddress(address), proof: { issuedAt, signature } });
    } catch (e) {
      const m = (e as Error).message.split("\n")[0];
      setErr(/reject|denied/i.test(m) ? "You declined the signature." : m.slice(0, 160));
    }
  }

  if (!isConnected)
    return (
      <div className="stack" style={{ gap: 10 }}>
        {list.map((c) => (
          <button key={c.uid} className="btn ghost block" disabled={isPending} onClick={() => connect({ connector: c })}>
            {c.name === "Injected" ? "Browser wallet (MetaMask, Rabby, Binance Wallet, OKX…)" : c.name}
          </button>
        ))}
        {!list.some((c) => c.type === "walletConnect") && (
          <p className="faint" style={{ fontSize: 13, margin: 0 }}>On mobile, open this page inside your wallet app&apos;s browser. Sofadive never uses QR or pairing-code logins.</p>
        )}
        {error && <div className="danger" style={{ fontSize: 14 }}>{error.message.split("\n")[0]}</div>}
      </div>
    );
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="spread">
        <span className="mono" style={{ fontSize: 14 }}>{connector?.name}: {short(address!)}</span>
        <button className="btn ghost sm" onClick={() => disconnect()}>Switch</button>
      </div>
      <button className="btn block" disabled={signing} onClick={signIn}>{signing ? "Check your wallet…" : "Sign in (free, read-only)"}</button>
      {err && <div className="danger" style={{ fontSize: 14 }}>{err}</div>}
    </div>
  );
}

function AgentConnect() {
  const { setSession } = useSession();
  const [addr, setAddr] = useState("");
  const [issuedAt] = useState(() => Date.now());
  const [out, setOut] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = isAddress(addr.trim());
  const payload = valid ? bawTypedDataPayload(getAddress(addr.trim()), issuedAt) : "";
  const cmd = valid ? `baw sign-message preview --binanceChainId 56 --signType EIP712 --message '${payload}' --json` : "";
  const prompt = valid
    ? `Sign me in to Sofadive with my Agentic Wallet. Run this preview, show me exactly what I'm signing, and only after I say "confirm" run \`baw sign-message execute --requestId <id> --json\`. Then give me the full JSON output.\n\n${cmd}`
    : "";

  async function finish() {
    setErr("");
    const { signature, recovery } = findSig(out);
    const sig = signature ? normalizeSignature(signature, recovery ?? "01") : null;
    if (!sig) return setErr("Couldn't find a signature in that. Paste the whole JSON from `baw sign-message execute`.");
    setBusy(true);
    const address = getAddress(addr.trim()) as Address;
    const proof = { issuedAt, signature: sig };
    const check = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, proof }) }).catch(() => null);
    setBusy(false);
    if (!check || !check.ok) {
      // the recovery byte might be the other parity
      const alt = normalizeSignature(signature!, recovery === "00" ? "01" : "00");
      if (alt && alt !== sig) {
        const c2 = await fetch("/api/auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, proof: { issuedAt, signature: alt } }) }).catch(() => null);
        if (c2?.ok) return setSession({ mode: "agent", address, proof: { issuedAt, signature: alt } });
      }
      return setErr("That signature isn't from this wallet. Check the address and sign again.");
    }
    setSession({ mode: "agent", address, proof });
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>
        For a <b>Binance Agentic Wallet</b> driven by <code>baw</code>. Developer Mode must be on (Binance App → Agentic Wallet → Settings). Your agent signs, you approve.
      </p>
      <input className="input mono" placeholder="Your Agentic Wallet address (0x…)" value={addr} onChange={(e) => setAddr(e.target.value)} spellCheck={false} />
      {valid && (
        <>
          <div className="spread"><b style={{ fontSize: 14 }}>1. Ask your agent to sign</b><CopyButton text={prompt} label="Copy prompt" className="btn sm" /></div>
          <pre className="cmd">{cmd}</pre>
          <b style={{ fontSize: 14 }}>2. Paste the execute output</b>
          <textarea className="input" placeholder='{"success":true,"data":{"signature":"…","signatureRecovery":"01"}}' value={out} onChange={(e) => setOut(e.target.value)} />
          <button className="btn block" disabled={!out.trim() || busy} onClick={finish}>{busy ? "Checking…" : "Sign in"}</button>
          {err && <div className="danger" style={{ fontSize: 14 }}>{err}</div>}
        </>
      )}
    </div>
  );
}
