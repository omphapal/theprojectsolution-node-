import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const reviewDir = path.resolve("artifacts/visual-review");

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { window.localStorage.setItem("tps-consent", "essential"); } catch { /* about:blank has no storage origin */ }
  });
});

async function revealFullPage(page: import("@playwright/test").Page) {
  const reveals = page.locator(".reveal");
  for (let index = 0; index < await reveals.count(); index += 1) {
    const reveal = reveals.nth(index);
    if (!(await reveal.isVisible())) continue;
    await reveal.scrollIntoViewIfNeeded();
    await page.waitForTimeout(40);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
}

test("desktop homepage renders and fits the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Get Project Guidance" }).first()).toBeVisible();
  await expect(page.locator("header img").first()).toBeVisible();
  await expect(page.locator(".hero-photo img").first()).toHaveAttribute("loading", "eager");

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  expect(pageErrors).toEqual([]);

  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({ path: path.join(reviewDir, "homepage-desktop-first-fold.png") });
  await revealFullPage(page);
  await expect(page.getByRole("heading", { name: "Everything you need to move your project forward." })).toBeVisible();
  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({ path: path.join(reviewDir, "homepage-desktop.png"), fullPage: true });
});

test("mobile homepage fits and the navigation drawer opens and restores focus", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({ path: path.join(reviewDir, "homepage-mobile-first-fold.png") });
  await revealFullPage(page);
  await expect(page.getByRole("heading", { name: "Everything you need to move your project forward." })).toBeVisible();
  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({ path: path.join(reviewDir, "homepage-mobile.png"), fullPage: true });

  const trigger = page.getByRole("button", { name: "Open menu" });
  await trigger.click();
  const drawer = page.getByRole("dialog", { name: "Menu" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("link", { name: "Project Topic Bank" })).toBeVisible();
  await page.screenshot({ path: path.join(reviewDir, "homepage-mobile-menu.png") });
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("reduced-motion users keep visible hero content without entrance animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/", { waitUntil: "domcontentloaded" });

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator(".hero-title")).toHaveCSS("animation-name", "none");
  await expect(page.locator(".hero-visual")).toHaveCSS("animation-name", "none");
});

test("source-backed topic catalogue loads with its page heading", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/project-topics", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Source reference", { exact: false }).first()).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await revealFullPage(page);
  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({ path: path.join(reviewDir, "topic-catalogue-desktop.png"), fullPage: true });
});

test("project catalogue renders its responsive search and filter experience", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/projects", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Find the Right Project/ })).toBeVisible();
  await expect(page.locator("#f-desktop-q")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await mkdir(reviewDir, { recursive: true });
  await page.screenshot({ path: path.join(reviewDir, "project-catalogue-desktop.png"), fullPage: true });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: /Find the Right Project/ })).toBeVisible();
  await expect(page.getByText("Filter project records")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)).toBe(false);
  await page.screenshot({ path: path.join(reviewDir, "project-catalogue-mobile.png"), fullPage: true });
});
