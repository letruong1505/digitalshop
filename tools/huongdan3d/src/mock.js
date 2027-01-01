/* Vẽ màn hình minh họa cho từng bước hướng dẫn (dữ liệu mẫu, tên cửa hàng hư cấu) */
import { fillRR, text, wrapText, fakeQR, check } from './core.js';

/* th: { name, shop, bg, head, acc, accD, soft } */
export function kit(th) {
  const K = {};
  K.bg = (c, W, H, title, right) => {
    c.fillStyle = th.bg; c.fillRect(0, 0, W, H);
    c.fillStyle = th.head; c.fillRect(0, 0, W, 74);
    text(c, th.name, 28, 38, 28, '#fff', 800);
    text(c, title, th.name.length > 11 ? 220 : 210, 38, 22, 'rgba(255,255,255,.85)', 600);
    text(c, right || th.shop, W - 28, 38, 21, th.headR || '#fff', 700, 'right');
  };
  K.card = (c, x, y, w, h, title) => { fillRR(c, x, y, w, h, 16, '#fff'); if (title) text(c, title, x + 22, y + 34, 24, '#0f172a', 800, 'left', w - 44); };
  K.field = (c, x, y, w, label, val, hot) => {
    text(c, label, x, y, 16, '#64748b', 600, 'left', w);
    fillRR(c, x, y + 14, w, 42, 9, hot ? th.soft : '#f8fafc', hot ? th.acc : '#d9e0e8');
    text(c, val, x + 14, y + 35, 19, '#0f172a', 600, 'left', w - 28);
  };
  K.btn = (c, x, y, w, h, s, pri, hot) => {
    fillRR(c, x, y, w, h, 11, pri ? (hot ? th.accD : th.acc) : '#eef2f7');
    if (hot) { c.save(); c.globalAlpha = 0.35; fillRR(c, x - 5, y - 5, w + 10, h + 10, 14, null, th.acc); c.restore(); }
    text(c, s, x + w / 2, y + h / 2, Math.min(21, h * 0.42), pri ? '#fff' : '#334155', 800, 'center', w - 16);
  };
  K.pill = (c, x, y, s, bg, fg) => { c.font = '700 16px system-ui'; const w = c.measureText(s).width + 26; fillRR(c, x, y - 15, w, 30, 15, bg); text(c, s, x + w / 2, y, 16, fg, 700, 'center'); return w; };
  K.tick = (c, x, y, s, on = true) => { fillRR(c, x, y - 12, 24, 24, 6, on ? th.acc : '#fff', on ? th.acc : '#94a3b8'); if (on) check(c, x + 12, y, 18, '#fff'); text(c, s, x + 36, y, 18, '#1e293b', 600); };
  K.rows = (c, x, y, w, cols, rows, hi = -1, rh = 50) => {
    const tw = cols.reduce((a, b) => a + b[1], 0);
    let cx = x; cols.forEach(([n, cw, al]) => { text(c, n, al === 'r' ? cx + cw * w / tw - 12 : cx + 12, y, 16, '#64748b', 700, al === 'r' ? 'right' : 'left'); cx += cw * w / tw; });
    rows.forEach((r, i) => {
      const yy = y + 36 + i * rh;
      fillRR(c, x, yy - rh / 2 + 4, w, rh - 8, 9, i === hi ? th.soft : (i % 2 ? '#fff' : '#f8fafc'));
      let xx = x; r.forEach((v, j) => {
        const [, cw, al] = cols[j]; const ww = cw * w / tw;
        if (v && typeof v === 'object') { K.pill(c, xx + 10, yy, v[0], v[1], v[2]); }
        else text(c, String(v), al === 'r' ? xx + ww - 12 : xx + 12, yy, 18, '#0f172a', j === 0 ? 700 : 600, al === 'r' ? 'right' : 'left', ww - 20);
        xx += ww;
      });
    });
  };
  K.qr = (c, x, y, s, seed) => fakeQR(c, x, y, s, seed);
  K.text = text; K.wrap = wrapText; K.fillRR = fillRR; K.check = check;

  /* màn Thông tin bản quyền (dùng chung) */
  K.license = (c, W, H) => {
    K.bg(c, W, H, 'Thông tin bản quyền');
    K.card(c, 24, 96, W * 0.58, H - 120, 'Bản quyền');
    K.pill(c, 46, 168, 'Dùng thử', '#e2e8f0', '#334155'); text(c, 'Còn 15 ngày, đầy đủ tính năng', 160, 168, 21, '#0f172a', 700);
    K.btn(c, 46, 212, 230, 56, 'Mua bản quyền', true, true); K.btn(c, 292, 212, 230, 56, 'Nhận mã đã mua');
    wrapText(c, 'Mua xong và chuyển khoản, phần mềm tự nhận mã và kích hoạt (chờ khoảng 1 phút).', 46, 310, 18, '#475569', W * 0.58 - 60, 26);
    K.field(c, 46, 380, W * 0.58 - 190, 'Hoặc dán mã kích hoạt', th.key + '…');
    K.btn(c, W * 0.58 - 128, 394, 110, 42, 'Kích hoạt');
    text(c, 'Mã máy này:', 46, 482, 18, '#64748b', 600); text(c, 'A7F3-92C1-4D0E-88B5', 160, 482, 20, '#0f172a', 800);
    const x = W * 0.58 + 48, w = W - x - 24;
    K.card(c, x, 96, w, 240, 'Hỗ trợ');
    text(c, 'Zalo, điện thoại', x + 22, 166, 16, '#64748b', 600); text(c, '0968.646.853', x + 22, 196, 26, '#0f172a', 800);
    text(c, 'Email', x + 22, 240, 16, '#64748b', 600); text(c, 'hotro@namlinh.com.vn', x + 22, 268, 21, '#0f172a', 700, 'left', w - 44);
    text(c, 'Từ 8:00 đến 18:00', x + 22, 306, 17, '#64748b', 600);
    K.card(c, x, 356, w, H - 380, 'Giới thiệu & giấy phép');
    wrapText(c, th.name + ' · Điều khoản sử dụng, giấy phép bên thứ ba', x + 22, 424, 17, '#475569', w - 44, 25);
    K.btn(c, x + 22, H - 90, w - 44, 50, 'Xem điều khoản sử dụng');
  };
  /* màn Nhân viên & mã PIN */
  K.staff = (c, W, H) => {
    K.bg(c, W, H, 'Cài đặt · Nhân viên & mã PIN');
    K.card(c, 24, 96, W - 48, H - 120, 'Nhân viên & mã PIN');
    K.rows(c, 46, 170, W - 92, [['Tên', 3], ['Vai trò', 3], ['Nơi đăng nhập', 3], ['', 2, 'r']], [
      ['Chị Lan', 'Chủ cửa hàng', 'Mọi nơi', 'Đổi PIN / sửa'], ['Minh', 'Thu ngân', 'Mạng nội bộ', 'Đổi PIN / sửa'], ['Hùng', 'Thủ kho', 'Mạng nội bộ', 'Đổi PIN / sửa'], ['Thảo', 'Kế toán', 'Cho xem từ xa', 'Đổi PIN / sửa'],
    ], 1, 58);
    K.btn(c, 46, H - 150, 250, 54, '+ Thêm nhân viên', true, true);
    wrapText(c, 'Mỗi nhân viên có vai trò và mã PIN riêng, có thể tick thêm hoặc bớt từng quyền.', 320, H - 123, 18, '#475569', W - 380, 26);
  };
  return K;
}

