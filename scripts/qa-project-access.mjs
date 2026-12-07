// End-to-end project-access test against the REAL stack (Next.js with its built-in Node.js API + MySQL). Nothing is mocked except the
// one deliberate failure case. Checks the database directly.
//
// Rules under test: project lists are locked until one short form is stored; the first project is reached the way a
// visitor from a search result reaches it (its public page), and its form unlocks every project. The other five are
// then opened from their now-readable domain listings with no second form, and each view is counted in MySQL.
//
//   node scripts/qa-project-access.mjs [baseUrl]
//   env: QA_DB (database name, required), QA_DB_HOST (127.0.0.1), QA_DB_PORT (3306), QA_DB_USER (root), MYSQL_PWD, MYSQL_BIN
//
// It writes test leads (names start with "QA Flow") into QA_DB. Point it at a test database, never at production.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";

const base = process.argv[2] ?? "http://localhost:3000";
const DB = process.env.QA_DB;
if (!DB) { console.error("Set QA_DB to a TEST database name."); process.exit(2); }
const MYSQL = process.env.MYSQL_BIN ?? "C:/Program Files/MySQL/MySQL Server 8.0/bin/mysql.exe";
const sql = (q) => execFileSync(MYSQL, ["-h", process.env.QA_DB_HOST ?? "127.0.0.1", "-P", process.env.QA_DB_PORT ?? "3306", "-u", process.env.QA_DB_USER ?? "root", "-N", "-B", DB, "-e", q], { encoding: "utf8" }).trim();
const esc = (s) => s.replace(/[^A-Za-z0-9 +_.@-]/g, "");

const PROJECTS = [
  { slug: "women-safety-app-live-location", domain: "android", label: "Women Safety Application" },
  { slug: "smart-irrigation-system-esp32", domain: "iot", label: "IoT project" },
  { slug: "smart-medicine-reminder-app", domain: "android", label: "Android project" },
  { slug: "fruit-disease-detection-cnn", domain: "ai-ml", label: "Fruit Disease Detection using CNN" },
  { slug: "stock-price-prediction-lstm", domain: "ai-ml", label: "Stock Price Prediction using LSTM" },
  { slug: "python-voice-assistant-desktop", domain: "python", label: "Python Voice Assistant for Desktop" },
];
const RUN_DIGITS = Date.now().toString().slice(-6);
const RUN = [...RUN_DIGITS].map((d) => "abcdefghij"[d]).join(""); // names are letters only
const MOBILE = `98${RUN_DIGITS}${String(Math.floor(Math.random() * 90) + 10)}`; // 10 digits, unique per run
const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

const browser = await chromium.launch();
const newSession = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch {} });
  return ctx;
};
const DETAILS = /What you.ll build|About this project idea/;
const dialog = (page) => page.locator("dialog.gate-dialog[open]");
const detailsShown = async (page) => DETAILS.test(await page.locator("#details").innerText());

/** Opens the (unlocked) domain listing and clicks the project card, as a student would. */
async function openFromListing(page, p) {
  await page.goto(`${base}/projects?track=${p.domain}`, { waitUntil: "networkidle" });
  let link = page.locator(`a[href="/projects/${p.slug}"]`).first();
  if (!(await link.count())) { // not on the first page of the listing: use the listing's search
    await page.goto(`${base}/projects?track=${p.domain}&q=${encodeURIComponent(p.slug.split("-").slice(0, 3).join(" "))}`, { waitUntil: "networkidle" });
    link = page.locator(`a[href="/projects/${p.slug}"]`).first();
  }
  await link.waitFor({ timeout: 15000 }); // the readable list arrives through the session after the page
  await link.click();
  await page.waitForURL(`**/projects/${p.slug}`);
}

async function fill(page, { name, mobile, course, college, year, requirements }) {
  const d = dialog(page);
  await d.getByLabel("Full name").fill(name);
  await d.getByLabel("WhatsApp / mobile number").fill(mobile);
  await d.getByLabel("Course or degree").fill(course);
  if (college) await d.getByLabel("College").fill(college);
  if (year) await d.getByLabel("Academic year").selectOption(year);
  if (requirements) await d.getByLabel("Anything specific you need?").fill(requirements);
}

