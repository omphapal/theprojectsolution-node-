// Layout audit at the nine required widths. For every route and width it reports:
//   overflow  - the page scrolls sideways
//   clipped   - visible text cut off by the viewport or by an overflow:hidden ancestor
//   overlap   - two different pieces of text drawn on top of each other
//   button    - a button/link label wider than its box
// It scrolls through each page first so scroll-revealed content is measured, and saves screenshots.
//
//   node scripts/qa-layout.mjs [baseUrl] [outDir]
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3000";
const out = process.argv[3];
const WIDTHS = [360, 375, 390, 430, 768, 1024, 1366, 1440, 1920];
const SHOT_WIDTHS = new Set([360, 768, 1440]);

// The longest catalogue titles stress cards and detail pages.
const items = JSON.parse(readFileSync("src/data/catalogue-teasers.json", "utf8")).projects;
const longest = [...items].sort((a, b) => b.title.length - a.title.length).slice(0, 2).map((p) => `/projects/${p.slug}`);
const only = process.argv.slice(4);
const ALL = ["/", "/projects", "/projects?kind=topic", "/projects?track=iot", "/projects/women-safety-app-live-location", "/projects/smart-irrigation-system-esp32",
  ...longest, "/finder", "/compare", "/shortlist", "/technologies", "/technologies/esp32", "/services", "/services/final-year-projects", "/learn",
  "/learn/viva-preparation", "/checklist", "/about", "/contact", "/faq", "/custom-project", "/privacy-policy", "/cookie-policy", "/credits", "/terms"];

const ROUTES = only.length ? only : ALL;
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const problems = [];

for (const path of ROUTES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "no-preference" });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: "networkidle", timeout: 90_000 });
  // The interest form opens on project pages; close it so the page itself is measured (the form is audited separately).
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(() => document.querySelectorAll("dialog[open]").forEach((d) => d.close()));
    // Reveal everything that animates in on scroll, then return to the top.
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 70)); }
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(1300);
    const hits = await page.evaluate(() => {
      const res = [];
      const vw = document.documentElement.clientWidth;
      if (document.documentElement.scrollWidth > vw + 1) res.push(["overflow", `page is ${document.documentElement.scrollWidth}px wide`]);
      const skip = (el) => !el || el.closest("[aria-hidden=true], .sr-only, script, style, noscript, dialog, [data-marquee], .marquee, svg");
      const fixed = (el) => { for (let e = el; e; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === "fixed" || p === "sticky") return true; } return false; };
      const visible = (el) => { const cs = getComputedStyle(el); return cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05; };
      const texts = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const el = n.parentElement;
        if (skip(el) || !visible(el)) continue;
        const range = document.createRange(); range.selectNodeContents(n);
        // Glyph boxes are taller than tight display line-heights; compare the inner part of each line instead.
        const ecs = getComputedStyle(el);
        const lh = parseFloat(ecs.lineHeight) || parseFloat(ecs.fontSize) * 1.2;
        // Visually hidden on purpose (screen-reader-only headers): skip.
        let srOnly = false;
        for (let a = el; a && a !== document.body; a = a.parentElement) { const b = a.getBoundingClientRect(); if (b.width <= 1 && b.height <= 1) { srOnly = true; break; } }
        if (srOnly) continue;
        // Line-clamped text: the hidden lines still report boxes; keep only what the clamping box shows.
        let clampBox = null;
        for (let a = el; a && a !== document.body; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.webkitLineClamp && cs.webkitLineClamp !== "none") { clampBox = a.getBoundingClientRect(); break; } }
        const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1 && (!clampBox || r.top < clampBox.bottom - 2)).map((r) => {
          const h = Math.min(r.height, lh * 0.7); const top = r.top + (r.height - h) / 2;
          return { left: r.left, right: r.right, top, bottom: top + h, width: r.width, height: h };
        });
        if (!rects.length) continue;
        const isFixed = fixed(el);
        texts.push({ n, el, rects, isFixed, label: n.textContent.trim().slice(0, 40) });
        if (isFixed) continue; // floating bars and collapsed labels are positioned on purpose
        let inScroller = false;
        for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const ox = getComputedStyle(a).overflowX; if (ox === "auto" || ox === "scroll") { inScroller = true; break; } }
        if (inScroller) continue; // reachable by scrolling sideways (gallery strip, wide tables)
        // Clipped: by the viewport, or by an ancestor that hides overflow (ignoring horizontal scrollers).
        for (const r of rects) {
          if (r.right > vw + 1 || r.left < -1) { res.push(["clipped", `"${n.textContent.trim().slice(0, 50)}" runs past the viewport`]); break; }
          let clippedBy = null;
          for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
            const cs = getComputedStyle(a);
            if (cs.overflowX === "auto" || cs.overflowX === "scroll") break;
            if (cs.overflow === "hidden" || cs.overflowX === "hidden" || cs.overflowX === "clip") {
              const b = a.getBoundingClientRect();
              if (r.right > b.right + 2 || r.left < b.left - 2) { clippedBy = a; break; }
            }
          }
          if (clippedBy) { res.push(["clipped", `"${n.textContent.trim().slice(0, 50)}" cut by <${clippedBy.tagName.toLowerCase()} class="${String(clippedBy.className).slice(0, 50)}">`]); break; }
        }
      }
      // Overlap between different text nodes that are not in a fixed layer.
      const flow = texts.filter((t) => !t.isFixed);
      for (let i = 0; i < flow.length; i++) for (let j = i + 1; j < flow.length; j++) {
        const A = flow[i], B = flow[j];
        if (A.el === B.el) continue;
        for (const a of A.rects) for (const b of B.rects) {
          const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (w > 3 && h > 3 && w * h > 0.25 * Math.min(a.width * a.height, b.width * b.height)) {
            res.push(["overlap", `"${A.label}" overlaps "${B.label}"`]);
            i = j = Infinity;
          }
          if (i === Infinity) break;
        }
      }
      // Labels wider than their buttons.
      for (const b of document.querySelectorAll(".btn, button, .chip")) {
        if (skip(b) || !visible(b) || fixed(b)) continue;
        if (b.scrollWidth > b.clientWidth + 2 && getComputedStyle(b).overflowX !== "auto") res.push(["button", `"${b.textContent.trim().slice(0, 40)}" is ${b.scrollWidth - b.clientWidth}px wider than its button`]);
      }
      return [...new Map(res.map((r) => [r.join(":"), r])).values()];
    });
    for (const [kind, msg] of hits) problems.push(`${String(width).padStart(4)} ${path}  ${kind}: ${msg}`);
    if (out && SHOT_WIDTHS.has(width)) await page.screenshot({ path: `${out}/${(path.replace(/[^a-z0-9]+/gi, "_") || "home").replace(/^_|_$/g, "") || "home"}-${width}.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
if (problems.length) { console.log(`${problems.length} problem(s):\n${problems.join("\n")}`); process.exit(1); }
console.log(`PASS: ${ROUTES.length} routes x ${WIDTHS.length} widths: no sideways scroll, clipped text, overlapping text or overflowing buttons.`);
