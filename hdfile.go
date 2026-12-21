package main

// Lưu file hóa đơn mua vào ra ổ đĩa: XML gốc (bản có giá trị pháp lý) và PDF bản thể hiện do Digital Shop dựng từ dữ liệu hóa đơn.
// Thư mục: <thư mục dữ liệu>/HoaDonMuaVao/<năm-tháng>/<MST người bán>_<ký hiệu>_<số>.xml|pdf

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
)

const hdFolder = "HoaDonMuaVao"

var reUnsafeName = regexp.MustCompile(`[^A-Za-z0-9._-]+`)

func hdBase(inv *InInvoice) string {
	n := strings.TrimLeft(strings.TrimSpace(inv.No), "0")
	if n == "" { n = "0" }
	s := reUnsafeName.ReplaceAllString(strings.TrimSpace(inv.SellerMST)+"_"+strings.ToUpper(strings.TrimSpace(inv.Form+inv.Serial))+"_"+n, "")
	if s == "" { s = "hoadon" }
	return s
}

func hdMonth(inv *InInvoice) string {
	if len(inv.Date) >= 7 && inv.Date[4] == '-' { return reUnsafeName.ReplaceAllString(inv.Date[:7], "") }
	return "khac"
}

func hdDirOf(root string, inv *InInvoice) string { return filepath.Join(root, hdFolder, hdMonth(inv)) }

// hdHave liệt kê tên các hóa đơn đã có file PDF (khóa: phần tên không đuôi).
func hdHave(root string) map[string]bool {
	have := map[string]bool{}
	if root == "" { return have }
	ms, _ := filepath.Glob(filepath.Join(root, hdFolder, "*", "*.pdf"))
	for _, p := range ms { have[strings.TrimSuffix(filepath.Base(p), ".pdf")] = true }
	return have
}

// hdSave ghi XML gốc (nếu có) và PDF. Chỉ ghi đè khi chưa có file.
func hdSave(root string, inv *InInvoice, rawXML []byte) error {
	if root == "" { return nil }
	dir := hdDirOf(root, inv)
	if err := os.MkdirAll(dir, 0o755); err != nil { return err }
	base := filepath.Join(dir, hdBase(inv))
	if len(rawXML) > 0 {
		if _, err := os.Stat(base + ".xml"); err != nil {
			if err := writeFileAtomic(base+".xml", rawXML); err != nil { return err }
		}
	}
	if _, err := os.Stat(base + ".pdf"); err != nil {
		pdf, err := invoicePDF(inv, len(rawXML) > 0 || fileExists(base+".xml"))
		if err != nil { return err }
		return writeFileAtomic(base+".pdf", pdf)
	}
	return nil
}

func fileExists(p string) bool { _, err := os.Stat(p); return err == nil }

func writeFileAtomic(p string, b []byte) error {
	tmp := p + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil { return err }
	return os.Rename(tmp, p)
}

// hdXMLPath trả đường dẫn file XML gốc đã lưu của hóa đơn (rỗng nếu chưa có).
func hdXMLPath(root string, inv *InInvoice) string {
	if root == "" { return "" }
	p := filepath.Join(hdDirOf(root, inv), hdBase(inv)+".xml")
	if fileExists(p) { return p }
	return ""
}

func pdfNum(x float64) string {
	neg := x < 0
	if neg { x = -x }
	s := strconv.FormatFloat(x, 'f', 3, 64)
	s = strings.TrimRight(strings.TrimRight(s, "0"), ".")
	ip, fp := s, ""
	if i := strings.IndexByte(s, '.'); i >= 0 { ip, fp = s[:i], s[i+1:] }
	var b strings.Builder
	for i, c := range ip {
		if i > 0 && (len(ip)-i)%3 == 0 { b.WriteByte('.') }
		b.WriteRune(c)
	}
	r := b.String()
	if fp != "" { r += "," + fp }
	if neg { r = "-" + r }
	return r
}

