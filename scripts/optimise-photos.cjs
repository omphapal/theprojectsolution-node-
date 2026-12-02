// Convert licensed source photos to WebP (1600w + 800w). Usage: node scripts/optimise-photos.cjs <rawDir>
const sharp = require("sharp"); const fs = require("fs"); const path = require("path");
const [, , raw] = process.argv;
const KEEP = ["arduino-uno","arduino-dht11","esp32-devboard","nodemcu","raspberry-pi-lights","raspberry-pi-switch","code-monitor","coding-laptop","college-lab","college-lab-2","drone-prototype","drone-flight","phone-hand-2","robot-arm","line-follower","home-lab","soldering-bench"];
(async () => {
  for (const k of KEEP) {
    const src = path.join(raw, `${k}.jpg`);
    for (const w of [1600]) {
      const out = path.join("public/images/photos", `${k}.webp`);
      const info = await sharp(src).rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: w === 1600 ? 72 : 70 }).toFile(out);
      if (w === 1600) process.stdout.write(`${k} ${info.width}x${info.height} ${(info.size / 1024).toFixed(0)}KB; `);
    }
  }
  console.log();
})();
