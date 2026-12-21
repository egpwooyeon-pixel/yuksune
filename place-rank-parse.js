// 플레이스 순위 시트(플레이스_순위추적 탭) 값을 화면용 데이터로 바꾸는 순수 함수 모음.
// 화면(admin-place-rank.js)과 시험(tests/node/place-rank.test.mjs)이 같이 씁니다. DOM·네트워크를 쓰지 않아요.
(function (root) {
  const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
  const pad = n => String(n).padStart(2, "0");

  // 날짜 → 한국시간(KST) 기준 YYYY-MM-DD. 시트가 '2026-12-20T15:00:00.000Z'(UTC) 로 내려줘도 하루 밀리지 않게 +9시간으로 계산.
  function kstDay(v) {
    if (v == null || v === "") return "";
    if (v instanceof Date) return isNaN(v) ? "" : new Date(v.getTime() + 9 * 36e5).toISOString().slice(0, 10);
    const s = String(v).trim();
    if (DAY_RE.test(s)) return s;
    let m = /^(\d{4})[.\/-]\s*(\d{1,2})[.\/-]\s*(\d{1,2})\.?$/.exec(s);
    if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    const t = toMs(s);
    return t == null ? "" : new Date(t + 9 * 36e5).toISOString().slice(0, 10);
  }
  // 측정일시 → 밀리초. 'Z'/오프셋이 없는 '2026-12-21 14:30:00' 형태는 한국시간으로 봅니다.
  function toMs(v) {
    if (v == null || v === "") return null;
    if (v instanceof Date) return isNaN(v) ? null : v.getTime();
    if (typeof v === "number") return isFinite(v) ? v : null;
    let s = String(v).trim();
    if (!s) return null;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) s = s.replace(" ", "T") + "+09:00";
    else if (/^\d{4}[.\/]\s*\d{1,2}[.\/]\s*\d{1,2}\.?\s+\d{1,2}:\d{2}/.test(s)) {
      const m = /^(\d{4})[.\/]\s*(\d{1,2})[.\/]\s*(\d{1,2})\.?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(s);
      s = `${m[1]}-${pad(m[2])}-${pad(m[3])}T${pad(m[4])}:${m[5]}:${m[6] || "00"}+09:00`;
    }
    const t = Date.parse(s);
    return isNaN(t) ? null : t;
  }
  const num = v => {
    if (v == null || v === "") return null;
    if (typeof v === "number") return isFinite(v) ? v : null;
    const n = Number(String(v).replace(/[,\s]/g, "").replace(/[^\d.+-]/g, ""));
    return String(v).trim() === "" || !isFinite(n) || !/\d/.test(String(v)) ? null : n;
  };

  // "191위", "191위 (광고 1위 병행)", "1위 (오가닉 1위)", "100위 밖", "100위 밖 (광고 1위 노출 중)"
  // → { rank: 191 | 0(권외) | null(값 없음), adRank: 1 | null, raw }
  function parseRank(v) {
    if (v == null || String(v).trim() === "") return { rank: null, adRank: null, raw: "" };
    if (typeof v === "number") return { rank: isFinite(v) ? v : null, adRank: null, raw: String(v) };
    const raw = String(v).trim();
    const ad = /광고\s*(\d+)\s*위/.exec(raw);
    const adRank = ad ? Number(ad[1]) : null;
    const main = raw.replace(/\([^)]*\)/g, " ").trim();      // 괄호 안(광고·오가닉 설명)은 본 순위 계산에서 뺍니다
    if (/밖/.test(main)) return { rank: 0, adRank, raw };
    const m = /(\d+)\s*위/.exec(main);
    if (m) return { rank: Number(m[1]), adRank, raw };
    if (/^\d+$/.test(main)) return { rank: Number(main), adRank, raw };
    return { rank: null, adRank, raw };
  }

  const truthy = v => /^(y|yes|true|1|o|예|제외|광고\s*제외)$/i.test(String(v == null ? "" : v).trim());
  const placeUrl = id => /^\d{5,}$/.test(String(id || "").trim()) ? "https://map.naver.com/p/entry/place/" + String(id).trim() : "";
  const s = v => (v == null ? "" : String(v).trim());

  // rows → 키워드 묶음. key = `${키워드}|${플레이스ID || 매칭상호명 || 타깃}`
  // 같은 날 여러 번 측정되면 측정일시가 가장 늦은 한 건만 그 날의 대표값으로 씁니다.
  function build(rows) {
    const map = new Map();
    (Array.isArray(rows) ? rows : []).forEach((r, idx) => {
      if (!r || typeof r !== "object") return;
      const kw = s(r["키워드"]);
      if (!kw) return;
      const at = toMs(r["측정일시"]);
      const day = kstDay(r["측정일"]) || (at != null ? kstDay(new Date(at)) : "");
      if (!day) return;
      const pid = s(r["플레이스ID"]), name = s(r["매칭상호명"]), target = s(r["타깃"]);
      const key = `${kw}|${pid || name || target}`;
      let g = map.get(key);
      if (!g) { g = { key, keyword: kw, group: s(r["그룹"]) || "기타", target, placeId: pid, name: name || target, days: new Map() }; map.set(key, g); }
      const rk = parseRank(r["현재순위"]);
      const rec = {
        day, at, idx, rank: rk.rank, adRank: rk.adRank, raw: rk.raw,
        save: num(r["저장수"]), blog: num(r["블로그리뷰"]), visitor: num(r["방문자리뷰"]), comp: num(r["경쟁업체수"]),
        info: s(r["탐색정보"]), measuredText: s(r["측정일시"]),
        sort: s(r["정렬"]), coord: s(r["좌표정책"]), type: s(r["노출유형"]), adExcluded: truthy(r["광고제외"]), name, pid, target, group: s(r["그룹"]),
      };
      const old = g.days.get(day);
      if (!old || (rec.at ?? -1) > (old.at ?? -1) || ((rec.at ?? -1) === (old.at ?? -1) && rec.idx > old.idx)) g.days.set(day, rec);
    });
    const out = [];
    for (const g of map.values()) {
      const series = [...g.days.values()].sort((a, b) => (a.day < b.day ? 1 : -1));   // 최신 → 과거
      series.forEach((rec, i) => {
        const prev = series[i + 1];       // 하루 건너뛰었으면 가장 최근 이전 기록
        rec.rankDelta = rankDelta(prev && prev.rank, rec.rank);
        rec.d = {};
        for (const k of ["save", "blog", "visitor", "comp"]) rec.d[k] = prev && prev[k] != null && rec[k] != null ? rec[k] - prev[k] : null;
      });
      const latest = series[0];
      Object.assign(g, {
        series, latest,
        byDay: g.days,
        name: (latest && latest.name) || g.name,
        placeId: (latest && latest.pid) || g.placeId,
        sort: latest ? latest.sort : "",
        near: !!latest && /주변/.test(latest.coord + " " + latest.info),
        pension: !!latest && /펜션/.test(latest.type + " " + latest.info),
      });
      delete g.days;
      out.push(g);
    }
    out.sort((a, b) => (a.group + a.keyword < b.group + b.keyword ? -1 : 1));
    return out;
  }

  // 직전 순위 − 현재 순위. 숫자가 작아지면 상승(+). 권외(0)가 걸리면 숫자 대신 진입/이탈로 표시.
  function rankDelta(prev, cur) {
    if (prev == null || cur == null) return null;
    if (prev === 0 && cur === 0) return null;
    if (prev === 0) return { kind: "enter", n: 0 };
    if (cur === 0) return { kind: "exit", n: 0 };
    const n = prev - cur;
    return n === 0 ? null : { kind: n > 0 ? "up" : "down", n: Math.abs(n) };
  }

  // 오늘(KST)부터 거꾸로 n일의 날짜 목록 (최신이 맨 앞)
  function lastDays(n, todayStr) {
    const base = todayStr && DAY_RE.test(todayStr) ? Date.parse(todayStr + "T00:00:00Z") : Date.parse(kstDay(new Date()) + "T00:00:00Z");
    return Array.from({ length: n }, (_, i) => new Date(base - i * 864e5).toISOString().slice(0, 10));
  }
  const DOW = ["일", "월", "화", "수", "목", "금", "토"];
  const dow = day => DOW[new Date(day + "T00:00:00Z").getUTCDay()];

  function summarize(groups) {
    const withRank = groups.filter(g => g.latest && g.latest.rank != null);
    let up = 0, down = 0, latestAt = null;
    for (const g of groups) {
      const d = g.latest && g.latest.rankDelta;
      if (d) { if (d.kind === "up" || d.kind === "enter") up++; else down++; }
      for (const r of g.series) if (r.at != null && (latestAt == null || r.at > latestAt)) latestAt = r.at;
    }
    const ex = groups.filter(g => g.latest && g.latest.adExcluded).length;
    return {
      keywords: groups.length,
      groups: new Set(groups.map(g => g.group)).size,
      inRank: withRank.filter(g => g.latest.rank > 0).length,
      top5: withRank.filter(g => g.latest.rank > 0 && g.latest.rank <= 5).length,
      up, down, latestAt,
      basis: !groups.length ? "" : ex === groups.length ? "광고 제외" : ex === 0 ? "광고 포함" : `광고 제외 ${ex}건 · 포함 ${groups.length - ex}건`,
    };
  }

  // CSV 한 칸: 따옴표 이스케이프 + 엑셀 수식 실행 방지(= + - @ 로 시작하면 앞에 ' 를 붙임)
  const csvCell = v => { let t = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };

  const api = { kstDay, toMs, num, parseRank, placeUrl, build, rankDelta, lastDays, dow, summarize, csvCell };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PRParse = api;
})(typeof window !== "undefined" ? window : globalThis);
