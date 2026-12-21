package main

// Dựng file PDF đơn giản (chữ Unicode, tiếng Việt đủ dấu) bằng thư viện chuẩn của Go.
// Phông Liberation Sans (giấy phép SIL OFL, xem pdffonts/LICENSE.txt) được nhúng vào chương trình
// và chỉ giữ lại những ký tự thật sự dùng trong từng file PDF để file nhẹ.

import (
	"bytes"
	"compress/zlib"
	"embed"
	"encoding/binary"
	"fmt"
	"sort"
	"strings"
	"sync"
)

//go:embed pdffonts/*.ttf
var pdfFontFS embed.FS

type ttfFont struct {
	data     []byte
	tables   map[string][]byte
	upem     int
	nGlyphs  int
	locaLong bool
	cmap     map[rune]uint16
	adv      []uint16
}

var (
	pdfFontMu    sync.Mutex
	pdfFontCache = map[string]*ttfFont{}
)

func loadTTF(file string) (*ttfFont, error) {
	pdfFontMu.Lock()
	defer pdfFontMu.Unlock()
	if f := pdfFontCache[file]; f != nil { return f, nil }
	b, err := pdfFontFS.ReadFile("pdffonts/" + file)
	if err != nil { return nil, err }
	f := &ttfFont{data: b, tables: map[string][]byte{}}
	if len(b) < 12 { return nil, fmt.Errorf("phông lỗi") }
	n := int(binary.BigEndian.Uint16(b[4:]))
	for i := 0; i < n; i++ {
		o := 12 + i*16
		tag := string(b[o : o+4])
		off, ln := int(binary.BigEndian.Uint32(b[o+8:])), int(binary.BigEndian.Uint32(b[o+12:]))
		if off+ln > len(b) { return nil, fmt.Errorf("phông lỗi") }
		f.tables[tag] = b[off : off+ln]
	}
	head, maxp, hhea, hmtx := f.tables["head"], f.tables["maxp"], f.tables["hhea"], f.tables["hmtx"]
	if head == nil || maxp == nil || hhea == nil || hmtx == nil || f.tables["glyf"] == nil || f.tables["loca"] == nil || f.tables["cmap"] == nil { return nil, fmt.Errorf("phông thiếu bảng") }
	f.upem = int(binary.BigEndian.Uint16(head[18:]))
	f.locaLong = binary.BigEndian.Uint16(head[50:]) != 0
	f.nGlyphs = int(binary.BigEndian.Uint16(maxp[4:]))
	nh := int(binary.BigEndian.Uint16(hhea[34:]))
	f.adv = make([]uint16, f.nGlyphs)
	var last uint16
	for g := 0; g < f.nGlyphs; g++ {
		if g < nh && g*4+2 <= len(hmtx) { last = binary.BigEndian.Uint16(hmtx[g*4:]) }
		f.adv[g] = last
	}
	f.cmap = map[rune]uint16{}
	cm := f.tables["cmap"]
	nt := int(binary.BigEndian.Uint16(cm[2:]))
	for i := 0; i < nt; i++ {
		pid, eid, off := binary.BigEndian.Uint16(cm[4+i*8:]), binary.BigEndian.Uint16(cm[6+i*8:]), int(binary.BigEndian.Uint32(cm[8+i*8:]))
		if !(pid == 3 && eid == 1) && !(pid == 0) { continue }
		if off+6 > len(cm) || binary.BigEndian.Uint16(cm[off:]) != 4 { continue }
		t := cm[off:]
		sc := int(binary.BigEndian.Uint16(t[6:])) / 2
		end, start := 14, 16+sc*2
		delta, ro := start+sc*2, start+sc*4
		for s := 0; s < sc; s++ {
			e, st := int(binary.BigEndian.Uint16(t[end+s*2:])), int(binary.BigEndian.Uint16(t[start+s*2:]))
			d, r := int(binary.BigEndian.Uint16(t[delta+s*2:])), int(binary.BigEndian.Uint16(t[ro+s*2:]))
			for c := st; c <= e && c < 0xFFFF; c++ {
				var g int
				if r == 0 { g = (c + d) & 0xFFFF } else {
					p := ro + s*2 + r + (c-st)*2
					if p+2 > len(t) { continue }
					g = int(binary.BigEndian.Uint16(t[p:]))
					if g != 0 { g = (g + d) & 0xFFFF }
				}
				if g != 0 && g < f.nGlyphs { f.cmap[rune(c)] = uint16(g) }
			}
		}
		break
	}
	if len(f.cmap) == 0 { return nil, fmt.Errorf("phông không có bảng ký tự") }
	pdfFontCache[file] = f
	return f, nil
}

