import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

/** The catalogue the site renders when the API is unreachable (generated from the same dataset as the DB import). */
type Teaser = { slug: string; title: string; kind: string; domain: string; secondaryDomains: string[] };
const CATALOGUE: Teaser[] = JSON.parse(readFileSync("src/data/catalogue-teasers.json", "utf8")).projects;
const TOTAL = CATALOGUE.length;

/**
 * End-to-end journeys for the public site. These run against `next start` with the Spring API
 * unavailable unless one is configured, so they also verify the honest offline behaviour.
 */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch { /* no storage on about:blank */ } });
});

/**
 * The catalogue is locked until a visitor submits the short form; the server then answers GET /catalogue/projects with
 * names through the visitor's HttpOnly session. These tests run without the API, so a visitor who has already unlocked
 * is simulated by answering the two browser requests involved (who am I, and the readable list) with the same dataset.
 * Server-side enforcement is covered by the backend integration tests and scripts/qa-catalogue-gate.mjs (real stack).
 */
const LIST = /\/backend\/catalogue\/projects(\?|$)/;
async function asUnlockedVisitor(page: Page) {
  await page.route("**/backend/leads/me", (r) => r.fulfill({ json: { known: true, access: "catalogue", prefill: { name: "Asha Patil", mobile: "+919876543210", course: "BE / BTech" } } }));
  await page.route(LIST, (r) => r.fulfill({ json: { locked: false, items: API_ORDER, total: TOTAL, page: 1, pageSize: 1000 } }));
}
/** The API's default order (CatalogueStore.defaultOrder): domain priority, IoT first; full projects before ideas. */
const RANK = ["iot", "embedded", "robotics", "ai-ml", "data-science", "android", "python", "web", "blockchain"];
const API_ORDER = [...(CATALOGUE as (Teaser & { order: number })[])].sort((a, b) =>
  (RANK.indexOf(a.domain) + 99) % 99 - (RANK.indexOf(b.domain) + 99) % 99 || (a.kind === b.kind ? 0 : a.kind === "detailed" ? -1 : 1) || a.order - b.order);

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Console errors include production hydration failures (React #418/#423). Requests to the
  // offline Spring API (/backend/*) are expected in this environment and ignored.
  page.on("console", (m) => { if (m.type() === "error" && !/\/backend\/|status of 5\d\d/.test(m.text() + (m.location()?.url ?? ""))) errors.push(`console: ${m.text()}`); });
  return errors;
}

const ROUTES = [
  "/", "/projects", "/projects/women-safety-app-live-location", "/projects/smart-irrigation-system-esp32", "/projects/borewell-rescue-project",
  "/finder", "/compare", "/shortlist", "/project-topics", "/technologies", "/technologies/esp32", "/technologies/python",
  "/learn", "/learn/viva-preparation", "/checklist", "/services", "/services/documentation", "/about", "/contact",
  "/custom-project", "/faq",
];

