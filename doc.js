// 견적서(quote.html)·제안서(proposal.html) 화면 — 내용은 doc-data.js(window.DOCS), 금액 계산은 doc-calc.js(window.DOCCALC)
(function () {
  "use strict";
  var D = window.DOCS, C = window.DOCCALC, co = (window.WOORI || {}).COMPANY || {};
  var root = document.getElementById("doc"); if (!D || !C || !root) return;
  var kind = document.body.getAttribute("data-doc");

  // ---------- 도우미 (값은 모두 textContent 로만 넣어 HTML 로 해석하지 않음) ----------
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; };
  var PH = /\[[^\]]*\]/g, placeholders = 0;
  function put(parent, text) {
    var s = String(text == null ? "" : text), last = 0, m; PH.lastIndex = 0;
    while ((m = PH.exec(s))) {
      if (m.index > last) parent.appendChild(document.createTextNode(s.slice(last, m.index)));
      var b = el("mark", "ph", m[0]); b.title = "확인되지 않은 값 — 확정 후 채워 주세요"; parent.appendChild(b); placeholders++; last = m.index + m[0].length;
    }
    if (last < s.length) parent.appendChild(document.createTextNode(s.slice(last)));
    return parent;
  }
  var h = function (tag, cls, text) { return put(el(tag, cls), text); };
  var add = function (parent) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]); return parent; };
  var tableWrap = function (label, table) { var w = el("div", "tw"); w.tabIndex = 0; w.setAttribute("role", "region"); w.setAttribute("aria-label", label + " (좌우로 스크롤)"); w.appendChild(table); return w; };
  function table(cols, rows, cls) {
    var t = el("table", cls || ""), th = el("thead"), tr = el("tr");
    cols.forEach(function (c) { var x = el("th", c.cls || "", c.t); x.scope = "col"; tr.appendChild(x); }); th.appendChild(tr); t.appendChild(th);
    var tb = el("tbody"); rows.forEach(function (r) { tb.appendChild(r); }); t.appendChild(tb); return t;
  }

  // ---------- 주소로 받는 값(고객사·담당자·날짜·번호) ----------
  var qp = new URLSearchParams(location.search);
  var clean = function (v, max) { return String(v || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max || 60); };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var today = new Date(), dateStr = today.getFullYear() + "." + pad(today.getMonth() + 1) + "." + pad(today.getDate());
  var dp = (qp.get("date") || "").match(/^(\d{4})-(\d{2})-(\d{2})$/); if (dp) dateStr = dp[1] + "." + dp[2] + "." + dp[3];
  var client = clean(qp.get("client")) || D.defaults.client, person = clean(qp.get("person")) || D.defaults.person;
  var no = clean(qp.get("no"), 30) || D.defaults.no, validity = clean(qp.get("validity"), 40) || D.defaults.validity;

  // ---------- 금액 ----------
  var T = C.totals(D.items, D.vat);
  var rec = D.items.filter(function (i) { return i.recurring; });
  var P = C.plans(D.options, rec, D.vat), base = P.filter(function (p) { return (D.options.filter(function (o) { return o.id === p.id; })[0] || {}).base; })[0] || P[P.length - 1];
  var vatNote = D.vat.mode === "extra" ? "부가세 별도" : "";
  var vatLabel = D.vat.mode === "extra" ? "(" + Math.round(D.vat.rate * 100) + "%)" : "";

  // ---------- 공통 머리글 ----------
  function topbar() {
    var bar = el("div", "bar no-print"), a = el("a"); a.href = "landing.html"; var img = el("img"); img.src = "assets/logo.png"; img.alt = "EGP"; img.width = 72; img.height = 25; a.appendChild(img);
    var nav = el("nav"); nav.setAttribute("aria-label", "문서 이동");
    [["quote.html", "견적서", kind === "quote"], ["proposal.html", "제안서", kind === "proposal"]].forEach(function (x) { var l = el("a", null, x[1]); l.href = x[0] + (location.search || ""); if (x[2]) l.setAttribute("aria-current", "page"); nav.appendChild(l); });
    var pb = el("button", "btn lime", "인쇄 · PDF로 저장"); pb.type = "button"; pb.addEventListener("click", function () { window.print(); });
    add(bar, a, nav, pb); return bar;
  }
  function draftBanner() { var b = el("p", "draft no-print", "작성 중 초안입니다. 노란색 [ ] 자리는 아직 확정되지 않은 내용이라, 고객에게 보내기 전에 채워야 합니다."); b.setAttribute("role", "note"); b.id = "draft"; return b; }
  var kv = function (k, v) { var d = el("div"); d.appendChild(el("dt", null, k)); var dd = el("dd"); put(dd, v); d.appendChild(dd); return d; };

  // ================= 견적서 =================
  function quote() {
    var doc = el("article", "paper");
    var head = el("header", "doc-h"); add(head, (function () { var i = el("img", "doc-logo"); i.src = "assets/logo.png"; i.alt = "EGP"; i.width = 72; i.height = 25; return i; })(), el("h1", null, "견적서"));
    var meta = el("dl", "meta"); add(meta, kv("견적번호", no), kv("발행일", dateStr), kv("유효기간", validity)); head.appendChild(meta); doc.appendChild(head);

    var parties = el("div", "parties");
    var to = el("section", "party"); to.setAttribute("aria-label", "공급받는자"); add(to, el("h2", null, "공급받는자"), (function () { var d = el("dl"); add(d, kv("고객사", client), kv("담당자", person)); return d; })());
    var from = el("section", "party"); from.setAttribute("aria-label", "공급자"); add(from, el("h2", null, "공급자"), (function () { var d = el("dl"); add(d, kv("상호", co.name || D.issuer), kv("대표", co.ceo || ""), kv("사업자등록번호", co.bizNo || ""), kv("주소", co.address || ""), kv("연락처", [co.phone, co.email].filter(Boolean).join(" · "))); return d; })());
    add(parties, to, from); doc.appendChild(parties);

    // 큰 합계
    var box = el("section", "sum-box"); box.setAttribute("aria-label", "견적 금액");
    add(box, el("p", "sum-k", "첫 달 견적 금액 (10개국어 기본안)" + (vatNote ? " · " + vatNote : "")),
      el("p", "sum-v", "일금 " + C.hangul(T.total) + "원정 (₩" + T.total.toLocaleString("ko-KR") + ")"),
      el("p", "sum-s", "공급가액 " + C.won(T.supply) + (T.tax ? " + 부가세 " + C.won(T.tax) : "")));
    doc.appendChild(box);

    // 품목표
    var rows = [];
    D.items.forEach(function (it, i) {
      var tr = el("tr", "item"), tcat = el("td", "c", it.cat); if (!it.cat) tcat.textContent = "";
      var tn = el("td"); tn.appendChild(el("b", null, it.name));
      add(tr, tcat, tn, el("td", "c", it.period), el("td", "r", it.qty.toLocaleString("ko-KR")), el("td", "r", C.won(it.unit)), el("td", "r strong", C.won(it.qty * it.unit)));
      var dr = el("tr", "detail"), dc = el("td"); dc.colSpan = 6;
      dc.appendChild(h("p", "easy", "쉽게 말하면: " + it.easy));
      var ul = el("ul", "bl"); it.detail.forEach(function (x) { ul.appendChild(h("li", null, x)); }); dc.appendChild(ul); dr.appendChild(dc);
      rows.push([tr, dr]);
    });
    doc.appendChild(el("h2", "sec-h", "견적 내역"));
    var itemsTable = table([{ t: "구분" }, { t: "품목" }, { t: "기간", cls: "c" }, { t: "수량", cls: "r" }, { t: "단가", cls: "r" }, { t: "금액", cls: "r" }], [], "items");
    itemsTable.removeChild(itemsTable.querySelector("tbody"));
    rows.forEach(function (pair) { var tb = el("tbody", "itbody"); pair.forEach(function (r) { tb.appendChild(r); }); itemsTable.appendChild(tb); });   // 품목 하나(요약행+세부행)가 인쇄 때 쪽이 나뉘지 않도록 묶음
    doc.appendChild(tableWrap("견적 내역표", itemsTable));

    var tot = el("dl", "tot");
    var line = function (k, v, cls) { var d = el("div", cls); d.appendChild(el("dt", null, k)); d.appendChild(el("dd", null, v)); return d; };
    add(tot, line("공급가액", C.won(T.supply)));
    if (T.tax) tot.appendChild(line("부가세 " + vatLabel, C.won(T.tax)));
    tot.appendChild(line("합계", C.won(T.total), "grand")); doc.appendChild(tot);

    // 월 비용 한눈에
    doc.appendChild(el("h2", "sec-h", "언어 수별 월 비용 한눈에 보기"));
    doc.appendChild(h("p", "lead", "처음 한 달은 구축(개발)비가 포함되고, 2개월 차부터는 운영비가 적용됩니다. 브랜드 블로그 월 20건 업로드(" + C.won(rec.reduce(function (s, r) { return s + r.qty * r.unit; }, 0)) + ")는 매달 포함했습니다. [매달 진행 여부 확인]"));
    var prow = function (label, key) { var tr = el("tr"); var th = el("th", null, label); th.scope = "row"; tr.appendChild(th); P.forEach(function (p) { var td = el("td", "r"); td.appendChild(el("b", null, C.won(p[key]))); td.appendChild(el("small", null, D.vat.mode === "extra" ? "부가세 포함 " + C.won(p[key + "WithVat"]) : "")); tr.appendChild(td); }); return tr; };
    doc.appendChild(tableWrap("언어 수별 월 비용표", table([{ t: "구분" }].concat(P.map(function (p) { return { t: p.label + (p.id === base.id ? " (기본안)" : ""), cls: "r" }; })), [prow("첫 달 (구축 포함)", "first"), prow("2개월 차부터 (운영)", "next")], "plans")));
    doc.appendChild(el("p", "foot", "공급가액 기준이며 부가세 포함 금액은 작은 글씨로 표시했습니다."));

    // 안내사항
    doc.appendChild(el("h2", "sec-h", "안내사항"));
    var ol = el("ol", "notes"); D.quoteNotes.forEach(function (n) { ol.appendChild(h("li", null, n)); }); doc.appendChild(ol);
    doc.appendChild(h("p", "sign", "위와 같이 견적합니다.   " + dateStr + "   " + (co.name || D.issuer)));
    return doc;
  }

  // ================= 제안서 =================
  function proposal() {
    var Pz = D.proposal, doc = el("article", "paper prop");
    var cover = el("header", "cover"); add(cover, (function () { var i = el("img", "doc-logo"); i.src = "assets/logo.png"; i.alt = "EGP"; i.width = 72; i.height = 25; return i; })(), el("p", "kick", "제안서"), h("h1", null, client + " — " + Pz.title), h("p", "sub", Pz.sub),
      (function () { var d = el("dl", "meta"); add(d, kv("제안일", dateStr), kv("제안", co.name || D.issuer)); return d; })()); doc.appendChild(cover);

    var sum = el("section", "psec"); sum.setAttribute("aria-labelledby", "p-sum"); sum.appendChild(el("h2", "sec-h", "한눈에 보기")); sum.firstChild.id = "p-sum";
    var g = el("div", "cards3");
    Pz.summary.forEach(function (s) {
      var c = el("article", "card"); c.appendChild(el("h3", null, s.h));
      if (s.p === "__PRICE__") {
        var tenFirst = base, five = P.filter(function (p) { return p.id !== base.id; })[0];
        var p = el("p"); p.appendChild(document.createTextNode("10개국어 기준 첫 달 "));
        p.appendChild(el("b", null, C.man(tenFirst.first))); p.appendChild(document.createTextNode(", 2개월 차부터 월 ")); p.appendChild(el("b", null, C.man(tenFirst.next))); p.appendChild(document.createTextNode(vatNote ? " (" + vatNote + ")." : "."));
        if (five) { var q = el("p", "small"); q.textContent = "5개국어는 첫 달 " + C.man(five.first) + ", 2개월 차부터 월 " + C.man(five.next) + "입니다."; c.appendChild(p); c.appendChild(q); } else c.appendChild(p);
      } else c.appendChild(h("p", null, s.p));
      g.appendChild(c);
    }); sum.appendChild(g); doc.appendChild(sum);

    var why = el("section", "psec"); why.setAttribute("aria-labelledby", "p-why"); why.appendChild(el("h2", "sec-h", "왜 필요한가요?")); why.firstChild.id = "p-why";
    why.appendChild(h("p", "analogy", Pz.why.analogy));
    var st = el("ol", "flow3"); Pz.why.steps.forEach(function (s, i) { var li = el("li"); add(li, el("b", null, i + 1), (function () { var d = el("div"); add(d, el("strong", null, s.h), h("p", null, s.p)); return d; })()); st.appendChild(li); }); why.appendChild(st);
    why.appendChild(h("p", "point", Pz.why.point)); doc.appendChild(why);

    var does = el("section", "psec"); does.setAttribute("aria-labelledby", "p-do"); does.appendChild(el("h2", "sec-h", "무엇을 해드리나요?")); does.firstChild.id = "p-do";
    var dg = el("div", "cards2"); Pz.does.forEach(function (x) { var c = el("article", "card"); add(c, el("span", "no", x.n), el("h3", null, x.h), h("p", null, x.p)); dg.appendChild(c); }); does.appendChild(dg); doc.appendChild(does);

    var gl = el("section", "psec"); gl.setAttribute("aria-labelledby", "p-gl"); gl.appendChild(el("h2", "sec-h", "어려운 말, 쉽게 풀어 드립니다")); gl.firstChild.id = "p-gl";
    var dl = el("dl", "gloss"); Pz.glossary.forEach(function (x) { var d = el("div"); add(d, el("dt", null, x.t), h("dd", null, x.d)); dl.appendChild(d); }); gl.appendChild(dl); doc.appendChild(gl);

    var pr = el("section", "psec"); pr.setAttribute("aria-labelledby", "p-pr"); pr.appendChild(el("h2", "sec-h", "이렇게 진행됩니다")); pr.firstChild.id = "p-pr";
    var so = el("ol", "steps4"); Pz.steps.forEach(function (s, i) { var li = el("li"); add(li, el("b", null, i + 1), (function () { var d = el("div"); add(d, el("strong", null, s.h), h("p", null, s.p)); return d; })()); so.appendChild(li); }); pr.appendChild(so); doc.appendChild(pr);

    var cost = el("section", "psec"); cost.setAttribute("aria-labelledby", "p-cost"); cost.appendChild(el("h2", "sec-h", "비용")); cost.firstChild.id = "p-cost";
    var prow = function (label, key) { var tr = el("tr"); var th = el("th", null, label); th.scope = "row"; tr.appendChild(th); P.forEach(function (p) { var td = el("td", "r"); td.appendChild(el("b", null, C.won(p[key]))); tr.appendChild(td); }); return tr; };
    cost.appendChild(tableWrap("비용표", table([{ t: "구분" }].concat(P.map(function (p) { return { t: p.label, cls: "r" }; })), [prow("첫 달 (구축 포함)", "first"), prow("2개월 차부터 (운영)", "next")], "plans")));
    cost.appendChild(el("p", "foot", (vatNote ? "금액은 " + vatNote + "이며 " : "") + "브랜드 블로그 월 20건 업로드 비용을 포함한 월 금액입니다. 자세한 내역은 견적서를 확인해 주세요."));
    doc.appendChild(cost);

    var ca = el("section", "psec"); ca.setAttribute("aria-labelledby", "p-ca"); ca.appendChild(el("h2", "sec-h", "미리 알아 두실 점")); ca.firstChild.id = "p-ca";
    var cl = el("ul", "bl warn"); Pz.cautions.forEach(function (x) { cl.appendChild(h("li", null, x)); }); ca.appendChild(cl); doc.appendChild(ca);

    var nx = el("section", "psec"); nx.setAttribute("aria-labelledby", "p-nx"); nx.appendChild(el("h2", "sec-h", "다음 단계")); nx.firstChild.id = "p-nx";
    var nl = el("ol", "num"); Pz.next.forEach(function (x) { nl.appendChild(h("li", null, x)); }); nx.appendChild(nl);
    nx.appendChild(h("p", "contact", "문의: " + [co.name || D.issuer, co.phone, co.email].filter(Boolean).join(" · "))); doc.appendChild(nx);
    return doc;
  }

  root.textContent = "";
  var body = kind === "proposal" ? proposal() : quote();
  root.appendChild(topbar());
  var wrap = el("div", "sheet"); wrap.appendChild(draftBanner()); wrap.appendChild(body); root.appendChild(wrap);
  document.getElementById("draft").hidden = placeholders === 0;
  document.title = (kind === "proposal" ? "제안서" : "견적서") + " - " + (client === D.defaults.client ? D.issuer : client);
  document.documentElement.setAttribute("data-ready", "1");
})();