// invoicePDF dựng bản thể hiện của hóa đơn từ dữ liệu đã đọc.
func invoicePDF(inv *InInvoice, hasXML bool) ([]byte, error) {
	d, err := newPDF()
	if err != nil { return nil, err }
	const mx, top, bottom = 40.0, 44.0, 800.0
	R := d.W - mx
	y := top
	title := strings.ToUpper(firstNonEmpty(inv.Title, "Hóa đơn điện tử"))
	d.text(d.W/2, y, title, true, 15, 2)
	y += 18
	d.text(d.W/2, y, "Ngày "+fmtDateVN(inv.Date), false, 10, 2)
	y += 14
	d.text(d.W/2, y, fmt.Sprintf("Mẫu số: %s   Ký hiệu: %s   Số: %s", inv.Form, inv.Serial, inv.No), false, 10, 2)
	y += 12
	d.line(mx, y, R, y, 0.6)
	y += 16
	field := func(label, val string) {
		if strings.TrimSpace(val) == "" { return }
		lw := d.width(label, false, 9.5) + 4
		ls := d.wrap(val, true, 9.5, R-mx-lw)
		d.text(mx, y, label, false, 9.5, 0)
		for _, l := range ls { d.text(mx+lw, y, l, true, 9.5, 0); y += 12.5 }
	}
	field("Đơn vị bán hàng:", inv.SellerName)
	field("Mã số thuế:", inv.SellerMST)
	field("Địa chỉ:", inv.SellerAddr)
	y += 4
	field("Người mua / đơn vị mua:", inv.BuyerName)
	field("Mã số thuế:", inv.BuyerMST)
	field("Hình thức thanh toán:", inv.Pay)
	y += 6
	// bảng hàng hóa
	cols := []struct {
		x, w  float64
		title string
		right bool
	}{{mx, 24, "STT", false}, {mx + 24, 205, "Tên hàng hóa, dịch vụ", false}, {mx + 229, 40, "ĐVT", false}, {mx + 269, 50, "Số lượng", true}, {mx + 319, 70, "Đơn giá", true}, {mx + 389, 80, "Thành tiền", true}, {mx + 469, R - mx - 469, "Thuế", true}}
	header := func() {
		d.rectFill(mx, y-9, R-mx, 15, 0.9)
		for _, c := range cols {
			if c.right { d.text(c.x+c.w-3, y+2, c.title, true, 9, 1) } else { d.text(c.x+3, y+2, c.title, true, 9, 0) }
		}
		y += 9
	}
	header()
	stt := 0
	for _, l := range inv.Lines {
		name := l.Name
		switch l.Kind {
		case 2: name += " (khuyến mại)"
		case 3: name += " (chiết khấu)"
		case 4: name += " (ghi chú)"
		}
		ls := d.wrap(name, false, 9, cols[1].w-6)
		h := float64(len(ls))*11.5 + 5
		if y+h > bottom-60 { d.newPage(); y = top + 10; header() }
		if l.Kind == 1 || l.Kind == 2 { stt++; d.text(cols[0].x+3, y+9, strconv.Itoa(stt), false, 9, 0) }
		for i, t := range ls { d.text(cols[1].x+3, y+9+float64(i)*11.5, t, false, 9, 0) }
		d.text(cols[2].x+3, y+9, l.Unit, false, 9, 0)
		if l.Kind != 4 {
			if l.Kind != 3 {
				d.text(cols[3].x+cols[3].w-3, y+9, pdfNum(l.Qty), false, 9, 1)
				d.text(cols[4].x+cols[4].w-3, y+9, pdfNum(l.Price), false, 9, 1)
			}
			d.text(cols[5].x+cols[5].w-3, y+9, pdfNum(l.Amount), false, 9, 1)
			d.text(cols[6].x+cols[6].w-3, y+9, l.RateTx, false, 9, 1)
		}
		y += h
		d.line(mx, y-1, R, y-1, 0.2)
	}
	y += 8
	if y+60 > bottom-20 { d.newPage(); y = top + 10 }
	tot := func(label string, v float64, bold bool) {
		d.text(R-130, y, label, bold, 10, 1)
		d.text(R, y, pdfNum(v), bold, 10, 1)
		y += 14
	}
	tot("Cộng tiền hàng:", inv.Pre, false)
	tot("Tiền thuế GTGT:", inv.VAT, false)
	tot("Tổng tiền thanh toán:", inv.Total, true)
	note := "Bản thể hiện này do phần mềm Digital Shop dựng từ dữ liệu hóa đơn lấy từ cổng hoadondientu.gdt.gov.vn để xem và lưu trữ."
	if hasXML { note += " File XML gốc (bản có giá trị pháp lý) được lưu cùng thư mục, cùng tên file." } else { note += " Không phải bản gốc có chữ ký số; bản gốc là file XML." }
	yy := bottom - 12.0
	ls := d.wrap(note, false, 8, R-mx)
	yy -= float64(len(ls)-1) * 10
	for _, l := range ls { d.text(mx, yy, l, false, 8, 0); yy += 10 }
	return d.bytes("Hóa đơn " + inv.Form + inv.Serial + " số " + inv.No), nil
}
