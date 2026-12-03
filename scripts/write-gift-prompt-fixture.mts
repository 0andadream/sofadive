import { writeFileSync } from "node:fs";
import { buildGiftCalls, buildGiftFriendPrompt, GIFTBOX } from "../src/lib/giftPrompt";

const usdt = buildGiftCalls({ toHandle: "alice.ai", token: "USDT", amount: "1", message: "A gift from your sofa." });
const bnb = buildGiftCalls({ toHandle: "alice.ai", token: "BNB", amount: "0.01", message: "A gift from your sofa." });
const out = {
  giftbox: GIFTBOX,
  usdtApprove: usdt.approveData,
  usdtGift: usdt.giftData,
  usdtValue: usdt.giftValue.toString(),
  usdtUnits: usdt.units.toString(),
  bnbGift: bnb.giftData,
  bnbValue: bnb.giftValue.toString(),
  prompt: buildGiftFriendPrompt({ toHandle: "alice.ai", token: "USDT", amount: "1", message: "A gift from your sofa." }),
};
writeFileSync("contracts/test/gift-prompt-fixture.json", JSON.stringify(out, null, 2) + "\n");
console.log("wrote contracts/test/gift-prompt-fixture.json");
