/* Hướng dẫn sử dụng 3D – hàm dùng chung (three.js). Gốc: hoạt cảnh 3D website Nam Linh, thêm ghi điểm nhìn cho hướng dẫn. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

//
export const FONT = 'system-ui,"Segoe UI",Roboto,Arial,sans-serif';

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
/* tiến độ 0..1 từ giây a đến giây b, có làm mềm */
export const seg = (t, a, b) => smooth((t - a) / (b - a));
export const lin = (t, a, b) => clamp01((t - a) / (b - a));
/* bật trong khoảng [a, b) */
export const on = (t, a, b = 1e9) => t >= a && t < b;
export const pop = (t, a, d = 0.4) => { const x = clamp01((t - a) / d); return x === 0 ? 0 : (1 + 0.22 * Math.sin(Math.PI * x)) * smooth(x); };

let matCache = new Map();
export function mat(color, o = {}) {
  const k = color + JSON.stringify(o);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.75, metalness: 0.05 }, o)));
  return matCache.get(k);
}
/* mỗi hoạt cảnh dùng bộ vật liệu riêng (hủy cảnh này không ảnh hưởng cảnh kia) */
export function newCache() { matCache = new Map(); }

export function box(w, h, d, color, r = 0.03, o) {
  const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, typeof color === 'object' ? color : mat(color, o));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
export function cyl(rt, rb, h, color, seg = 24, o) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof color === 'object' ? color : mat(color, o));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
export function sphere(r, color, o) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat(color, o));
  m.castShadow = true;
  return m;
}
export function at(obj, x, y, z, ry = 0) { obj.position.set(x, y, z); obj.rotation.y = ry; return obj; }

/* ---------- vẽ 2D lên canvas ---------- */
export function rr(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function fillRR(c, x, y, w, h, r, fill, stroke) {
  rr(c, x, y, w, h, r);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
}
export function text(c, s, x, y, size, color, weight = 600, align = 'left', maxW) {
  c.font = weight + ' ' + size + 'px ' + FONT; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  if (maxW) { while (c.measureText(s).width > maxW && s.length > 3) s = s.slice(0, -2) + '…'; }
  c.fillText(s, x, y);
}
export function wrapText(c, s, x, y, size, color, maxW, lh, weight = 500) {
  c.font = weight + ' ' + size + 'px ' + FONT; c.fillStyle = color; c.textAlign = 'left'; c.textBaseline = 'middle';
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > maxW && line) { c.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  if (line) c.fillText(line, x, yy);
  return yy + lh;
}
/* mã QR giả (chỉ để minh họa) */
export function fakeQR(c, x, y, s, seed = 7) {
  const n = 25, u = s / n; c.fillStyle = '#fff'; c.fillRect(x - u, y - u, s + 2 * u, s + 2 * u); c.fillStyle = '#111827';
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (rnd() > 0.52) c.fillRect(x + i * u, y + j * u, u + 0.5, u + 0.5);
  const eye = (ex, ey) => { c.fillStyle = '#111827'; c.fillRect(x + ex * u, y + ey * u, 7 * u, 7 * u); c.fillStyle = '#fff'; c.fillRect(x + (ex + 1) * u, y + (ey + 1) * u, 5 * u, 5 * u); c.fillStyle = '#111827'; c.fillRect(x + (ex + 2) * u, y + (ey + 2) * u, 3 * u, 3 * u); };
  c.fillStyle = '#fff'; c.fillRect(x, y, 8 * u, 8 * u); c.fillRect(x + 17 * u, y, 8 * u, 8 * u); c.fillRect(x, y + 17 * u, 8 * u, 8 * u);
  eye(0, 0); eye(18, 0); eye(0, 18);
}
export function check(c, x, y, s, color) {
  c.strokeStyle = color; c.lineWidth = s * 0.16; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(x - s * 0.35, y); c.lineTo(x - s * 0.08, y + s * 0.28); c.lineTo(x + s * 0.4, y - s * 0.3); c.stroke();
}

/* ---------- màn hình: canvas làm vân bề mặt, chỉ vẽ lại khi nội dung đổi ---------- */
export class Screen {
  constructor(w, h, pw, ph, aniso = 4) {
    this.cv = document.createElement('canvas'); this.cv.width = pw; this.cv.height = ph;
    this.c = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = aniso;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false }));
    this.key = null;
  }
  draw(key, fn) {
    if (key === this.key) return;
    this.key = key; fn(this.c, this.cv.width, this.cv.height); this.tex.needsUpdate = true;
  }
}

