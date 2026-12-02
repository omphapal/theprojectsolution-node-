import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * End-to-end journeys for the public site. These run against `next start` with the Spring API
 * unavailable unless one is configured, so they also verify the honest offline behaviour.
 */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem("tps-consent", "essential"); } catch { /* no storage on about:blank */ } });
});

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Console errors include production hydration failures (React #418/#423). Requests to the
  // offline Spring API (/backend/*) are expected in this environment and ignored.
  page.on("console", (m) => { if (m.type() === "error" && !/\/backend\/|status of 5\d\d/.test(m.text() + (m.location()?.url ?? ""))) errors.push(`console: ${m.text()}`); });
  return errors;
}

const ROUTES = [
  "/", "/projects", "/projects/women-safety-app-live-location", "/projects/smart-irrigation-system-esp32",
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
  await page.goto("/projects");
  const count = page.locator("#results-heading");
  await expect(count).toContainText("20 of 20");
  await page.getByLabel("Search projects", { exact: true }).fill("esp32");
  // ESP32 search includes the ESP8266/NodeMCU family (same technology page).
  await expect(count).toContainText("3 of 20");
  await expect(page.getByRole("link", { name: "Smart Irrigation System using ESP32", exact: true })).toBeVisible();
  await page.getByLabel("Search projects", { exact: true }).fill("");
  await page.getByRole("button", { name: "Hardware + software" }).first().click();
  await expect(count).toContainText("3 of 20");
  expect(page.url()).toContain("build=hardware");
  await page.getByLabel("Search projects", { exact: true }).fill("zzzz-nothing");
  await expect(page.getByText("No catalogue project matches")).toBeVisible();
  await expect(page.getByRole("link", { name: /Search 668 topic ideas/ })).toHaveAttribute("href", /project-topics\?q=zzzz-nothing/);
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(count).toContainText("20 of 20");
});

test("explore: track filter from URL", async ({ page }) => {
  await page.goto("/projects?track=ai-ml");
  await expect(page.locator("#results-heading")).toContainText("5 of 20");
});

test("project page: real data, WhatsApp enquiry and viva section", async ({ page }) => {
  await page.goto("/projects/face-recognition-attendance-system");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Face Recognition Attendance System");
  const wa = page.getByRole("link", { name: "Enquire on WhatsApp" });
  await expect(wa).toHaveAttribute("href", /wa\.me\/917030464000\?text=.*Face%20Recognition%20Attendance%20System/);
  await expect(page.getByRole("heading", { name: "What you get" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prepare for your viva" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Learn OpenCV" })).toHaveAttribute("href", "/technologies/opencv");
});

test("save and compare two projects", async ({ page }) => {
  await page.goto("/projects");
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
  await expect(page.getByRole("link", { name: "Smart Medicine Reminder App" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Saved projects \(1\)/ })).toBeVisible();
});

test("project finder recommends with reasons", async ({ page }) => {
  await page.goto("/finder");
  const pick = async (label: string) => page.getByText(label, { exact: true }).click();
  await pick("BE / BTech final year"); await page.getByRole("button", { name: "Next" }).click();
  await pick("Electronics & Telecom"); await page.getByRole("button", { name: "Next" }).click();
  await pick("IoT & hardware"); await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await pick("Comfortable"); await page.getByRole("button", { name: "Next" }).click();
  await pick("Hardware + software"); await page.getByRole("button", { name: "See my matches" }).click();
  await expect(page.getByRole("heading", { level: 2, name: /3 projects fit your answers/ })).toBeVisible();
  await expect(page.getByText("Matches your interest in iot & hardware").first()).toBeVisible();
  await expect(page.getByText("Listed under Electronics & Telecom").first()).toBeVisible();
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
  await expect(page.getByText(/Your enquiry will mention “Online Examination System”/)).toBeVisible();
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
});

test.describe("accessibility (axe, WCAG 2.2 A/AA)", () => {
  for (const path of ["/", "/projects", "/projects/smart-irrigation-system-esp32", "/finder", "/technologies/esp32", "/learn/viva-preparation", "/checklist", "/contact", "/project-topics"]) {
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
