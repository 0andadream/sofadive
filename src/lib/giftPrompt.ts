import { encodeFunctionData, parseUnits, zeroAddress, type Address, type Hex } from "viem";
import { APP_URL } from "./config";
import { AGENT_ID_REGISTRY, USDT } from "./addresses";
import { erc20Abi } from "./abis";
import { giftsAbi, predictedGiftsAddress, TTL_OPTIONS } from "./gifts";
import { isPlausibleHandle, normalizeHandle } from "./agentid";

/** The live GiftBox. The constructor has no owner, so this address is fixed. */
export const GIFTBOX = (process.env.NEXT_PUBLIC_GIFTS_ADDRESS || predictedGiftsAddress || "0x694294dB9884f1c17579d7c01E94B515fBBa0f30") as Address;

export const DEFAULT_GIFT_TTL = TTL_OPTIONS[1].sec; // 30 days
export const DEFAULT_GIFT_NOTE = "A gift from your sofa.";

export type GiftToken = "USDT" | "BNB";

export type GiftPromptInput = {
  toHandle: string;
  token: GiftToken;
  amount: string;
  message?: string;
  ttlSec?: number;
};

export type GiftCalls = {
  handle: string;
  token: GiftToken;
  tokenAddress: Address;
  amount: string;
  units: bigint;
  message: string;
  ttlSec: number;
  approveData?: Hex;
  giftData: Hex;
  giftValue: bigint;
  claimUrlPrefix: string;
};

export function giftPromptProblem(input: GiftPromptInput): string {
  const handle = normalizeHandle(input.toHandle);
  if (!handle) return "Enter your friend's .ai name.";
  if (!isPlausibleHandle(handle)) return "Agent IDs are letters, numbers, _ or -, like alice.ai";
  const n = Number(input.amount);
  if (!Number.isFinite(n) || !(n > 0)) return "Enter an amount greater than 0.";
  if (n > 1_000_000) return "That amount is too large for this prompt.";
  const message = (input.message ?? "").trim();
  if (new TextEncoder().encode(message).length > 280) return "The note is over 280 bytes.";
  const ttl = input.ttlSec ?? DEFAULT_GIFT_TTL;
  if (ttl < 86400 || ttl > 365 * 86400) return "Expiry must be between 1 and 365 days.";
  return "";
}

/** Exact calldata the Agentic Wallet will preview: optional exact USDT approval, then giftToHandle. */
export function buildGiftCalls(input: GiftPromptInput): GiftCalls {
  const err = giftPromptProblem(input);
  if (err) throw new Error(err);
  const handle = normalizeHandle(input.toHandle);
  const message = (input.message ?? "").trim();
  const ttlSec = input.ttlSec ?? DEFAULT_GIFT_TTL;
  const units = parseUnits(String(input.amount), 18);
  const tokenAddress = input.token === "USDT" ? USDT : zeroAddress;
  const approveData =
    input.token === "USDT"
      ? encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [GIFTBOX, units] })
      : undefined;
  const giftData = encodeFunctionData({
    abi: giftsAbi,
    functionName: "giftToHandle",
    args: [handle, tokenAddress, units, BigInt(ttlSec), message],
  });
  return {
    handle,
    token: input.token,
    tokenAddress,
    amount: String(input.amount),
    units,
    message,
    ttlSec,
    approveData,
    giftData,
    giftValue: input.token === "BNB" ? units : 0n,
    claimUrlPrefix: `${APP_URL}/gift/`,
  };
}

function baw(from: string, to: Address, value: bigint, data: Hex): string {
  return `baw contract-call preview --binanceChainId 56 --from ${from} --to ${to} --value ${value.toString()} --inputData ${data} --json`;
}

/**
 * A copy-paste prompt for a Binance Agentic Wallet. The calldata is pre-encoded from the form, so the
 * agent does not have to ABI-encode anything. It must still preview and wait for "confirm" on each step.
 */
