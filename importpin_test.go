package main

import (
	"bytes"
	"mime/multipart"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

// Nhập từ Excel không được đòi mã PIN (chỉ khôi phục dữ liệu mới đòi).
func TestImportPreviewNoPin(t *testing.T) {
	db, err := OpenDB(t.TempDir())
	if err != nil { t.Fatal(err) }
	defer db.Close()
	s := NewServer(db, 0)
	db.Do(func(st *State, tx *Tx) error {
		st.Users["o1"] = &User{ID: "o1", Name: "Chủ", Role: "owner", Salt: "s1", Hash: hashPin("s1", "1234")}
		tx.put("user", "o1", st.Users["o1"])
		return nil
	})
	tok := s.login(httptest.NewRecorder(), "o1")
	b, _ := os.ReadFile(filepath.Join("testdata", "KiotViet_DanhSachSanPham.xlsx"))
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	mw.WriteField("kind", "auto")
	fw, _ := mw.CreateFormFile("file", "hang.xlsx")
	fw.Write(b)
	mw.Close()
	r := httptest.NewRequest("POST", "/api/import/preview", &buf)
	r.Header.Set("Content-Type", mw.FormDataContentType())
	r.Header.Set("Authorization", "Bearer "+tok)
	r.RemoteAddr = "192.168.1.11:1000"
	w := httptest.NewRecorder()
	s.mux.ServeHTTP(w, r)
	if w.Code != 200 { t.Fatalf("import preview: %d %s", w.Code, w.Body.String()) }
}
