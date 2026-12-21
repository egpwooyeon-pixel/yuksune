// 플레이스 순위 대시보드 (운영자 전용). 시트 값은 서버 함수 place-rank-sheet 가 읽어 줍니다 (시트 주소는 서버 비밀값에만 있고 이 화면은 모릅니다).
// 모든 값은 textContent/setAttribute 로만 화면에 넣어요 (시트에 HTML 이 들어 있어도 실행되지 않음).
const $ = id => document.getElementById(id);
const cfg = window.WOORI || {};
const sb = cfg.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
const P = window.PRParse;

// ───── 설정 (여기만 바꾸면 돼요) ─────
const PR_CONFIG = {
  FUNCTION: "place-rank-sheet",   // 시트를 읽어 주는 서버 함수 이름
  USE_SAMPLE: false,              // true 면 시트 대신 샘플 데이터로 화면을 봅니다 (개발 중 확인용). 주소 끝에 ?sample=1 을 붙여도 같아요.
};
const SAMPLE = PR_CONFIG.USE_SAMPLE || /[?&]sample=1\b/.test(location.search);

const st = { rows: [], groups: [], group: "전체", q: "", days: 7, review: false, closed: new Set(), sample: SAMPLE, loading: false };

const el = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.filter(x => x != null)); return e;
};
const SVG_UP = '<svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M5 1.5 9 8H1z" fill="currentColor"/></svg>';
const SVG_DN = '<svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M5 8.5 1 2h8z" fill="currentColor"/></svg>';
const SVG_CHEV = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const svgSpan = (cls, svg, text) => { const s = el("span", { class: cls }); s.insertAdjacentHTML("afterbegin", svg); s.append(text); return s; };   // svg 는 위 상수만 들어가요
const fmtN = n => n == null ? "" : n.toLocaleString("ko-KR");
const fmtKst = ms => { if (ms == null) return ""; const d = new Date(ms + 9 * 36e5).toISOString(); return `${d.slice(5, 10)} ${d.slice(11, 16)}`; };
const todayKst = () => P.kstDay(new Date());

const MSG = {
  unauthorized: "운영자 로그인이 필요해요. 다시 로그인해 주세요.",
  not_configured: "시트 주소가 서버에 설정되지 않았어요. Supabase > Edge Functions > Secrets 에 PLACE_RANK_SHEET_API_URL 을 저장해 주세요.",
  sheet_unreachable: "구글 시트에 연결하지 못했어요. 잠시 후 새로고침해 보세요.",
  sheet_bad: "시트가 데이터가 아닌 응답을 줬어요. Apps Script 배포의 '액세스: 전체'와 주소(…/exec)를 확인해 주세요.",
  sheet_error: "시트에서 오류 응답이 왔어요. 탭 이름(플레이스_순위추적)과 토큰 설정을 확인해 주세요.",
  sheet_too_big: "시트 데이터가 너무 커요. 오래된 행을 정리해 주세요.",
  function_missing: "서버 함수(place-rank-sheet)에 연결하지 못했어요. 배포되어 있는지 확인해 주세요.",
};
async function fnError(error) { try { return (await error.context.json()).error || ""; } catch (_) { return ""; } }
const errText = code => MSG[code] || (/^sheet_http_/.test(code) ? "시트가 오류(" + code.slice(11) + ")를 반환했어요. Apps Script 배포 상태를 확인해 주세요." : "불러오지 못했어요. 잠시 후 다시 시도해 주세요.");

// ───── 상태 화면 (불러오는 중 / 오류 / 데이터 없음) ─────
function showState(text, kind, withSample) {
  const box = $("pr-state"); box.hidden = false; box.className = "box pr-state " + (kind || ""); box.textContent = "";
  box.append(el("p", { text }));
  if (withSample) box.append(el("button", { class: "btn", type: "button", text: "샘플로 디자인 보기", onclick: () => { st.sample = true; load(false); } }));
  $("pr-kpis").hidden = $("pr-bar").hidden = $("pr-tablebox").hidden = $("pr-foot").hidden = true;
}

