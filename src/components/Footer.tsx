import Link from "next/link";
import { REPO_URL } from "@/lib/config";

export function Footer() {
  return (
    <footer className="wrap foot">
      <div className="stack" style={{ gap: 8 }}>
        <div>
          Sofadive reads your own wallet and prepares transactions. <b>You confirm every one in your own wallet.</b> No keys, no sessions,
          no unlimited approvals. Swaps carry market risk. Nothing here is financial advice or a promise of returns.
        </div>
        <div className="row" style={{ gap: 16 }}>
          <a href={REPO_URL} target="_blank" rel="noreferrer">Open source</a>
          <Link href="/deploy">GiftBox contract</Link>
          <a href="https://bscscan.com/address/0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F" target="_blank" rel="noreferrer">Agent ID registry</a>
          <span>Independent project on BNB Chain. Not affiliated with any exchange.</span>
        </div>
      </div>
    </footer>
  );
}
