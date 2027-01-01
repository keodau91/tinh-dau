// Ghép các module vào app.html → 1 file chạy offline.
//   node build.js            → www/index.html (đưa vào APK)
//   node build.js --preview  → dist/preview.html (bản xem thử trên web, có kết quả quét mẫu)
const fs = require("fs");
const path = require("path");
const r = (p) => fs.readFileSync(path.join(__dirname, p), "utf8");
const preview = process.argv.includes("--preview");
const html = r("src/app.html")
  .replace("/*TANKS*/", () => r("src/tanks.js"))
  .replace("/*ENGINE*/", () => r("src/engine.js"))
  .replace("/*SHAPES*/", () => r("src/shapes.js"))
  .replace("/*OCRPARSE*/", () => r("src/ocr-parse.js"))
  .replace("/*PROFILES_UI*/", () => r("src/profiles-ui.js"))
  .replace("/*DEMO*/", () => (preview ? r("src/demo-ocr.js") + "\n" + r("src/demo-img.js") : ""));
const out = preview ? "dist/preview.html" : "www/index.html";
fs.mkdirSync(path.join(__dirname, path.dirname(out)), { recursive: true });
fs.writeFileSync(path.join(__dirname, out), html);
console.log("Built", out, html.length, "bytes");
