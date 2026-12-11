// 마이페이지: 휴대폰번호 · SNS 계정 연동 · 신청 내역
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KO = { login_required: "로그인이 필요해요.", bad_phone: "휴대폰번호를 010-0000-0000 형식으로 입력해 주세요.", bad_blog: "네이버 블로그 주소를 확인해 주세요. 예) blog.naver.com/내아이디",
  bad_instagram: "인스타그램 아이디(@아이디) 또는 프로필 주소를 확인해 주세요.", bad_followers: "팔로워 수는 0 이상의 숫자로 입력해 주세요.", only_login_method: "네이버로만 만든 계정은 연결을 해제할 수 없어요. 먼저 이메일·비밀번호 로그인을 만든 뒤 해제해 주세요." };
const fmtPhone = d => d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : d;
const say = (id, text, ok) => { const e = $(id); e.textContent = text || ""; e.classList.toggle("ok", !!ok); };
let uid = null, sns = {}, myComm = null;

(async function init() {
  const q = new URLSearchParams(location.search);
  if (!window.sbReady) { $("mp-login").hidden = false; $("mp-login").textContent = "서버 연결 키가 설정되지 않았어요."; return; }
  const { data } = await sb.auth.getSession(); const u = data.session && data.session.user;
  if (!u) { $("mp-login").hidden = false; return; }
  uid = u.id; $("mp-body").hidden = false;
  if (q.get("naver") === "linked") flash("네이버 로그인이 연결됐어요. (블로그 소유 인증은 아니에요)");
  if (q.get("naver_error")) flash(naverErr(q.get("naver_error")));
  if (q.get("naver") || q.get("naver_error")) history.replaceState(null, "", location.pathname);
  await Promise.all([loadPhone(), loadSns().then(loadLevel), loadNaver(), loadApps(), loadMsgs()]);
})();
function flash(t) { const e = $("mp-flash"); e.hidden = false; e.textContent = t; }

