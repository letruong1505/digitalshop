// Nam Linh Group - mua bản quyền online (Digital Shop / Digital FnB)
// Luồng: khách chọn gói -> /api/order tạo đơn + mã QR -> khách chuyển khoản -> SePay gọi /sepay
// -> Worker ký mã kích hoạt (cùng định dạng công cụ CapBanQuyen) -> trang mua / phần mềm nhận mã.
import { BUY_PAGE, ADMIN_PAGE } from "./pages.js";

const PRODUCTS = { shop: "Digital Shop", fnb: "Digital FnB" };
// Ưu đãi khi mua gói vĩnh viễn: khách chọn 1 trong 2: giảm tiền (discount) hoặc tặng máy in nhiệt (mã "pos" giữ nguyên để khỏi lệch dữ liệu cũ, giữ nguyên giá).
const PERK = { shop: { plan: "life", discount: 500000 }, fnb: { plan: "life", discount: 500000 } };
const perkOf = (product, plan) => (PERK[product] && PERK[product].plan === plan ? PERK[product] : null);
// Giá gốc sau khi áp ưu đãi đã chọn (chưa tính mã đối tác). Không gửi perk thì mặc định chọn giảm tiền.
function perkBase(product, plan, perk, list) {
  const pk = perkOf(product, plan);
  if (!pk) return { base: list, perk: "" };
  const c = perk === "pos" ? "pos" : "discount";
  return { base: c === "discount" ? list - pk.discount : list, perk: c };
}
const PLANS = { "1y": { label: "1 năm", years: 1 }, "2y": { label: "2 năm", years: 2 }, life: { label: "Vĩnh viễn", years: 0 } };
const CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const CODE_RE = /NLBQ[2-9A-HJ-NP-Z]{6}/g;

const json = (o, status = 200) => new Response(JSON.stringify(o), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});
const html = (s) => new Response(s, {
  headers: {
    "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
    "x-content-type-options": "nosniff", "referrer-policy": "no-referrer",
    "content-security-policy": "default-src 'self'; img-src 'self' https://qr.sepay.vn data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'",
  },
});
const fail = (msg, status = 400) => json({ error: msg }, status);

// ---------- tiện ích ----------
const enc = new TextEncoder();
const b64u = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
async function sha256hex(s) { return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)))); }
function randFrom(alphabet, n) {
  const a = crypto.getRandomValues(new Uint8Array(n));
  return [...a].map((x) => alphabet[x % alphabet.length]).join("");
}
function same(a, b) { // so sánh thời gian không đổi
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
const vnToday = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
function addYears(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y + n, m - 1, d));
  if (t.getUTCMonth() !== (m - 1 + 12) % 12) t.setUTCDate(0); // 29/02 -> 28/02
  return t.toISOString().slice(0, 10);
}
function normMachine(s) { // giống công cụ cấp mã: khách gõ tay nhầm 0/O, 1/I, 8/B
  s = String(s || "").toUpperCase().replace(/[-\s]/g, "");
  return s.replace(/0/g, "O").replace(/1/g, "I").replace(/8/g, "B");
}
const fmtMachine = (m) => `${m.slice(0, 4)}-${m.slice(4, 8)}-${m.slice(8, 12)}-${m.slice(12, 16)}`;
const clean = (s, max) => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function prices(env) {
  try { return JSON.parse(env.PRICES); } catch { return {}; }
}
function bankInfo(env) {
  return { acc: env.BANK_ACC, name: env.BANK_NAME, bank: env.BANK_LABEL || "", contact: env.CONTACT || "" };
}
function qrUrl(env, amount, code) {
  const q = new URLSearchParams({ acc: env.BANK_ACC, bank: env.BANK_QR || "MBBank", amount: String(amount), des: code, template: "compact" });
  return "https://qr.sepay.vn/img?" + q;
}

