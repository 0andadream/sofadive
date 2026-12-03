// Screenshots of the running app (read-only demo of the builder's own wallet). Usage: node scripts/shots.mjs [baseUrl]
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "fs";

const BASE = process.argv[2] || "http://localhost:3200";
mkdirSync("shots", { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });

async function demoScan(page, prefix) {
  await page.goto(`${BASE}/scan?demo=1`, { waitUntil: "networkidle", timeout: 120000 });
  await page.waitForSelector(".gm", { timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `shots/${prefix}scan-found.png` });
  for (const [label, name] of [["Approvals", "approvals"], ["Dust", "dust"], ["Mirror", "mirror"], ["GiftBox", "giftbox"]]) {
    await page.click(`.tabs button:has-text("${label}")`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `shots/${prefix}scan-${name}.png`, fullPage: true });
  }
  await page.click('button:has-text("Ask Sofadive")');
  await page.click('.sugg button:has-text("scan my wallet")');
  await page.waitForTimeout(12000);
  await page.screenshot({ path: `shots/${prefix}scan-agent-chat.png` });
  console.log("wrote", prefix + "scan-*");
}

const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await desktop.goto(BASE, { waitUntil: "networkidle" });
await desktop.waitForTimeout(800);
await desktop.screenshot({ path: "shots/landing.png" });
await desktop.screenshot({ path: "shots/landing-full.png", fullPage: true });
await desktop.goto(`${BASE}/scan`, { waitUntil: "networkidle" });
await desktop.waitForTimeout(600);
await desktop.screenshot({ path: "shots/connect.png" });
await desktop.click('button:has-text("Agentic Wallet")');
await desktop.fill("input.input", "0x7ce583167c54Cf70e52dcfc6037594b2db5d5516");
await desktop.waitForTimeout(400);
await desktop.screenshot({ path: "shots/connect-agent.png", fullPage: true });
await demoScan(desktop, "");
await desktop.goto(`${BASE}/deploy`, { waitUntil: "networkidle" });
await desktop.waitForTimeout(2500);
await desktop.screenshot({ path: "shots/deploy.png", fullPage: true });

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mobile.goto(BASE, { waitUntil: "networkidle" });
await mobile.waitForTimeout(800);
await mobile.screenshot({ path: "shots/m-landing.png" });
await demoScan(mobile, "m-");

const href = await desktop.request.get(`${BASE}/api/mirror-card?h=matt1263&a=Fresh%20Cushion&t=A%20brand-new%20sofa.&x=41-day-old%20wallet|24%20transactions%20sent&d=41&n=24`);
writeFileSync("shots/mirror-card.png", await href.body());
console.log("done");
await browser.close();
