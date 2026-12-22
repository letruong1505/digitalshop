package main

// Thiết lập giá: nhập riêng file giá nhập và file giá bán (phần mềm cũ thường xuất
// hai loại giá ra hai file khác nhau). Khác với nhập danh mục hàng hóa, phần này chỉ
// sửa giá của mặt hàng đã có: không thêm hàng mới, không đổi tên, ĐVT, nhóm hay tồn kho.
// Mỗi dòng được khớp theo mã hàng, rồi mã vạch, rồi mã ĐVT cơ bản, rồi tên (khi tên
// không trùng), người dùng xem bảng thay đổi trước khi ghi.

import (
	"sort"
	"strings"
)

// PriceRow: một dòng của bảng thay đổi giá.
type PriceRow struct {
	Row      int     `json:"row"`              // số dòng trong file (tính cả dòng tiêu đề)
	Code     string  `json:"code"`             // mã hàng trong file
	Name     string  `json:"name"`             // tên trong file
	PID      string  `json:"pid,omitempty"`    // mặt hàng khớp được
	PCode    string  `json:"pcode,omitempty"`  // mã của mặt hàng khớp được
	PName    string  `json:"pname,omitempty"`  // tên của mặt hàng khớp được
	Unit     string  `json:"unit,omitempty"`   // ĐVT được sửa giá
	IsUnit   bool    `json:"isUnit,omitempty"` // giá của đơn vị lớn (thùng, lốc…)
	By       string  `json:"by,omitempty"`     // khớp theo: mã, mã vạch, mã ĐVT cơ bản, tên
	OldPrice float64 `json:"oldPrice"`
	NewPrice float64 `json:"newPrice"`
	HasPrice bool    `json:"hasPrice"` // dòng này có đổi giá bán
	OldCost  float64 `json:"oldCost"`
	NewCost  float64 `json:"newCost"`
	HasCost  bool    `json:"hasCost"` // dòng này có đổi giá nhập
	Status   string  `json:"status"`  // change, same, notfound, ambiguous, empty, dup
	Warn     string  `json:"warn,omitempty"`
}

type PricePlan struct {
	What     string         `json:"what"` // both, price, cost
	Rows     []PriceRow     `json:"rows"` // chỉ gửi các dòng đáng xem (đổi giá, không khớp, cảnh báo)
	Counts   map[string]int `json:"counts"`
	Total    int            `json:"total"`
	CanPrice bool           `json:"canPrice"`
	CanCost  bool           `json:"canCost"`
	Notes    []string       `json:"notes"`
	changes  []priceChange
}

type priceChange struct {
	pid       string
	unit      int // -1: đơn vị gốc
	price     float64
	setPrice  bool
	cost      float64
	setCost   bool
}

// isPriceSheet: file chỉ có mã/tên và cột giá, không có tồn kho, ĐVT, giá trị tồn
// thì là bảng giá, không phải danh mục hàng.
func isPriceSheet(row []string) bool {
	m := autoMap(row, importKinds["products"])
	_, hp := m["price"]
	_, hc := m["cost"]
	for _, k := range []string{"stock", "value", "min", "exp", "location"} {
		if _, ok := m[k]; ok { return false }
	}
	if hasKeyLike(row, "banggia", "thietlapgia") { return true } // KiotViet: Thiết lập giá → Xuất file
	if !hp && !hc { return false }
	_, hu := m["unit"]
	return !hu
}

func (db *DB) PlanPrices(j *ImportJob, mapping map[string]int, what string, u *User) *PricePlan {
	var plan *PricePlan
	db.Read(func(s *State) { plan = planPrices(s, j, mapping, what, u) })
	return plan
}