// ---------- ký mã kích hoạt (cùng định dạng DS1 của phần mềm) ----------
let keyCache = null;
async function signKey(env) {
  if (keyCache && keyCache.seed === env.LICENSE_SEED) return keyCache.key;
  const raw = String(env.LICENSE_SEED || "").replace(/^﻿/, "").trim();
  if (!raw) throw new Error("Chưa đặt LICENSE_SEED");
  const seed = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
  if (seed.length !== 32) throw new Error("LICENSE_SEED không phải khóa 32 byte");
  const pkcs8 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20, ...seed]);
  const key = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
  keyCache = { seed: env.LICENSE_SEED, key };
  return key;
}
async function publicKeyB64(env) {
  const jwk = await crypto.subtle.exportKey("jwk", await signKey(env));
  const x = jwk.x.replace(/-/g, "+").replace(/_/g, "/");
  return x + "=".repeat((4 - (x.length % 4)) % 4);
}

const b64uDec = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0));

// Ký lại các mã đã cấp bằng khóa hiện tại (dùng khi trước đó Worker từng ký bằng khóa sai).
// Giữ nguyên nội dung mã (số bản quyền, máy, hạn), chỉ ký lại; mã nào đã đúng chữ ký thì bỏ qua.
async function resignAll(env) {
  const priv = await signKey(env);
  const jwk = await crypto.subtle.exportKey("jwk", priv);
  const pub = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x: jwk.x }, { name: "Ed25519" }, false, ["verify"]);
  const rows = await env.DB.prepare("SELECT code,license_key FROM orders WHERE status='paid' AND license_key IS NOT NULL").all();
  let fixed = 0, ok = 0, bad = 0;
  for (const r of rows.results) {
    const parts = String(r.license_key).split(".");
    if (parts.length !== 3 || parts[0] !== "DS1") { bad++; continue; }
    const payload = b64uDec(parts[1]);
    if (await crypto.subtle.verify("Ed25519", pub, b64uDec(parts[2]), payload)) { ok++; continue; }
    const sig = new Uint8Array(await crypto.subtle.sign("Ed25519", priv, payload));
    await env.DB.prepare("UPDATE orders SET license_key=?1 WHERE code=?2").bind("DS1." + parts[1] + "." + b64u(sig), r.code).run();
    fixed++;
  }
  return { fixed, ok, bad };
}

// Tạo mã cho đơn: gia hạn trước hạn thì cộng dồn từ ngày hết hạn cũ.
async function makeLicense(env, order) {
  const today = vnToday();
  let exp = "";
  const years = PLANS[order.plan].years;
  if (years > 0) {
    let base = today;
    const prev = await env.DB.prepare(
      "SELECT MAX(exp) AS e FROM orders WHERE product=?1 AND machine=?2 AND status='paid' AND exp<>'' AND exp>=?3"
    ).bind(order.product, order.machine, today).first();
    if (prev && prev.e) base = prev.e;
    exp = addYears(base, years);
  }
  const lic = { v: 1, id: `NL-${today.slice(2).replace(/-/g, "")}-${randFrom("ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", 4)}`, m: fmtMachine(order.machine), shop: order.shop };
  if (order.mst) lic.mst = order.mst;
  if (order.product === "fnb") lic.prod = "fnb"; // Digital FnB chỉ nhận mã có prod="fnb"
  lic.plan = env.PLAN === "co-ban" ? "co-ban" : "hddt";
  if (exp) lic.exp = exp;
  lic.iss = today;
  const payload = enc.encode(JSON.stringify(lic));
  const sig = new Uint8Array(await crypto.subtle.sign("Ed25519", await signKey(env), payload));
  return { key: "DS1." + b64u(payload) + "." + b64u(sig), id: lic.id, exp };
}

// Đánh dấu đã trả tiền + cấp mã. Trả về true nếu đơn này vừa được cấp (chống cấp trùng khi webhook gửi lặp).
async function settle(env, order, txnId, amount, note = "") {
  const lic = await makeLicense(env, order);
  const r = await env.DB.prepare(
    "UPDATE orders SET status='paid', paid_at=?1, paid_amount=?2, txn_id=?3, license_key=?4, license_id=?5, exp=?6, note=?7 WHERE code=?8 AND status<>'paid'"
  ).bind(Date.now(), amount, txnId, lic.key, lic.id, lic.exp, note, order.code).run();
  return (r.meta?.changes ?? 0) === 1;
}

