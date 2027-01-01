/* Hướng dẫn sử dụng: hướng dẫn 3D (thư mục huongdan, three.js gộp sẵn, không cần Internet) và bản chữ */
"use strict";
function guideSrc() { return "huongdan/index.html?mode=" + "shop" + (S.guideText ? "&text=1" : ""); }
VIEWS.guide = function () {
  const src = guideSrc(), fr = $("#guideFr");
  if (fr && fr.dataset.src === src) return; // dữ liệu bán hàng đổi thì trang vẽ lại, hướng dẫn giữ nguyên bước đang xem
  $("#main").innerHTML = `<div class="page guidepg"><div class="head"><h1>Hướng dẫn sử dụng</h1>
    <div class="seg" role="group" aria-label="Kiểu hướng dẫn"><button data-act="guideKind" data-v="3d" aria-pressed="${!S.guideText}">Hướng dẫn 3D</button><button data-act="guideKind" data-v="text" aria-pressed="${!!S.guideText}">Bản chữ</button></div></div>
    <iframe id="guideFr" class="guidefr" data-src="${src}" src="${src}" title="Hướng dẫn sử dụng"></iframe>
    <div class="row guidefoot"><span class="ps grow">Cần hỗ trợ: Zalo 0968.646.853 · hotro@namlinh.com.vn</span><button class="btn sm ghost" data-act="legal" data-f="DieuKhoanSuDung">Điều khoản sử dụng</button></div></div>`;
};
ACT.guideKind = b => { S.guideText = b.dataset.v === "text"; store.set("guideText", S.guideText); VIEWS.guide(); };
S.guideText = store.get("guideText", false);
