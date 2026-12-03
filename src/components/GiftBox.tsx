"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { encodeFunctionData, parseUnits, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { usePublicClient } from "wagmi";
import { bsc } from "wagmi/chains";
import { GIFTS_ADDRESS } from "@/lib/config";
import { USDT } from "@/lib/addresses";
import { erc20Abi } from "@/lib/abis";
import { giftsAbi, TTL_OPTIONS, type GiftView } from "@/lib/gifts";
import { isPlausibleHandle, normalizeHandle } from "@/lib/agentid";
import type { PreparedTx } from "@/lib/txs";
import type { Holding } from "@/lib/scan/types";
import { qty, watTime } from "@/lib/format";
import { authBody, useSession } from "./Session";
import { TxRunner } from "./TxRunner";
import { CopyButton } from "./Copy";

const ZERO = "0x0000000000000000000000000000000000000000" as const;
const PENDING_KEY = "sofadive.pendingLink";

export function GiftBox({ handle, holdings, blocked }: { handle: string; holdings: Holding[]; blocked?: string }) {
  const live = !!GIFTS_ADDRESS;
  return (
    <section className="card sec" id="gifts">
      <div className="eyebrow">05 · GiftBox</div>
      <h2>Gift any Agent ID</h2>
      <p className="sub">
        Send USDT or BNB to a <b>.ai</b> name with a note. The contract checks the name on the Agent ID registry and holds the gift until that Agent ID claims it.
        Friend without a wallet yet? Make a claim link instead.
      </p>
      {!live && (
        <div className="note" style={{ marginBottom: 14 }}>
          GiftBox goes live once its contract is deployed on BNB Chain. It has no owner and no fees. <Link href="/deploy">See the contract and deploy steps</Link>.
        </div>
      )}
      <div className="grid2">
        <Composer handle={handle} holdings={holdings} blocked={blocked ?? (!live ? "GiftBox isn't deployed yet." : undefined)} />
        <Inbox live={live} blocked={blocked} />
      </div>
    </section>
  );
}