// ---------- API khách ----------
// ---------- mã đối tác & % giảm giá ----------
let partnersReady = false;
async function ensurePartners(env) {
  if (partnersReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS partners (code TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', percent INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')").run();
  for (const col of ["partner TEXT NOT NULL DEFAULT ''", "discount INTEGER NOT NULL DEFAULT 0", "list_amount INTEGER NOT NULL DEFAULT 0", "perk TEXT NOT NULL DEFAULT ''"]) {
    try { await env.DB.prepare("ALTER TABLE orders ADD COLUMN " + col).run(); } catch (e) { /* đã có cột */ }
  }
  partnersReady = true;
}
const normPartner = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24);
// Giá sau giảm làm tròn xuống nghìn đồng, tối thiểu 1.000 đ; mã giảm 100% thì miễn phí (0 đ, cấp mã ngay, dùng để thử).
const discounted = (list, pct) => pct >= 100 ? 0 : Math.max(1000, Math.floor((list * (100 - pct)) / 100 / 1000) * 1000);

async function findPartner(env, code) {
  const c = normPartner(code);
  if (!c) return null;
  await ensurePartners(env);
  return await env.DB.prepare("SELECT code,name,percent FROM partners WHERE code=?1 AND active=1").bind(c).first();
}

async function partnerInfo(url, env) {
  const product = url.searchParams.get("sp") || "", plan = url.searchParams.get("plan") || "";
  const list = Number(prices(env)[product]?.[plan]);
  const p = await findPartner(env, url.searchParams.get("code"));
  if (!p || !Number.isInteger(list)) return fail("Mã đối tác không đúng hoặc đã ngừng áp dụng");
  const pb = perkBase(product, plan, url.searchParams.get("perk"), list);
  return json({ ok: true, percent: p.percent, list: pb.base, amount: discounted(pb.base, p.percent) });
}