func (f *ttfFont) glyph(r rune) uint16 {
	if g, ok := f.cmap[r]; ok { return g }
	if g, ok := f.cmap['?']; ok { return g }
	return 0
}

func (f *ttfFont) glyphRange(g int) (int, int) {
	loca := f.tables["loca"]
	if f.locaLong {
		if (g+2)*4 > len(loca) { return 0, 0 }
		return int(binary.BigEndian.Uint32(loca[g*4:])), int(binary.BigEndian.Uint32(loca[g*4+4:]))
	}
	if (g+2)*2 > len(loca) { return 0, 0 }
	return int(binary.BigEndian.Uint16(loca[g*2:])) * 2, int(binary.BigEndian.Uint16(loca[g*2+2:])) * 2
}

// subset giữ lại các glyph đã dùng (và glyph thành phần của glyph ghép), các glyph khác để trống nhưng giữ nguyên số thứ tự.
func (f *ttfFont) subset(used map[uint16]bool) []byte {
	keep := map[int]bool{0: true}
	var add func(g int)
	glyf := f.tables["glyf"]
	add = func(g int) {
		if keep[g] || g < 0 || g >= f.nGlyphs { return }
		keep[g] = true
		a, b := f.glyphRange(g)
		if b-a < 10 || b > len(glyf) { return }
		if int16(binary.BigEndian.Uint16(glyf[a:])) >= 0 { return }
		p := a + 10
		for p+4 <= b {
			fl := binary.BigEndian.Uint16(glyf[p:])
			add(int(binary.BigEndian.Uint16(glyf[p+2:])))
			p += 4
			if fl&1 != 0 { p += 4 } else { p += 2 }
			if fl&8 != 0 { p += 2 } else if fl&0x40 != 0 { p += 4 } else if fl&0x80 != 0 { p += 8 }
			if fl&0x20 == 0 { break }
		}
	}
	for g := range used { add(int(g)) }
	var ng bytes.Buffer
	loca := make([]byte, 0, (f.nGlyphs+1)*4)
	for g := 0; g < f.nGlyphs; g++ {
		loca = binary.BigEndian.AppendUint32(loca, uint32(ng.Len()))
		if keep[g] {
			a, b := f.glyphRange(g)
			if b > a && b <= len(glyf) {
				ng.Write(glyf[a:b])
				for ng.Len()%4 != 0 { ng.WriteByte(0) }
			}
		}
	}
	loca = binary.BigEndian.AppendUint32(loca, uint32(ng.Len()))
	head := append([]byte(nil), f.tables["head"]...)
	binary.BigEndian.PutUint16(head[50:], 1)
	binary.BigEndian.PutUint32(head[8:], 0)
	tabs := map[string][]byte{"head": head, "hhea": f.tables["hhea"], "maxp": f.tables["maxp"], "hmtx": f.tables["hmtx"], "loca": loca, "glyf": ng.Bytes()}
	for _, t := range []string{"cvt ", "fpgm", "prep"} { if v := f.tables[t]; v != nil { tabs[t] = v } }
	tags := make([]string, 0, len(tabs))
	for t := range tabs { tags = append(tags, t) }
	sort.Strings(tags)
	n := len(tags)
	out := make([]byte, 12+16*n)
	binary.BigEndian.PutUint32(out, 0x00010000)
	binary.BigEndian.PutUint16(out[4:], uint16(n))
	pow, lg := 1, 0
	for pow*2 <= n { pow *= 2; lg++ }
	binary.BigEndian.PutUint16(out[6:], uint16(pow*16))
	binary.BigEndian.PutUint16(out[8:], uint16(lg))
	binary.BigEndian.PutUint16(out[10:], uint16(n*16-pow*16))
	var body bytes.Buffer
	headOff := 0
	base := 12 + 16*n
	for i, t := range tags {
		d := tabs[t]
		for body.Len()%4 != 0 { body.WriteByte(0) }
		o := 12 + i*16
		copy(out[o:], t)
		binary.BigEndian.PutUint32(out[o+4:], ttfSum(d))
		binary.BigEndian.PutUint32(out[o+8:], uint32(base+body.Len()))
		binary.BigEndian.PutUint32(out[o+12:], uint32(len(d)))
		if t == "head" { headOff = base + body.Len() }
		body.Write(d)
	}
	for body.Len()%4 != 0 { body.WriteByte(0) }
	out = append(out, body.Bytes()...)
	binary.BigEndian.PutUint32(out[headOff+8:], 0xB1B0AFBA-ttfSum(out))
	return out
}

