// Unit checks for the off-chain logic: npm run test:lib
import assert from "node:assert/strict";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { normalizeHandle, isPlausibleHandle } from "../src/lib/agentid";
import { normalizeSignature, signInDomain, signInMessage, signInTypes, verifySignIn, bawTypedDataPayload } from "../src/lib/auth";
import { scoreApproval, parseAgentApprovals } from "../src/lib/scan/approvals";
import { parseAgentHistory } from "../src/lib/scan/mirror";
import { packMirror, unpackMirror } from "../src/lib/mirrorShare";
import { bawAgentPrompt } from "../src/lib/txs";

let n = 0;
const t = async (name: string, fn: () => unknown) => { await fn(); n++; console.log("ok", name); };

await t("handle normalisation", () => {
  assert.equal(normalizeHandle(" @Matt1263.AI\u200B "), "matt1263");
  assert.ok(isPlausibleHandle("alice"));
  assert.ok(!isPlausibleHandle("al ice"));
});

await t("sign-in round trip (browser + baw r||s form)", async () => {
  const acct = privateKeyToAccount(generatePrivateKey());
  const issuedAt = Date.now();
  const sig = await acct.signTypedData({ domain: signInDomain, types: signInTypes, primaryType: "SignIn", message: signInMessage(acct.address, issuedAt) });
  assert.ok(await verifySignIn({ wallet: acct.address, issuedAt, signature: sig }));
  const rs = sig.slice(2, 130);
  const v = parseInt(sig.slice(130), 16) - 27;
  const n2 = normalizeSignature(rs, v.toString(16).padStart(2, "0"));
  assert.equal(n2, sig);
  assert.ok(!(await verifySignIn({ wallet: acct.address, issuedAt: issuedAt - 25 * 3600_000, signature: sig })), "expired");
  const other = privateKeyToAccount(generatePrivateKey());
  assert.ok(!(await verifySignIn({ wallet: other.address, issuedAt, signature: sig })), "wrong wallet");
  const payload = JSON.parse(bawTypedDataPayload(acct.address, issuedAt));
  assert.equal(payload.method, "eth_signTypedData_v4");
  assert.equal(JSON.parse(payload.params[1]).primaryType, "SignIn");
});

await t("approval scoring", () => {
  assert.equal(scoreApproval({ trust: "known", unlimited: false, exposureUsd: 0, isEoa: false }).level, "low");
  assert.equal(scoreApproval({ trust: "unknown", unlimited: true, exposureUsd: 50, isEoa: false }).level, "high");
  assert.equal(scoreApproval({ trust: "unknown", unlimited: false, exposureUsd: 0, isEoa: true }).level, "high");
});

await t("parse baw approvals list", () => {
  const txt = JSON.stringify({ success: true, data: { list: [{ tokenSymbol: "USDT", tokenContract: "0x55d398326f99059fF775485246999027B3197955", tokenDecimals: 18, spender: "0x1111111111111111111111111111111111111111", spenderName: "Somebody", amount: "unlimited", riskyLevel: "high", binanceChainId: "56" }] } });
  const a = parseAgentApprovals(txt, []);
  assert.equal(a.length, 1);
  assert.equal(a[0].level, "high");
  assert.ok(a[0].tx.data.startsWith("0x095ea7b3"));
});

await t("parse baw tx-history", () => {
  const h = parseAgentHistory(JSON.stringify({ data: { transactions: [{ txType: "SWAP", txTime: "2026-11-01T20:00:00Z", txHashList: [{ networkFee: { feeValue: "1000000000000000", feeTokenDecimals: 18 }, instructions: { send: [{ tokenInfo: { symbol: "USDT" } }], receive: [{ tokenInfo: { symbol: "CAKE" } }] } }] }] } }));
  assert.equal(h?.trades, 1);
  assert.equal(h?.favoriteHourWat, 21);
});

await t("mirror share packing", () => {
  const m = { h: "matt1263", a: "Fresh Cushion", t: "A brand-new sofa.", x: ["41-day-old wallet"], d: 41, n: 24 };
  const s = packMirror(m);
  assert.ok(!/[?/+=]/.test(s));
  assert.deepEqual(unpackMirror(s), m);
});

await t("agent prompt demands per-step confirm", () => {
  const p = bawAgentPrompt("0x7ce583167c54Cf70e52dcfc6037594b2db5d5516", [{ id: "x", kind: "revoke", label: "Revoke", to: "0x55d398326f99059fF775485246999027B3197955", data: "0x", value: "0" }]);
  assert.match(p, /confirm/);
  assert.match(p, /Never batch/);
});

console.log(`${n} passed`);
