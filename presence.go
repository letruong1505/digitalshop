package main

// Thiết bị đang kết nối: mỗi lần một thiết bị gọi máy chủ (điện thoại cứ vài giây hỏi một lần) thì ghi lại
// "ai, loại máy nào, lúc nào". Chủ cửa hàng xem ở Cài đặt → Thiết bị đang kết nối. Chỉ giữ trong bộ nhớ, tắt phần mềm là xóa.

import (
	"net"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
)

type presEntry struct {
	Name, Kind, IP string
	Last           time.Time
}

var presMu sync.Mutex
var pres = map[string]presEntry{}

func presKind(r *http.Request) string {
	ua := r.UserAgent()
	if r.Header.Get("X-DS-Client") == "app" || strings.Contains(ua, "DSApp") { return "Điện thoại (ứng dụng)" }
	if ip := net.ParseIP(clientIP(r)); ip != nil && ip.IsLoopback() { return "Máy chủ (máy tính này)" }
	for _, k := range []string{"Android", "iPhone", "iPad", "Mobile"} {
		if strings.Contains(ua, k) { return "Điện thoại (trình duyệt)" }
	}
	return "Máy tính (trình duyệt)"
}

func presNote(r *http.Request, u *User) {
	kind, ip := presKind(r), clientIP(r)
	now := time.Now()
	presMu.Lock()
	defer presMu.Unlock()
	pres[u.ID+"|"+kind+"|"+ip] = presEntry{Name: u.Name, Kind: kind, IP: ip, Last: now}
	if len(pres) > 200 {
		for k, e := range pres { if now.Sub(e.Last) > time.Hour { delete(pres, k) } }
	}
}

func presList() []map[string]any {
	now := time.Now()
	presMu.Lock()
	es := make([]presEntry, 0, len(pres))
	for _, e := range pres { if now.Sub(e.Last) <= 10*time.Minute { es = append(es, e) } }
	presMu.Unlock()
	sort.Slice(es, func(a, b int) bool { return es[a].Last.After(es[b].Last) })
	out := []map[string]any{}
	for _, e := range es {
		ago := int(now.Sub(e.Last).Seconds())
		out = append(out, map[string]any{"name": e.Name, "kind": e.Kind, "ip": e.IP, "ago": ago, "online": ago <= 20})
	}
	return out
}

func (s *Server) presRoutes(m *http.ServeMux) {
	m.HandleFunc("GET /api/presence", s.auth("admin", func(w http.ResponseWriter, r *http.Request, u *User) {
		writeJSON(w, map[string]any{"list": presList()})
	}))
}
