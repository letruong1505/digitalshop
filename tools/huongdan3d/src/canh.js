/* Hoạt cảnh 3D Digital Shop: quét mã bán hàng → khách quét VietQR, loa đọc tiền về → in hóa đơn, kho tự trừ, báo lô sắp hết hạn → soạn bài Facebook */
import * as THREE from 'three';
import { mat, box, cyl, at, person, phone, monitor, printer, room, camPath, Screen, Label, waves,
  seg, lin, on, pop, fillRR, text, fakeQR, check, drawPoster, drawComposer, drawPhonePost } from './core.js';

const G = '#12a150', GD = '#0f7d3f';
const LINES = [['Mì gói x2', '14.000'], ['Sữa tươi 180ml', '8.000'], ['Nước suối', '5.000']];
const SCAN = [0.9, 2.0, 3.1];
const CAPTION = ['Hàng mới về: Sữa tươi 180ml', 'Giá chỉ 8.000đ/hộp, mua 10 hộp tặng 1.', 'Ghé NAM LINH MART hoặc nhắn tin để giữ hàng nhé!'];

export const DUR = 21;

export function build(o) {
  const scene = new THREE.Scene();
  room(scene, { shadows: o.shadows, floor: '#e8eef4', wall: '#f4f7fb', wallZ: -2.75 });

  /* quầy thu ngân */
  const counter = at(box(2.8, 1.0, 0.8, '#d9b38c', 0.04), 0, 0.5, 0); scene.add(counter);
  const top = at(box(2.9, 0.05, 0.86, '#f8fafc', 0.02), 0, 1.0, 0); scene.add(top);
  const kick = at(box(2.82, 0.12, 0.02, GD, 0.01), 0, 0.75, 0.41); scene.add(kick);

  /* màn hình máy bán hàng (quay về phía thu ngân, tức phía máy quay) */
  const mon = at(monitor(0.92, 0.56, 1152, 700), -0.45, 1.025, -0.08); scene.add(mon);
  const pos = mon.userData.screen;

  /* bàn quét mã */
  const pad = at(box(0.36, 0.03, 0.3, '#1f2937', 0.01), 0.58, 1.04, 0.16); scene.add(pad);
  const glass = at(box(0.26, 0.005, 0.2, '#334155', 0), 0.58, 1.057, 0.16); scene.add(glass);
  const beamM = new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.32), beamM); beam.position.set(0.58, 1.22, 0.16); scene.add(beam);

  /* máy in hóa đơn */
  const rc = document.createElement('canvas'); rc.width = 256; rc.height = 480; drawReceipt(rc.getContext('2d'), 256, 480);
  const rtex = new THREE.CanvasTexture(rc); rtex.colorSpace = THREE.SRGBColorSpace;
  const prn = at(printer(rtex, 0.15, 0.28), 0.12, 1.025, 0.2, -0.2); scene.add(prn);

  /* màn hình cho khách (quay về phía khách) + loa */
  const cd = new THREE.Group(); at(cd, 1.5, 1.025, -0.16, Math.PI - 0.25); scene.add(cd);
  const cdb = at(box(0.42, 0.29, 0.03, '#1e293b', 0.012), 0, 0.32, 0); cd.add(cdb);
  const cds = new Screen(0.38, 0.25, 560, 368); cds.mesh.position.set(0, 0.32, 0.017); cd.add(cds.mesh);
  cd.add(at(box(0.05, 0.18, 0.04, '#334155', 0.01), 0, 0.09, -0.01));
  cd.add(at(box(0.2, 0.02, 0.14, '#334155', 0.01), 0, 0.01, 0));
  const spk = at(cyl(0.05, 0.055, 0.12, '#0f172a'), 1.82, 1.085, -0.08); scene.add(spk);
  const spkG = at(cyl(0.04, 0.04, 0.005, '#475569'), 1.82, 1.148, -0.08); scene.add(spkG);
  const wv = waves('#f26522'); wv.position.set(1.82, 1.18, -0.08); wv.rotation.x = -Math.PI / 2; scene.add(wv);
  const wv2 = waves('#f26522'); wv2.position.set(1.82, 1.3, -0.08); wv2.rotation.y = 0.6; scene.add(wv2);

  /* điện thoại của chủ tiệm trên giá đỡ */
  const stand = at(box(0.16, 0.02, 0.12, '#cbd5e1', 0.008), -1.18, 1.035, 0.18, 0.35); scene.add(stand);
  const oph = phone(360, 740); at(oph, -1.18, 1.19, 0.15, 0.35); oph.rotation.x = -0.22; scene.add(oph);
  const ops = oph.userData.screen;

  /* khách hàng cầm điện thoại */
  const cus = at(person('#f97316', '#f2c9a0', '#3b2a1e'), 0.95, 0, -0.98, 0); scene.add(cus);
  const arm = cus.userData.a2;
  const cph = phone(360, 740); scene.add(cph); const cps = cph.userData.screen;

  /* hàng trên quầy */
  const mk = [
    () => { const g = new THREE.Group(); g.add(at(box(0.22, 0.06, 0.15, '#f59e0b', 0.015), 0, 0.03, 0)); g.add(at(box(0.1, 0.002, 0.08, '#dc2626', 0), 0, 0.062, 0)); return g; },
    () => { const g = new THREE.Group(); g.add(at(box(0.07, 0.13, 0.05, '#f8fafc', 0.008), 0, 0.065, 0)); g.add(at(box(0.072, 0.05, 0.052, '#2563eb', 0.004), 0, 0.06, 0)); g.add(at(box(0.05, 0.02, 0.04, '#f8fafc', 0.004), 0, 0.14, 0)); return g; },
    () => { const g = new THREE.Group(); g.add(at(cyl(0.035, 0.035, 0.2, new THREE.MeshStandardMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.8, roughness: 0.15 })), 0, 0.1, 0)); g.add(at(cyl(0.02, 0.02, 0.03, '#1d4ed8'), 0, 0.215, 0)); g.add(at(cyl(0.036, 0.036, 0.05, '#e0f2fe'), 0, 0.09, 0)); return g; },
  ];
  const items = mk.map((f) => { const g = f(); g.scale.setScalar(1.0); scene.add(g); return g; });
  const FIN = [[0.42, -0.24], [0.6, -0.26], [0.78, -0.22]];

  /* kệ hàng phía sau */
  const shelfX = [-1.2, 1.2], tiers = [0.45, 0.95, 1.45];
  let milk = null; const yog = [];
  const prodColors = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308'];
  shelfX.forEach((sx, u) => {
    scene.add(at(box(1.7, 1.9, 0.04, '#cbd5e1', 0.01), sx, 0.95, -2.62));
    scene.add(at(box(0.04, 1.9, 0.48, '#94a3b8', 0.01), sx - 0.85, 0.95, -2.4));
    scene.add(at(box(0.04, 1.9, 0.48, '#94a3b8', 0.01), sx + 0.85, 0.95, -2.4));
    tiers.forEach((ty, k) => {
      scene.add(at(box(1.7, 0.035, 0.5, '#e2e8f0', 0.01), sx, ty, -2.4));
      for (let i = 0; i < 8; i++) {
        const x = sx - 0.72 + i * 0.205;
        let m;
        if (u === 0 && k === 1) { m = new THREE.Group(); m.add(at(box(0.09, 0.19, 0.07, '#f8fafc', 0.01), 0, 0.095, 0)); m.add(at(box(0.092, 0.07, 0.072, '#2563eb', 0.004), 0, 0.09, 0)); if (i === 3) milk = m; }
        else if (u === 1 && k === 0) { m = at(cyl(0.05, 0.042, 0.1, '#fde68a'), 0, 0.05, 0); m.material = mat('#fde68a').clone(); yog.push(m); }
        else if ((i + k) % 3 === 0) m = at(cyl(0.045, 0.045, 0.24, prodColors[(i + k * 3 + u) % 8]), 0, 0.12, 0);
        else m = at(box(0.15, 0.2 + ((i * 7 + k) % 3) * 0.04, 0.12, prodColors[(i * 3 + k + u * 2) % 8], 0.015), 0, 0.11, 0);
        const w = new THREE.Group(); w.add(m); at(w, x, ty + 0.018, -2.36); scene.add(w);
        if (m === milk) milk = w;
      }
    });
  });
  const lbStock = new Label(0.11); lbStock.set('Sữa tươi 180ml · còn 23 hộp', '#ffffff', '#0f2b46'); lbStock.sprite.position.set(-1.3, 1.3, -2.2); scene.add(lbStock.sprite);
  const lbExp = new Label(0.11); lbExp.set('⚠ 2 lô sữa chua sắp hết hạn trong 7 ngày', '#fff1e8', '#c2410c'); lbExp.sprite.position.set(0.8, 0.75, -2.15); scene.add(lbExp.sprite);
  const lbPaid = new Label(0.13); lbPaid.set('Đã nhận 27.000 đồng', '#ffffff', '#0f7d3f', (c, x, y, s) => check(c, x, y, s, '#12a150')); lbPaid.sprite.position.set(1.62, 1.66, -0.15); scene.add(lbPaid.sprite);
  const lbFb = new Label(0.055); lbFb.set('Dán lên trang Facebook của tiệm', '#1877f2', '#ffffff'); lbFb.sprite.position.set(-1.18, 1.38, 0.18); scene.add(lbFb.sprite);

  /* áp phích bay từ màn hình sang điện thoại */
  const poster = document.createElement('canvas'); poster.width = poster.height = 512;
  drawPoster(poster.getContext('2d'), 512, { c1: '#16a34a', c2: '#065f46', badge: 'HÀNG MỚI VỀ', shop: 'NAM LINH MART', title: 'Sữa tươi 180ml', offer: 'Chỉ 8.000đ', foot: 'Mua 10 hộp tặng 1 · Nhắn tin giữ hàng', art: artMilk });
  const ptex = new THREE.CanvasTexture(poster); ptex.colorSpace = THREE.SRGBColorSpace;
  const fly = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: ptex, toneMapped: false, transparent: true })); scene.add(fly);
  const flyFrom = new THREE.Vector3(-0.7, 1.64, 0.0), flyTo = new THREE.Vector3(-1.17, 1.19, 0.17), tmp = new THREE.Vector3();

  const cam = camPath([
    [0, [0.35, 1.92, 2.05], [0.12, 1.24, -0.1]],
    [4.5, [0.35, 1.92, 2.05], [0.12, 1.24, -0.1]],
    [5.5, [1.78, 1.86, -2.15], [1.1, 1.3, -0.3]],
    [8.7, [1.78, 1.86, -2.15], [1.1, 1.3, -0.3]],
    [9.5, [0.5, 1.75, 1.35], [0.05, 1.15, 0.05]],
    [10.9, [0.5, 1.75, 1.35], [0.05, 1.15, 0.05]],
    [11.7, [-0.15, 1.6, -0.45], [-1.05, 1.05, -2.4]],
    [12.5, [-0.15, 1.6, -0.45], [-1.05, 1.05, -2.4]],
    [13.2, [0.05, 1.55, -0.55], [0.6, 0.72, -2.4]],
    [13.9, [0.05, 1.55, -0.55], [0.6, 0.72, -2.4]],
    [14.6, [-0.5, 1.74, 1.18], [-0.5, 1.6, -0.08]],
    [16.0, [-0.5, 1.74, 1.18], [-0.5, 1.6, -0.08]],
    [16.8, [-1.02, 1.48, 0.82], [-1.12, 1.24, 0.1]],
    [20.2, [-1.02, 1.48, 0.82], [-1.12, 1.24, 0.1]],
    [21, [0.35, 1.92, 2.05], [0.12, 1.24, -0.1]],
  ]);

  /* ovr: màn hình minh họa riêng cho từng bước hướng dẫn { pos: [khóa, hàm vẽ], phone: [khóa, hàm vẽ] } */
  function update(t, camera, px, py, ovr = {}) {
    cam(t, camera, 0.025, px, py);

    /* 1. quét mã */
    let n = 0;
    items.forEach((it, i) => {
      const s = SCAN[i];
      const a = lin(t, s - 0.7, s), b = seg(t, s + 0.25, s + 0.85);
      const x = 1.2 + (0.58 - 1.2) * a, z = 0.16;
      it.position.set(x + (FIN[i][0] - x) * b, 1.055 + Math.sin(Math.PI * b) * 0.12, z + (FIN[i][1] - z) * b);
      it.visible = t > s - 0.7;
      it.scale.setScalar(1.0 * Math.min(1, lin(t, s - 0.7, s - 0.45) + 0.001));
      if (t >= s) n = i + 1;
    });
    const scanning = SCAN.some((s) => on(t, s - 0.05, s + 0.28));
    beamM.opacity = scanning ? 0.35 + 0.25 * Math.sin(t * 60) : 0;

    /* màn hình bán hàng */
    const paid = t >= 7.3;
    if (ovr.pos) pos.draw(ovr.pos[0], ovr.pos[1]);
    else if (t < 4.8) pos.draw('sale' + n + (t > 3.6 ? 't' : '') + (t > 4.1 ? 'b' : ''), (c, W, H) => drawSale(c, W, H, n, t > 3.6, t > 4.1));
    else if (t < 9) pos.draw('qr' + paid, (c, W, H) => drawPay(c, W, H, paid));
    else if (t < 14.1) pos.draw('inv' + (t > 11.9) + (t > 12.9), (c, W, H) => drawAfter(c, W, H, t > 11.9, t > 12.9));
    else { const k = Math.max(0, Math.floor((t - 14.3) * 10) / 10); pos.draw('fb' + Math.min(k, 3.2).toFixed(1), (c, W, H) => { drawSaleBg(c, W, H); drawComposer(c, W, H, { sub: 'Sữa tươi 180ml · 8.000đ · ảnh và nội dung đã soạn sẵn', caption: CAPTION }, poster, k); }); }

    /* khách đi vào đầu cảnh, trả tiền xong thì đi ra */
    cus.position.x = 3.2 + (0.95 - 3.2) * seg(t, 0, 0.9) + (3.4 - 0.95) * seg(t, 9.3, 11.2);
    cus.visible = cus.position.x < 3.1;
    cus.position.y = Math.abs(Math.sin(t * 9)) * 0.025 * (on(t, 0, 0.9) || on(t, 9.3, 11.2) ? 1 : 0);
    /* 2. khách quét QR */
    cds.draw('cd' + (t >= 4.9 && t < 9) + paid, (c, W, H) => drawCustomer(c, W, H, t >= 4.9 && t < 9, paid));
    const lift = seg(t, 5.0, 5.9) * (1 - seg(t, 8.6, 9.3));
    arm.rotation.x = -1.35 * lift; arm.position.z = 0.12 * lift;
    tmp.set(cus.position.x + 0.21, 1.08 + 0.34 * lift, -0.98 + 0.36 * lift); cph.position.copy(tmp); cph.rotation.set(-0.15 * lift, Math.PI, 0);
    cph.visible = lift > 0.02;
    const ok = t >= 7.15;
    cps.draw('c' + ok, (c, W, H) => drawBank(c, W, H, ok));
    const talk = on(t, 7.3, 8.9);
    wv.tick(t, talk); wv2.tick(t + 0.3, talk);
    lbPaid.show(seg(t, 7.3, 7.6) * (1 - seg(t, 8.7, 9.0)));

    /* 3. in hóa đơn, kho */
    prn.tick(lin(t, 9.5, 10.7) * (1 - lin(t, 13.6, 13.9)));
    if (milk) { const g = 1 - seg(t, 12.0, 12.5); milk.scale.setScalar(Math.max(0.001, g)); milk.visible = g > 0.01; }
    lbStock.show(seg(t, 12.1, 12.4) * (1 - seg(t, 13.8, 14.1)));
    const hot = seg(t, 12.9, 13.2) * (1 - seg(t, 14.0, 14.3));
    yog.forEach((m, i) => { if (i < 4) { m.material.emissive.setRGB(0.95, 0.4, 0.1); m.material.emissiveIntensity = hot * (0.5 + 0.5 * Math.sin(t * 7)); } });
    lbExp.show(hot);

    /* 4. soạn bài Facebook */
    const f = lin(t, 16.1, 16.9);
    fly.visible = on(t, 16.0, 16.95);
    tmp.lerpVectors(flyFrom, flyTo, seg(t, 16.1, 16.9)); tmp.z += Math.sin(Math.PI * f) * 0.35; tmp.y += Math.sin(Math.PI * f) * 0.12;
    fly.position.copy(tmp); fly.rotation.set(-0.22 * f, 0.35 * f, 0); fly.scale.setScalar((1 - f * 0.62) * Math.max(0.01, pop(t, 16.0, 0.25)));
    fly.material.opacity = 1 - lin(t, 16.75, 16.95);
    const pp = lin(t, 16.9, 19.2);
    if (ovr.phone) ops.draw(ovr.phone[0], ovr.phone[1]);
    else if (t >= 16.9 && t < 20.4) ops.draw('p' + Math.floor(pp * 10), (c, W, H) => drawPhonePost(c, W, H, { avatar: G, shop: 'NAM LINH MART', caption: CAPTION }, poster, pp));
    else ops.draw('lock' + paid + (t > 9), (c, W, H) => drawLock(c, W, H, paid && t < 13.8));
    lbFb.show(seg(t, 17.2, 17.5) * (1 - seg(t, 20.0, 20.3)));
  }

  return { scene, update, dur: DUR, pos, ops };
}