func ttfSum(b []byte) uint32 {
	var s uint32
	for i := 0; i < len(b); i += 4 {
		var w [4]byte
		copy(w[:], b[i:])
		s += binary.BigEndian.Uint32(w[:])
	}
	return s
}

// ---------- tài liệu PDF ----------

type pdfFont struct {
	file string
	f    *ttfFont
	used map[uint16]bool
	rev  map[uint16]rune
}

type pdfDoc struct {
	W, H  float64
	fonts [2]*pdfFont // 0 thường, 1 đậm
	pages []*bytes.Buffer
	cur   *bytes.Buffer
}

func newPDF() (*pdfDoc, error) {
	d := &pdfDoc{W: 595.28, H: 841.89}
	for i, fn := range []string{"LiberationSans-Regular.ttf", "LiberationSans-Bold.ttf"} {
		f, err := loadTTF(fn)
		if err != nil { return nil, err }
		d.fonts[i] = &pdfFont{file: fn, f: f, used: map[uint16]bool{}, rev: map[uint16]rune{}}
	}
	d.newPage()
	return d, nil
}

func (d *pdfDoc) newPage() { d.cur = &bytes.Buffer{}; d.pages = append(d.pages, d.cur) }

// width đo chiều rộng chuỗi (đơn vị điểm) với cỡ chữ size.
func (d *pdfDoc) width(s string, bold bool, size float64) float64 {
	fo := d.fonts[0]
	if bold { fo = d.fonts[1] }
	var w float64
	for _, r := range s { w += float64(fo.f.adv[fo.f.glyph(r)]) }
	return w * size / float64(fo.f.upem)
}

// text vẽ chuỗi tại (x, y) tính từ góc trên bên trái trang. align: 0 trái, 1 phải, 2 giữa.
func (d *pdfDoc) text(x, y float64, s string, bold bool, size float64, align int) {
	if s == "" { return }
	i := 0
	if bold { i = 1 }
	fo := d.fonts[i]
	w := d.width(s, bold, size)
	if align == 1 { x -= w } else if align == 2 { x -= w / 2 }
	var hx strings.Builder
	for _, r := range s {
		g := fo.f.glyph(r)
		fo.used[g] = true
		if _, ok := fo.rev[g]; !ok { fo.rev[g] = r }
		fmt.Fprintf(&hx, "%04X", g)
	}
	fmt.Fprintf(d.cur, "BT /F%d %.2f Tf %.2f %.2f Td <%s> Tj ET\n", i+1, size, x, d.H-y, hx.String())
}

func (d *pdfDoc) line(x1, y1, x2, y2, wd float64) {
	fmt.Fprintf(d.cur, "%.2f w %.2f %.2f m %.2f %.2f l S\n", wd, x1, d.H-y1, x2, d.H-y2)
}

func (d *pdfDoc) rectFill(x, y, w, h, gray float64) {
	fmt.Fprintf(d.cur, "%.3f g %.2f %.2f %.2f %.2f re f 0 g\n", gray, x, d.H-y-h, w, h)
}

// wrap ngắt dòng theo từ cho vừa chiều rộng maxW.
func (d *pdfDoc) wrap(s string, bold bool, size, maxW float64) []string {
	var out []string
	for _, para := range strings.Split(s, "\n") {
		cur := ""
		for _, wd := range strings.Fields(para) {
			t := wd
			if cur != "" { t = cur + " " + wd }
			if cur != "" && d.width(t, bold, size) > maxW { out = append(out, cur); cur = wd } else { cur = t }
			for d.width(cur, bold, size) > maxW && len([]rune(cur)) > 1 { // từ quá dài: cắt cứng
				rs := []rune(cur)
				k := len(rs)
				for k > 1 && d.width(string(rs[:k]), bold, size) > maxW { k-- }
				out = append(out, string(rs[:k]))
				cur = string(rs[k:])
			}
		}
		out = append(out, cur)
	}
	return out
}

func zl(b []byte) []byte {
	var o bytes.Buffer
	w := zlib.NewWriter(&o)
	w.Write(b)
	w.Close()
	return o.Bytes()
}

