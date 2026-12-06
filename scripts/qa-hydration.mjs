// Hydration and navigation check.
// For every route: compares the primary navigation in the raw server HTML with the hydrated DOM (labels, URLs, order),
// fails on any React hydration warning or page error, then exercises hover, keyboard, dropdown and mobile menu.
// Usage: node scripts/qa-hydration.mjs [baseUrl]    (works against `next dev` and `next start`)
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const ROUTES = ["/", "/projects", "/projects?kind=topic", "/projects/women-safety-app-live-location", "/projects/smart-irrigation-system-esp32",
  "/finder", "/technologies", "/technologies/esp32", "/services", "/services/documentation", "/learn", "/learn/viva-preparation",
  "/about", "/contact", "/faq", "/checklist", "/compare", "/shortlist", "/custom-project", "/privacy-policy", "/credits"];
const HYDRATION = /hydrat|did not match|server rendered|text content does not match|Expected server HTML/i;

const browser = await chromium.launch();
const failures = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

/** Primary-nav items as [label, href] from an HTML string (server output, before any JavaScript runs). */
function serverNav(html) {
  const nav = html.match(/<nav[^>]*aria-label="Primary"[^>]*>([\s\S]*?)<\/nav>/);
  if (!nav) return null;
  const items = [];
  for (const m of nav[1].matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const href = m[1] === "a" ? (m[2].match(/href="([^"]*)"/)?.[1] ?? "") : "(menu)";
    const label = m[3].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim();
    items.push([label, href]);
  }
  return items;
}

for (const path of ROUTES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  const page = await ctx.newPage();
  const logs = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") logs.push(m.text()); });
  page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
  const res = await page.request.get(base + path);
  const server = serverNav(await res.text());
  await page.goto(base + path, { waitUntil: "networkidle", timeout: 90_000 });
  await page.waitForTimeout(600);
  const client = await page.$$eval('nav[aria-label="Primary"] a, nav[aria-label="Primary"] button', (els) =>
    els.map((e) => [e.textContent.trim(), e.tagName === "A" ? e.getAttribute("href") : "(menu)"]));
  if (!server) fail(path, "no primary nav in server HTML");
  else if (JSON.stringify(server) !== JSON.stringify(client)) fail(path, `nav differs\n  server ${JSON.stringify(server)}\n  client ${JSON.stringify(client)}`);
  for (const l of logs.filter((t) => HYDRATION.test(t))) fail(path, `hydration warning: ${l.slice(0, 300)}`);
  for (const l of logs.filter((t) => /pageerror/.test(t))) fail(path, l.slice(0, 300));
  // Refresh must be clean too.
  logs.length = 0;
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  for (const l of logs.filter((t) => HYDRATION.test(t))) fail(`${path} (reload)`, `hydration warning: ${l.slice(0, 300)}`);
  await ctx.close();
}

// Interactions on desktop.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  const page = await ctx.newPage();
  await page.goto(`${base}/technologies`, { waitUntil: "networkidle" });
  const nav = page.locator('nav[aria-label="Primary"]');
  const tech = nav.getByRole("link", { name: "Technologies" });
  if ((await tech.getAttribute("aria-current")) !== "page") fail("active", "Technologies not marked aria-current on /technologies");
  // Hover opens the Explore menu.
  await nav.getByRole("button", { name: /Explore Projects/ }).hover();
  await page.waitForTimeout(450);
  if (!(await page.locator("#nav-panel").isVisible())) fail("hover", "Explore menu did not open on hover");
  // Escape closes and returns focus.
  await page.keyboard.press("Escape");
  await page.mouse.move(700, 600);
  await page.waitForTimeout(400);
  if (await page.locator("#nav-panel").isVisible()) fail("escape", "menu still open after Escape");
  // Keyboard: focus trigger, ArrowDown opens and focuses the first link, ArrowDown moves on, Escape returns focus.
  const services = nav.getByRole("button", { name: /Services/ });
  await services.focus();
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(350);
  const firstFocused = await page.evaluate(() => document.activeElement?.closest("#nav-panel") !== null);
  if (!firstFocused) fail("keyboard", "ArrowDown did not move focus into the Services menu");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const back = await page.evaluate(() => document.activeElement?.textContent?.includes("Services"));
  if (!back) fail("keyboard", "Escape did not return focus to the Services trigger");
  // Click opens; outside click closes.
  await services.click();
  await page.waitForTimeout(350);
  if (!(await page.locator("#nav-panel").isVisible())) fail("click", "Services menu did not open on click");
  await page.mouse.click(700, 700);
  await page.waitForTimeout(400);
  if (await page.locator("#nav-panel").isVisible()) fail("outside", "menu still open after outside click");
  // Direct navigation through a menu link.
  await services.click();
  await page.locator("#nav-panel").getByRole("link", { name: "Viva preparation", exact: true }).click();
  await page.waitForURL(/\/learn\/viva-preparation/);
  if ((await services.getAttribute("aria-expanded")) !== "false") fail("route", "menu not closed after navigating");
  await ctx.close();
}

// Mobile menu.
for (const width of [360, 390, 768]) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  const page = await ctx.newPage();
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Open menu" }).click();
  const dlg = page.getByRole("dialog", { name: "Menu" });
  await dlg.waitFor();
  await page.waitForTimeout(500); // let the slide-in finish
  const box = await dlg.boundingBox();
  if (!box || box.x < -1 || box.x + box.width > width + 1) fail(`mobile ${width}`, "menu panel outside the viewport");
  await dlg.getByRole("button", { name: "Explore Projects" }).click();
  await dlg.getByRole("link", { name: "Project ideas", exact: true }).waitFor();
  await dlg.getByRole("link", { name: "Project ideas", exact: true }).click();
  await page.waitForURL(/kind=topic/);
  await page.waitForTimeout(600);
  if (await dlg.isVisible()) fail(`mobile ${width}`, "menu still open after navigating");
  // A locked project list opens the compulsory unlock form on arrival; a visitor closes it with Escape first.
  const unlock = page.getByRole("dialog", { name: /Unlock all/ });
  if (await unlock.waitFor({ timeout: 4000 }).then(() => true, () => false)) { await page.keyboard.press("Escape"); await unlock.waitFor({ state: "hidden" }); }
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  if (await dlg.isVisible()) fail(`mobile ${width}`, "Escape did not close the menu");
  await page.getByRole("button", { name: "Open menu" }).click();
  await dlg.getByRole("button", { name: /Search projects/ }).click();
  await page.getByRole("dialog", { name: "Search" }).waitFor({ timeout: 3000 }).catch(() => fail(`mobile ${width}`, "search did not open from the menu"));
  await ctx.close();
}

await browser.close();
if (failures.length) { console.log(`FAIL (${failures.length})\n${failures.join("\n")}`); process.exit(1); }
console.log(`PASS: ${ROUTES.length} routes (server nav == hydrated nav, no hydration warnings, reload clean), desktop and mobile interactions`);
