const assert = require("assert");
const E = require("../src/engine.js");
const TANKS = require("../src/tanks.js");
const FO = TANKS.find((k) => k.id === "FOT_P"), DO = TANKS.find((k) => k.id === "DOT_01_S");
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓", name); };

t("Bảng tra hợp lệ", () => TANKS.forEach((k) => assert.deepStrictEqual(E.validateTable(k), [])));
t("Tra trúng dòng (FO 6.223 → 69.187)", () => near(E.interpolate(FO, 6.223).volume, 69.187, 1e-9, "V"));
t("Tra trúng dòng (DO 1.248 → 51.903, FSM 84.360)", () => {
  const r = E.interpolate(DO, 1.248);
  near(r.volume, 51.903, 1e-9, "V"); near(r.fsm, 84.36, 1e-9, "FSM");
});
t("Hai đầu bảng", () => {
  near(E.interpolate(FO, 1.25).volume, 0, 1e-9, "FO rỗng");
  near(E.interpolate(FO, 9.3).volume, 153.749, 1e-9, "FO đầy");
  near(E.interpolate(DO, 0).volume, 0, 1e-9, "DO rỗng");
  near(E.interpolate(DO, 1.75).percent, 100, 1e-9, "DO 100%");
});
t("Ngoài bảng → null", () => {
  assert.strictEqual(E.interpolate(FO, 1.0), null);
  assert.strictEqual(E.interpolate(DO, 1.80), null);
});
t("Nội suy FO 5.000 → 39.444 m3", () => near(E.interpolate(FO, 5.0).volume, 39.444, 0.0005, "V"));
t("Nội suy DO 1.200 → 49.679 m3", () => near(E.interpolate(DO, 1.2).volume, 49.679, 0.0005, "V"));
t("VCF 54B so với bảng in", () => {
  near(E.vcf54B(0.991, 40), 0.9829, 0.0001, "HFO 991 @40");
  near(E.vcf54B(0.85, 30), 0.9875, 0.0001, "DO 850 @30");
  near(E.vcf54B(0.9, 15), 1.0, 0, "@15");
  near(E.vcf54B(0.95, 50), 0.9747, 0.0001, "950 @50 (tính tay)");
});
t("Khối lượng FO ví dụ ≈ 38.38 MT", () => {
  const r = E.calcTank(FO, { reading: 5.0, temp: 40 }, {}, 0.991);
  near(r.mass, 38.38, 0.01, "MT");
});
t("Khối lượng DO ví dụ ≈ 41.65 MT", () => {
  const r = E.calcTank(DO, { reading: 1.2, temp: 30 }, {}, 0.85);
  near(r.mass, 41.65, 0.01, "MT");
});
t("Mốc đo (offset) + hiệu chỉnh thủ công", () => {
  const r = E.calcTank(FO, { reading: 3.7, temp: 15, correction: 0.05 }, { offset: 1.25 }, 0.991);
  near(r.tableSounding, 5.0, 1e-9, "S");
});
t("Chế độ ullage", () => {
  const r = E.calcTank(DO, { reading: 0.55, temp: 15 }, { mode: "ullage", ullageRef: 1.75 }, 0.85);
  near(r.tableSounding, 1.2, 1e-9, "S");
});
t("Ngoài bảng báo lỗi", () => {
  const r = E.calcTank(FO, { reading: 0.5, temp: 30 }, {}, 0.991);
  assert.ok(!r.ok && r.error);
});
console.log(`\n${n} test đạt.`);
t("Nhiệt độ bắt buộc", () => {
  const r = E.calcTank(FO, { reading: 5, temp: "" }, {}, 0.991);
  assert.ok(!r.ok && r.needTemp);
});
t("Thông tin VCF & dòng nội suy", () => {
  const i = E.vcfInfo(0.991, 40); near(i.dt, 25, 0, "dt"); assert.strictEqual(i.group, "Fuel oil"); near(i.vcf, 0.9829, 0, "vcf");
  const r = E.interpolate(FO, 5); assert.deepStrictEqual([r.rowA[0], r.rowB[0]], [4.953, 5.312]);
});
console.log("Tất cả test engine đạt.");
t("Trộn dầu theo MT: 100@0.991 + 50@0.980 → 0.9873", () => {
  const r = E.blend([{ amt: "100", rho: "0.991" }, { amt: "50", rho: "0.98" }], "MT");
  assert.ok(r.ok); near(r.rho, 0.987305, 0.000002, "ρ"); near(r.sumMT, 150, 1e-9, "ΣMT");
  near(r.simple, 0.98731, 0.00001, "gần đúng"); near(r.mean, 0.9855, 1e-9, "TB cộng");
});
t("Trộn dầu theo m³@15: 100@0.991 + 50@0.980 → 0.98733", () => {
  const r = E.blend([{ amt: "100", rho: "0.991" }, { amt: "50", rho: "0.98" }], "M3");
  near(r.rho, 148.1 / 150, 1e-12, "ρ"); near(r.sumMT, 150 * (148.1 / 150 - 0.0011), 1e-9, "MT");
});
t("Trộn: 1 lô giữ nguyên ρ, bỏ qua lô trống, báo lỗi lô thiếu/sai", () => {
  near(E.blend([{ amt: "80", rho: "0.85" }, { amt: "", rho: "" }], "MT").rho, 0.85, 1e-12, "1 lô");
  assert.ok(E.blend([{ amt: "80", rho: "0.85" }, { amt: "10", rho: "" }], "MT").errors.length === 1);
  assert.ok(E.blend([{ amt: "80", rho: "850" }], "MT").errors.length === 1);
});
console.log("Test trộn dầu đạt.");
t("ρ đo ở 40°C → ρ15 (lặp 53B)", () => {
  near(E.rho15FromObserved(0.991 * 0.98288, 40), 0.991, 0.0001, "FO");
  near(E.rho15FromObserved(0.85, 15), 0.85, 0, "@15");
});
t("Trộn theo m³ có nhiệt độ: 100 m³ @40°C ρ15 0.991 → V15 = 98.29", () => {
  const r = E.blend([{ amt: "100", rho: "0.991", temp: "40" }], "M3");
  near(r.rows[0].v15, 98.29, 1e-9, "V15"); near(r.rho, 0.991, 1e-12, "ρ");
});
t("Nhiệt độ hỗn hợp: 100 MT @40 + 50 MT @25 → 35°C", () => {
  const r = E.blend([{ amt: "100", rho: "0.991", temp: "40" }, { amt: "50", rho: "0.98", temp: "25" }], "MT");
  near(r.tMix, 35, 1e-9, "t"); near(r.rho, 0.987305, 0.000002, "ρ15 không đổi");
  near(r.vObsMix, r.sumV15 / E.vcf54B(r.rho, 35), 1e-9, "V tại t");
});
t("ρ nhập ở nhiệt độ đo phải có nhiệt độ", () => {
  const r = E.blend([{ amt: "100", rho: "0.974", temp: "" }], "MT", "T");
  assert.ok(r.errors.length === 1 && !r.rows.length);
  const q = E.blend([{ amt: "100", rho: "0.9741", temp: "40" }], "MT", "T");
  near(q.rho, 0.991, 0.0002, "quy về ρ15");
});
console.log("Test trộn có nhiệt độ đạt.");
t("Két F.O.T (S) – FO(1): hợp lệ, tra trúng dòng & nội suy", () => {
  const T = TANKS.find((k) => k.id === "FOT_S");
  assert.strictEqual(T.product, "FO1"); assert.strictEqual(T.rows.length, 21);
  assert.deepStrictEqual(E.validateTable(T), []);
  near(E.interpolate(T, 5.0).volume, 66.132, 1e-9, "trúng dòng");
  near(E.interpolate(T, 8.05).volume, 149.947, 1e-9, "đầy");
  near(E.interpolate(T, 5.25).volume, 66.132 + 0.5 * (80.805 - 66.132), 1e-9, "giữa 2 dòng");
  // cột tonne của bảng = m³ × SG 0.95 → kiểm tra chéo dữ liệu đã gõ
  [[149.947, 142.450], [66.132, 62.825], [12.927, 12.280], [1.499, 1.424]].forEach(([v, t]) => near(v * 0.95, t, 0.001, "tonne"));
});
console.log("Test két FO(1) đạt.");
