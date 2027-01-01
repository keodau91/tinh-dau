// ---------- Két (profile): danh sách, quét ảnh, soát/sửa bảng, xuất/nhập ----------
const SRC_LABEL = { builtin: "Có sẵn", scan: "Quét ảnh", manual: "Nhập tay", import: "Nhập mã" };
const Cap = window.Capacitor;
const isNative = () => !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
const plugin = (n) => (isNative() && Cap.isPluginAvailable && Cap.isPluginAvailable(n) ? Cap.registerPlugin(n) : null);
const newId = () => "P" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleDateString("vi-VN") : "");

// Ảnh gốc của profile lưu trong IndexedDB (localStorage không đủ chỗ cho ảnh)
const IDB = {
  open() {
    return new Promise((res, rej) => {
      try { const r = indexedDB.open("tinhdau", 1); r.onupgradeneeded = () => r.result.createObjectStore("img"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
      catch (e) { rej(e); }
    });
  },
  async put(k, v) { try { const db = await this.open(); await new Promise((res, rej) => { const tx = db.transaction("img", "readwrite"); tx.objectStore("img").put(v, k); tx.oncomplete = res; tx.onerror = () => rej(tx.error); }); } catch (e) {} },
  async get(k) { try { const db = await this.open(); return await new Promise((res) => { const q = db.transaction("img").objectStore("img").get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } },
  async del(k) { try { const db = await this.open(); db.transaction("img", "readwrite").objectStore("img").delete(k); } catch (e) {} },
};

function downscale(src, max, q) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => rej(new Error("Không mở được ảnh"));
    img.src = src;
  });
}
const fileToDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(file); });

function busy(on, text) { $("busy").classList.toggle("on", !!on); if (text) $("busyText").textContent = text; }

// ---------- Danh sách két ----------
function profileRange(t) { try { return E.range(t); } catch (e) { return { min: 0, max: 0, maxVolume: 0 }; } }
function renderProfiles() {
  const box = $("profList");
  box.innerHTML = "";
  PRODUCTS.forEach((p) => {
    const list = S.profiles.filter((t) => t.product === p);
    const head = document.createElement("div");
    head.className = "grp";
    head.innerHTML = `<b>${PROD[p]}</b><span>${list.length} két · đang dùng ${list.filter((t) => t.active).length}</span>`;
    box.appendChild(head);
    if (!list.length) { const e = document.createElement("div"); e.className = "card empty"; e.textContent = "Chưa có két nào."; box.appendChild(e); }
    list.forEach((t) => {
      const rg = profileRange(t);
      const el = document.createElement("div");
      el.className = "card prof" + (t.active ? " on" : "");
      el.innerHTML = `
        <div class="pr1"><div class="pn"><b></b><small>${SIDE[t.side] || "—"} · ${f(rg.maxVolume, 3)} m³ · ${t.rows.length} dòng</small>
          <small class="src">${SRC_LABEL[t.source] || ""}${t.created && t.source !== "builtin" ? " · " + fmtDate(t.created) : ""}${t.note ? " · " : ""}<span class="nt"></span></small></div>
          <label class="sw"><input type="checkbox" data-a="active" ${t.active ? "checked" : ""}><i></i><span>Dùng</span></label></div>
        <div class="btns"><button class="sec half" data-a="edit">Sửa bảng</button><button class="sec half" data-a="export">Xuất mã</button><button class="del" data-a="del" aria-label="Xoá">Xoá</button></div>`;
      el.querySelector(".pn b").textContent = t.name;
      el.querySelector(".nt").textContent = t.note || "";
      el.querySelector('[data-a="active"]').addEventListener("change", (e) => {
        t.active = e.target.checked; save(); renderProduct(t.product); renderProfiles();
        toast(t.active ? `Đã dùng ${t.name} trong ${PROD[t.product]}` : `Đã bỏ ${t.name} khỏi ${PROD[t.product]}`);
      });
      el.querySelector('[data-a="edit"]').addEventListener("click", async () => openEditor(Object.assign(draftFrom(t), { image: await IDB.get(t.id) })));
      el.querySelector('[data-a="export"]').addEventListener("click", () => showExport([t]));
      el.querySelector('[data-a="del"]').addEventListener("click", () => confirmDelete(t));
      box.appendChild(el);
    });
  });
}

