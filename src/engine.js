// Lõi tính dầu: nội suy bảng tra, VCF theo ASTM 54B, khối lượng.
(function (root) {
  const COLS = ["sounding", "volume", "lcg", "tcg", "vcg", "fsm"];

  /** Sắp xếp bảng tăng dần theo sounding (bảng gốc in giảm dần). */
  // Bảng đã sắp xếp được nhớ theo chính mảng rows (sửa bảng = mảng mới → tự tính lại, không lưu lẫn vào dữ liệu két)
  const SORTED = new WeakMap();
  function sortedRows(tank) {
    let r = SORTED.get(tank.rows);
    if (!r) { r = tank.rows.slice().sort((a, b) => a[0] - b[0]); SORTED.set(tank.rows, r); }
    return r;
  }

  /** Kiểm tra dữ liệu bảng tra: sounding & dung tích phải tăng ngặt. */
  function validateTable(tank) {
    const r = sortedRows(tank);
    const errors = [];
    for (let i = 1; i < r.length; i++) {
      if (!(r[i][0] > r[i - 1][0])) errors.push(`Sounding không tăng ở dòng ${r[i][0]}`);
      if (!(r[i][1] > r[i - 1][1])) errors.push(`Dung tích không tăng ở dòng ${r[i][0]}`);
    }
    if (r[0][1] !== 0) errors.push("Dòng thấp nhất phải có dung tích 0");
    return errors;
  }

  function range(tank) {
    const r = sortedRows(tank);
    return { min: r[0][0], max: r[r.length - 1][0], maxVolume: r[r.length - 1][1] };
  }

  /**
   * Nội suy tuyến tính toàn bộ các cột tại sounding s (đơn vị m, theo mốc của bảng).
   * Trả về null nếu ngoài phạm vi bảng (không ngoại suy).
   */
  function interpolate(tank, s) {
    const r = sortedRows(tank);
    const EPS = 1e-9;
    if (!isFinite(s) || s < r[0][0] - EPS || s > r[r.length - 1][0] + EPS) return null;
    let i = 1;
    while (i < r.length - 1 && r[i][0] < s) i++;
    const a = r[i - 1], b = r[i];
    const f = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (s - a[0]) / (b[0] - a[0])));
    const out = {};
    COLS.forEach((c, k) => (out[c] = a[k] + f * (b[k] - a[k])));
    out.sounding = s;
    out.percent = (out.volume / r[r.length - 1][1]) * 100;
    out.between = [a[0], b[0]];
    out.rowA = a; out.rowB = b; out.frac = f;
    return out;
  }

  /** Hệ số α theo ASTM D1250 Table 54B (ρ15 kg/m3). */
  function alpha54B(rho) {
    if (rho >= 838.5) return 186.9696 / (rho * rho) + 0.4862 / rho; // Fuel oils
    if (rho >= 787.5) return 594.5418 / (rho * rho); // Jet fuels / kerosene
    if (rho >= 770.5) return -0.00336312 + 2680.3206 / (rho * rho); // Transition zone
    return 346.4228 / (rho * rho) + 0.4388 / rho; // Gasolines
  }

  /** Thông tin VCF từng bước để hiển thị cách tính. */
  function vcfInfo(rho15, tempC) {
    const rho = rho15 * 1000, dt = tempC - 15, alpha = alpha54B(rho);
    let group, expr;
    if (rho >= 838.5) { group = "Fuel oil"; expr = `186.9696/ρ² + 0.4862/ρ`; }
    else if (rho >= 787.5) { group = "Jet/Kerosene"; expr = `594.5418/ρ²`; }
    else if (rho >= 770.5) { group = "Vùng chuyển tiếp"; expr = `−0.00336312 + 2680.3206/ρ²`; }
    else { group = "Gasoline"; expr = "346.4228/ρ² + 0.4388/ρ"; }
    return { rho, dt, alpha, group, expr, vcf: vcf54B(rho15, tempC) };
  }

  /** VCF (Table 54B), làm tròn 4 chữ số như bảng in. rho15 tính bằng t/m3 (vd 0.991). */
  function vcf54B(rho15, tempC) {
    const rho = rho15 * 1000;
    const dt = tempC - 15;
    const a = alpha54B(rho);
    const v = Math.exp(-a * dt * (1 + 0.8 * a * dt));
    return Math.round(v * 10000) / 10000;
  }

  /** WCF (Table 56): khối lượng riêng trong không khí = ρ15 (chân không) − 0.0011. */
  function wcf(rho15) {
    return rho15 - 0.0011;
  }

  /**
   * Quy đổi số đo trên tàu sang sounding theo mốc bảng.
   * cfg: { mode: 'sounding'|'ullage', offset: m, ullageRef: m }
   * reading: số đọc thước; correction: hiệu chỉnh thủ công (trim/list), m.
   */
  function tableSounding(reading, cfg, correction) {
    cfg = cfg || {};
    let s = Number(reading);
    if (cfg.mode === "ullage") s = Number(cfg.ullageRef || 0) - s;
    return s + Number(cfg.offset || 0) + Number(correction || 0);
  }

  /** Tính đầy đủ một két. */
  function calcTank(tank, input, cfg, rho15) {
    const res = { tankId: tank.id, ok: false };
    if (input.reading === "" || input.reading == null || !isFinite(Number(input.reading))) {
      res.empty = true;
      return res;
    }
    const s = tableSounding(input.reading, cfg, input.correction);
    res.tableSounding = s;
    const it = interpolate(tank, s);
    if (!it) {
      const rg = range(tank);
      res.error = `Sounding ${s.toFixed(3)} m ngoài bảng (${rg.min.toFixed(3)} – ${rg.max.toFixed(3)} m)`;
      return res;
    }
    if (input.temp === "" || input.temp == null || !isFinite(Number(input.temp))) {
      res.needTemp = true;
      return res;
    }
    const temp = Number(input.temp);
    const v = vcf54B(rho15, temp);
    const w = wcf(rho15);
    const v15 = it.volume * v;
    Object.assign(res, it, {
      ok: true,
      temp,
      vcf: v,
      wcf: w,
      volume15: v15,
      mass: v15 * w,
      warn95: it.percent > 95,
    });
    return res;
  }

  /** VCF chưa làm tròn (dùng cho phép lặp). */
  function vcfRaw(rho15, tempC) {
    const rho = rho15 * 1000, dt = tempC - 15, a = alpha54B(rho);
    return Math.exp(-a * dt * (1 + 0.8 * a * dt));
  }

  /** Quy tỷ trọng đo ở t°C về ρ15 (ASTM 53B – lặp ρ15 = ρt / VCF(ρ15, t)), làm tròn 4 số lẻ. */
  function rho15FromObserved(rhoT, tempC) {
    let r = rhoT;
    for (let i = 0; i < 30; i++) {
      const n = rhoT / vcfRaw(r, tempC);
      if (Math.abs(n - r) < 1e-10) { r = n; break; }
      r = n;
    }
    return Math.round(r * 10000) / 10000;
  }

  /**
   * Trộn nhiều lô dầu → ρ15 hỗn hợp, có hiệu chỉnh nhiệt độ.
   * lots: [{ name, amt, rho, temp }]
   * unit: "MT" (khối lượng) | "M3" (thể tích đo ở nhiệt độ của lô; bỏ trống nhiệt độ = đã ở 15°C)
   * rhoMode: "15" (ρ nhập là ρ15) | "T" (ρ nhập là tỷ trọng đo ở nhiệt độ của lô → tự quy về ρ15)
   */
  function blend(lots, unit, rhoMode) {
    rhoMode = rhoMode === "T" ? "T" : "15";
    const rows = [], errors = [];
    (lots || []).forEach((l, i) => {
      const name = (l.name || "").trim() || `Lô ${i + 1}`;
      const ea = l.amt === "" || l.amt == null, er = l.rho === "" || l.rho == null;
      const et = l.temp === "" || l.temp == null;
      if (ea && er && et) return;
      if (ea || er) { errors.push(`${name}: cần nhập ${ea ? "lượng" : "tỷ trọng"}`); return; }
      const amt = parseFloat(l.amt), rhoIn = parseFloat(l.rho), t = et ? null : parseFloat(l.temp);
      if (!(amt > 0)) { errors.push(`${name}: lượng phải lớn hơn 0`); return; }
      if (!(rhoIn >= 0.6 && rhoIn <= 1.2)) { errors.push(`${name}: tỷ trọng phải theo t/m³ (VD 0.9910)`); return; }
      if (t != null && !(t > -30 && t < 150)) { errors.push(`${name}: nhiệt độ không hợp lệ`); return; }
      if (rhoMode === "T" && t == null) { errors.push(`${name}: cần nhiệt độ để quy tỷ trọng về 15°C`); return; }
      const rho = rhoMode === "T" ? rho15FromObserved(rhoIn, t) : rhoIn;
      const vcf = t == null ? 1 : vcf54B(rho, t);
      let v15, vObs;
      if (unit === "MT") { v15 = amt / wcf(rho); vObs = t == null ? null : v15 / vcf; }
      else { vObs = amt; v15 = amt * vcf; }
      rows.push({ name, amt, rhoIn, rho, temp: t, vcf, vObs, v15, vac: v15 * rho, mt: v15 * wcf(rho) });
    });
    if (!rows.length) return { ok: false, rows, errors, rhoMode };
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    const sumV15 = sum("v15"), sumVac = sum("vac"), sumMT = sum("mt");
    const rho = sumVac / sumV15;
    const out = {
      ok: !errors.length, rows, errors, rhoMode, sumV15, sumVac, sumMT, rho,
      simple: sumMT / rows.reduce((a, r) => a + r.mt / r.rho, 0),
      mean: rows.reduce((a, r) => a + r.rho, 0) / rows.length,
    };
    // Nhiệt độ hỗn hợp (ước tính cân bằng nhiệt, coi nhiệt dung riêng như nhau, bỏ qua tổn thất)
    if (rows.every((r) => r.temp != null)) {
      out.tMix = rows.reduce((a, r) => a + r.mt * r.temp, 0) / sumMT;
      out.vcfMix = vcf54B(rho, out.tMix);
      out.rhoAtMix = rho * out.vcfMix;
      out.vObsMix = sumV15 / out.vcfMix;
    }
    out.someTemp = rows.some((r) => r.temp != null);
    return out;
  }

  const api = { blend, rho15FromObserved, interpolate, vcf54B, vcfInfo, wcf, tableSounding, calcTank, validateTable, range, sortedRows };
  if (typeof module !== "undefined") module.exports = api;
  else root.OilEngine = api;
})(this);