func planPrices(s *State, j *ImportJob, mapping map[string]int, what string, u *User) *PricePlan {
	cols, data := j.rows()
	if what != "price" && what != "cost" { what = "both" }
	plan := &PricePlan{What: what, Counts: map[string]int{}, Total: len(data), CanPrice: u.can("price"), CanCost: u.can("cost")}
	_, hasP := mapping["price"]
	_, hasC := mapping["cost"]
	_, hasB := mapping["bigPrice"]
	hasP = hasP || hasB
	wantP := hasP && what != "cost" && plan.CanPrice
	wantC := hasC && what != "price" && plan.CanCost
	if hasP && what != "cost" && !plan.CanPrice { plan.Notes = append(plan.Notes, "Tài khoản này không có quyền sửa giá bán, cột giá bán được bỏ qua") }
	if hasC && what != "price" && !plan.CanCost { plan.Notes = append(plan.Notes, "Tài khoản này không có quyền xem giá vốn, cột giá nhập được bỏ qua") }
	if !hasP && !hasC { plan.Notes = append(plan.Notes, "Chưa chọn cột giá bán hoặc giá nhập") }
	_, a := mapping["code"]
	_, b := mapping["barcode"]
	_, c := mapping["name"]
	if !a && !b && !c { plan.Notes = append(plan.Notes, "Chưa chọn cột mã hàng, mã vạch hoặc tên hàng để khớp với hàng đã có") }

	get := func(r []string, f string) string {
		i, ok := mapping[f]
		if !ok || i < 0 || i >= len(r) || i >= len(cols) { return "" }
		return strings.TrimSpace(cell(r[i]))
	}
	rawGet := func(r []string, f string) string {
		i, ok := mapping[f]
		if !ok || i < 0 || i >= len(r) || i >= len(cols) { return "" }
		return r[i]
	}
	type unitRef struct{ p *Product; i int }
	byCode, byBar := map[string]*Product{}, map[string]*Product{}
	byName := map[string][]*Product{}
	unitBar := map[string]unitRef{}
	for _, p := range s.Products {
		if p.IsCombo { continue }
		if p.Code != "" { byCode[strings.ToLower(p.Code)] = p }
		if p.Barcode != "" { byBar[p.Barcode] = p }
		byName[norm(strings.TrimSpace(p.Name))] = append(byName[norm(strings.TrimSpace(p.Name))], p)
		for i, cv := range p.Units { if cv.Barcode != "" { unitBar[cv.Barcode] = unitRef{p, i} } }
	}
	unitOf := func(p *Product, u string) int {
		if u == "" || norm(u) == norm(p.Unit) { return -1 }
		for i, cv := range p.Units { if norm(cv.Name) == norm(u) { return i } }
		return -2 // ĐVT không có trên mặt hàng
	}
	// giá nhập của đơn vị gốc có trong file thì không lấy giá nhập thùng/lốc chia ra
	baseCost := map[string]bool{}
	bigNoUnit := 0
	seen := map[string]int{} // pid|đơn vị -> chỉ số dòng trong all
	all := []PriceRow{}
	skip := priceChange{unit: -9}
	add := func(row PriceRow, ch priceChange) { all = append(all, row); plan.changes = append(plan.changes, ch) }
	for ri, r := range data {
		row := PriceRow{Row: ri + j.Header + 2, Code: get(r, "code"), Name: get(r, "name"), Unit: get(r, "unit")}
		code, bar, base := row.Code, get(r, "barcode"), get(r, "baseCode")
		if code == "" && row.Name == "" && bar == "" { continue }
		np, okP := parseNum(rawGet(r, "price"))
		nc, okC := parseNum(rawGet(r, "cost"))
		okP = okP && wantP && np > 0 // ô trống hoặc 0: giữ giá cũ, không xóa giá
		okC = okC && wantC && nc > 0
		nb, okB := parseNum(rawGet(r, "bigPrice"))
		okB = okB && wantP && nb > 0
		if !okP && !okC && !okB { row.Status = "empty"; add(row, skip); continue }
		var p *Product
		ui := -1
		if code != "" { if p = byCode[strings.ToLower(code)]; p != nil { row.By = "mã hàng" } }
		if p == nil && bar == "" && code != "" { bar = code } // nhiều phần mềm để mã vạch ở cột mã hàng
		if p == nil && bar != "" {
			if p = byBar[bar]; p != nil {
				row.By = "mã vạch"
			} else if ur, ok := unitBar[bar]; ok {
				p, ui, row.By = ur.p, ur.i, "mã vạch"
			}
		}
		if p == nil && base != "" && !strings.EqualFold(base, code) {
			if p = byCode[strings.ToLower(base)]; p != nil { row.By = "mã ĐVT cơ bản" }
		}
		if p == nil && row.Name != "" {
			cs := byName[norm(row.Name)]
			if len(cs) == 1 {
				p, row.By = cs[0], "tên hàng"
			} else if len(cs) > 1 {
				row.Status, row.Warn = "ambiguous", itoa(int64(len(cs)))+" mặt hàng cùng tên, cần mã hàng hoặc mã vạch để khớp"
				add(row, skip)
				continue
			}
		}
		if p == nil { row.Status = "notfound"; add(row, skip); continue }
		if okB && ui == -1 && !row.IsUnit {
			// giá bán đơn vị lớn đi kèm dòng đơn vị gốc: áp vào đơn vị lớn đầu tiên của mặt hàng
			base := p.Price
			if okP { base = r0(np) }
			if len(p.Units) == 0 {
				if r0(nb) != base { bigNoUnit++ }
				if !okP && !okC { row.Status = "same"; row.PID, row.PCode, row.PName = p.ID, p.Code, p.Name; add(row, skip); continue }
			} else {
				cv := p.Units[0]
				ur := PriceRow{Row: row.Row, Code: row.Code, Name: row.Name, PID: p.ID, PCode: p.Code, PName: p.Name, Unit: cv.Name, IsUnit: true, By: row.By, OldPrice: cv.Price, NewPrice: r0(nb), OldCost: r0(p.Cost * cv.Ratio)}
				ur.NewCost = ur.OldCost
				if r0(nb) < base { // giá thùng thấp hơn giá lẻ: số trong file sai, bỏ qua
					ur.Status, ur.Warn, ur.NewPrice = "bad", "giá ĐVT lớn "+fmtVN(nb)+" thấp hơn giá lẻ, bỏ qua", cv.Price
					add(ur, skip)
				} else if r0(nb) != base {
					ur.HasPrice = ur.NewPrice != ur.OldPrice
					k := p.ID + "|0"
					if prev, ok := seen[k]; ok { all[prev].Status = "dup"; plan.changes[prev] = skip }
					seen[k] = len(all)
					add(ur, priceChange{pid: p.ID, unit: 0, price: r0(nb), setPrice: true})
				}
			}
			if !okP && !okC { continue }
		}
		if ui == -1 && row.Unit != "" {
			// dòng có ĐVT khác ĐVT gốc là giá của đơn vị lớn (KiotViet, MISA xuất mỗi ĐVT một dòng)
			k := unitOf(p, row.Unit)
			if k >= 0 {
				ui = k
			} else if k == -2 && row.By != "mã hàng" && row.By != "mã vạch" {
				row.Status, row.Warn = "notfound", "mặt hàng "+p.Code+" không có đơn vị \""+row.Unit+"\""
				add(row, skip)
				continue
			}
		}
		row.PID, row.PCode, row.PName = p.ID, p.Code, p.Name
		ch := priceChange{pid: p.ID, unit: ui}
		if ui >= 0 {
			cv := p.Units[ui]
			row.IsUnit, row.Unit = true, cv.Name
			row.OldPrice, row.OldCost = cv.Price, r0(p.Cost*cv.Ratio)
		} else {
			row.Unit = p.Unit
			row.OldPrice, row.OldCost = p.Price, p.Cost
			if okC { baseCost[p.ID] = true }
		}
		row.NewPrice, row.NewCost = row.OldPrice, row.OldCost
		if okP {
			row.NewPrice = r0(np)
			row.HasPrice = row.NewPrice != row.OldPrice
			ch.price, ch.setPrice = row.NewPrice, true
		}
		if okC {
			row.NewCost = r0(nc)
			row.HasCost = row.NewCost != row.OldCost
			ch.cost, ch.setCost = nc, true
			if ui >= 0 { ch.cost = nc / p.Units[ui].Ratio }
		}
		k := p.ID + "|" + itoa(int64(ui))
		if prev, ok := seen[k]; ok {
			all[prev].Status, all[prev].Warn = "dup", "trùng mặt hàng với dòng "+itoa(int64(row.Row))+", lấy giá ở dòng sau"
			plan.changes[prev] = skip
		}
		seen[k] = len(all)
		add(row, ch)
	}
	// giá nhập thùng/lốc chỉ dùng khi file không có giá nhập đơn vị gốc của mặt hàng đó
	for i := range plan.changes {
		ch := &plan.changes[i]
		if ch.unit >= 0 && ch.setCost && baseCost[ch.pid] {
			ch.setCost = false
			if all[i].HasCost {
				all[i].HasCost = false
				all[i].NewCost = all[i].OldCost
			}
		}
	}
	for i := range all {
		r := &all[i]
		if r.PID != "" && r.Status == "" {
			if r.HasPrice || r.HasCost { r.Status = "change" } else { r.Status = "same" }
			if r.NewPrice > 0 && r.NewCost > 0 && r.NewPrice < r.NewCost { r.Warn = "giá bán thấp hơn giá nhập" }
		}
	}
	for _, r := range all {
		plan.Counts[r.Status]++
		if r.Warn != "" && r.Status != "dup" { plan.Counts["warn"]++ }
		if r.Status != "same" || r.Warn != "" { plan.Rows = append(plan.Rows, r) }
	}
	order := map[string]int{"change": 0, "bad": 1, "ambiguous": 1, "notfound": 2, "dup": 3, "same": 5, "empty": 6}
	sort.SliceStable(plan.Rows, func(a, b int) bool {
		wa, wb := plan.Rows[a].Warn != "", plan.Rows[b].Warn != ""
		if order[plan.Rows[a].Status] != order[plan.Rows[b].Status] { return order[plan.Rows[a].Status] < order[plan.Rows[b].Status] }
		return wa && !wb
	})
	if len(plan.Rows) > 1000 { plan.Rows = plan.Rows[:1000] }
	if bigNoUnit > 0 {
		plan.Notes = append(plan.Notes, itoa(int64(bigNoUnit))+" mặt hàng có giá ĐVT lớn trong file nhưng chưa khai đơn vị lớn (thùng, hộp…) nên giá đó được bỏ qua. Khai đơn vị lớn ở từng mặt hàng rồi nhập lại file")
	}
	if !hasC && what != "price" {
		plan.Notes = append(plan.Notes, "File này không có cột giá vốn (giá nhập) nên giá vốn giữ nguyên. Gõ giá vốn ở trang Thiết lập giá, hoặc nhập file giá vốn riêng")
	}
	if plan.Counts["notfound"] > 0 {
		plan.Notes = append(plan.Notes, itoa(int64(plan.Counts["notfound"]))+" dòng không khớp mặt hàng nào sẽ được bỏ qua. Nếu là hàng mới, nhập danh mục hàng hóa trước rồi nhập lại bảng giá")
	}
	return plan
}