test.describe("routes", () => {
  for (const path of ROUTES) {
    test(`${path} renders with one h1, no page errors and no horizontal overflow`, async ({ page }) => {
      const errors = watchErrors(page);
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("main#main")).toHaveCount(1);
      for (const width of [1440, 360]) {
        await page.setViewportSize({ width, height: 900 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `overflow at ${width}px`).toBeLessThanOrEqual(0);
      }
      expect(errors).toEqual([]);
    });
  }

  test("unknown project, technology and guide return 404", async ({ page }) => {
    for (const path of ["/projects/this-project-does-not-exist", "/technologies/not-a-tech", "/learn/not-a-guide"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
    }
  });
});

test.describe("legacy URLs from the PHP site", () => {
  // Next.js carries the original query string through; pages declare canonical URLs.
  const cases: [string, RegExp][] = [
    ["/project.php?slug=iot-smart-parking-system", /\/projects\/iot-smart-parking-system(\?|$)/],
    ["/projects.php?cat=iot", /\/projects\?.*track=iot/],
    ["/projects.php?branch=computer-it", /\/projects\?.*branch=Computer/],
    ["/projects.php", /\/projects$/],
    ["/services.php", /\/services$/],
    ["/contact.php", /\/contact$/],
    ["/resources", /\/learn$/],
  ];
  for (const [from, to] of cases) {
    test(`${from} redirects`, async ({ page }) => {
      await page.goto(from);
      expect(page.url()).toMatch(to);
    });
  }
});

test("explore: search, filter, empty state and clear", async ({ page }) => {
  await asUnlockedVisitor(page);
  await page.goto("/projects");
  const count = page.locator("#results-heading");
  await expect(count).toContainText(`${TOTAL} of ${TOTAL}`);
  // IoT leads the default order.
  await expect(page.locator("section[aria-labelledby=results-heading] article").first()).toContainText(/IoT/);
  await page.getByLabel("Search projects", { exact: true }).fill("esp32");
  await expect(count).not.toContainText(`${TOTAL} of`);
  await expect(page.getByRole("link", { name: "Smart Irrigation System using ESP32", exact: true })).toBeVisible();
  await page.getByLabel("Search projects", { exact: true }).fill("");
  await page.getByRole("button", { name: "Hardware + software" }).first().click();
  expect(page.url()).toContain("build=hardware");
  await page.getByLabel("Search projects", { exact: true }).fill("zzzz-nothing");
  await expect(page.getByText("No catalogue project matches")).toBeVisible();
  await expect(page.locator("section[aria-labelledby=results-heading]").getByRole("link", { name: "Customize My Project" })).toHaveAttribute("href", "/custom-project");
  await expect(page.locator("section[aria-labelledby=results-heading]").getByRole("link", { name: "Unlock Projects" })).toHaveAttribute("href", "/finder");
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(count).toContainText(`${TOTAL} of ${TOTAL}`);
});

test("explore: project ideas filter and IoT theme", async ({ page }) => {
  await asUnlockedVisitor(page);
  await page.goto("/projects?kind=topic");
  const ideas = CATALOGUE.filter((p) => p.kind === "topic").length;
  await expect(page.locator("#results-heading")).toContainText(`${ideas} of ${TOTAL}`);
  await expect(page.getByText("Project idea").first()).toBeVisible();
});

test("explore: track filter from URL", async ({ page }) => {
  await asUnlockedVisitor(page);
  await page.goto("/projects?track=ai-ml");
  const n = CATALOGUE.filter((p) => p.domain === "ai-ml" || p.secondaryDomains.includes("ai-ml")).length;
  await expect(page.locator("#results-heading")).toContainText(`${n} of ${TOTAL}`);
});

/* ---------- Mandatory project-interest gate ----------
 * Server-side enforcement (403 without a recorded interest, no bypass by URL) is covered by the backend
 * integration tests against real MySQL. These tests drive the browser flow with the API responses mocked. */

const FACE = { slug: "face-recognition-attendance-system", title: "Face Recognition Attendance System", kind: "detailed", domain: "python",
  technologies: ["Python", "OpenCV", "Tkinter", "MySQL"], features: ["Face registration", "Real-time recognition"], deliverables: ["Full source code", "Project report"] };

async function mockGate(page: Page, opts: { known?: boolean } = {}) {
  const state = { unlocked: false, posted: null as Record<string, unknown> | null };
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/leads/me", (r) => r.fulfill({ json: opts.known ? { known: true, prefill: { name: "Asha Patil", mobile: "+919876543210", course: "BE / BTech" } } : { known: false } }));
  await page.route(`**/backend/catalogue/projects/${FACE.slug}/details`, (r) => state.unlocked
    ? r.fulfill({ json: FACE }) : r.fulfill({ status: 403, json: { status: 403, message: "INTEREST_REQUIRED" } }));
  await page.route("**/backend/leads/interest", async (r) => {
    state.posted = r.request().postDataJSON();
    const b = state.posted as Record<string, string>;
    if (!b.name || !b.mobile || !b.course) return r.fulfill({ status: 400, json: { fieldErrors: { name: "Enter your full name." } } });
    state.unlocked = true;
    return r.fulfill({ status: 201, json: { referenceId: "TPS-TEST", unlocked: true, slug: FACE.slug } });
  });
  return state;
}

test("project page: teaser is public, full details are not in the page", async ({ page }) => {
  await page.goto(`/projects/${FACE.slug}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(FACE.title);
  await expect(page.locator("link[rel=canonical]")).toHaveAttribute("href", /\/projects\/face-recognition-attendance-system$/);
  const html = await page.content();
  expect(html).not.toContain("Real-time recognition");
  expect(html).not.toContain("Excel/CSV export");
  const wa = page.getByRole("link", { name: /^Ask on WhatsApp/ }).first();
  await expect(wa).toHaveAttribute("href", /wa\.me\/917030464000\?text=.*Face%20Recognition%20Attendance%20System/);
  await expect(wa).toHaveAttribute("rel", /noopener/);
  // With the API unreachable the visitor is told so honestly, and nothing is unlocked.
  await expect(page.getByText("Full project details are temporarily unavailable.")).toBeVisible();
});

test("project gate: form appears, validates, saves and unlocks the details", async ({ page }) => {
  const state = await mockGate(page);
  await page.goto(`/projects/${FACE.slug}`);
  const dialog = page.getByRole("dialog", { name: /Tell us who you are/ });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(FACE.title);
  await dialog.getByRole("button", { name: "View full details" }).click();
  await expect(dialog.getByText("Enter your full name (letters only, at least 2 characters).")).toBeVisible();
  await expect(dialog.getByText(/Selected project/)).toBeVisible(); // filled in from the record, not typed
  await expect(dialog.getByRole("progressbar", { name: "Required details completed" })).toHaveAttribute("aria-valuenow", "0");
  await expect(dialog.getByText(/Please agree/)).toBeVisible();
  await dialog.getByLabel("Full name").fill("Asha Patil");
  await dialog.getByLabel("WhatsApp / mobile number").fill("98765 43210");
  await dialog.getByLabel("Course or degree").fill("BE / BTech");
  await expect(dialog.getByRole("checkbox", { name: /Optional: let the team see/ })).not.toBeChecked(); // separate permission, off by default
  await dialog.getByRole("checkbox", { name: /I agree/ }).check();
  await expect(dialog.getByLabel("Full name")).toHaveValue("Asha Patil");
  await page.waitForTimeout(1300); // the server rejects implausibly fast submissions
  await expect(dialog.getByRole("progressbar", { name: "Required details completed" })).toHaveAttribute("aria-valuenow", "4");
  await dialog.getByRole("button", { name: "View full details" }).click();
  // Confirmation only after the server accepted it, then the details.
  await expect(page.getByRole("heading", { name: "Full details unlocked" })).toBeVisible();
  await expect(page.getByText("Reference TPS-TEST")).toBeVisible();
  await page.getByRole("button", { name: "View full details" }).click();
  await expect(page.getByText("Full details unlocked.")).toBeVisible();
  expect(state.posted).toMatchObject({ projectSlug: FACE.slug, name: "Asha Patil", course: "BE / BTech", consent: true, website: "" });
  await expect(page.getByRole("heading", { name: "What you get" })).toBeVisible();
  await expect(page.getByText("Real-time recognition", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prepare for your viva" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn OpenCV" })).toHaveAttribute("href", "/technologies/opencv");
});

test("project gate: a returning visitor only confirms their details", async ({ page }) => {
  const state = await mockGate(page, { known: true });
  await page.goto(`/projects/${FACE.slug}`);
  const dialog = page.getByRole("dialog", { name: "Confirm your details" });
  await expect(dialog).toContainText("Asha Patil");
  await expect(dialog.getByRole("button", { name: /Not you\?/ })).toBeVisible();
  await page.waitForTimeout(1300);
  await dialog.getByRole("button", { name: "Confirm and view details" }).click();
  await page.getByRole("button", { name: "View full details" }).click();
  await expect(page.getByText("Full details unlocked.")).toBeVisible();
  expect(state.posted).toMatchObject({ projectSlug: FACE.slug, mobile: "+919876543210" });
});

test("save and compare two projects", async ({ page }) => {
  await asUnlockedVisitor(page);
  await page.goto("/projects?track=android&kind=detailed");
  await page.getByRole("button", { name: "Add Women Safety App with Live Location Sharing to comparison" }).click();
  await page.getByRole("button", { name: "Add Smart Medicine Reminder App to comparison" }).click();
  await page.getByRole("button", { name: "Save Smart Medicine Reminder App" }).click();
  const tray = page.getByRole("region", { name: "Comparison tray" });
  await expect(tray).toContainText("Compare 2/3");
  await tray.getByRole("link", { name: "Compare now" }).click();
  await expect(page).toHaveURL(/\/compare$/);
  await expect(page.locator("table thead th")).toHaveCount(2);
  await expect(page.getByText(/They share/)).toContainText("Android");
  await page.goto("/shortlist");
  await expect(page.getByRole("link", { name: "Smart Medicine Reminder App", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Saved projects \(1\)/ })).toBeVisible();
});

test("unlock projects: 7 steps, catalogue project types, real recommendations with reasons, saved enquiry", async ({ page }) => {
  let posted: Record<string, unknown> | null = null;
  let typesAsked = "";
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/catalogue/project-types**", async (r) => { typesAsked = new URL(r.request().url()).searchParams.get("domain") ?? ""; await r.fulfill({ json: { domain: typesAsked, items: [{ key: "health-monitoring", label: "Health monitoring", count: 7 }, { key: "smart-agriculture", label: "Smart agriculture", count: 5 }] } }); });
  await page.route("**/backend/leads/custom", async (r) => { posted = r.request().postDataJSON(); await r.fulfill({ status: 201, json: { referenceId: "TPS-WIZ123" } }); });
  await asUnlockedVisitor(page);
  await page.goto("/finder");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Tell us what you need");
  await expect(page.locator("nav[aria-label=Breadcrumb], nav[aria-label=breadcrumb]").first()).toContainText("Unlock Projects");
  const next = () => page.getByRole("button", { name: /^(Next|See recommendations|Continue)/ }).click();
  await page.locator("label", { hasText: "IoT & Embedded Systems" }).click(); await next();
  // Step 2 lists the project types that exist in the catalogue for the chosen domain, with real counts.
  await expect(page.getByText("7 projects in the catalogue")).toBeVisible();
  expect(typesAsked).toBe("iot");
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();
  await page.getByText("Health monitoring", { exact: true }).click();
  await page.getByText("Modify an existing project", { exact: true }).click(); await next();
  await page.getByLabel("Course or degree").selectOption("BE / BTech");
  await page.getByLabel(/Branch or department/).selectOption("Electronics & Telecom");
  await page.getByLabel(/Submission deadline/).selectOption("Within 1 month"); await next();
  await page.getByText("Arduino", { exact: true }).click(); await page.getByText("GSM", { exact: true }).click();
  await page.getByLabel("Add another technology").fill("MQTT"); await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove MQTT" })).toBeVisible();
  await next();
  await page.getByLabel(/What should the project do/).fill("health monitoring with SMS alerts");
  await expect(page.getByLabel(/Hardware components/)).toBeVisible(); // hardware question only for hardware domains
  await expect(page.getByRole("button", { name: "Circuit diagram" })).toBeVisible();
  await page.getByRole("button", { name: "Viva preparation" }).click();
  // Back and forward keep every answer.
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByRole("checkbox", { name: "Arduino" })).toBeChecked();
  await next();
  await expect(page.getByLabel(/What should the project do/)).toHaveValue("health monitoring with SMS alerts");
  await next();
  // API unreachable in this run: the same rules run over the same catalogue, and the page says so.
  await expect(page.getByText(/worked out in your browser from the same catalogue/)).toBeVisible();
  const cards = page.locator("input[name=rec]");
  expect(await cards.count()).toBeGreaterThanOrEqual(4); // 3+ matches and the custom option
  await expect(page.getByText("In your chosen domain").first()).toBeVisible();
  await expect(page.getByText(/Uses Arduino, which you selected|Uses GSM, which you selected/).first()).toBeVisible();
  const firstCard = page.locator("ul input[name=rec]").first().locator("xpath=..");
  const firstTitle = await firstCard.locator("span.font-semibold").first().innerText();
  expect(CATALOGUE.some((p) => p.title === firstTitle)).toBe(true);
  const compareFirst = page.locator("li").filter({ has: page.locator("input[name=rec]") }).first().locator("button[aria-pressed]");
  await expect(compareFirst).toHaveAccessibleName(`Compare ${firstTitle}`);
  await compareFirst.click();
  await expect(compareFirst).toHaveAttribute("aria-pressed", "true");
  await firstCard.click();
  await expect(page.locator("ul input[name=rec]").first()).toBeChecked();
  await next();
  await page.getByLabel("Full name").fill("Ravi Kumar");
  await page.getByLabel("WhatsApp / mobile number").fill("9123456780");
  await page.getByRole("checkbox").check();
  await page.waitForTimeout(1300);
  await page.getByRole("button", { name: "Submit my requirements" }).click();
  await expect(page.getByRole("heading", { name: "Your requirements are saved." })).toBeVisible();
  await expect(page.getByText("TPS-WIZ123").first()).toBeVisible();
  expect(posted).toMatchObject({ name: "Ravi Kumar", course: "BE / BTech", consent: true, answers: {
    domain: "iot", projectType: "health-monitoring", projectTypeLabel: "Health monitoring", approach: "modify", deadline: "Within 1 month",
    technologies: ["Arduino", "GSM", "MQTT"], deliverables: ["Viva preparation"] } });
  const wa = waText(await page.getByRole("link", { name: /Open WhatsApp/ }).getAttribute("href"));
  expect(wa).toContain("Reference: TPS-WIZ123");
  expect(wa).toContain("Project type: Health monitoring");
  expect(wa).toContain(`Selected project: ${firstTitle}`);
});

test("unlock projects: a failed save keeps the answers and offers WhatsApp with them", async ({ page }) => {
  let attempts = 0;
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/leads/custom", async (r) => { attempts++; await r.fulfill({ status: 503, json: { message: "down" } }); });
  // The API is down for this student (the app now serves a real API during e2e runs, so say so explicitly).
  await page.route("**/backend/catalogue/project-types**", (r) => r.fulfill({ status: 503, json: { message: "down" } }));
  await asUnlockedVisitor(page);
  await page.goto("/finder?domain=android");
  await expect(page.getByText("Step 2 of 7")).toBeVisible(); // domain preselected from the link
  // Project types could not be loaded (no API): the student can retry, or carry on with the open choices.
  await expect(page.getByRole("button", { name: "try again" })).toBeVisible();
  await page.getByText("Not sure yet", { exact: true }).click();
  const next = () => page.getByRole("button", { name: /^(Next|See recommendations|Continue)/ }).click();
  await next();
  await page.getByLabel("Course or degree").selectOption("BCA"); await next(); await next();
  await page.getByLabel(/What should the project do/).fill("attendance with face recognition"); await next();
  await expect(page.locator("input[name=rec]").first()).toBeVisible(); await next();
  await page.getByLabel("Full name").fill("Meera Shah");
  await page.getByLabel("WhatsApp / mobile number").fill("9988776655");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Submit my requirements" }).click();
  await expect(page.getByText(/your requirements were not saved/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your requirements are saved." })).toHaveCount(0);
  const wa = waText(await page.getByRole("link", { name: /Open WhatsApp/ }).getAttribute("href"));
  expect(wa).toContain("Name: Meera Shah");
  expect(wa).toContain("Domain: Android Development");
  expect(wa).toContain("attendance with face recognition");
  expect(wa).not.toContain("Reference:");
  await page.getByRole("button", { name: "Try saving again" }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(page.getByLabel("Full name")).toHaveValue("Meera Shah");
});

/** A real 1×1 PNG and a minimal PDF, so the browser and server signature checks see genuine files. */
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test("request a project: four steps, review, GitHub check, uploads, saved request with summary and WhatsApp", async ({ page }) => {
  let body = "";
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/leads/me", (r) => r.fulfill({ json: { known: false } }));
  await page.route("**/backend/github/inspect", (r) => r.fulfill({ json: {
    status: "PUBLIC_RETRIEVED", message: "Repository validated. Public information retrieved.",
    repository: { fullName: "asha/parking", url: "https://github.com/asha/parking", description: "Smart parking with ESP32" },
    languages: [{ name: "C++", percent: 80 }, { name: "HTML", percent: 20 }], technologies: ["Arduino", "ESP32"],
    structure: { topLevel: ["src", "README.md"], fileCount: 12, folderCount: 3, truncated: false },
    features: ["Shows free slots"], suggestions: [{ area: "quality", text: "Add a LICENSE file", basis: "No LICENSE file in the repository" }],
    inspected: ["repository details", "languages", "file list", "README"], notes: [] } }));
  await page.route("**/backend/requests/custom", async (r) => {
    body = r.request().postDataBuffer()?.toString("latin1") ?? "";
    await r.fulfill({ status: 201, json: { referenceId: "TPS-C100", files: [{ name: "screen.png", kind: "IMAGE", sizeBytes: PNG.length }, { name: "synopsis.pdf", kind: "DOCUMENT", sizeBytes: PDF.length }],
      repository: { status: "PUBLIC_RETRIEVED", message: "Repository validated. Public information retrieved." },
      summary: { overview: ["Smart parking that shows free slots"], requestedChanges: ["Add an admin login"], deliverables: ["Source code"] } } });
  });
  await page.goto("/custom-project");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Step 1 of 5: Your project")).toBeVisible();
  // Step 1: continuing with empty fields shows what is missing, and nothing is sent.
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Give your project a short name (at least 3 characters).")).toBeVisible();
  await expect(page.getByText("Describe your project in at least 20 characters.")).toBeVisible();
  expect(body).toBe("");
  await page.getByLabel("Project name").fill("Smart parking");
  await page.getByLabel("Describe what you want to build").fill("A smart parking system that shows free slots on a phone.");
  await page.getByLabel(/What kind of project/).selectOption("Final-year project");
  await page.getByRole("button", { name: "Continue" }).click();
  // Step 2: domain is required; technology suggestions follow the domain.
  await expect(page.getByText("Step 2 of 5: Domain & technology")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Choose the domain closest to your project.")).toBeVisible();
  await page.locator("label", { hasText: "IoT & Embedded Systems" }).click();
  await page.getByRole("button", { name: "ESP32" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  // Step 3: all optional. Hardware question only for hardware domains.
  await expect(page.getByLabel("Hardware components")).toBeVisible();
  await page.locator("label", { hasText: "I have a project to improve" }).click();
  const repo = page.getByLabel(/GitHub repository/);
  await repo.fill("https://gitlab.com/asha/parking"); await repo.blur();
  await expect(page.getByText("Only github.com repository addresses are supported.")).toBeVisible();
  await repo.fill("https://github.com/asha/parking");
  await page.getByRole("button", { name: "Check repository" }).click();
  await expect(page.getByTestId("repo-inspection")).toContainText("public information retrieved");
  await expect(page.getByTestId("repo-inspection")).toContainText("Add a LICENSE file");
  await page.getByRole("button", { name: "Source code" }).click();
  await page.getByLabel("Additional requirements").fill("Add an admin login");
  await page.getByLabel("When do you need it?").selectOption("1–3 months");
  // Files: a renamed executable is refused; real images and PDFs are listed with size and can be removed.
  await page.getByTestId("files-image").setInputFiles({ name: "virus.png", mimeType: "image/png", buffer: Buffer.from("MZ\x90\x00 not an image") });
  await expect(page.getByText(/“virus.png” is not really a .png file/)).toBeVisible();
  await page.getByTestId("files-image").setInputFiles({ name: "screen.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Preview of screen.png" })).toBeVisible();
  await page.getByTestId("files-pdf").setInputFiles([{ name: "synopsis.pdf", mimeType: "application/pdf", buffer: PDF }, { name: "extra.pdf", mimeType: "application/pdf", buffer: PDF }]);
  await page.getByRole("button", { name: "Remove extra.pdf" }).click();
  await expect(page.getByText("extra.pdf")).toHaveCount(0);
  await page.getByRole("button", { name: "Continue" }).click();
  // Step 4: contact details; email and website are optional but checked when given.
  await page.getByLabel("Full name").fill("Asha Patil");
  await page.getByLabel("WhatsApp number").fill("9876543210");
  await page.getByLabel(/Website or portfolio/).fill("not a site");
  await page.getByRole("button", { name: "Review my request" }).click();
  await expect(page.getByText(/Enter a full address like https:\/\/example.com/)).toBeVisible();
  await expect(page.getByText("Please tick the box so we can contact you about this request.")).toBeVisible();
  await page.getByLabel(/Website or portfolio/).fill("");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Review my request" }).click();
  // Review: everything on one screen, editable; going back keeps the files.
  await expect(page.getByText("Step 5 of 5: Review")).toBeVisible();
  await expect(page.getByText("Smart parking", { exact: true })).toBeVisible();
  await expect(page.getByText("screen.png, synopsis.pdf")).toBeVisible();
  await page.getByRole("button", { name: "Edit your project" }).click();
  await expect(page.getByLabel("Project name")).toHaveValue("Smart parking");
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: /Continue|Review my request/ }).click();
  await expect(page.getByText("screen.png, synopsis.pdf")).toBeVisible();
  await page.waitForTimeout(1300);
  await page.getByRole("button", { name: "Submit Request" }).click();
  await expect(page.getByRole("heading", { name: "Your request is saved." })).toBeVisible();
  await expect(page.getByText("TPS-C100").first()).toBeVisible();
  await expect(page.getByText("Project overview")).toBeVisible();
  await expect(page.getByText("Add an admin login").first()).toBeVisible();
  // What reached the server: the JSON payload and both files, as multipart.
  expect(body).toContain('name="payload"');
  expect(body).toContain('"projectName":"Smart parking"');
  expect(body).toContain('"category":"Final-year project"');
  expect(body).toContain('"startingPoint":"existing"');
  expect(body).toContain('"services":["Source code"]');
  expect(body).toContain('"githubUrl":"https://github.com/asha/parking"');
  expect(body).toContain('"technologies":["ESP32"]');
  expect(body).toContain('filename="screen.png"');
  expect(body).toContain('filename="synopsis.pdf"');
  expect(body).not.toContain('filename="extra.pdf"');
  expect(body).not.toContain('"websiteUrl"');
  const wa = waText(await page.getByRole("link", { name: /Open WhatsApp/ }).getAttribute("href"));
  expect(wa).toContain("Reference: TPS-C100");
  expect(wa).toContain("Project: Smart parking");
  expect(wa).toContain("GitHub: https://github.com/asha/parking");
  expect(wa).toContain("I will attach these files here: screen.png, synopsis.pdf");
  expect(wa).not.toMatch(/\/admin\/|storage|uploads\/|backend/i); // no private paths ("admin login" above is the student's own text)
  await expect(page.getByText(/WhatsApp cannot attach files from a link/)).toBeVisible();
});

test("request a project: when saving fails nothing is claimed, the text stays, WhatsApp and retry are offered", async ({ page }) => {
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/requests/custom", (r) => r.abort("connectionrefused"));
  await page.goto("/custom-project");
  await page.getByLabel("Project name").fill("Leaf doctor");
  await page.getByLabel("Describe what you want to build").fill("Crop disease detection from leaf photos with a phone app.");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("label", { hasText: "Artificial Intelligence & Machine Learning" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Hardware components")).toHaveCount(0); // not a hardware domain
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Full name").fill("Rohan Desai");
  await page.getByLabel("WhatsApp number").fill("9876501234");
  await page.getByRole("checkbox", { name: /I agree/ }).check();
  await page.getByRole("button", { name: "Review my request" }).click();
  await page.waitForTimeout(1300);
  await page.getByRole("button", { name: "Submit Request" }).click();
  await expect(page.getByText(/your request was not saved/)).toBeVisible();
  await expect(page.getByText(/Nothing was saved on our side/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your request is saved." })).toHaveCount(0);
  const wa = waText(await page.getByRole("link", { name: /Open WhatsApp/ }).getAttribute("href"));
  expect(wa).toContain("Name: Rohan Desai");
  expect(wa).toContain("Project: Leaf doctor");
  expect(wa).toContain("Idea: Crop disease detection");
  await expect(page.getByRole("button", { name: "Try saving again" })).toBeEnabled();
  // The text survives a reload on this device (files do not, and the page says so).
  await page.reload();
  await expect(page.getByLabel("Describe what you want to build")).toHaveValue(/Crop disease detection/);
  await expect(page.getByText(/Files are not kept between visits/)).toBeVisible();
});

test("customize this project: a project page links to the request form with the project named", async ({ page }) => {
  await page.route("**/backend/catalogue/projects/smart-irrigation-system-esp32", (r) => r.fulfill({ json: { slug: "smart-irrigation-system-esp32", title: "Smart Irrigation System using ESP32", domain: "iot" } }));
  await page.goto("/custom-project?base=smart-irrigation-system-esp32");
  await expect(page.getByText("Starting from")).toContainText("Smart Irrigation System using ESP32");
  await expect(page.getByLabel("Project name")).toHaveValue(/Smart Irrigation System using ESP32/);
  await page.getByLabel("Describe what you want to build").fill("Customise it with soil moisture alerts on WhatsApp for my college.");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("radio", { name: "IoT & Embedded Systems" })).toBeChecked();
});

test("checklist progress persists after reload", async ({ page }) => {
  await page.goto("/checklist");
  await page.getByLabel("Shortlist 3–5 topics").check();
  await expect(page.getByText(/1 of \d+ tasks done/)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Shortlist 3–5 topics")).toBeChecked();
});

test("site search opens with / and navigates", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("/");
  const input = page.getByRole("combobox", { name: "Search" });
  await expect(input).toBeFocused();
  await input.fill("viva");
  await expect(page.getByRole("option").first()).toBeVisible();
  await input.press("Enter");
  await expect(page).toHaveURL(/\/learn\/viva-preparation|\/projects/);
});

test("navigation: server HTML and hydrated DOM list the same items in the same order", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("console", (m) => { if (/hydrat|did not match/i.test(m.text())) errors.push(m.text()); });
  const html = await (await request.get("/technologies")).text();
  const nav = html.match(/<nav[^>]*aria-label="Primary"[^>]*>([\s\S]*?)<\/nav>/)![1];
  const server = [...nav.matchAll(/<(?:a|button)\b[^>]*>([\s\S]*?)<\/(?:a|button)>/g)].map((m) => m[1].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").trim());
  expect(server).toEqual(["Explore Projects", "Customize My Project", "Technologies", "Services", "About", "Contact"]);
  await page.goto("/technologies");
  const client = await page.locator('nav[aria-label="Primary"]').locator("a, button").allInnerTexts();
  expect(client.map((t) => t.trim())).toEqual(server);
  await expect(page.locator('nav[aria-label="Primary"]').getByRole("link", { name: "Technologies" })).toHaveAttribute("aria-current", "page");
  expect(errors).toEqual([]);
});

test("navigation dropdown: keyboard opens, arrows move, Escape returns focus", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" }); // keyboard handlers attach on hydration
  const trigger = page.locator('nav[aria-label="Primary"]').getByRole("button", { name: "Services" });
  await trigger.focus();
  await page.keyboard.press("ArrowDown");
  const panel = page.locator("#nav-panel");
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("link", { name: "Final Year Projects" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(panel.getByRole("link", { name: "Mini Projects" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("home: topic and viva sections have their own illustrations; no college-lab photos anywhere", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "Pick or request a topic" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Viva Preparation & Guide Revisions" })).toBeVisible();
  await expect(page.getByRole("img", { name: /^Illustration: choosing and customising a project/ })).toHaveCount(1);
  await expect(page.getByRole("img", { name: /^Illustration: viva preparation desk/ })).toHaveCount(1);
  for (const path of ["/", "/services", "/contact", "/credits"]) {
    await page.goto(path);
    expect(await page.content()).not.toMatch(/college-lab/);
  }
  expect((await page.request.get("/images/graded/college-lab.webp")).status()).toBe(404);
});

test("mobile menu traps focus and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Open menu" });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Menu" });
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("enquiry form validates and offers WhatsApp when the API is unreachable", async ({ page }) => {
  await page.goto("/contact?project=online-examination-system");
  await expect(page.getByText(/Your message will mention “Online Examination System”/)).toBeVisible();
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Please enter your name")).toBeVisible();
  await page.getByLabel("Full name").fill("Test Student");
  await page.getByLabel("Mobile / WhatsApp").fill("+91 98765 43210");
  await page.getByLabel("Email").fill("student@example.com");
  await page.getByLabel("What do you need?").fill("I need this project customised for my college.");
  await page.getByRole("checkbox").check();
  // Typed values must survive the validation re-render (regression for the remounting bug).
  await expect(page.getByLabel("Full name")).toHaveValue("Test Student");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  const outcome = page.getByRole("status").or(page.getByRole("alert").filter({ hasText: "couldn’t send" }));
  await expect(outcome.first()).toBeVisible({ timeout: 15_000 });
  if (await page.getByText("couldn’t send").isVisible()) {
    await expect(page.getByRole("link", { name: "Send on WhatsApp instead" })).toHaveAttribute("href", /wa\.me\/917030464000/);
  }
});

test("sitemap lists catalogue projects, guides and technologies", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml).toContain("/projects/women-safety-app-live-location");
  expect(xml).toContain("/learn/viva-preparation");
  expect(xml).toContain("/technologies/esp32");
  expect(xml).toContain("/projects/smart-irrigation-system-esp32");
  // Title-only ideas are noindex until enriched, so they are not listed.
  expect(xml).not.toContain("/projects/borewell-rescue-project");
  expect(xml).not.toContain("localhost");
  // No invented "modified now" dates: static pages carry no <lastmod> at all.
  const about = xml.split("<url>").find((u) => u.includes("/about</loc>"));
  expect(about).toBeTruthy();
  expect(about).not.toContain("<lastmod>");
});

test("idea pages are noindex,follow; the old Idea Lab URL redirects into the catalogue", async ({ page }) => {
  await page.goto("/projects/borewell-rescue-project");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex, ?follow/);
  await page.goto("/project-topics?q=drone");
  expect(page.url()).toMatch(/\/projects\?kind=topic&q=drone/);
});

test("header controls never spill out of the header bar", async ({ page }) => {
  await page.goto("/");
  for (const width of [768, 1024, 1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(100);
    const spill = await page.evaluate(() => {
      const bar = document.querySelector("header .glass-light")!.getBoundingClientRect();
      return [...document.querySelectorAll("header .glass-light a, header .glass-light button")]
        .map((el) => ({ t: (el.textContent ?? "").trim() || el.getAttribute("aria-label"), r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && (r.right > bar.right + 1 || r.left < bar.left - 1))
        .map(({ t }) => t);
    });
    expect(spill, `spilling at ${width}px`).toEqual([]);
  }
});

/** Every width the release checklist names, plus 1366 and 1920. */
const WIDTHS = [320, 360, 375, 390, 430, 480, 768, 1024, 1280, 1366, 1440, 1920];

test.describe("responsive layout with the longest titles", () => {
  const longest = [...CATALOGUE].sort((a, b) => b.title.length - a.title.length).slice(0, 2).map((p) => p.slug);
  for (const path of [...longest.map((s) => `/projects/${s}`), "/projects?kind=topic&q=raspberry", "/", "/finder"]) {
    test(`${path} has no horizontal overflow from 320 to 1920 px`, async ({ page }) => {
      await page.goto(path);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(80);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `overflow at ${width}px`).toBeLessThanOrEqual(0);
        // The h1 must sit inside the viewport (no clipped heading).
        const box = await page.locator("h1").boundingBox();
        expect(box && box.x >= 0 && box.x + box.width <= width + 1, `h1 inside viewport at ${width}px`).toBeTruthy();
      }
    });
  }
});

test.describe("accessibility (axe, WCAG 2.2 A/AA)", () => {
  for (const path of ["/", "/projects", "/projects/smart-irrigation-system-esp32", "/finder", "/custom-project", "/technologies/esp32", "/learn/viva-preparation", "/checklist", "/contact", "/project-topics"]) {
    test(`${path} has no serious or critical violations`, async ({ page }) => {
      await page.goto(path);
      // Let entrance animations settle so contrast is measured on the final rendering.
      await page.waitForTimeout(1500);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });
  }
});

/* ---------- WhatsApp, imagery and 3D (glass redesign) ---------- */

const WA = /^https:\/\/wa\.me\/917030464000\?text=.+/;
const waText = (href: string | null) => decodeURIComponent((href ?? "").split("?text=")[1] ?? "");

test.describe("WhatsApp direct chat", () => {
  test("every WhatsApp link on the homepage is a direct wa.me chat with a prefilled message", async ({ page }) => {
    await page.goto("/");
    const links = page.locator('a[href*="wa.me"]');
    expect(await links.count()).toBeGreaterThanOrEqual(8);
    for (const href of await links.evaluateAll((els) => els.map((e) => e.getAttribute("href")))) {
      expect(href).toMatch(WA);
      expect(waText(href).length).toBeGreaterThan(20);
    }
    // Header, hero and footer contexts
    expect(waText(await page.locator("header").locator('a[href*="wa.me"]').first().getAttribute("href"))).toContain("looking for guidance for my final-year project");
    const footer = page.locator("footer");
    expect(waText(await footer.getByRole("link", { name: /Customise a project/ }).getAttribute("href"))).toContain("customise a final-year project");
    expect(waText(await footer.getByRole("link", { name: /Documentation, PPT/ }).getAttribute("href"))).toContain("documentation, PPT and viva");
  });

  test("every project card's WhatsApp button names its own project", async ({ page }) => {
    await asUnlockedVisitor(page);
    await page.goto("/projects");
    const cards = page.locator("section[aria-labelledby=results-heading] ul > li > article");
    await cards.first().waitFor(); // the readable list arrives through the session after the page
    const n = await cards.count();
    expect(n).toBeGreaterThanOrEqual(12);
    for (let i = 0; i < n; i++) {
      const card = cards.nth(i);
      const title = (await card.locator("h3").innerText()).trim();
      const href = await card.locator('a[href*="wa.me"]').getAttribute("href");
      expect(href).toMatch(WA);
      expect(waText(href)).toContain(`I am interested in ${title}.`);
    }
  });

  test("project page, floating button, services and contact use context messages", async ({ page }) => {
    await page.goto("/projects/iot-home-automation");
    const floating = page.locator('a.wa-pulse');
    // The floating button names the project from the page's own heading (no list of titles is shipped).
    await expect.poll(async () => waText(await floating.getAttribute("href"))).toContain("IoT Based Home Automation");
    expect(waText(await page.getByRole("link", { name: /Customise on WhatsApp/ }).getAttribute("href"))).toContain('customise "IoT Based Home Automation"');

    await page.goto("/services");
    expect(waText(await page.locator("article", { hasText: "IEEE Paper Support" }).locator('a[href*="wa.me"]').getAttribute("href"))).toContain("IEEE Paper Support service");

    await page.goto("/contact?project=fake-news-detection-nlp");
    expect(waText(await page.getByRole("link", { name: /^Ask about Fake News Detection/ }).getAttribute("href"))).toContain("Fake News Detection using NLP");

    // A topic idea page names its project too (title read from the page heading).
    await page.goto("/projects/borewell-rescue-project");
    await expect.poll(async () => waText(await page.locator("a.wa-pulse").getAttribute("href"))).toContain("Borewell rescue project");
  });

  test("mobile shows a sticky contact bar with WhatsApp", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const bar = page.getByRole("navigation", { name: "Quick contact" });
    await expect(bar).toBeVisible();
    await expect(bar.locator('a[href*="wa.me"]')).toHaveAttribute("href", WA);
    await expect(page.locator("a.wa-pulse")).toBeHidden();
  });
});

test.describe("imagery and 3D", () => {
  for (const path of ["/", "/projects", "/projects/women-safety-app-live-location", "/contact", "/services", "/credits"]) {
    test(`${path} has no broken images`, async ({ page }) => {
      await page.goto(path);
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } });
      await page.waitForLoadState("networkidle");
      const broken = await page.locator("img").evaluateAll((imgs) => (imgs as HTMLImageElement[]).filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src));
      expect(broken).toEqual([]);
    });
  }

  test("hero WebGL mounts on desktop only", async ({ browser }) => {
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await desktop.goto("/");
    await expect(desktop.locator("#hero-title ~ * canvas, section[aria-labelledby=hero-title] canvas").first()).toBeAttached({ timeout: 8000 });
    await desktop.close();
    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await mobile.goto("/"); await mobile.waitForTimeout(3000);
    await expect(mobile.locator("section[aria-labelledby=hero-title] canvas")).toHaveCount(0);
    await mobile.close();
    const calm = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    await calm.goto("/"); await calm.waitForTimeout(3000);
    await expect(calm.locator("section[aria-labelledby=hero-title] canvas")).toHaveCount(0);
    await calm.close();
  });
});

/* ---------- The catalogue gate (browser flow; the API's answers are mocked, enforcement is tested server-side) ---------- */

test("a domain page is locked: real count, no names, and the short form opens", async ({ page }) => {
  await page.route("**/backend/leads/me", (r) => r.fulfill({ json: { known: false } }));
  await page.goto("/projects?track=iot");
  const dialog = page.getByRole("dialog", { name: /Unlock all \d+ projects/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("radio", { name: /^IoT/ })).toBeChecked();
  const html = await page.content();
  const leaked = CATALOGUE.filter((p) => p.title.length > 20 && html.includes(p.title)).map((p) => p.title);
  expect(leaked).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(page.getByText(/\d+ projects are waiting/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Unlock \d+ projects/ })).toBeVisible();
  expect(await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze().then((r) => r.violations.map((v) => v.id))).toEqual([]);
});

test("the short form: a failed save unlocks nothing; a stored one unlocks every domain", async ({ page }) => {
  let known = false;
  let posted: Record<string, unknown> | null = null;
  let fail = true;
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/leads/me", (r) => r.fulfill({ json: known ? { known: true, prefill: { name: "Neha Joshi", mobile: "+919822001122", course: "BE Computer" } } : { known: false } }));
  await page.route(LIST, (r) => r.fulfill({ json: known ? { locked: false, items: API_ORDER, total: TOTAL } : { locked: true, items: [], total: TOTAL } }));
  await page.route("**/backend/leads/catalogue", async (r) => {
    if (fail) { fail = false; await r.fulfill({ status: 500, json: { error: "Simulated database failure" } }); return; }
    posted = r.request().postDataJSON(); known = true;
    await r.fulfill({ status: 201, json: { referenceId: "TPS-CAT123", unlocked: true, total: TOTAL } });
  });
  await page.goto("/projects?track=iot");
  await expect(page.getByRole("dialog", { name: /Unlock all/ })).toBeVisible();
  const dialog = page.locator("dialog[open]"); // its name changes to the confirmation heading after saving
  await dialog.getByRole("button", { name: "Unlock all projects" }).click();
  await expect(dialog.getByText("Enter your full name (letters only, at least 2 characters).")).toBeVisible();
  await dialog.getByLabel("Full name").fill("Neha Joshi");
  await dialog.getByLabel("WhatsApp / mobile number").fill("9822001122");
  await dialog.getByLabel("Course or degree").fill("BE Computer");
  await expect(dialog.getByRole("checkbox", { name: /Optional: let the team see/ })).not.toBeChecked(); // separate permission, off by default
  await dialog.getByRole("checkbox", { name: /I agree/ }).check();
  await expect(dialog.getByRole("progressbar", { name: "Required details completed" })).toHaveAttribute("aria-valuenow", "5");
  await page.waitForTimeout(1300);
  await dialog.getByRole("button", { name: "Unlock all projects" }).click();
  await expect(dialog.getByText(/nothing was saved and nothing is unlocked/)).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "All projects unlocked" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Unlock all projects" }).click();
  await expect(dialog.getByRole("heading", { name: "All projects unlocked" })).toBeVisible();
  await expect(dialog.getByText("Reference TPS-CAT123")).toBeVisible();
  expect(posted).toMatchObject({ domain: "iot", name: "Neha Joshi", mobile: "9822001122", consent: true, sourcePath: "/projects?track=iot" });
  await dialog.getByRole("button", { name: "Show the projects" }).click();
  await expect(page.getByRole("link", { name: "Smart Irrigation System using ESP32", exact: true })).toBeVisible();
  // Another domain, no second form.
  await page.goto("/projects?track=android");
  await expect(page.getByRole("link", { name: "Women Safety App with Live Location Sharing", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: /Unlock all/ })).toHaveCount(0);
});

test("unlock projects while locked: matches are counted and described, not named", async ({ page }) => {
  await page.route("**/backend/leads/me", (r) => r.fulfill({ json: { known: false } }));
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/catalogue/recommend", (r) => r.fulfill({ json: { locked: true, items: [
    { kind: "detailed", domain: "iot", themes: ["health-monitoring"], technologies: ["Arduino"], visual: { motif: "board", variant: "esp" }, score: 70, reasons: ["In your chosen domain", "Uses Arduino, which you selected"] },
    { kind: "topic", domain: "iot", themes: [], technologies: [], visual: { motif: "board", variant: "esp" }, score: 40, reasons: ["In your chosen domain"] },
  ] } }));
  await page.goto("/finder");
  const next = () => page.getByRole("button", { name: /^(Next|See recommendations|Continue)/ }).click();
  await page.locator("label", { hasText: "IoT & Embedded Systems" }).click(); await next();
  await page.getByText("Not sure yet", { exact: true }).click(); await next();
  await page.getByLabel("Course or degree").selectOption("BE / BTech"); await next();
  await next(); await next();
  await expect(page.getByText("2 close matches found.")).toBeVisible();
  await expect(page.getByText("Uses Arduino, which you selected")).toBeVisible();
  await expect(page.getByRole("list", { name: /names hidden/ })).toBeVisible();
});

// ------------------------------------------------------------------ Admin control center (mocked API)

async function asAdmin(page: Page) {
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/auth/me", (r) => r.fulfill({ json: { username: "owner@example.com", displayName: "Owner", email: "owner@example.com", role: "OWNER", roles: ["ROLE_OWNER", "ROLE_ADMIN"], primaryOwner: true } }));
  await page.route("**/backend/auth/options", (r) => r.fulfill({ json: { google: true, passwordLogin: true } }));
  await page.route("**/backend/admin/notifications/feed**", (r) => r.fulfill({ json: { unread: 2, items: [
    { id: 1, kind: "REQUEST", title: "New project request TPS-AB12CD34EF", message: "Smart parking", link: "/admin/requests?ref=TPS-AB12CD34EF", readAt: null, createdAt: "2026-12-05T10:00:00Z" },
    { id: 2, kind: "ENQUIRY", title: "New contact enquiry TPS-11", link: "/admin/enquiries", readAt: null, createdAt: "2026-12-05T09:00:00Z" },
  ] } }));
}

test("admin: dashboard shows real counts, attention banner and the notification bell", async ({ page }) => {
  await asAdmin(page);
  await page.route("**/backend/admin/dashboard", (r) => r.fulfill({ json: {
    cards: { totalRequests: 7, newRequests: 2, pendingRequests: 1, inProgress: 3, completed: 1, newEnquiries: 4, newLeads: 5, unreviewed: 6, followUpsDue: 1, publishedProjects: 120, unreadNotifications: 2, visitors30: 340 },
    visitorTrend: [{ bucket: "2026-12-04", visitors: 10 }, { bucket: "2026-12-05", visitors: 12 }], requestTrend: [{ bucket: "2026-12-05", requests: 2, enquiries: 1 }],
    popularDomains: [{ domain: "iot", count: 5 }], conversion: { leads: 10, contacted: 5, completed: 2, requests: 7, requestsCompleted: 1 },
    recentRequests: [{ id: 1, referenceId: "TPS-AB12CD34EF", name: "Asha Patil", projectName: "Smart parking", domain: "iot", status: "NEW", createdAt: "2026-12-05T10:00:00Z" }],
  } }));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("6 new items nobody has looked at yet.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Total requests/ })).toContainText("7");
  await expect(page.getByText("IoT & Embedded Systems").first()).toBeVisible();
  await expect(page.getByText("Smart parking")).toBeVisible();
  await expect(page.getByTestId("unread-count")).toHaveText("2");
  await page.getByRole("button", { name: /Notifications, 2 unread/ }).click();
  await expect(page.getByRole("region", { name: "Latest notifications" })).toContainText("New project request TPS-AB12CD34EF");
  // Plain-language menu; technical tools are tucked under "Advanced tools".
  for (const name of ["Project requests", "Students & leads", "Website projects", "Website content", "Images", "Help"]) await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name })).toBeVisible();
  await expect(page.getByRole("link", { name: "Database explorer" })).toBeHidden();
});

test("admin: project request list, detail, private note and status change", async ({ page }) => {
  await asAdmin(page);
  const sent: { url: string; body: string }[] = [];
  const detail = { id: 1, referenceId: "TPS-AB12CD34EF", name: "Asha Patil", mobile: "+919876543210", status: "NEW", projectName: "Smart parking", idea: "Shows free slots on a phone.", domain: "iot",
    category: "Final-year project", technologies: ["ESP32"], startingPoint: "scratch", advanced: { deadline: "1–3 months", deliverables: ["Source code"] }, files: [], notes: [], createdAt: "2026-12-05T10:00:00Z",
    history: [{ toStatus: "NEW", actor: "public", createdAt: "2026-12-05T10:00:00Z" }] };
  await page.route("**/backend/admin/custom-requests?**", (r) => r.fulfill({ json: { items: [{ id: 1, referenceId: "TPS-AB12CD34EF", name: "Asha Patil", mobile: "+919876543210", status: "NEW", domain: "iot", createdAt: "2026-12-05T10:00:00Z", projectName: "Smart parking", files: 0, notes: 0 }], total: 1, page: 1, pageSize: 25, byStatus: { NEW: 1 }, followUpsDue: 0 } }));
  await page.route("**/backend/admin/custom-requests/1", (r) => r.fulfill({ json: detail }));
  await page.route("**/backend/admin/notes", (r) => { sent.push({ url: r.request().url(), body: r.request().postData() ?? "" }); return r.fulfill({ status: 201, json: { id: 9, body: "Called", author: "owner", createdAt: "2026-12-05T11:00:00Z" } }); });
  await page.route("**/backend/admin/custom-requests/1/status", (r) => { sent.push({ url: r.request().url(), body: r.request().postData() ?? "" }); return r.fulfill({ json: { ...detail, status: "UNDER_REVIEW" } }); });
  await page.goto("/admin/requests");
  await expect(page.getByRole("button", { name: "New (1)" })).toBeVisible();
  await page.getByRole("cell", { name: "Smart parking" }).click();
  const panel = page.getByRole("dialog", { name: "Project request details" });
  await expect(panel).toContainText("Shows free slots on a phone.");
  await expect(panel).toContainText("Starting from scratch");
  const wa = await panel.getByRole("link", { name: "Message on WhatsApp" }).getAttribute("href");
  expect(wa).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
  expect(decodeURIComponent(wa ?? "")).toContain("TPS-AB12CD34EF");
  await panel.getByLabel("New note").fill("Called, wants an Android app");
  await panel.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Note saved")).toBeVisible();
  await panel.getByLabel("New status").selectOption("UNDER_REVIEW");
  await panel.getByLabel("Status note").fill("Reading the synopsis");
  await panel.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByText("Status updated")).toBeVisible();
  expect(sent[0].body).toContain('"subjectType":"CUSTOM_REQUEST"');
  expect(sent[1].body).toContain('"status":"UNDER_REVIEW"');
  expect(sent[1].body).toContain('"note":"Reading the synopsis"');
});

test("admin: website content checks links, previews, saves and publishes an announcement", async ({ page }) => {
  await asAdmin(page);
  const calls: string[] = [];
  await page.route("**/backend/admin/settings?**", (r) => r.fulfill({ json: { items: [] } }));
  await page.route("**/backend/admin/announcements?**", (r) => r.fulfill({ json: { items: [] } }));
  await page.route("**/backend/admin/announcements", (r) => { calls.push(`POST ${r.request().postData()}`); return r.fulfill({ status: 201, json: { id: 5, title: "Slots open", status: "DRAFT", published: false } }); });
  await page.route("**/backend/admin/announcements/5/publish", (r) => { calls.push(`PUBLISH ${r.request().postData()}`); return r.fulfill({ json: { id: 5, published: true } }); });
  await page.goto("/admin/site-content");
  await page.getByRole("tab", { name: "Announcement bar" }).click();
  await expect(page.getByText("No announcement bar yet")).toBeVisible();
  await page.getByRole("button", { name: "Add announcement" }).click();
  await page.getByLabel(/Message/).fill("Slots open");
  await expect(page.getByText("Preview").locator("..")).toContainText("Slots open");
  await page.getByLabel(/Button link/).fill("javascript:alert(1)");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/Use a link starting with https:\/\//)).toBeVisible();
  expect(calls).toHaveLength(0);
  await page.getByLabel(/Button link/).fill("/custom-project");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved and visible on the website")).toBeVisible();
  expect(calls[0]).toContain('"linkUrl":"/custom-project"');
  expect(calls[1]).toContain('"published":true');
});

test("public site falls back to its built-in text when website content is unavailable", async ({ page }) => {
  // The public layout renders on the server, so this checks the real API response path only when the backend serves it;
  // here the server-side fetch fails (no API in e2e), and the site must fall back to its built-in text without errors.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("announcements")).toHaveCount(0);
});

// ------------------------------------------------------------------ Admin sign-in, session and accounts (mocked API)

test("admin: signed-out visitors are sent to /admin/login and come back after signing in", async ({ page }) => {
  let signedIn = false;
  const posted: string[] = [];
  await page.route("**/backend/auth/csrf", (r) => r.fulfill({ json: { token: "t" } }));
  await page.route("**/backend/auth/me", (r) => signedIn ? r.fulfill({ json: { username: "owner", role: "ADMIN", roles: ["ROLE_ADMIN"], passwordAccount: true } }) : r.fulfill({ status: 401, json: { status: 401 } }));
  await page.route("**/backend/auth/login", (r) => {
    const body = r.request().postData() ?? ""; posted.push(body);
    if (body.includes("right-password-value")) { signedIn = true; return r.fulfill({ json: { username: "owner", role: "ADMIN", roles: ["ROLE_ADMIN"], passwordAccount: true } }); }
    return r.fulfill({ status: 401, json: { status: 401, message: "Invalid credentials" } });
  });
  await page.route("**/backend/admin/notifications/feed**", (r) => r.fulfill({ json: { unread: 0, items: [] } }));
  await page.route("**/backend/admin/media**", (r) => r.fulfill({ json: { items: [], folders: [], total: 0 } }));
  await page.route("**/backend/auth/options", (r) => r.fulfill({ json: { google: true, passwordLogin: true } }));

  await page.goto("/admin/media");
  await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fmedia$/);
  await expect(page.getByRole("heading", { name: "Sign in to admin" })).toBeVisible();
  await expect(page.getByText("Authenticator code")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await page.getByRole("button", { name: "Use a username and password instead" }).click();

  // Validation, show/hide password and a wrong password.
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your username.")).toBeVisible();
  await page.getByLabel("Username").fill("owner");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-value");
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("#password-error")).toContainText("don't match an active administrator account");
  expect(posted[0]).not.toContain("otp");

  await page.getByLabel("Password", { exact: true }).fill("right-password-value");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/media$/);
  await expect(page.getByRole("heading", { name: "Images" })).toBeVisible();
});

test("admin: the login page never redirects to another site", async ({ page }) => {
  await page.route("**/backend/auth/me", (r) => r.fulfill({ json: { username: "owner", role: "ADMIN", roles: ["ROLE_ADMIN"], passwordAccount: true } }));
  await page.route("**/backend/admin/**", (r) => r.fulfill({ json: { unread: 0, items: [], cards: {} } }));
  await page.goto("/admin/login?next=https://evil.example/steal");
  await expect(page).toHaveURL(/\/admin$/);
});

test("admin: an expired session returns to sign-in with an explanation; signing out clears access", async ({ page }) => {
  await asAdmin(page);
  let expired = false;
  await page.route("**/backend/admin/media**", (r) => expired ? r.fulfill({ status: 401, json: { status: 401 } }) : r.fulfill({ json: { items: [], folders: [], total: 0 } }));
  let signedOut = false;
  await page.route("**/backend/auth/me", (r) => signedOut ? r.fulfill({ status: 401, json: { status: 401 } }) : r.fulfill({ json: { username: "owner", role: "ADMIN", roles: ["ROLE_ADMIN"], passwordAccount: true } }));
  await page.route("**/backend/auth/logout", (r) => { signedOut = true; return r.fulfill({ json: { status: "ok" } }); });
  await page.goto("/admin/help");
  await expect(page.getByRole("heading", { name: "Help" })).toBeVisible();
  // Sign out.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login\?signedOut=1$/);
  await expect(page.getByRole("status")).toContainText("You have signed out.");

  // The server ends the session: the next data request is refused and the admin is asked to sign in again.
  expired = true; signedOut = false; // signed in again, but the server ends the session before the next request
  await page.goto("/admin/media");
  await expect(page).toHaveURL(/\/admin\/login\?expired=1&next=%2Fadmin%2Fmedia$/);
  await expect(page.getByRole("status")).toContainText("Your session ended");
});

test("admin: old and expected admin addresses open the right screens", async ({ page }) => {
  await asAdmin(page);
  await page.route("**/backend/admin/**", (r) => r.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.goto("/admin/inquiries");
  await expect(page).toHaveURL(/\/admin\/enquiries$/);
  await page.goto("/admin/users");
  await expect(page).toHaveURL(/\/admin\/settings\/accounts$/);
});

test("admin: Continue with Google starts the server-side flow, and refusals are explained", async ({ page }) => {
  await page.route("**/backend/auth/me", (r) => r.fulfill({ status: 401, json: { status: 401 } }));
  await page.route("**/backend/auth/options", (r) => r.fulfill({ json: { google: true, passwordLogin: false } }));
  let started = "";
  await page.route("**/backend/auth/google/start**", (r) => { started = r.request().url(); return r.fulfill({ status: 200, contentType: "text/html", body: "<p>Google</p>" }); });
  await page.goto("/admin/login?next=%2Fadmin%2Fenquiries");
  await expect(page.getByRole("button", { name: "Use a username and password instead" })).toHaveCount(0);
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect.poll(() => started).toContain("/backend/auth/google/start?next=%2Fadmin%2Fenquiries");

  await page.goto("/admin/login?error=denied");
  await expect(page.locator("#login-error")).toHaveText("Access denied. Your Google account is not authorized to access this administration panel.");
  await page.goto("/admin/login?error=cancelled");
  await expect(page.locator("#login-error")).toContainText("cancelled");
});

test("admin: the owner authorizes a Google account, changes its role and removes it", async ({ page }) => {
  await asAdmin(page);
  const sent: { method: string; url: string; body: string }[] = [];
  const accounts = [
    { id: 1, email: "owner@example.com", username: "owner@example.com", displayName: "Owner", role: "OWNER", enabled: true, createdAt: "2026-12-01T10:00:00Z", lastLoginAt: "2026-12-06T09:00:00Z", addedBy: "environment", primaryOwner: true, you: true, googleLinked: true, passwordSignIn: false },
    { id: 2, email: "omphapal181@gmail.com", username: "omphapal181@gmail.com", displayName: "Developer", role: "DEVELOPER", enabled: false, createdAt: "2026-12-02T10:00:00Z", lastLoginAt: null, addedBy: "environment", primaryOwner: false, you: false, googleLinked: false, passwordSignIn: false },
  ];
  const log = (r: import("@playwright/test").Route) => sent.push({ method: r.request().method(), url: r.request().url(), body: r.request().postData() ?? "" });
  await page.route("**/backend/admin/accounts", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: { items: accounts, ownerConfigured: true } });
    log(r); return r.fulfill({ status: 201, json: { ...accounts[1], id: 3, email: "helper@example.com", role: "ADMIN", enabled: true } });
  });
  await page.route("**/backend/admin/accounts/2", (r) => { log(r); return r.fulfill({ json: r.request().method() === "DELETE" ? { status: "removed" } : { ...accounts[1], enabled: true } }); });
  await page.goto("/admin/settings");
  await page.getByRole("link", { name: /Authorized accounts/ }).click();
  await expect(page).toHaveURL(/\/admin\/settings\/accounts$/);
  await expect(page.getByRole("heading", { name: "Authorized accounts" })).toBeVisible();
  // The primary owner has no controls; the developer account starts disabled.
  const ownerRow = page.getByRole("row", { name: /owner@example.com/ });
  await expect(ownerRow).toContainText("Protected");
  await expect(ownerRow.getByRole("button")).toHaveCount(0);
  const devRow = page.getByRole("row", { name: /omphapal181@gmail.com/ });
  await expect(devRow).toContainText("Disabled");

  await page.getByLabel("Google email").fill("helper@example.com");
  await page.getByRole("button", { name: "Authorize account" }).click();
  await expect(page.getByText("helper@example.com can now sign in as Admin.")).toBeVisible();
  expect(JSON.parse(sent[0].body)).toMatchObject({ email: "helper@example.com", role: "ADMIN" });

  await devRow.getByRole("button", { name: "Enable" }).click();
  await page.getByRole("button", { name: "Enable account" }).click();
  await expect(page.getByText("omphapal181@gmail.com can sign in again.")).toBeVisible();
  expect(sent[1]).toMatchObject({ method: "PATCH", body: JSON.stringify({ enabled: true }) });

  await devRow.getByLabel("Role for omphapal181@gmail.com").selectOption("ADMIN");
  await expect(page.getByRole("dialog", { name: "Make omphapal181@gmail.com Admin?" })).toBeVisible();
  await page.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByText("omphapal181@gmail.com is now Admin.")).toBeVisible();
  expect(sent[2]).toMatchObject({ method: "PATCH", body: JSON.stringify({ role: "ADMIN" }) });

  await devRow.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove access" }).click();
  await expect(page.getByText("Access ended immediately.")).toBeVisible();
  expect(sent[3]).toMatchObject({ method: "DELETE" });
});

test("admin: a developer only sees technical tools", async ({ page }) => {
  await page.route("**/backend/auth/me", (r) => r.fulfill({ json: { username: "dev@example.com", email: "dev@example.com", displayName: "Dev", role: "DEVELOPER", roles: ["ROLE_DEVELOPER"] } }));
  await page.route("**/backend/admin/developer/status", (r) => r.fulfill({ json: {
    checkedAt: "2026-12-06T10:00:00Z", database: { status: "UP", responseMs: 3, migrations: [{ version: "8", description: "google admin accounts", installedOn: "2026-12-06T09:00:00Z", success: true }] },
    runtime: { java: "17", uptimeSeconds: 3700, processors: 4, memoryUsedMb: 200, memoryMaxMb: 1024 },
    signIn: { googleConfigured: true, googleRedirectUri: "http://localhost:3000/backend/auth/google/callback", ownerConfigured: true, passwordLogin: false } } }));
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/developer$/);
  await expect(page.getByRole("heading", { name: "Developer tools" })).toBeVisible();
  await expect(page.getByText("google admin accounts")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Admin" });
  for (const name of ["Developer tools", "Settings", "Help"]) await expect(nav.getByRole("link", { name })).toBeVisible();
  for (const name of ["Dashboard", "Project requests", "Students & leads", "Contact messages", "Security"]) await expect(nav.getByRole("link", { name })).toHaveCount(0);
  await page.goto("/admin/enquiries");
  await expect(page).toHaveURL(/\/admin\/developer$/);
});

test("admin: Ctrl+K command palette jumps to a page, and the mobile menu works", async ({ page }) => {
  await asAdmin(page);
  await page.route("**/backend/admin/**", (r) => r.fulfill({ json: { items: [], folders: [], total: 0 } }));
  await page.goto("/admin/help");
  await expect(page.getByRole("heading", { name: "Help" })).toBeVisible();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Search admin pages" });
  await expect(search).toBeFocused();
  await search.fill("pictures");
  await expect(page.getByRole("option").first()).toContainText("Images");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/admin\/media$/);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("navigation", { name: "Admin" })).toBeHidden();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);
  await expect(page.getByRole("navigation", { name: "Admin" })).toBeHidden();
});

test("admin: dashboard alerts link to where they are handled", async ({ page }) => {
  await asAdmin(page);
  await page.route("**/backend/admin/dashboard", (r) => r.fulfill({ json: {
    cards: { totalRequests: 0, newRequests: 0, pendingRequests: 0, inProgress: 0, completed: 0, newEnquiries: 0, newLeads: 0, unreviewed: 0, followUpsDue: 0, publishedProjects: 0, unreadNotifications: 0, visitors30: 0 },
    visitorTrend: [], requestTrend: [], popularDomains: [], conversion: { leads: 0, contacted: 0, completed: 0, requests: 0, requestsCompleted: 0 }, recentRequests: [],
    alerts: [
      { level: "critical", code: "BACKUP_FAILED", title: "The last backup failed", message: "mysqldump failed", link: "/admin/developer" },
      { level: "warning", code: "SIGN_IN_ABUSE", title: "Many refused sign-ins", message: "12 admin sign-in attempts were refused in the last hour.", link: "/admin/security" },
    ],
  } }));
  await page.goto("/admin");
  const alerts = page.getByTestId("ops-alerts");
  await expect(alerts.getByText("The last backup failed")).toBeVisible();
  await expect(alerts.getByRole("link", { name: /Many refused sign-ins/ })).toHaveAttribute("href", "/admin/security");
});

test("admin: Security page shows refused requests, sign-ins and backups without full addresses", async ({ page }) => {
  await asAdmin(page);
  await page.route("**/backend/admin/security/overview", (r) => r.fulfill({ json: {
    checkedAt: "2026-12-06T10:00:00Z",
    rateLimits: { enabled: true, refusedLastHour: 14, refused24h: 30, refusedSinceStart: { login: 30 }, since: "2026-12-06T08:00:00Z", byRule: { login: 25, enquiry: 5 },
      topNetworks: [{ network: "203.0.113.0/24", refused: 25 }], limits: [{ rule: "login", method: "POST", path: "/auth/login", limit: 10, windowSeconds: 300 }] },
    recentRefused: [{ at: "2026-12-06T09:59:00Z", rule: "login", path: "/auth/login", network: "203.0.113.0/24" }],
    signIns: { refusedLastHour: 3, refused24h: 9, successful24h: 2 },
    signInActivity: [{ at: "2026-12-06T09:58:00Z", action: "LOGIN_DENIED", account: "stranger@example.com" }, { at: "2026-12-06T09:00:00Z", action: "LOGIN_GOOGLE", account: "owner@example.com" }],
    backup: { state: "OK", finishedAt: "2026-12-06T02:30:00Z", sizeBytes: 20512000, encrypted: true, offsite: "not-configured" },
    alerts: [],
  } }));
  await page.goto("/admin/security");
  await expect(page.getByRole("heading", { name: "Security", level: 1 })).toBeVisible();
  await expect(page.getByText("Google account not authorized")).toBeVisible();
  await expect(page.getByText("203.0.113.0/24").first()).toBeVisible();
  await expect(page.getByText("Last backup succeeded")).toBeVisible();
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `overflow at ${width}px`).toBeLessThanOrEqual(0);
  }
});

test("admin: visit history filters by device and conversions and opens a visit timeline", async ({ page }) => {
  await asAdmin(page);
  await page.route("**/backend/admin/analytics/live", (r) => r.fulfill({ json: { activeSessions: 0, windowMinutes: 5, sessions: [] } }));
  const asked: string[] = [];
  await page.route("**/backend/admin/analytics/sessions?**", (r) => {
    asked.push(r.request().url());
    r.fulfill({ json: { from: "2026-11-30", to: "2026-12-06", total: 1, page: 1, pageSize: 50, items: [
      { id: 41, visitor: "3f9a01bc", startedAt: "2026-12-06T09:00:00Z", lastSeenAt: "2026-12-06T09:05:00Z", landingPage: "/projects", exitPage: "/contact", source: "search", referrer: "google.com",
        device: "mobile", browser: "Chrome", os: "Android", country: "IN", pageViews: 3, engagedSeconds: 125, returning: true, conversions: 1 },
    ] } });
  });
  await page.route("**/backend/admin/analytics/sessions/41", (r) => r.fulfill({ json: {
    id: 41, visitor: "3f9a01bc", visitorSessions: 2, firstSeenAt: "2026-12-01T09:00:00Z", startedAt: "2026-12-06T09:00:00Z", lastSeenAt: "2026-12-06T09:05:00Z", source: "search", referrer: "google.com",
    device: "mobile", browser: "Chrome", os: "Android", country: "IN", pageViews: 3, engagedSeconds: 125, returning: true,
    steps: [
      { at: "2026-12-06T09:00:00Z", kind: "page", path: "/projects", conversion: false, seconds: 60 },
      { at: "2026-12-06T09:04:00Z", kind: "event", path: "/contact", name: "enquiry_submit", conversion: true },
    ],
  } }));
  await page.goto("/admin/visitors");
  await expect(page.getByRole("heading", { name: "Visit history" })).toBeVisible();
  await expect(page.getByText("3f9a01bc · returning")).toBeVisible();
  await page.getByRole("combobox", { name: "Device" }).selectOption("mobile");
  await page.getByLabel("Converted only").check();
  await expect.poll(() => asked.some((u) => u.includes("device=mobile") && u.includes("converted=true"))).toBe(true);
  await page.getByRole("button", { name: /2026|Dec/ }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("enquiry submit (conversion)")).toBeVisible();
  await expect(dialog.getByText("2 visits since", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
});
