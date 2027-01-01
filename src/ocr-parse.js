// Đọc bảng tra két từ kết quả OCR (ML Kit: blocks → lines → elements có boundingBox/cornerPoints)
// hoặc từ văn bản thuần. Trả về các dòng [Sounding, m³, LCG, TCG, VCG, FSM] + thông tin két + danh sách lỗi/cảnh báo.
(function (root) {
  const NUM_RE = /[-−–]?\d+(?:[.,]\d+)?/g;

  // Sửa lỗi OCR hay gặp trong ô số: O→0, l/I/|→1, S→5, B→8, dấu phẩy → chấm
  function fixNumeric(t) {
    let s = String(t).trim();
    if (!/\d/.test(s)) return s;
    if (/^[-−–]?[0-9OoQDlI|SsBZ.,:]+$/.test(s)) {
      s = s.replace(/[OoQD]/g, "0").replace(/[lI|]/g, "1").replace(/[Ss]/g, "5").replace(/B/g, "8").replace(/Z/g, "2").replace(/:/g, ".");
    }
    return s.replace(/[−–]/g, "-").replace(/,(?=\d)/g, ".");
  }

  // ---------- Gom dữ liệu OCR thành các "từ" có toạ độ ----------
  function tokensFromOcr(ocr) {
    const toks = [];
    const angles = [];
    (ocr.blocks || []).forEach((b) => (b.lines || []).forEach((ln) => {
      const cp = ln.cornerPoints;
      if (cp && cp.length >= 2) {
        const dx = cp[1].x - cp[0].x, dy = cp[1].y - cp[0].y;
        if (Math.abs(dx) > 20) angles.push(Math.atan2(dy, dx));
      }
      const els = ln.elements && ln.elements.length ? ln.elements : [{ text: ln.text, boundingBox: ln.boundingBox }];
      els.forEach((e) => {
        const bb = e.boundingBox || ln.boundingBox;
        if (!bb || !e.text) return;
        toks.push({ text: e.text, l: bb.left, r: bb.right, t: bb.top, b: bb.bottom });
      });
    }));
    // Chỉnh ảnh nghiêng: xoay toạ độ theo góc trung vị của các dòng chữ
    angles.sort((a, b) => a - b);
    const ang = angles.length ? angles[Math.floor(angles.length / 2)] : 0;
    if (Math.abs(ang) > 0.002) {
      const c = Math.cos(-ang), s = Math.sin(-ang);
      toks.forEach((k) => {
        const rot = (x, y) => [x * c - y * s, x * s + y * c];
        const [l, t] = rot(k.l, k.t), [r, b] = rot(k.r, k.b);
        k.l = Math.min(l, r); k.r = Math.max(l, r); k.t = Math.min(t, b); k.b = Math.max(t, b);
      });
    }
    toks.forEach((k) => { k.x = (k.l + k.r) / 2; k.y = (k.t + k.b) / 2; k.h = k.b - k.t; });
    return { toks, skewDeg: (ang * 180) / Math.PI };
  }

  // Tách 1 từ có nhiều số dính nhau ("20.983-5.882") thành nhiều số, chia toạ độ theo tỷ lệ ký tự
  function numbersFromTokens(toks) {
    const out = [];
    toks.forEach((k) => {
      const s = fixNumeric(k.text);
      if (/[A-Za-z]{2,}/.test(s)) return; // chữ (tên két, tiêu đề)
      const m = [...s.matchAll(NUM_RE)];
      if (!m.length) return;
      const w = (k.r - k.l) / Math.max(1, s.length);
      m.forEach((mm) => {
        const txt = mm[0].replace(/[−–]/g, "-").replace(",", ".");
        const l = k.l + mm.index * w, r = l + mm[0].length * w;
        out.push({ v: parseFloat(txt), txt, l, r, x: (l + r) / 2, y: k.y, h: k.h, dec: (txt.split(".")[1] || "").length });
      });
    });
    return out;
  }

  // ---------- Tiêu đề cột ----------
  const HEAD = [
    ["S", /^(sounding|ullage|sound|sdg|level|height|h)$/i],
    ["CAP", /^capacity$|^cap\.?$|^volume$|^vol\.?$/i],
    ["M3", /^(m\^?3|m³|cu\.?m|m3\)?)$/i],
    ["T", /^(tonne|tonnes|ton|tons|mt|t)$/i],
    ["LCG", /^lcg$/i], ["TCG", /^tcg$/i], ["VCG", /^vcg$/i], ["FSM", /^(fsm|fsmom|f\.s\.m\.?)$/i],
  ];
  function findHeaders(toks) {
    const hits = [];
    toks.forEach((k) => {
      const w = k.text.replace(/[^A-Za-z0-9^³.]/g, "");
      HEAD.forEach(([key, re]) => { if (re.test(w)) hits.push({ key, x: k.x, y: k.y, h: k.h, l: k.l, r: k.r }); });
      if (/^tank\s*name$/i.test(k.text) || /^tankname$/i.test(w)) hits.push({ key: "NAME", x: k.x, y: k.y, l: k.l, r: k.r, h: k.h });
    });
    const cols = [];
    const add = (key, x, y) => { if (!cols.some((c) => c.key === key)) cols.push({ key, x, y }); };
    hits.filter((h) => ["S", "LCG", "TCG", "VCG", "FSM", "NAME"].includes(h.key)).forEach((h) => add(h.key, h.x, h.y));
    // "Capacity" → m³ hoặc tấn tuỳ đơn vị ngay bên dưới
    const caps = hits.filter((h) => h.key === "CAP");
    caps.forEach((c) => {
      const unit = hits.filter((u) => (u.key === "M3" || u.key === "T") && u.y > c.y && u.y - c.y < 4 * c.h && Math.abs(u.x - c.x) < 1.2 * (c.r - c.l))
        .sort((a, b) => (a.y - c.y) - (b.y - c.y))[0];
      add(unit && unit.key === "T" ? "T" : (cols.some((k) => k.key === "V") ? "T" : "V"), c.x, c.y);
    });
    if (!cols.some((c) => c.key === "V")) {
      const m3 = hits.find((h) => h.key === "M3");
      if (m3) add("V", m3.x, m3.y);
    }
    const headerBottom = hits.length ? Math.max(...hits.map((h) => h.y + h.h / 2)) : -Infinity;
    return { cols: cols.sort((a, b) => a.x - b.x), headerBottom };
  }

  // ---------- Gom số thành hàng ----------
  function groupRows(nums) {
    if (!nums.length) return [];
    const hs = nums.map((n) => n.h).sort((a, b) => a - b);
    const mh = hs[Math.floor(hs.length / 2)] || 10;
    const sorted = nums.slice().sort((a, b) => a.y - b.y);
    const rows = [];
    sorted.forEach((n) => {
      const last = rows[rows.length - 1];
      if (last && Math.abs(n.y - last.y) < 0.55 * mh) { last.items.push(n); last.y = last.items.reduce((a, k) => a + k.y, 0) / last.items.length; }
      else rows.push({ y: n.y, items: [n] });
    });
    rows.forEach((r) => r.items.sort((a, b) => a.x - b.x));
    return rows;
  }

  // Gom vị trí cột theo mép phải (số căn phải) từ các hàng có đủ số ô nhất
  function columnCenters(rows) {
    const counts = {};
    rows.forEach((r) => (counts[r.items.length] = (counts[r.items.length] || 0) + 1));
    const K = Number(Object.keys(counts).filter((k) => k >= 2).sort((a, b) => counts[b] - counts[a] || b - a)[0] || 0);
    if (!K) return [];
    const full = rows.filter((r) => r.items.length === K);
    const centers = [];
    for (let j = 0; j < K; j++) {
      const xs = full.map((r) => r.items[j].x).sort((a, b) => a - b);
      centers.push(xs[Math.floor(xs.length / 2)]);
    }
    return centers;
  }

  const ORDER_BY_COUNT = {
    7: ["S", "V", "T", "LCG", "TCG", "VCG", "FSM"],
    6: ["S", "V", "LCG", "TCG", "VCG", "FSM"],
    5: ["S", "V", "LCG", "VCG", "FSM"],
    4: ["S", "V", "LCG", "VCG"],
    3: ["S", "V", "T"],
    2: ["S", "V"],
  };

  // ---------- Thông tin két ----------
  function guessMeta(text, toks, nameCol) {
    const meta = {};
    const sg = /specific\s*gravity\s*[=:]?\s*([0-9]+[.,][0-9]+)/i.exec(text) || /\bS\.?G\.?\s*[=:]\s*([0-9]+[.,][0-9]+)/i.exec(text);
    if (sg) meta.sg = parseFloat(sg[1].replace(",", "."));
    const fluid = /fluid\s*type\s*[=:]?\s*([A-Za-z .]+?)(?:\s{2,}|specific|$)/im.exec(text);
    if (fluid) meta.fluid = fluid[1].trim();
    // Tên két: chữ kiểu F.O.T(P), D.O.T_01(S), HFO TK 1P… nằm ở cột tên hoặc bên trái
    const cand = toks.filter((k) => /[A-Za-z]/.test(k.text) && /[.(_\d]/.test(k.text) && k.text.length >= 3 && !/=|gravity|permeab|trim|heel|sounding|capacity|tonne|m\^3/i.test(k.text));
    let best = null;
    if (nameCol) best = cand.filter((k) => Math.abs(k.x - nameCol.x) < 200 && k.y > nameCol.y).sort((a, b) => a.y - b.y)[0];
    if (!best) best = cand.sort((a, b) => a.x - b.x || a.y - b.y)[0];
    if (best) meta.name = best.text.replace(/\s+/g, "")
      .replace(/(^|\.)0(?=\.)/g, "$1O").replace(/\.0([A-Z])/g, ".O$1").replace(/^([A-Z])0\./, "$1O.") // "D.0.T" → "D.O.T"
      .replace(/\(/, " (");
    const src = `${meta.name || ""} ${meta.fluid || ""}`;
    if (/\bD\.?O|diesel|MGO|MDO|gas\s*oil|\bG\.?O\.?T/i.test(src)) meta.product = "DO";
    else if (/\bF\.?O|fuel|HFO|IFO|VLSFO|bunker/i.test(src)) meta.product = "FO";
    const side = /\((P|S|C)\)|\b(P|S|C)\s*$/i.exec(meta.name || "");
    if (side) meta.side = (side[1] || side[2]).toUpperCase();
    return meta;
  }

  // ---------- Kiểm tra bảng ----------
  // Chỉ số các phần tử KHÔNG thuộc dãy tăng dài nhất → nghi đọc sai
  function notInLIS(vals, strict) {
    const n = vals.length, len = Array(n).fill(1), prev = Array(n).fill(-1);
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      if (vals[j] == null || vals[i] == null) continue;
      const ok = strict ? vals[j] < vals[i] : vals[j] <= vals[i];
      if (ok && len[j] + 1 > len[i]) { len[i] = len[j] + 1; prev[i] = j; }
    }
    let best = 0; for (let i = 1; i < n; i++) if (len[i] > len[best]) best = i;
    const keep = new Set(); for (let i = best; i >= 0; i = prev[i]) { keep.add(i); if (prev[i] < 0) break; }
    return vals.map((v, i) => i).filter((i) => vals[i] != null && !keep.has(i));
  }

  // Dự đoán V[k] bằng nội suy bậc 3 qua 4 điểm gần nhất không gồm k (ở hai đầu bảng dùng 4 điểm một phía)
  function predictAt(S, V, k) {
    const n = S.length;
    let ids = k >= 2 && k <= n - 3 ? [k - 2, k - 1, k + 1, k + 2] : k < 2 ? [k + 1, k + 2, k + 3, k + 4] : [k - 4, k - 3, k - 2, k - 1];
    if (ids.some((i) => i < 0 || i >= n || i === k)) return null;
    let pv = 0;
    for (const a of ids) { let w = 1; for (const b of ids) if (b !== a) w *= (S[k] - S[b]) / (S[a] - S[b]); pv += w * V[a]; }
    return pv;
  }
  function devsOf(S, V) {
    const d = Array(S.length).fill(0);
    for (let k = 2; k < S.length - 2; k++) {
      const pv = predictAt(S, V, k), step = Math.abs(V[k + 1] - V[k - 1]) / 2;
      if (pv != null && step > 0) d[k] = Math.abs(V[k] - pv) / step;
    }
    return d;
  }
  function curveSuspects(S, V, thr) {
    V = V.slice();
    const found = [], done = Array(S.length).fill(false);
    for (let it = 0; it < 8; it++) {
      const d = devsOf(S, V).map((x, i) => (done[i] ? 0 : x));
      let j = 0; d.forEach((x, i) => { if (x > d[j]) j = i; });
      if (!(d[j] > thr)) break;
      let best = null;
      // chỉ thử các điểm giữa bảng: ở 2 đầu phải ngoại suy, dễ đổ lỗi nhầm cho chỗ két đổi hình dạng thật
      for (let c = Math.max(2, j - 2); c <= Math.min(S.length - 3, j + 2); c++) {
        const pv = predictAt(S, V, c);
        if (pv == null) continue;
        const V2 = V.slice(); V2[c] = pv;
        const m = Math.max(...devsOf(S, V2).slice(Math.max(0, j - 4), j + 5));
        if (!best || m < best.m) best = { k: c, pred: pv, m };
      }
      if (best && best.m < thr) { found.push(best); V[best.k] = best.pred; }   // sửa 1 điểm làm cả vùng mượt → đúng là số đọc sai
      else found.push({ k: j, pred: predictAt(S, V, j) });                     // chỗ két đổi hình dạng thật hoặc lỗi phức tạp → cảnh báo tại chỗ
      for (let i = Math.max(0, j - 2); i <= Math.min(S.length - 1, j + 2); i++) done[i] = true;
    }
    return found;
  }

  /** rows: [[S,V,LCG,TCG,VCG,FSM]], tonne: [..]|null (cùng thứ tự). Trả về [{row, col, level:'err'|'warn', msg}] */
  function validate(rows, tonne, sg) {
    const issues = [];
    const add = (row, col, level, msg) => issues.push({ row, col, level, msg });
    if (rows.length < 2) { add(-1, -1, "err", "Bảng cần ít nhất 2 dòng"); return issues; }
    rows.forEach((r, i) => {
      if (!isFinite(r[0])) add(i, 0, "err", "Thiếu sounding");
      if (!isFinite(r[1])) add(i, 1, "err", "Thiếu dung tích m³");
      if (isFinite(r[1]) && r[1] < 0) add(i, 1, "err", "Dung tích âm");
      if (r[5] != null && isFinite(r[5]) && r[5] < 0) add(i, 5, "warn", "FSM âm");
    });
    // Sắp theo sounding tăng dần để kiểm tra
    const idx = rows.map((r, i) => i).filter((i) => isFinite(rows[i][0])).sort((a, b) => rows[a][0] - rows[b][0]);
    for (let k = 1; k < idx.length; k++) if (rows[idx[k]][0] === rows[idx[k - 1]][0]) add(idx[k], 0, "err", "Sounding bị trùng");
    const vs = idx.map((i) => rows[i][1]);
    notInLIS(vs, true).forEach((k) => add(idx[k], 1, "err", "Dung tích không tăng theo sounding – có thể đọc sai số"));
    // Điểm lệch khỏi đường cong dung tích (dùng khi bảng không có cột tấn để đối chiếu).
    // Dự đoán V từ 4 điểm lân cận (nội suy bậc 3). Khi có vùng lệch > 10% bước, thử "sửa" từng điểm trong vùng
    // về giá trị dự đoán – điểm nào sửa xong làm cả vùng mượt lại thì đó là số bị đọc sai.
    const hasTonne = tonne && tonne.some((t) => isFinite(t));
    const flagged = new Set(issues.filter((x) => x.col === 1).map((x) => x.row));
    if (!hasTonne && idx.length >= 6) {
      const S = idx.map((i) => rows[i][0]);
      let V = idx.map((i) => rows[i][1]);
      if (S.every(isFinite) && V.every(isFinite)) {
        for (const c of curveSuspects(S, V, 0.1)) if (!flagged.has(idx[c.k]))
          add(idx[c.k], 1, "warn", `Dung tích lệch khỏi đường cong (dự đoán ≈ ${c.pred.toFixed(3)}) – so lại với ảnh`);
      }
    }
    const vcg = idx.map((i) => (rows[i][4] == null ? null : rows[i][4]));
    if (vcg.filter((x) => x != null).length >= 3) notInLIS(vcg, false).forEach((k) => add(idx[k], 4, "warn", "VCG không tăng theo mức dầu – kiểm tra lại"));
    // Cột tấn = m³ × SG → đối chiếu chéo từng dòng
    if (tonne && tonne.some((t) => isFinite(t))) {
      let g = sg;
      if (!(g > 0)) {
        const ratios = rows.map((r, i) => (r[1] > 0.5 && tonne[i] > 0 ? tonne[i] / r[1] : null)).filter((x) => x).sort((a, b) => a - b);
        g = ratios[Math.floor(ratios.length / 2)];
      }
      if (g > 0) rows.forEach((r, i) => {
        if (!isFinite(tonne[i]) || !isFinite(r[1])) return;
        if (Math.abs(r[1] * g - tonne[i]) > Math.max(0.0021, 0.0005 * tonne[i])) add(i, 1, "err", `m³ × ${g.toFixed(3)} ≠ cột tấn ${tonne[i].toFixed(3)} – số m³ hoặc số tấn bị đọc sai`);
      });
    }
    const minRow = idx[0];
    if (minRow != null && rows[minRow][1] !== 0) add(minRow, 1, "warn", "Dòng thấp nhất không bằng 0 m³ – kiểm tra còn thiếu dòng đáy két không");
    return issues;
  }

  // ---------- Phân tích chính ----------
  function parse(ocr) {
    const text = ocr.text || "";
    const { toks, skewDeg } = tokensFromOcr(ocr);
    const head = findHeaders(toks);
    let nums = numbersFromTokens(toks).filter((n) => n.y > head.headerBottom);
    // Bỏ số trong phần chú thích phía trên/ngoài bảng (SG = 0.95, 95 %, 268…): chỉ giữ các hàng có ≥2 số
    let rows = groupRows(nums).filter((r) => r.items.length >= 2);
    const centers = columnCenters(rows);
    // Gán tên cột: theo tiêu đề nếu đọc được, không thì theo số cột
    let names;
    const hdr = head.cols.filter((c) => c.key !== "NAME");
    if (hdr.length >= 2 && centers.length) {
      names = centers.map((x) => hdr.reduce((b, c) => (Math.abs(c.x - x) < Math.abs(b.x - x) ? c : b)).key);
      if (new Set(names).size !== names.length || !names.includes("S") || !names.includes("V")) names = ORDER_BY_COUNT[centers.length] || null;
    } else names = ORDER_BY_COUNT[centers.length] || null;
    const out = { rows: [], tonne: null, columns: names || [], skewDeg, meta: guessMeta(text, toks, head.cols.find((c) => c.key === "NAME")), issues: [], decimals: {} };
    if (!names || centers.length < 2) { out.issues.push({ row: -1, col: -1, level: "err", msg: "Không nhận ra bảng số trong ảnh" }); return out; }
    const hasT = names.includes("T");
    const tonne = [];
    const colW = centers.length > 1 ? Math.min(...centers.slice(1).map((c, i) => c - centers[i])) : 1e9;
    rows.forEach((r) => {
      const cell = {};
      r.items.forEach((n) => {
        let j = 0; centers.forEach((c, k) => { if (Math.abs(c - n.x) < Math.abs(centers[j] - n.x)) j = k; });
        if (Math.abs(centers[j] - n.x) > 0.6 * colW) return; // số lạc ngoài cột
        const key = names[j];
        if (cell[key] == null) cell[key] = n;
      });
      if (!cell.S || !cell.V) return;
      const g = (k) => (cell[k] ? cell[k].v : null);
      out.rows.push([g("S"), g("V"), g("LCG"), g("TCG"), g("VCG"), g("FSM")]);
      tonne.push(g("T"));
      ["S", "V", "LCG", "TCG", "VCG", "FSM", "T"].forEach((k) => { if (cell[k]) (out.decimals[k] = out.decimals[k] || []).push(cell[k].dec); });
    });
    if (hasT) out.tonne = tonne;
    // Sắp giảm dần như bảng gốc (đầy → rỗng)
    const order = out.rows.map((r, i) => i).sort((a, b) => out.rows[b][0] - out.rows[a][0]);
    out.rows = order.map((i) => out.rows[i]);
    if (out.tonne) out.tonne = order.map((i) => out.tonne[i]);
    out.issues = validate(out.rows, out.tonne, out.meta.sg);
    // Số bị mất dấu chấm thập phân (VD 153749 thay cho 153.749)
    out.rows.forEach((r, i) => r.forEach((v, c) => {
      if (v != null && c <= 1 && Math.abs(v) >= 1000 && !/\./.test(String(v))) out.issues.push({ row: i, col: c, level: "err", msg: "Có thể mất dấu chấm thập phân" });
    }));
    if (Math.abs(skewDeg) > 3) out.issues.push({ row: -1, col: -1, level: "warn", msg: `Ảnh nghiêng khoảng ${Math.abs(skewDeg).toFixed(1)}° – nên chụp thẳng hơn` });
    return out;
  }

  /** Văn bản thuần (dán từ Google Lens / Zalo…): mỗi dòng một hàng số */
  function parseText(text) {
    const lines = String(text || "").split(/\r?\n/);
    const blocks = lines.map((ln, i) => {
      const parts = ln.trim().split(/\s+|\t/).filter(Boolean);
      let x = 0;
      const elements = parts.map((p) => { const el = { text: p, boundingBox: { left: x, right: x + p.length * 10, top: i * 30, bottom: i * 30 + 20 } }; x += 150; return el; });
      return { lines: [{ text: ln, elements }] };
    });
    return parse({ text, blocks });
  }

  const api = { parse, parseText, validate, fixNumeric };
  if (typeof module !== "undefined") module.exports = api;
  else root.OcrParse = api;
})(this);
