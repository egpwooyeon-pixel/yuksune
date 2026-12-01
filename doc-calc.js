// 견적서·제안서의 금액 계산과 표기 도우미 (브라우저와 Node 시험에서 같은 코드를 씀)
//  · 금액은 데이터(doc-data.js)의 단가×수량으로만 계산해요. 화면에 숫자를 직접 적지 않아요.
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api; else root.DOCCALC = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  var won = function (n) { return Number(n).toLocaleString("ko-KR") + "원"; };
  // 15,300,000 → "1,530만원" (만 원 단위로 떨어질 때만, 아니면 원 단위 그대로)
  var man = function (n) { n = Number(n); return n % 10000 === 0 ? (n / 10000).toLocaleString("ko-KR") + "만원" : won(n); };
  var D = "영일이삼사오육칠팔구".split(""), SD = ["", "십", "백", "천"], BIG = ["", "만", "억", "조"];
  // 3960000 → "삼백구십육만" (금액 읽기: 일 앞의 "일"은 생략하지 않고 그대로 읽는 견적서 관례를 따름)
  var hangul = function (n) {
    n = Math.floor(Number(n)); if (!(n > 0)) return "영";
    var out = "", g = 0;
    while (n > 0) {
      var part = n % 10000, s = "";
      if (part) { for (var i = 0; i < 4; i++) { var d = Math.floor(part / Math.pow(10, i)) % 10; if (d) s = D[d] + SD[i] + s; } out = s + BIG[g] + out; }
      n = Math.floor(n / 10000); g++;
    }
    return out;
  };
  // 항목 합계 → 공급가액·부가세·합계. vat: { mode: "extra"(별도: 합계에 더함) | "none"(표시 안 함), rate: 0.1 }
  function totals(items, vat) {
    var lines = items.map(function (it) { return { name: it.name, qty: it.qty, unit: it.unit, amount: it.qty * it.unit }; });
    var supply = lines.reduce(function (s, l) { return s + l.amount; }, 0);
    var mode = (vat && vat.mode) || "none", rate = vat && vat.rate != null ? vat.rate : 0.1;
    var tax = mode === "extra" ? Math.round(supply * rate) : 0;
    return { lines: lines, supply: supply, tax: tax, total: supply + tax, vatMode: mode, rate: rate };
  }
  // 언어 수 옵션별 비용: 첫 달 = 구축 포함 첫 달 금액 + 월 반복 항목, 2개월 차부터 = 운영비 + 월 반복 항목
  function plans(options, recurring, vat) {
    var rec = recurring.reduce(function (s, r) { return s + r.qty * r.unit; }, 0);
    var mode = (vat && vat.mode) || "none", rate = vat && vat.rate != null ? vat.rate : 0.1;
    var withVat = function (x) { return mode === "extra" ? x + Math.round(x * rate) : x; };
    return options.map(function (o) {
      var first = o.first + rec, next = o.monthly + rec;
      return { id: o.id, label: o.label, first: first, next: next, firstWithVat: withVat(first), nextWithVat: withVat(next), base: o.first, monthly: o.monthly, recurring: rec };
    });
  }
  return { won: won, man: man, hangul: hangul, totals: totals, plans: plans };
});
