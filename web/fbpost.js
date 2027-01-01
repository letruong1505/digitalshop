/* Soạn bài đăng Facebook: phần mềm làm sẵn ảnh (1080×1080) và nội dung bài cho món/hàng mới hoặc khuyến mãi.
   Chủ quán bấm "Sao chép và mở Facebook" rồi tự dán lên fanpage. Không kết nối tài khoản Facebook, không tự đăng. */
"use strict";
const FB_FNB = /FnB/i.test(document.title);
const FB_APPNAME = FB_FNB ? "Digital FnB" : "Digital Shop";
const FB_STYLES = [
  { name: "Xanh lá", bg: "#0D6B42", bg2: "#0A4F31", ink: "#FFFFFF", acc: "#F4C531", accInk: "#1B1B1B", muted: "rgba(255,255,255,.80)", price: "#F4C531" },
  { name: "Tối ấm", bg: "#221B15", bg2: "#3A2A1C", ink: "#FFF4E6", acc: "#F28C28", accInk: "#1E1A16", muted: "rgba(255,244,230,.74)", price: "#F6A04D" },
  { name: "Kem đỏ", bg: "#FFF6E9", bg2: "#F9E2C2", ink: "#3A1F12", acc: "#D7263D", accInk: "#FFFFFF", muted: "rgba(58,31,18,.72)", price: "#C81F35" },
];
const FBP = { d: null, st: +store.get("fbStyle", FB_FNB ? 1 : 0) || 0, photo: null, back: null, t: 0 };

