// 블로그 간단 분석 화면 — 서버 함수(blog-analyze)가 네이버 공개 RSS를 읽어 정리한 값을 보여줍니다. 로그인한 회원 전용.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dt = iso => { if (!iso) return "-"; const d = new Date(iso); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };
const ERR = {
  login_required: "로그인 후 이용할 수 있어요.",
  bad_blog: "네이버 블로그 주소나 아이디를 확인해 주세요. (예: https://blog.naver.com/아이디)",
  blog_not_found: "블로그를 찾지 못했어요. 아이디를 확인하거나, 비공개 블로그가 아닌지 확인해 주세요.",
  rate_limited: "짧은 시간에 너무 많이 조회했어요. 잠시 후 다시 시도해 주세요.",
};
const err = m => { $("bc-err").hidden = !m; $("bc-err").textContent = m || ""; };

function draw(d) {
  $("bc-res").hidden = false;
  $("bc-name").textContent = d.title || d.blogId;
  $("bc-open").href = "https://blog.naver.com/" + encodeURIComponent(d.blogId);
  if (d.empty || !d.stats) {
    $("bc-stats").innerHTML = ""; $("bc-cats").innerHTML = ""; $("bc-recent").innerHTML = "";
    $("bc-sample").textContent = "공개된 글이 아직 없거나 목록을 읽지 못했어요."; return;
  }
  const s = d.stats;
  const cell = (k, v, u) => `<div class="bc-cell"><span>${esc(k)}</span><b>${esc(v)}</b>${u ? `<small>${esc(u)}</small>` : ""}</div>`;
  $("bc-stats").innerHTML =
    cell("마지막 글", s.daysSinceLast === 0 ? "오늘" : s.daysSinceLast + "일 전", dt(s.lastPostAt)) +
    cell("최근 7일 글", s.posts7d + "개", "") +
    cell("최근 30일 글", s.posts30d + "개", "") +
    cell("주 평균", s.perWeek == null ? "-" : s.perWeek + "개", "읽은 글 기준");
  $("bc-cats").innerHTML = d.categories.map(c => `<span>${esc(c.name)} <em>${c.count}</em></span>`).join("") || "<span>분류 정보 없음</span>";
  $("bc-recent").innerHTML = d.recent.map(r => `<li><span>${dt(r.date)}</span>${r.link ? `<a href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.title) || "(제목 없음)"}</a>` : esc(r.title) || "(제목 없음)"}</li>`).join("");
  $("bc-sample").textContent = `읽은 글 ${s.sampled}개 (${s.spanDays}일 치) 기준이에요. 조회 시각 ${new Date(d.fetchedAt).toLocaleString("ko-KR")}`;
}

let busy = false;
$("bc-form").addEventListener("submit", async e => {
  e.preventDefault(); if (busy) return; err("");
  const v = $("bc-in").value.trim();
  if (!v) return err("블로그 주소나 아이디를 입력해 주세요.");
  if (!window.sbReady) return err("서버 연결 키가 설정되지 않았습니다.");
  const { data: sess } = await sb.auth.getSession();
  if (!(sess.session && sess.session.user)) return location.assign("login.html?next=blog-check.html");
  busy = true; $("bc-go").disabled = true; $("bc-wait").hidden = false; $("bc-res").hidden = true;
  try {
    const { data, error } = await sb.functions.invoke("blog-analyze", { body: { blog: v } });
    let code = data && data.error;
    if (error && !code) { try { const b = await error.context.json(); code = b && b.error; } catch (_) { code = "x"; } }
    if (code || !data || !data.ok) err(ERR[code] || "지금은 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    else draw(data);
  } catch (_) { err("지금은 불러오지 못했어요. 잠시 후 다시 시도해 주세요."); }
  busy = false; $("bc-go").disabled = false; $("bc-wait").hidden = true;
});