function Composer({ handle, holdings, blocked }: { handle: string; holdings: Holding[]; blocked?: string }) {
  const { session } = useSession();
  const pub = usePublicClient({ chainId: bsc.id });
  const [mode, setMode] = useState<"handle" | "link">("handle");
  const [to, setTo] = useState("");
  const [asset, setAsset] = useState<"USDT" | "BNB">("USDT");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [ttl, setTtl] = useState(TTL_OPTIONS[1].sec);
  const [exists, setExists] = useState<boolean | null>(null);
  const [txs, setTxs] = useState<PreparedTx[] | null>(null);
  const [linkKey, setLinkKey] = useState<Hex | null>(null);
  const [link, setLink] = useState("");
  const [hashIn, setHashIn] = useState("");
  const [err, setErr] = useState("");

  const toHandle = normalizeHandle(to);
  const bal = asset === "BNB" ? holdings.find((h) => h.symbol === "BNB")?.qty ?? 0 : holdings.find((h) => h.address === USDT.toLowerCase())?.qty ?? 0;
  const msgBytes = new TextEncoder().encode(message).length;

  useEffect(() => {
    setExists(null);
    setTxs(null);
    if (mode !== "handle" || !isPlausibleHandle(toHandle)) return;
    const t = setTimeout(async () => {
      const r = await fetch(`/api/handle/${encodeURIComponent(toHandle)}`).then((r) => r.json()).catch(() => null);
      setExists(r?.exists ?? null);
    }, 350);
    return () => clearTimeout(t);
  }, [toHandle, mode]);

  const problem = useMemo(() => {
    const n = Number(amount);
    if (mode === "handle") {
      if (!toHandle) return "Who's it for?";
      if (!isPlausibleHandle(toHandle)) return "Agent IDs are letters and numbers, like alice.ai";
      if (handle && toHandle === handle) return "That's you. Gift someone else.";
      if (exists === false) return `${toHandle}.ai doesn't exist yet.`;
    }
    if (!(n > 0)) return "Enter an amount.";
    if (n > bal) return `You have ${qty(bal)} ${asset}.`;
    if (msgBytes > 280) return "Note is over 280 bytes.";
    return "";
  }, [amount, mode, toHandle, handle, exists, bal, asset, msgBytes]);

  async function prepare() {
    setErr("");
    setLink("");
    if (!GIFTS_ADDRESS || !session) return;
    try {
      const token = asset === "BNB" ? ZERO : USDT;
      const raw = parseUnits(amount, 18);
      let signer: Hex | null = null;
      if (mode === "link") {
        const k = generatePrivateKey();
        setLinkKey(k);
        try { localStorage.setItem(PENDING_KEY, k); } catch {}
        signer = privateKeyToAccount(k).address;
      }
      const call =
        mode === "handle"
          ? encodeFunctionData({ abi: giftsAbi, functionName: "giftToHandle", args: [toHandle, token, raw, BigInt(ttl), message] })
          : encodeFunctionData({ abi: giftsAbi, functionName: "giftByLink", args: [signer, token, raw, BigInt(ttl), message] });
      const list: PreparedTx[] = [];
      if (asset === "USDT") {
        const allowance = pub ? ((await pub.readContract({ address: USDT, abi: erc20Abi, functionName: "allowance", args: [session.address, GIFTS_ADDRESS] })) as bigint) : 0n;
        if (allowance < raw)
          list.push({ id: "gift-approve", kind: "approve", label: `Approve exactly ${amount} USDT to GiftBox`, to: USDT, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [GIFTS_ADDRESS, raw] }), value: "0", note: "Exact amount, used up by the gift." });
      }
      list.push({
        id: "gift-send",
        kind: "gift",
        label: mode === "handle" ? `Gift ${amount} ${asset} to ${toHandle}.ai` : `Lock ${amount} ${asset} behind a claim link`,
        to: GIFTS_ADDRESS,
        data: call,
        value: asset === "BNB" ? raw.toString() : "0",
        note: `Refundable to you if unclaimed after ${TTL_OPTIONS.find((o) => o.sec === ttl)?.label}.`,
      });
      setTxs(list);
    } catch (e) {
      setErr((e as Error).message.split("\n")[0]);
    }
  }

  async function finishLink(hash: string) {
    const key = linkKey ?? (localStorage.getItem(PENDING_KEY) as Hex | null);
    if (!key) return setErr("The link key for this gift isn't in this browser anymore.");
    for (let i = 0; i < 10; i++) {
      const r = await fetch(`/api/gift/receipt?tx=${hash}`).then((r) => r.json()).catch(() => null);
      if (r?.id) {
        setLink(`${window.location.origin}/l/${r.id}#k=${key}`);
        try { localStorage.removeItem(PENDING_KEY); } catch {}
        return;
      }
      await new Promise((res) => setTimeout(res, 2500));
    }
    setErr("Couldn't find the gift in that transaction yet. Paste the hash again in a moment.");
  }

  return (
    <div className="stack">
      <div className="seg">
        <button className={mode === "handle" ? "on" : ""} onClick={() => setMode("handle")}>To an Agent ID</button>
        <button className={mode === "link" ? "on" : ""} onClick={() => setMode("link")}>Claim link</button>
      </div>
      {mode === "handle" ? (
        <div className="stack" style={{ gap: 6 }}>
          <input className="input" placeholder="alice.ai" value={to} onChange={(e) => setTo(e.target.value)} autoCapitalize="none" spellCheck={false} />
          <span style={{ fontSize: 13 }} className={exists ? "mint" : "faint"}>
            {exists === true ? `✓ ${toHandle}.ai is a real Agent ID` : exists === false ? `✗ ${toHandle}.ai isn't registered` : "Checked against the Agent ID registry. Sofadive never shows the wallet behind a name."}
          </span>
        </div>
      ) : (
        <div className="note mint">Sofadive makes a one-time key in your browser and puts it in the link. Whoever opens the link can claim to any wallet, so send it privately.</div>
      )}
      <div className="row" style={{ flexWrap: "nowrap" }}>
        <input className="input" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))} />
        <div className="seg">{(["USDT", "BNB"] as const).map((a) => <button key={a} className={asset === a ? "on" : ""} onClick={() => setAsset(a)}>{a}</button>)}</div>
      </div>
      <div className="faint" style={{ fontSize: 12.5 }}>Balance {qty(bal)} {asset}</div>
      <textarea className="input" style={{ fontFamily: "var(--body)", fontSize: 15, minHeight: 72 }} placeholder="Add a note (optional, stored on-chain, public)" value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className="spread">
        <div className="seg">{TTL_OPTIONS.map((o) => <button key={o.sec} className={ttl === o.sec ? "on" : ""} onClick={() => setTtl(o.sec)}>{o.label}</button>)}</div>
        <span className={msgBytes > 280 ? "danger" : "faint"} style={{ fontSize: 12 }}>{msgBytes}/280</span>
      </div>
      {blocked ? (
        <div className="note">{blocked}</div>
      ) : !txs ? (
        <button className="btn block" disabled={!!problem} onClick={prepare}>{problem || (mode === "handle" ? `Wrap it for ${toHandle}.ai` : "Make a claim link")}</button>
      ) : (
        <div className="stack" style={{ gap: 8 }}>
          <TxRunner txs={txs} onHash={(t, h) => t.id === "gift-send" && mode === "link" && finishLink(h)} />
          {mode === "link" && session?.mode === "agent" && !link && (
            <div className="row" style={{ flexWrap: "nowrap" }}>
              <input className="input mono" placeholder="Paste the gift tx hash to get your link" value={hashIn} onChange={(e) => setHashIn(e.target.value.trim())} />
              <button className="btn sm" disabled={!/^0x[0-9a-fA-F]{64}$/.test(hashIn)} onClick={() => finishLink(hashIn)}>Get link</button>
            </div>
          )}
          <button className="btn ghost sm" onClick={() => setTxs(null)}>Edit gift</button>
        </div>
      )}
      {link && (
        <div className="note mint stack" style={{ gap: 8 }}>
          <b>Your claim link is ready.</b>
          <pre className="cmd">{link}</pre>
          <CopyButton text={link} label="Copy claim link" className="btn sm" />
          <span style={{ fontSize: 12.5 }}>Anyone with this link can claim the gift. It isn&apos;t stored anywhere else, so keep it until it&apos;s claimed.</span>
        </div>
      )}
      {err && <div className="danger" style={{ fontSize: 14 }}>{err}</div>}
    </div>
  );
}

