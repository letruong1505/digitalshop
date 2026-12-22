package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func priceImp(t *testing.T, db *DB, u *User, name string, cols []XCol, rows [][]any, kind, mode string) (*Preview, *PricePlan, *ImportResult) {
	t.Helper()
	x := WriteXLSX("Sheet1", cols, rows)
	p, err := NewImport(name, x, kind)
	if err != nil { t.Fatalf("%s: %v", name, err) }
	if p.Kind != "prices" { t.Fatalf("%s: kind %s, want prices (map %v)", name, p.Kind, p.Mapping) }
	j := getJob(p.Token)
	plan := db.PlanPrices(j, p.Mapping, mode, u)
	res, err := db.CommitPrices(j, p.Mapping, mode, u)
	if err != nil { t.Fatal(err) }
	return p, plan, res
}

func TestPriceSetup(t *testing.T) {
	db, err := OpenDB(t.TempDir())
	if err != nil { t.Fatal(err) }
	u := &User{ID: "u1", Name: "Chủ", Role: "owner"}
	b, _ := os.ReadFile(filepath.Join("testdata", "KiotViet_DanhSachSanPham.xlsx"))
	pv, _ := NewImport("kv.xlsx", b, "auto")
	if pv.Kind != "products" { t.Fatalf("product list detected as %s", pv.Kind) }
	if _, err := db.CommitImport(getJob(pv.Token), pv.Mapping, "upsert", u); err != nil { t.Fatal(err) }
	var mi, gao *Product
	n0 := 0
	db.Read(func(s *State) {
		n0 = len(s.Products)
		for _, x := range s.Products {
			if x.Code == "SP000001" { mi = x }
			if x.Code != "SP000001" && len(x.Units) == 0 && (gao == nil || x.Code < gao.Code) { gao = x }
		}
	})
	miStock, miPrice, gaoStock := mi.Stock, mi.Price, gao.Stock
	unitName := mi.Units[0].Name

	// file giá nhập xuất riêng: mã + tên + giá nhập, một mã không có, một dòng chỉ có tên
	_, plan, res := priceImp(t, db, u, "gia-nhap.xlsx", []XCol{{"Mã hàng", 10, false}, {"Tên hàng", 30, false}, {"Giá nhập", 10, true}},
		[][]any{{"SP000001", mi.Name, 4000.0}, {"KHONGCO", "Hàng lạ", 1000.0}, {"", gao.Name, 19000.0}, {"SP000001", mi.Name, 4100.0}}, "auto", "both")
	t.Logf("plan cost: counts=%v notes=%v res=%+v", plan.Counts, plan.Notes, res)
	if plan.Counts["notfound"] != 1 || plan.Counts["dup"] != 1 || plan.Counts["change"] != 2 { t.Fatalf("plan counts %v", plan.Counts) }
	db.Read(func(s *State) {
		if len(s.Products) != n0 { t.Fatalf("price import added products") }
		m, g := s.Products[mi.ID], s.Products[gao.ID]
		if m.Cost != 4100 || m.Price != miPrice || m.Stock != miStock { t.Fatalf("mi after cost: %+v", m) }
		if g.Cost != 19000 || g.Stock != gaoStock { t.Fatalf("gao after cost: cost=%v stock=%v", g.Cost, g.Stock) }
	})

	// file giá bán xuất riêng, có dòng đơn vị lớn và ô trống
	_, plan, res = priceImp(t, db, u, "gia-ban.xlsx", []XCol{{"Mã hàng", 10, false}, {"Tên hàng", 30, false}, {"ĐVT", 8, false}, {"Giá bán", 10, true}},
		[][]any{{"SP000001", mi.Name, mi.Unit, 5000.0}, {"", mi.Name, unitName, 140000.0}, {gao.Code, gao.Name, gao.Unit, nil}}, "prices", "both")
	t.Logf("plan price: counts=%v res=%+v rows=%+v", plan.Counts, res, plan.Rows)
	db.Read(func(s *State) {
		m, g := s.Products[mi.ID], s.Products[gao.ID]
		if m.Price != 5000 || m.Units[0].Price != 140000 || m.Cost != 4100 { t.Fatalf("mi after price: %+v", m) }
		if g.Price == 0 || g.Cost != 19000 { t.Fatalf("gao price wiped: %+v", g) }
	})

	// chỉ giá nhập: cột giá bán bị bỏ qua
	_, plan, _ = priceImp(t, db, u, "ca-hai.xlsx", []XCol{{"Mã hàng", 10, false}, {"Giá vốn", 10, true}, {"Giá bán", 10, true}},
		[][]any{{"SP000001", 4200.0, 9999.0}}, "prices", "cost")
	db.Read(func(s *State) {
		m := s.Products[mi.ID]
		if m.Cost != 4200 || m.Price != 5000 { t.Fatalf("cost-only: %+v", m) }
	})

	// xuất bảng giá rồi nhập lại: không có gì đổi
	var x []byte
	db.Read(func(s *State) { x, _ = exportXLSX(s, "prices", nil, true) })
	p, err := NewImport("bang-gia.xlsx", x, "prices")
	if err != nil { t.Fatal(err) }
	plan = db.PlanPrices(getJob(p.Token), p.Mapping, "both", u)
	t.Logf("roundtrip: counts=%v", plan.Counts)
	if plan.Counts["change"] != 0 || plan.Counts["notfound"] != 0 { t.Fatalf("roundtrip should change nothing: %v %+v", plan.Counts, plan.Rows) }

	// thu ngân không có quyền giá vốn: cột giá nhập bị bỏ qua
	cash := &User{ID: "u2", Name: "Thu ngân", Role: "cashier"}
	pl := db.PlanPrices(getJob(p.Token), p.Mapping, "both", cash)
	if pl.CanCost { t.Fatalf("cashier should not set cost") }
}