function confirmDelete(t) {
  openSheet("Xoá két", `<p>Xoá profile <b></b>? Bảng tra, cài đặt và ảnh gốc của két này sẽ bị xoá khỏi máy. Lịch sử đã lưu vẫn giữ nguyên.</p>
    <p class="muted">Mẹo: bấm “Xuất mã” trước nếu muốn giữ bản sao.</p>
    <div class="btns"><button class="del half" id="cfDel">Xoá két</button><button class="sec half" id="cfNo">Huỷ</button></div>`, (sh) => {
    sh.querySelector("p b").textContent = t.name;
    $("cfNo").onclick = closeSheet;
    $("cfDel").onclick = () => {
      S.profiles = S.profiles.filter((x) => x.id !== t.id);
      delete S.cfg[t.id]; delete S.inputs[t.id]; IDB.del(t.id);
      save(); closeSheet(); renderProduct(t.product); renderProfiles(); toast("Đã xoá " + t.name);
    };
  });
}

// ---------- Xuất / nhập mã profile ----------
const CODE_PREFIX = "TINHDAU1:";
function encodeProfiles(list) {
  const data = { v: 1, profiles: list.map((t) => ({ name: t.name, product: t.product, side: t.side || "", sg: t.sg || null, note: t.note || "", rows: t.rows, tonne: t.tonne || null,
    cfg: S.cfg[t.id] ? { mode: S.cfg[t.id].mode, offset: S.cfg[t.id].offset, ullageRef: S.cfg[t.id].ullageRef } : null })) };
  return CODE_PREFIX + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
function decodeProfiles(code) {
  const s = String(code || "").replace(/\s+/g, "");
  const i = s.indexOf(CODE_PREFIX);
  if (i < 0) throw new Error("Không phải mã profile của app Tính Dầu");
  const data = JSON.parse(decodeURIComponent(escape(atob(s.slice(i + CODE_PREFIX.length)))));
  if (!data || !Array.isArray(data.profiles)) throw new Error("Mã không hợp lệ");
  return data.profiles;
}
function showExport(list) {
  const code = encodeProfiles(list);
  openSheet(list.length > 1 ? `Xuất ${list.length} két` : "Xuất mã " + list[0].name, `
    <p class="muted">Sao chép mã dưới đây rồi gửi qua Zalo/email. Ở máy khác: mục Két → “Nhập mã profile” → dán vào.</p>
    <textarea class="code" readonly rows="6"></textarea>
    <div class="btns"><button class="pri" id="cpCode">Sao chép mã</button></div>`, (sh) => {
    const ta = sh.querySelector("textarea"); ta.value = code;
    $("cpCode").onclick = () => { ta.select(); copy(code); };
  });
}
function showImport() {
  openSheet("Nhập mã profile", `
    <p class="muted">Dán mã bắt đầu bằng <b>TINHDAU1:</b> (xuất từ app Tính Dầu trên máy khác).</p>
    <textarea class="code" id="impCode" rows="6" placeholder="TINHDAU1:..."></textarea>
    <div id="impPrev"></div>
    <div class="btns"><button class="pri" id="impGo" disabled>Nhập</button></div>`, () => {
    let parsed = null;
    $("impCode").addEventListener("input", () => {
      parsed = null; $("impGo").disabled = true;
      const v = $("impCode").value.trim();
      if (!v) { $("impPrev").innerHTML = ""; return; }
      try {
        const list = decodeProfiles(v);
        parsed = list.map((p) => {
          const rows = (p.rows || []).map((r) => r.map((x) => (x == null ? null : Number(x))));
          const errs = OcrParse.validate(rows, p.tonne, p.sg).filter((x) => x.level === "err");
          return { p, rows, ok: !!p.name && (p.product === "FO" || p.product === "DO") && !errs.length, err: errs[0] && errs[0].msg };
        });
        $("impPrev").innerHTML = parsed.map((x) => `<div class="msg ${x.ok ? "ok" : "err"}">${x.ok ? "✓" : "✕"} ${esc(x.p.name || "(không tên)")} · ${esc(x.p.product || "?")} · ${x.rows.length} dòng${x.ok ? "" : " – " + esc(x.err || "thiếu tên/loại dầu")}</div>`).join("");
        $("impGo").disabled = !parsed.some((x) => x.ok);
      } catch (e) { $("impPrev").innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
    });
    $("impGo").addEventListener("click", () => {
      let n = 0;
      (parsed || []).filter((x) => x.ok).forEach(({ p, rows }) => {
        const id = newId();
        const name = S.profiles.some((t) => t.name === p.name) ? p.name + " (nhập)" : p.name;
        S.profiles.push({ id, name, product: p.product, side: p.side || "", sg: p.sg || null, note: p.note || "", rows, tonne: p.tonne || null, source: "import", created: Date.now(), active: true });
        S.cfg[id] = Object.assign({ mode: "sounding", offset: 0, ullageRef: 0 }, p.cfg || {});
        S.inputs[id] = blankInput();
        n++;
      });
      save(); closeSheet(); PRODUCTS.forEach(renderProduct); renderProfiles(); toast(`Đã nhập ${n} két`);
    });
  });
}

// ---------- Trình soát / sửa bảng tra ----------
const EC = [ // cột trong trình sửa: [khoá, nhãn, bắt buộc, có thể âm]
  [0, "Sounding (m)", true, false], [1, "m³", true, false], ["T", "Tấn", false, false],
  [2, "LCG", false, false], [3, "TCG", false, true], [4, "VCG", false, false], [5, "FSM", false, false],
];
let draft = null;
// Hiện đúng 3 số lẻ như bảng in để dễ so với ảnh (giữ nguyên nếu số có nhiều số lẻ hơn)
const str = (v) => (v == null || !isFinite(v) ? "" : Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6 ? Number(v).toFixed(3) : String(v));
function draftFrom(t) {
  return { id: t.id, name: t.name, product: t.product, side: t.side || "", sg: t.sg || "", note: t.note || "", source: t.source,
    rows: t.rows.map((r) => r.map(str)), tonne: t.tonne ? t.tonne.map(str) : null, image: null, scanned: false, checked: true };
}
function draftFromScan(res, image) {
  const m = (res && res.meta) || {};
  return { id: null, name: m.name || "", product: m.product || "", side: m.side || "", sg: m.sg || "", note: "", source: "scan",
    rows: res ? res.rows.map((r) => r.map(str)) : [], tonne: res && res.tonne ? res.tonne.map(str) : null,
    image, scanned: !!res, checked: false, scanNote: res ? null : "noscan", skew: res ? res.skewDeg : 0 };
}
const num = (s) => { const v = parseFloat(String(s).replace(",", ".")); return isFinite(v) ? v : null; };
function draftNumeric() {
  return { rows: draft.rows.map((r) => [0, 1, 2, 3, 4, 5].map((i) => num(r[i]))), tonne: draft.tonne ? draft.tonne.map(num) : null };
}
function draftIssues() {
  const { rows, tonne } = draftNumeric();
  if (!rows.length) return [{ row: -1, col: -1, level: "err", msg: "Bảng chưa có dòng nào" }];
  return OcrParse.validate(rows, tonne, num(draft.sg));
}

function openEditor(d) {
  draft = d;
  const pg = $("editor");
  pg.classList.add("on");
  document.body.classList.add("noscroll");
  $("edTitle").textContent = d.id ? "Sửa bảng tra" : d.source === "scan" ? "Soát bảng vừa quét" : "Nhập bảng tra";
  const webNoScan = d.source === "scan" && d.scanNote === "noscan";
  $("edBody").innerHTML = `
    <div class="card" id="edSum"></div>
    ${webNoScan ? `<div class="card"><h3>Chưa quét được tự động</h3>
      <p class="muted" style="margin-top:0">${isNative() ? "Không đọc được chữ trong ảnh. Thử chụp lại thẳng và rõ hơn, hoặc dán văn bản / nhập tay." : "Quét tự động (ML Kit) chỉ chạy trong app Android. Ở bản xem thử này bạn có thể dùng kết quả quét mẫu, dán văn bản bảng, hoặc nhập tay."}</p>
      <div class="btns">${window.DEMO_OCR ? `<button class="pri half" id="edDemo">Dùng kết quả quét mẫu</button>` : ""}<button class="sec half" id="edPaste">Dán văn bản bảng</button></div></div>` : ""}
    ${d.image ? `<div class="card"><h3>Ảnh gốc <span class="muted" style="font-weight:400">– chạm để phóng to, so từng dòng</span></h3><div class="imgwrap" id="edImgWrap"><img id="edImg" alt="Ảnh bảng tra"></div></div>` : ""}
    <div class="card">
      <h3>Thông tin két</h3>
      <label class="f"><span>Tên két / profile${REQ}</span><input id="edName" type="text" enterkeyhint="next" placeholder="VD: F.O.T (P) – Tàu Minh Khang"></label>
      <div class="lbl" style="margin-top:12px">Loại dầu${REQ}</div>
      <div class="seg full" id="edProd"><button data-v="FO">Dầu FO</button><button data-v="DO">Dầu DO</button></div>
      <div class="lbl">Mạn</div>
      <div class="seg full three" id="edSide"><button data-v="P">Trái (P)</button><button data-v="S">Phải (S)</button><button data-v="C">Giữa</button></div>
      <div class="g2">
        <label class="f"><span>SG của bảng (để đối chiếu cột tấn)</span><input id="edSg" ${NUM} placeholder="VD 0.95"></label>
        <label class="f"><span>Ghi chú (tàu, nguồn bảng…)</span><input id="edNote" type="text" enterkeyhint="done"></label>
      </div>
    </div>
    <div class="card">
      <h3>Bảng tra <span class="muted" style="font-weight:400" id="edCount"></span></h3>
      <div class="tscroll"><table class="edt" id="edTable"></table></div>
      <div class="btns"><button class="sec half" id="edAdd">+ Thêm dòng</button><button class="sec half" id="edSort">Sắp xếp theo sounding</button></div>
      <div class="btns" style="margin-top:8px"><button class="sec half" id="edTonne"></button><button class="sec half" id="edPaste2">Dán văn bản</button></div>
    </div>
    ${d.source === "scan" ? `<label class="chk card"><input type="checkbox" id="edChecked" ${d.checked ? "checked" : ""}><span>Tôi đã so từng dòng trong bảng với ảnh gốc. Số liệu sai sẽ làm tính dầu sai.</span></label>` : ""}
    <div class="btns" style="margin-bottom:24px"><button class="pri" id="edSave2">Lưu profile</button></div>`;
  $("edName").value = d.name; $("edSg").value = d.sg || ""; $("edNote").value = d.note || "";
  const segSet = (id, v) => $(id).querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
  segSet("edProd", d.product); segSet("edSide", d.side);
  $("edProd").querySelectorAll("button").forEach((b) => b.onclick = () => { draft.product = b.dataset.v; segSet("edProd", draft.product); edRefresh(); });
  $("edSide").querySelectorAll("button").forEach((b) => b.onclick = () => { draft.side = draft.side === b.dataset.v ? "" : b.dataset.v; segSet("edSide", draft.side); });
  $("edName").oninput = (e) => { draft.name = e.target.value; edRefresh(); };
  $("edSg").oninput = (e) => { draft.sg = e.target.value; edRefresh(); };
  $("edNote").oninput = (e) => { draft.note = e.target.value; };
  if (d.image) { $("edImg").src = d.image; $("edImgWrap").onclick = () => $("edImgWrap").classList.toggle("zoom"); }
  if ($("edChecked")) $("edChecked").onchange = (e) => { draft.checked = e.target.checked; };
  $("edAdd").onclick = () => { draft.rows.push(["", "", "", "", "", ""]); if (draft.tonne) draft.tonne.push(""); edTable(); const ins = $("edTable").querySelectorAll('tr:last-child input'); if (ins[0]) ins[0].focus(); };
  $("edSort").onclick = () => {
    const idx = draft.rows.map((r, i) => i).sort((a, b) => (num(draft.rows[b][0]) ?? -1e9) - (num(draft.rows[a][0]) ?? -1e9));
    draft.rows = idx.map((i) => draft.rows[i]); if (draft.tonne) draft.tonne = idx.map((i) => draft.tonne[i]); edTable();
  };
  $("edTonne").textContent = d.tonne ? "Bỏ cột tấn" : "+ Cột tấn (đối chiếu)";
  $("edTonne").onclick = () => { draft.tonne = draft.tonne ? null : draft.rows.map(() => ""); openEditorKeep(); };
  const pasteFn = () => openPasteSheet();
  $("edPaste2").onclick = pasteFn;
  if ($("edPaste")) $("edPaste").onclick = pasteFn;
  if ($("edDemo")) $("edDemo").onclick = () => {
    const res = OcrParse.parse(window.DEMO_OCR);
    openEditor(Object.assign(draftFromScan(res, window.DEMO_IMG || draft.image), { demo: true }));
    toast("Đã nạp kết quả quét mẫu từ ảnh F.O.T (S)");
  };
  $("edSave2").onclick = saveDraft;
  edTable();
  $("edBody").scrollTop = 0;
}
function openEditorKeep() { const top = $("edBody").scrollTop; openEditor(draft); $("edBody").scrollTop = top; }
function closeEditor() { $("editor").classList.remove("on"); document.body.classList.remove("noscroll"); draft = null; }

function edTable() {
  const cols = EC.filter(([k]) => k !== "T" || draft.tonne);
  $("edTable").innerHTML = `<thead><tr><th>#</th>${cols.map(([k, l, req]) => `<th>${l}${req ? REQ : ""}</th>`).join("")}<th></th></tr></thead>
    <tbody>${draft.rows.map((r, i) => `<tr data-i="${i}"><td class="rn">${i + 1}</td>${cols.map(([k, , , neg]) => `<td><input data-c="${k}" ${neg ? SNUM : NUM} value="${esc(k === "T" ? draft.tonne[i] : r[k])}"></td>`).join("")}<td><button class="x" data-del="${i}" aria-label="Xoá dòng">✕</button></td></tr>`).join("")}</tbody>`;
  $("edTable").querySelectorAll("input[data-c]").forEach((inp) => inp.addEventListener("input", () => {
    const i = Number(inp.closest("tr").dataset.i), c = inp.dataset.c;
    if (c === "T") draft.tonne[i] = inp.value; else draft.rows[i][Number(c)] = inp.value;
    clearTimeout(edTable.t); edTable.t = setTimeout(edRefresh, 200);
  }));
  $("edTable").querySelectorAll("[data-del]").forEach((b) => b.onclick = () => {
    const i = Number(b.dataset.del); draft.rows.splice(i, 1); if (draft.tonne) draft.tonne.splice(i, 1); edTable();
  });
  edRefresh();
}

function edRefresh() {
  if (!draft) return;
  const iss = draftIssues();
  const errs = iss.filter((x) => x.level === "err"), warns = iss.filter((x) => x.level === "warn");
  $("edCount").textContent = `– ${draft.rows.length} dòng`;
  // tô màu ô có vấn đề
  $("edTable").querySelectorAll("td").forEach((td) => td.classList.remove("err", "warn"));
  $("edTable").querySelectorAll("tr").forEach((tr) => tr.classList.remove("err", "warn"));
  iss.forEach((x) => {
    if (x.row < 0) return;
    const tr = $("edTable").querySelector(`tr[data-i="${x.row}"]`);
    if (!tr) return;
    tr.classList.add(x.level);
    const key = x.col === 1 && /tấn/.test(x.msg) ? null : String(x.col);
    const inp = key != null ? tr.querySelector(`input[data-c="${key}"]`) : null;
    if (inp) inp.parentElement.classList.add(x.level);
    if (/tấn/.test(x.msg)) { const a = tr.querySelector('input[data-c="1"]'), b = tr.querySelector('input[data-c="T"]'); [a, b].forEach((e) => e && e.parentElement.classList.add(x.level)); }
  });
  const missing = [];
  if (!draft.name.trim()) missing.push("tên két");
  if (!draft.product) missing.push("loại dầu");
  const rowLabel = (x) => (x.row >= 0 ? `Dòng ${x.row + 1}${draft.rows[x.row] && draft.rows[x.row][0] !== "" ? ` (${esc(draft.rows[x.row][0])} m)` : ""}: ` : "");
  $("edSum").innerHTML = `
    <div class="sumrow"><span class="pill">${draft.rows.length} dòng</span>
      <span class="pill ${errs.length ? "e" : "g"}">${errs.length ? errs.length + " lỗi" : "Không có lỗi"}</span>
      <span class="pill ${warns.length ? "w" : "g"}">${warns.length} cảnh báo</span>
      ${draft.tonne ? `<span class="pill g">Có cột tấn – đối chiếu chéo</span>` : ""}
      ${draft.demo ? `<span class="pill w">Dữ liệu mẫu</span>` : ""}</div>
    ${draft.source === "scan" && draft.scanned ? `<p class="muted" style="margin:10px 0 0">App đã đọc bảng và tự kiểm tra: sounding & m³ tăng dần, độ mượt đường cong${draft.tonne ? ", cột tấn = m³ × SG" : ""}. Ô tô <b style="color:var(--err)">đỏ</b> là lỗi phải sửa, ô <b style="color:var(--warn)">vàng</b> nên so lại với ảnh.</p>` : ""}
    ${missing.length ? `<div class="msg warn">Cần nhập ${missing.join(" và ")}.</div>` : ""}
    ${iss.slice(0, 12).map((x) => `<button class="iss ${x.level}" data-row="${x.row}">${rowLabel(x)}${esc(x.msg)}</button>`).join("")}
    ${iss.length > 12 ? `<p class="muted">… và ${iss.length - 12} mục khác (xem ô tô màu trong bảng)</p>` : ""}`;
  $("edSum").querySelectorAll(".iss").forEach((b) => b.onclick = () => {
    const tr = $("edTable").querySelector(`tr[data-i="${b.dataset.row}"]`);
    if (tr) { tr.scrollIntoView({ block: "center", behavior: "smooth" }); const i = tr.querySelector("td.err input, td.warn input") || tr.querySelector("input"); setTimeout(() => i && i.focus(), 350); }
  });
  return { errs, warns, missing };
}

function openPasteSheet() {
  openSheet("Dán văn bản bảng tra", `
    <p class="muted">Dán văn bản bảng (mỗi dòng một hàng số, VD copy từ Google Lens, Zalo, Excel). Thứ tự cột: Sounding, m³, (Tấn), LCG, TCG, VCG, FSM – app tự nhận theo số cột.</p>
    <textarea class="code" id="pasteTxt" rows="8" placeholder="9.300 153.749 20.983 -5.882 6.196 0.000"></textarea>
    <div class="btns"><button class="pri" id="pasteGo">Đọc bảng</button></div>`, () => {
    $("pasteGo").onclick = () => {
      const res = OcrParse.parseText($("pasteTxt").value);
      if (!res.rows.length) { toast("Không đọc được dòng số nào"); return; }
      draft.rows = res.rows.map((r) => r.map(str)); draft.tonne = res.tonne ? res.tonne.map(str) : null;
      draft.scanned = true; draft.scanNote = null; if (draft.source !== "scan") draft.source = draft.id ? draft.source : "manual";
      closeSheet(); openEditorKeep(); toast(`Đã đọc ${res.rows.length} dòng`);
    };
  });
}

async function saveDraft() {
  const { errs, missing } = edRefresh();
  if (missing.length) { toast("Cần nhập " + missing.join(" và ")); $("edBody").scrollTop = 0; return; }
  if (errs.length) { toast(`Còn ${errs.length} lỗi trong bảng – sửa các ô tô đỏ trước khi lưu`); $("edBody").scrollTop = 0; return; }
  if (draft.source === "scan" && !draft.checked) { toast("Hãy so bảng với ảnh gốc rồi đánh dấu xác nhận"); $("edChecked").parentElement.scrollIntoView({ block: "center" }); return; }
  const { rows, tonne } = draftNumeric();
  const keep = rows.map((r, i) => i).filter((i) => rows[i][0] != null && rows[i][1] != null);
  const data = { name: draft.name.trim(), product: draft.product, side: draft.side, sg: num(draft.sg), note: draft.note.trim(),
    rows: keep.map((i) => rows[i]), tonne: tonne ? keep.map((i) => tonne[i]) : null };
  let t = draft.id && S.profiles.find((x) => x.id === draft.id);
  const oldProduct = t && t.product;
  if (t) Object.assign(t, data);
  else {
    t = Object.assign({ id: newId(), source: draft.source === "scan" ? "scan" : "manual", created: Date.now(), active: true }, data);
    S.profiles.push(t);
    S.cfg[t.id] = { mode: "sounding", offset: 0, ullageRef: 0 }; S.inputs[t.id] = blankInput();
  }
  if (draft.image && !draft.demo) IDB.put(t.id, await downscale(draft.image, 1400, 0.72).catch(() => draft.image));
  save();
  closeEditor();
  renderProduct(t.product); if (oldProduct && oldProduct !== t.product) renderProduct(oldProduct);
  renderProfiles();
  toast(`Đã lưu ${t.name} – ${t.active ? "đang dùng trong " + PROD[t.product] : "chưa bật dùng"}`);
}

// ---------- Quét ảnh ----------
async function scanFile(file) {
  if (!file) return;
  busy(true, "Đang đọc ảnh…");
  try {
    const raw = await fileToDataUrl(file);
    const img = await downscale(raw, 2200, 0.9);
    let res = null;
    const TR = plugin("TextRecognition"), FS = plugin("Filesystem");
    if (TR && FS) {
      busy(true, "Đang quét số liệu (offline)…");
      const name = `scan-${Date.now()}.jpg`;
      const w = await FS.writeFile({ path: name, data: img.split(",")[1], directory: "CACHE" });
      try { res = OcrParse.parse(await TR.processImage({ path: w.uri })); }
      finally { FS.deleteFile({ path: name, directory: "CACHE" }).catch(() => {}); }
      if (!res.rows.length) res = null;
    }
    busy(false);
    openEditor(draftFromScan(res, img));
    if (res) toast(`Đã quét ${res.rows.length} dòng – hãy soát lại với ảnh`);
  } catch (e) {
    busy(false);
    toast("Lỗi khi quét ảnh: " + (e && e.message ? e.message : e));
  }
}

function initProfilesUi() {
  $("btnScanCam").onclick = () => $("fileCam").click();
  $("btnScanPick").onclick = () => $("filePick").click();
  ["fileCam", "filePick"].forEach((id) => $(id).addEventListener("change", (e) => { const fl = e.target.files[0]; e.target.value = ""; scanFile(fl); }));
  $("btnManual").onclick = () => openEditor({ id: null, name: "", product: "", side: "", sg: "", note: "", source: "manual", rows: [["", "", "", "", "", ""], ["", "", "", "", "", ""], ["", "", "", "", "", ""]], tonne: null, image: null, checked: true });
  $("btnImport").onclick = showImport;
  $("btnExportAll").onclick = () => (S.profiles.length ? showExport(S.profiles) : toast("Chưa có két nào"));
  $("edClose").onclick = closeEditor;
  $("edSave").onclick = saveDraft;
  renderProfiles();
}
