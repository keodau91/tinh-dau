// Tính thể tích các hình học: toàn phần + phần chất lỏng theo chiều cao h (đo từ đáy).
// Kích thước tính bằng mét; compute() tự quy đổi từ cm/mm.
(function (root) {
  const PI = Math.PI;
  // Diện tích hình viên phân của hình tròn bán kính r, chất lỏng cao h
  const seg = (r, h) => {
    if (h <= 0) return 0;
    if (h >= 2 * r) return PI * r * r;
    return r * r * Math.acos((r - h) / r) - (r - h) * Math.sqrt(2 * r * h - h * h);
  };
  // Chỏm cầu bán kính r, cao h
  const cap = (r, h) => (PI * h * h * (3 * r - h)) / 3;
  // Công thức lăng trụ tổng quát (prismatoid) – đúng cho mọi chóp cụt đáy chữ nhật
  const prismatoid = (a1, b1, a2, b2, H) =>
    (H / 6) * (a1 * b1 + 4 * ((a1 + a2) / 2) * ((b1 + b2) / 2) + a2 * b2);
  const lerp = (x1, x2, t) => x1 + (x2 - x1) * t;

  const L = (x, y, t) => `<text x="${x}" y="${y}">${t}</text>`;
  const SHAPES = [
    {
      id: "box", name: "Hộp chữ nhật",
      fields: [["L", "Dài"], ["W", "Rộng"], ["H", "Cao"]], fill: "H",
      full: (v) => v.L * v.W * v.H,
      part: (v, h) => v.L * v.W * h,
      formula: "V = L × W × H",
      svg: `<path d="M20 45h90v60H20z M20 45l30-25h90l-30 25 M110 105l30-25V20"/>${L(65, 119, "L")}${L(132, 102, "W")}${L(8, 80, "H")}`,
    },
    {
      id: "vcyl", name: "Trụ đứng",
      fields: [["D", "Đường kính"], ["H", "Cao"]], fill: "H",
      full: (v) => (PI * v.D * v.D / 4) * v.H,
      part: (v, h) => (PI * v.D * v.D / 4) * h,
      formula: "V = π × D² / 4 × H",
      svg: `<ellipse cx="80" cy="25" rx="40" ry="10"/><path d="M40 25v70 M120 25v70 M40 95a40 10 0 0 0 80 0"/><path class="d" d="M40 25h80"/>${L(80, 20, "D")}${L(132, 66, "H")}`,
    },
    {
      id: "hcyl", name: "Trụ nằm ngang",
      fields: [["D", "Đường kính"], ["L", "Dài"]], fill: "D",
      full: (v) => (PI * v.D * v.D / 4) * v.L,
      part: (v, h) => seg(v.D / 2, h) * v.L,
      formula: "V = π·D²/4·L · Chất lỏng: V(h) = L·[r²·acos((r−h)/r) − (r−h)·√(2rh − h²)]",
      svg: `<ellipse cx="35" cy="58" rx="13" ry="35"/><path d="M35 23h95 M35 93h95 M130 23a13 35 0 0 1 0 70"/><path class="d" d="M35 23v70"/>${L(14, 62, "D")}${L(82, 112, "L")}`,
    },
    {
      id: "capsule", name: "Trụ ngang đầu cầu",
      fields: [["D", "Đường kính"], ["L", "Dài thân trụ"]], fill: "D",
      full: (v) => { const r = v.D / 2; return PI * r * r * v.L + (4 / 3) * PI * r ** 3; },
      part: (v, h) => seg(v.D / 2, h) * v.L + cap(v.D / 2, h),
      formula: "V = π·r²·L + 4/3·π·r³ (hai đầu bán cầu ghép thành 1 hình cầu)",
      svg: `<path d="M50 28h60a30 30 0 0 1 0 60H50a30 30 0 0 1 0-60z"/><path class="d" d="M50 28v60 M110 28v60"/><path class="d" d="M50 104h60"/>${L(80, 116, "L")}${L(118, 63, "D")}`,
    },
    {
      id: "sphere", name: "Hình cầu",
      fields: [["D", "Đường kính"]], fill: "D",
      full: (v) => (PI * v.D ** 3) / 6,
      part: (v, h) => cap(v.D / 2, h),
      formula: "V = π × D³ / 6 · Chất lỏng: V(h) = π·h²·(3r − h)/3",
      svg: `<circle cx="80" cy="60" r="44"/><ellipse class="d" cx="80" cy="60" rx="44" ry="11"/><path class="d" d="M36 60h88"/>${L(80, 54, "D")}`,
    },
    {
      id: "cone", name: "Hình nón",
      fields: [["D", "Đường kính đáy"], ["H", "Cao"]],
      full: (v) => (PI * v.D * v.D / 4) * v.H / 3,
      formula: "V = π × D² / 4 × H / 3",
      svg: `<path d="M38 95L80 15l42 80 M38 95a42 10 0 0 0 84 0"/><path class="d" d="M38 95a42 10 0 0 1 84 0 M80 15v80"/>${L(80, 118, "D")}${L(88, 64, "H")}`,
    },
    {
      id: "fcone", name: "Nón cụt",
      fields: [["D1", "ĐK đáy dưới"], ["D2", "ĐK đáy trên", true], ["H", "Cao"]], fill: "H",
      full: (v) => (PI * v.H / 12) * (v.D1 ** 2 + v.D1 * v.D2 + v.D2 ** 2),
      part: (v, h) => { const d = lerp(v.D1, v.D2, h / v.H); return (PI * h / 12) * (v.D1 ** 2 + v.D1 * d + d * d); },
      formula: "V = π·H/12 × (D1² + D1·D2 + D2²)",
      svg: `<ellipse cx="80" cy="25" rx="24" ry="6"/><path d="M56 25L36 95 M104 25l20 70 M36 95a44 10 0 0 0 88 0"/><path class="d" d="M36 95a44 10 0 0 1 88 0"/>${L(80, 14, "D2")}${L(80, 118, "D1")}${L(128, 62, "H")}`,
    },
    {
      id: "pyr", name: "Hình chóp",
      fields: [["a", "Dài đáy"], ["b", "Rộng đáy"], ["H", "Cao"]],
      full: (v) => (v.a * v.b * v.H) / 3,
      formula: "V = a × b × H / 3",
      svg: `<path d="M25 98h80l30-22 M25 98L80 15l25 83 M80 15l55 61"/><path class="d" d="M25 98l30-22h80 M55 76L80 15"/>${L(65, 114, "a")}${L(128, 96, "b")}${L(70, 62, "H")}`,
    },
    {
      id: "fpyr", name: "Chóp cụt",
      fields: [["a1", "Dài đáy dưới"], ["b1", "Rộng đáy dưới"], ["a2", "Dài đáy trên", true], ["b2", "Rộng đáy trên", true], ["H", "Cao"]], fill: "H",
      full: (v) => prismatoid(v.a1, v.b1, v.a2, v.b2, v.H),
      part: (v, h) => { const t = h / v.H; return prismatoid(v.a1, v.b1, lerp(v.a1, v.a2, t), lerp(v.b1, v.b2, t), h); },
      formula: "V = H/6 × (A1 + 4·Am + A2), Am = diện tích mặt cắt giữa",
      svg: `<path d="M22 100h84l30-24 M58 34h38l14-12 M22 100l36-66 M106 100L96 34 M136 76l-26-54"/><path class="d" d="M22 100l30-24h84 M52 76l20-54h38"/>${L(62, 116, "a1")}${L(130, 98, "b1")}${L(76, 28, "a2")}${L(122, 34, "b2")}${L(8, 72, "H")}`,
    },
    {
      id: "trap", name: "Lăng trụ thang",
      fields: [["a", "Đáy dưới"], ["b", "Đáy trên"], ["H", "Cao"], ["L", "Dài"]], fill: "H",
      full: (v) => ((v.a + v.b) / 2) * v.H * v.L,
      part: (v, h) => { const w = lerp(v.a, v.b, h / v.H); return ((v.a + w) / 2) * h * v.L; },
      formula: "V = (a + b)/2 × H × L",
      svg: `<path d="M42 100h55l18-60H20z M20 40l30-22h95l-30 22 M97 100l30-22 M145 18l-18 60"/>${L(68, 116, "a")}${L(64, 34, "b")}${L(16, 76, "H")}${L(140, 96, "L")}`,
    },
    {
      id: "tri", name: "Lăng trụ tam giác",
      fields: [["b", "Cạnh đáy"], ["H", "Cao tam giác"], ["L", "Dài"]], fill: "H",
      full: (v) => (v.b * v.H / 2) * v.L,
      part: (v, h) => { const w = v.b * (1 - h / v.H); return ((v.b + w) / 2) * h * v.L; },
      formula: "V = b × H / 2 × L",
      svg: `<path d="M25 100h80L65 35z M65 35l30-22 M105 100l30-22L95 13"/><path class="d" d="M65 35v65"/>${L(65, 116, "b")}${L(72, 76, "H")}${L(130, 98, "L")}`,
    },
    {
      id: "pipe", name: "Đường ống",
      fields: [["D", "ĐK trong"], ["L", "Dài"]],
      full: (v) => (PI * v.D * v.D / 4) * v.L,
      formula: "V = π × D² / 4 × L (D là đường kính trong)",
      svg: `<ellipse cx="25" cy="60" rx="8" ry="20"/><ellipse cx="25" cy="60" rx="5" ry="13"/><path d="M25 40h115 M25 80h115 M140 40a8 20 0 0 1 0 40"/>${L(25, 32, "D")}${L(82, 100, "L")}`,
    },
  ];

  // ---- Diễn giải từng bước với số thực tế ----
  const g = (x) => { if (!isFinite(x)) return "—"; const r = Math.round(x * 10000) / 10000; return String(r); };
  const g3 = (x) => (isFinite(x) ? x.toFixed(3) : "—");
  const EX = {
    box: { full: (v, V) => [`V = L × W × H = ${g(v.L)} × ${g(v.W)} × ${g(v.H)} = ${g3(V)} m³`],
           part: (v, h, V) => [`V(h) = L × W × h = ${g(v.L)} × ${g(v.W)} × ${g(h)} = ${g3(V)} m³`] },
    vcyl: { full: (v, V) => [`V = π × D²/4 × H = 3.1416 × ${g(v.D)}²/4 × ${g(v.H)} = ${g3(V)} m³`],
            part: (v, h, V) => [`V(h) = π × D²/4 × h = 3.1416 × ${g(v.D)}²/4 × ${g(h)} = ${g3(V)} m³`] },
    hcyl: { full: (v, V) => [`V = π × D²/4 × L = 3.1416 × ${g(v.D)}²/4 × ${g(v.L)} = ${g3(V)} m³`],
            part: (v, h, V) => { const r = v.D / 2, A = seg(r, h); return [
              `Bán kính r = D/2 = ${g(r)} m`,
              `Diện tích mặt cắt chất lỏng A = r²·acos((r−h)/r) − (r−h)·√(2rh − h²) = ${g(A)} m²`,
              `V(h) = A × L = ${g(A)} × ${g(v.L)} = ${g3(V)} m³`]; } },
    capsule: { full: (v, V) => { const r = v.D / 2; return [`r = D/2 = ${g(r)} m`,
                 `V = π·r²·L + 4/3·π·r³ = ${g3(PI * r * r * v.L)} + ${g3((4 / 3) * PI * r ** 3)} = ${g3(V)} m³`]; },
               part: (v, h, V) => { const r = v.D / 2, A = seg(r, h); return [
                 `Phần thân trụ: A = r²·acos((r−h)/r) − (r−h)·√(2rh − h²) = ${g(A)} m² → A × L = ${g3(A * v.L)} m³`,
                 `Hai đầu cầu (chỏm cầu): π·h²·(3r − h)/3 = ${g3(cap(r, h))} m³`,
                 `V(h) = ${g3(A * v.L)} + ${g3(cap(r, h))} = ${g3(V)} m³`]; } },
    sphere: { full: (v, V) => [`V = π × D³/6 = 3.1416 × ${g(v.D)}³/6 = ${g3(V)} m³`],
              part: (v, h, V) => [`r = D/2 = ${g(v.D / 2)} m`, `V(h) = π·h²·(3r − h)/3 = 3.1416 × ${g(h)}² × (3×${g(v.D / 2)} − ${g(h)})/3 = ${g3(V)} m³`] },
    cone: { full: (v, V) => [`V = π × D²/4 × H/3 = 3.1416 × ${g(v.D)}²/4 × ${g(v.H)}/3 = ${g3(V)} m³`] },
    fcone: { full: (v, V) => [`V = π·H/12 × (D1² + D1·D2 + D2²) = 3.1416 × ${g(v.H)}/12 × (${g(v.D1)}² + ${g(v.D1)}×${g(v.D2)} + ${g(v.D2)}²) = ${g3(V)} m³`],
             part: (v, h, V) => { const d = lerp(v.D1, v.D2, h / v.H); return [
               `Đường kính tại mặt chất lỏng d = D1 + (D2 − D1)·h/H = ${g(d)} m`,
               `V(h) = π·h/12 × (D1² + D1·d + d²) = ${g3(V)} m³`]; } },
    pyr: { full: (v, V) => [`V = a × b × H/3 = ${g(v.a)} × ${g(v.b)} × ${g(v.H)}/3 = ${g3(V)} m³`] },
    fpyr: { full: (v, V) => { const A1 = v.a1 * v.b1, A2 = v.a2 * v.b2, Am = ((v.a1 + v.a2) / 2) * ((v.b1 + v.b2) / 2); return [
              `A1 = a1 × b1 = ${g(A1)} m² · A2 = a2 × b2 = ${g(A2)} m²`,
              `Am = (a1+a2)/2 × (b1+b2)/2 = ${g(Am)} m²`,
              `V = H/6 × (A1 + 4·Am + A2) = ${g(v.H)}/6 × (${g(A1)} + 4×${g(Am)} + ${g(A2)}) = ${g3(V)} m³`]; },
            part: (v, h, V) => { const t = h / v.H, a = lerp(v.a1, v.a2, t), b = lerp(v.b1, v.b2, t); return [
              `Kích thước tại mặt chất lỏng: a(h) = ${g(a)} m, b(h) = ${g(b)} m (nội suy theo h/H)`,
              `V(h) = h/6 × (A1 + 4·Am + A(h)) = ${g3(V)} m³`]; } },
    trap: { full: (v, V) => [`V = (a + b)/2 × H × L = (${g(v.a)} + ${g(v.b)})/2 × ${g(v.H)} × ${g(v.L)} = ${g3(V)} m³`],
            part: (v, h, V) => { const w = lerp(v.a, v.b, h / v.H); return [
              `Bề rộng tại mặt chất lỏng w = a + (b − a)·h/H = ${g(w)} m`,
              `V(h) = (a + w)/2 × h × L = (${g(v.a)} + ${g(w)})/2 × ${g(h)} × ${g(v.L)} = ${g3(V)} m³`]; } },
    tri: { full: (v, V) => [`V = b × H/2 × L = ${g(v.b)} × ${g(v.H)}/2 × ${g(v.L)} = ${g3(V)} m³`],
           part: (v, h, V) => { const w = v.b * (1 - h / v.H); return [
             `Bề rộng tại mặt chất lỏng w = b·(1 − h/H) = ${g(w)} m`,
             `V(h) = (b + w)/2 × h × L = ${g3(V)} m³`]; } },
    pipe: { full: (v, V) => [`V = π × D²/4 × L = 3.1416 × ${g(v.D)}²/4 × ${g(v.L)} = ${g3(V)} m³`] },
  };

  /** Các bước tính với số liệu thực tế (sau khi đổi ra mét). */
  function explain(shape, r, unit) {
    const steps = [];
    if (!r || r.full == null || !r.v) return steps;
    if (unit !== "m") steps.push(`Đổi ra mét (${unit === "cm" ? "÷ 100" : "÷ 1000"}): ` +
      shape.fields.map(([k]) => `${k} = ${g(r.v[k])}`).concat(r.h != null ? [`h = ${g(r.h)}`] : []).join(", ") + " m");
    steps.push(...EX[shape.id].full(r.v, r.full));
    if (r.liquid != null) {
      steps.push(...EX[shape.id].part(r.v, r.h, r.liquid));
      steps.push(`Mức đầy = V(h) / V × 100 = ${g3(r.liquid)} / ${g3(r.full)} × 100 = ${r.pct.toFixed(1)} %`);
    }
    return steps;
  }

  // ---- Thể tích ứng với 1 cm ----
  const CONST_SECTION = { box: 1, vcyl: 1 };   // mặt cắt không đổi theo chiều cao
  /**
   * Thể tích (m³) ứng với 1 cm.
   * kind: "const" mọi cm bằng nhau · "at" đúng 1 cm tại mức h · "avg" trung bình theo chiều cao · "len" 1 cm chiều dài ống
   */
  function perCm(shape, r) {
    if (!r || r.full == null || !r.v) return null;
    const v = r.v, dh = 0.01;
    if (shape.id === "pipe") return { kind: "len", m3: (PI * v.D * v.D / 4) * dh, area: PI * v.D * v.D / 4 };
    const axis = shape.fill || "H", M = v[axis];
    if (!(M >= dh)) return null;
    const avg = r.full / (M * 100);
    if (shape.fill && CONST_SECTION[shape.id]) { const A = shape.part(v, 1); return { kind: "const", m3: A * dh, area: A, axis, avg }; }
    if (shape.fill && r.h != null) {
      const h0 = Math.max(0, Math.min(r.h, M - dh));
      const a = shape.part(v, h0), b = shape.part(v, h0 + dh);
      return { kind: "at", m3: b - a, h0, h1: h0 + dh, a, b, axis, avg, M };
    }
    return { kind: "avg", m3: avg, axis, M, canAt: !!shape.fill };
  }

  const UNITS = { m: 1, cm: 0.01, mm: 0.001 };

  /** raw: { key: string } theo đơn vị unit; raw.h là chiều cao chất lỏng (tùy chọn). */
  function compute(shape, raw, unit) {
    const k = UNITS[unit] || 1;
    const v = {}, missing = [];
    for (const [key, label, zeroOk] of shape.fields) {
      const s = raw[key];
      if (s === "" || s == null) { missing.push(key); continue; }
      const x = parseFloat(s);
      if (!(x > 0) && !(zeroOk && x === 0)) return { error: `${label} (${key}) phải lớn hơn 0` };
      v[key] = x * k;
    }
    if (missing.length) return { missing };
    const out = { full: shape.full(v), v };
    if (shape.fill && raw.h !== "" && raw.h != null) {
      const h = parseFloat(raw.h) * k;
      const max = v[shape.fill];
      if (!(h >= 0) || h > max * (1 + 1e-9)) {
        out.error = `Chiều cao chất lỏng h phải từ 0 đến ${shape.fill}`;
        return out;
      }
      out.h = h;
      out.liquid = shape.part(v, h);
      out.pct = (out.liquid / out.full) * 100;
    }
    return out;
  }

  const api = { list: SHAPES, byId: Object.fromEntries(SHAPES.map((s) => [s.id, s])), compute, explain, perCm, UNITS };
  if (typeof module !== "undefined") module.exports = api;
  else root.Shapes = api;
})(this);