async function load(refresh) {
  if (st.loading) return;
  st.loading = true; $("pr-refresh").disabled = true;
  showState("불러오는 중…");
  try {
    let rows;
    if (st.sample) rows = window.PR_SAMPLE.make();
    else {
      const { data, error } = await sb.functions.invoke(PR_CONFIG.FUNCTION, { body: { refresh: !!refresh } });
      if (error) { const code = await fnError(error); return showState(errText(code || "function_missing"), "err", true); }
      if (!data || data.ok !== true) return showState(errText(data && data.error), "err", true);
      rows = data.rows;
    }
    st.rows = rows; st.groups = P.build(rows);
    $("pr-sample-note").hidden = !st.sample;
    if (!st.groups.length) return showState("표시할 순위 데이터가 아직 없어요. 시트의 '플레이스_순위추적' 탭에 측정 결과가 쌓이면 여기에 나타납니다.", "", true);
    if (st.group !== "전체" && !st.groups.some(g => g.group === st.group)) st.group = "전체";
    $("pr-state").hidden = true; $("pr-kpis").hidden = $("pr-bar").hidden = $("pr-tablebox").hidden = $("pr-foot").hidden = false;
    render();
  } catch (_) {
    showState(errText(""), "err", true);
  } finally { st.loading = false; $("pr-refresh").disabled = false; }
}

// ───── 화면 그리기 ─────
function visible() {
  const q = st.q.trim().toLowerCase();
  return st.groups.filter(g => (st.group === "전체" || g.group === st.group) && (!q || [g.keyword, g.name, g.placeId].some(v => String(v || "").toLowerCase().includes(q))));
}
function render() { renderKpi(); renderTabs(); renderTable(); }

function renderKpi() {
  const s = P.summarize(st.groups);
  $("k1").textContent = s.keywords + "개"; $("k1s").textContent = `그룹 ${s.groups}개`;
  $("k2").textContent = s.inRank + "건"; $("k2s").textContent = `상위 5위 이내 ${s.top5}건`;
  $("k3u").textContent = "▲ " + s.up; $("k3d").textContent = "▼ " + s.down;
  $("k4").textContent = s.latestAt == null ? "-" : fmtKst(s.latestAt); $("k4s").textContent = s.basis ? "측정 기준: " + s.basis : "";
}
function renderTabs() {
  const box = $("pr-tabs"); box.textContent = "";
  const names = [...new Set(st.groups.map(g => g.group))];
  [["전체", st.groups.length], ...names.map(n => [n, st.groups.filter(g => g.group === n).length])].forEach(([n, c]) => {
    const b = el("button", { type: "button", role: "tab", class: n === st.group ? "on" : "", "aria-selected": String(n === st.group), onclick: () => { st.group = n; renderTabs(); renderTable(); } }, n + " ", el("em", { text: String(c) }));
    box.append(b);
  });
}

function delta(d, big) {
  if (!d) return null;
  const cls = "rank-hero-delta " + (d.kind === "up" || d.kind === "enter" ? "up" : "down") + (big ? " big" : "");
  if (d.kind === "enter") return el("span", { class: cls, text: "진입" });
  if (d.kind === "exit") return el("span", { class: cls, text: "이탈" });
  return svgSpan(cls, d.kind === "up" ? SVG_UP : SVG_DN, String(d.n));
}
const metricDelta = n => !n ? null : el("span", { class: "delta " + (n > 0 ? "up" : "down"), text: (n > 0 ? "+" : "-") + fmtN(Math.abs(n)) });
const rankText = r => (r.rank > 0 ? String(r.rank) : r.rank === 0 ? "권외" : "-");

function tip(rec) {   // 마우스를 올렸을 때 보이는 설명 (측정일시 · 원본 순위 · 탐색정보)
  const when = rec.at != null ? fmtKst(rec.at) + " (KST)" : rec.measuredText;
  return [when ? "측정일시: " + when : "", rec.raw ? "원본 순위: " + rec.raw : "", rec.info ? "탐색정보: " + rec.info : ""].filter(Boolean).join("\n");
}

