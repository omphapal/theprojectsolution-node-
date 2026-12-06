// Full-page screenshots after scrolling (so reveal animations fire), with page size and console errors.
// Usage: QA_OUT=dir/ QA_BASE=http://localhost:3102 node scripts/qa-fullpage.mjs /path 390 1440
import { chromium } from "@playwright/test";
const [, , path = "/technologies", ...widths] = process.argv;
const out = process.env.QA_OUT ?? "./";
const b = await chromium.launch();
for (const w of widths.length ? widths : ["390", "1440"]) {
  const p = await b.newPage({ viewport: { width: Number(w), height: 900 } });
  const errs = [];
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.text().slice(0, 200)); });
  p.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  await p.addInitScript(() => localStorage.setItem("tps-consent", "essential"));
  await p.goto((process.env.QA_BASE ?? "http://localhost:3102") + path, { waitUntil: "networkidle" });
  // scroll through so reveal animations fire
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 600) { await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(120); }
  await p.waitForTimeout(800);
  const info = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight }));
  const name = out + "shot-" + path.replace(/\W+/g, "_") + "-" + w + ".png";
  await p.screenshot({ path: name, fullPage: true });
  console.log(w, JSON.stringify(info), name, errs.length ? "\n  " + errs.join("\n  ") : "");
  await p.close();
}
await b.close();
