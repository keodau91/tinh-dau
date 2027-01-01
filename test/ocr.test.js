// Kiểm tra bộ đọc bảng trên kết quả OCR thật của 3 ảnh bảng tra đã gửi (so với bảng đã đối chiếu tay)
const assert = require("assert");
const P = require("../src/ocr-parse.js");
const TANKS = require("../src/tanks.js");
const fx = (f) => require(`./fixtures/${f}`);
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("✓", name); };

function compare(res, tank) {
  const want = tank.rows.slice().sort((a, b) => b[0] - a[0]);
  let wrong = 0;
  assert.strictEqual(res.rows.length, want.length, `${tank.name}: số dòng ${res.rows.length} ≠ ${want.length}`);
  res.rows.forEach((r, i) => r.forEach((v, c) => { if (Math.abs(v - want[i][c]) > 1e-9) { wrong++; console.log("   lệch", tank.name, "dòng", want[i][0], "cột", c, v, "≠", want[i][c]); } }));
  return wrong;
}

[["ocr_fot_p.json", "FOT_P", "FO", "P"], ["ocr_dot_01_s.json", "DOT_01_S", "DO", "S"], ["ocr_fot_s.json", "FOT_S", "FO", "S"]].forEach(([f, id, prod, side]) => {
  t(`Ảnh ${id}: đọc đúng toàn bộ bảng, nhận đúng tên/loại dầu/mạn`, () => {
    const tank = TANKS.find((k) => k.id === id);
    const res = P.parse(fx(f));
    assert.strictEqual(compare(res, tank), 0, "có ô đọc sai");
    assert.deepStrictEqual(res.issues.filter((x) => x.level === "err"), [], "không được báo lỗi trên bảng đúng");
    const w = res.issues.filter((x) => x.level === "warn");
    if (w.length) console.log("   cảnh báo trên bảng đúng:", w.map((x) => (x.row >= 0 ? res.rows[x.row][0] + ": " : "") + x.msg));
    assert.strictEqual(res.meta.product, prod, "loại dầu");
    assert.strictEqual(res.meta.side, side, "mạn");
    assert.ok(res.meta.name && res.meta.name.replace(/\s/g, "").toUpperCase().startsWith(tank.name.replace(/\s/g, "").slice(0, 5).toUpperCase()), "tên két: " + res.meta.name);
  });
});

t("Ảnh F.O.T (S): có cột tấn + SG 0.95 → đối chiếu chéo được", () => {
  const res = P.parse(fx("ocr_fot_s.json"));
  assert.strictEqual(res.meta.sg, 0.95); assert.ok(res.tonne && res.tonne.length === 21);
});

t("Ảnh nghiêng 2.5°: vẫn đọc đúng", () => {
  const src = fx("ocr_fot_p.json"), a = (2.5 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const rot = (x, y) => ({ x: x * c - y * s, y: x * s + y * c });
  const clone = JSON.parse(JSON.stringify(src));
  clone.blocks.forEach((b) => b.lines.forEach((ln) => {
    ln.cornerPoints = ln.cornerPoints.map((p) => rot(p.x, p.y));
    [ln, ...ln.elements].forEach((e) => {
      const bb = e.boundingBox, pts = [rot(bb.left, bb.top), rot(bb.right, bb.top), rot(bb.right, bb.bottom), rot(bb.left, bb.bottom)];
      e.boundingBox = { left: Math.min(...pts.map((p) => p.x)), right: Math.max(...pts.map((p) => p.x)), top: Math.min(...pts.map((p) => p.y)), bottom: Math.max(...pts.map((p) => p.y)) };
    });
  }));
  const res = P.parse(clone);
  assert.strictEqual(compare(res, TANKS.find((k) => k.id === "FOT_P")), 0);
});

t("Phát hiện số đọc sai: m³ sai 1 chữ số bị cột tấn bắt được", () => {
  const clone = JSON.parse(JSON.stringify(fx("ocr_fot_s.json")));
  let done = false;
  clone.blocks.forEach((b) => b.lines.forEach((ln) => ln.elements.forEach((e) => { if (!done && e.text === "66.132") { e.text = "68.132"; done = true; } })));
  assert.ok(done);
  const res = P.parse(clone);
  const bad = res.issues.filter((x) => x.level === "err");
  assert.ok(bad.length >= 1 && bad.some((x) => res.rows[x.row][0] === 5.0), "phải báo lỗi dòng 5.000");
});

t("Phát hiện số đọc sai không có cột tấn: dung tích không tăng", () => {
  const clone = JSON.parse(JSON.stringify(fx("ocr_dot_01_s.json")));
  let done = false;
  clone.blocks.forEach((b) => b.lines.forEach((ln) => ln.elements.forEach((e) => { if (!done && e.text === "44.488") { e.text = "41.488"; done = true; } })));
  assert.ok(done);
  const res = P.parse(clone);
  const hit = res.issues.filter((x) => x.row >= 0 && res.rows[x.row][0] === 1.087);
  assert.ok(hit.length, "phải chỉ ra dòng 1.087"); console.log("   →", hit[0].level, hit[0].msg);
});

t("Sửa lỗi ký tự OCR: O→0, l→1, dấu phẩy", () => {
  assert.strictEqual(P.fixNumeric("2O.9B3"), "20.983");
  assert.strictEqual(P.fixNumeric("l.25O"), "1.250");
  assert.strictEqual(P.fixNumeric("153,749"), "153.749");
  assert.strictEqual(P.fixNumeric("F.O.T(P)"), "F.O.T(P)");
});

t("Dán văn bản thuần (2 cột)", () => {
  const res = P.parseText("Sounding m3\n0.000 0.000\n0.500 1.200\n1.000 3.400\n1.500 6.100");
  assert.strictEqual(res.rows.length, 4); assert.deepStrictEqual(res.rows[0].slice(0, 2), [1.5, 6.1]);
  assert.deepStrictEqual(res.issues.filter((x) => x.level === "err"), []);
});
console.log(`\n${n} test đọc ảnh bảng tra đạt.`);
