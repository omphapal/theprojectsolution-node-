// Live check of the catalogue gate against the real stack (Next.js with its built-in Node.js API + MySQL).
//   QA_DB=tps_flow node scripts/qa-catalogue-gate.mjs [baseUrl]
// Verifies: server HTML never names projects before the form; the form opens on a domain page; a stored submission
// unlocks every domain and every project's details; MySQL holds the CATALOGUE interest and the per-project views.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3102";
const DB = process.env.QA_DB;
if (!DB) { console.error("Set QA_DB to the database the API uses (never a production database)."); process.exit(2); }
const MYSQL = process.env.QA_MYSQL ?? "C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe";
const sql = (q) => execFileSync(MYSQL, ["-h127.0.0.1", `-P${process.env.QA_DB_PORT ?? "3317"}`, "-uroot", "-N", DB, "-e", q], { encoding: "utf8" }).trim();

const titles = JSON.parse(readFileSync("src/data/catalogue-teasers.json", "utf8")).projects.map((p) => p.title);
const sample = titles.filter((t) => t.length > 18).slice(0, 60);
const results = [];
const check = (name, ok, extra = "") => { results.push([ok, name, extra]); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`); };

// 1. Server HTML of list pages names no project (the one public teaser page names only itself).
for (const path of ["/", "/projects", "/projects?track=iot", "/projects?kind=topic", "/technologies/esp32", "/compare", "/shortlist", "/llms.txt", "/llms-full.txt"]) {
  const html = await (await fetch(base + path)).text();
  const leaked = sample.filter((t) => html.includes(t) && t !== "Smart Irrigation System using ESP32"); // the home hero shows one public teaser
  check(`no project names in server HTML of ${path}`, leaked.length === 0, leaked.slice(0, 2).join(" | "));
}
check("public titles file is gone", (await fetch(base + "/catalogue-titles.json")).status === 404);
const api = await (await fetch(base + "/backend/catalogue/projects?pageSize=5")).json();
check("API list without a session is locked and nameless", api.locked === true && !JSON.stringify(api).includes("\"title\""));

// 2. The form on a domain page.
const RUN = Date.now().toString().slice(-7).replace(/\d/g, (d) => "abcdefghij"[d]);
const name = `Gate Tester ${RUN}`;
const mobile = `9${String(Date.now()).slice(-9)}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
const page = await ctx.newPage();
await page.goto(base + "/projects?track=iot", { waitUntil: "networkidle" });
const dialog = page.getByRole("dialog");
await dialog.waitFor({ timeout: 10000 });
check("short form opens on arrival at a domain page", await dialog.isVisible());
check("form headline shows the real total", /Unlock all \d+ projects/.test(await dialog.getByRole("heading").first().innerText()));
check("domain is preselected from the page", await dialog.getByRole("radio", { name: /^IoT/ }).isChecked());
check("locked list shows a real count", await page.getByText(/\d+ projects are waiting/).first().isVisible());
await dialog.getByRole("button", { name: "Unlock all projects" }).click();
check("empty submit shows field errors", (await dialog.getByRole("alert").count()) >= 3);
check("nothing unlocked after a failed submit", (await (await page.request.get(base + "/backend/catalogue/projects?pageSize=1")).json()).locked === true);
await dialog.getByLabel("Full name").fill(name);
await dialog.getByLabel("WhatsApp / mobile number").fill(mobile);
await dialog.getByLabel("Course or degree").fill("BE Computer");
await dialog.getByLabel(/What kind of project/).fill("ESP32 based monitoring");
await dialog.getByRole("checkbox").check();
await page.waitForTimeout(1300); // the server rejects implausibly fast submissions
await dialog.getByRole("button", { name: "Unlock all projects" }).click();
await dialog.getByRole("heading", { name: "All projects unlocked" }).waitFor({ timeout: 15000 });
check("confirmation only after the server stored it", true, (await dialog.getByText(/Reference TPS-/).innerText()).trim());
await dialog.getByRole("button", { name: "Show the projects" }).click();
await page.getByRole("heading", { name: /Smart Irrigation System using ESP32/ }).first().waitFor({ timeout: 15000 });
check("IoT list now shows real names", true);

// 3. Every domain and every project.
// IoT-first order puts IoT projects that also belong to AI/ML first, so narrow with a search.
await page.goto(base + "/projects?track=ai-ml&q=fruit%20disease", { waitUntil: "networkidle" });
// The readable list arrives after the page (a second request through the session): wait for it.
check("another domain (AI/ML) is unlocked too", await page.getByRole("heading", { name: /Fruit Disease Detection/i }).first().waitFor({ timeout: 15000 }).then(() => true, () => false));
check("no form on the unlocked domain page", !(await page.getByRole("dialog").isVisible().catch(() => false)));
await page.goto(base + "/projects/fruit-disease-detection-cnn", { waitUntil: "networkidle" });
await page.getByText("Full details unlocked.").first().waitFor({ timeout: 15000 });
check("an AI project's full details open without another form", await page.getByRole("heading", { name: "What you'll build" }).isVisible());
await page.goto(base + "/projects/smart-irrigation-system-esp32", { waitUntil: "networkidle" });
await page.getByText("Full details unlocked.").first().waitFor({ timeout: 15000 });
check("related projects are named once unlocked", await page.locator("#related-h").isVisible() && !(await page.getByText(/projects are waiting/).isVisible().catch(() => false)));
await page.goto(base + "/", { waitUntil: "networkidle" });
check("home featured projects are named once unlocked", await page.getByRole("link", { name: /Women Safety App/i }).first().isVisible().catch(() => false));
check("lab gallery tile opens its domain list", (await page.getByRole("link", { name: "Robotic hand with servo motors" }).getAttribute("href")) === "/projects?track=robotics");

// 4. MySQL.
const lead = sql(`SELECT id FROM leads WHERE full_name = '${name}'`);
check("lead stored", /^\d+$/.test(lead));
check("CATALOGUE interest with the domain and source page", sql(`SELECT COUNT(*) FROM project_interests WHERE lead_id = ${lead} AND kind = 'CATALOGUE' AND domain = 'iot' AND source_path LIKE '/projects?track=iot%' AND project_id IS NULL`) === "1");
check("consent recorded with the submission", sql(`SELECT JSON_EXTRACT(submission_json, '$.consent.given') FROM project_interests WHERE lead_id = ${lead}`) === "true");
check("project views counted per lead", Number(sql(`SELECT COUNT(*) FROM project_views WHERE lead_id = ${lead}`)) >= 2);
check("token stored only as a hash", sql(`SELECT LENGTH(token_hash) FROM lead_sessions WHERE lead_id = ${lead} ORDER BY id DESC LIMIT 1`) === "64");
const cookies = await ctx.cookies();
const tok = cookies.find((c) => c.name === "tps_lead");
check("session cookie is HttpOnly", !!tok?.httpOnly);
check("nothing about the visitor in localStorage", !(await page.evaluate(() => JSON.stringify(localStorage))).includes(mobile.slice(-6)));

// 5. A fresh browser is still locked.
const ctx2 = await browser.newContext();
const p2 = await ctx2.newPage();
await p2.goto(base + "/projects?track=robotics", { waitUntil: "networkidle" });
check("a different browser stays locked", await p2.getByText(/projects are waiting/).first().isVisible());
await browser.close();

const failed = results.filter((r) => !r[0]).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