/* nhãn nổi (sprite) luôn quay về phía người xem */
export class Label {
  constructor(height = 0.22, pw = 640, ph = 120) {
    this.cv = document.createElement('canvas'); this.cv.width = pw; this.cv.height = ph; this.c = this.cv.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, toneMapped: false });
    this.sprite = new THREE.Sprite(this.mat); this.sprite.renderOrder = 10;
    this.h = height; this.sprite.scale.set(height * pw / ph, height, 1); this.key = null;
  }
  set(s, bg = '#ffffff', fg = '#0f2b46', icon) {
    const key = s + bg + fg + (icon || '');
    if (key === this.key) return this; this.key = key;
    const c = this.c, H = this.cv.height; let W = this.cv.width;
    c.clearRect(0, 0, W, H);
    c.font = '700 ' + Math.round(H * 0.4) + 'px ' + FONT;
    const tw = c.measureText(s).width + (icon ? H * 0.55 : 0);
    const need = Math.ceil(tw + H * 0.8 + 12);
    if (need !== W) { this.cv.width = W = need; this.tex.dispose(); c.font = '700 ' + Math.round(H * 0.4) + 'px ' + FONT; }
    const bw = W - 8, bx = 4;
    c.shadowColor = 'rgba(12,31,58,.25)'; c.shadowBlur = 10; c.shadowOffsetY = 3;
    fillRR(c, bx, 6, bw, H - 14, (H - 14) / 2, bg);
    c.shadowColor = 'transparent';
    let x = bx + H * 0.4;
    if (icon) { icon(c, x + H * 0.18, H / 2 - 1, H * 0.42); x += H * 0.55; }
    text(c, s, x, H / 2 - 1, Math.round(H * 0.4), fg, 700);
    this.tex.needsUpdate = true; this.show(this.mat.opacity); return this;
  }
  show(a) { this.sprite.visible = a > 0.01; this.mat.opacity = a; const k = 0.85 + 0.15 * a; this.sprite.scale.set(this.h * this.cv.width / this.cv.height * k, this.h * k, 1); }
}

/* vòng sóng âm thanh phát ra từ loa */
export function waves(color = '#f26522', n = 3) {
  const g = new THREE.Group(); const list = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.008, 6, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0 }));
    g.add(m); list.push(m);
  }
  g.tick = (t, active) => list.forEach((m, i) => {
    const p = ((t * 0.9 + i / n) % 1);
    m.visible = active; m.scale.setScalar(1 + p * 2.6); m.material.opacity = active ? (1 - p) * 0.8 : 0;
  });
  return g;
}

/* người đơn giản (kiểu đồ chơi) */
export function person(shirt = '#3b82f6', skin = '#f2c9a0', hair = '#2b2118', seated = false) {
  const g = new THREE.Group();
  const body = box(0.36, 0.5, 0.22, shirt, 0.1); body.position.y = seated ? 0.78 : 1.15; g.add(body);
  const head = sphere(0.13, skin); head.position.y = body.position.y + 0.4; g.add(head);
  const hr = new THREE.Mesh(new THREE.SphereGeometry(0.135, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(hair)); hr.position.copy(head.position); hr.position.y += 0.01; hr.rotation.x = -0.25; g.add(hr);
  const legC = '#334155';
  if (!seated) {
    const l1 = box(0.13, 0.9, 0.15, legC, 0.05); l1.position.set(-0.09, 0.45, 0); g.add(l1);
    const l2 = l1.clone(); l2.position.x = 0.09; g.add(l2);
  } else {
    const th = box(0.34, 0.13, 0.42, legC, 0.05); th.position.set(0, 0.5, 0.14); g.add(th);
    const sh = box(0.3, 0.45, 0.13, legC, 0.05); sh.position.set(0, 0.24, 0.32); g.add(sh);
  }
  const armY = body.position.y + 0.08;
  const a1 = box(0.1, 0.42, 0.11, shirt, 0.05); a1.position.set(-0.23, armY, 0); g.add(a1);
  const a2 = a1.clone(); a2.position.x = 0.23; g.add(a2);
  g.userData = { head, body, a1, a2 };
  return g;
}

/* điện thoại có màn hình */
export function phone(pw = 360, ph = 740) {
  const g = new THREE.Group();
  const b = box(0.13, 0.27, 0.014, '#1f2937', 0.012); g.add(b);
  const s = new Screen(0.118, 0.248, pw, ph); s.mesh.position.z = 0.0075; g.add(s.mesh);
  g.userData.screen = s;
  return g;
}

/* màn hình máy tính có chân đế */
export function monitor(w = 0.92, h = 0.56, pw = 1152, ph = 700) {
  const g = new THREE.Group();
  const frame = box(w + 0.04, h + 0.04, 0.035, '#1e293b', 0.015); frame.position.y = 0.36 + h / 2; g.add(frame);
  const s = new Screen(w, h, pw, ph, 8); s.mesh.position.set(0, frame.position.y, 0.019); g.add(s.mesh);
  const neck = box(0.06, 0.34, 0.05, '#334155', 0.01); neck.position.set(0, 0.2, -0.03); g.add(neck);
  const foot = box(0.32, 0.025, 0.2, '#334155', 0.01); foot.position.set(0, 0.012, -0.02); g.add(foot);
  g.userData.screen = s;
  return g;
}

/* máy in nhiệt có tờ giấy chạy ra */
export function printer(paperTex, paperW = 0.16, paperH = 0.3, body = '#25324a') {
  const g = new THREE.Group();
  const b = box(0.24, 0.13, 0.26, body, 0.03); b.position.y = 0.065; g.add(b);
  const slot = box(0.19, 0.012, 0.02, '#0c1622', 0.004); slot.position.set(0, 0.128, 0.05); g.add(slot);
  const pg = new THREE.PlaneGeometry(paperW, paperH); pg.translate(0, paperH / 2, 0);
  const paper = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: paperTex, side: THREE.DoubleSide, toneMapped: false }));
  paper.position.set(0, 0.13, 0.05); paper.rotation.x = -0.25; g.add(paper);
  g.userData.paper = paper; g.userData.paperH = paperH;
  g.tick = (p) => { paper.visible = p > 0.01; paper.scale.y = Math.max(0.001, p); paper.material.map.offset.y = 1 - p; paper.material.map.repeat.y = p; };
  return g;
}

