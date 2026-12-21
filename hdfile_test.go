package main

import (
	"archive/zip"
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"os"
	"path/filepath"
	"testing"
)

func TestInvoicePDF(t *testing.T) {
	b, _ := os.ReadFile("testdata/hoadon/HD_HungPhat_C26THP_1052.xml")
	inv, err := ParseEInvoiceXML(b)
	if err != nil { t.Fatal(err) }
	for i := 0; i < 40; i++ { inv.Lines = append(inv.Lines, InLine{Kind: 1, Name: "Mì tôm Hảo Hảo chua cay thùng 30 gói đặc biệt ưu đãi Ắ Ằ Ẳ Ẵ Ặ Ơ Ư Đ", Unit: "Thùng", Qty: 2.5, Price: 105000, Amount: 262500, RateTx: "8%"}) }
	pdf, err := invoicePDF(inv, true)
	if err != nil { t.Fatal(err) }
	if string(pdf[:5]) != "%PDF-" { t.Fatal("không phải PDF") }
	if p := os.Getenv("HD_OUT"); p != "" { os.WriteFile(p, pdf, 0o644) }
	dir := t.TempDir()
	if err := hdSave(dir, inv, b); err != nil { t.Fatal(err) }
	base := filepath.Join(hdDirOf(dir, inv), hdBase(inv))
	if !fileExists(base+".xml") || !fileExists(base+".pdf") { t.Fatal("thiếu file") }
	if !hdHave(dir)[hdBase(inv)] { t.Fatal("hdHave") }
	if hdXMLPath(dir, inv) == "" { t.Fatal("xml path") }
}

func TestGdtDetailSavesXML(t *testing.T) {
	xmlb, _ := os.ReadFile("testdata/hoadon/HD_HungPhat_C26THP_1052.xml")
	var zb bytes.Buffer
	zw := zip.NewWriter(&zb)
	w, _ := zw.Create("hd.xml")
	w.Write(xmlb)
	zw.Close()
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "export-xml") { w.Write(zb.Bytes()); return }
		w.Write([]byte(`{"nbmst":"2901234567","khmshdon":"1","khhdon":"C26THP","shdon":"1052","tdlap":"2026-10-20T00:00:00","nbten":"HP","tgtttbso":100,"hdhhdvu":[{"tchat":1,"ten":"Mì","dvtinh":"Gói","sluong":2,"dgia":50,"thtien":100,"ltsuat":"8%"}]}`))
	}))
	defer srv.Close()
	old := gdtBase
	gdtBase = srv.URL
	defer func() { gdtBase = old }()
	g := &gdtClient{hc: srv.Client(), token: "x"}
	inv, err := g.detail("query", map[string]any{"nbmst": "2901234567", "khhdon": "C26THP", "shdon": "1052", "khmshdon": "1"}, true)
	if err != nil { t.Fatal(err) }
	if len(inv.raw) == 0 { t.Fatal("không lấy được XML gốc") }
	dir := t.TempDir()
	if err := hdSave(dir, inv, inv.raw); err != nil { t.Fatal(err) }
	if hdXMLPath(dir, inv) == "" || !hdHave(dir)[hdBase(inv)] { t.Fatal("thiếu file đã lưu") }
	got, _ := os.ReadFile(hdXMLPath(dir, inv))
	if !bytes.Equal(got, xmlb) { t.Fatal("XML lưu khác bản gốc") }
}