// CommitPrices ghi các thay đổi giá theo đúng bảng đã xem trước.
func (db *DB) CommitPrices(j *ImportJob, mapping map[string]int, what string, u *User) (*ImportResult, error) {
	res := &ImportResult{}
	return res, db.Do(func(s *State, t *Tx) error {
		plan := planPrices(s, j, mapping, what, u)
		touched := map[string]*Product{}
		for i, ch := range plan.changes {
			if ch.unit < -1 { continue }
			p := s.Products[ch.pid]
			if p == nil { continue }
			changed := false
			if ch.unit >= 0 {
				if ch.unit >= len(p.Units) { continue }
				if ch.setPrice && p.Units[ch.unit].Price != ch.price { p.Units[ch.unit].Price = ch.price; changed = true }
				if ch.setCost && r0(ch.cost) != p.Cost { p.Cost = r0(ch.cost); changed = true }
				if changed { res.Units++ }
			} else {
				if ch.setPrice && p.Price != ch.price { p.Price = ch.price; changed = true }
				if ch.setCost && r0(ch.cost) != p.Cost { p.Cost = r0(ch.cost); changed = true }
			}
			if changed {
				if touched[p.ID] == nil { res.Updated++ }
				touched[p.ID] = p
			} else if plan.changes[i].unit >= -1 {
				res.Skipped++
			}
		}
		for _, r := range plan.Rows {
			if r.Status == "notfound" || r.Status == "ambiguous" {
				res.Skipped++
				if len(res.Errors) < 30 {
					msg := "Dòng " + itoa(int64(r.Row)) + ": "
					if r.Warn != "" { msg += r.Warn } else { msg += "không thấy mặt hàng " + strings.TrimSpace(r.Code+" "+r.Name) }
					res.Errors = append(res.Errors, msg)
				}
			}
		}
		for _, p := range touched { p.Updated = nowMs(); t.put("product", p.ID, p) }
		return nil
	})
}