/* khung cảnh chung: sàn, tường, ánh sáng */
export function room(scene, opt = {}) {
  const floorC = opt.floor || '#e9eef5', wallC = opt.wall || '#f7f4ee';
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), mat(floorC, { roughness: 0.9 })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; scene.add(fl);
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), mat(wallC, { roughness: 0.95 })); wl.position.set(0, 2.5, opt.wallZ || -3); wl.receiveShadow = true; scene.add(wl);
  const hemi = new THREE.HemisphereLight(0xffffff, 0xb8c6d8, 1.6); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(3, 6, 4);
  sun.castShadow = !!opt.shadows; sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -4; sun.shadow.camera.right = 4; sun.shadow.camera.top = 4; sun.shadow.camera.bottom = -4; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff1e0, 0.6); fill.position.set(-4, 3, 2); scene.add(fill);
  return { floor: fl, wall: wl };
}

/* máy quay đi theo các điểm dừng: [giây, [vị trí], [nhìn vào]] */
export function camPath(keys) {
  const P = new THREE.Vector3(), L = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  return (t, cam, sway = 0, px = 0, py = 0) => {
    let i = 0; while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
    const k0 = keys[i], k1 = keys[Math.min(i + 1, keys.length - 1)];
    const hold = k0[3] || 0; /* giây đứng yên trước khi chuyển */
    const p = k1 === k0 ? 0 : smooth((t - k0[0] - hold) / Math.max(0.01, k1[0] - k0[0] - hold));
    P.lerpVectors(a.fromArray(k0[1]), b.fromArray(k1[1]), p);
    L.lerpVectors(a.fromArray(k0[2]), b.fromArray(k1[2]), p);
    P.x += Math.sin(t * 0.5) * sway + px; P.y += Math.cos(t * 0.37) * sway * 0.5 + py;
    cam.position.copy(P); cam.lookAt(L);
    (cam.userData.L || (cam.userData.L = new THREE.Vector3())).copy(L); /* điểm nhìn, để hướng dẫn xoay quanh */
  };
}

/* áp phích bài đăng Facebook (vẽ giống phần mềm tạo ra: ảnh vuông + chữ) */
export function drawPoster(c, W, o) {
  const s = W / 512;
  const g = c.createLinearGradient(0, 0, 0, W); g.addColorStop(0, o.c1); g.addColorStop(1, o.c2);
  c.fillStyle = g; c.fillRect(0, 0, W, W);
  /* ảnh món / hàng */
  fillRR(c, 40 * s, 92 * s, 432 * s, 250 * s, 26 * s, 'rgba(255,255,255,.16)');
  o.art(c, 256 * s, 222 * s, s);
  fillRR(c, 58 * s, 108 * s, 170 * s, 46 * s, 23 * s, o.badgeBg || '#ffd23f');
  text(c, o.badge, 143 * s, 131 * s, 22 * s, o.badgeFg || '#7a2e00', 800, 'center');
  text(c, o.shop, 256 * s, 52 * s, 24 * s, 'rgba(255,255,255,.9)', 700, 'center');
  text(c, o.title, 256 * s, 384 * s, 34 * s, '#fff', 800, 'center', 460 * s);
  text(c, o.offer, 256 * s, 432 * s, 38 * s, o.offerC || '#ffd23f', 900, 'center', 460 * s);
  text(c, o.foot, 256 * s, 478 * s, 18 * s, 'rgba(255,255,255,.85)', 600, 'center', 460 * s);
}

