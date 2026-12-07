// Crawl routes and exercise interactions, collecting console errors/warnings (incl. hydration),
// page errors, failed requests and 4xx/5xx responses.
// Usage: node scripts/qa-console.mjs [baseUrl]   (default http://localhost:3000 — run against `next dev`)
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const ROUTES = [
  "/", "/projects", "/projects?track=iot&build=hardware", "/projects/women-safety-app-live-location",
  "/projects/smart-irrigation-system-esp32", "/projects/heart-disease-prediction-ml", "/projects/decentralised-voting-system",
  "/projects/python-voice-assistant-desktop", "/projects/ecommerce-website-mern",
  "/finder", "/compare", "/shortlist", "/projects?kind=topic", "/project-topics?category=IoT&page=2",
  "/technologies", "/technologies/esp32", "/technologies/android", "/technologies/blockchain",
  "/learn", "/learn/viva-preparation", "/learn/choose-a-final-year-project", "/checklist",
  "/services", "/services/final-year-projects", "/about", "/contact", "/contact?project=online-examination-system",
  "/custom-project", "/custom-project?base=iot-home-automation", "/faq", "/knowledge", "/privacy-policy", "/terms", "/cookie-policy",
  "/admin", "/credits", "/finder?level=mini", "/this-page-does-not-exist",
];
// Expected while the API (or its database) is unavailable; reported separately, not as failures.
const isApiNoise = (s) => /\/backend\/|ECONNREFUSED|Failed to load resource.*(502|503|500)/.test(s);

const browser = await chromium.launch();
const issues = [];
const apiNoise = new Set();

async function visit(width, path, act) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  const page = await ctx.newPage();
  const log = (kind, text) => {
    if (isApiNoise(text)) { apiNoise.add(text.slice(0, 140)); return; }
    issues.push(`[${width}] ${path} ${kind}: ${text.replace(/\s+/g, " ").slice(0, 400)}`);
  };
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") log(`console.${m.type()}`, m.text()); });
  page.on("pageerror", (e) => log("pageerror", e.message));
  page.on("requestfailed", (r) => { if (!/_next\/webpack-hmr|__nextjs/.test(r.url())) log("requestfailed", `${r.url()} ${r.failure()?.errorText}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().endsWith(path) && !/favicon/.test(r.url())) log(`http ${r.status()}`, r.url()); });
  try {
    await page.goto(base + path, { waitUntil: "networkidle", timeout: 60_000 });
    await page.waitForTimeout(800);
    if (act) await act(page);
  } catch (e) { log("script", e.message.split("\n")[0]); }
  await ctx.close();
}

for (const width of [1440, 390]) for (const p of ROUTES) await visit(width, p);

// Interactions
await visit(1440, "/", async (page) => {
  await page.locator('nav[aria-label="Primary"]').getByRole("button", { name: "Explore Projects" }).click(); await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.locator('nav[aria-label="Primary"]').getByRole("button", { name: "Services" }).click(); await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  await page.keyboard.press("/"); await page.getByRole("combobox", { name: "Search" }).fill("esp"); await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  for (const tab of await page.getByRole("tab").all()) { await tab.click(); await page.waitForTimeout(150); }
  await page.mouse.move(1000, 400); await page.mouse.move(1100, 500); await page.waitForTimeout(300);
});
await visit(390, "/", async (page) => {
  await page.getByRole("button", { name: "Open menu" }).click(); await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Close menu" }).click();
});
await visit(1440, "/projects", async (page) => {
  const q = page.getByLabel("Search projects", { exact: true });
  await q.fill("an"); await page.waitForTimeout(300); await q.fill("");
  await page.getByRole("complementary", { name: "Filters" }).getByRole("button", { name: /AI & Machine Learning/ }).click();
  await page.getByRole("button", { name: /Add .* to comparison/ }).nth(0).click();
  await page.getByRole("button", { name: /Add .* to comparison/ }).nth(0).click();
  await page.getByRole("button", { name: /^Save / }).first().click();
  await page.getByLabel("Sort").selectOption("az");
  await page.getByRole("link", { name: "Compare now" }).click(); await page.waitForTimeout(800);
});
await visit(390, "/projects", async (page) => {
  await page.getByRole("button", { name: /Filters/ }).click(); await page.waitForTimeout(300);
  await page.getByRole("dialog", { name: "Filters" }).getByRole("button", { name: "Hardware + software" }).click();
  await page.getByRole("button", { name: /^Show \d+ project/ }).click();
});
await visit(1440, "/finder", async (page) => {
  // Customize My Project: the 7-step wizard.
  const next = () => page.getByRole("button", { name: /^(Next|See recommendations|Continue)/ }).click();
  await page.locator("label", { hasText: "IoT & Embedded Systems" }).click(); await next();
  await page.getByText("Modify an existing project", { exact: true }).click(); await next();
  await page.getByLabel("Course or degree").selectOption("BE / BTech"); await next();
  await page.getByText("Arduino", { exact: true }).click(); await next();
  await page.getByLabel(/What should the project do/).fill("soil moisture monitoring with SMS alerts"); await next();
  await page.waitForTimeout(1500);
});
await visit(1440, "/checklist", async (page) => { await page.getByRole("checkbox").first().check(); await page.reload({ waitUntil: "networkidle" }); });
await visit(1440, "/contact", async (page) => {
  await page.getByRole("button", { name: "Send enquiry" }).click(); await page.waitForTimeout(300);
  await page.getByLabel("Full name").fill("QA"); await page.getByLabel("Mobile / WhatsApp").fill("9876543210");
  await page.getByLabel("Email").fill("qa@example.com"); await page.getByLabel("What do you need?").fill("Testing the enquiry form flow.");
  await page.getByRole("checkbox").check(); await page.getByRole("button", { name: "Send enquiry" }).click(); await page.waitForTimeout(3000);
});
await visit(1440, "/custom-project", async (page) => { await page.waitForTimeout(500); });

await browser.close();
console.log(issues.length ? `ISSUES (${issues.length}):\n` + [...new Set(issues)].join("\n") : "No console errors, warnings, page errors or failed requests.");
if (apiNoise.size) console.log(`\nExpected API-offline noise (${apiNoise.size} distinct):\n` + [...apiNoise].slice(0, 5).join("\n"));
