/* Nội dung hướng dẫn Digital Shop: các bước, góc máy quay, màn hình minh họa (cửa hàng mẫu NAM LINH MART) */
import { kit, drawChat, drawPhoneApp } from './mock.js';

export const TITLE = 'Digital Shop';
const G = '#12a150', GD = '#0f7d3f';
const K = kit({ name: 'Digital Shop', shop: 'NAM LINH MART', bg: '#f1f5f9', head: G, acc: G, accD: GD, soft: '#e7f7ee', key: 'DS1.' });
const B = (t, c) => '<b class="btn' + (c ? ' ' + c : '') + '">' + t + '</b>';

/* vị trí vật trong cảnh */
const MON = [[-0.2, 1.86, 1.32], [-0.38, 1.58, -0.08]];
const P_MON = [-0.45, 2.0, -0.06], P_PRN = [0.12, 1.2, 0.2], P_CD = [1.5, 1.72, -0.16], P_PHONE = [-1.18, 1.36, 0.15], P_SCAN = [0.58, 1.12, 0.16];

function settings(c, W, H) {
  K.bg(c, W, H, 'Cài đặt');
  K.card(c, 24, 96, 540, 250, 'Cửa hàng');
  K.field(c, 46, 162, 496, 'Tên cửa hàng (in trên hóa đơn)', 'NAM LINH MART', true);
  K.field(c, 46, 240, 236, 'Điện thoại', '0912 345 678'); K.field(c, 306, 240, 236, 'Địa chỉ', 'Xóm 3, xã Hùng Châu');
  K.card(c, 24, 362, 540, H - 386, 'Nhận chuyển khoản (VietQR)');
  K.field(c, 46, 428, 300, 'Ngân hàng', 'MB Bank'); K.field(c, 46, 506, 300, 'Số tài khoản', '0123 456 789'); K.field(c, 46, 584, 300, 'Chủ tài khoản', 'NGUYEN THI LAN');
  K.qr(c, 380, 440, 150, 9); K.text(c, 'Mã thử 10.000đ', 455, 622, 16, '#64748b', 600, 'center');
  K.card(c, 588, 96, W - 612, 330, 'In hóa đơn');
  K.field(c, 610, 162, W - 656, 'Khổ giấy', 'K80 (máy in nhiệt 80mm)');
  K.field(c, 610, 240, W - 656, 'Máy in phiếu', 'XP-80C');
  K.tick(c, 612, 326, 'Tự cắt giấy sau mỗi phiếu'); K.tick(c, 612, 366, 'Tự in hóa đơn sau mỗi lần thanh toán');
  K.card(c, 588, 442, W - 612, H - 466, 'Bán hàng & kho');
  K.tick(c, 612, 508, 'Không cho bán hàng đã hết hạn'); K.tick(c, 612, 548, 'Nhân viên được sửa giá', false);
  K.btn(c, W - 234, H - 92, 186, 52, 'Lưu cài đặt', true, true);
}
function products(c, W, H) {
  K.bg(c, W, H, 'Hàng hóa');
  K.btn(c, 24, 92, 190, 48, '+ Mặt hàng', true, true); K.btn(c, 228, 92, 150, 48, '+ Combo'); K.btn(c, 392, 92, 210, 48, 'Nhập ảnh hàng loạt');
  ['Tất cả', 'Sắp hết', 'Cận date', 'Có lô hết hạn'].forEach((s, i) => K.pill(c, 640 + i * 124, 116, s, i === 2 ? '#fff1e8' : '#e2e8f0', i === 2 ? '#c2410c' : '#334155'));
  K.card(c, 24, 156, W - 48, H - 180);
  K.rows(c, 46, 190, W - 92, [['Mặt hàng', 4], ['Mã vạch', 3], ['Giá bán', 2, 'r'], ['Tồn', 2, 'r'], ['Hạn dùng gần nhất', 3]], [
    ['Sữa tươi 180ml', '8934673 …', '8.000', '24 hộp', ['15/02/2027', '#e7f7ee', GD]],
    ['Sữa chua có đường', '8934841 …', '7.000', '36 hộp', ['07/01/2027 · còn 6 ngày', '#fff1e8', '#c2410c']],
    ['Mì gói tôm chua cay', '8934563 …', '7.000', '86 gói', ['10/08/2027', '#e7f7ee', GD]],
    ['Nước suối 500ml', '8935049 …', '5.000', '41 chai', ['20/11/2027', '#e7f7ee', GD]],
    ['Bánh quy bơ hộp', '8936036 …', '45.000', '9 hộp', ['02/03/2027', '#e7f7ee', GD]],
    ['Dầu ăn 1 lít', '8936017 …', '52.000', '14 chai', ['30/06/2027', '#e7f7ee', GD]],
  ], 1, 62);
}
function zalo(c, W, H) {
  K.bg(c, W, H, 'Đơn đặt / Zalo');
  K.card(c, 24, 96, 520, H - 120, 'Dán tin nhắn từ nhóm Zalo');
  K.fillRR(c, 46, 150, 476, 190, 12, '#f8fafc', '#d9e0e8');
  K.wrap(c, 'Chị Hoa xóm 3: mai cho chị 1 vỉ trứng, 10 gói mì tôm chua cay, 2 chai dầu ăn', 64, 184, 20, '#0f172a', 440, 30);
  K.btn(c, 46, 360, 160, 52, 'Tách đơn', true, true);
  K.text(c, 'Phần mềm tự nhận ra tên hàng và số lượng.', 46, 450, 18, '#475569', 600, 'left', 476);
  K.card(c, 24, 480, 520, H - 504); K.text(c, 'Khách nợ: Chị Hoa xóm 3', 46, 520, 20, '#0f172a', 800); K.text(c, '120.000 đ', 46, 556, 26, '#c2410c', 900);
  K.btn(c, 250, 522, 272, 46, 'Thu nợ khách'); K.btn(c, 250, 578, 272, 46, 'Mã QR trả nợ');
  const x = 568, w = W - x - 24;
  K.card(c, x, 96, w, H - 120, 'Đơn của Chị Hoa xóm 3');
  K.pill(c, x + 22, 164, 'Giao ngày mai', '#e7f7ee', GD);
  K.rows(c, x + 22, 210, w - 44, [['Mặt hàng', 5], ['SL', 1, 'r'], ['Tiền', 2, 'r']], [['Trứng gà vỉ 10', '1', '35.000'], ['Mì gói tôm chua cay', '10', '70.000'], ['Dầu ăn 1 lít', '2', '104.000']], -1, 56);
  K.text(c, 'Tổng 209.000 đ', x + w - 22, 446, 28, GD, 900, 'right');
  K.btn(c, x + 22, H - 100, (w - 58) / 2, 56, 'Lưu đơn', true, true); K.btn(c, x + 36 + (w - 58) / 2, H - 100, (w - 58) / 2, 56, 'Bán / giao');
}
function report(c, W, H) {
  K.bg(c, W, H, 'Báo cáo · 7 ngày');
  [['Doanh thu', '18.640.000 đ'], ['Lãi gộp', '3.215.000 đ'], ['Số hóa đơn', '412']].forEach(([a, b], i) => { const x = 24 + i * ((W - 48 + 16) / 3); K.card(c, x, 96, (W - 48 - 32) / 3, 110); K.text(c, a, x + 22, 130, 18, '#64748b', 700); K.text(c, b, x + 22, 172, 30, i === 1 ? GD : '#0f172a', 900); });
  K.card(c, 24, 222, W * 0.62, H - 246, 'Doanh thu theo ngày');
  const v = [2.1, 2.6, 2.3, 3.0, 2.4, 3.4, 2.8], bw = (W * 0.62 - 90) / 7;
  v.forEach((n, i) => { const h = n / 3.4 * (H - 390); const x = 50 + i * bw; K.fillRR(c, x, H - 64 - h, bw - 18, h, 8, i === 5 ? GD : '#9bd8b5'); K.text(c, ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][i], x + (bw - 18) / 2, H - 44, 16, '#64748b', 700, 'center'); });
  const x = W * 0.62 + 48, w = W - x - 24;
  K.card(c, x, 222, w, H - 246, 'Bán chạy');
  [['Mì gói tôm chua cay', '312 gói'], ['Nước suối 500ml', '190 chai'], ['Sữa tươi 180ml', '164 hộp'], ['Bánh mì que', '120 cái']].forEach(([a, b], i) => { const y = 290 + i * 52; K.text(c, a, x + 22, y, 18, '#1e293b', 600, 'left', w - 150); K.text(c, b, x + w - 22, y, 18, '#0f172a', 800, 'right'); });
  K.btn(c, x + 22, H - 96, w - 44, 52, 'Xuất Excel', true, true);
}