// PriceEdit: một dòng sửa giá ở trang Thiết lập giá.
type PriceEdit struct {
	ID     string             `json:"id"`
	Price  *float64           `json:"price,omitempty"`
	Cost   *float64           `json:"cost,omitempty"`
	Units  map[string]float64 `json:"units,omitempty"` // tên ĐVT lớn -> giá bán
}

// SavePrices ghi giá vốn, giá bán sửa tay ở trang Thiết lập giá (chỉ đổi giá, không đổi gì khác).
func (db *DB) SavePrices(edits []PriceEdit, u *User) (int, error) {
	n := 0
	err := db.Do(func(s *State, t *Tx) error {
		seeCost := u.seeCost(&s.Settings)
		for _, e := range edits {
			p := s.Products[e.ID]
			if p == nil || p.IsCombo { continue }
			if (e.Price != nil && *e.Price < 0) || (e.Cost != nil && *e.Cost < 0) { return uerr("Giá của \"%s\" không được âm", p.Name) }
			changed := false
			if e.Price != nil && r0(*e.Price) != p.Price { p.Price = r0(*e.Price); changed = true }
			if e.Cost != nil && seeCost && r0(*e.Cost) != p.Cost { p.Cost = r0(*e.Cost); changed = true }
			for name, v := range e.Units {
				if v < 0 { return uerr("Giá của \"%s\" không được âm", p.Name) }
				for i := range p.Units {
					if p.Units[i].Name == name && r0(v) != p.Units[i].Price { p.Units[i].Price = r0(v); changed = true }
				}
			}
			if changed {
				p.Updated = nowMs()
				t.put("product", p.ID, p)
				n++
			}
		}
		return nil
	})
	return n, err
}

func fmtVN(v float64) string {
	s := itoa(int64(r0(v)))
	neg := strings.HasPrefix(s, "-")
	s = strings.TrimPrefix(s, "-")
	out := ""
	for len(s) > 3 { out = "." + s[len(s)-3:] + out; s = s[:len(s)-3] }
	out = s + out
	if neg { out = "-" + out }
	return out
}
