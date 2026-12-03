"use client";
import { useEffect, useState } from "react";
import type { Hex } from "viem";
import { bsc } from "wagmi/chains";
import { useAccount, useConnect, useSendTransaction, useSwitchChain, useWaitForTransactionReceipt } from "wagmi";
import { CREATE2_DEPLOYER, DEPLOY_SALT, constructorArgs, deployCalldata, giftsArtifact, predictedGiftsAddress } from "@/lib/gifts";
import { AGENT_ID_REGISTRY } from "@/lib/addresses";
import { DEMO_ADDRESS, GIFTS_ADDRESS } from "@/lib/config";
import { short } from "@/lib/format";
import { CopyButton } from "./Copy";

type Quote = { deployed: boolean; gas: string; costBnb: string; balanceBnb: string | null; enough: boolean | null; estimateError: string | null; gasPrice: string };

export function DeployPanel() {
  const { address, isConnected, chainId } = useAccount();
  const { connectors, connect } = useConnect();
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync, isPending } = useSendTransaction();
  const [from, setFrom] = useState<string>(DEMO_ADDRESS);
  const [q, setQ] = useState<Quote | null>(null);
  const [typed, setTyped] = useState("");
  const [hash, setHash] = useState<Hex | undefined>();
  const [err, setErr] = useState("");
  const rc = useWaitForTransactionReceipt({ hash, chainId: bsc.id });

  useEffect(() => {
    if (address) setFrom(address);
  }, [address]);
  useEffect(() => {
    fetch(`/api/deploy/quote?from=${from}`).then((r) => r.json()).then(setQ).catch(() => setQ(null));
  }, [from, rc.data]);

  const cmd = `baw contract-call preview --binanceChainId 56 --from ${from} --to ${CREATE2_DEPLOYER} --value 0 --inputData ${deployCalldata} --json`;
  const prompt = `Deploy the Sofadive GiftBox contract from my Agentic Wallet on BNB Chain. Run this preview and show me the parsed call, gas and every risk item. It calls the public CREATE2 deployer ${CREATE2_DEPLOYER} and should create a contract at ${predictedGiftsAddress}. Only run \`baw contract-call execute --requestId <id> --json\` after I reply "confirm".\n\n${cmd}`;

  async function deploy() {
    setErr("");
    try {
      if (chainId !== bsc.id) await switchChainAsync({ chainId: bsc.id });
      const h = await sendTransactionAsync({ to: CREATE2_DEPLOYER, data: deployCalldata, value: 0n, chainId: bsc.id, gas: q ? BigInt(q.gas) : 2_300_000n });
      setHash(h);
    } catch (e) {
      const m = (e as Error).message.split("\n")[0];
      setErr(/reject|denied/i.test(m) ? "You declined in your wallet." : m.slice(0, 200));
    }
  }

  const deployed = q?.deployed;
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card stack">
        <div className="spread"><span className="muted">Contract</span><b>{giftsArtifact.contract}</b></div>
        <div className="spread"><span className="muted">Will live at</span><span className="row"><code style={{ fontSize: 13 }}>{short(predictedGiftsAddress)}</code><CopyButton text={predictedGiftsAddress} /></span></div>
        <div className="spread"><span className="muted">Status</span>{deployed ? <a className="mint" href={`https://bscscan.com/address/${predictedGiftsAddress}#code`} target="_blank" rel="noreferrer">Deployed ↗</a> : <span className="gold">Not deployed yet</span>}</div>
        <div className="spread"><span className="muted">Estimated cost</span><b>{q ? `${Number(q.costBnb).toFixed(6)} BNB` : "…"}</b></div>
        <div className="spread"><span className="muted">{short(from)} balance</span><b className={q?.enough === false ? "danger" : ""}>{q?.balanceBnb ? `${Number(q.balanceBnb).toFixed(6)} BNB` : "…"}</b></div>
        {q?.enough === false && <div className="note red">Not enough BNB for gas. Top up about 0.001 BNB first.</div>}
        {q?.enough && Number(q.balanceBnb) < Number(q.costBnb) * 3 && <div className="note">Balance covers it, but only just. A 0.001 BNB top-up leaves room if gas ticks up.</div>}
        {GIFTS_ADDRESS && <div className="note mint">The site is already pointed at {short(GIFTS_ADDRESS)}.</div>}
        <div className="faint" style={{ fontSize: 13 }}>
          No owner, no admin, no fee, no pause, no upgrade. The only constructor input is the Agent ID registry {short(AGENT_ID_REGISTRY)}. Because nobody owns it, it
          doesn&apos;t matter which wallet sends the deploy. The address is fixed by CREATE2 (salt <code>keccak256(&quot;sofadive.gifts.v1&quot;)</code>).
        </div>
      </div>

      {!deployed && (
        <div className="card stack">
          <div className="eyebrow">Route A · Agentic Wallet</div>
          <p className="muted" style={{ margin: 0 }}>Developer Mode on. Paste this to your agent. It previews, you read it, you confirm.</p>
          <div className="row"><CopyButton text={prompt} label="Copy agent prompt" className="btn sm" /><CopyButton text={cmd} label="Copy raw command" /></div>
          <pre className="cmd" style={{ maxHeight: 120 }}>{cmd.slice(0, 260)}…</pre>
        </div>
      )}

      {!deployed && (
        <div className="card stack">
          <div className="eyebrow">Route B · Browser wallet</div>
          {!isConnected ? (
            connectors.slice(0, 2).map((c) => <button key={c.uid} className="btn ghost block" onClick={() => connect({ connector: c })}>{c.name === "Injected" ? "Connect browser wallet" : c.name}</button>)
          ) : (
            <>
              <span className="mono" style={{ fontSize: 14 }}>From {short(address!)}</span>
              <input className="input" placeholder='Type "DEPLOY" to confirm' value={typed} onChange={(e) => setTyped(e.target.value)} />
              <button className="btn block" disabled={typed.trim().toUpperCase() !== "DEPLOY" || isPending || !!hash} onClick={deploy}>{isPending ? "Check your wallet…" : "Deploy GiftBox"}</button>
            </>
          )}
          {hash && <a className="mono" href={`https://bscscan.com/tx/${hash}`} target="_blank" rel="noreferrer">{rc.isSuccess ? "Deployed ✓" : "Pending…"} {short(hash)} ↗</a>}
          {err && <div className="danger" style={{ fontSize: 14 }}>{err}</div>}
        </div>
      )}

      <div className="card stack">
        <div className="eyebrow">After it lands</div>
        <ol className="muted" style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 8 }}>
          <li>On Railway, set <code>NEXT_PUBLIC_GIFTS_ADDRESS={predictedGiftsAddress}</code> and <code>NEXT_PUBLIC_GIFTS_DEPLOY_BLOCK</code> to the deploy block, then redeploy.</li>
          <li>
            Verify on BscScan: <a href={`https://bscscan.com/verifyContract?a=${predictedGiftsAddress}`} target="_blank" rel="noreferrer">Verify &amp; Publish</a> → Solidity (Standard-Json-Input) →
            compiler <code>v{giftsArtifact.solc}</code> → MIT → upload <a href="/verify/SofadiveGifts.standard-input.json" download>standard-input.json</a>.
          </li>
          <li className="row" style={{ display: "list-item" }}>Constructor arguments (ABI-encoded): <code style={{ wordBreak: "break-all" }}>{constructorArgs.slice(2)}</code> <CopyButton text={constructorArgs.slice(2)} /></li>
        </ol>
        <div className="faint" style={{ fontSize: 12.5 }}>Salt {DEPLOY_SALT}</div>
      </div>
    </div>
  );
}