async function createOrder(req, env) {
  let b;
  try { b = await req.json(); } catch { return fail("Dữ liệu không hợp lệ"); }
  const product = String(b.sp || "");
  if (!PRODUCTS[product]) return fail("Chọn phần mềm cần mua");
  const plan = String(b.plan || "");
  if (!PLANS[plan]) return fail("Chọn thời hạn bản quyền");
  const listAmount = Number(prices(env)[product]?.[plan]);
  if (!Number.isInteger(listAmount) || listAmount < 1000) return fail("Gói này chưa có giá, liên hệ Nam Linh Group");
  await ensurePartners(env);
  const pb = perkBase(product, plan, b.perk, listAmount);
  const perk = pb.perk;
  let amount = pb.base, partner = "";
  if (normPartner(b.partner)) {
    const p = await findPartner(env, b.partner);
    if (!p) return fail("Mã đối tác không đúng hoặc đã ngừng áp dụng. Xóa ô mã đối tác nếu bạn không có mã.");
    partner = p.code;
    amount = discounted(pb.base, p.percent);
  }
  const machine = normMachine(b.machine);
  if (!/^[A-Z2-7]{16}$/.test(machine)) return fail("Mã máy phải gồm 16 ký tự dạng XXXX-XXXX-XXXX-XXXX. Lấy trong phần mềm: Cài đặt → Bản quyền.");
  const shop = clean(b.shop, 80);
  if (!shop) return fail("Nhập tên cửa hàng");
  const phone = String(b.phone || "").replace(/[\s.\-]/g, "");
  if (!/^(0|\+84)\d{9,10}$/.test(phone)) return fail("Số điện thoại không đúng");
  const email = clean(b.email, 100);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Email không đúng");
  const mst = clean(b.mst, 20);
  if (!/^(\d{10}(-\d{3})?|\d{12})?$/.test(mst)) return fail("Mã số thuế không đúng dạng (10 hoặc 13 số, hoặc CCCD 12 số)");
  if (b.agree !== true) return fail("Cần đồng ý điều khoản để tiếp tục");

  const ip = req.headers.get("CF-Connecting-IP") || "";
  const iph = await sha256hex("ip|" + ip);
  const since = Date.now() - 3600e3;
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE ip_hash=?1 AND created_at>?2").bind(iph, since).first();
  if (n && n.n >= 20) return fail("Tạo quá nhiều đơn, thử lại sau ít phút", 429);

  const life = await env.DB.prepare("SELECT 1 AS x FROM orders WHERE product=?1 AND machine=?2 AND status='paid' AND exp='' LIMIT 1").bind(product, machine).first();
  if (life) return fail("Máy này đã có bản quyền vĩnh viễn, không cần mua thêm. Mở phần mềm và bấm \"Nhận mã đã mua\".");

  const token = hex(crypto.getRandomValues(new Uint8Array(16)));
  for (let i = 0; i < 5; i++) {
    const code = "NLBQ" + randFrom(CODE_ALPHABET, 6);
    try {
      await env.DB.prepare(
        "INSERT INTO orders (code,token,product,plan,amount,machine,shop,phone,email,mst,status,created_at,ip_hash,partner,discount,list_amount,perk) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,'pending',?11,?12,?13,?14,?15,?16)"
      ).bind(code, token, product, plan, amount, machine, shop, phone, email, mst, Date.now(), iph, partner, listAmount - amount, listAmount, perk).run();
      if (amount === 0) {
        // Mã đối tác giảm 100%: không cần thanh toán, cấp mã kích hoạt ngay.
        await settle(env, { code, product, plan, machine, shop, mst }, "partner-free", 0, "Miễn phí theo mã đối tác " + partner);
        const o = await env.DB.prepare("SELECT license_key,license_id,exp FROM orders WHERE code=?1").bind(code).first();
        return json({ code, token, amount: 0, status: "paid", key: o.license_key, id: o.license_id, exp: o.exp, product: PRODUCTS[product], plan: PLANS[plan].label, perk, note: "Đơn miễn phí theo mã đối tác " + partner });
      }
      return json({ code, token, amount, qr: qrUrl(env, amount, code), bank: bankInfo(env), product: PRODUCTS[product], plan: PLANS[plan].label, perk });
    } catch (e) {
      if (!/UNIQUE|constraint/i.test(String(e))) throw e;
    }
  }
  return fail("Không tạo được đơn, thử lại", 500);
}

async function getOrder(url, env) {
  const code = (url.searchParams.get("code") || "").toUpperCase();
  const t = url.searchParams.get("t") || "";
  const o = await env.DB.prepare("SELECT * FROM orders WHERE code=?1").bind(code).first();
  if (!o || !same(o.token, t)) return fail("Không tìm thấy đơn", 404);
  const out = { code: o.code, status: o.status, amount: o.amount, product: PRODUCTS[o.product], plan: PLANS[o.plan]?.label, perk: o.perk || "", note: o.note || "" };
  if (o.status === "pending") { out.qr = qrUrl(env, o.amount, o.code); out.bank = bankInfo(env); out.created = o.created_at; }
  if (o.status === "paid") { out.key = o.license_key; out.exp = o.exp; out.id = o.license_id; }
  return json(out);
}

// Phần mềm tự nhận mã đã mua theo mã máy (phần mềm kiểm tra lại chữ ký, nên lộ mã này cũng không ai dùng được ở máy khác).
async function claim(url, env) {
  const product = url.searchParams.get("sp") || "";
  const machine = normMachine(url.searchParams.get("m"));
  if (!PRODUCTS[product] || !/^[A-Z2-7]{16}$/.test(machine)) return fail("Thiếu mã máy");
  const today = vnToday();
  const o = await env.DB.prepare(
    "SELECT license_key,license_id,exp,shop FROM orders WHERE product=?1 AND machine=?2 AND status='paid' AND (exp='' OR exp>=?3) ORDER BY (exp='') DESC, exp DESC, paid_at DESC LIMIT 1"
  ).bind(product, machine, today).first();
  if (!o) return json({ ok: false });
  return json({ ok: true, key: o.license_key, id: o.license_id, exp: o.exp, shop: o.shop });
}

