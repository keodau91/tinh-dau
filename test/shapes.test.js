const assert = require("assert");
const S = require("../src/shapes.js");
const B = S.byId;
const near = (a, b, msg, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${msg}: ${a} vs ${b}`);
const c = (id, raw, unit = "m") => S.compute(B[id], raw, unit);
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓", name); };

t("Hộp: 2×3×4 = 24, h=1 → 6, 25%", () => {
  const r = c("box", { L: "2", W: "3", H: "4", h: "1" });
  near(r.full, 24, "full"); near(r.liquid, 6, "liq"); near(r.pct, 25, "pct");
});
t("Đơn vị cm và mm", () => {
  near(c("box", { L: "200", W: "300", H: "400" }, "cm").full, 24, "cm");
  near(c("box", { L: "2000", W: "3000", H: "4000" }, "mm").full, 24, "mm");
});
t("Trụ nằm ngang: nửa bồn = 1/2, đầy = toàn phần", () => {
  const full = c("hcyl", { D: "2", L: "5" }).full;
  near(full, Math.PI * 5, "full");
  near(c("hcyl", { D: "2", L: "5", h: "1" }).liquid, full / 2, "half");
  near(c("hcyl", { D: "2", L: "5", h: "2" }).liquid, full, "đầy");
  near(c("hcyl", { D: "2", L: "5", h: "0.5" }).liquid + c("hcyl", { D: "2", L: "5", h: "1.5" }).liquid, full, "đối xứng");
});
t("Trụ đầu cầu: nửa = 1/2, đầy = toàn phần", () => {
  const full = c("capsule", { D: "2", L: "3" }).full;
  near(full, Math.PI * 3 + (4 / 3) * Math.PI, "full");
  near(c("capsule", { D: "2", L: "3", h: "1" }).liquid, full / 2, "half");
  near(c("capsule", { D: "2", L: "3", h: "2" }).liquid, full, "đầy");
});
t("Hình cầu: h=r → 1/2, h=D → đầy", () => {
  const full = c("sphere", { D: "2" }).full;
  near(full, (4 / 3) * Math.PI, "full");
  near(c("sphere", { D: "2", h: "1" }).liquid, full / 2, "half");
  near(c("sphere", { D: "2", h: "2" }).liquid, full, "đầy");
});
t("Nón cụt: D2=D1 → trụ, D2=0 → nón", () => {
  near(c("fcone", { D1: "2", D2: "2", H: "3" }).full, c("vcyl", { D: "2", H: "3" }).full, "trụ");
  near(c("fcone", { D1: "2", D2: "0", H: "3" }).full, c("cone", { D: "2", H: "3" }).full, "nón");
  const r = c("fcone", { D1: "3", D2: "1", H: "2", h: "2" });
  near(r.liquid, r.full, "đầy");
});
t("Chóp cụt: đáy trên = đáy dưới → hộp, đáy trên = 0 → chóp", () => {
  near(c("fpyr", { a1: "2", b1: "3", a2: "2", b2: "3", H: "4" }).full, 24, "hộp");
  near(c("fpyr", { a1: "2", b1: "3", a2: "0", b2: "0", H: "4" }).full, 8, "chóp");
  const r = c("fpyr", { a1: "4", b1: "3", a2: "2", b2: "1", H: "2", h: "2" });
  near(r.liquid, r.full, "đầy");
});
t("Lăng trụ thang & tam giác: h=H → đầy", () => {
  const r = c("trap", { a: "1", b: "3", H: "2", L: "5", h: "2" });
  near(r.full, 20, "full"); near(r.liquid, 20, "đầy");
  near(c("trap", { a: "1", b: "3", H: "2", L: "5", h: "1" }).liquid, ((1 + 2) / 2) * 1 * 5, "nửa cao");
  const q = c("tri", { b: "4", H: "3", L: "2", h: "3" });
  near(q.full, 12, "full"); near(q.liquid, 12, "đầy");
});
t("Đường ống", () => near(c("pipe", { D: "0.1", L: "100" }).full, Math.PI * 0.0025 * 100, "pipe"));
t("Thiếu dữ liệu / sai dữ liệu", () => {
  assert.deepStrictEqual(c("box", { L: "2", W: "", H: "3" }).missing, ["W"]);
  assert.ok(c("box", { L: "2", W: "-1", H: "3" }).error);
  assert.ok(c("box", { L: "2", W: "1", H: "3", h: "5" }).error);
});
console.log(`\n${n} test hình học đạt.`);
// Diễn giải: mọi hình đều tạo được các bước, kết quả cuối khớp
const S2 = require("../src/shapes.js");
const sample = { L: "2", W: "3", H: "4", D: "2", D1: "3", D2: "1", a: "2", b: "3", a1: "4", b1: "3", a2: "2", b2: "1" };
S2.list.forEach((sh) => {
  const raw = {}; sh.fields.forEach(([k]) => (raw[k] = sample[k]));
  if (sh.fill) raw.h = "1";
  const r = S2.compute(sh, raw, "cm");
  const st = S2.explain(sh, r, "cm");
  assert.ok(st.length >= 2 && st.every((x) => !/NaN|undefined/.test(x)), sh.id + " explain");
  assert.ok(st.join(" ").includes(r.full.toFixed(3)), sh.id + " full in steps");
});
console.log("✓ Diễn giải từng bước cho cả 12 hình");
// 1 cm chiều cao
const P = (id, raw, unit = "m") => { const sh = S2.byId[id]; return S2.perCm(sh, S2.compute(sh, raw, unit)); };
near(P("box", { L: "2", W: "3", H: "4" }).m3, 0.06, "hộp: 1 cm = 0.06 m³");
assert.strictEqual(P("box", { L: "2", W: "3", H: "4" }).kind, "const");
near(P("vcyl", { D: "2", H: "3" }, "m").m3, Math.PI * 0.01, "trụ đứng: π·r²·0.01");
const mid = P("hcyl", { D: "2", L: "5", h: "1" });
assert.strictEqual(mid.kind, "at"); near(mid.m3, 0.1, "trụ ngang giữa bồn ≈ 2 × 5 × 0.01", 1e-3);
assert.ok(P("hcyl", { D: "2", L: "5", h: "0" }).m3 < mid.m3 / 5, "sát đáy nhỏ hơn nhiều");
const top = P("hcyl", { D: "2", L: "5", h: "2" }); near(top.h1, 2, "h=D → lấy cm cuối"); assert.ok(top.m3 > 0);
near(P("hcyl", { D: "2", L: "5" }).m3, Math.PI * 5 / 200, "không có h → trung bình");
near(P("pipe", { D: "0.1", L: "100" }).m3, Math.PI * 0.0025 * 0.01, "ống: 1 cm chiều dài");
near(P("cone", { D: "2", H: "3" }).m3, Math.PI / 300, "nón: V = π → trung bình π/300");
// tổng các lát 1 cm của trụ ngang = thể tích toàn phần
const sh = S2.byId.hcyl; let sum = 0;
for (let i = 0; i < 200; i++) sum += S2.perCm(sh, S2.compute(sh, { D: "2", L: "5", h: String(i / 100) }, "m")).m3;
near(sum, Math.PI * 5, "cộng 200 lát 1 cm = toàn bồn", 1e-9);
console.log("✓ Thể tích 1 cm: hộp, trụ đứng, trụ ngang (theo mức h), ống, nón");
