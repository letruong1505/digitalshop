/* Hướng dẫn sử dụng 3D: cảnh 3D bên trái, các bước bên phải (máy hẹp: cảnh trên, chữ dưới).
   Chạy không cần Internet: three.js gộp sẵn vào huongdan.js. Máy không có WebGL thì chỉ hiện chữ.
   ?text=1 : bản chữ (in ra toàn bộ các bước). ?mode=<id> : chọn nhóm bước (Digital FnB: nhà hàng / đồ uống). */
import * as THREE from 'three';
import { newCache } from './core.js';
import * as canh from './canh.js';
import { TITLE, MODES } from './noidung.js';

const $ = (s) => document.querySelector(s);
const qs = new URLSearchParams(location.search);
/* ?chup=1: dùng khi chụp ảnh giao diện: dừng hoạt cảnh ở khoảnh khắc tiêu biểu của từng bước, máy quay tới ngay */
const CHUP = qs.get('chup') === '1';
let mode = MODES.find((m) => m.id === qs.get('mode')) || MODES[0];

function canGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

/* ---------------------------------------------------------------- bản chữ */
if (qs.get('text') === '1') {
  document.body.classList.add('textmode');
  const doc = $('#doc');
  doc.innerHTML = '<h1>' + TITLE + '</h1>' + MODES.map((m) =>
    (MODES.length > 1 ? '<h2 class="mode">' + m.name + '</h2>' : '') +
    m.steps.map((s, i) => '<section><div class="n">Bước ' + (i + 1) + '</div><h3>' + s.title + '</h3>' + s.html + '</section>').join('')).join('');
} else startGuide();