// ---------- webhook SePay ----------
async function sepay(req, env) {
  const auth = req.headers.get("Authorization") || "";
  if (!env.SEPAY_API_KEY || !same(auth, "Apikey " + env.SEPAY_API_KEY)) return json({ success: false, message: "unauthorized" }, 401);
  let b;
  try { b = await req.json(); } catch { return json({ success: false, message: "bad json" }, 400); }
  if (String(b.transferType || "in") !== "in") return json({ success: true });
  if (b.accountNumber && String(b.accountNumber) !== String(env.BANK_ACC)) return json({ success: true });

  const txnId = String(b.id ?? b.referenceCode ?? "");
  const amount = Math.round(Number(b.transferAmount) || 0);
  const content = clean(`${b.code ?? ""} ${b.content ?? ""} ${b.description ?? ""}`, 400);
  const text = content.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const log = (code, result) => env.DB.prepare("INSERT OR REPLACE INTO txns (id,at,amount,content,order_code,result) VALUES (?1,?2,?3,?4,?5,?6)")
    .bind(txnId || "t" + Date.now(), Date.now(), amount, content, code, result).run();

  const prev = txnId ? await env.DB.prepare("SELECT result FROM txns WHERE id=?1").bind(txnId).first() : null;
  if (prev && prev.result !== "error") return json({ success: true });

  let order = null;
  for (const c of text.match(CODE_RE) || []) {
    order = await env.DB.prepare("SELECT * FROM orders WHERE code=?1").bind(c).first();
    if (order) break;
  }
  if (!order) { await log(null, "no-match"); return json({ success: true }); }
  if (order.status === "paid") { await log(order.code, "already-paid"); return json({ success: true }); }
  if (amount < order.amount) {
    await env.DB.prepare("UPDATE orders SET note=?1 WHERE code=?2").bind(`Chuyển thiếu: nhận ${amount}, cần ${order.amount} (giao dịch ${txnId})`, order.code).run();
    await log(order.code, "short");
    return json({ success: true });
  }
  try {
    await settle(env, order, txnId, amount, amount > order.amount ? `Chuyển dư ${amount - order.amount}đ` : "");
    await log(order.code, "paid");
    return json({ success: true });
  } catch (e) {
    await log(order.code, "error");
    return json({ success: false, message: "issue failed" }, 500); // SePay sẽ gửi lại
  }
}

// ---------- thu hồi ----------
// Bảng revoked giữ số bản quyền (NL-...) bị thu hồi; phần mềm hỏi định kỳ qua /api/check.
// Số phút từ lúc thu hồi đến lúc khóa: mặc định 1440 (24 giờ), 0 = ngay, tối đa 7 ngày.
function minutesOf(b) {
  if (b.immediate) return 0;
  const m = Number(b.minutes);
  return Number.isFinite(m) && b.minutes !== "" && b.minutes != null ? Math.min(10080, Math.max(0, Math.round(m))) : 1440;
}