func (d *pdfDoc) bytes(title string) []byte {
	var out bytes.Buffer
	var offs []int
	obj := func(n int, body string) { offs = append(offs, out.Len()); fmt.Fprintf(&out, "%d 0 obj\n%s\nendobj\n", n, body) }
	stream := func(n int, dict string, data []byte) {
		offs = append(offs, out.Len())
		fmt.Fprintf(&out, "%d 0 obj\n<< %s /Length %d /Filter /FlateDecode >>\nstream\n", n, dict, len(data))
		out.Write(data)
		out.WriteString("\nendstream\nendobj\n")
	}
	out.WriteString("%PDF-1.5\n%\xE2\xE3\xCF\xD3\n")
	np := len(d.pages)
	// 1 Catalog, 2 Pages, 3 Info, 4.. phông (mỗi phông 5 đối tượng), rồi trang
	fontBase := 4
	pageBase := fontBase + 10
	var kids []string
	for i := range d.pages { kids = append(kids, fmt.Sprintf("%d 0 R", pageBase+i*2)) }
	obj(1, "<< /Type /Catalog /Pages 2 0 R >>")
	obj(2, fmt.Sprintf("<< /Type /Pages /Kids [%s] /Count %d >>", strings.Join(kids, " "), np))
	obj(3, "<< /Producer (Digital Shop) /Title "+pdfUTF16(title)+" >>")
	for i, fo := range d.fonts {
		b := fontBase + i*5
		name := fmt.Sprintf("DSLIB%d+LiberationSans", i+1)
		obj(b, fmt.Sprintf("<< /Type /Font /Subtype /Type0 /BaseFont /%s /Encoding /Identity-H /DescendantFonts [%d 0 R] /ToUnicode %d 0 R >>", name, b+1, b+4))
		gids := make([]int, 0, len(fo.used))
		for g := range fo.used { gids = append(gids, int(g)) }
		sort.Ints(gids)
		var ws strings.Builder
		for _, g := range gids { fmt.Fprintf(&ws, "%d [%d] ", g, int(fo.f.adv[g])*1000/fo.f.upem) }
		obj(b+1, fmt.Sprintf("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /%s /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor %d 0 R /CIDToGIDMap /Identity /DW 600 /W [%s] >>", name, b+2, ws.String()))
		obj(b+2, fmt.Sprintf("<< /Type /FontDescriptor /FontName /%s /Flags 32 /FontBBox [-200 -300 1200 1000] /ItalicAngle 0 /Ascent 905 /Descent -212 /CapHeight 716 /StemV 80 /FontFile2 %d 0 R >>", name, b+3))
		sub := fo.f.subset(fo.used)
		stream(b+3, fmt.Sprintf("/Length1 %d", len(sub)), zl(sub))
		var cm strings.Builder
		cm.WriteString("/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /Adobe-Identity-UCS def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n")
		for k := 0; k < len(gids); k += 100 {
			e := k + 100
			if e > len(gids) { e = len(gids) }
			fmt.Fprintf(&cm, "%d beginbfchar\n", e-k)
			for _, g := range gids[k:e] {
				r := fo.rev[uint16(g)]
				u := []uint16{uint16(r)}
				if r > 0xFFFF { r -= 0x10000; u = []uint16{uint16(0xD800 + (r >> 10)), uint16(0xDC00 + (r & 0x3FF))} }
				fmt.Fprintf(&cm, "<%04X> <", g)
				for _, x := range u { fmt.Fprintf(&cm, "%04X", x) }
				cm.WriteString(">\n")
			}
			cm.WriteString("endbfchar\n")
		}
		cm.WriteString("endcmap CMapName currentdict /CMap defineresource pop end end")
		stream(b+4, "", zl([]byte(cm.String())))
	}
	for i, pg := range d.pages {
		p := pageBase + i*2
		obj(p, fmt.Sprintf("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 %.2f %.2f] /Resources << /Font << /F1 %d 0 R /F2 %d 0 R >> >> /Contents %d 0 R >>", d.W, d.H, fontBase, fontBase+5, p+1))
		stream(p+1, "", zl(pg.Bytes()))
	}
	xr := out.Len()
	fmt.Fprintf(&out, "xref\n0 %d\n0000000000 65535 f \n", len(offs)+1)
	// các đối tượng ghi theo thứ tự số tăng dần nên offs[i] ứng với đối tượng i+1
	for _, o := range offs { fmt.Fprintf(&out, "%010d 00000 n \n", o) }
	fmt.Fprintf(&out, "trailer\n<< /Size %d /Root 1 0 R /Info 3 0 R >>\nstartxref\n%d\n%%%%EOF\n", len(offs)+1, xr)
	return out.Bytes()
}

func pdfUTF16(s string) string {
	var b strings.Builder
	b.WriteString("<FEFF")
	for _, r := range s {
		if r > 0xFFFF { r -= 0x10000; fmt.Fprintf(&b, "%04X%04X", 0xD800+(r>>10), 0xDC00+(r&0x3FF)); continue }
		fmt.Fprintf(&b, "%04X", r)
	}
	b.WriteString(">")
	return b.String()
}
