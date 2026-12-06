// Measures hero frame rate after the WebGL scene mounts (software GL in CI = worst case).
import { chromium } from "@playwright/test";
const base = process.argv[2] ?? "http://localhost:3101";
const browser = await chromium.launch({ args: process.argv.includes("--gpu") ? ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await page.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
await page.goto(base + "/", { waitUntil: "load", timeout: 90000 });
await page.waitForFunction(() => document.querySelector("section[aria-labelledby=hero-title] canvas"), null, { timeout: 60000 }).catch(() => {});
await page.waitForTimeout(Number(process.env.WAIT ?? 3000));
const canvases = await page.locator("section[aria-labelledby=hero-title] canvas").count();
const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res((n / (performance.now() - t0)) * 1000); }; requestAnimationFrame(f); }));
const renderer = await page.evaluate(() => { const c = document.createElement("canvas").getContext("webgl"); const d = c?.getExtension("WEBGL_debug_renderer_info"); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : "n/a"; });
const after = await page.locator("section[aria-labelledby=hero-title] canvas").count();
console.log({ canvasesAtStart: canvases, canvasesAfterMeasure: after, fps: Math.round(fps), renderer });
await browser.close();