const STEPS = [
  { title: 'Cài đặt cửa hàng', t: 0.2, cam: MON, pos: settings,
    tags: [['Máy in phiếu', '', P_PRN], ['Màn hình cho khách', '', P_CD]],
    html: '<ol><li>Vào mục <b>Cài đặt</b>.</li><li>Phần <b>Cửa hàng</b>: nhập tên, điện thoại, địa chỉ để in trên hóa đơn.</li>' +
      '<li>Phần <b>Nhận chuyển khoản (VietQR)</b>: chọn ngân hàng, nhập số tài khoản và chủ tài khoản. Quét mã thử 10.000đ bằng app ngân hàng để kiểm tra.</li>' +
      '<li>Phần <b>In hóa đơn</b>: chọn khổ K80 hoặc K58, chọn máy in phiếu, bấm ' + B('In thử') + '.</li><li>Bấm ' + B('Lưu cài đặt', 'pri') + '.</li></ol>' +
      '<div class="tip">Mục Cài đặt và Thông tin bản quyền chỉ chủ cửa hàng mở được.</div>' },
  { title: 'Hàng hóa, nhập hàng và hạn dùng', t: 0.2, cam: [[-0.05, 2.05, 1.85], [-0.55, 1.3, -1.25]], pos: products,
    tags: [['Mỗi lô có hạn dùng riêng', 'amber', [1.2, 0.72, -2.2]], ['Quét mã vạch khi nhập hàng', 'sea', [1.2, 1.7, -2.3]]],
    html: '<ol><li>Mục <b>Hàng hóa</b>: bấm ' + B('+ Mặt hàng', 'pri') + ', nhập tên, giá bán, đơn vị, quét mã vạch vào ô mã.</li>' +
      '<li>Mục <b>Nhập hàng</b>: bấm ' + B('+ Phiếu nhập', 'pri') + ', quét hoặc gõ tên hàng, nhập số lượng, giá nhập và <b>hạn dùng</b> của lô, rồi bấm ' + B('Lưu phiếu nhập', 'grn') + '.</li>' +
      '<li>Đã có danh sách hàng trong Excel (KiotViet, MISA): dùng mục <b>Nhập từ Excel</b>.</li></ol>' +
      '<div class="tip">Ở mục Hàng hóa, bấm nút lọc <b>Cận date</b> để xem các lô sắp hết hạn.</div>' },
  { title: 'Bán hàng bằng mã vạch', t: [0, 4.7], cam: 'scene', shot: 4.0,
    tags: [['Máy quét mã vạch', 'sea', P_SCAN]],
    html: '<ol><li>Vào mục <b>Bán hàng</b>, quét mã vạch từng món. Không có mã thì gõ tên vào ô tìm (phím F2).</li>' +
      '<li>Tổng tiền cộng dần theo từng món quét.</li><li>Muốn ghi nợ hoặc tích điểm, chọn khách ở ô tìm khách (phím F8).</li>' +
      '<li>Chọn cách trả: ' + B('Tiền mặt') + ', ' + B('Chuyển khoản') + ' hoặc ' + B('Ghi nợ') + '.</li></ol>' },
  { title: 'Thu tiền bằng mã VietQR', t: [4.8, 9.2], cam: 'scene', shot: 3.0,
    html: '<ol><li>Chọn ' + B('Chuyển khoản') + ': mã VietQR có sẵn số tiền hiện trên máy và trên <b>màn hình cho khách</b>.</li>' +
      '<li>Khách quét mã bằng app ngân hàng.</li>' +
      '<li>Nếu bật <b>Tự xác nhận khi tiền chuyển khoản về</b> (Cài đặt, qua SePay hoặc payOS), phần mềm báo “Đã nhận tiền” kèm tiếng ting. Tích thêm <b>Đọc to</b> thì loa đọc số tiền vừa về.</li></ol>' +
      '<div class="tip">Chưa bật tự xác nhận thì thu ngân xem app ngân hàng rồi hoàn tất hóa đơn.</div>' },
  { title: 'In hóa đơn và kho tự trừ', t: [9.4, 14.1], cam: 'scene', shot: 4.0,
    html: '<ol><li>Bấm ' + B('In hóa đơn') + ', hoặc tích <b>Tự in hóa đơn sau mỗi lần thanh toán</b> trong Cài đặt.</li>' +
      '<li>Bán xong, tồn kho tự trừ theo từng mặt hàng.</li>' +
      '<li>Lô sắp hết hạn được báo màu cam, đỏ. Số ngày báo trước đặt ở Cài đặt, phần <b>Bán hàng & kho</b>.</li>' +
      '<li>Định kỳ vào mục <b>Kiểm kho</b>, bấm ' + B('+ Phiếu kiểm kho', 'pri') + ', nhập số đếm thực tế để phần mềm ghi chênh lệch.</li></ol>' },
  { title: 'Đơn Zalo, khách hàng và sổ nợ', t: 0.2, cam: [[-0.7, 1.78, 1.4], [-0.78, 1.45, -0.05]], pos: zalo,
    phone: (c, W, H) => drawChat(c, W, H, 'Nhóm khách quen', [[0, 'Chị Hoa xóm 3: mai cho chị 1 vỉ trứng, 10 gói mì tôm chua cay, 2 chai dầu ăn'], [1, 'Dạ em ghi rồi ạ, sáng mai chị qua lấy nhé'], [0, 'Anh Tuấn: 2 thùng nước suối, chiều 5h qua lấy']], '#2563eb'),
    tags: [['Tin nhắn khách đặt hàng', 'sea', P_PHONE]],
    html: '<ol><li>Khách nhắn đặt hàng: sao chép tin nhắn, dán vào ô <b>Dán tin nhắn từ nhóm Zalo</b> ở mục <b>Đơn đặt / Zalo</b>, bấm ' + B('Tách đơn', 'pri') + '.</li>' +
      '<li>Phần mềm tự nhận ra tên hàng và số lượng. Kiểm tra lại rồi bấm ' + B('Lưu đơn', 'grn') + '.</li>' +
      '<li>Khách đến lấy, bấm ' + B('Bán / giao') + ' trên đơn.</li>' +
      '<li>Mục <b>Khách hàng</b>: xem ai đang nợ, bấm ' + B('Thu nợ khách') + ', gửi ' + B('Mã QR trả nợ') + ' hoặc sao chép tin nhắn nhắc nợ.</li></ol>' },
  { title: 'Báo cáo và sổ quỹ', t: 0.2, cam: MON, pos: report,
    html: '<ol><li>Mục <b>Báo cáo</b>: doanh thu, lãi, hàng bán chạy theo ngày, tuần, tháng hoặc khoảng tự chọn.</li>' +
      '<li>Bấm ' + B('Xuất Excel', 'grn') + ' để gửi kế toán.</li>' +
      '<li>Mục <b>Sổ quỹ</b>: ghi các khoản thu, chi. Cuối ngày đối chiếu tiền mặt trong két với số trên máy.</li></ol>' +
      '<div class="tip">Chỉ người có quyền xem giá vốn mới thấy lãi.</div>' },
  { title: 'Combo, khuyến mãi và bài Facebook', t: [14.6, 20.4], cam: 'scene', shot: 3.0,
    html: '<ol><li>Mục <b>Combo & khuyến mãi</b>: bấm ' + B('+ Tạo combo', 'pri') + ' hoặc đặt chiến dịch giá theo thời gian.</li>' +
      '<li>Ở form mặt hàng hoặc khuyến mãi, bấm ' + B('Soạn bài Facebook') + ': ảnh và nội dung được soạn sẵn.</li>' +
      '<li>Bấm ' + B('Sao chép và mở Facebook', 'pri') + ', dán vào trang của cửa hàng rồi đăng.</li></ol>' },
  { title: 'Nhân viên, điện thoại và màn hình khách', t: 0.2, cam: [[0.15, 2.35, 3.05], [0.15, 1.2, -0.2]], pos: K.staff,
    phone: (c, W, H) => drawPhoneApp(c, W, H, 'Digital Shop', G, [['Sữa tươi 180ml', 'còn 24 hộp', '8.000'], ['Mì gói tôm chua cay', 'còn 86 gói', '7.000'], ['Nước suối 500ml', 'còn 41 chai', '5.000'], ['Bánh quy bơ hộp', 'còn 9 hộp', '45.000']]),
    tags: [['Điện thoại bán hàng cùng wifi', 'sea', P_PHONE], ['Màn hình cho khách', '', P_CD], ['Máy tính tiền', '', P_MON]],
    html: '<ol><li>Cài đặt, phần <b>Nhân viên & mã PIN</b>: bấm ' + B('+ Thêm nhân viên', 'pri') + ', chọn vai trò (thu ngân, thủ kho, kế toán, quản lý) và đặt mã PIN.</li>' +
      '<li>Điện thoại cài ứng dụng Digital Shop, bắt cùng wifi với máy tính tiền là bán hàng, xem tồn kho được ngay.</li>' +
      '<li>Màn hình cho khách: bấm ' + B('Cài màn hình khách') + ' trong Cài đặt. Dùng màn hình thứ hai hoặc máy tính bảng cũ đặt ở quầy.</li></ol>' },
  { title: 'Thông tin bản quyền và hỗ trợ', t: 0.2, cam: MON, pos: K.license,
    html: '<ol><li>Phần mềm cho dùng thử 15 ngày, đầy đủ tính năng.</li>' +
      '<li>Vào mục <b>Thông tin bản quyền</b>, bấm ' + B('Mua bản quyền', 'pri') + '. Chuyển khoản xong, phần mềm tự nhận mã và kích hoạt trong khoảng 1 phút. Chưa thấy thì bấm ' + B('Nhận mã đã mua') + '.</li>' +
      '<li>Cập nhật phần mềm ở mục <b>Cài đặt</b>. Dữ liệu bán hàng được giữ nguyên.</li></ol>' +
      '<div class="tip">Hỗ trợ: Zalo 0968.646.853, email hotro@namlinh.com.vn, từ 8:00 đến 18:00.</div>' },
];

export const MODES = [{ id: 'shop', name: 'Digital Shop', steps: STEPS }];
