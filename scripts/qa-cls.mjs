// Report layout-shift sources on a page: node scripts/qa-cls.mjs <path> [width]
import { chromium } from "@playwright/test";
const [, , path = "/", w = "390"] = process.argv;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: Number(w), height: 844 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
await page.addInitScript(() => {
  window.__shifts = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__shifts.push({ v: e.value, t: Math.round(e.startTime), src: (e.sources || []).map((s) => { const n = s.node; return n && n.nodeType === 1 ? `${n.tagName.toLowerCase()}.${String(n.className).slice(0, 70)} ${JSON.stringify(s.previousRect?.toJSON?.() ?? {}).slice(0,60)}` : String(n?.nodeName); }) }); }).observe({ type: "layout-shift", buffered: true });
});
await page.goto(`http://localhost:3101${path}`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
console.log(JSON.stringify(await page.evaluate(() => window.__shifts), null, 1));
await browser.close();
