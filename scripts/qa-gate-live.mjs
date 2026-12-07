// Live end-to-end check of the project-interest gate (no mocks): browser → Next.js /backend (built-in Node.js API) → MySQL.
// Usage: node scripts/qa-gate-live.mjs [baseUrl]   (needs `next start` with API_BASE_URL pointing at a running API)
import { chromium } from "playwright";

const BASE = process.argv[2] ?? "http://localhost:3102";
const SLUG = "smart-irrigation-system-esp32";
const out = [];
const check = (name, ok, detail = "") => { out.push(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`); if (!ok) process.exitCode = 1; };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
const page = await ctx.newPage();

const direct = await page.request.get(`${BASE}/backend/catalogue/projects/${SLUG}/details`);
check("details API refuses a fresh browser", direct.status() === 403, `HTTP ${direct.status()}`);

await page.goto(`${BASE}/projects/${SLUG}`);
const html = await page.content();
check("teaser HTML has no feature text", !html.includes("Water usage log"));
const dialog = page.getByRole("dialog", { name: /Tell us who you are/ });
await dialog.waitFor({ state: "visible", timeout: 15000 });
check("interest form opens on arrival", await dialog.isVisible());
await dialog.getByLabel("Full name").fill("Live Gate Tester");
await dialog.getByLabel("WhatsApp / mobile number").fill(`98${String(Date.now()).slice(-8)}`);
await dialog.getByLabel("Course or degree").fill("BE / BTech");
await dialog.getByLabel(/College/).fill("Test College");
await dialog.getByRole("checkbox").check();
await page.waitForTimeout(1500);
await dialog.getByRole("button", { name: "View full details" }).click();
await page.getByText("Full details unlocked.").waitFor({ timeout: 15000 });
check("details unlock after a real submission", await page.getByText("Water usage log", { exact: true }).isVisible());
const cookie = (await ctx.cookies()).find((c) => c.name === "tps_lead");
check("HttpOnly lead cookie set through the proxy", !!cookie && cookie.httpOnly, cookie ? `path=${cookie.path} sameSite=${cookie.sameSite}` : "missing");
const ls = await page.evaluate(() => JSON.stringify(localStorage));
check("no personal data in localStorage", !ls.includes("Live Gate Tester") && !ls.includes("Test College"));

await page.reload();
await page.getByText("Full details unlocked.").waitFor({ timeout: 15000 });
check("details stay unlocked on reload (server session)", true);

await page.goto(`${BASE}/projects/fruit-disease-detection-cnn`);
const d2 = page.getByRole("dialog", { name: "Confirm your details" });
await d2.waitFor({ timeout: 15000 });
check("second project asks again, prefilled from the server", (await d2.textContent()).includes("Live Gate Tester"));

const other = await browser.newContext();
const res = await other.request.get(`${BASE}/backend/catalogue/projects/${SLUG}/details`);
check("a different browser still cannot read the details", res.status() === 403, `HTTP ${res.status()}`);

console.log(out.join("\n"));
await browser.close();