function dayCard(g, day, today) {
  const rec = g.byDay.get(day);
  const card = el("div", { class: "day-card" + (day === today ? " day-today" : "") + (rec ? "" : " day-none") });
  if (rec) card.setAttribute("title", tip(rec));
  const dw = P.dow(day);
  card.append(el("div", { class: "day-card-header" },
    el("span", { class: "dd", text: day.slice(5) }), el("span", { class: "dow " + (dw === "토" ? "sat" : dw === "일" ? "sun" : ""), text: dw }), day === today ? el("span", { class: "today-badge", text: "오늘" }) : null));
  const wrap = el("div", { class: "day-rank-wrap" });
  if (!rec || rec.rank == null) wrap.append(el("span", { class: "day-empty", text: rec ? "순위 없음" : "측정 없음" }));
  else {
    const line = el("div", { class: "rank-hero-line" }, el("span", { class: "rank-hero" + (rec.rank === 0 ? " out" : ""), text: rankText(rec) }));
    if (rec.rank > 0) line.append(el("span", { class: "rank-hero-suffix", text: "위" }));
    const dl = delta(rec.rankDelta); if (dl) line.append(dl);
    wrap.append(line);
  }
  if (rec && rec.adRank != null) wrap.append(el("div", { class: "ad-chip", text: `광고 ${rec.adRank}위` }));
  card.append(wrap);
  const rv = el("div", { class: "day-review" });
  if (rec) [["저장", "save", "#7c3aed"], ["블로그", "blog", "#2563eb"], ["방문자", "visitor", "#059669"], ["경쟁업체", "comp", "#64748b"]].forEach(([l, k, c]) => {
    if (rec[k] == null) return;
    const v = el("span", { class: "val", text: fmtN(rec[k]) + " " }); const md = metricDelta(rec.d[k]); if (md) v.append(md);
    rv.append(el("div", { class: "metric-row", style: "color:" + c }, el("span", { class: "lbl", text: l }), v));
  });
  card.append(rv);
  return card;
}

function renderTable() {
  const body = $("pr-body"); body.textContent = "";
  const list = visible(), today = todayKst(), days = P.lastDays(st.days, today);
  if (!list.length) { body.append(el("tr", {}, el("td", { colspan: "5", class: "empty", text: "조건에 맞는 키워드가 없어요." }))); return; }
  list.forEach(g => {
    const open = !st.closed.has(g.key), L = g.latest || {};
    const tr = el("tr", { class: "pr-row", "data-key": g.key });
    const kwc = el("td", { "data-label": "키워드", class: "c-kw" });
    const badges = el("div", { class: "pr-badges" }, el("span", { class: "bd grp", text: g.group }));
    if (g.sort) badges.append(el("span", { class: "bd", text: g.sort }));
    if (g.near) badges.append(el("span", { class: "bd near", text: "주변검색" }));
    if (g.pension) badges.append(el("span", { class: "bd pen", text: "펜션병행" }));
    kwc.append(el("div", { class: "pr-kw" }, el("span", { class: "chev" + (open ? " open" : ""), "aria-hidden": "true" }), el("b", { text: g.keyword })), badges);
    kwc.querySelector(".chev").insertAdjacentHTML("afterbegin", SVG_CHEV);
    const pc = el("td", { "data-label": "플레이스" });
    const url = P.placeUrl(g.placeId);
    pc.append(url ? el("a", { href: url, target: "_blank", rel: "noopener noreferrer", class: "pr-name", text: g.name || g.placeId }) : el("span", { class: "pr-name", text: g.name || "-" }));
    pc.append(el("small", { text: [g.placeId ? "ID " + g.placeId : "", L.at != null ? fmtKst(L.at) : ""].filter(Boolean).join(" · ") }));
    const rc = el("td", { "data-label": "최근 순위", class: "c-rank" });
    if (L.rank != null) {
      const line = el("div", { class: "rank-hero-line" }, el("span", { class: "rank-hero" + (L.rank === 0 ? " out" : ""), text: rankText(L) }));
      if (L.rank > 0) line.append(el("span", { class: "rank-hero-suffix", text: "위" }));
      const dl = delta(L.rankDelta, true); if (dl) line.append(dl);
      rc.append(line);
    } else rc.append(el("span", { class: "muted", text: "-" }));
    if (L.adRank != null) rc.append(el("div", { class: "ad-chip", text: `광고 ${L.adRank}위` }));
    const mc = el("td", { "data-label": "저장·리뷰·경쟁업체", class: "c-met" });
    [["저장", "save"], ["블로그", "blog"], ["방문자", "visitor"], ["경쟁", "comp"]].forEach(([l, k]) => {
      if (L[k] == null) return;
      const s = el("span", { class: "sum" }, el("i", { text: l }), " " + fmtN(L[k]) + " "); const md = metricDelta(L.d && L.d[k]); if (md) s.append(md); mc.append(s);
    });
    if (!mc.childNodes.length) mc.append(el("span", { class: "muted", text: "-" }));
    const tc = el("td", { class: "c-tg" }, el("button", { class: "btn pr-tg", type: "button", "aria-expanded": String(open), "aria-label": g.keyword + " 일자별 보기 " + (open ? "접기" : "펼치기"), text: open ? "접기" : "펼치기" }));
    tr.append(kwc, pc, rc, mc, tc);
    const hasRev = g.series.some(r => r.save != null || r.blog != null || r.visitor != null || r.comp != null);
    const ex = el("tr", { class: "date-expand-row", "data-has-review": hasRev ? "1" : "0" }); ex.hidden = !open;
    const grid = el("div", { class: "day-grid" + (st.review ? " show-review" : ""), "data-days": String(st.days) });
    days.forEach(d => grid.append(dayCard(g, d, today)));
    ex.append(el("td", { colspan: "5" }, grid));
    const toggle = () => {
      const now = ex.hidden; ex.hidden = !now;
      if (now) st.closed.delete(g.key); else st.closed.add(g.key);
      const b = tr.querySelector(".pr-tg"); b.textContent = now ? "접기" : "펼치기"; b.setAttribute("aria-expanded", String(now)); b.setAttribute("aria-label", g.keyword + " 일자별 보기 " + (now ? "접기" : "펼치기"));
      tr.querySelector(".chev").classList.toggle("open", now);
    };
    tr.addEventListener("click", e => { if (e.target.closest("a")) return; toggle(); });
    body.append(tr, ex);
  });
}

