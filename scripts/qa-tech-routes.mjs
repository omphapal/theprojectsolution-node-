// Visits /technologies and every /technologies/<slug> at narrow and wide widths and reports HTTP status,
// horizontal overflow, console errors/warnings and failed requests. Usage: node scripts/qa-tech-routes.mjs [baseUrl]
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3102";
const slugs = [...readFileSync(new URL("../src/lib/tech.ts", import.meta.url), "utf8").matchAll(/slug: "([^"]+)", name:/g)].map((m) => m[1]);
const routes = ["/technologies", ...slugs.map((s) => `/technologies/${s}`)];
const browser = await chromium.launch();
let bad = 0;
for (const width of [320, 1920]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.addInitScript(() => localStorage.setItem("tps-consent", "essential"));
  const log = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/status of 500/.test(m.text())) log.push(`${m.type()}: ${m.text().slice(0, 160)}`); });
  page.on("pageerror", (e) => log.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 400 && !(r.status() === 500 && new URL(r.url()).pathname.startsWith("/backend/"))) log.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`); });
  for (const path of routes) {
    log.length = 0;
    const res = await page.goto(base + path, { waitUntil: "networkidle" });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } });
    await page.waitForTimeout(1600);
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h1: document.querySelectorAll("h1").length,
      hidden: [...document.querySelectorAll("[data-reveal]")].filter((e) => getComputedStyle(e).opacity < 0.99).length }));
    const issues = [];
    if (res.status() !== 200) issues.push(`status ${res.status()}`);
    if (m.sw > m.cw) issues.push(`overflow ${m.sw}>${m.cw}`);
    if (m.h1 !== 1) issues.push(`${m.h1} h1`);
    if (m.hidden) issues.push(`${m.hidden} reveal blocks still hidden`);
    const uniq = [...new Set(log)];
    if (issues.length || uniq.length) { console.log(`${path} @${width}: ${[...issues, ...uniq].join(" | ")}`); if (issues.length) bad++; }
  }
  await page.close();
}
console.log(`${routes.length} routes x 2 widths, ${bad} with layout/status problems`);
await browser.close();
