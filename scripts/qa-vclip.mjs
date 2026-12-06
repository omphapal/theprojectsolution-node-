// Finds containers that cut their own content off vertically (overflow hidden/clip with content taller than the box),
// excluding intentional line clamps, marquees and decorative layers.
// Usage: node scripts/qa-vclip.mjs <baseUrl> <width> <path ...>
import { chromium } from "@playwright/test";

const [, , base = "http://localhost:3102", w = "390", ...paths] = process.argv;
const browser = await chromium.launch();
let total = 0;
for (const path of paths.length ? paths : ["/"]) {
  const page = await browser.newPage({ viewport: { width: Number(w), height: 900 } });
  await page.addInitScript(() => localStorage.setItem("tps-consent", "essential"));
  await page.goto(base + path, { waitUntil: "networkidle" });
  // Scroll through so whileInView content settles.
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } window.scrollTo(0, 0); });
  await page.waitForTimeout(800);
  const hits = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("body *")) {
      if (el.closest("[aria-hidden=true], .sr-only, dialog:not([open]), [hidden]")) continue;
      const cs = getComputedStyle(el);
      if (!/(hidden|clip)/.test(cs.overflowY) || cs.display === "none") continue;
      if (cs.webkitLineClamp && cs.webkitLineClamp !== "none") continue;
      if (el.classList.contains("marquee") || el.classList.contains("line-mask")) continue;
      const over = el.scrollHeight - el.clientHeight;
      if (!(over > 4 && el.clientHeight > 0 && el.innerText.trim())) continue;
      // Only count it when real (non-decorative) content crosses the bottom edge.
      const bottom = el.getBoundingClientRect().bottom;
      const cut = [...el.querySelectorAll("*")].some((c) => {
        if (c.closest("[aria-hidden=true]")) return false;
        const r = c.getBoundingClientRect();
        return r.height > 0 && r.bottom > bottom + 2 && (c.innerText ?? "").trim();
      });
      if (cut) {
        out.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 70)} over=${over}px h=${el.clientHeight} "${el.innerText.trim().slice(0, 40).replace(/\s+/g, " ")}"`);
      }
    }
    return out.slice(0, 12);
  });
  if (hits.length) { console.log(`${path} @${w}px`); hits.forEach((h) => console.log("  " + h)); total += hits.length; }
  await page.close();
}
console.log(`${total} vertically clipped containers`);
await browser.close();
