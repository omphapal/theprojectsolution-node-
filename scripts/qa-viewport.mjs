// Viewport (not full-page) screenshots at given scroll positions — shows sticky/pinned
// sections and parallax as a visitor sees them.
// Usage: node scripts/qa-viewport.mjs <outDir> <path> <width> <scrollY,scrollY,...>
import { chromium } from "@playwright/test";
const [, , out, path, w = "1440", ys = "0"] = process.argv;
const browser = await chromium.launch();
const width = Number(w);
const page = await browser.newPage({ viewport: { width, height: width < 600 ? 844 : 900 } });
await page.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
await page.goto(`http://127.0.0.1:3101${path}`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
for (const y of ys.split(",").map(Number)) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await page.waitForTimeout(900);
  const name = `${out}/vp-${width}${path.replace(/[^a-z0-9]+/gi, "_")}-${y}.png`;
  await page.screenshot({ path: name });
  console.log(name);
}
await browser.close();
