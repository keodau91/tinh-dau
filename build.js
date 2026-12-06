// Ghép tanks.js + engine.js vào app.html → www/index.html (1 file, chạy offline)
const fs = require("fs");
const path = require("path");
const r = (p) => fs.readFileSync(path.join(__dirname, p), "utf8");
const html = r("src/app.html")
  .replace("/*TANKS*/", () => r("src/tanks.js"))
  .replace("/*ENGINE*/", () => r("src/engine.js"))
  .replace("/*SHAPES*/", () => r("src/shapes.js"));
fs.mkdirSync(path.join(__dirname, "www"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "www/index.html"), html);
console.log("Built www/index.html", html.length, "bytes");
