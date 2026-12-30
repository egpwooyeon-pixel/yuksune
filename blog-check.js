// 블로그 간단 분석 화면 — 서버 함수(blog-analyze)가 네이버 공개 RSS를 읽어 정리한 값을 보여줍니다. 로그인한 회원 전용.
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dt = iso => { if (!iso) return "-"; const d = new Date(iso); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };
const ERR = {
  login_required: "로그인 후 이용할 수 있어요.",
  bad_blog: "네이버 블로그 주소나 아이디를 확인해 주세요. (예: https://blog.naver.com/아이디)",
  blog_not_found: "블로그를 찾지 못했어요. 아이디를 확인하거나, 비공개 블로그가 아닌지 확인해 주세요.",
  too_many: "한 번에 최대 4곳까지 볼 수 있어요.",
  rate_limited: "짧은 시간에 너무 많이 조회했어요. 잠시 후 다시 시도해 주세요.",
};
const LV = { active: "활발", normal: "보통", slow: "뜸함", dormant: "휴면" };
const lv = r => `<span class="bc-lv ${esc(r.level)}">${esc(LV[r.level] || "-")}</span>`;
const err = m => { $("bc-err").hidden = !m; $("bc-err").textContent = m || ""; };

function draw(d) {
  $("bc-res").hidden = false;
  $("bc-name").textContent = d.title || d.blogId;
  $("bc-badges").innerHTML = lv(d) + (d.topic ? `<span class="bc-tp">추정 주제 · ${esc(d.topic)}</span>` : "");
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

let mode = "one", busy = false, rows = [];
$("bc-tabs").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return; mode = b.dataset.m; err("");
  document.querySelectorAll("#bc-tabs button").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", String(x === b)); });
  $("bc-in").hidden = mode !== "one"; $("bc-many").hidden = mode !== "many";
  $("bc-res").hidden = true; $("bc-multi").hidden = true;
});
const LVO = { active: 0, normal: 1, slow: 2, dormant: 3 };
const SORT = {
  lv: r => LVO[r.level] == null ? 9 : LVO[r.level],
  last: r => -(r.stats && r.stats.lastPostAt ? Date.parse(r.stats.lastPostAt) : 0),
  p30: r => -(r.stats ? r.stats.posts30d : -1),
  pw: r => -(r.stats && r.stats.perWeek != null ? r.stats.perWeek : -1),
};
function drawMany() {
  const ok = rows.filter(r => r.ok).sort((a, b) => SORT[$("bc-sort").value](a) - SORT[$("bc-sort").value](b));
  const bad = rows.filter(r => !r.ok);
  $("bc-mcount").textContent = `${rows.length}곳 중 ${ok.length}곳 분석`;
  const lastTxt = s => !s || s.daysSinceLast == null ? "-" : (s.daysSinceLast === 0 ? "오늘" : s.daysSinceLast + "일 전") + " (" + dt(s.lastPostAt) + ")";
  $("bc-mbody").innerHTML = ok.map(r => `<tr><td><a href="https://blog.naver.com/${encodeURIComponent(r.blogId)}" target="_blank" rel="noopener"><b>${esc(r.title || r.blogId)}</b></a><small>@${esc(r.blogId)}</small></td>
    <td>${lv(r)}</td><td>${esc(r.topic || "-")}</td><td>${r.categories && r.categories[0] ? esc(r.categories[0].name) : "-"}</td><td>${lastTxt(r.stats)}</td><td>${r.stats ? r.stats.posts7d : "-"}</td><td>${r.stats ? r.stats.posts30d : "-"}</td><td>${r.stats && r.stats.perWeek != null ? r.stats.perWeek : "-"}</td></tr>`).join("")
    + bad.map(r => `<tr class="bc-bad"><td><b>${esc(r.input)}</b></td><td colspan="7">${esc(ERR[r.error] || "불러오지 못했어요.")}</td></tr>`).join("");
  $("bc-msample").textContent = "공개된 최근 글 목록 기준이에요. 블로그 지수·방문자 수·순위는 제공하지 않아요. 입력한 블로그가 본인 것인지는 확인하지 않아요.";
  $("bc-multi").hidden = false;
}
$("bc-sort").addEventListener("change", () => rows.length && drawMany());
$("bc-csv").addEventListener("click", () => {
  const q = v => '"' + String(v == null ? "" : v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';   // 엑셀에서 수식으로 읽히지 않게
  const head = ["블로그 아이디", "블로그 이름", "활동 상태", "추정 주제", "주요 분류", "마지막 글", "최근 7일", "최근 30일", "주 평균"];
  const lines = rows.filter(r => r.ok && r.stats).map(r => [r.blogId, r.title, LV[r.level] || "", r.topic || "", r.categories[0] ? r.categories[0].name : "", dt(r.stats.lastPostAt), r.stats.posts7d, r.stats.posts30d, r.stats.perWeek].map(q).join(","));
  const blob = new Blob(["\ufeff" + [head.map(q).join(",")].concat(lines).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "blog-analysis.csv"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

$("bc-form").addEventListener("submit", async e => {
  e.preventDefault(); if (busy) return; err("");
  const list = mode === "many" ? $("bc-many").value.split(/\n+/).map(x => x.trim()).filter(Boolean) : [$("bc-in").value.trim()].filter(Boolean);
  if (!list.length) return err(mode === "many" ? "블로그 주소나 아이디를 한 줄에 하나씩 입력해 주세요." : "블로그 주소나 아이디를 입력해 주세요.");
  if (list.length > 4) return err("한 번에 최대 4곳까지 볼 수 있어요.");
  if (!window.sbReady) return err("서버 연결 키가 설정되지 않았습니다.");
  const { data: sess } = await sb.auth.getSession();
  if (!(sess.session && sess.session.user)) return location.assign("login.html?next=blog-check.html");
  busy = true; $("bc-go").disabled = true; $("bc-wait").hidden = false; $("bc-res").hidden = true; $("bc-multi").hidden = true;
  try {
    const { data, error } = await sb.functions.invoke("blog-analyze", { body: mode === "many" ? { blogs: list } : { blog: list[0] } });
    let code = data && data.error;
    if (error && !code) { try { const b = await error.context.json(); code = b && b.error; } catch (_) { code = "x"; } }
    if (code || !data || !data.ok) err(ERR[code] || "지금은 불러오지 못했어요. 잠시 후 다시 시도해 주세요.");
    else if (mode === "many") { rows = data.results || []; drawMany(); }
    else draw(data);
  } catch (_) { err("지금은 불러오지 못했어요. 잠시 후 다시 시도해 주세요."); }
  busy = false; $("bc-go").disabled = false; $("bc-wait").hidden = true;
});
