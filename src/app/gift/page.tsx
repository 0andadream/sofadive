import type { Metadata } from "next";
import { GiftFriendPrompt } from "@/components/GiftFriendPrompt";

export const metadata: Metadata = {
  title: "Gift a friend's .ai · Sofadive",
  description: "Copy a prompt into your Binance Agentic Wallet and send USDT or BNB to any .ai Agent ID through Sofadive GiftBox. You confirm every signature in your own wallet.",
};

export default function GiftPage() {
  return (
    <main className="wrap" style={{ padding: "28px 0 60px", maxWidth: 820 }}>
      <GiftFriendPrompt />
    </main>
  );
}