async function loadPhone() {
  const { data } = await sb.from("profiles").select("phone").eq("id", uid).maybeSingle();
  if (data && data.phone) $("phone").value = fmtPhone(data.phone);
}
$("phone-form").onsubmit = async e => {
  e.preventDefault(); const b = e.submitter; b.disabled = true; say("phone-msg", "");
  const { data, error } = await sb.rpc("save_phone", { p_phone: $("phone").value });
  b.disabled = false;
  if (error || !data || data.error) return say("phone-msg", KO[data && data.error] || "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
  $("phone").value = fmtPhone(data.phone); say("phone-msg", "저장했어요.", true);
};

// ---- SNS (블로그 · 인스타그램). 소유 인증은 하지 않으므로 '등록'으로만 표시
function drawInfl() {   // 인플루언서 등록 상태 안내 (블로그·인스타 주소를 등록하면 바로 인플루언서로 등록됨)
  const el = $("infl-note"), has = Object.keys(sns).length > 0;
  el.className = "infl-note" + (myComm === "influencer" ? " ok" : "");
  el.textContent = myComm === "influencer" ? "✓ 인플루언서로 등록되어 있어요. 인플루언서 커뮤니티와 AI 리뷰 원고를 쓸 수 있어요."
    : myComm === "agency" ? "대행사 회원으로 등록되어 있어요."
    : has ? "이미 다른 회원이 등록한 주소라 자동 등록되지 않았어요. 인플루언서 커뮤니티에서 가입 신청을 해 주세요."
    : "블로그나 인스타그램 주소를 등록하면 바로 인플루언서로 등록돼요. (소유 인증은 아니에요)";
}
// 레벨이 오르면 축하 표시: 이 기기에서 마지막으로 본 레벨보다 높아졌을 때 한 번 보여줘요. (처음 보는 기기라면 Lv1 기준)
// 기기별로 기억하므로 다른 기기에서는 한 번 더 보일 수 있어요.
function celebrate(d) {
  const key = "lv_seen_" + uid; let seen = 1;
  try { seen = Number(localStorage.getItem(key)) || 1; } catch (_) { /* 저장 불가면 Lv1 기준 */ }
  try { localStorage.setItem(key, String(d.level)); } catch (_) { }
  if (d.level <= seen) return;
  $("lv-party-t").textContent = `축하해요! Lv${d.level} ${d.name}(으)로 올랐어요`;
  $("lv-party-s").textContent = d.next ? `다음 레벨까지 ${d.next - d.xp}점 남았어요.` : "최고 레벨이에요!";
  $("lv-party").hidden = false; $("lv-party").className = "lv-party lvp" + d.level;
}
async function loadLevel() {   // 경험치·레벨 (51 SQL). 아직 경험치가 없고 인플루언서도 아니면 숨김
  const { data, error } = await sb.rpc("my_level");
  if (error || !data || data.error) return;
  if (!(data.xp > 0 || myComm === "influencer")) return;
  $("lv-box").hidden = false;
  $("lv-badge").innerHTML = `<span class="lv lv${data.level}">Lv${data.level} ${esc(data.name)}</span>`;
  $("lv-xp").textContent = `${Number(data.xp).toLocaleString("ko-KR")}점 · 후기 확인 완료 ${data.done}건`;
  const lo = [0, 0, 100, 300, 600, 1000][data.level], hi = data.next;
  $("lv-fill").style.width = (hi ? Math.round(((data.xp - lo) / (hi - lo)) * 100) : 100) + "%";
  celebrate(data);
  $("lv-mark").hidden = myComm !== "influencer";
  $("lv-next").textContent = hi ? `다음 레벨까지 ${hi - data.xp}점 남았어요.` : "최고 레벨이에요!";
}
async function loadSns() {
  const { data } = await sb.from("member_sns").select("platform,url,handle,followers,verified").eq("user_id", uid);
  sns = {}; (data || []).forEach(r => sns[r.platform] = r);
  { const { data: pf } = await sb.from("profiles").select("community").eq("id", uid).maybeSingle(); myComm = pf && pf.community || null; }
  drawInfl();
  paint("naver_blog", "blog", "등록된 블로그"); paint("instagram", "insta", "프로필 등록 완료");
}
function paint(platform, k, doneLabel) {
  const r = sns[platform];
  const pill = $("st-" + k), val = $("val-" + k);
  // '계정 연동 완료'는 실제로 인증된(verified) 계정에만. 지금은 인증 수단이 없어 항상 '프로필 등록 완료'/'등록된 블로그'
  pill.textContent = !r ? "미등록" : r.verified ? "계정 연동 완료" : doneLabel;
  pill.className = "pill" + (r ? (r.verified ? " ok" : " reg") : "");
  val.innerHTML = r ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a>${r.followers != null ? ` · 팔로워 ${Number(r.followers).toLocaleString()}명` : ""}` : "";
  $(k + "-rm").hidden = !r;
  $(k + "-form").querySelector("button[type=submit]").textContent = r ? "변경" : "등록";
  $(k + "-in").placeholder = r ? "새 주소로 바꾸려면 입력하세요" : $(k + "-in").placeholder;
}
function bind(platform, k) {
  $(k + "-form").onsubmit = async e => {
    e.preventDefault(); const b = e.submitter; b.disabled = true; say(k + "-msg", "");
    const fol = k === "insta" && $("insta-fol").value !== "" ? Number($("insta-fol").value) : null;
    const { data, error } = await sb.rpc("save_sns", { p_platform: platform, p_value: $(k + "-in").value, p_followers: fol });
    b.disabled = false;
    if (error || !data || data.error) return say(k + "-msg", KO[data && data.error] || "저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    $(k + "-in").value = ""; if (k === "insta") $("insta-fol").value = "";
    await loadSns(); say(k + "-msg", data.influencer ? "등록했어요. 인플루언서로도 등록됐어요!" : "등록했어요.", true);
    if (data.influencer) flash("인플루언서로 등록됐어요! 인플루언서 커뮤니티와 AI 리뷰 원고를 쓸 수 있어요. (메뉴는 새로고침하면 나타나요)");
  };
  $(k + "-rm").onclick = async () => {
    if (!confirm("등록한 주소를 삭제할까요? 이미 낸 신청에는 영향이 없어요.")) return;
    const { data } = await sb.rpc("remove_sns", { p_platform: platform });
    if (data && data.ok) { await loadSns(); say(k + "-msg", "삭제했어요.", true); }
  };
}
bind("naver_blog", "blog"); bind("instagram", "insta");

// ---- 네이버 로그인 연결 (로그인 수단. 블로그 인증과 별개)
async function loadNaver() {
  const { data } = await sb.rpc("naver_link_status");
  const pill = $("st-naver"), ac = $("ac-naver");
  if (!data || data.error) { pill.textContent = "확인 불가"; ac.innerHTML = ""; return; }
  pill.textContent = data.linked ? "연결됨" : "미연결"; pill.className = "pill" + (data.linked ? " reg" : "");
  ac.innerHTML = data.linked ? `<button class="btn-line danger" type="button" id="nv-off">연결 해제</button>` : `<button class="btn-line" type="button" id="nv-on">네이버 로그인 연결하기</button>`;
  if ($("nv-on")) $("nv-on").onclick = async e => { e.target.disabled = true; try { await naverStart("link", "mypage.html"); } catch (err) { flash(err.message); e.target.disabled = false; } };
  if ($("nv-off")) $("nv-off").onclick = async () => {
    if (!confirm("네이버 로그인 연결을 해제할까요? 이메일 로그인은 그대로 쓸 수 있어요.")) return;
    const { data: r } = await sb.rpc("naver_unlink");
    if (r && r.error) return flash(KO[r.error] || "해제하지 못했어요.");
    flash("연결을 해제했어요."); loadNaver();
  };
}

// ---- 신청 내역: 신청 접수 → 선정 결과 → 체험 일정/배송 → 리뷰 제출
// 데이터가 있는 것만 보여줘요. (선정 발표일·방문 확정일·배송 상태는 아직 저장하는 곳이 없어 표시하지 않음)
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// 택배사(자주 쓰는 7곳)와 배송 조회 링크. 조회 링크는 네이버 검색의 택배 조회(택배사 이름 + 송장번호 검색)로 연결돼요(택배사 사이트 주소를 직접 쓰지 않음).
const COURIERS = ["CJ대한통운", "롯데택배", "한진택배", "우체국택배", "로젠택배", "쿠팡로지스틱스", "경동택배"];
const trackUrl = (c, n) => "https://search.naver.com/search.naver?query=" + encodeURIComponent(c + " " + n);
const RV = { submitted: "리뷰 제출됨 · 광고주 확인 대기", confirmed: "리뷰 확인 완료", revision: "광고주가 수정을 요청했어요" };

// 상태값 매핑 (applications.status + 후기 제출 + 캠페인 정보 → 화면용)
function progress(a, rv, c) {
  const visit = c.mode === "방문형", mid = visit ? "체험 일정" : "배송";
  const steps = ["신청 접수", "선정 결과", mid, "리뷰 제출"];
  const base = { steps, mid, group: "active" };
  if (a.status === "rejected") return { ...base, done: 2, stop: true, group: "ended", badge: ["선정되지 않았어요", ""], next: "이번 체험단은 선정되지 않았어요. 다른 체험단에 도전해 보세요." };
  if (a.status !== "selected") return { ...base, done: 1, badge: ["신청 접수", "reg"], next: "선정 결과를 기다리는 중이에요" };
  if (rv) {
    if (rv.review_status === "confirmed") return { ...base, done: 4, group: "ended", badge: ["리뷰 확인 완료", "ok"], next: "리뷰를 제출했고 광고주가 확인했어요" };
    if (rv.review_status === "revision") return { ...base, done: 3, badge: ["수정 요청", "bad"], next: "광고주의 수정 요청을 확인하고 리뷰를 다시 제출해 주세요", note: rv.revision_note, review: true };
    return { ...base, done: 4, badge: ["리뷰 제출 완료", "ok"], next: "리뷰를 제출했어요", review: true, again: true };
  }
  const late = c.review_deadline && c.review_deadline < kstToday();
  if (!visit && a.courier && a.tracking_no) return { ...base, done: 3, badge: ["배송 시작", "ok"], review: true, ship: true,
    next: "택배가 발송됐어요. 송장번호를 확인하고 받으면 체험 후 리뷰를 작성해 주세요",
    after: late ? "리뷰 마감일이 지났어요. 필요하면 광고주에게 문의해 주세요." : (c.review_deadline ? "리뷰 마감일까지 링크를 제출해 주세요." : "") };
  return { ...base, done: 2, badge: ["선정됨", "ok"], review: true,
    next: visit ? "광고주(대행사)가 직접 연락해 방문 일정을 정해요. 연락을 기다려 주세요" : "광고주(대행사)가 직접 연락해 배송 안내를 드려요. 연락을 기다려 주세요",
    after: late ? "리뷰 마감일이 지났어요. 필요하면 광고주에게 문의해 주세요." : "연락은 신청할 때 등록한 휴대폰번호(또는 카카오톡)로 와요. 일정이 정해진 뒤 체험하고, " + (c.review_deadline ? "리뷰 마감일까지 링크를 제출해 주세요." : "리뷰 링크를 제출해 주세요.") };
}
function card(a, rv, c) {
  const p = progress(a, rv, c), ch = a.applied_channel ? (a.applied_channel === "instagram" ? "인스타그램" : "네이버 블로그") : "";
  const extra = [];
  if (c.review_deadline && a.status === "selected") extra.push(`리뷰 마감일 ${esc(c.review_deadline)}`);
  if (a.status === "applied" || a.status === "selected") if (a.visit_date && c.mode === "방문형") extra.push(`방문 희망일 ${esc(a.visit_date)}`);   // 신청자가 직접 적은 희망일 (확정일 아님)
  return `<li class="ap-card${p.stop ? " stop" : ""}">
    <div class="ap-top"><a class="ap-title" href="campaign.html?id=${encodeURIComponent(a.campaign_id)}">${esc(c.title || "체험단")}</a><span class="pill ${p.badge[1]}">${p.badge[0]}</span></div>
    <p class="muted small">${esc(c.biz || "")} · ${esc(c.type || "")} · ${esc(c.mode || "")}${ch ? " · " + ch : ""} · 신청일 ${esc(String(a.created_at).slice(0, 10))}</p>
    <ol class="ap-steps">${p.steps.map((t, i) => `<li class="${i < p.done ? "done" : i === p.done && !p.stop ? "cur" : ""}${p.stop && i === 2 ? " off" : ""}"><i>${i < p.done ? "✓" : i + 1}</i><span>${t}</span></li>`).join("")}</ol>
    <p class="ap-next"><b>다음 할 일</b> ${esc(p.next)}</p>
    ${p.after ? `<p class="muted small">${esc(p.after)}</p>` : ""}
    ${p.ship ? `<p class="ap-ship"><b>배송</b> ${esc(a.courier)} <span class="ap-trk">${esc(a.tracking_no)}</span> <a href="${esc(trackUrl(a.courier, a.tracking_no))}" target="_blank" rel="noopener noreferrer">배송 조회 ↗</a> <button type="button" class="btn-line ap-copy" data-copy="${esc(a.tracking_no)}">번호 복사</button></p>` : ""}
    ${p.note ? `<p class="rv-note"><b>광고주 수정 요청:</b> ${esc(p.note)}</p>` : ""}
    ${extra.length ? `<p class="muted small">${extra.join(" · ")}</p>` : ""}
    ${p.review ? `<a class="btn-line ap-act" href="review.html?c=${encodeURIComponent(a.campaign_id)}">${p.again ? "리뷰 확인·다시 제출" : "리뷰 링크 제출하기"}</a>` : ""}
  </li>`;
}
async function loadApps() {
  const box = $("apps");
  const sel = f => sb.from("applications").select(f).eq("applicant_id", uid).order("created_at", { ascending: false });
  const base = "id,status,created_at,applied_channel,visit_date,campaign_id,campaigns(title,biz,type,mode,review_deadline)";
  let { data, error } = await sel(base + ",courier,tracking_no,shipped_at");
  if (error) ({ data, error } = await sel(base));         // 49 SQL 전이면 송장 칸 없이 불러옴
  if (error) { box.innerHTML = `<p class="muted">신청 내역을 불러오지 못했어요. <button type="button" class="btn-line" id="apps-retry" style="padding:6px 12px;font-size:12px">다시 시도</button></p>`; $("apps-retry").onclick = loadApps; return; }
  if (!data.length) { box.innerHTML = `<p class="muted">아직 신청한 체험단이 없어요. <a href="campaigns.html">체험단 둘러보기 →</a></p>`; return; }
  let rvMap = {}, rvOk = true;      // 후기 제출 현황 (39 SQL). 못 불러오면 '리뷰 제출 여부'는 확인 불가로 안내
  const { data: rv, error: rerr } = await sb.rpc("my_reviews");
  if (rerr || !Array.isArray(rv)) rvOk = false; else rv.forEach(r => rvMap[r.application_id] = r);
  const items = data.map(a => ({ a, c: a.campaigns || {}, p: progress(a, rvMap[a.id], a.campaigns || {}) }));
  const act = items.filter(x => x.p.group === "active"), end = items.filter(x => x.p.group === "ended");
  const html = (arr) => `<ul class="ap-list">${arr.map(x => card(x.a, rvMap[x.a.id], x.c)).join("")}</ul>`;
  box.innerHTML = (rvOk ? "" : `<p class="notice-box">리뷰 제출 현황을 불러오지 못했어요. 선정된 건은 리뷰를 이미 냈더라도 "제출 전"으로 보일 수 있어요. <a href="review.html">내 제출 확인하기</a></p>`)
    + `<h3 class="ap-h">진행 중 <small>${act.length}건</small></h3>${act.length ? html(act) : `<p class="muted small">진행 중인 신청이 없어요.</p>`}`
    + (end.length ? `<h3 class="ap-h">지난 신청 <small>${end.length}건 · 미선정·완료</small></h3>${html(end)}` : "");
}

$("apps").addEventListener("click", async e => {   // 송장번호 복사
  const b = e.target.closest("[data-copy]"); if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); const o = b.textContent; b.textContent = "복사됨"; setTimeout(() => { b.textContent = o; }, 1200); } catch (_) { prompt("아래 번호를 복사하세요", b.dataset.copy); }
});

$("lv-party-x").onclick = () => { $("lv-party").hidden = true; };


/* 받은 쪽지 (운영팀 → 나) */
async function loadMsgs() {
  const { data, error } = await sb.from("admin_messages").select("id,subject,body,created_at,read_at").order("created_at", { ascending: false }).limit(50);
  if (error || !data || !data.length) return;   // 쪽지가 없거나 아직 058 SQL 전이면 구역을 숨겨 둠
  $("msg-box").hidden = false;
  const unread = data.filter(m => !m.read_at).length;
  $("msg-new").hidden = !unread; $("msg-new").textContent = unread + "개 안 읽음";
  $("msg-list").innerHTML = data.map(m => `<li class="msg-it${m.read_at ? "" : " unread"}" data-id="${esc(m.id)}">
    <button type="button" class="msg-h" aria-expanded="false"><span class="msg-s">${esc(m.subject)}</span><span class="msg-d">${esc(String(m.created_at).slice(0, 10))}</span></button>
    <div class="msg-b" hidden>${esc(m.body).replace(/\n/g, "<br>")}</div></li>`).join("");
  if (location.hash === "#msgs") $("msg-box").scrollIntoView();
}
$("msg-list").onclick = async e => {
  const h = e.target.closest(".msg-h"); if (!h) return;
  const li = h.parentElement, b = li.querySelector(".msg-b"), open = b.hidden;
  b.hidden = !open; h.setAttribute("aria-expanded", String(open));
  if (open && li.classList.contains("unread")) {
    li.classList.remove("unread");
    await sb.rpc("my_message_read", { p_id: li.dataset.id });
    const n = document.querySelectorAll(".msg-it.unread").length;
    $("msg-new").hidden = !n; $("msg-new").textContent = n + "개 안 읽음";
  }
};
