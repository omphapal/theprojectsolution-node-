// Usage: node shots.mjs <outDir> <path1,path2,...> [widths]
import { chromium } from "@playwright/test";
const [, , out, pathsArg, widthsArg = "1440,390"] = process.argv;
const base = "http://127.0.0.1:3101";
const browser = await chromium.launch();
for (const w of widthsArg.split(",").map(Number)) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  for (const p of pathsArg.split(",")) {
    await page.goto(base + p, { waitUntil: "networkidle" });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
    await page.waitForTimeout(700);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const name = `${out}/${w}${p.replace(/[^a-z0-9]+/gi, "_") || "_home"}.png`;
    await page.screenshot({ path: name, fullPage: true });
    console.log(w, p, "overflowPx=" + overflow, errors.length ? "ERRORS: " + errors.join(" | ") : "ok");
    errors.length = 0;
  }
  await ctx.close();
}
await browser.close();