/* màn hình điện thoại: tin nhắn khách đặt hàng */
export function drawChat(c, W, H, name, lines, acc) {
  c.fillStyle = '#eef3f8'; c.fillRect(0, 0, W, H);
  c.fillStyle = acc; c.fillRect(0, 0, W, 90);
  text(c, name, 24, 56, 24, '#fff', 800, 'left', W - 48);
  let y = 130;
  lines.forEach(([me, s]) => {
    c.font = '500 19px system-ui';
    const w = Math.min(W - 90, c.measureText(s).width + 36);
    const h = Math.ceil(c.measureText(s).width / (W - 126)) * 26 + 24;
    fillRR(c, me ? W - w - 18 : 18, y, w, h, 16, me ? '#d1fae5' : '#fff');
    wrapText(c, s, (me ? W - w - 18 : 18) + 18, y + 24, 19, '#0f172a', w - 36, 26);
    y += h + 14;
  });
}

/* điện thoại mở phần mềm qua wifi */
export function drawPhoneApp(c, W, H, name, acc, items) {
  c.fillStyle = '#f1f5f9'; c.fillRect(0, 0, W, H);
  c.fillStyle = acc; c.fillRect(0, 0, W, 90); text(c, name, 24, 56, 25, '#fff', 800);
  fillRR(c, 16, 108, W - 32, 52, 12, '#fff', '#d9e0e8'); text(c, 'Tìm hoặc quét mã…', 32, 134, 18, '#94a3b8', 500);
  items.forEach((it, i) => { const y = 178 + i * 74; fillRR(c, 16, y, W - 32, 62, 12, '#fff'); text(c, it[0], 32, y + 22, 19, '#0f172a', 700, 'left', W - 150); text(c, it[1], 32, y + 46, 15, '#64748b', 600); text(c, it[2], W - 32, y + 31, 19, acc, 800, 'right'); });
  fillRR(c, 16, H - 92, W - 32, 64, 14, acc); text(c, 'Cùng wifi với máy tính tiền', W / 2, H - 60, 18, '#fff', 700, 'center');
}