/* ---------- chữ ---------- */
const fbTag = s => {
  const w = norm(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  return w.length ? "#" + w.map(x => x[0].toUpperCase() + x.slice(1)).join("") : "";
};
const fbSlug = s => norm(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "bai-dang";
const fbPct = v => String(Math.round((+v || 0) * 10) / 10).replace(".", ",");
const fbOff = (kind, value) => kind === "amt" ? "-" + fmt(value) + "đ" : "-" + fbPct(value) + "%";
const fbOffWord = (kind, value) => kind === "amt" ? "giảm " + money(value) : "giảm " + fbPct(value) + "%";
function fbNewPrice(price, kind, value) {
  const n = kind === "amt" ? price - (+value || 0) : price * (1 - (+value || 0) / 100);
  return Math.max(0, Math.round(n / 100) * 100);
}
const FB_DAY = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
function fbWhen(p) {
  const w = [];
  if (p.days && p.days.length && p.days.length < 7) {
    const ds = [...new Set(p.days)].map(d => (d + 6) % 7).sort((a, b) => a - b), runs = []; // thứ 2 đứng đầu tuần
    ds.forEach(d => { const r = runs[runs.length - 1]; if (r && d === r[1] + 1) r[1] = d; else runs.push([d, d]); });
    const nm = k => FB_DAY[(k + 1) % 7];
    w.push(runs.map(([a, b]) => b - a >= 2 ? nm(a) + " – " + nm(b) : a === b ? nm(a) : nm(a) + ", " + nm(b)).join(", "));
  }
  if (p.tStart && p.tEnd) w.push(p.tStart + " – " + p.tEnd);
  if (p.from && p.to) w.push("từ " + dm(p.from) + " đến hết " + dm(p.to));
  else if (p.from) w.push("từ " + dm(p.from));
  else if (p.to) w.push("đến hết " + dm(p.to));
  return w.join(" · ");
}
const fbScope = (scope, target) => scope === "product" ? ((S.products.get(target) || {}).name || "") : scope === "group" ? "nhóm " + target : (FB_FNB ? "toàn bộ thực đơn" : "toàn bộ mặt hàng");

/* ---------- dữ liệu bài đăng từ món/hàng, khuyến mãi, chiến dịch, combo ---------- */
function fbFromProduct(p) {
  return { kind: "item", label: FB_FNB ? "Món mới" : "Hàng mới về", title: p.name, price: money(p.price), old: "", badge: "", when: "", lines: [], group: p.group || "", prod: p };
}
function fbFromPromo(p) {
  const prod = p.scope === "product" ? S.products.get(p.target) : null;
  const d = { kind: "promo", label: "Khuyến mãi", title: p.name || "Khuyến mãi", price: "", old: "", badge: fbOff(p.kind, p.value), when: fbWhen(p), lines: [], group: p.scope === "group" ? p.target : "", prod };
  if (prod) { d.price = money(fbNewPrice(prod.price, p.kind, p.value)); d.old = money(prod.price); d.lines.push(prod.name + " " + fbOffWord(p.kind, p.value) + ", còn " + d.price); }
  else { d.price = fbOffWord(p.kind, p.value).replace(/^g/, "G") + " " + fbScope(p.scope, p.target); d.lines.push(d.price); }
  if (p.minTier) { const t = tiersNow()[p.minTier - 1]; if (t) d.lines.push("Dành cho khách hạng " + t.name + " trở lên"); }
  return d;
}
function fbFromCampaign(c) {
  const ls = (c.lines || []).filter(l => l.target);
  const one = ls.length === 1 && ls[0].scope === "product" ? S.products.get(ls[0].target) : null;
  const d = { kind: "promo", label: "Khuyến mãi", title: c.name || "Chương trình giảm giá", price: "", old: "", badge: "", when: c.from || c.to ? fbWhen({ from: c.from, to: c.to }) : "", lines: [], group: "", prod: one };
  ls.forEach(l => {
    const pr = l.scope === "product" ? S.products.get(l.target) : null;
    if (l.scope === "product" && !pr) return;
    d.lines.push(l.scope === "product" ? pr.name + " " + fbOffWord(l.kind, l.value) + ", còn " + money(fbNewPrice(pr.price, l.kind, l.value)) : fbOffWord(l.kind, l.value).replace(/^g/, "G") + " " + fbScope("group", l.target));
  });
  const pcts = ls.filter(l => l.kind !== "amt").map(l => +l.value || 0);
  if (one) { const l = ls[0]; d.price = money(fbNewPrice(one.price, l.kind, l.value)); d.old = money(one.price); d.badge = fbOff(l.kind, l.value); }
  else if (ls.length) {
    const names = ls.map(l => l.scope === "product" ? (S.products.get(l.target) || {}).name : "nhóm " + l.target).filter(Boolean);
    const who = names.length > 3 ? names.slice(0, 3).join(", ") + " và nhiều " + (FB_FNB ? "món" : "mặt hàng") + " khác" : names.join(", ");
    if (pcts.length) { const mx = Math.max(...pcts); d.badge = "-" + fbPct(mx) + "%"; d.price = (pcts.length > 1 && pcts.some(x => x !== mx) ? "Giảm đến " : "Giảm ") + fbPct(mx) + "% " + who; }
    else d.price = "Giảm " + money(Math.max(...ls.map(l => +l.value || 0))) + " " + who;
  }
  if (ls.length === 1 && ls[0].scope === "group") d.group = ls[0].target;
  return d;
}
function fbFromCombo(c, name) {
  return { kind: "promo", label: "Combo tiết kiệm", title: name, price: money(c.price), old: money(c.retail), badge: c.retail > c.price ? "-" + fmt(c.retail - c.price) + "đ" : "", when: "", lines: c.items.map((it, j) => fq(it.qty) + " × " + c.names[j]), group: "Combo", prod: null };
}

function fbCaption(d) {
  const st = S.settings || {}, shop = st.shopName || "";
  const L = [];
  if (d.kind === "item") {
    L.push("🆕 " + (d.label || "Mới") + ": " + d.title);
    L.push(FB_FNB ? "Mời cả nhà ghé thử món mới tại " + (shop || "quán") + "!" : "Đã có hàng tại " + (shop || "cửa hàng") + ", mời anh chị ghé mua!");
    if (d.price) L.push("💰 Giá: " + d.price + (d.old ? " (giá cũ " + d.old + ")" : ""));
  } else {
    L.push("🔥 " + (d.label ? d.label.toUpperCase() + ": " : "") + d.title);
    d.lines.forEach(x => L.push("• " + x));
    if (d.kind === "promo" && d.old && d.price && !d.lines.length) L.push("💰 Chỉ " + d.price + " (giá thường " + d.old + ")");
    if (d.when) L.push("⏰ Thời gian: " + d.when);
    L.push(FB_FNB ? "Rủ bạn bè ghé quán ngay nhé!" : "Nhanh tay ghé mua kẻo lỡ!");
  }
  L.push("");
  if (st.addr) L.push("📍 " + st.addr);
  if (st.phone) L.push("📞 Gọi / Zalo: " + st.phone);
  const tags = [fbTag(shop), d.kind === "item" ? (FB_FNB ? "#MonMoi" : "#HangMoiVe") : "#KhuyenMai", d.group ? fbTag(d.group) : "", FB_FNB ? "#AnUong" : ""].filter((x, i, a) => x && a.indexOf(x) === i);
  if (tags.length) { if (L[L.length - 1] !== "") L.push(""); L.push(tags.join(" ")); }
  while (L.length && L[L.length - 1] === "") L.pop();
  return L.join("\n");
}

/* ---------- ảnh ---------- */
async function fbLoadImg(src) {
  if (!src) return null;
  let url = src, tmp = "";
  if (!/^data:|^blob:/.test(src)) { // tải về dạng blob để canvas không bị khóa khi ảnh nằm ở máy chủ khác nguồn (điện thoại)
    const r = await fetch(src, { credentials: APP ? "omit" : "same-origin" }); if (!r.ok) return null;
    tmp = url = URL.createObjectURL(await r.blob());
  }
  try { return await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("img")); i.src = url; }); }
  catch (e) { return null; } finally { if (tmp) setTimeout(() => URL.revokeObjectURL(tmp), 2000); }
}
async function fbFileImg(file, max = 1080) {
  const im = await fbLoadImg(URL.createObjectURL(file)); if (!im) throw new Error("Không đọc được ảnh " + (file.name || ""));
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
  return fbLoadImg(c.toDataURL("image/jpeg", 0.9));
}
function fbWrap(g, text, maxW, maxLines) {
  const words = String(text || "").trim().split(/\s+/).filter(Boolean), out = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? cur + " " + w : w;
    if (g.measureText(t).width <= maxW || !cur) cur = t; else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length > maxLines) { out.length = maxLines; let l = out[maxLines - 1]; while (l && g.measureText(l + "…").width > maxW) l = l.slice(0, -1); out[maxLines - 1] = l.trimEnd() + "…"; }
  return out.map(l => { while (g.measureText(l).width > maxW && l.length > 1) l = l.slice(0, -2) + "…"; return l; });
}
function fbRound(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const FB_F = "BVP, 'Segoe UI', Roboto, Arial, sans-serif";
async function fbFonts() {
  if (!document.fonts || !document.fonts.load) return;
  try { await Promise.all(["800 60px", "700 40px", "600 34px", "500 30px"].map(f => document.fonts.load(f + " BVP", "Ấ Đ đ ơ ư ₫ 0"))); } catch (e) {}
}
function fbDraw(cv) {
  const d = FBP.d, s = FB_STYLES[FBP.st] || FB_STYLES[0], st = S.settings || {}, W = 1080, H = 1080;
  const g = cv.getContext("2d");
  const grd = g.createLinearGradient(0, 0, W, H); grd.addColorStop(0, s.bg); grd.addColorStop(1, s.bg2);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = 0.13; g.fillStyle = s.acc;
  g.beginPath(); g.arc(W - 40, 60, 230, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(60, H - 40, 190, 0, Math.PI * 2); g.fill(); g.restore();
  g.textBaseline = "alphabetic";
  // tên quán + nhãn nổi bật
  const label = (d.label || "").toUpperCase();
  g.font = "800 34px " + FB_F; const lw = label ? Math.min(460, g.measureText(label).width + 56) : 0;
  g.font = "700 40px " + FB_F; g.fillStyle = s.ink; g.textAlign = "left";
  g.fillText(fbWrap(g, st.shopName || FB_APPNAME, W - 140 - lw - 30, 1)[0] || "", 70, 104);
  if (label) {
    g.fillStyle = s.acc; fbRound(g, W - 70 - lw, 56, lw, 66, 33); g.fill();
    g.font = "800 34px " + FB_F; g.fillStyle = s.accInk; g.textAlign = "center";
    g.fillText(fbWrap(g, label, lw - 40, 1)[0], W - 70 - lw / 2, 101);
  }
  // ảnh hoặc ô ưu đãi lớn
  let y = 160;
  const ph = FBP.photo;
  if (ph) {
    const bx = 150, bw = W - 300, bh = 520;
    g.save(); g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = "#fff"; fbRound(g, bx, y, bw, bh, 40); g.fill(); g.restore();
    g.save(); fbRound(g, bx, y, bw, bh, 40); g.clip();
    const k = Math.max(bw / ph.naturalWidth, bh / ph.naturalHeight), iw = ph.naturalWidth * k, ih = ph.naturalHeight * k;
    g.drawImage(ph, bx + (bw - iw) / 2, y + (bh - ih) / 2, iw, ih); g.restore();
    if (d.badge) {
      g.save(); g.translate(bx + bw - 128, y + 128); g.rotate(-0.14);
      g.fillStyle = s.acc; g.beginPath(); g.arc(0, 0, 112, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 8; g.stroke();
      g.fillStyle = s.accInk; g.textAlign = "center"; g.textBaseline = "middle";
      let fs = 64; g.font = `800 ${fs}px ${FB_F}`; while (g.measureText(d.badge).width > 180 && fs > 30) { fs -= 4; g.font = `800 ${fs}px ${FB_F}`; }
      g.fillText(d.badge, 0, 4); g.restore(); g.textBaseline = "alphabetic";
    }
    y += bh + 84;
  } else {
    const big = d.badge || d.price || label;
    g.save(); g.fillStyle = s.acc; g.beginPath(); g.arc(W / 2, 372, 200, 0, Math.PI * 2); g.fill();
    g.strokeStyle = s.ink; g.globalAlpha = 0.25; g.lineWidth = 6; g.setLineDash([14, 14]); g.beginPath(); g.arc(W / 2, 372, 228, 0, Math.PI * 2); g.stroke(); g.restore();
    g.fillStyle = s.accInk; g.textAlign = "center"; g.textBaseline = "middle";
    let fs = 120; g.font = `800 ${fs}px ${FB_F}`; while (g.measureText(big).width > 340 && fs > 40) { fs -= 6; g.font = `800 ${fs}px ${FB_F}`; }
    g.fillText(big, W / 2, 378); g.textBaseline = "alphabetic";
    y = 680;
  }
  // tiêu đề
  g.textAlign = "center"; g.fillStyle = s.ink;
  const tfs = ph ? 60 : 66; g.font = `800 ${tfs}px ${FB_F}`;
  const tl = fbWrap(g, d.title, W - 140, ph ? 1 : 2);
  tl.forEach(l => { g.fillText(l, W / 2, y); y += tfs + 12; });
  // giá / ưu đãi (khi đã có ô ưu đãi lớn mà không có giá cũ thì không lặp lại)
  const showPrice = d.price && (ph || d.old || (d.badge && d.price !== d.badge));
  if (showPrice && !d.old && g.measureText && (g.font = `800 76px ${FB_F}`, g.measureText(d.price).width > W - 140)) {
    let fs = 64, pl; // ưu đãi dài: thu nhỏ chữ, xuống tối đa 2 dòng
    for (;;) { g.font = `800 ${fs}px ${FB_F}`; pl = fbWrap(g, d.price, W - 140, 2); if (fs <= 40 || pl.join(" ").length >= d.price.length) break; fs -= 4; }
    y += fs * 0.3; g.fillStyle = s.price; g.textAlign = "center";
    pl.forEach(l => { g.fillText(l, W / 2, y); y += fs + 10; }); y += 6;
  } else if (showPrice) {
    y += 14;
    g.font = `800 76px ${FB_F}`; const pw = g.measureText(d.price).width;
    g.font = `600 44px ${FB_F}`; const ow = d.old ? g.measureText(d.old).width + 36 : 0;
    let x = W / 2 - (pw + ow) / 2; g.textAlign = "left";
    g.fillStyle = s.price; g.font = `800 76px ${FB_F}`; g.fillText(d.price, x, y);
    if (d.old) {
      x += pw + 36; g.fillStyle = s.muted; g.font = `600 44px ${FB_F}`; g.fillText(d.old, x, y - 4);
      g.strokeStyle = s.muted; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 4, y - 18); g.lineTo(x + ow - 32, y - 18); g.stroke();
    }
    g.textAlign = "center"; y += 64;
  } else y += 6;
  if (d.when) { g.fillStyle = s.ink; g.font = `600 36px ${FB_F}`; fbWrap(g, d.when, W - 160, 2).forEach(l => { g.fillText(l, W / 2, y); y += 46; }); }
  // chân: địa chỉ, điện thoại
  const foot = [st.addr, st.phone ? "ĐT/Zalo " + st.phone : ""].filter(Boolean).join("  ·  ");
  if (foot) {
    g.fillStyle = s.muted; g.font = `500 30px ${FB_F}`;
    const fl = fbWrap(g, foot, W - 140, 2); let fy = H - 44 - (fl.length - 1) * 40;
    fl.forEach(l => { g.fillText(l, W / 2, fy); fy += 40; });
  }
}
async function fbRender() {
  const cv = $("#fbCanvas"); if (!cv || !FBP.d) return;
  await fbFonts(); fbDraw(cv);
}
const fbB64 = () => { const cv = $("#fbCanvas"); return cv ? cv.toDataURL("image/jpeg", 0.92) : ""; };
const fbFile = () => "bai-dang-" + fbSlug(FBP.d.title) + ".jpg";

/* ---------- khung soạn ---------- */
const FB_HOSTS = ["facebook.com", "fb.com", "fb.me"];
function fbPageUrl(v) {
  v = String(v || "").trim(); if (!v) return "";
  if (!/^https?:\/\//i.test(v)) v = "https://" + v;
  try { const u = new URL(v); const h = u.hostname.toLowerCase(); if (u.protocol !== "https:" && u.protocol !== "http:") return null; if (!FB_HOSTS.some(x => h === x || h.endsWith("." + x))) return null; u.protocol = "https:"; return u.href; } catch (e) { return null; }
}
const fbNative = k => APP && window.DSUpdater && typeof window.DSUpdater[k] === "function";
function fbOpen(d, back) {
  FBP.d = Object.assign({ lines: [] }, d); FBP.back = back || null; FBP.photo = null;
  FBP.d.text = fbCaption(FBP.d);
  const canCopyImg = !APP && navigator.clipboard && navigator.clipboard.write && window.ClipboardItem;
  openSheet(`<div class="sheet-h"><h2>Bài đăng Facebook</h2><button class="x" data-act="close" aria-label="Đóng">×</button></div>
  <div class="fbp">
    <div class="fbp-prev stack">
      <canvas id="fbCanvas" width="1080" height="1080" aria-label="Ảnh bài đăng"></canvas>
      <div class="chips" role="group" aria-label="Kiểu ảnh">${FB_STYLES.map((s, i) => `<button type="button" class="chip" data-act="fbStyle" data-i="${i}" aria-pressed="${i === FBP.st}"><span class="fbdot" style="background:${s.bg};border-color:${s.acc}"></span>${esc(s.name)}</button>`).join("")}</div>
      <div class="row"><button type="button" class="btn sm" data-act="fbPhoto">Chọn ảnh khác</button><button type="button" class="btn sm" data-act="fbPhotoDel" id="fbPhotoDel" hidden>Bỏ ảnh</button><input type="file" id="fbPhotoFile" accept="image/*" hidden></div>
      <div class="ps">Ảnh chọn ở đây chỉ dùng cho bài đăng, không đổi ảnh của ${FB_FNB ? "món" : "mặt hàng"}. Ảnh chụp rõ, sáng sẽ đẹp hơn.</div>
    </div>
    <div class="fbp-form stack">
      <div class="grid2">
        <div class="field"><label for="fb-label">Chữ nổi bật</label><input id="fb-label" class="in" data-in="fbf" data-f="label" value="${esc(FBP.d.label)}" maxlength="24"></div>
        <div class="field"><label for="fb-badge">Nhãn giảm giá trên ảnh</label><input id="fb-badge" class="in" data-in="fbf" data-f="badge" value="${esc(FBP.d.badge)}" placeholder="vd -20%" maxlength="12"></div>
        <div class="field full"><label for="fb-title">Tiêu đề trên ảnh</label><input id="fb-title" class="in" data-in="fbf" data-f="title" value="${esc(FBP.d.title)}" maxlength="70"></div>
        <div class="field"><label for="fb-price">Giá / mức ưu đãi</label><input id="fb-price" class="in" data-in="fbf" data-f="price" value="${esc(FBP.d.price)}"></div>
        <div class="field"><label for="fb-old">Giá cũ (gạch ngang)</label><input id="fb-old" class="in" data-in="fbf" data-f="old" value="${esc(FBP.d.old)}"></div>
        <div class="field full"><label for="fb-when">Thời gian</label><input id="fb-when" class="in" data-in="fbf" data-f="when" value="${esc(FBP.d.when)}" placeholder="vd Thứ 7, Chủ nhật · 18:00 – 22:00"></div>
      </div>
      <div class="field"><div class="row"><label for="fb-text" class="grow">Nội dung bài đăng</label><button type="button" class="btn sm ghost" data-act="fbReText">Viết lại</button></div><textarea id="fb-text" class="in" rows="9" data-in="fbt">${esc(FBP.d.text)}</textarea></div>
      <div class="field"><label for="fb-page">Link fanpage của quán (không bắt buộc)</label><input id="fb-page" class="in" data-in="fbpg" value="${esc(store.get("fbPage", ""))}" placeholder="vd facebook.com/tenquan" inputmode="url"><span class="hint">Lưu trên máy này. Để trống thì mở trang chủ Facebook.</span></div>
      <div class="row" style="flex-wrap:wrap"><button type="button" class="btn pri" data-act="fbGo">Sao chép và mở Facebook</button><button type="button" class="btn" data-act="fbCopy">Sao chép nội dung</button>${canCopyImg ? `<button type="button" class="btn" data-act="fbCopyImg">Sao chép ảnh</button>` : ""}<button type="button" class="btn" data-act="fbSave">Lưu ảnh</button></div>
      <ol class="fbp-help ps">${APP ? `<li>Bấm <b>Sao chép và mở Facebook</b>: nội dung đã chép sẵn, điện thoại hỏi gửi ảnh vào ứng dụng nào.</li><li>Chọn <b>Facebook</b> hoặc <b>Meta Business Suite</b>, chọn đăng lên trang của quán.</li><li>Nhấn giữ ô viết bài, chọn <b>Dán</b>, rồi bấm <b>Đăng</b>.</li>`
        : `<li>Bấm <b>Sao chép và mở Facebook</b>: nội dung đã chép, ảnh lưu vào thư mục <b>Tải về</b> (Downloads).</li><li>Trên fanpage, bấm <b>Tạo bài viết</b>, dán nội dung (Ctrl+V).</li><li>Bấm <b>Ảnh/video</b>, chọn file <b id="fbFileName">${esc(fbFile())}</b>${canCopyImg ? " (hoặc bấm Sao chép ảnh rồi Ctrl+V vào ô viết bài)" : ""}, rồi bấm <b>Đăng</b>.</li>`}</ol>
      ${back ? `<div class="row"><button type="button" class="btn ghost" data-act="fbBack">← Quay lại</button></div>` : ""}
    </div>
  </div>`, { wide: true });
  $("#sheetCard").scrollTop = 0;
  fbRender();
  const p = d.prod, my = FBP.d;
  if (p && p.img) fbLoadImg(imgUrl(p)).then(im => { if (im && FBP.d === my && !FBP.photo) { FBP.photo = im; const b = $("#fbPhotoDel"); if (b) b.hidden = false; fbRender(); } }).catch(() => {});
}
ON_INPUT.fbf = el => { FBP.d[el.dataset.f] = el.value; if (el.dataset.f === "title") { const n = $("#fbFileName"); if (n) n.textContent = fbFile(); } clearTimeout(FBP.t); FBP.t = setTimeout(fbRender, 120); };
ON_INPUT.fbt = el => { FBP.d.text = el.value; };
ON_CHANGE.fbpg = el => { const u = fbPageUrl(el.value); if (u === null) return toast("Link fanpage phải là địa chỉ facebook.com", true); store.set("fbPage", u); if (u) el.value = u; };
ACT.fbStyle = b => { FBP.st = +b.dataset.i; store.set("fbStyle", FBP.st); $$('[data-act="fbStyle"]').forEach(x => x.setAttribute("aria-pressed", String(x === b))); fbRender(); };
ACT.fbPhoto = () => { const i = $("#fbPhotoFile"); if (i) i.click(); };
ON_CHANGE.fbPhotoFile = async el => {
  const f = el.files && el.files[0]; el.value = ""; if (!f) return;
  try { FBP.photo = await fbFileImg(f); $("#fbPhotoDel").hidden = false; fbRender(); } catch (e) { toast(e.message, true); }
};
ACT.fbPhotoDel = () => { FBP.photo = null; $("#fbPhotoDel").hidden = true; fbRender(); };
ACT.fbReText = () => { FBP.d.text = fbCaption(FBP.d); $("#fb-text").value = FBP.d.text; };
ACT.fbBack = () => { const f = FBP.back; FBP.back = null; if (f) f(); else closeSheet(); };
const fbText = () => { const t = $("#fb-text"); return t ? t.value : FBP.d.text; };
async function fbCopyTextOnly() {
  try { await navigator.clipboard.writeText(fbText()); return true; } catch (e) { return false; }
}
ACT.fbCopy = () => copyText(fbText(), "Đã sao chép nội dung, dán vào ô viết bài trên Facebook");
ACT.fbCopyImg = async () => {
  await fbRender();
  $("#fbCanvas").toBlob(async bl => {
    try { await navigator.clipboard.write([new ClipboardItem({ "image/png": bl })]); toast("Đã sao chép ảnh, bấm Ctrl+V trong ô viết bài để dán ảnh"); }
    catch (e) { toast("Máy này không cho sao chép ảnh, hãy bấm Lưu ảnh", true); }
  }, "image/png");
};
function fbDownload() {
  const a = document.createElement("a"); a.href = fbB64(); a.download = fbFile(); document.body.appendChild(a); a.click(); a.remove();
}
ACT.fbSave = async () => {
  await fbRender();
  if (fbNative("fbSave")) { window.DSUpdater.fbSave(fbB64().split(",")[1], fbFile()); return; }
  fbDownload(); toast("Đã lưu ảnh " + fbFile() + " vào thư mục Tải về");
};
ACT.fbGo = async () => {
  await fbRender();
  const u = fbPageUrl($("#fb-page") ? $("#fb-page").value : store.get("fbPage", ""));
  if (u === null) return toast("Link fanpage phải là địa chỉ facebook.com", true);
  if (u !== store.get("fbPage", "")) store.set("fbPage", u);
  if (fbNative("fbShare")) { window.DSUpdater.fbShare(fbB64().split(",")[1], fbText(), fbFile()); return; }
  const ok = await fbCopyTextOnly();
  if (!APP) fbDownload();
  const url = u || "https://www.facebook.com/";
  if (fbNative("fbOpen")) window.DSUpdater.fbOpen(url); else window.open(url, "_blank", "noopener");
  if (ok) toast(APP ? "Đã sao chép nội dung, dán vào ô viết bài trên Facebook" : "Đã sao chép nội dung và lưu ảnh " + fbFile() + " vào Tải về");
  else copyText(fbText(), "Đã sao chép nội dung");
};
window.dsFbState = (st, m) => {
  if (st === "saved") toast(m || "Đã lưu ảnh vào máy");
  else if (st === "shared") toast("Đã sao chép nội dung. Chọn Facebook, rồi nhấn giữ ô viết bài và chọn Dán");
  else if (st === "nosave") { toast("Máy này chưa lưu ảnh trực tiếp được, hãy chọn Lưu trong bảng chia sẻ"); if (fbNative("fbShare")) window.DSUpdater.fbShare(fbB64().split(",")[1], fbText(), fbFile()); }
  else toast(m || "Không thực hiện được", true);
};

/* ---------- nút gọi từ các màn hình ---------- */
ACT.fbProduct = b => { const p = S.products.get(b.dataset.id); if (!p) return toast("Lưu " + (FB_FNB ? "món" : "mặt hàng") + " trước khi soạn bài", true); const keep = S.pf; fbOpen(fbFromProduct(p), keep ? () => { S.pf = keep; renderProductForm(); } : null); };
ACT.fbPromo = (b, e) => { if (e && e.stopPropagation) e.stopPropagation(); const p = (S.settings.promos || [])[+b.dataset.i]; if (p) fbOpen(fbFromPromo(p)); };
ACT.fbCamp = (b, e) => { if (e && e.stopPropagation) e.stopPropagation(); const c = (S.settings.campaigns || [])[+b.dataset.i]; if (c) fbOpen(fbFromCampaign(c)); };
ACT.fbCombo = b => { const c = cbGet(b); if (c) fbOpen(fbFromCombo(c, comboName(c))); };
