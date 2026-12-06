// Local lab measurement (not field data): LCP, CLS and transferred JS per route,
// on a 390px viewport with 4x CPU throttling. Usage: node scripts/qa-perf.mjs [baseUrl] (default http://localhost:3101)
import { chromium } from "@playwright/test";
const routes = ["/", "/projects", "/projects/smart-irrigation-system-esp32", "/finder", "/technologies"];
const base = (process.argv[2] ?? "http://localhost:3101").replace(/\/$/, "");
const browser = await chromium.launch();
for (const r of routes) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: base.startsWith("https://localhost") });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let js = 0;
  page.on("response", async (res) => { if (res.url().endsWith(".js")) { try { js += (await res.body()).length; } catch {} } });
  await page.addInitScript(() => {
    window.__lcp = 0; window.__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(`${base}${r}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const m = await page.evaluate(() => ({ lcp: Math.round(window.__lcp), cls: window.__cls.toFixed(3) }));
  console.log(`${r.padEnd(42)} LCP ${m.lcp}ms  CLS ${m.cls}  JS ${(js / 1024).toFixed(0)} KB (uncompressed)`);
  await ctx.close();
}
await browser.close();
