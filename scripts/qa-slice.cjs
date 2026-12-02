// Slice a tall screenshot into segments: node scripts/qa-slice.cjs <png> <segmentHeight>
const sharp = require("sharp");
const [, , file, segArg = "1100"] = process.argv;
(async () => {
  const { width, height } = await sharp(file).metadata();
  const seg = Number(segArg);
  for (let i = 0, top = 0; top < height; i++, top += seg) {
    const h = Math.min(seg, height - top);
    await sharp(file).extract({ left: 0, top, width, height: h }).toFile(file.replace(/\.png$/, `.part${i}.png`));
  }
  console.log(Math.ceil(height / seg), "parts");
})();