/* ---------- các màn hình ---------- */
export function header(c, W, title, right) {
  c.fillStyle = G; c.fillRect(0, 0, W, 74);
  text(c, 'Digital Shop', 28, 38, 28, '#fff', 800);
  text(c, title, 210, 38, 22, 'rgba(255,255,255,.85)', 600);
  if (right) text(c, right, W - 28, 38, 22, '#fff', 700, 'right');
}
function drawSaleBg(c, W, H) { c.fillStyle = '#f1f5f9'; c.fillRect(0, 0, W, H); header(c, W, 'Quầy 1 · Bán hàng', 'Hóa đơn #128'); }
function drawSale(c, W, H, n, tot, btn) {
  drawSaleBg(c, W, H);
  fillRR(c, 24, 96, W * 0.6, H - 120, 16, '#fff');
  text(c, 'Mặt hàng', 48, 130, 20, '#64748b', 700); text(c, 'Thành tiền', W * 0.6, 130, 20, '#64748b', 700, 'right');
  LINES.slice(0, n).forEach((l, i) => {
    const y = 180 + i * 62; fillRR(c, 36, y - 26, W * 0.6 - 24, 52, 10, i === n - 1 ? '#e7f7ee' : '#f8fafc');
    text(c, l[0], 52, y, 25, '#0f172a', 700); text(c, l[1], W * 0.6 - 4, y, 25, '#0f172a', 800, 'right');
  });
  if (n) text(c, '▮▮▯▮ Quét mã vạch', 48, H - 56, 19, '#12a150', 700);
  const rx = W * 0.6 + 44, rw = W - rx - 24;
  fillRR(c, rx, 96, rw, H - 120, 16, '#fff');
  text(c, 'Tổng tiền', rx + 24, 140, 22, '#64748b', 700);
  text(c, tot ? '27.000 đ' : ['0 đ', '14.000 đ', '22.000 đ', '27.000 đ'][n], rx + 24, 196, 46, '#0f7d3f', 900);
  text(c, 'Khách: Khách lẻ', rx + 24, 254, 20, '#334155', 500);
  fillRR(c, rx + 20, H - 190, rw - 40, 64, 14, btn ? '#0f7d3f' : G); text(c, 'Thanh toán QR', rx + rw / 2, H - 158, 24, '#fff', 800, 'center');
  fillRR(c, rx + 20, H - 110, rw - 40, 56, 14, '#eef2f7'); text(c, 'Tiền mặt', rx + rw / 2, H - 82, 21, '#334155', 700, 'center');
}
function drawPay(c, W, H, paid) {
  drawSaleBg(c, W, H);
  fillRR(c, W * 0.18, 110, W * 0.64, H - 150, 20, '#fff');
  text(c, 'Thanh toán bằng mã VietQR', W / 2, 160, 30, '#0f172a', 800, 'center');
  if (!paid) {
    fakeQR(c, W / 2 - 130, 200, 260, 11);
    text(c, '27.000 đ · Chờ khách chuyển khoản…', W / 2, H - 80, 24, '#64748b', 600, 'center');
  } else {
    c.fillStyle = '#e7f7ee'; c.beginPath(); c.arc(W / 2, 330, 110, 0, 7); c.fill(); check(c, W / 2, 330, 120, G);
    text(c, 'Đã nhận 27.000 đ', W / 2, 500, 42, '#0f7d3f', 900, 'center');
    text(c, 'Tiền về tự xác nhận, loa đọc to', W / 2, 556, 22, '#64748b', 600, 'center');
  }
}
function drawAfter(c, W, H, stock, warn) {
  drawSaleBg(c, W, H);
  fillRR(c, 24, 96, W * 0.46, H - 120, 16, '#fff');
  text(c, 'Hóa đơn #128', 48, 136, 26, '#0f172a', 800);
  fillRR(c, 48, 166, 190, 40, 20, '#e7f7ee'); text(c, '✓ Đã in hóa đơn', 143, 186, 18, '#0f7d3f', 800, 'center');
  LINES.forEach((l, i) => { const y = 250 + i * 50; text(c, l[0], 48, y, 22, '#334155', 600); text(c, l[1], W * 0.46, y, 22, '#0f172a', 800, 'right'); });
  text(c, 'Tổng 27.000 đ', W * 0.46, 420, 28, '#0f7d3f', 900, 'right');
  const x = W * 0.46 + 48, w = W - x - 24;
  fillRR(c, x, 96, w, H - 120, 16, '#fff');
  text(c, 'Kho tự trừ', x + 24, 136, 26, '#0f172a', 800);
  const rows = [['Mì gói', 'còn 86 gói'], ['Sữa tươi 180ml', stock ? 'còn 23 hộp' : 'còn 24 hộp'], ['Nước suối', 'còn 41 chai']];
  rows.forEach((r, i) => { const y = 196 + i * 56; fillRR(c, x + 16, y - 24, w - 32, 48, 10, i === 1 && stock ? '#e7f7ee' : '#f8fafc'); text(c, r[0], x + 32, y, 21, '#334155', 600); text(c, r[1], x + w - 32, y, 21, '#0f172a', 800, 'right'); });
  if (warn) { fillRR(c, x + 16, 390, w - 32, 96, 12, '#fff1e8'); text(c, '⚠ Sữa chua: 2 lô sắp hết hạn', x + 36, 424, 22, '#c2410c', 800); text(c, 'Hạn dùng trong 7 ngày tới', x + 36, 458, 19, '#c2410c', 600); }
}
function drawCustomer(c, W, H, qr, paid) {
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  c.fillStyle = G; c.fillRect(0, 0, W, 56); text(c, 'NAM LINH MART', W / 2, 29, 24, '#fff', 800, 'center');
  if (paid) { check(c, W / 2, 170, 110, G); text(c, 'Cảm ơn quý khách!', W / 2, 290, 32, '#0f7d3f', 800, 'center'); return; }
  if (qr) { fakeQR(c, 40, 86, 240, 11); text(c, 'Tổng', 420, 140, 26, '#64748b', 700, 'center'); text(c, '27.000 đ', 420, 192, 40, '#0f7d3f', 900, 'center'); text(c, 'Quét mã để trả', 420, 250, 22, '#334155', 600, 'center'); return; }
  text(c, 'Xin chào quý khách', W / 2, 190, 30, '#334155', 700, 'center');
}
function drawBank(c, W, H, ok) {
  if (!ok) {
    c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H);
    text(c, 'Quét mã QR', W / 2, 70, 26, '#fff', 700, 'center');
    c.strokeStyle = '#38bdf8'; c.lineWidth = 8; const s = 240, x = (W - s) / 2, y = 230;
    [[x, y, 1, 1], [x + s, y, -1, 1], [x, y + s, 1, -1], [x + s, y + s, -1, -1]].forEach(([a, b, dx, dy]) => { c.beginPath(); c.moveTo(a, b + 50 * dy); c.lineTo(a, b); c.lineTo(a + 50 * dx, b); c.stroke(); });
    fakeQR(c, x + 30, y + 30, s - 60, 11);
    text(c, 'Giữ máy hướng vào mã', W / 2, 560, 22, '#cbd5e1', 600, 'center');
    return;
  }
  c.fillStyle = '#f8fafc'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#e7f7ee'; c.beginPath(); c.arc(W / 2, 250, 90, 0, 7); c.fill(); check(c, W / 2, 250, 100, G);
  text(c, 'Chuyển khoản', W / 2, 390, 30, '#0f172a', 800, 'center'); text(c, 'thành công', W / 2, 430, 30, '#0f172a', 800, 'center');
  text(c, '27.000 đ', W / 2, 510, 44, '#0f7d3f', 900, 'center');
  text(c, 'Đến NAM LINH MART', W / 2, 570, 20, '#64748b', 600, 'center');
}
function drawLock(c, W, H, note) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1e3a5f'); g.addColorStop(1, '#0b1d33'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  text(c, '09:41', W / 2, 150, 72, '#fff', 300, 'center');
  text(c, 'Thứ Năm, 1 tháng 1', W / 2, 210, 22, '#cbd5e1', 500, 'center');
  if (note) { fillRR(c, 20, 280, W - 40, 110, 20, 'rgba(255,255,255,.92)'); fillRR(c, 38, 300, 40, 40, 10, G); text(c, 'Digital Shop', 92, 320, 19, '#0f172a', 800); text(c, 'Đã nhận 27.000 đ · HĐ #128', 38, 362, 20, '#334155', 600, 'left', W - 80); }
}
function drawReceipt(c, W, H) {
  c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
  text(c, 'NAM LINH MART', W / 2, 40, 24, '#111', 800, 'center');
  text(c, 'HÓA ĐƠN #128', W / 2, 76, 18, '#333', 700, 'center');
  c.fillStyle = '#bbb'; c.fillRect(20, 100, W - 40, 2);
  LINES.forEach((l, i) => { const y = 136 + i * 40; text(c, l[0], 20, y, 17, '#222', 600); text(c, l[1], W - 20, y, 17, '#222', 700, 'right'); });
  c.fillRect(20, 262, W - 40, 2);
  text(c, 'Tổng', 20, 296, 21, '#111', 800); text(c, '27.000 đ', W - 20, 296, 21, '#111', 900, 'right');
  text(c, 'Chuyển khoản · Đã nhận', W / 2, 340, 16, '#333', 600, 'center');
  text(c, 'Cảm ơn quý khách!', W / 2, 400, 18, '#333', 700, 'center');
}
function artMilk(c, x, y, s) {
  for (let i = -1; i <= 1; i++) {
    const cx = x + i * 92 * s, h = 150 * s, w = 70 * s;
    c.fillStyle = '#f8fafc'; c.fillRect(cx - w / 2, y - h / 2, w, h);
    c.fillStyle = '#2563eb'; c.fillRect(cx - w / 2, y - 6 * s, w, 46 * s);
    c.beginPath(); c.moveTo(cx - w / 2, y - h / 2); c.lineTo(cx, y - h / 2 - 26 * s); c.lineTo(cx + w / 2, y - h / 2); c.fillStyle = '#e2e8f0'; c.fill();
    text(c, 'SỮA', cx, y + 17 * s, 20 * s, '#fff', 900, 'center');
  }
}