// ───── 도구 막대 ─────
function setAll(open) { visible().forEach(g => open ? st.closed.delete(g.key) : st.closed.add(g.key)); renderTable(); }
function csv() {
  const list = visible(), days = P.lastDays(st.days, todayKst());
  const head = ["키워드", "그룹", "상호명", "플레이스ID", "측정일", "순위", "광고순위", "원본순위", "저장수", "블로그리뷰", "방문자리뷰", "경쟁업체수"];
  const lines = [head.map(P.csvCell).join(",")];
  list.forEach(g => days.forEach(d => { const r = g.byDay.get(d); if (!r) return;
    lines.push([g.keyword, g.group, g.name, g.placeId, d, r.rank === 0 ? "권외" : r.rank, r.adRank, r.raw, r.save, r.blog, r.visitor, r.comp].map(P.csvCell).join(",")); }));
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = el("a", { href: URL.createObjectURL(blob), download: `place-rank-${todayKst().replace(/-/g, "")}.csv` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
$("pr-q").addEventListener("input", e => { st.q = e.target.value; renderTable(); });
document.querySelectorAll(".pr-seg button").forEach(b => b.addEventListener("click", () => {
  st.days = Number(b.dataset.days); document.querySelectorAll(".pr-seg button").forEach(x => x.classList.toggle("on", x === b)); renderTable();
}));
$("pr-rev").addEventListener("change", e => { st.review = e.target.checked; document.querySelectorAll(".day-grid").forEach(g => g.classList.toggle("show-review", st.review)); });
$("pr-open").addEventListener("click", () => setAll(true));
$("pr-close").addEventListener("click", () => setAll(false));
$("pr-csv").addEventListener("click", csv);
$("pr-refresh").addEventListener("click", () => load(true));

// ───── 관리자 확인 후 시작 ─────
const gate = t => { $("gate").hidden = false; $("app").hidden = true; $("gate").textContent = t; };
(async function init() {
  if (!sb) return gate("설정(config.js)이 비어 있어요.");
  const { data } = await sb.auth.getSession(), u = data.session && data.session.user;
  if (!u) return location.replace("admin-login.html");
  const { data: p } = await sb.from("profiles").select("nickname,role").eq("id", u.id).maybeSingle();
  if (!p || p.role !== "admin") return gate("관리자만 볼 수 있는 페이지예요.");
  $("me-name").textContent = p.nickname || "운영자"; $("me-mail").textContent = u.email || "";
  $("gate").hidden = true; $("app").hidden = false;
  load(false);
})();
