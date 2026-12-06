// Finds visible text that is cut off at the viewport edge (including text hidden by an overflow:hidden parent),
// at the eight required widths. Usage: node scripts/qa-text-clip.mjs [baseUrl] [path ...]
import { chromium } from "playwright";

const [, , base = "http://localhost:3102", ...paths] = process.argv;
const WIDTHS = [360, 375, 390, 430, 768, 1024, 1366, 1920];
const ROUTES = paths.length ? paths : ["/", "/projects", "/projects?kind=topic&q=raspberry"];

const browser = await chromium.launch();
let problems = 0;
for (const path of ROUTES) {
  const page = await browser.newPage();
  await page.addInitScript(() => localStorage.setItem("tps-consent", "essential"));
  await page.goto(base + path, { waitUntil: "networkidle" });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(150);
    const hits = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const out = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent.trim();
        if (!text) continue;
        const el = n.parentElement;
        if (!el || el.closest("[aria-hidden=true], .sr-only, script, style, noscript, dialog:not([open])")) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
        // Inside a horizontal scroller (tables, carousels) the text is reachable by scrolling.
        let scroller = false;
        for (let p = el; p && p !== document.body; p = p.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) { scroller = true; break; } }
        if (scroller) continue;
        // Collapsed-until-hover labels (max-width: 0) are intentionally hidden.
        let collapsed = false;
        for (let p = el; p && p !== document.body; p = p.parentElement) { if (getComputedStyle(p).maxWidth === "0px") { collapsed = true; break; } }
        if (collapsed) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || r.height < 2) continue;
          if (r.right > vw + 1 || r.left < -1) { out.push(`"${text.slice(0, 40)}" <${el.tagName.toLowerCase()}> x=${Math.round(r.left)}..${Math.round(r.right)}`); break; }
        }
      }
      return out.slice(0, 6);
    });
    if (hits.length) { problems += hits.length; console.log(`${path} @${width}px:\n  ${hits.join("\n  ")}`); }
  }
  await page.close();
}
console.log(problems ? `\n${problems} clipped text fragments` : "No clipped text at any width.");
await browser.close();
process.exitCode = problems ? 1 : 0;