const A = await newSession();
const pa = await A.newPage();
pa.on("response", async (r) => { if (r.url().includes("/leads/interest") && r.request().method() === "POST" && r.status() !== 200) console.log(`      POST /leads/interest -> ${r.status()} ${(await r.text().catch(() => "")).slice(0, 200)}`); });
let leadId = null;

for (const [i, p] of PROJECTS.entries()) {
  const tag = `[${p.label}]`;
  if (i === 0) {
    // Before the form: the domain listing names nothing.
    await pa.goto(`${base}/projects?track=${p.domain}`, { waitUntil: "networkidle" });
    check(`${tag} domain listing is locked before the form`, (await pa.locator(`a[href="/projects/${p.slug}"]`).count()) === 0 && await pa.getByText(/projects are waiting/).first().isVisible());
    await pa.keyboard.press("Escape");
    // Arriving from a search result: the public page (title + one line), then the form.
    await pa.goto(`${base}/projects/${p.slug}`, { waitUntil: "networkidle" });
    await dialog(pa).waitFor({ state: "visible", timeout: 15000 });
    check(`${tag} form opens on the project page`, await dialog(pa).isVisible());
    check(`${tag} full details are not in the page before submitting`, !(await detailsShown(pa)));
    const selected = await dialog(pa).locator(".gate-project").innerText();
    const dbTitle = sql(`SELECT title FROM projects WHERE slug='${p.slug}'`);
    check(`${tag} selected project filled in from the database record`, selected.includes(dbTitle), dbTitle);
    // Missing required fields: client validation blocks, nothing is sent, nothing unlocks.
    let posted = 0; pa.on("request", (r) => { if (r.url().includes("/leads/interest") && r.method() === "POST") posted++; });
    await dialog(pa).getByRole("button", { name: "View full details" }).click();
    const errs = await dialog(pa).locator("[role=alert]").allInnerTexts();
    check(`${tag} empty submit shows field errors`, errs.some((e) => /full name/i.test(e)) && errs.some((e) => /mobile/i.test(e)) && errs.some((e) => /course/i.test(e)) && errs.some((e) => /agree/i.test(e)), errs.join(" | "));
    check(`${tag} empty submit sends nothing`, posted === 0);
    // Invalid mobile is rejected by the SERVER too (bypassing the browser checks).
    await pa.request.get(`${base}/backend/auth/csrf`);
    const xsrf = decodeURIComponent((await A.cookies()).find((c) => c.name === "XSRF-TOKEN")?.value ?? "");
    const bad = await pa.request.post(`${base}/backend/leads/interest`, { data: { projectSlug: p.slug, name: "QA Flow", mobile: "12345", course: "BE", consent: true, website: "", elapsedMs: 5000 }, headers: { "X-XSRF-TOKEN": xsrf } });
    check(`${tag} server rejects an invalid mobile`, bad.status() === 400, `HTTP ${bad.status()}`);
    // A failed save must not unlock: make the save fail once.
    await pa.route("**/backend/leads/interest", (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Simulated database failure" }) }));
    await fill(pa, { name: `QA Flow ${RUN}`, mobile: `${MOBILE.slice(0, 5)} ${MOBILE.slice(5)}`, course: "BE Computer", college: "QA Institute of Technology", year: "Final year", requirements: "Testing the access flow" });
    await dialog(pa).locator('input[type="checkbox"]').check();
    await pa.waitForTimeout(1300);
    await dialog(pa).getByRole("button", { name: "View full details" }).click();
    await dialog(pa).locator("[role=alert]").last().waitFor();
    check(`${tag} failed save shows an error and does not unlock`, (await dialog(pa).isVisible()) && !(await detailsShown(pa)) && (await dialog(pa).getByRole("heading", { name: /unlocked/i }).count()) === 0 && /nothing was saved/.test(await dialog(pa).locator("[role=alert]").last().innerText()));
    check(`${tag} failed save leaves the catalogue locked`, (await (await pa.request.get(`${base}/backend/catalogue/projects?pageSize=1`)).json()).locked === true);
    await pa.unroute("**/backend/leads/interest");
    await dialog(pa).getByRole("button", { name: "View full details" }).click();

    const confirm = dialog(pa).getByRole("heading", { name: "Full details unlocked" });
    await confirm.waitFor({ timeout: 15000 });
    const ref = (await dialog(pa).locator("text=/Reference /").innerText()).replace("Reference ", "").trim();
    check(`${tag} confirmation screen after the server saved it`, !!ref, ref);
    await dialog(pa).getByRole("button", { name: "View full details" }).click();
    await pa.waitForTimeout(400);
    check(`${tag} full details visible after unlocking`, await detailsShown(pa));
    const row = sql(`SELECT i.lead_id, p.slug, i.kind, i.status, l.mobile, JSON_EXTRACT(i.submission_json,'$.consent.given') FROM project_interests i JOIN projects p ON p.id=i.project_id JOIN leads l ON l.id=i.lead_id WHERE i.reference_id='${esc(ref)}'`).split("\t");
    check(`${tag} MySQL has the project_interests row for this project`, row[1] === p.slug && row[2] === "PROJECT" && row[3] === "NEW", row.join(" "));
    check(`${tag} mobile stored normalised (+91…)`, row[4] === `+91${MOBILE}`, row[4]);
    check(`${tag} consent recorded with the submission`, row[5] === "true");
    leadId = row[0];
  } else {
    // Already unlocked: the domain listing names its projects and the project opens with no second form.
    await openFromListing(pa, p);
    await pa.locator("#details").getByText("Full details unlocked.").waitFor({ timeout: 15000 });
    check(`${tag} opened from its unlocked domain listing`, true);
    check(`${tag} full details shown with no second form`, (await detailsShown(pa)) && !(await dialog(pa).isVisible()));
    check(`${tag} view counted for this lead in MySQL`, sql(`SELECT COUNT(*) FROM project_views v JOIN projects p ON p.id=v.project_id WHERE v.lead_id=${Number(leadId)} AND p.slug='${p.slug}'`) === "1");
  }

  // Refresh and direct URL keep access for this session.
  await pa.reload({ waitUntil: "networkidle" });
  await pa.waitForTimeout(800);
  check(`${tag} still unlocked after refresh, no form`, (await detailsShown(pa)) && !(await dialog(pa).isVisible()));
  const direct = await A.newPage();
  await direct.goto(`${base}/projects/${p.slug}`, { waitUntil: "networkidle" });
  await direct.waitForTimeout(800);
  check(`${tag} direct URL in the same session shows details`, await detailsShown(direct));
  await direct.close();

  // A separate browser session cannot see the details, in the page or through the API.
  const B = await newSession();
  const pb = await B.newPage();
  await pb.goto(`${base}/projects/${p.slug}`, { waitUntil: "networkidle" });
  await dialog(pb).waitFor({ state: "visible", timeout: 15000 });
  const api = await pb.request.get(`${base}/backend/catalogue/projects/${p.slug}/details`);
  check(`${tag} separate session: form shown, details hidden, API 403`, !(await detailsShown(pb)) && api.status() === 403, `API ${api.status()}`);
  const forged = await pb.request.get(`${base}/backend/catalogue/projects/${p.slug}/details`, { headers: { cookie: "tps_lead=forged-token-forged-token-forged-token" } });
  check(`${tag} forged session cookie is refused`, forged.status() === 403, `API ${forged.status()}`);
  const html = await (await pb.request.get(`${base}/projects/${p.slug}`)).text();
  const detail = await (await pa.request.get(`${base}/backend/catalogue/projects/${p.slug}/details`)).json();
  const leaked = [...(detail.features ?? []), ...(detail.deliverables ?? [])].filter((x) => html.includes(x));
  check(`${tag} gated text is not in the public HTML`, leaked.length === 0, leaked.slice(0, 2).join(" | "));
  await B.close();
}

// One stored submission, six projects opened: one interest record, a view per project.
check("one interest record for the lead (one form)", sql(`SELECT COUNT(*) FROM project_interests WHERE lead_id=${Number(leadId)}`) === "1");
check("a view recorded for every project opened", Number(sql(`SELECT COUNT(DISTINCT project_id) FROM project_views WHERE lead_id=${Number(leadId)}`)) >= PROJECTS.length);
// Access covers the whole catalogue: even a project this visitor never opened.
const other = await pa.request.get(`${base}/backend/catalogue/projects/heart-disease-prediction-ml/details`);
check("one form unlocks a project in yet another domain", other.status() === 200, `API ${other.status()}`);

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${failed.length ? `\nFAILED:\n${failed.map((f) => `  ${f.name} ${f.detail}`).join("\n")}` : ""}`);
console.log(`Test lead: QA Flow ${RUN}, +91${MOBILE}, lead id ${leadId}`);
process.exit(failed.length ? 1 : 0);
