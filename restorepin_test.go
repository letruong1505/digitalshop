package main

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http/httptest"
	"testing"
)

func TestRestoreNeedsPin(t *testing.T) {
	db, err := OpenDB(t.TempDir())
	if err != nil { t.Fatal(err) }
	defer db.Close()
	s := NewServer(db, 0)
	db.Do(func(st *State, tx *Tx) error {
		st.Users["o1"] = &User{ID: "o1", Name: "Chủ", Role: "owner", Salt: "s1", Hash: hashPin("s1", "1234")}
		st.Users["o2"] = &User{ID: "o2", Name: "Chủ 2", Role: "owner", Salt: "s2", Hash: hashPin("s2", "5678")}
		st.Settings.ShopName = "Cũ"
		tx.put("user", "o1", st.Users["o1"]); tx.put("user", "o2", st.Users["o2"]); tx.put("settings", "", st.Settings)
		return nil
	})
	name, err := db.Backup("-thu")
	if err != nil { t.Fatal(err) }
	db.Do(func(st *State, tx *Tx) error { st.Settings.ShopName = "Mới"; tx.put("settings", "", st.Settings); return nil })
	tok := s.login(httptest.NewRecorder(), "o1")
	post := func(pin string) int {
		b, _ := json.Marshal(map[string]string{"name": name, "pin": pin})
		r := httptest.NewRequest("POST", "/api/backups/restore", bytes.NewReader(b))
		r.Header.Set("Authorization", "Bearer "+tok)
		r.RemoteAddr = "192.168.1.9:1000"
		w := httptest.NewRecorder()
		s.mux.ServeHTTP(w, r)
		return w.Code
	}
	shop := func() (n string) { db.Read(func(st *State) { n = st.Settings.ShopName }); return }
	if c := post(""); c != 400 || shop() != "Mới" { t.Fatalf("no pin: %d %s", c, shop()) }
	if c := post("5678"); c != 400 || shop() != "Mới" { t.Fatalf("other user's pin must not work: %d %s", c, shop()) }
	if c := post("1234"); c != 200 || shop() != "Cũ" { t.Fatalf("right pin: %d %s", c, shop()) }

	// tải file lên cũng phải có PIN
	up := func(pin string) int {
		var buf bytes.Buffer
		mw := multipart.NewWriter(&buf)
		if pin != "" { mw.WriteField("pin", pin) }
		fw, _ := mw.CreateFormFile("file", "x.json")
		db.mu.Lock(); json.NewEncoder(fw).Encode(db.S); db.mu.Unlock()
		mw.Close()
		r := httptest.NewRequest("POST", "/api/backups/upload", &buf)
		r.Header.Set("Content-Type", mw.FormDataContentType())
		r.Header.Set("Authorization", "Bearer "+tok)
		r.RemoteAddr = "192.168.1.10:1000"
		w := httptest.NewRecorder()
		s.mux.ServeHTTP(w, r)
		return w.Code
	}
	if c := up(""); c != 400 { t.Fatalf("upload without pin: %d", c) }
	if c := up("1234"); c != 200 { t.Fatalf("upload with pin: %d", c) }

	// sai quá 5 lần trong một phút thì bị chặn, kể cả nhập đúng
	for i := 0; i < 5; i++ { up("0000") }
	if c := up("1234"); c != 429 { t.Fatalf("lockout: %d", c) }
}

func TestReportAndExportByGroup(t *testing.T) {
	db, err := OpenDB(t.TempDir())
	if err != nil { t.Fatal(err) }
	defer db.Close()
	db.Do(func(st *State, tx *Tx) error {
		st.Products["a"] = &Product{ID: "a", Name: "Mì gói", Group: "Mì", Unit: "gói", Price: 5000}
		st.Products["b"] = &Product{ID: "b", Name: "Bia lon", Group: "Đồ uống", Unit: "lon", Price: 12000}
		tx.put("product", "a", st.Products["a"]); tx.put("product", "b", st.Products["b"])
		now := nowMs()
		st.Invoices["i1"] = &Invoice{ID: "i1", Time: now, Total: 17000, Sub: 17000, Lines: []Line{{PID: "a", Name: "Mì gói", Qty: 1, Price: 5000, Ratio: 1}, {PID: "b", Name: "Bia lon", Qty: 1, Price: 12000, Ratio: 1}}}
		tx.put("invoice", "i1", st.Invoices["i1"])
		return nil
	})
	all := db.ReportGroup(today(), today(), "", true)
	mi := db.ReportGroup(today(), today(), "Mì", true)
	if len(all.Top) != 2 || len(mi.Top) != 1 || mi.Top[0]["name"] != "Mì gói" { t.Fatalf("top: %v / %v", all.Top, mi.Top) }
	if mi.Rev != all.Rev || len(mi.Groups) != 2 { t.Fatal("tổng doanh thu và bảng theo nhóm không đổi khi lọc") }
	var full, part []byte
	db.Read(func(s *State) {
		full, _ = exportXLSX(s, "products", httptest.NewRequest("GET", "/api/export/products", nil), true)
		part, _ = exportXLSX(s, "products", httptest.NewRequest("GET", "/api/export/products?group=%C4%90%E1%BB%93+u%E1%BB%91ng", nil), true)
	})
	fs, _ := readXLSX(full)
	ps, err := readXLSX(part)
	if err != nil || len(fs) == 0 || len(ps) == 0 { t.Fatal(err) }
	if len(fs[0].Rows) != 3 || len(ps[0].Rows) != 2 || ps[0].Rows[1][1] != "Bia lon" { t.Fatalf("export lọc nhóm: %v / %v", fs[0].Rows, ps[0].Rows) }
}
