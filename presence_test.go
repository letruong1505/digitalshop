package main

import (
	"net/http/httptest"
	"testing"
)

func TestPresence(t *testing.T) {
	pres = map[string]presEntry{}
	u := &User{ID: "u1", Name: "Ngân"}
	r := httptest.NewRequest("GET", "/api/version", nil)
	r.RemoteAddr = "192.168.1.50:5000"
	r.Header.Set("User-Agent", "Mozilla/5.0 (Linux; Android 14) DSApp")
	presNote(r, u)
	r2 := httptest.NewRequest("GET", "/api/version", nil)
	r2.RemoteAddr = "127.0.0.1:6000"
	presNote(r2, &User{ID: "u0", Name: "Hải"})
	presNote(r, u)
	l := presList()
	if len(l) != 2 { t.Fatalf("%v", l) }
	var got = map[string]string{}
	for _, e := range l { got[e["name"].(string)] = e["kind"].(string); if e["online"] != true { t.Fatal("online") } }
	if got["Ngân"] != "Điện thoại (ứng dụng)" || got["Hải"] != "Máy chủ (máy tính này)" { t.Fatalf("%v", got) }
}
