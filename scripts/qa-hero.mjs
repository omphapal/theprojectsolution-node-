// Viewport screenshots of the hero after the WebGL scene mounts, plus scroll states.
import { chromium } from "@playwright/test";
const [, , out, base = "http://localhost:3101"] = process.argv;
const browser = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("WebSocket")) errors.push(m.text()); });
await page.goto(base + "/", { waitUntil: "load", timeout: 90000 });
await page.waitForTimeout(5000);
console.log("canvas:", await page.locator("section[aria-labelledby=hero-title] canvas").count());
await page.mouse.move(1100, 300);
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/hero-3d.png` });
await page.evaluate(() => window.scrollTo(0, 380));
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/hero-3d-scrolled.png` });
for (const y of [3600, 4300]) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(700); await page.screenshot({ path: `${out}/vp-${y}.png` }); }
console.log("errors:", errors.length ? errors : "none");
await browser.close();
