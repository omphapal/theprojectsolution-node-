// Screenshots of the screens added for the catalogue/lead work. Usage: node scripts/qa-new-screens.mjs <outDir> [baseUrl]
import { chromium } from "playwright";
const [, , out = ".", base = "http://localhost:3102"] = process.argv;
const browser = await chromium.launch();
const shoot = async (name, width, path, prep) => {
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 } });
  const page = await ctx.newPage();
  await page.addInitScript(() => localStorage.setItem("tps-consent", "essential"));
  await page.goto(base + path, { waitUntil: "networkidle" });
  if (prep) await prep(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${name}-${width}.png` });
  await ctx.close();
};
for (const w of [390, 1440]) {
  await shoot("gate", w, "/projects/raspberry-pi-based-vehicle-starter-based-face-recognition-and-alcohol-sensing-with-gsm-and");
  await shoot("project-teaser", w, "/projects/fruit-disease-detection-cnn", (p) => p.keyboard.press("Escape"));
  await shoot("iot", w, "/", (p) => p.locator("#iot-h").scrollIntoViewIfNeeded());
  await shoot("projects", w, "/projects");
  await shoot("wizard", w, "/finder");
}
await browser.close();
