// Report elements wider than the viewport: node scripts/qa-overflow.mjs <path> [width]
import { chromium } from "@playwright/test";
const [, , path = "/", w = "390", baseArg] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(w), height: 844 } });
await page.goto(`${baseArg ?? "http://localhost:3101"}${path}`, { waitUntil: "networkidle" });
const hits = await page.evaluate(() => {
  const vw = document.documentElement.clientWidth;
  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 && r.width > 0) {
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body) { const s = getComputedStyle(p); if (/(hidden|clip|auto|scroll)/.test(s.overflowX)) { clipped = true; break; } p = p.parentElement; }
      if (!clipped) out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
    }
  }
  return { scroll: document.documentElement.scrollWidth, vw, out: out.slice(0, 15) };
});
console.log(JSON.stringify(hits, null, 1));
await browser.close();