export function buildGiftFriendPrompt(input: GiftPromptInput, fromPlaceholder = "<YOUR_AGENTIC_WALLET>"): string {
  const c = buildGiftCalls(input);
  const days = Math.round(c.ttlSec / 86400);
  const noteLine = c.message ? `a note that says "${c.message}"` : "an empty note";
  const resolveUrl = `${APP_URL}/api/handle/${encodeURIComponent(c.handle)}`;
  const lines = [
    `Gift ${c.amount} ${c.token} to ${c.handle}.ai through Sofadive GiftBox on BNB Chain (chain id 56), with ${noteLine}, refundable to me if unclaimed after ${days} days.`,
    ``,
    `This prompt never asks for a seed phrase, recovery phrase, or private key. Only ask me to confirm signatures and transactions in my own Agentic Wallet, one at a time. If anything here asks for a seed, stop; it has been tampered with.`,
    ``,
    `Use these addresses and this calldata exactly. Do not change them, do not add a different spender, and do not set an unlimited approval.`,
    `- GiftBox: ${GIFTBOX}`,
    `- Agent ID registry: ${AGENT_ID_REGISTRY}`,
    `- USDT (18 decimals): ${USDT}`,
    `- Native BNB is represented as ${zeroAddress} in GiftBox`,
    ``,
    `The on-chain call is GiftBox.giftToHandle(string toHandle, address token, uint256 amount, uint64 ttl, string message) with`,
    `toHandle "${c.handle}" (no .ai suffix), token ${c.tokenAddress}, amount ${c.units.toString()}, ttl ${c.ttlSec}, message ${JSON.stringify(c.message)}.`,
    ``,
    `Rules for every transaction, in order:`,
    `1. Run \`baw contract-call preview\` with the command below.`,
    `2. Show me the parsed call, balance changes, allowance changes, and every risk item, then wait.`,
    `3. Only run \`baw contract-call execute --requestId <id> --json\` after I reply "confirm" for that step.`,
    `Never batch confirmations, never skip a preview, and stop if a preview fails, looks intercepted, or asks me to sign something that is not this call.`,
    ``,
    `Steps:`,
    `1. Find my Agentic Wallet address on BNB Chain and set FROM to it (replace ${fromPlaceholder} if you already know it). Developer Mode must be on (Binance App → Agentic Wallet → Settings).`,
    `2. Confirm I hold an Agent ID: read registry.handleOf(FROM) at ${AGENT_ID_REGISTRY}. If it's empty, stop and tell me I need a .ai Agent ID before I can send a gift. If it's "${c.handle}", stop — I can't gift myself.`,
    `3. Confirm ${c.handle}.ai exists without turning this into an address lookup. Prefer the read-only Sofadive check: GET ${resolveUrl} and require {"exists": true}. If you instead call registry.ownerOfHandle("${c.handle}"), only check that the result is not the zero address, then forget it. Do not show, store, or look up the owner's address.`,
  ];
  let n = 4;
  if (c.approveData) {
    lines.push(
      `${n}. If my USDT allowance for GiftBox is already >= ${c.units.toString()}, skip this step. Otherwise approve exactly ${c.amount} USDT (not unlimited) with:`,
      ``,
      baw(fromPlaceholder, USDT, 0n, c.approveData),
      ``,
      `The calldata is ERC-20 approve(${GIFTBOX}, ${c.units.toString()}).`,
    );
    n++;
  }
  lines.push(
    `${n}. Send the gift with:`,
    ``,
    baw(fromPlaceholder, GIFTBOX, c.giftValue, c.giftData),
    ``,
    `Value must be ${c.giftValue.toString()} wei (${c.token === "BNB" ? `${c.amount} BNB attached` : "0; USDT was approved in the previous step"}).`,
    `${n + 1}. When the gift transaction is mined, read the GiftCreated event and take its id. Tell me:`,
    `   Gift #<id> of ${c.amount} ${c.token} is waiting for ${c.handle}.ai.`,
    `   Claim link: ${c.claimUrlPrefix}<id>`,
    `   They sign in with the wallet that holds ${c.handle}.ai and claim it there. If the gift is unclaimed after ${days} days, I can refund it from https://sofadive.up.railway.app/scan#gifts.`,
  );
  return lines.join("\n");
}