let revokedReady = false;
async function ensureRevoked(env) {
  if (revokedReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS revoked (license_id TEXT PRIMARY KEY, at INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '', eff INTEGER NOT NULL DEFAULT 0)").run();
  for (const col of ["eff INTEGER NOT NULL DEFAULT 0", "shop TEXT NOT NULL DEFAULT ''", "machine TEXT NOT NULL DEFAULT ''", "phone TEXT NOT NULL DEFAULT ''"]) {
    try { await env.DB.prepare("ALTER TABLE revoked ADD COLUMN " + col).run(); } catch (e) { /* đã có cột */ }
  }
  revokedReady = true;
}

// Bảng customers: thông tin cửa hàng do phần mềm tự báo lên (tên, điện thoại, địa chỉ) + ghi chú của quản trị.
let customersReady = false;
async function ensureCustomers(env) {
  if (customersReady) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS customers (license_id TEXT PRIMARY KEY, machine TEXT NOT NULL DEFAULT '', shop TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', addr TEXT NOT NULL DEFAULT '', ver TEXT NOT NULL DEFAULT '', first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '')").run();
  customersReady = true;
}

async function check(req, url, env) {
  let b = {};
  if (req.method === "POST") b = await req.json().catch(() => ({}));
  const id = String(b.id || url.searchParams.get("id") || "").toUpperCase().slice(0, 40);
  if (!/^NL-[A-Z0-9-]{3,30}$/.test(id)) return fail("Thiếu số bản quyền");
  await ensureRevoked(env);
  if (req.method === "POST") {
    await ensureCustomers(env);
    const now = Date.now();
    // Ghi đè thông tin do phần mềm báo; giữ nguyên ghi chú của quản trị. Mã đã gắn với một máy thì chỉ máy đó được cập nhật
    // (người ngoài đoán số bản quyền cũng không sửa được tên/điện thoại khách).
    await env.DB.prepare(
      "INSERT INTO customers(license_id,machine,shop,phone,addr,ver,first_seen,last_seen) VALUES(?1,?2,?3,?4,?5,?6,?7,?7) " +
      "ON CONFLICT(license_id) DO UPDATE SET machine=?2, shop=?3, phone=?4, addr=?5, ver=?6, last_seen=?7 WHERE customers.machine='' OR customers.machine=?2"
    ).bind(id, clean(b.machine, 24), clean(b.shop, 80), clean(b.phone, 20), clean(b.addr, 160), clean(b.ver, 16), now).run();
  }
  const r = await env.DB.prepare("SELECT at,eff FROM revoked WHERE license_id=?1").bind(id).first();
  // Báo trước: máy khách hiện thông báo ngay, đến mốc "effective" mới chuyển sang chỉ xem/xuất dữ liệu.
  return json({ ok: true, revoked: !!r, at: r ? r.at : 0, effective: r ? (r.eff || r.at + 24 * 3600 * 1000) : 0 });
}

// ---------- quản trị ----------
async function admin(req, url, env) {
  if (!env.ADMIN_TOKEN || !same(req.headers.get("Authorization") || "", "Bearer " + env.ADMIN_TOKEN)) return fail("Sai mật khẩu", 401);
  const path = url.pathname;
  if (path === "/admin/api/orders" && req.method === "GET") {
    await ensurePartners(env);
    const rows = await env.DB.prepare(
      "SELECT code,product,plan,amount,machine,shop,phone,email,mst,status,created_at,paid_at,paid_amount,txn_id,license_id,license_key,exp,note,partner,discount,perk FROM orders ORDER BY created_at DESC LIMIT 300"
    ).all();
    const tx = await env.DB.prepare("SELECT id,at,amount,content,order_code,result FROM txns WHERE result IN ('no-match','short','error','already-paid') ORDER BY at DESC LIMIT 50").all();
    return json({ orders: rows.results, odd: tx.results });
  }
  if (path === "/admin/api/status" && req.method === "GET") {
    let pub = "", err = "";
    try { pub = await publicKeyB64(env); } catch (e) { err = String(e.message || e); }
    return json({ pub, keyError: err, sepay: !!env.SEPAY_API_KEY, plan: env.PLAN, prices: prices(env) });
  }
  if (path === "/admin/api/resign" && req.method === "POST") return json(await resignAll(env));
  if (path === "/admin/api/partners" && req.method === "GET") {
    await ensurePartners(env);
    const rows = await env.DB.prepare(
      "SELECT p.code,p.name,p.percent,p.active,p.created_at,p.note," +
      "(SELECT COUNT(*) FROM orders o WHERE o.partner=p.code AND o.status IN ('paid','revoked')) AS paid_orders," +
      "(SELECT COALESCE(SUM(o.amount),0) FROM orders o WHERE o.partner=p.code AND o.status IN ('paid','revoked')) AS revenue " +
      "FROM partners p ORDER BY p.created_at DESC"
    ).all();
    return json({ list: rows.results });
  }
  if (path === "/admin/api/partner" && req.method === "POST") {
    await ensurePartners(env);
    const b = await req.json().catch(() => ({}));
    const code = normPartner(b.code);
    if (code.length < 3) return fail("Mã đối tác dài 3–24 ký tự, gồm chữ và số");
    const pct = Number(b.percent);
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) return fail("% giảm giá là số nguyên từ 1 đến 100 (100 = miễn phí, chỉ dùng để thử)");
    const ex = await env.DB.prepare("SELECT code FROM partners WHERE code=?1").bind(code).first();
    if (ex) {
      await env.DB.prepare("UPDATE partners SET name=?1, percent=?2, active=?3, note=?4 WHERE code=?5")
        .bind(clean(b.name, 80), pct, b.active === false ? 0 : 1, clean(b.note, 120), code).run();
    } else {
      await env.DB.prepare("INSERT INTO partners(code,name,percent,active,created_at,note) VALUES(?1,?2,?3,?4,?5,?6)")
        .bind(code, clean(b.name, 80), pct, b.active === false ? 0 : 1, Date.now(), clean(b.note, 120)).run();
    }
    return json({ ok: true, code });
  }
  if (path === "/admin/api/customers" && req.method === "GET") {
    await ensureCustomers(env); await ensureRevoked(env);
    const rows = await env.DB.prepare(
      "SELECT c.license_id,c.machine,c.shop,c.phone,c.addr,c.ver,c.first_seen,c.last_seen,c.note, (SELECT 1 FROM revoked r WHERE r.license_id=c.license_id) AS revoked FROM customers c ORDER BY c.last_seen DESC LIMIT 500"
    ).all();
    return json({ list: rows.results });
  }
  if (path === "/admin/api/customer" && req.method === "GET") {
    await ensureCustomers(env);
    const id = String(url.searchParams.get("id") || "").toUpperCase();
    const c = await env.DB.prepare("SELECT license_id,machine,shop,phone,addr,ver,last_seen,note FROM customers WHERE license_id=?1").bind(id).first();
    return json({ customer: c || null });
  }
  if (path === "/admin/api/customer-note" && req.method === "POST") {
    await ensureCustomers(env);
    const b = await req.json().catch(() => ({}));
    const id = String(b.id || "").toUpperCase();
    if (!/^NL-[A-Z0-9-]{3,30}$/.test(id)) return fail("Số bản quyền không đúng");
    const now = Date.now();
    await env.DB.prepare(
      "INSERT INTO customers(license_id,first_seen,last_seen,note) VALUES(?1,?2,0,?3) ON CONFLICT(license_id) DO UPDATE SET note=?3"
    ).bind(id, now, clean(b.note, 300)).run();
    return json({ ok: true });
  }
  if (path === "/admin/api/revoke" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    await ensureRevoked(env);
    let id = String(b.id || "").toUpperCase().trim();
    let shop = clean(b.shop, 80), machine = clean(b.machine, 24), phone = clean(b.phone, 20);
    if (b.code) {
      const o = await env.DB.prepare("SELECT license_id,shop,machine,phone FROM orders WHERE code=?1").bind(String(b.code).toUpperCase()).first();
      if (!o) return fail("Không thấy đơn", 404);
      if (!o.license_id) return fail("Đơn này chưa cấp mã");
      id = o.license_id; shop = o.shop; machine = o.machine; phone = o.phone;
      await env.DB.prepare("UPDATE orders SET status='revoked', note=?1 WHERE code=?2").bind("Thu hồi: " + clean(b.note, 100), String(b.code).toUpperCase()).run();
    }
    if (!/^NL-[A-Z0-9-]{3,30}$/.test(id)) return fail("Số bản quyền không đúng dạng NL-…");
    await ensureCustomers(env);
    const cu = await env.DB.prepare("SELECT shop,phone,machine FROM customers WHERE license_id=?1").bind(id).first();
    if (cu) { shop = shop || cu.shop; phone = phone || cu.phone; machine = machine || cu.machine; }
    if (!shop) return fail("Cần tên khách hàng để tránh thu hồi nhầm. Dán cả mã kích hoạt (DS1…) hoặc nhập tên cửa hàng.");
    const eff = Date.now() + minutesOf(b) * 60000;
    await env.DB.prepare("INSERT OR REPLACE INTO revoked(license_id,at,note,eff,shop,machine,phone) VALUES(?1,?2,?3,?4,?5,?6,?7)").bind(id, Date.now(), clean(b.note, 100), eff, shop, machine, phone).run();
    return json({ ok: true, id, shop, effective: eff });
  }
  if (path === "/admin/api/unrevoke" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    await ensureRevoked(env);
    let id = String(b.id || "").toUpperCase().trim();
    if (b.code) {
      const o = await env.DB.prepare("SELECT license_id FROM orders WHERE code=?1").bind(String(b.code).toUpperCase()).first();
      if (!o) return fail("Không thấy đơn", 404);
      id = o.license_id;
      await env.DB.prepare("UPDATE orders SET status='paid', note='' WHERE code=?1 AND status='revoked'").bind(String(b.code).toUpperCase()).run();
    }
    if (!id) return fail("Thiếu số bản quyền");
    await env.DB.prepare("DELETE FROM revoked WHERE license_id=?1").bind(id).run();
    return json({ ok: true, id });
  }
  if (path === "/admin/api/revoked" && req.method === "GET") {
    await ensureRevoked(env); await ensureCustomers(env);
    return json({ list: (await env.DB.prepare("SELECT r.license_id,r.at,r.note,r.eff,r.shop,r.machine,r.phone,c.addr,c.note AS cnote,c.shop AS app_shop FROM revoked r LEFT JOIN customers c ON c.license_id=r.license_id ORDER BY r.at DESC LIMIT 200").all()).results });
  }
  if (path === "/admin/api/approve" && req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    const o = await env.DB.prepare("SELECT * FROM orders WHERE code=?1").bind(String(b.code || "").toUpperCase()).first();
    if (!o) return fail("Không thấy đơn", 404);
    if (o.status === "paid") return fail("Đơn này đã cấp mã rồi");
    const ok = await settle(env, o, "manual", o.amount, "Duyệt tay: " + clean(b.note, 100));
    return json({ ok });
  }
  return fail("Không có", 404);
}

// Trang mua trên website công ty (namlinh.com.vn/mua) gọi được 2 đường dẫn: bảng giá và tạo/xem đơn.
// http://localhost:8000 để xem thử trang trên máy trước khi tải lên hosting. Trang quản trị và SePay không mở CORS.
const WEB_ORIGINS = ["https://namlinh.com.vn", "https://www.namlinh.com.vn", "http://localhost:8000"];
const WEB_PATHS = new Set(["/api/config", "/api/order"]);

export default {
  async fetch(req, env) {
    const origin = req.headers.get("origin");
    const cors = origin && WEB_ORIGINS.includes(origin) && WEB_PATHS.has(new URL(req.url).pathname) ? { "access-control-allow-origin": origin, vary: "Origin" } : null;
    if (req.method === "OPTIONS") {
      if (!cors) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: { ...cors, "access-control-allow-methods": "GET, POST, OPTIONS", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" } });
    }
    const res = await route(req, env);
    if (!cors) return res;
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  },
};

async function route(req, env) {
  {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (req.method === "GET" && (p === "/" || p === "/mua")) return html(BUY_PAGE);
      if (req.method === "GET" && p === "/admin") return html(ADMIN_PAGE);
      if (req.method === "GET" && p === "/api/config") return json({ prices: prices(env), products: PRODUCTS, plans: Object.fromEntries(Object.entries(PLANS).map(([k, v]) => [k, v.label])), bank: bankInfo(env), perks: PERK });
      if (req.method === "POST" && p === "/api/order") return await createOrder(req, env);
      if (req.method === "GET" && p === "/api/order") return await getOrder(url, env);
      if (req.method === "GET" && p === "/api/partner") return await partnerInfo(url, env);
      if (req.method === "GET" && p === "/api/claim") return await claim(url, env);
      if ((req.method === "GET" || req.method === "POST") && p === "/api/check") return await check(req, url, env);
      if (req.method === "POST" && p === "/sepay") return await sepay(req, env);
      if (p.startsWith("/admin/api/")) return await admin(req, url, env);
      return fail("Không có", 404);
    } catch (e) {
      console.error(e);
      return fail("Lỗi máy chủ, thử lại sau", 500);
    }
  }
}