func TestPriceSheetDetect(t *testing.T) {
	cases := []struct{ row []string; want bool }{
		{[]string{"Mã hàng", "Tên hàng", "Giá bán"}, true},
		{[]string{"Mã hàng", "Tên hàng", "Giá nhập"}, true},
		{[]string{"Mã hàng", "Tên hàng", "Nhóm hàng", "Bảng giá chung"}, true},
		{[]string{"Tên hàng", "ĐVT", "Giá bán"}, false},
		{[]string{"Mã hàng", "Tên hàng", "Giá bán", "Tồn kho"}, false},
	}
	for _, c := range cases {
		if got := isPriceSheet(c.row); got != c.want { t.Errorf("%v => %v", c.row, got) }
	}
}

// File kiểu PriceBook: cột "Mã hàng hóa" chứa mã vạch, có cột "Giá bán ĐVT Lớn", không có giá vốn.
func TestPriceBookLayout(t *testing.T) {
	db, err := OpenDB(t.TempDir())
	if err != nil { t.Fatal(err) }
	u := &User{ID: "u1", Name: "Chủ", Role: "owner"}
	a, _ := db.SaveProduct(ProductReq{Product: Product{Name: "bút chì hp", Unit: "cái", Code: "SP000001", Barcode: "8935001820567", Price: 3000, Units: []UnitConv{{Name: "hộp", Ratio: 10, Price: 30000}}}}, u)
	b, _ := db.SaveProduct(ProductReq{Product: Product{Name: "sap thom", Unit: "cái", Code: "SP000002", Barcode: "8850273236109", Price: 45000}}, u)
	c, _ := db.SaveProduct(ProductReq{Product: Product{Name: "but drm", Unit: "cái", Code: "SP000003", Barcode: "8935001853664", Price: 5000, Units: []UnitConv{{Name: "hộp", Ratio: 20, Price: 95000}}}}, u)
	cols := []XCol{{"Mã hàng hóa", 14, false}, {"Tên hàng hóa", 30, false}, {"Giá bán", 10, true}, {"Giá bán ĐVT Lớn", 10, true}}
	rows := [][]any{{"8935001820567", "bút chì hp", 4000.0, 35000.0}, {"8850273236109", "sap thom", 50000.0, 50000.0}, {"8935001853664", "but drm", 5000.0, 90.0}, {"KHONGCO", "lạ", 1000.0, 1000.0}}
	_, plan, res := priceImp(t, db, u, "PriceBook.xlsx", cols, rows, "auto", "both")
	t.Logf("counts=%v notes=%v res=%+v", plan.Counts, plan.Notes, res)
	db.Read(func(s *State) {
		if p := s.Products[a.ID]; p.Price != 4000 || p.Units[0].Price != 35000 { t.Fatalf("bút chì: %+v", p) }
		if p := s.Products[b.ID]; p.Price != 50000 { t.Fatalf("sáp: %+v", p) }
		if p := s.Products[c.ID]; p.Units[0].Price != 95000 { t.Fatalf("giá thùng sai (90) không được ghi: %+v", p) }
	})
	if plan.Counts["bad"] != 1 || plan.Counts["notfound"] != 1 { t.Fatalf("counts %v", plan.Counts) }
	hasCostNote := false
	for _, n := range plan.Notes { if strings.Contains(n, "không có cột giá vốn") { hasCostNote = true } }
	if !hasCostNote { t.Fatal("thiếu ghi chú không có cột giá vốn") }

	// sửa tay ở trang Thiết lập giá
	cost, price := 3200.0, 4200.0
	n, err := db.SavePrices([]PriceEdit{{ID: a.ID, Cost: &cost, Price: &price, Units: map[string]float64{"hộp": 40000}}}, u)
	if err != nil || n != 1 { t.Fatalf("save %v %v", n, err) }
	cash := &User{ID: "u2", Name: "Kho", Role: "cashier"}
	cost2 := 1.0
	db.SavePrices([]PriceEdit{{ID: a.ID, Cost: &cost2}}, cash)
	db.Read(func(s *State) {
		p := s.Products[a.ID]
		if p.Cost != 3200 || p.Price != 4200 || p.Units[0].Price != 40000 { t.Fatalf("after save: %+v", p) }
	})
}
