// 요금제·제공 범위 섹션 — landing-config.js 의 PRICING 설정으로 카드·비교표·진행 순서·추가 FAQ 를 그려요.
//  · 기본은 숨김. SHOW_PRICING:true 이거나 주소 끝에 ?pricing=preview 일 때만 보여요.
//  · 값은 textContent 로만 넣어서(HTML 로 해석하지 않음) 설정에 태그가 있어도 안전해요.
//  · [대괄호]로 감싼 글자는 "확인되지 않은 자리표시자"라 노란색으로 표시하고, 하나라도 있으면 안내 문구를 보여요.
(function () {
  "use strict";
  var L = window.LANDING || {}, P = L.PRICING, sec = document.getElementById("pricing");
  if (!sec || !P) return;
  var preview = /(^|[?&])pricing=preview(&|$)/.test(location.search);
  if (L.SHOW_PRICING !== true && !preview) return;

  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  var PH = /\[[^\]]*\]/g, placeholders = 0;
  function put(parent, text) {                               // [ ] 자리표시자는 눈에 띄게 표시
    var s = String(text == null ? "" : text), last = 0, m; PH.lastIndex = 0;
    while ((m = PH.exec(s))) {
      if (m.index > last) parent.appendChild(document.createTextNode(s.slice(last, m.index)));
      var b = el("mark", "ph", m[0]); b.title = "확인되지 않은 값 — 공개 전에 채워야 해요"; parent.appendChild(b); placeholders++; last = m.index + m[0].length;
    }
    if (last < s.length) parent.appendChild(document.createTextNode(s.slice(last)));
    return parent;
  }
  var safeHref = function (h) { h = String(h || ""); return /^(#[\w-]+|[\w./-]+\.html(#[\w-]+)?|https:\/\/[^\s"'<>]+)$/.test(h) ? h : "#contact"; };   // 이상한 주소는 상담 폼으로

  put($("pr-title"), P.title || "요금제와 제공 범위");
  put($("pr-sub"), P.intro || ""); $("pr-sub").hidden = !P.intro;

  // 요금제 카드
  var plans = $("plans"); plans.textContent = "";
  (P.plans || []).slice(0, 3).forEach(function (p, i) {
    var card = el("article", "plan" + (p.featured ? " featured" : "")); card.setAttribute("aria-labelledby", "plan-" + i);
    var tier = el("p", "plan-tier"); put(tier, p.tier);
    var h = el("h3", "plan-name"); h.id = "plan-" + i; put(h, p.badge || p.tier);
    var price = el("p", "plan-price"); put(price, p.price); var note = el("small", "plan-note"); put(note, p.priceNote); price.appendChild(note);
    var sum = el("p", "plan-sum"); put(sum, p.summary);
    var ul = el("ul", "plan-list");
    (p.features || []).forEach(function (f) { var li = el("li"); var g = el("span", "plan-g"); put(g, f.group); var t = el("b"); put(t, f.text); li.appendChild(g); li.appendChild(t); ul.appendChild(li); });
    var a = el("a", "btn " + (p.featured ? "brand" : "line-d"), p.cta || "도입 문의"); a.href = safeHref(p.href);
    if (p.featured) { var chip = el("span", "plan-chip", "대표"); card.appendChild(chip); }
    [tier, h, price, sum, ul, a].forEach(function (n) { card.appendChild(n); });
    plans.appendChild(card);
  });

  // 비교표 (좁은 화면에서는 가로로 밀어 볼 수 있게 키보드로 접근 가능한 영역에 둠)
  var cmp = $("pr-compare"); cmp.textContent = "";
  var rows = P.compare || [];
  if (rows.length) {
    var wrap = el("div", "pr-tw"); wrap.tabIndex = 0; wrap.setAttribute("role", "region"); wrap.setAttribute("aria-label", "요금제별 제공 범위 비교표 (좌우로 스크롤)");
    var tbl = el("table", "pr-table"), thead = el("thead"), htr = el("tr");
    var corner = el("th", null, "항목"); corner.scope = "col"; htr.appendChild(corner);
    (P.plans || []).slice(0, 3).forEach(function (p) { var th = el("th"); th.scope = "col"; put(th, p.tier); htr.appendChild(th); });
    thead.appendChild(htr); tbl.appendChild(thead);
    var tb = el("tbody");
    rows.forEach(function (r) { var tr = el("tr"); var th = el("th"); th.scope = "row"; put(th, r.label); tr.appendChild(th); (r.values || []).slice(0, 3).forEach(function (v) { var td = el("td"); put(td, v); tr.appendChild(td); }); tb.appendChild(tr); });
    tbl.appendChild(tb); wrap.appendChild(tbl); cmp.appendChild(wrap);
  }

  // 진행 순서
  var st = $("pr-steps"); st.textContent = "";
  (P.steps || []).forEach(function (s, i) { var li = el("li"); li.appendChild(el("b", null, i + 1)); var d = el("div"); var t = el("strong"); put(t, s.t); var x = el("p"); put(x, s.d); d.appendChild(t); d.appendChild(x); li.appendChild(d); st.appendChild(li); });

  // 추가 FAQ (기존 FAQ 목록 끝에 이어 붙임)
  var fl = $("faq-list");
  if (fl) (P.faq || []).forEach(function (f) { var d = el("details", "pr-faq"), s = el("summary"); put(s, f.q); var p = el("p"); put(p, f.a); d.appendChild(s); d.appendChild(p); fl.appendChild(d); });

  sec.hidden = false;
  var nav = $("nav-pricing"); if (nav) nav.hidden = false;
  var draft = $("pr-draft"); if (draft) draft.hidden = placeholders === 0;
})();