function startGuide() {
  const stage = $('#stage'), labelsEl = $('#labels'), stepsEl = $('#steps'), bodyEl = $('#body'), countEl = $('#count'), autoBtn = $('#auto'), modesEl = $('#modes');
  $('#title').textContent = TITLE;
  let current = 0, autoOn = false, autoT = 0;

  /* nhóm bước (Digital FnB) */
  if (MODES.length > 1) {
    modesEl.innerHTML = MODES.map((m) => '<button data-m="' + m.id + '">' + m.name + '</button>').join('');
    modesEl.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; mode = MODES.find((m) => m.id === b.dataset.m); current = 0; buildSteps(); go(0, true); };
  } else modesEl.remove();

  function buildSteps() {
    stepsEl.innerHTML = '';
    mode.steps.forEach((s, i) => { const b = document.createElement('button'); b.textContent = i + 1; b.title = s.title; b.onclick = () => go(i, true); stepsEl.appendChild(b); });
    if (modesEl.isConnected) Array.prototype.forEach.call(modesEl.children, (b) => b.classList.toggle('on', b.dataset.m === mode.id));
  }
  function renderPanel() {
    const s = mode.steps[current];
    bodyEl.innerHTML = '<div class="n">Bước ' + (current + 1) + '</div><h2>' + s.title + '</h2>' + s.html;
    bodyEl.scrollTop = 0;
    Array.prototype.forEach.call(stepsEl.children, (b, i) => { b.className = i === current ? 'on' : (i < current ? 'done' : ''); });
    countEl.textContent = (current + 1) + ' / ' + mode.steps.length;
  }
  let onStep = () => {};
  function go(i, manual) {
    current = i; autoT = 0; if (manual && autoOn) autoT = 0;
    renderPanel(); onStep();
  }
  $('#prev').onclick = () => go(Math.max(0, current - 1), true);
  $('#next').onclick = () => go((current + 1) % mode.steps.length, true);
  autoBtn.onclick = () => { autoOn = !autoOn; autoT = 0; autoBtn.classList.toggle('on', autoOn); autoBtn.textContent = autoOn ? 'Đang tự chạy' : 'Tự chạy'; };
  document.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'PageDown') $('#next').click();
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') $('#prev').click();
  });
  buildSteps();

  if (!canGL()) { document.body.classList.add('nogl'); go(0); setInterval(() => { if (autoOn && ++autoT >= 12) go((current + 1) % mode.steps.length); }, 1000); return; }

  /* ---------------------------------------------------------------- cảnh 3D */
  const small = Math.min(screen.width, screen.height) < 700;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: !small, alpha: true, powerPreference: 'default' }); }
  catch (e) { document.body.classList.add('nogl'); go(0); return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = !small; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const cv = renderer.domElement; stage.insertBefore(cv, stage.firstChild);
  newCache();
  const S = canh.build({ shadows: !small });
  S.scene.background = null;
  const camera = new THREE.PerspectiveCamera(42, 1.4, 0.05, 40);
  const probe = new THREE.PerspectiveCamera(42, 1.4, 0.05, 40); /* máy quay theo hoạt cảnh gốc, để lấy điểm nhìn */
  const curP = new THREE.Vector3(), curL = new THREE.Vector3(), desP = new THREE.Vector3(), desL = new THREE.Vector3(), tmp = new THREE.Vector3();
  let first = true;

  function size() {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
    renderer.setSize(w, h, false); camera.aspect = probe.aspect = w / h;
    camera.fov = camera.aspect < 1.2 ? 54 : 42; camera.updateProjectionMatrix();
  }
  size(); window.addEventListener('resize', size);
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(stage);

  /* xoay, phóng to bằng chuột hoặc ngón tay */
  let yaw = 0, pitch = 0, zoom = 1, drag = null, idle = 99;
  const pts = new Map();
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = pts.size === 1 ? [e.clientX, e.clientY] : null; idle = 0; });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); idle = 0;
    if (pts.size === 1) { yaw -= (e.clientX - prev[0]) * 0.006; pitch = Math.max(-0.5, Math.min(0.7, pitch + (e.clientY - prev[1]) * 0.004)); }
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d1 = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const other = [...pts.entries()].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
      if (d0 > 0) zoom = Math.max(0.45, Math.min(2.2, zoom * d0 / d1));
    }
  });
  const up = (e) => { pts.delete(e.pointerId); drag = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom = Math.max(0.45, Math.min(2.2, zoom * (e.deltaY > 0 ? 1.1 : 0.9))); idle = 0; }, { passive: false });
  cv.addEventListener('dblclick', () => { yaw = 0; pitch = 0; zoom = 1; });

  /* nhãn chữ gắn vào vật trong cảnh */
  let tags = [];
  function setTags(list) {
    tags.forEach((t) => t.el.remove()); tags = [];
    (list || []).forEach(([txt, cls, p]) => { const el = document.createElement('div'); el.className = 'tag ' + (cls || ''); el.textContent = txt; labelsEl.appendChild(el); tags.push({ el, p: new THREE.Vector3().fromArray(p) }); });
  }
  function placeTags() {
    const w = stage.clientWidth, h = stage.clientHeight;
    tags.forEach((t) => {
      tmp.copy(t.p).project(camera);
      const vis = tmp.z < 1 && Math.abs(tmp.x) < 1.15 && Math.abs(tmp.y) < 1.15;
      t.el.style.opacity = vis ? 1 : 0;
      if (vis) t.el.style.transform = 'translate(' + ((tmp.x + 1) / 2 * w) + 'px,' + ((1 - tmp.y) / 2 * h) + 'px) translate(-50%,-100%)';
    });
  }

  /* thời gian trong bước: chạy đoạn [a, b] của hoạt cảnh, dừng 1,2 giây rồi lặp lại */
  let lt = 0;
  onStep = () => { lt = 0; yaw = 0; pitch = 0; zoom = 1; setTags(mode.steps[current].tags); };
  function sceneTime(s) {
    if (typeof s.t === 'number') return s.t;
    const [a, b] = s.t, len = b - a + 1.2;
    return a + Math.min(b - a, lt % len);
  }
  function stepLen(s) { return typeof s.t === 'number' ? 12 : Math.max(12, Math.min(22, s.t[1] - s.t[0] + 3)); }

  let last = 0, running = true;
  document.addEventListener('visibilitychange', () => { running = !document.hidden; if (running) { last = 0; requestAnimationFrame(frame); } });
  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    lt += dt; idle += dt;
    if (CHUP) lt = mode.steps[current].shot || 0;
    const s = mode.steps[current];
    if (autoOn && idle > 3) { autoT += dt; if (autoT >= stepLen(s)) go((current + 1) % mode.steps.length); }
    const t = sceneTime(s);
    const ovr = {};
    if (s.pos) ovr.pos = [mode.id + current, s.pos];
    if (s.phone) ovr.phone = [mode.id + current, s.phone];
    S.update(t, probe, 0, 0, ovr);
    if (s.cam === 'scene' || !s.cam) { desP.copy(probe.position); desL.copy(probe.userData.L); }
    else { desP.fromArray(s.cam[0]); desL.fromArray(s.cam[1]); }
    /* xoay quanh điểm nhìn theo thao tác của người xem */
    tmp.subVectors(desP, desL);
    const r = tmp.length() * zoom, az = Math.atan2(tmp.x, tmp.z) + yaw, el = Math.max(-0.2, Math.min(1.35, Math.asin(tmp.y / tmp.length()) + pitch));
    desP.set(desL.x + r * Math.cos(el) * Math.sin(az), desL.y + r * Math.sin(el), desL.z + r * Math.cos(el) * Math.cos(az));
    if (first) { curP.copy(desP); curL.copy(desL); first = false; }
    const k = CHUP ? 1 : 1 - Math.exp(-dt * (pts.size ? 14 : 3.2));
    curP.lerp(desP, k); curL.lerp(desL, k);
    camera.position.copy(curP); camera.lookAt(curL);
    renderer.render(S.scene, camera);
    placeTags();
  }
  go(0);
  requestAnimationFrame(frame);
}
