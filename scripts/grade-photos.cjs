/**
 * Applies the site's single photographic grade to every licensed photo so imagery shares one
 * palette: restrained saturation, warm (bone) highlights and aubergine shadows that sit with the
 * logo violet. Source masters in public/images/photos are never modified.
 *
 *   node scripts/grade-photos.cjs            -> public/images/graded/<key>.webp
 */
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const SRC = path.join(__dirname, "..", "public", "images", "photos");
const OUT = path.join(__dirname, "..", "public", "images", "graded");
fs.mkdirSync(OUT, { recursive: true });

// Per-photo saturation trims for the few masters with strong colour casts.
const SAT = { "raspberry-pi-lights": 0.22, "phone-hand-2": 0.34, "raspberry-pi-switch": 0.42, "code-monitor": 0.38, "arduino-uno": 0.45, "esp32-devboard": 0.5 };

(async () => {
  for (const file of fs.readdirSync(SRC).filter((f) => f.endsWith(".webp"))) {
    const key = file.replace(/\.webp$/, "");
    const img = sharp(path.join(SRC, file));
    const { width, height } = await img.metadata();
    // Split-tone overlays: violet-ink multiply in shadows, warm screen in highlights.
    const shade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#3a1450" fill-opacity="0.42"/></svg>`);
    const warm = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#f0d5b4" fill-opacity="0.13"/></svg>`);
    await sharp(await img
      .modulate({ saturation: SAT[key] ?? 0.56, brightness: 1.03 })
      .linear(1.1, -10) // gentle contrast curve
      .toBuffer())
      .composite([{ input: shade, blend: "soft-light" }, { input: warm, blend: "screen" }])
      .webp({ quality: 80, effort: 5 })
      .toFile(path.join(OUT, file));
    console.log("graded", key);
  }
})();
