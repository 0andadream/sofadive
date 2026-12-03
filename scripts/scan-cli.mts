// Read-only scan from the command line: npx tsx scripts/scan-cli.ts <your address>
import { runScan } from "../src/lib/scan";
const addr = process.argv[2];
if (!addr) throw new Error("usage: tsx scripts/scan-cli.ts <address>");
const t = Date.now();
const r = await runScan(addr);
console.log(JSON.stringify({ ...r, holdings: r.holdings.slice(0, 8), tookMs: Date.now() - t }, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2));
