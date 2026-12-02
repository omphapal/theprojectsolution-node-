const path = require("node:path");
const sharp = require("sharp");

const brandDir = path.resolve(__dirname, "../public/brand");
const source = path.join(brandDir, "project-solution-logo.jpeg");
const monogramCrop = { left: 141, top: 22, width: 103, height: 137 };

async function main() {
  const mark = await sharp(source).extract(monogramCrop).resize(208, 208, { fit: "contain", background: "#ffffff" }).png().toBuffer();
  await sharp({ create: { width: 256, height: 256, channels: 3, background: "#ffffff" } })
    .composite([{ input: mark, left: 24, top: 24 }])
    .png()
    .toFile(path.join(brandDir, "project-solution-mark.png"));
  await sharp(path.join(brandDir, "project-solution-mark.png"))
    .resize(180, 180)
    .png()
    .toFile(path.join(brandDir, "apple-touch-icon.png"));

  const background = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="surface" x1="0" x2="1"><stop stop-color="#f7f5f8"/><stop offset="1" stop-color="#eee5f1"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#surface)"/>
    <circle cx="1090" cy="90" r="220" fill="#580070" opacity=".06"/>
    <rect x="230" y="80" width="740" height="470" rx="40" fill="#fff" stroke="#e6d8eb" stroke-width="2"/>
  </svg>`);
  const fullLogo = await sharp(source).resize(440, 257, { fit: "contain", background: "#ffffff" }).png().toBuffer();
  await sharp(background)
    .composite([{ input: fullLogo, left: 380, top: 186 }])
    .png()
    .toFile(path.join(brandDir, "project-solution-social.png"));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
