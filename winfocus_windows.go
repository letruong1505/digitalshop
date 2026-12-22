//go:build windows

package main

// Chỉ giữ một cửa sổ bán hàng: khi bấm biểu tượng hoặc mở lại phần mềm, đưa cửa sổ Digital Shop
// đang mở lên trước thay vì mở thêm cửa sổ mới, và đóng các cửa sổ thừa đã mở từ trước.

import (
	"sync"
	"syscall"
	"unsafe"
)

var (
	pEnumWindows      = user32.NewProc("EnumWindows")
	pGetWindowText    = user32.NewProc("GetWindowTextW")
	pGetClassName     = user32.NewProc("GetClassNameW")
	pIsWindowVisible  = user32.NewProc("IsWindowVisible")
	pIsIconic         = user32.NewProc("IsIconic")
	pShowWindow       = user32.NewProc("ShowWindow")
	pBringWindowToTop = user32.NewProc("BringWindowToTop")
	pKeybdEvent       = user32.NewProc("keybd_event")
)

// appWindows: các cửa sổ ứng dụng Edge/Chrome có tiêu đề đúng "Digital Shop" (trang chính), theo thứ tự trên xuống.
// Hàm gọi lại tạo một lần (Go giới hạn số lần tạo hàm gọi lại trong suốt thời gian chạy).
var (
	winMu    sync.Mutex
	winFound []uintptr
	winCB    = syscall.NewCallback(func(h uintptr, _ uintptr) uintptr {
		if v, _, _ := pIsWindowVisible.Call(h); v == 0 {
			return 1
		}
		var cls [64]uint16
		pGetClassName.Call(h, uintptr(unsafe.Pointer(&cls[0])), uintptr(len(cls)))
		if syscall.UTF16ToString(cls[:]) != "Chrome_WidgetWin_1" {
			return 1
		}
		var t [128]uint16
		pGetWindowText.Call(h, uintptr(unsafe.Pointer(&t[0])), uintptr(len(t)))
		if syscall.UTF16ToString(t[:]) == AppName {
			winFound = append(winFound, h)
		}
		return 1
	})
)

func appWindows() []uintptr {
	winMu.Lock()
	defer winMu.Unlock()
	winFound = nil
	pEnumWindows.Call(winCB, 0)
	return append([]uintptr(nil), winFound...)
}

// focusExisting đưa cửa sổ Digital Shop đang mở lên trước, đóng các cửa sổ thừa. Trả false nếu chưa có cửa sổ nào.
func focusExisting() bool {
	ws := appWindows()
	if len(ws) == 0 {
		return false
	}
	h := ws[0]
	for _, x := range ws[1:] {
		pPostMessage.Call(x, 0x0010 /* WM_CLOSE */, 0, 0)
	}
	if ic, _, _ := pIsIconic.Call(h); ic != 0 {
		pShowWindow.Call(h, 9 /* SW_RESTORE */)
	}
	// Windows chỉ cho đưa cửa sổ lên trước khi vừa có thao tác phím: gõ nhả phím Alt một lần.
	pKeybdEvent.Call(0x12, 0, 0, 0)
	pKeybdEvent.Call(0x12, 0, 2 /* KEYEVENTF_KEYUP */, 0)
	pSetForegroundWindow.Call(h)
	pBringWindowToTop.Call(h)
	return true
}