function Inbox({ live, blocked }: { live: boolean; blocked?: string }) {
  const { session } = useSession();
  const [data, setData] = useState<{ sent: GiftView[]; received: GiftView[] } | null>(null);
  useEffect(() => {
    if (!live) return;
    fetch("/api/gifts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(authBody(session)) })
      .then((r) => r.json())
      .then((j) => setData({ sent: j.sent ?? [], received: j.received ?? [] }))
      .catch(() => setData({ sent: [], received: [] }));
  }, [live, session]);
  const [now] = useState(() => Date.now());
  const tx = (g: GiftView, fn: "claim" | "refund"): PreparedTx => ({
    id: `${fn}-${g.id}`,
    kind: "claim",
    label: fn === "claim" ? `Claim ${qty(g.amountHuman)} ${g.tokenSymbol} from ${g.fromHandle}.ai` : `Refund gift #${g.id}`,
    to: GIFTS_ADDRESS as `0x${string}`,
    data: encodeFunctionData({ abi: giftsAbi, functionName: fn, args: [BigInt(g.id)] }),
    value: "0",
  });
  const Row = ({ g, dir }: { g: GiftView; dir: "in" | "out" }) => (
    <div className="item">
      <div className="spread">
        <span className="t">{dir === "in" ? `From ${g.fromHandle}.ai` : g.kind === "link" ? "Claim link" : `To ${g.toHandle}.ai`}</span>
        <span className="mono gold">{qty(g.amountHuman)} {g.tokenSymbol}</span>
      </div>
      {g.message && <div style={{ fontSize: 14.5 }}>&ldquo;{g.message}&rdquo;</div>}
      <div className="faint" style={{ fontSize: 12.5 }}>
        #{g.id} · {g.status}{g.status === "claimed" && g.claimerHandle ? ` by ${g.claimerHandle}.ai` : ""} · {g.status === "open" ? `refundable after ${watTime(g.expiresAt)}` : watTime(g.createdAt)}
      </div>
      {dir === "in" && g.status === "open" && g.kind === "handle" && <TxRunner txs={[tx(g, "claim")]} blocked={blocked} cta="Claim" />}
      {dir === "out" && g.status === "open" && now > g.expiresAt && <TxRunner txs={[tx(g, "refund")]} blocked={blocked} cta="Refund" />}
    </div>
  );
  return (
    <div className="stack">
      <b>Your GiftBox</b>
      {!live ? (
        <div className="empty"><div className="big">🎁</div><div>Gifts for your Agent ID will wait here, with the sender&apos;s name and note.</div></div>
      ) : !data ? (
        <span className="spin" />
      ) : !data.received.length && !data.sent.length ? (
        <div className="empty"><div className="big">🎁</div><div>No gifts yet. Send the first one.</div></div>
      ) : (
        <div className="list">
          {data.received.map((g) => <Row key={`r${g.id}`} g={g} dir="in" />)}
          {data.sent.map((g) => <Row key={`s${g.id}`} g={g} dir="out" />)}
        </div>
      )}
    </div>
  );
}