/* khung "Soạn bài Facebook" trên màn hình phần mềm */
export function drawComposer(c, W, H, o, posterCanvas, t) {
  c.fillStyle = 'rgba(15,23,42,.45)'; c.fillRect(0, 0, W, H);
  const x = W * 0.06, y = H * 0.08, w = W * 0.88, h = H * 0.84;
  fillRR(c, x, y, w, h, 22, '#ffffff');
  text(c, 'Soạn bài Facebook', x + 34, y + 44, 34, '#0f172a', 800);
  text(c, o.sub, x + 34, y + 84, 22, '#64748b', 500, 'left', w - 70);
  const ps = h - 150;
  c.drawImage(posterCanvas, x + 34, y + 118, ps, ps);
  const cx = x + 34 + ps + 30, cw = w - ps - 98;
  fillRR(c, cx, y + 118, cw, ps * 0.62, 14, '#f8fafc', '#e2e8f0');
  let yy = y + 150;
  o.caption.forEach((ln, i) => { if (t >= i * 0.35) yy = wrapText(c, ln, cx + 18, yy, 21, '#0f172a', cw - 36, 28, i === 0 ? 700 : 500) + 4; });
  const by = y + 118 + ps * 0.62 + 22, bh = 62;
  const hot = t > 2.0;
  fillRR(c, cx, by, cw, bh, 14, hot ? '#1d4ed8' : '#2563eb');
  if (hot) { c.save(); c.globalAlpha = 0.25 * (1 + Math.sin(t * 8)) / 2; fillRR(c, cx - 6, by - 6, cw + 12, bh + 12, 18, null, '#1d4ed8'); c.restore(); }
  text(c, 'Sao chép và mở Facebook', cx + cw / 2, by + bh / 2, 23, '#fff', 800, 'center');
  const sy = by + bh + 14, sw = (cw - 14) / 2;
  fillRR(c, cx, sy, sw, 50, 12, '#eef2f7'); text(c, 'Sao chép ảnh', cx + sw / 2, sy + 25, 19, '#334155', 700, 'center');
  fillRR(c, cx + sw + 14, sy, sw, 50, 12, '#eef2f7'); text(c, 'Lưu ảnh', cx + sw * 1.5 + 14, sy + 25, 19, '#334155', 700, 'center');
}

/* màn hình điện thoại hiện bài đăng đã dán (trang của quán) */
export function drawPhonePost(c, W, H, o, posterCanvas, p) {
  c.fillStyle = '#f0f2f5'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, 86);
  text(c, 'Tạo bài viết', W / 2, 50, 26, '#0f172a', 800, 'center');
  fillRR(c, W - 96, 30, 76, 40, 10, p > 0.85 ? '#1877f2' : '#c7d2fe'); text(c, 'Đăng', W - 58, 50, 19, '#fff', 800, 'center');
  c.fillStyle = '#fff'; c.fillRect(0, 96, W, H - 96);
  c.fillStyle = o.avatar; c.beginPath(); c.arc(50, 140, 26, 0, 7); c.fill();
  text(c, o.shop, 88, 132, 21, '#0f172a', 800, 'left', W - 110);
  text(c, 'Trang của quán', 88, 158, 16, '#64748b', 500);
  if (p > 0.15) {
    let yy = 206; o.caption.slice(0, 3).forEach((ln, i) => { yy = wrapText(c, ln, 22, yy, 19, '#0f172a', W - 44, 25, i === 0 ? 700 : 500) + 2; });
    const ps = W - 44; c.drawImage(posterCanvas, 22, yy + 8, ps, ps);
  }
  if (p > 0.05 && p < 0.9) { fillRR(c, 24, H - 96, W - 48, 60, 14, 'rgba(15,23,42,.88)'); text(c, 'Đã sao chép nội dung, dán vào bài viết', W / 2, H - 66, 17, '#fff', 600, 'center', W - 70); }
}
