// 관리자 페이지: 운영자(profiles.role = 'admin')만 사용. 모든 집계는 DB의 운영자 전용 함수(008 SQL)가 처리합니다.
const $ = id => document.getElementById(id);
const cfg = window.WOORI || {};
const sbReady = !!(cfg.SUPABASE_ANON_KEY && window.supabase);
const sb = sbReady ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
let me = null, period = "month", mPage = 0, mQuery = "", mStatus = "", mKind = "";
const gate = (t, withLogin) => { $("gate").hidden = false; $("app").hidden = true; $("gate").innerHTML = ""; const p = document.createElement("div"); p.textContent = t; $("gate").append(p);
  if (withLogin) { const b = document.createElement("button"); b.textContent = "다른 계정으로 로그인"; b.onclick = async () => { await sb.auth.signOut(); location.href = "admin-login.html"; }; p.after(b); } };
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const short = iso => { const d = new Date(iso); return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`; };
const full = iso => { const d = new Date(iso); return `${d.getFullYear()}.${short(iso)}`; };
const num = x => Number(x || 0).toLocaleString("ko-KR");

function range() {
  const n = new Date(), y = n.getFullYear(), m = n.getMonth();
  if (period === "last") return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0), title: `${new Date(y, m - 1, 1).getFullYear()}년 ${new Date(y, m - 1, 1).getMonth() + 1}월` };
  if (period === "year") return { from: new Date(y, 0, 1), to: new Date(y, 11, 31), title: `${y}년` };
  return { from: new Date(y, m, 1), to: new Date(y, m + 1, 0), title: `${y}년 ${m + 1}월` };
}

async function init() {
  if (!sbReady) return gate("서버 연결 키가 설정되지 않았습니다.");
  const { data } = await sb.auth.getSession();
  const u = data.session && data.session.user;
  if (!u) return location.replace("admin-login.html");
  const { data: p } = await sb.from("profiles").select("nickname,role").eq("id", u.id).maybeSingle();
  if (!p || p.role !== "admin") return gate("관리자만 볼 수 있는 페이지예요.", true);
  me = u;
  $("gate").hidden = true; $("app").hidden = false;
  const nick = p.nickname || u.email.split("@")[0];
  $("me-av").textContent = nick.slice(0, 1).toUpperCase(); $("me-name").textContent = nick; $("me-mail").textContent = u.email;
  window.addEventListener("hashchange", route); route(); inqBadge(); newBadges(); setInterval(newBadges, 60000);
}

function route() {
  const [s, qs] = (location.hash || "#dashboard").slice(1).split("?");
  if (s === "rank") rk.camp = new URLSearchParams(qs || "").get("c") || null;
  const name = ["dashboard", "members", "campaigns", "apps", "rank", "posts", "inq", "place", "seo", "ads"].includes(s) ? s : "dashboard";
  document.querySelectorAll("main section").forEach(x => x.hidden = x.id !== "s-" + name);
  document.querySelectorAll("#nav a").forEach(a => a.classList.toggle("on", a.dataset.s === name));
  if (NB[name]) { seenSet(name); const b = $("nb-" + name); if (b) b.hidden = true; }
  ({ dashboard: loadDash, members: () => { loadMembers(true); loadCommunity(); }, campaigns: loadCamps, apps: loadApps, rank: loadRank, posts: loadPosts, inq: loadInq, place: loadPlace, seo: loadSeo, ads: loadAds })[name]();
}

/* ---------- 대시보드 ---------- */
$("seg").onclick = e => { const r = e.target.dataset.r; if (!r) return; period = r; document.querySelectorAll("#seg button").forEach(b => b.classList.toggle("on", b === e.target)); loadDash(); };
async function loadDash() {
  await sb.rpc("process_expired_campaigns");     // 마감된 체험단 검사 (미선정 부과)
  const r = range(); $("period-title").textContent = r.title;
  const [from, to] = [ymd(r.from), ymd(r.to)];
  const [ov, dl, rc] = await Promise.all([sb.rpc("admin_overview", { p_from: from, p_to: to }), sb.rpc("admin_daily", { p_from: from, p_to: to }), sb.rpc("admin_recent_applications", { lim: 5 })]);
  if (ov.error) { $("cards").innerHTML = `<p class="empty">집계를 불러오지 못했어요. (008 SQL을 실행했는지 확인해 주세요)</p>`; return; }
  const o = ov.data;
  $("pend").hidden = !o.biz_pending; $("pend").textContent = o.biz_pending;
  $("cards").innerHTML = [
    ["신규 회원", `${num(o.members_new)}<span>명</span>`, `전체 ${num(o.members_total)}명`, ""],
    ["신규 체험단", `${num(o.campaigns_new)}<span>건</span>`, `전체 ${num(o.campaigns_total)}건 · 모집 중 ${num(o.campaigns_open)}건`, ""],
    ["신규 신청", `${num(o.apps_new)}<span>건</span>`, `선정 ${num(o.apps_selected_new)}건 · 전체 ${num(o.apps_total)}건`, ""],
    ["광고주 승인", `${num(o.biz_approved)}<span>명</span>`, o.biz_pending ? `승인 대기 ${num(o.biz_pending)}명` : "승인 대기 없음", o.biz_pending ? "w" : ""],
  ].map(([t, n, s, c]) => `<div class="card"><small>${t}</small><div class="n">${n}</div><div class="s ${c}">${s}</div></div>`).join("");
  drawChart(dl.data || []);
  const bt = o.by_type || {}, mx = Math.max(1, ...Object.values(bt));
  $("bytype").innerHTML = ["블로그", "구매평", "인스타"].map(k => `<div class="bt-row"><span>${k}</span><div class="bar"><i style="width:${(bt[k] || 0) / mx * 100}%"></i></div><b>${bt[k] || 0}</b></div>`).join("")
    + (Object.keys(bt).length ? "" : '<p class="muted">이 기간에 등록된 체험단이 없어요.</p>');
  drawRecent(rc.data || [], $("recent"), true);
  $("recent-sum").textContent = rc.data && rc.data.length ? `최근 ${rc.data.length}건` : "";
}
function drawChart(rows) {
  const year = period === "year";
  let g = rows.map(d => ({ l: d.day.slice(5).replace("-", "."), a: d.apps, m: d.members }));
  if (year) { const by = {}; rows.forEach(d => { const k = d.day.slice(5, 7); (by[k] = by[k] || { l: Number(k) + "월", a: 0, m: 0 }); by[k].a += d.apps; by[k].m += d.members; }); g = Object.keys(by).sort().map(k => by[k]); }
  const mx = Math.max(1, ...g.map(x => Math.max(x.a, x.m)));
  $("chart").innerHTML = g.map(x => `<div class="g" title="${x.l} · 신청 ${x.a} · 가입 ${x.m}"><i class="${x.a ? "a" : "z"}" style="height:${x.a ? x.a / mx * 100 : 2}%"></i><i class="${x.m ? "m" : "z"}" style="height:${x.m ? x.m / mx * 100 : 2}%"></i></div>`).join("");
  $("chart").insertAdjacentHTML("afterend", "");
  let ax = $("chart").nextElementSibling; if (!ax || !ax.classList.contains("axis")) { ax = document.createElement("div"); ax.className = "axis"; $("chart").after(ax); }
  ax.innerHTML = g.length ? `<span>${g[0].l}</span><span>${g[Math.floor(g.length / 2)].l}</span><span>${g[g.length - 1].l}</span>` : "";
}
// 레벨 배지: Lv1 새싹 · Lv2 성장 · Lv3 실력자 · Lv4 프로 · Lv5 베테랑 (경험치 51 SQL). 신청자 레벨은 광고주가 선정 판단에 참고하는 자료예요.
const lvBadge = l => l ? `<span class="lv lv${l.level}" title="경험치 ${Number(l.xp).toLocaleString("ko-KR")}점">Lv${l.level} ${l.level_name}</span>` : "";
const ST = { applied: ["대기", "mid"], selected: ["선정", "ok"], rejected: ["탈락", "bad"] };
function drawRecent(rows, el, short5) {
  el.innerHTML = `<thead><tr><th>신청일</th><th>이름</th><th>체험단</th><th>업체</th><th>종류</th><th>상태</th></tr></thead><tbody>${rows.map(a => {
    const [t, k] = ST[a.status] || ST.applied;
    return `<tr><td>${short5 ? short(a.created_at) : full(a.created_at)}</td><td><b>${esc(a.applicant_name || "-")}</b></td><td class="t"><a href="campaign.html?id=${encodeURIComponent(a.campaign_id)}">${esc(a.campaign_title)}</a></td><td>${esc(a.biz)}</td><td><span class="tag">${esc(a.campaign_type)}</span></td><td><span class="tag ${k}">${t}</span></td></tr>`;
  }).join("")}</tbody>`;
  if (!rows.length) el.innerHTML = "";
}

/* ---------- 페널티 ---------- */
const inf = v => v === "infinity" || v === "Infinity" || (v && new Date(v).getFullYear() > 9000);
function summarize(ev) {
  const now = new Date();
  const missed = ev.filter(e => e.kind === "missed" && !e.converted_at && new Date(e.expires_at) > now).length;
  const pen = ev.filter(e => e.kind === "penalty").length;
  let susp = null;
  ev.filter(e => e.kind === "penalty" && e.suspended_until).forEach(e => { if (inf(e.suspended_until)) susp = "영구"; else if (new Date(e.suspended_until) > now && susp !== "영구" && (!susp || new Date(e.suspended_until) > new Date(susp))) susp = e.suspended_until; });
  return { missed, pen, susp };
}
let penMap = {};
async function loadPenMap() {
  const { data } = await sb.from("advertiser_events").select("owner_id,kind,created_at,expires_at,converted_at,suspended_until").limit(5000);
  penMap = {}; (data || []).forEach(e => (penMap[e.owner_id] = penMap[e.owner_id] || []).push(e));
}
const penBadge = id => { const s = summarize(penMap[id] || []); return (s.missed || s.pen) ? `<span class="tag ${s.susp ? "bad" : "mid"}">미선정 ${s.missed} · 페널티 ${s.pen}${s.susp ? " · 정지" : ""}</span>` : '<span class="muted">-</span>'; };
let penOwner = null;
async function openPen(id, name) {
  penOwner = id; $("pn-name").textContent = name + " ";
  const { data } = await sb.from("advertiser_events").select("*").eq("owner_id", id).order("created_at", { ascending: false });
  const ev = data || [], s = summarize(ev), now = new Date();
  $("pn-sum").textContent = ` · 미선정 ${s.missed} · 페널티 ${s.pen}${s.susp ? ` · ${s.susp === "영구" ? "영구 정지" : full(s.susp) + "까지 정지"}` : ""}`;
  $("pn-ev").innerHTML = ev.map(e => {
    const pen = e.kind === "penalty";
    const st = pen ? (inf(e.suspended_until) ? "영구 정지" : `정지 ~ ${full(e.suspended_until)}`) : e.converted_at ? "페널티로 전환됨" : new Date(e.expires_at) <= now ? "소멸됨" : `소멸 예정 ${full(e.expires_at)}`;
    return `<li><span class="tag ${pen ? "bad" : "mid"}">${pen ? "페널티" : "미선정"}</span> <span>${esc(e.reason)}</span><small class="muted">${full(e.created_at)} · ${st}</small><button class="btn bad" data-ed="${e.id}">취소</button></li>`;
  }).join("") || '<li class="muted">내역이 없어요.</li>';
  if (!$("pn-dlg").open) $("pn-dlg").showModal();
}
$("pn-close").onclick = () => $("pn-dlg").close();
$("pn-ev").onclick = async e => {
  const id = e.target.dataset.ed; if (!id || !confirm("이 내역을 취소할까요? 취소하면 횟수와 정지가 함께 풀려요.")) return;
  const { error } = await sb.rpc("admin_delete_event", { p_id: Number(id) });
  if (error) return alert("취소하지 못했어요."); await openPen(penOwner, $("pn-name").textContent.trim()); await loadPenMap(); loadMembers(true);
};
$("pn-add").onsubmit = async e => {
  e.preventDefault();
  const reason = $("pn-reason").value.trim(); if (!reason) return;
  if (!confirm(`${$("pn-kind").selectedOptions[0].textContent} 를 부과할까요?`)) return;
  const { error } = await sb.rpc("admin_add_event", { p_owner: penOwner, p_kind: $("pn-kind").value, p_reason: reason });
  if (error) return alert("부과하지 못했어요. (012 SQL 실행 여부를 확인해 주세요)");
  $("pn-reason").value = ""; await openPen(penOwner, $("pn-name").textContent.trim()); await loadPenMap(); loadMembers(true);
};

/* ---------- 회원 · 광고주 승인 ---------- */
let mTimer; $("m-q").oninput = e => { clearTimeout(mTimer); mTimer = setTimeout(() => { mQuery = e.target.value.trim(); loadMembers(true); }, 300); };
$("m-more").onclick = () => loadMembers(false);
async function loadKindCounts() {
  const { data, error } = await sb.rpc("admin_member_counts");
  ["all", "business", "influencer", "agency"].forEach(k => { const e = $("mk-" + k); if (e) e.textContent = !error && data ? data[k] : ""; });
}
$("mk-tabs").onclick = e => {
  const b = e.target.closest("button[data-k]"); if (!b) return; mKind = b.dataset.k;
  document.querySelectorAll("#mk-tabs button").forEach(x => x.classList.toggle("on", x === b)); loadMembers(true);
};
$("m-st").onchange = e => { mStatus = e.target.value; loadMembers(true); };
$("pend").onclick = e => { e.preventDefault(); mStatus = "pending"; $("m-st").value = "pending"; location.hash = "#members"; if (location.hash === "#members") loadMembers(true); };
// 가입 화면에서 고른 유형(안내용)과 지금 커뮤니티 상태. 가입 유형은 회원이 고른 값이고 실제 권한은 승인 상태가 정함 (054 SQL 전이면 '-')
const KIND_TXT = { business: "개인사업자(광고주)", influencer: "인플루언서", agency: "대행사" }, COMM_TXT = { influencer: "인플루언서", agency: "대행사" };
const signupKind = m => {
  const k = m.signup_kind ? esc(KIND_TXT[m.signup_kind] || m.signup_kind) : '<span class="muted">미선택·예전 가입</span>';
  const now = m.community ? `<br><small>현재 ${esc(COMM_TXT[m.community] || m.community)} 승인됨</small>` : (m.community_req ? `<br><small>${esc(COMM_TXT[m.community_req] || m.community_req)} 신청 대기</small>` : "");
  return `<b>${k}</b>${now}`;
};
const BS = { none: ["미인증", ""], pending: ["서류 확인 중(예전 방식)", "mid"], approved: ["인증됨", "ok"], rejected: ["제한", "bad"] };
async function loadMembers(reset) {
  if (reset) { mPage = 0; $("members").innerHTML = ""; await sb.rpc("process_expired_campaigns"); await loadPenMap(); }
  if (reset) loadKindCounts();
  const args = { p_search: mQuery || null, p_lim: 50, p_off: mPage * 50, p_status: mStatus || null };
  if (mKind) args.p_kind = mKind;                                           // 유형 탭을 눌렀을 때만 (060 SQL 필요)
  const { data, error } = await sb.rpc("admin_members", args);
  if (error) { $("m-empty").hidden = false; $("m-empty").textContent = mKind ? "유형별 보기는 060 SQL을 실행해야 해요. (Supabase > SQL Editor)" : "회원을 불러오지 못했어요. (008, 010 SQL 실행 여부를 확인해 주세요)"; return; }
  const rows = data || [];
  if (reset) $("members").innerHTML = `<thead><tr><th>가입일</th><th>닉네임</th><th>이메일</th><th>권한</th><th>가입 유형</th><th>광고주 상태</th><th>페널티</th><th>처리</th></tr></thead><tbody></tbody>`;
  $("members").querySelector("tbody").insertAdjacentHTML("beforeend", rows.map(m => {
    const [t, k] = BS[m.business_status] || BS.none, admin = m.role === "admin";
    const doc = m.business_doc_path ? `<button class="btn" data-bs="doc" data-path="${esc(m.business_doc_path)}">서류 보기</button>` : "";
    return `<tr data-id="${m.id}"><td>${full(m.created_at)}</td><td><b>${esc(m.nickname)}</b></td><td>${esc(m.email)}</td><td>${admin ? '<span class="tag blue">관리자</span>' : "회원"}</td>
      <td>${signupKind(m)}</td>
      <td><span class="tag ${k}">${t}</span>${m.business_no ? `<br><small>${esc(m.business_no.replace(/^(\d{3})(\d{2})(\d{5})$/, "$1-$2-$3"))} · ${esc(m.business_ceo || "")}${m.business_phone ? " · " + esc(m.business_phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3")) : ""}</small>` : ""}${m.business_note ? `<br><small class="muted">${esc(m.business_note)}</small>` : ""}</td>
      <td>${admin ? "" : penBadge(m.id)}</td>
      <td>${admin ? "" : `${doc}<button class="btn" data-bs="msg">쪽지</button><button class="btn ok" data-bs="approved" ${m.business_status === "approved" ? "disabled" : ""}>인증</button><button class="btn bad" data-bs="rejected" ${m.business_status === "rejected" ? "disabled" : ""}>제한</button><button class="btn" data-bs="none" ${m.business_status === "none" ? "disabled" : ""}>해제</button><button class="btn" data-bs="apps">신청 내역</button><button class="btn" data-bs="pen">페널티</button>${m.business_doc_path ? '<button class="btn bad" data-bs="deldoc">서류 삭제</button>' : ""}`}</td></tr>`;
  }).join(""));
  $("m-empty").hidden = reset ? rows.length > 0 : true; $("m-empty").textContent = "회원이 없어요.";
  $("m-more").hidden = rows.length < 50; mPage++;
}
$("members").onclick = async e => {
  const st = e.target.dataset.bs; if (!st) return;
  const tr = e.target.closest("tr"), name = tr.children[1].textContent, id = tr.dataset.id;
  if (st === "pen") return openPen(id, name);
  if (st === "msg") return openMsgTo({ to: id, nick: name });
  if (st === "apps") {                      // 이 회원이 지금까지 신청한 체험단 (054 SQL). 같은 버튼을 다시 누르면 접힘
    const nx = tr.nextElementSibling;
    if (nx && nx.classList.contains("m-apps")) return nx.remove();
    const row = document.createElement("tr"); row.className = "m-apps"; row.innerHTML = `<td colspan="8" class="muted">불러오는 중…</td>`; tr.after(row);
    const { data, error } = await sb.rpc("admin_member_applications", { p_user: id });
    if (error) { row.firstChild.textContent = "신청 내역을 불러오지 못했어요. (054 SQL 실행 여부를 확인해 주세요)"; return; }
    const AC = { blog: "블로그", instagram: "인스타그램", threads: "스레드" };
    row.firstChild.className = "";
    row.firstChild.innerHTML = !data || !data.length ? `<span class="muted">아직 신청한 체험단이 없어요.</span>` :
      `<table class="apps"><thead><tr><th>신청일</th><th>체험단</th><th>업체</th><th>유형</th><th>채널</th><th>신청 결과</th><th>체험단 상태</th></tr></thead><tbody>` +
      data.map(r => { const [t, k] = ST[r.status] || [r.status || "-", ""]; return `<tr><td>${full(r.applied_at)}</td><td>${r.campaign_id ? `<a href="campaign.html?id=${encodeURIComponent(r.campaign_id)}" target="_blank" rel="noopener">${esc(r.title || "(삭제된 체험단)")}</a>` : esc(r.title || "-")}</td><td>${esc(r.biz || "-")}</td><td>${esc([r.type, r.mode].filter(Boolean).join(" · ") || "-")}</td><td>${esc(AC[r.applied_channel] || r.applied_channel || "-")}</td><td><span class="tag ${k}">${esc(t)}</span></td><td>${esc(r.campaign_status === "open" ? "모집 중" : r.campaign_status === "closed" ? "마감" : r.campaign_status || "-")}</td></tr>`; }).join("") + `</tbody></table>`;
    return;
  }
  if (st === "doc") {                       // 사업자등록증: 60초짜리 임시 주소로 열기 (운영자만 가능)
    const { data, error } = await sb.storage.from("business-docs").createSignedUrl(e.target.dataset.path, 60);
    if (error || !data) return alert("서류를 열지 못했어요.");
    window.open(data.signedUrl, "_blank", "noopener"); return;
  }
  if (st === "deldoc") {
    const path = tr.querySelector("[data-path]") && tr.querySelector("[data-path]").dataset.path;
    if (!path || !confirm(`${name} 님의 사업자등록증 파일을 삭제할까요?\n삭제하면 되돌릴 수 없어요. (승인 상태는 그대로예요)`)) return;
    const rm = await sb.storage.from("business-docs").remove([path]);
    if (rm.error) return alert("서류를 삭제하지 못했어요.");
    await sb.from("profiles").update({ business_doc_path: null }).eq("id", id);
    return loadMembers(true);
  }
  const patch = { business_status: st };
  if (st === "rejected") {
    const why = prompt(`${name} 님을 제한하는 사유를 적어 주세요. (본인에게 보여요. 제한하면 스스로 다시 인증할 수 없어요)`);
    if (why === null) return; if (!why.trim()) return alert("제한 사유를 입력해 주세요.");
    patch.business_note = why.trim().slice(0, 200);
  } else {
    if (!confirm(`${name} 님의 광고주 상태를 '${BS[st][0]}'로 바꿀까요?${st === "approved" ? "\n(인증 안내 쪽지가 회원에게 함께 전송돼요)" : ""}`)) return;
    patch.business_note = null;
  }
  e.target.disabled = true;
  const { error } = await sb.from("profiles").update(patch).eq("id", id);
  if (error) { alert("변경하지 못했어요."); e.target.disabled = false; return; }
  if (st === "approved") autoMsg(id, "[광고주 인증] 인증이 완료됐어요", "안녕하세요, 우리들 체험단 운영팀입니다.\n\n광고주(개인사업자) 인증이 완료됐어요. 이제 체험단을 등록할 수 있어요.\n\n- 체험단 등록: 상단 '체험단 등록하기'\n\n문의가 있으시면 고객센터로 알려 주세요.");
  if (st === "rejected") autoMsg(id, "[광고주 인증] 이용이 제한됐어요", "안녕하세요, 우리들 체험단 운영팀입니다.\n\n광고주 이용이 제한됐어요.\n사유: " + (patch.business_note || "-") + "\n\n내용이 사실과 다르다면 고객센터로 알려 주세요.");
  loadMembers(true); if (location.hash === "#dashboard" || !location.hash) loadDash();
};

/* ---------- 체험단 ---------- */
async function loadCamps() {
  const { data, error } = await sb.from("campaigns").select("id,owner_id,title,biz,type,mode,status,deadline,slots,created_at,profiles(nickname)").order("created_at", { ascending: false }).limit(200);
  if (error) { $("c-empty").hidden = false; $("c-empty").textContent = "체험단을 불러오지 못했어요."; return; }
  const { data: cnt } = await sb.rpc("campaign_counts");
  const n = Object.fromEntries((cnt || []).map(r => [r.campaign_id, Number(r.applied)]));
  const today = ymd(new Date());
  $("c-empty").hidden = (data || []).length > 0;
  $("campaigns").innerHTML = (data || []).length ? `<thead><tr><th>등록일</th><th>체험단</th><th>업체</th><th>종류</th><th>등록자</th><th>신청/모집</th><th>마감일</th><th>상태</th><th>처리</th></tr></thead><tbody>${data.map(c => {
    const open = c.status === "open" && c.deadline >= today;
    return `<tr data-id="${c.id}" data-owner="${c.owner_id}" data-nick="${esc((c.profiles && c.profiles.nickname) || "")}"><td>${full(c.created_at)}</td><td class="t"><a href="campaign.html?id=${encodeURIComponent(c.id)}"><b>${esc(c.title)}</b></a></td><td>${esc(c.biz)}</td><td><span class="tag">${esc(c.type)} · ${esc(c.mode)}</span></td><td>${esc(nickOf(c))}</td><td>${n[c.id] || 0} / ${c.slots}</td><td>${esc(c.deadline)}</td>
      <td><span class="tag ${open ? "ok" : "mid"}">${open ? "모집 중" : "마감"}</span></td><td>${open ? '<button class="btn" data-ca="close">모집 마감</button>' : (c.status === "closed" && c.deadline >= today ? '<button class="btn" data-ca="reopen">모집 재개</button>' : "")}<button class="btn" data-ca="rank">순위 추적</button><button class="btn" data-ca="msg">쪽지</button><button class="btn bad" data-ca="del">삭제</button></td></tr>`;
  }).join("")}</tbody>` : "";
}
$("campaigns").onclick = async e => {
  const act = e.target.dataset.ca; if (!act) return;
  const tr = e.target.closest("tr"), id = tr.dataset.id, title = tr.children[1].textContent;
  if (act === "rank") { location.hash = "#rank?c=" + id; return; }
  if (act === "msg") { openMsg(id, tr.dataset.owner, tr.dataset.nick, title); return; }
  if (act === "reopen") { if (!confirm(`'${title}' 모집을 다시 열까요? 마감일까지 신청을 다시 받아요.`)) return; const { error } = await sb.from("campaigns").update({ status: "open" }).eq("id", id); if (error) return alert("다시 열지 못했어요."); }
  if (act === "close") { if (!confirm(`'${title}' 모집을 마감할까요?`)) return; const { error } = await sb.from("campaigns").update({ status: "closed" }).eq("id", id); if (error) return alert("마감하지 못했어요."); }
  if (act === "del") { if (!confirm(`'${title}' 체험단을 삭제할까요?\n신청자 정보도 함께 삭제되며 되돌릴 수 없어요.`)) return; const { error } = await sb.from("campaigns").delete().eq("id", id); if (error) return alert("삭제하지 못했어요."); }
  loadCamps();
};

/* ---------- 신청 (운영자 마스터: 모든 신청 정보 전체 보기) ---------- */
const blogIdOf = u => { u = String(u || ""); const m = /^https?:\/\/(?:m\.)?blog\.naver\.com\/(?:[^?#]*[?&]blogId=)?([A-Za-z0-9_-]{2,40})(?:[/?#&]|$)/i.exec(u) || /^https?:\/\/(?:m\.)?blog\.naver\.com\/[^?#]*\?(?:[^#]*&)?blogId=([A-Za-z0-9_-]{2,40})/i.exec(u); return m ? m[1] : ""; };
const smBtn = u => { const id = blogIdOf(u); return id ? ` <button type="button" class="sm-go" data-sm="${id}" title="블로그 아이디를 복사하고 슈퍼멤버스 순위 조회 화면을 열어요">지수 보기</button>` : ""; };
let apLv = {};   // 신청 id → 신청자 레벨
let apRvOk = false, apRv = {}, apDl = {};   // apDl: 체험단 id → 후기 작성 마감일
const kstToday = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
const ddayOf = dl => dl ? Math.round((new Date(dl + "T00:00:00Z") - new Date(kstToday() + "T00:00:00Z")) / 864e5) : null;   // 남은 일수(오늘 0, 지남 음수)
const ddayTxt = d => d == null ? "" : d < 0 ? "마감 " + (-d) + "일 지남" : d === 0 ? "오늘 마감" : "D-" + d;
   // 신청 id → 후기 제출(주소·상태)
let apNotes = {};   // 신청 id → 블로그 메모(순위·상위 %·분야 비율)
let apRows = [], apTab = "";   // apTab: '' 전체 | applied 대기 | selected 선정 | rejected 탈락
const apCh = a => a.applied_channel === "instagram" ? "인스타그램" : a.applied_channel === "naver_blog" ? "네이버 블로그" : "";
const COURIERS = ["CJ대한통운", "롯데택배", "한진택배", "우체국택배", "로젠택배", "쿠팡로지스틱스", "경동택배"];
// 송장 칸: 배송형 + 선정된 신청자만 입력 (광고주 화면과 같은 값·같은 저장 함수 set_shipping, 49 SQL)
const apShipCell = a => a.mode !== "배송형" ? '<span class="muted">-</span>' : a.status !== "selected" ? '<span class="muted">선정 후 입력</span>' :
  `<div class="ship-cell" data-id="${esc(a.id)}"><select data-f="courier" aria-label="택배사"><option value="">택배사</option>${COURIERS.map(c => `<option${a.courier === c ? " selected" : ""}>${c}</option>`).join("")}</select> <input data-f="tracking" inputmode="numeric" maxlength="24" placeholder="송장번호(숫자)" value="${esc(a.tracking_no || "")}" aria-label="송장번호"> <button type="button" data-ship="save">${a.tracking_no ? "수정" : "저장"}</button>${a.tracking_no ? '<div class="ship-saved">발송 입력됨</div>' : ""}</div>`;
const apShip = a => a.ship_addr ? `${a.ship_name || ""} ${a.ship_zip ? "(" + a.ship_zip + ") " : ""}${a.ship_addr} ${a.ship_addr2 || ""}`.trim() : "";
async function loadApps() {
  const cid = $("ap-camp").value || null;
  const { data, error } = await sb.rpc("admin_application_details", { p_campaign: cid, lim: 1000 });
  if (error) { apRows = []; drawApps(); $("a-empty").hidden = false; $("a-empty").textContent = /forbidden/.test(error.message || "") ? "운영자만 볼 수 있어요." : "신청을 불러오지 못했어요. (41 SQL 실행 여부를 확인해 주세요)"; return; }
  apRows = data || [];
  const nr = await sb.rpc("admin_blog_notes");     // 43 SQL 전이면 메모 없이 그대로 보여줌
  apNotes = {}; ((nr && nr.data) || []).forEach(n => { apNotes[n.application_id] = n; });
  { const cs = await sb.from("campaigns").select("id,review_deadline").limit(2000); apDl = {}; ((cs && cs.data) || []).forEach(c => { apDl[c.id] = c.review_deadline; }); }
  { const rv = await sb.rpc("admin_reviews"); apRvOk = !!rv && !rv.error; apRv = {}; ((rv && rv.data) || []).forEach(r => { apRv[r.application_id] = r; }); }   // 56 SQL 전이면 후기 칸은 비어 있음
  { const lv = await sb.rpc("applicant_levels", { p_campaign: null }); apLv = {}; ((lv && lv.data) || []).forEach(r => { apLv[r.application_id] = r; }); }
  drawApps();
  if ($("ap-camp").options.length === 1) {       // 체험단 선택 목록은 처음 한 번만 채움
    const { data: cs } = await sb.from("campaigns").select("id,title,biz").order("created_at", { ascending: false }).limit(500);
    (cs || []).forEach(c => { const o = document.createElement("option"); o.value = c.id; o.textContent = `${c.biz} · ${c.title}`; $("ap-camp").append(o); });
  }
}
const RV_ST = { submitted: ["제출 완료", "ok"], confirmed: ["확인 완료", "ok"], revision: ["수정 요청", "bad"] };
const rvCell = a => {   // 후기 칸: 선정된 사람이 후기 주소를 내면 '제출 완료'로 뜨고, 누르면 그 글이 새 창으로 열림
  const r = apRv[a.id];
  if (!apRvOk) return '<span class="muted" title="56 SQL 실행 후 표시돼요">-</span>';   // 후기 정보를 못 불러왔을 땐 '대기'로 잘못 보이지 않게 비움
  if (r) { const [t, k] = RV_ST[r.review_status] || RV_ST.submitted, u = /^https?:\/\//.test(r.url || "") ? r.url : "";
    return `${u ? `<a class="tag ${k} rv-open" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(u)}">${t} ↗</a>` : `<span class="tag ${k}">${t}</span>`}<br><small class="muted">${esc(full(r.submitted_at))}</small>${r.review_status === "revision" && r.revision_note ? `<br><small class="muted">${esc(r.revision_note)}</small>` : ""}`; }
  if (a.status !== "selected") return '<span class="muted">-</span>';
  const d = ddayOf(apDl[a.campaign_id]);   // 후기 작성 마감일이 가까우면(5일 이내) 빨갛게
  return `<span class="tag ${d != null && d <= 5 ? "bad" : "mid"}">후기 대기</span>${d != null ? `<br><small class="${d <= 5 ? "rv-urgent" : "muted"}">${esc(ddayTxt(d))}</small>` : ""}`;
};
const apSearch = () => { const q = $("ap-q").value.trim().toLowerCase(); return apRows.filter(a => !q || [a.applicant_name, a.contact, a.kakao_id, a.email, a.channel_url, a.biz, a.campaign_title, apShip(a), a.message].join(" ").toLowerCase().includes(q)); };
// 탭 조건: 후기 제출 = 선정된 사람 중 후기 주소를 낸 사람 / 후기 미제출 = 선정됐는데 아직 안 낸 사람 / 후기 독촉 필요 = 미제출이면서 마감 5일 이내(지난 것 포함)
const apTabOk = (a, t) => {
  if (!t) return true;
  if (t === "rv_done") return a.status === "selected" && !!apRv[a.id];
  if (t === "rv_wait" || t === "rv_urgent") { if (a.status !== "selected" || apRv[a.id]) return false; if (t === "rv_wait") return true; const d = ddayOf(apDl[a.campaign_id]); return d != null && d <= 5; }
  return a.status === t;
};
const apFiltered = () => apSearch().filter(a => apTabOk(a, apTab));
const noteSum = n => n ? `<div class="sm-sum">${[n.rank_no != null ? Number(n.rank_no).toLocaleString("ko-KR") + "위" : "", n.top_pct != null ? "상위 " + n.top_pct + "%" : "", (n.field_ratios || []).slice(0, 3).map(x => x.name + " " + x.pct + "%").join(" · "), n.memo || ""].filter(Boolean).map(esc).join(" · ")}</div>` : "";
function drawApTabs() {   // 탭: 전체 / 대기 / 선정 / 탈락 (건수는 체험단 선택·검색 결과 기준)
  const base = apSearch(), n = s => base.filter(a => a.status === s).length;
  const tabs = [["", "전체", base.length], ["applied", "대기", n("applied")], ["selected", "선정", n("selected")], ["rejected", "탈락", n("rejected")]];
  if (apRvOk) tabs.push(["rv_done", "후기 제출", base.filter(a => apTabOk(a, "rv_done")).length], ["rv_wait", "후기 미제출", base.filter(a => apTabOk(a, "rv_wait")).length], ["rv_urgent", "후기 독촉 필요", base.filter(a => apTabOk(a, "rv_urgent")).length]);
  $("ap-tabs").innerHTML = tabs.map(([v, t, c]) => `<button type="button" role="tab" aria-selected="${apTab === v}" class="${apTab === v ? "on" : ""}" data-t="${v}">${t} <b>${c}</b></button>`).join("");
}
$("ap-tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; apTab = b.dataset.t; drawApps(); };
function drawApps() {
  drawApTabs();
  const rows = apFiltered(), el = $("apps");
  $("ap-count").textContent = `${rows.length}건` + (apRows.length >= 1000 ? " (최근 1,000건까지)" : "");
  $("a-empty").hidden = rows.length > 0; if (rows.length) $("a-empty").textContent = "";
  if (!rows.length) { el.innerHTML = ""; if (!apRows.length) $("a-empty").textContent = "신청이 아직 없어요."; else $("a-empty").textContent = apTab ? `${({ applied: "대기 중인", selected: "선정된", rejected: "탈락한", rv_done: "후기를 제출한", rv_wait: "후기를 아직 내지 않은", rv_urgent: "후기 마감이 임박했는데 내지 않은" })[apTab]} 신청이 없어요.` : "조건에 맞는 신청이 없어요."; return; }
  const oxs = v => v == null ? "-" : v ? "O" : "X";
  el.innerHTML = `<thead><tr><th>신청일</th><th>체험단</th><th>신청자</th><th>연락처</th><th>카카오톡</th><th>채널</th><th>배송지</th><th>송장</th><th>상세</th><th>상태</th><th>후기</th><th>처리</th></tr></thead><tbody>${rows.map(a => {
    const [t, k] = ST[a.status] || ST.applied, url = /^https?:\/\//.test(a.channel_url || "") ? a.channel_url : "";
    const det = [apCh(a), a.followers != null ? "팔로워 " + Number(a.followers).toLocaleString("ko-KR") : "", a.is_naver_influencer != null ? "인플루언서 " + oxs(a.is_naver_influencer) : "", a.clip_ok != null ? "클립 " + oxs(a.clip_ok) : "",
      a.visit_date ? "방문 " + a.visit_date + " " + (a.visit_time || "") : "", a.message ? "“" + a.message + "”" : ""].filter(Boolean).join(" · ");
    return `<tr><td>${full(a.created_at)}</td><td class="t"><a href="campaign.html?id=${encodeURIComponent(a.campaign_id)}">${esc(a.campaign_title)}</a><br><small class="muted">${esc(a.biz)} · ${esc(a.mode)} · ${esc(a.type)} · 광고주 ${esc(a.owner_name || "-")}</small></td>
      <td><b>${esc(a.applicant_name || "-")}</b> ${lvBadge(apLv[a.id])}<br><small class="muted">${a.applicant_id ? "회원" : "비회원"}</small></td>
      <td>${esc(a.contact || "-")}${a.email ? "<br><small>" + esc(a.email) + "</small>" : ""}</td><td>${esc(a.kakao_id || "-")}</td>
      <td>${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">열기 ↗</a>${smBtn(url)}${blogIdOf(url) ? ` <button type="button" class="sm-go sm-memo" data-note="${esc(a.id)}">메모</button>${noteSum(apNotes[a.id])}` : ""}` : "-"}</td><td>${esc(apShip(a)) || "-"}${a.tracking_no ? `<br><small class="muted">택배 ${esc(a.courier)} ${esc(a.tracking_no)}</small>` : ""}</td><td>${apShipCell(a)}</td><td class="ap-det">${esc(det) || "-"}</td>
      <td><span class="tag ${k}">${t}</span></td>
      <td>${rvCell(a)}</td>
      <td class="ap-btns" data-id="${esc(a.id)}"><button type="button" data-st="selected" ${a.status === "selected" ? "disabled" : ""}>선정</button><button type="button" data-st="rejected" ${a.status === "rejected" ? "disabled" : ""}>탈락</button>${a.status !== "applied" ? '<button type="button" data-st="applied">대기로</button>' : ""}</td></tr>`;
  }).join("")}</tbody>`;
}
// 운영자도 광고주와 같은 값으로 선정·탈락 처리 (광고주 화면에도 그대로 반영, 42 SQL)
$("apps").onclick = async e => {
  if (e.target.dataset.note) return openNote(e.target.dataset.note);
  if (e.target.dataset.ship) {   // 택배사·송장번호 저장 (광고주 화면과 같은 set_shipping). 둘 다 비우고 저장하면 입력 취소
    const cell = e.target.closest(".ship-cell"), id = cell.dataset.id, courier = cell.querySelector("[data-f=courier]").value, tr = cell.querySelector("[data-f=tracking]").value.trim();
    if ((courier && !tr) || (!courier && tr)) return alert("택배사와 송장번호를 모두 입력해 주세요. (취소하려면 둘 다 비워서 저장)");
    e.target.disabled = true;
    const { data, error } = await sb.rpc("set_shipping", { p_application: id, p_courier: courier || null, p_tracking: tr });
    e.target.disabled = false;
    if (error || !data || !data.ok) return alert(({ bad_tracking: "송장번호는 숫자 8~20자리로 입력해 주세요.", bad_courier: "택배사를 골라 주세요.", not_selected: "선정된 신청자에게만 입력할 수 있어요.", not_shipping_campaign: "배송형 체험단에서만 입력할 수 있어요." })[data && data.error] || "저장하지 못했어요. (49 SQL 실행 여부를 확인해 주세요)");
    const a = apRows.find(x => x.id === id);
    if (a) { if (data.cleared) { a.courier = null; a.tracking_no = null; } else { a.courier = courier; a.tracking_no = tr.replace(/\D/g, ""); } drawApps(); }
    return;
  }
  if (e.target.dataset.sm) { const id = e.target.dataset.sm, b = e.target; try { await navigator.clipboard.writeText(id); const o = b.textContent; b.textContent = "아이디 복사됨"; setTimeout(() => { b.textContent = o; }, 1500); } catch (_) { } window.open("https://supermembers.co.kr/rank", "_blank", "noopener,noreferrer"); return; }
  const st = e.target.dataset.st, id = e.target.closest("td") && e.target.closest("td").dataset.id; if (!st || !id) return;
  const a = apRows.find(x => x.id === id); if (!a) return;
  const name = a.applicant_name || "신청자", label = { selected: "선정", rejected: "탈락", applied: "대기" }[st];
  if (!confirm(`'${name}'님을 ${label} 처리할까요?\n(${a.campaign_title})\n광고주 화면에도 같은 상태로 보여요.`)) return;
  e.target.disabled = true;
  const { data, error } = await sb.rpc("admin_set_application_status", { p_id: id, p_status: st });
  if (error || !data || !data.ok) { alert(/forbidden/.test((error && error.message) || "") ? "운영자만 처리할 수 있어요." : "처리하지 못했어요. (42 SQL 실행 여부를 확인해 주세요)"); e.target.disabled = false; return; }
  a.status = st; drawApps();
};
$("ap-camp").onchange = loadApps; $("ap-q").oninput = drawApps;
const apCell = v => { let s = v == null ? "" : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };   // 엑셀 수식 주입 방지
$("ap-csv").onclick = () => {
  const rows = apFiltered(); if (!rows.length) return;
  const cols = [["신청일", a => full(a.created_at)], ["체험단", a => a.campaign_title], ["업체", a => a.biz], ["광고주", a => a.owner_name], ["종류", a => a.type], ["유형", a => a.mode], ["신청자", a => a.applicant_name], ["회원여부", a => a.applicant_id ? "회원" : "비회원"],
    ["연락처", a => a.contact], ["카카오톡", a => a.kakao_id], ["이메일", a => a.email], ["신청 채널", a => apCh(a)], ["채널 주소", a => a.channel_url], ["팔로워", a => a.followers],
    ["받는 분", a => a.ship_name], ["우편번호", a => a.ship_zip], ["배송 주소", a => [a.ship_addr, a.ship_addr2].filter(Boolean).join(" ")], ["택배사", a => a.courier], ["송장번호", a => a.tracking_no],
    ["방문 희망일", a => a.visit_date], ["방문 희망 시간", a => a.visit_time], ["인플루언서", a => a.is_naver_influencer == null ? "" : a.is_naver_influencer ? "O" : "X"], ["클립", a => a.clip_ok == null ? "" : a.clip_ok ? "O" : "X"],
    ["미션 동의", a => a.mission_agreed == null ? "" : a.mission_agreed ? "O" : "X"], ["하고 싶은 말", a => a.message], ["상태", a => (ST[a.status] || ST.applied)[0]], ["후기 상태", a => apRv[a.id] ? (RV_ST[apRv[a.id].review_status] || RV_ST.submitted)[0] : ""], ["후기 주소", a => apRv[a.id] ? apRv[a.id].url : ""]];
  const csv = "﻿" + [cols.map(c => apCell(c[0])).join(","), ...rows.map(a => cols.map(c => apCell(c[1](a))).join(","))].join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })), l = document.createElement("a");
  l.href = url; l.download = `전체_신청정보_${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/* ---------- 순위 추적 ---------- */
const KW_LIMIT_MSG = "활성 검색 키워드는 최대 5개까지예요. 쓰지 않는 키워드는 '추적 중지'한 뒤 등록해 주세요.";
const rkErr = (error, fallback) => /keyword_limit/.test(error.message || "") ? KW_LIMIT_MSG : /duplicate|unique/i.test(error.message || "") ? "같은 매장에 이미 있는 키워드예요." : fallback;
function toast(t, kind) { const el = $("rk-toast"); el.hidden = !t; el.textContent = t || ""; el.className = "rk-toast " + (kind || ""); }
async function loadUsage() {                      // 오늘/이번 달 남은 조회 횟수, 활성 키워드 수, 자동 수집 스위치
  const [u, s] = await Promise.all([sb.rpc("serp_usage"), sb.from("app_settings").select("value").eq("key", "rank_auto").maybeSingle()]);
  if (u.error || !u.data) { $("ru-day").textContent = $("ru-month").textContent = $("ru-kw").textContent = "-"; toast("조회 한도 정보를 불러오지 못했어요. (020 SQL 실행 여부를 확인해 주세요)", "warn"); return; }
  const d = u.data; rk.usage = d;
  $("ru-day").textContent = `${Math.max(0, d.daily_limit - d.daily_used)} / ${d.daily_limit}회`;
  $("ru-month").textContent = `${Math.max(0, d.monthly_limit - d.monthly_used)} / ${d.monthly_limit}회`;
  $("ru-kw").textContent = `${d.active_keywords} / ${d.keyword_limit}개`;
  $("ru-auto").checked = !!(s.data && s.data.value === true);
}
$("ru-auto").onchange = async e => {
  const on = e.target.checked;
  if (on && !confirm("자동 수집을 켤까요?\n예약 작업이 하루 한 번, 활성 키워드를 조회해요. (조회 한도는 수동 조회와 함께 계산돼요)")) { e.target.checked = false; return; }
  const { error } = await sb.from("app_settings").upsert({ key: "rank_auto", value: on, updated_at: new Date().toISOString() });
  if (error) { e.target.checked = !on; return alert("설정을 바꾸지 못했어요. (020 SQL 실행 여부를 확인해 주세요)"); }
  toast(on ? "자동 수집을 켰어요. 예약 작업이 설정되어 있어야 실제로 조회돼요." : "자동 수집을 껐어요.", "ok");
};
const rkBusy = new Set();
async function lookupNow(id, btn) {                // '지금 조회': 서버가 한도·중복을 먼저 확인한 뒤에만 SerpApi 를 부름
  if (rkBusy.has(id)) return;                     // 같은 매장을 연속으로 눌러도 한 번만 보냄
  rkBusy.add(id); btn.disabled = true; const old = btn.textContent; btn.textContent = "조회 중…"; toast("조회하는 중이에요…");
  let msg = "", kind = "";
  try {
    const { data, error } = await sb.functions.invoke("collect-ranks", { body: { tracker_id: id } });
    let r = data;
    if (error && !r) { try { r = await error.context.json(); } catch (_) { r = null; } }
    if (!r) { msg = "조회 서비스에 연결하지 못했어요. (collect-ranks 함수가 배포되어 있는지 확인해 주세요)"; kind = "warn"; }
    else if (r.error === "provider_not_configured") { msg = "SerpApi 키가 서버에 설정되지 않았어요. Supabase > Edge Functions > Secrets 에 SERPAPI_API_KEY 를 등록해 주세요. (조회 횟수는 사용되지 않았어요)"; kind = "warn"; }
    else if (r.error === "unauthorized") { msg = "권한이 없어요. 운영자 계정으로 로그인했는지 확인해 주세요." + (r.why ? " (" + r.why + ")" : ""); kind = "warn"; }
    else if (r.error === "inactive") { msg = "추적이 중지된 키워드예요. 먼저 '추적 재개'를 눌러 주세요."; kind = "warn"; }
    else if (r.error) { msg = "조회하지 못했어요. (" + r.error + (r.detail ? ": " + r.detail : "") + ")"; kind = "warn"; }
    else if (r.denied === "daily_limit") { msg = "오늘 조회 한도(5회)에 도달해서 SerpApi를 호출하지 않았어요. 내일 다시 조회해 주세요."; kind = "warn"; }
    else if (r.denied === "monthly_limit") { msg = "이번 달 조회 한도(200회)에 도달해서 SerpApi를 호출하지 않았어요."; kind = "warn"; }
    else if (r.denied === "in_progress") { msg = "같은 키워드를 조회하는 중이에요. 잠시 후 새로고침해 주세요."; kind = "warn"; }
    else if (r.cached) { msg = "오늘 이미 조회한 결과예요. 저장된 결과를 보여 드려요. (조회 횟수는 사용되지 않았어요)"; kind = "ok"; }
    else if (r.failed) { msg = r.error === "no_place_id" ? "이 매장에는 플레이스 ID가 없어서 조회할 수 없어요. 플레이스 주소나 ID를 등록해 주세요." : "조회에 실패했어요. 실패한 호출도 한도에 포함돼요. (" + (r.error || "") + ")"; kind = "warn"; }
    else if (r.called) {
      const mine = (r.results || []).find(x => x.id === id);
      msg = mine ? (mine.found ? `조회했어요: 네이버 통합검색 플레이스 ${mine.position}번째로 노출돼요.` : "조회했어요: 이번 조회 결과에 미노출이에요.") : "조회했어요.";
      if ((r.results || []).length > 1) msg += ` (같은 키워드의 매장 ${(r.results || []).length}곳을 한 번에 확인했어요)`; kind = "ok";
    }
  } catch (e) { msg = "조회 서비스에 연결하지 못했어요."; kind = "warn"; }
  finally { rkBusy.delete(id); btn.disabled = false; btn.textContent = old; }
  toast(msg, kind);
  await loadRank(); loadUsage();
}
// 데이터 구조: rank_trackers(매장·키워드 한 줄) + rank_logs(날짜별 기록: status ok/out/failed, source manual/provider)
const kstDay = d => new Date(new Date(d).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const dayMinus = (day, n) => { const d = new Date(day + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const hm = iso => { const d = new Date(iso); return `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
// 플레이스 주소 또는 ID 에서 ID 숫자 뽑기
function parsePlaceId(v) {
  v = (v || "").trim(); if (!v) return { id: null };
  if (/^\d{5,15}$/.test(v)) return { id: v };
  if (/naver\.me\//i.test(v)) return { err: "단축 주소(naver.me)로는 플레이스 ID를 알 수 없어요. 전체 주소나 ID 숫자를 넣어 주세요." };
  const m = v.match(/\/(\d{5,15})(?:[\/?#]|$)/); return m ? { id: m[1] } : { err: "주소에서 플레이스 ID를 찾지 못했어요. 주소 전체나 ID 숫자를 확인해 주세요." };
}
const rkText = l => !l ? "미수집" : l.status === "out" ? (l.source === "provider" ? "이번 조회 결과에 미노출" : "조회 범위 밖") : l.status === "failed" ? "조회 실패" : l.rank + "번째";
let rk = { trackers: [], logs: {}, camps: [], open: new Set(), camp: null, stopped: false, usage: null };

$("rk-prov").innerHTML = "조회 조건: <b>네이버 통합검색 · 모바일 · 등록한 키워드 그대로</b> (SerpApi). 한도(한국 시간): 하루 5회 · 월 200회 · 실패한 호출 포함. 같은 키워드의 여러 매장은 한 번의 조회로 확인해요. 조회하지 않은 날은 직접 확인한 값을 '수동 확인'으로 기록할 수도 있어요.";
document.querySelectorAll('input[name="rkmode"]').forEach(r => r.onchange = () => { const camp = document.querySelector('input[name="rkmode"]:checked').value === "camp"; $("rk-camp").hidden = !camp; $("rk-ownerbox").hidden = camp; });
$("rk-showstop").onchange = e => { rk.stopped = e.target.checked; drawRank(); };

// 매장 찾기: 서버(search-place)가 NAVER API HUB 지역 검색을 대신 호출. 결과는 화면에만 표시 (저장 안 함, 순위와 무관)
let psBusy = false;
function psShow(msg, kind) { const el = $("ps-msg"); el.hidden = !msg; el.textContent = msg || ""; el.className = "ps-msg " + (kind || ""); }
function psDraw(items) {
  const ul = $("ps-list"); ul.replaceChildren(); ul.hidden = !items.length;
  for (const it of items) {                          // textContent 만 사용 (매장명에 섞인 문자가 화면 코드로 실행되지 않게)
    const li = document.createElement("li"), t = document.createElement("div"); t.className = "ps-t";
    const b = document.createElement("b"); b.textContent = it.name;
    const a = document.createElement("span"); a.textContent = it.roadAddress || it.address || "주소 정보 없음";
    const c = document.createElement("span"); c.textContent = it.category || "업종 정보 없음";
    t.append(b, a, c);
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "btn"; btn.textContent = "선택";
    btn.onclick = () => { $("rk-pname").value = it.name.slice(0, 60); $("rk-purl").focus(); psShow("매장명만 채웠어요. 플레이스 주소/ID는 직접 붙여 넣어 주세요.", "ok"); };   // 플레이스 URL/ID 는 건드리지 않음
    li.append(t, btn); ul.append(li);
  }
}
async function psSearch() {
  if (psBusy) return;
  const q = $("ps-q").value.trim(); if (q.length < 2) return psShow("매장명을 2글자 이상 입력해 주세요.");
  psBusy = true; $("ps-go").disabled = true; $("ps-go").textContent = "검색 중…"; psShow("검색하는 중이에요…"); psDraw([]);
  try {
    const { data, error } = await sb.functions.invoke("search-place", { body: { query: q } });
    let r = data; if (error && !r) { try { r = await error.context.json(); } catch (_) { r = null; } }
    const err = r && r.error;
    if (!r) psShow("검색 서비스에 연결하지 못했어요. (search-place 함수가 배포되어 있는지 확인해 주세요) 아래에 직접 입력해서 등록할 수 있어요.", "warn");
    else if (err === "not_configured") psShow("네이버 API 키가 서버에 설정되지 않았어요. Supabase > Edge Functions > Secrets 에 NAVER_APIHUB_CLIENT_ID, NAVER_APIHUB_CLIENT_SECRET 를 등록해 주세요. 지금은 아래에 직접 입력해서 등록할 수 있어요.", "warn");
    else if (err === "auth_failed") psShow("네이버 API 키가 올바르지 않거나 사용 권한이 없어요. 키를 다시 확인해 주세요. 직접 입력해서 등록할 수도 있어요.", "warn");
    else if (err === "rate_limited") psShow("검색 요청이 많아 잠시 막혔어요. 잠시 후 다시 시도해 주세요.", "warn");
    else if (err === "unauthorized") psShow("권한이 없어요. 운영자 계정으로 로그인했는지 확인해 주세요." + (r.why ? " (" + r.why + ")" : ""), "warn");
    else if (err === "bad_query") psShow("검색어는 2~40글자로 입력해 주세요.", "warn");
    else if (err) psShow("검색하지 못했어요. 직접 입력해서 등록할 수 있어요. (" + err + ")", "warn");
    else if (!(r.items || []).length) psShow("검색 결과가 없어요. 이름을 바꿔 다시 검색하거나, 아래에 매장명과 플레이스 주소/ID를 직접 입력해 등록할 수 있어요.");
    else { psShow(`후보 ${r.items.length}곳 — 주소를 보고 맞는 지점을 골라 주세요. (순서는 순위가 아니에요)`, "ok"); psDraw(r.items); }
  } catch (_) { psShow("검색 서비스에 연결하지 못했어요. 직접 입력해서 등록할 수 있어요.", "warn"); }
  finally { psBusy = false; $("ps-go").disabled = false; $("ps-go").textContent = "검색"; }
}
$("ps-go").onclick = psSearch;
$("ps-q").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); psSearch(); } };

$("rk-example").onclick = async () => {            // 첫 검증용: 갓구운빵공장 명동점 / 명동 빵집 (내 계정으로 등록해서 시험)
  document.querySelector('input[name="rkmode"][value="owner"]').checked = true; $("rk-camp").hidden = true; $("rk-ownerbox").hidden = false;
  $("rk-owner").innerHTML = `<option value="${me.id}">테스트용: 내 운영자 계정</option>`;
  $("rk-pname").value = "갓구운빵공장 명동점"; $("rk-keywords").value = "명동 빵집"; $("rk-purl").value = "";
  $("rk-purl").focus(); toast("매장명과 키워드를 채웠어요. 네이버 플레이스 주소(또는 ID)를 붙여 넣고 '키워드 등록'을 누른 뒤, 목록에서 '지금 조회'를 눌러 보세요.", "ok");
};
$("rk-camp").onchange = () => {                     // 캠페인을 고르면 매장명·플레이스 주소를 가져옴 (다시 입력하지 않음)
  const c = rk.camps.find(x => x.id === $("rk-camp").value);
  $("rk-pname").value = c ? c.biz : ""; $("rk-purl").value = c && c.place_url ? c.place_url : "";
};
$("rk-find").onclick = async () => {
  const q = $("rk-q").value.trim();
  const { data, error } = await sb.rpc("admin_members", { p_search: q || null, p_lim: 30, p_off: 0, p_status: "approved" });
  if (error) return alert("광고주를 찾지 못했어요. (010 SQL 실행 여부를 확인해 주세요)");
  const rows = (data || []).filter(m => m.role !== "admin");
  $("rk-owner").innerHTML = rows.length ? rows.map(m => `<option value="${m.id}">${esc(m.nickname)} · ${esc(m.email)}</option>`).join("") : '<option value="">승인된 광고주가 없어요</option>';
};
$("rk-add").onsubmit = async e => {
  e.preventDefault();
  const byCamp = document.querySelector('input[name="rkmode"]:checked').value === "camp";
  const camp = byCamp ? rk.camps.find(x => x.id === $("rk-camp").value) : null;
  const owner = byCamp ? (camp && camp.owner_id) : $("rk-owner").value;
  if (!owner) return alert(byCamp ? "캠페인을 선택해 주세요." : "광고주를 선택해 주세요.");
  const name = $("rk-pname").value.trim(); if (!name) return alert("매장명을 입력해 주세요.");
  const pid = parsePlaceId($("rk-purl").value); if (pid.err) return alert(pid.err);
  const kws = [...new Set($("rk-keywords").value.split(/[\n,]/).map(s => s.trim()).filter(Boolean))];
  if (!kws.length) return alert("키워드를 하나 이상 입력해 주세요.");
  if (kws.some(k => k.length > 40)) return alert("키워드는 40자 이하로 입력해 주세요.");
  const url = $("rk-purl").value.trim();
  const have = new Set(rk.trackers.filter(t => t.owner_id === owner && (t.campaign_id || null) === (camp ? camp.id : null)).map(t => t.keyword.toLowerCase()));
  const fresh = kws.filter(k => !have.has(k.toLowerCase()));
  if (!fresh.length) return alert("입력한 키워드가 모두 이미 등록되어 있어요.");
  if (fresh.length < kws.length) alert(`이미 등록된 키워드 ${kws.length - fresh.length}개는 건너뛰고 ${fresh.length}개만 등록할게요.`);
  const rows = fresh.map(k => ({ owner_id: owner, campaign_id: camp ? camp.id : null, keyword: k, place_name: name, place_id: pid.id, place_url: /^https?:\/\//.test(url) && url.length <= 300 ? url : null }));
  const { error } = await sb.from("rank_trackers").insert(rows);
  if (error) {
    const m = error.message || "";
    return alert(/keyword_limit/.test(m) ? KW_LIMIT_MSG : /duplicate|unique/i.test(m) ? "이미 같은 매장에 등록된 키워드가 있어요. 키워드를 확인해 주세요."
      : /column|schema cache/i.test(m) ? "순위 추적용 DB 칸이 아직 없어요. Supabase에서 017 SQL을 실행해 주세요.\n(" + m + ")"
      : /row-level security|permission/i.test(m) ? "등록 권한이 없어요. 운영자(admin) 계정으로 로그인했는지 확인해 주세요.\n(" + m + ")"
      : "등록하지 못했어요.\n(" + m + ")");
  }
  $("rk-keywords").value = ""; loadRank();
};

async function loadRank() {
  if (!rk.usage) loadUsage();
  const [cp, tr] = await Promise.all([
    sb.from("campaigns").select("id,title,biz,owner_id,place_url,created_at").order("created_at", { ascending: false }).limit(300),
    sb.from("rank_trackers").select("*, campaigns(title,biz,created_at), profiles(nickname)").order("created_at", { ascending: false }),
  ]);
  if (tr.error) { $("rk-empty").hidden = false; $("rk-empty").textContent = "불러오지 못했어요. (017 SQL 실행 여부를 확인해 주세요)"; $("rank").innerHTML = ""; return; }
  rk.camps = cp.data || []; rk.trackers = tr.data || [];
  const cur = $("rk-camp").value;
  $("rk-camp").innerHTML = '<option value="">캠페인을 선택하세요</option>' + rk.camps.map(c => `<option value="${c.id}">${esc(c.biz)} · ${esc(c.title)}</option>`).join("");
  if (rk.camps.some(c => c.id === cur)) $("rk-camp").value = cur;
  rk.logs = {};
  const ids = rk.trackers.map(t => t.id);
  if (ids.length) { const { data } = await sb.from("rank_logs").select("*").in("tracker_id", ids).order("day", { ascending: false }).limit(5000); (data || []).forEach(l => (rk.logs[l.tracker_id] = rk.logs[l.tracker_id] || []).push(l)); }
  drawRank();
}
function spark(logs) {                                  // 최근 7일 추이 (정상 순위만 점으로)
  const today = kstDay(Date.now()), days = Array.from({ length: 7 }, (_, i) => dayMinus(today, 6 - i));
  const by = Object.fromEntries(logs.map(l => [l.day, l])), pts = days.map((d, i) => by[d] && by[d].status === "ok" ? { i, r: by[d].rank } : null).filter(Boolean);
  if (pts.length < 1) return '<span class="muted">—</span>';
  const mn = Math.min(...pts.map(p => p.r)), mx = Math.max(...pts.map(p => p.r)), sp = Math.max(1, mx - mn), X = p => 4 + p.i * 14, Y = p => 4 + (p.r - mn) / sp * 20;
  return `<svg class="spark" viewBox="0 0 92 28" role="img" aria-label="최근 7일 기록"><polyline fill="none" stroke="#1f4dff" stroke-width="1.6" points="${pts.map(p => `${X(p)},${Y(p)}`).join(" ")}"/>${pts.map(p => `<circle cx="${X(p)}" cy="${Y(p)}" r="2.2" fill="#1f4dff"><title>${days[p.i].slice(5)} ${p.r}위</title></circle>`).join("")}</svg>`;
}
function stats(t) {
  const logs = (rk.logs[t.id] || []).slice(), start = kstDay(t.campaigns ? t.campaigns.created_at : t.created_at);
  const startLog = logs.find(l => l.day === start && l.status === "ok");
  const first = [...logs].reverse().find(l => l.status === "ok");                // 가장 오래된 정상 기록 = 첫 확인
  const latest = logs[0];
  let delta = "—";                                                               // 같은 키워드로 어제·오늘 둘 다 정상 순위일 때만
  if (latest && latest.status === "ok") {
    const prev = logs.find(l => l.day === dayMinus(latest.day, 1));
    if (prev && prev.status === "ok" && (prev.keyword || t.keyword) === (latest.keyword || t.keyword)) { const d = prev.rank - latest.rank; delta = d === 0 ? "변동 없음" : (d > 0 ? `<span class="rk-d up">▲${d}</span>` : `<span class="rk-d down">▼${-d}</span>`); }
  }
  return { logs, start, startLog, first, latest, delta };
}
function drawRank() {
  const list = rk.trackers.filter(t => (rk.stopped || t.active || t.self_registered) && (!rk.camp || t.campaign_id === rk.camp));   // 사업자가 신청한 대기 항목은 항상 보임
  const f = $("rk-filter"), c = rk.camp && rk.camps.find(x => x.id === rk.camp);
  f.hidden = !rk.camp; f.innerHTML = rk.camp ? `캠페인 필터: <b>${esc(c ? c.biz + " · " + c.title : "선택한 캠페인")}</b> <button class="btn" id="rk-unfilter">필터 해제</button>` : "";
  $("rk-empty").hidden = list.length > 0; $("rk-empty").textContent = rk.camp ? "이 캠페인에 등록된 키워드가 없어요." : "등록된 추적이 아직 없어요.";
  if (!list.length) { $("rank").innerHTML = ""; return; }
  $("rank").innerHTML = `<thead><tr><th>매장</th><th>키워드</th><th>시작일 노출 순서</th><th>오늘 노출 순서</th><th>전일 대비</th><th>최근 7일 기록</th><th>마지막 조회</th><th>처리</th></tr></thead><tbody>${list.map(t => {
    const s = stats(t), open = rk.open.has(t.id);
    const startTxt = s.startLog ? s.startLog.rank + "번째" : "미수집" + (s.first ? `<small class="muted">첫 확인 ${s.first.rank}번째 (${s.first.day.slice(5)})</small>` : "");
    const today = s.logs.find(l => l.day === kstDay(Date.now()));
    const last = s.latest ? hm(s.latest.checked_at || s.latest.created_at) + `<small class="muted">${s.latest.source === "provider" ? "자동" : "수동 확인"}</small>` : "—";
    return `<tr class="rk-row ${t.active ? "" : "stopped"} ${open ? "open" : ""}" data-id="${t.id}"><td data-l="매장"><b>${esc(t.place_name || (t.campaigns && t.campaigns.biz) || "-")}</b><small class="muted">${esc(nickOf(t))}${t.active ? "" : (t.self_registered ? " · 사업자 신청 · 대기 ('추적 재개'를 누르면 시작)" : " · 중지됨")}</small></td>
      <td data-l="키워드">${esc(t.keyword)}</td><td data-l="시작일 순위">${startTxt}</td>
      <td data-l="오늘 노출 순서">${today ? `<b>${rkText(today)}</b>` : `<b class="muted">오늘 미수집</b>${s.latest ? `<small class="muted">최근 ${s.latest.day.slice(5)}: ${rkText(s.latest)}</small>` : ""}`}</td>
      <td data-l="전일 대비">${s.delta}</td><td data-l="최근 7일 기록">${spark(s.logs)}</td><td data-l="마지막 조회">${last}</td>
      <td class="rk-act"><button class="btn ok" data-rk="now">지금 조회</button><button class="btn" data-rk="edit">키워드 수정</button><button class="btn ${t.active ? "bad" : ""}" data-rk="toggle">${t.active ? "추적 중지" : "추적 재개"}</button></td></tr>
      ${open ? detailRow(t, s) : ""}`;
  }).join("")}</tbody>`;
}
function detailRow(t, s) {
  const rows = s.logs.slice(0, 60).map(l => `<tr><td>${l.day}</td><td><b>${rkText(l)}</b></td><td>${l.source === "provider" ? "자동 조회" : "수동 확인"}</td><td>${l.checked_at ? hm(l.checked_at) : "-"}</td><td><button class="btn bad" data-ld="${l.id}">삭제</button></td></tr>`).join("");
  const info = s.first ? `첫 확인 노출 순서 <b>${s.first.rank}번째</b> (${s.first.day.slice(5)})` : "아직 정상 기록이 없어요";
  return `<tr class="rk-detail" data-for="${t.id}"><td colspan="8"><div class="rk-dwrap">
    <div class="rk-dleft"><div class="rk-dh"><b>날짜별 기록</b><span class="muted">${info} · 캠페인 시작일 ${s.start.slice(5)}</span></div>
      ${rows ? `<table class="rk-dtb"><thead><tr><th>날짜</th><th>결과</th><th>출처</th><th>조회 시각</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">기록이 아직 없어요. 오른쪽에서 직접 확인한 순위를 기록해 주세요.</p>'}</div>
    <form class="rk-rec2" data-t="${t.id}"><b>수동 확인 기록</b><small class="muted">같은 날짜를 다시 저장하면 덮어써요. 출처는 '수동 확인'으로 표시돼요. (조회 한도에는 포함되지 않아요)</small>
      <input type="date" name="day" value="${kstDay(Date.now())}" required>
      <select name="status"><option value="ok">노출 순서 있음</option><option value="out">조회 범위 밖 / 미노출</option><option value="failed">조회 실패</option></select>
      <input type="number" name="rank" min="1" max="300" placeholder="노출 순서 (몇 번째)">
      <button class="btn ok" type="submit">기록 저장</button></form></div></td></tr>`;
}
$("rank").onclick = async e => {
  if (e.target.id === "rk-unfilter") return;
  const tr = e.target.closest("tr"); if (!tr) return;
  const act = e.target.dataset.rk, ld = e.target.dataset.ld;
  if (ld) { if (!confirm("이 기록을 삭제할까요?")) return; const { error } = await sb.from("rank_logs").delete().eq("id", Number(ld)); if (error) return alert("삭제하지 못했어요."); return loadRank(); }
  if (!tr.classList.contains("rk-row")) return;
  const id = tr.dataset.id, t = rk.trackers.find(x => x.id === id);
  if (!act) { if (e.target.closest("button,a,input,select")) return; rk.open.has(id) ? rk.open.delete(id) : rk.open.add(id); return drawRank(); }   // 행 누르면 펼치기
  if (act === "now") return lookupNow(id, e.target);
  if (act === "edit") {
    const nk = prompt("새 키워드를 입력하세요.\n(키워드를 바꾸면 이전 기록과는 전일 대비를 계산하지 않아요)", t.keyword);
    if (nk === null) return; const k = nk.trim(); if (!k || k.length > 40) return alert("키워드는 1~40자로 입력해 주세요."); if (k === t.keyword) return;
    const { error } = await sb.from("rank_trackers").update({ keyword: k, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return alert(rkErr(error, "수정하지 못했어요.")); return loadRank();
  }
  if (act === "toggle") {
    if (t.active && !confirm(`'${t.keyword}' 추적을 중지할까요? 기록은 그대로 남고 광고주 화면에서는 보이지 않아요.`)) return;
    const { error } = await sb.from("rank_trackers").update({ active: !t.active, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) return alert(rkErr(error, "변경하지 못했어요.")); return loadRank();
  }
};
$("rank").addEventListener("submit", async e => {
  const f = e.target.closest(".rk-rec2"); if (!f) return; e.preventDefault();
  const t = rk.trackers.find(x => x.id === f.dataset.t), status = f.status.value, rank = f.rank.value === "" ? null : Number(f.rank.value);
  if (status === "ok" && rank == null) return alert("노출 순서(몇 번째)를 입력해 주세요.");
  const { error } = await sb.from("rank_logs").upsert({ tracker_id: t.id, day: f.day.value, status, rank: status === "ok" ? rank : null, out_of_rank: status === "out", source: "manual", keyword: t.keyword, checked_at: new Date().toISOString() }, { onConflict: "tracker_id,day" });
  if (error) return alert("저장하지 못했어요. 값을 확인해 주세요. (017 SQL 실행 여부)"); loadRank();
});
document.addEventListener("click", e => { if (e.target.id === "rk-unfilter") { rk.camp = null; history.replaceState(null, "", "#rank"); drawRank(); } });

/* ---------- 게시판 ---------- */
async function loadPosts() {
  const { data, error } = await sb.from("posts").select("id,board,title,created_at,views,is_notice,profiles(nickname),comments(count)").order("created_at", { ascending: false }).limit(100);
  if (error) { $("p-empty").hidden = false; $("p-empty").textContent = "글을 불러오지 못했어요."; return; }
  $("p-empty").hidden = (data || []).length > 0;
  $("posts").innerHTML = (data || []).length ? `<thead><tr><th>작성일</th><th>게시판</th><th>제목</th><th>작성자</th><th>댓글</th><th>조회</th><th>처리</th></tr></thead><tbody>${data.map(p => `<tr data-id="${p.id}"><td>${full(p.created_at)}</td><td><span class="tag">${esc((BOARDS[p.board] || { cat: p.board }).cat)}</span></td>
    <td class="t">${p.is_notice ? '<span class="tag blue">공지</span> ' : ""}<a href="post.html?b=${esc(p.board)}&id=${p.id}"><b>${esc(p.title)}</b></a></td><td>${esc(nickOf(p))}</td><td>${cntOf(p)}</td><td>${p.views}</td><td><button class="btn bad" data-pd="1">삭제</button></td></tr>`).join("")}</tbody>` : "";
}
$("posts").onclick = async e => {
  if (!e.target.dataset.pd) return;
  const tr = e.target.closest("tr");
  if (!confirm(`'${tr.children[2].textContent.trim()}' 글을 삭제할까요? 댓글도 함께 삭제돼요.`)) return;
  const { error } = await sb.from("posts").delete().eq("id", tr.dataset.id);
  if (error) return alert("삭제하지 못했어요."); loadPosts();
};
/* ---------- 커뮤니티 가입 신청 · 승인된 회원 관리 (인플루언서 · 대행사) ---------- */
const CM_KIND = { influencer: "인플루언서", agency: "대행사" };
let cmAgencyDoc = true;                                                    // 031 SQL(서류 칸) 유무
async function cmSelect(filter) {
  let r = await filter(sb.from("profiles").select("id,nickname,community,community_req,community_doc_path,community_req_at,created_at"));
  if (r.error) { r = await filter(sb.from("profiles").select("id,nickname,community,community_req,community_doc_path,created_at")); if (r.error) { cmAgencyDoc = false; r = await filter(sb.from("profiles").select("id,nickname,community,community_req,created_at")); } } else cmAgencyDoc = true;
  return r;
}
// 신청한 지 얼마나 지났는지 (대행사는 24시간 이내 처리가 원칙)
function cmElapsed(p) {
  if (!p.community_req_at) return "";
  const h = (Date.now() - new Date(p.community_req_at).getTime()) / 3600e3, late = p.community_req === "agency" && h >= 24;
  const t = h < 1 ? "방금" : h < 24 ? `${Math.floor(h)}시간 전` : `${Math.floor(h / 24)}일 ${Math.floor(h % 24)}시간 전`;
  return ` <small class="${late ? "tag bad" : "muted"}">${late ? "24시간 초과 · " : ""}신청 ${t}</small>`;
}
const cmDocBtns = p => p.community_doc_path ? `<button type="button" class="btn" data-cm="doc" data-path="${esc(p.community_doc_path)}">서류 보기</button> <button type="button" class="btn" data-cm="deldoc" data-path="${esc(p.community_doc_path)}">서류 삭제</button>` : "";
async function loadCommunity() {
  const [rq, ok] = await Promise.all([cmSelect(q => q.not("community_req", "is", null).order("created_at", { ascending: false }).limit(100)), cmSelect(q => q.not("community", "is", null).order("created_at", { ascending: false }).limit(200))]);
  $("cm-box").hidden = !!(rq.error && ok.error);                           // 028 SQL 이 없으면 숨김
  if (rq.error && ok.error) return;
  const rows = (rq.data || []).filter(p => p.community !== p.community_req);
  $("cm-list").innerHTML = rows.length ? rows.map(p => `<li data-id="${esc(p.id)}"><b>${esc(p.nickname)}</b> <span class="tag blue">${esc(CM_KIND[p.community_req] || p.community_req)} 신청</span>${cmElapsed(p)}${p.community_req === "agency" ? (p.community_doc_path ? ' <span class="tag ok">사업자등록증 첨부됨</span>' : ' <span class="tag bad">서류 없음</span>') : ""}${p.community ? ` <small class="muted">(현재 ${esc(CM_KIND[p.community] || p.community)} 승인됨)</small>` : ""} ${p.community_req === "agency" ? cmDocBtns(p) : ""} <button type="button" class="btn ok" data-cm="ok">승인</button> <button type="button" class="btn bad" data-cm="no">반려</button></li>`).join("") : '<li class="muted">대기 중인 신청이 없어요.</li>';
  cmMem = ok.data || []; cmShow = 12; drawCmMembers();
  const pc = rows.length; $("cm-pcount").hidden = !pc; $("cm-pcount").textContent = pc + "건 대기";
}
// 승인된 회원: 검색 · 유형 칩 · 12명씩 보기 · 관리 메뉴(변경/해제/서류)
let cmMem = [], cmShow = 12, cmKind = "", cmQuery = "";
function drawCmMembers() {
  const n = k => cmMem.filter(p => p.community === k).length;
  $("cm-mcount").textContent = cmMem.length ? `${cmMem.length}명 (인플루언서 ${n("influencer")} · 대행사 ${n("agency")})` : "0명";
  const q = cmQuery.trim().toLowerCase();
  const list = cmMem.filter(p => (!cmKind || p.community === cmKind) && (!q || String(p.nickname || "").toLowerCase().includes(q)));
  $("cm-members").innerHTML = list.slice(0, cmShow).map(p => { const other = p.community === "agency" ? "influencer" : "agency";
    return `<li data-id="${esc(p.id)}"><span class="cm-nm"><b>${esc(p.nickname)}</b> <span class="tag ${p.community === "agency" ? "mid" : "blue"}">${esc(CM_KIND[p.community] || p.community)}</span></span>
      <details class="cm-more"><summary>관리</summary><div class="cm-menu">${cmDocBtns(p)}<button type="button" class="btn" data-cm="switch" data-to="${other}">${esc(CM_KIND[other])}로 변경</button><button type="button" class="btn bad" data-cm="revoke">승인 해제</button></div></details></li>`; }).join("");
  $("cm-none").hidden = list.length > 0; $("cm-none").textContent = cmMem.length ? "조건에 맞는 회원이 없어요." : "승인된 회원이 아직 없어요.";
  $("cm-more").hidden = list.length <= cmShow; $("cm-more").textContent = `더 보기 (${list.length - cmShow}명 남음)`;
}
$("cm-q").oninput = e => { cmQuery = e.target.value; cmShow = 12; drawCmMembers(); };
$("cm-k").onclick = e => { const b = e.target.closest("button[data-k]"); if (!b) return; cmKind = b.dataset.k; cmShow = 12; document.querySelectorAll("#cm-k button").forEach(x => x.classList.toggle("on", x === b)); drawCmMembers(); };
$("cm-more").onclick = () => { cmShow += 12; drawCmMembers(); };
document.addEventListener("click", e => { document.querySelectorAll(".cm-more[open]").forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
$("cm-box").onclick = async e => {
  const act = e.target.dataset.cm; if (!act) return; const li = e.target.closest("li"), id = li.dataset.id, name = li.querySelector("b").textContent;
  if (act === "doc") {                                                     // 사업자등록증: 60초짜리 임시 주소로 열기 (운영자만 가능)
    const { data, error } = await sb.storage.from("business-docs").createSignedUrl(e.target.dataset.path, 60);
    if (error || !data) return alert("서류를 열지 못했어요."); window.open(data.signedUrl, "_blank", "noopener"); return;
  }
  if (act === "deldoc") {
    if (!confirm(`${name} 님의 사업자등록증 파일을 삭제할까요?\n삭제하면 되돌릴 수 없어요. (승인 상태는 그대로예요)`)) return;
    const rm = await sb.storage.from("business-docs").remove([e.target.dataset.path]); if (rm.error) return alert("서류를 삭제하지 못했어요.");
    await sb.from("profiles").update({ community_doc_path: null }).eq("id", id); return loadCommunity();
  }
  const { data: p } = await cmSelect(q => q.eq("id", id).maybeSingle()); if (!p) return loadCommunity();
  if (act === "ok") {
    if (!p.community_req) return loadCommunity();
    if (p.community_req === "agency" && !p.community_doc_path) return alert("사업자등록증이 첨부되지 않아 승인할 수 없어요. (대행사는 서류가 필요해요)");
    if (!confirm(`${name} 님을 ${CM_KIND[p.community_req]} 회원으로 승인할까요?\n${CM_KIND[p.community_req]} 커뮤니티를 볼 수 있고 글·댓글을 쓸 수 있어요.\n(승인 안내 쪽지가 회원에게 함께 전송돼요)`)) return;
    const { error } = await sb.from("profiles").update({ community: p.community_req }).eq("id", id); if (error) return alert("승인하지 못했어요.");
    autoMsg(id, `[커뮤니티 승인] ${CM_KIND[p.community_req]} 커뮤니티 가입이 승인됐어요`, `안녕하세요, 우리들 체험단 운영팀입니다.\n\n${CM_KIND[p.community_req]} 커뮤니티 가입이 승인됐어요. 이제 커뮤니티의 글을 보고 글·댓글을 쓸 수 있어요.\n\n- 바로가기: 상단 '커뮤니티' 메뉴`);
  } else if (act === "no") {
    if (!confirm("이 신청을 반려할까요?\n(반려 안내 쪽지가 회원에게 함께 전송돼요)")) return;
    const { error } = await sb.from("profiles").update({ community_req: null }).eq("id", id); if (error) return alert("반려하지 못했어요.");
    autoMsg(id, `[커뮤니티 가입] ${CM_KIND[p.community_req] || ""} 가입 신청이 반려됐어요`, `안녕하세요, 우리들 체험단 운영팀입니다.\n\n${CM_KIND[p.community_req] || "커뮤니티"} 가입 신청이 이번에는 승인되지 않았어요.\n신청 내용(서류 포함)을 확인하신 뒤 다시 신청해 주세요.\n\n문의가 있으시면 고객센터로 알려 주세요.`);
  } else if (act === "revoke") {
    if (!confirm(`${name} 님의 ${CM_KIND[p.community]} 승인을 해제할까요?\n해제하면 ${CM_KIND[p.community]} 커뮤니티의 글·댓글이 보이지 않고 글을 쓸 수 없어요.`)) return;
    const { error } = await sb.from("profiles").update({ community: null, community_req: null }).eq("id", id); if (error) return alert("해제하지 못했어요.");
  } else if (act === "switch") {
    const to = e.target.dataset.to;
    if (to === "agency" && !p.community_doc_path) return alert("대행사로 바꾸려면 사업자등록증이 필요해요. 회원이 대행사 커뮤니티에서 서류와 함께 신청하면 승인할 수 있어요.");
    if (!confirm(`${name} 님을 ${CM_KIND[p.community]}에서 ${CM_KIND[to]}로 바꿀까요?`)) return;
    const { error } = await sb.from("profiles").update({ community: to, community_req: to }).eq("id", id); if (error) return alert("바꾸지 못했어요.");
  }
  loadCommunity();
};

/* ---------- 상담 문의 (landing.html 상담 폼) ---------- */
async function loadInq() {
  const { data, error } = await sb.from("inquiries").select("id,company,name,phone,topic,website,message,status,created_at").order("created_at", { ascending: false }).limit(200);
  if (error) { $("inq").innerHTML = ""; $("inq-empty").hidden = false; $("inq-empty").textContent = "문의를 불러오지 못했어요. (supabase/021_inquiries.sql 실행 여부를 확인해 주세요)"; return; }
  $("inq-empty").hidden = (data || []).length > 0; $("inq-empty").textContent = "접수된 문의가 아직 없어요.";
  const n = (data || []).filter(x => x.status === "new").length; $("inq-new").hidden = !n; $("inq-new").textContent = n;
  const web = w => /^https?:\/\//i.test(w || "") ? `<a href="${esc(w)}" target="_blank" rel="noopener noreferrer">${esc(w)}</a>` : "-";
  $("inq").innerHTML = (data || []).length ? `<thead><tr><th>접수일</th><th>업체명</th><th>담당자</th><th>연락처</th><th>업종</th><th>홈페이지</th><th>문의 내용</th><th>상태</th><th>처리</th></tr></thead><tbody>${data.map(q => `<tr data-id="${q.id}" data-st="${q.status}"><td>${full(q.created_at)}</td><td><b>${esc(q.company || "-")}</b></td><td>${esc(q.name)}</td><td><a href="tel:${esc(String(q.phone).replace(/[^\d+]/g, ""))}">${esc(q.phone)}</a></td><td>${esc(q.topic || "-")}</td><td>${web(q.website)}</td><td class="t" style="white-space:pre-wrap;min-width:180px">${esc(q.message || "-")}</td><td><span class="tag ${q.status === "new" ? "bad" : ""}">${q.status === "new" ? "새 문의" : "처리 완료"}</span></td><td><button class="btn" data-iq="toggle">${q.status === "new" ? "처리 완료" : "되돌리기"}</button> <button class="btn bad" data-iq="del">삭제</button></td></tr>`).join("")}</tbody>` : "";
}
$("inq").onclick = async e => {
  const act = e.target.dataset.iq; if (!act) return;
  const tr = e.target.closest("tr"), id = tr.dataset.id;
  if (act === "del") {
    if (!confirm(`'${tr.children[1].textContent.trim()}' 문의를 삭제할까요? 되돌릴 수 없어요.`)) return;
    const { error } = await sb.from("inquiries").delete().eq("id", id);
    if (error) return alert("삭제하지 못했어요.");
  } else {
    const { error } = await sb.from("inquiries").update({ status: tr.dataset.st === "new" ? "done" : "new" }).eq("id", id);
    if (error) return alert("상태를 바꾸지 못했어요.");
  }
  loadInq();
};
async function inqBadge() { const { count } = await sb.from("inquiries").select("id", { count: "exact", head: true }).eq("status", "new"); if (count) { $("inq-new").hidden = false; $("inq-new").textContent = count; } }
$("logout").onclick = async () => { await sb.auth.signOut(); location.href = "admin-login.html"; };
init();

/* ---------- 블로그 메모 (운영자 전용, 43 SQL) ---------- */
let noteId = null;
function openNote(id) {
  const a = apRows.find(x => x.id === id); if (!a) return; noteId = id;
  const n = apNotes[id] || {};
  $("nt-title").textContent = `${a.applicant_name || "신청자"} · ${blogIdOf(a.channel_url)}`;
  $("nt-paste").value = ""; $("nt-parsemsg").textContent = ""; $("nt-msg").textContent = "";
  $("nt-rank").value = n.rank_no != null ? n.rank_no : ""; $("nt-top").value = n.top_pct != null ? n.top_pct : "";
  $("nt-ratios").value = ratiosToText(n.field_ratios); $("nt-memo").value = n.memo || ""; $("nt-del").hidden = !apNotes[id];
  $("note-dlg").showModal();
}
$("nt-x").onclick = () => $("note-dlg").close();
$("nt-parse").onclick = () => {
  const r = parseSuperMembers($("nt-paste").value), got = [];
  if (r.rank != null) { $("nt-rank").value = r.rank; got.push("순위"); }
  if (r.topPct != null) { $("nt-top").value = r.topPct; got.push("상위 %"); }
  if (r.ratios.length) { $("nt-ratios").value = ratiosToText(r.ratios); got.push("분야 비율 " + r.ratios.length + "개"); }
  $("nt-parsemsg").textContent = got.length ? "읽은 값: " + got.join(", ") + " — 맞는지 확인해 주세요." : "읽지 못했어요. 아래 칸에 직접 입력해 주세요.";
};
$("nt-save").onclick = async () => {
  const rank = $("nt-rank").value.replace(/[^0-9]/g, ""), top = $("nt-top").value.replace(/[^0-9.]/g, "");
  const ratios = textToRatios($("nt-ratios").value), memo = $("nt-memo").value.trim();
  if ($("nt-ratios").value.trim() && !ratios.length) { $("nt-msg").textContent = "분야 비율은 '음식점 60, IT/전자기기 13'처럼 적어 주세요."; return; }
  if (!rank && !top && !ratios.length && !memo) { $("nt-msg").textContent = "입력한 내용이 없어요."; return; }
  $("nt-save").disabled = true;
  const { data, error } = await sb.rpc("admin_save_blog_note", { p_application: noteId, p_rank: rank ? Number(rank) : null, p_top: top ? Number(top) : null, p_ratios: ratios, p_memo: memo || null });
  $("nt-save").disabled = false;
  if (error || !data || !data.ok) { $("nt-msg").textContent = /forbidden/.test((error && error.message) || "") ? "운영자만 저장할 수 있어요." : "저장하지 못했어요. 값을 확인해 주세요. (43 SQL 실행 여부도 확인)"; return; }
  apNotes[noteId] = { application_id: noteId, rank_no: rank ? Number(rank) : null, top_pct: top ? Number(top) : null, field_ratios: ratios, memo: memo || null };
  $("note-dlg").close(); drawApps();
};
$("nt-del").onclick = async () => {
  if (!confirm("이 메모를 삭제할까요?")) return;
  const { data } = await sb.rpc("admin_delete_blog_note", { p_application: noteId });
  if (data && data.ok) { delete apNotes[noteId]; $("note-dlg").close(); drawApps(); } else $("nt-msg").textContent = "삭제하지 못했어요.";
};

/* ---------- SEO 설정 (44 SQL) ---------- */
const SEO_PAGES = [["campaigns", "체험단 목록 (대표 페이지)", "campaigns.html"], ["pay-ai", "결제기반 AI 마케팅", "pay-ai.html"], ["board", "커뮤니티", "board.html"], ["privacy", "개인정보처리방침", "privacy.html"], ["terms", "이용약관", "terms.html"]];
async function seoDefault(url) {   // 페이지 파일에 적힌 기본 제목·설명
  try { const t = await (await fetch(url, { cache: "no-store" })).text(), d = new DOMParser().parseFromString(t, "text/html"); return { title: d.title || "", description: (d.querySelector('meta[name="description"]') || {}).content || "" }; } catch (_) { return { title: "", description: "" }; }
}
async function loadSeo() {
  const box = $("seo-list"); box.innerHTML = '<p class="muted">불러오는 중…</p>';
  const [{ data, error }, defs] = await Promise.all([sb.from("seo_settings").select("page,title,description,og_image"), Promise.all(SEO_PAGES.map(p => seoDefault(p[2])))]);
  const saved = Object.fromEntries((data || []).map(r => [r.page, r]));
  box.innerHTML = (error ? '<p class="note">저장된 설정을 불러오지 못했어요. (44 SQL 실행 여부를 확인해 주세요) 기본값만 보여요.</p>' : "") + SEO_PAGES.map(([k, label, url], i) => {
    const s = saved[k] || {}, d = defs[i];
    return `<div class="box seo-item" data-k="${k}"><h3>${esc(label)} <a class="muted small" href="${url}" target="_blank" rel="noopener">${url} ↗</a></h3>
      <label>제목 (title) <small class="muted">· 보통 30~40자 안팎이 권장돼요 <span class="cnt"></span></small><input data-f="title" maxlength="120" value="${esc(s.title || "")}" placeholder="${esc(d.title)}"></label>
      <label>설명 (description) <small class="muted">· 보통 80~120자 안팎이 권장돼요 <span class="cnt"></span></small><textarea data-f="description" rows="3" maxlength="300" placeholder="${esc(d.description)}">${esc(s.description || "")}</textarea></label>
      <label>대표 이미지 주소 <small class="muted">(선택, https:// 로 시작, 공유할 때 보여요)</small><input data-f="og_image" maxlength="300" value="${esc(s.og_image || "")}" placeholder="https://..."></label>
      <div class="ad-tools"><button type="button" class="btn" data-seo="save">저장</button><button type="button" class="btn" data-seo="reset">기본값으로 되돌리기</button><span class="muted small msg"></span></div></div>`;
  }).join("");
  box.querySelectorAll(".seo-item").forEach(el => seoCount(el));
}
const seoCount = el => el.querySelectorAll("[data-f=title],[data-f=description]").forEach(i => { const c = i.closest("label").querySelector(".cnt"), up = () => { c.textContent = (i.value || i.placeholder).length + "자"; }; i.oninput = up; up(); });
$("seo-list").onclick = async e => {
  const act = e.target.dataset.seo; if (!act) return;
  const el = e.target.closest(".seo-item"), k = el.dataset.k, msg = el.querySelector(".msg"), v = f => el.querySelector(`[data-f=${f}]`).value.trim();
  msg.textContent = "";
  if (act === "reset") { if (!confirm("저장한 값을 지우고 기본값으로 되돌릴까요?")) return; const { error } = await sb.from("seo_settings").delete().eq("page", k); if (error) { msg.textContent = "되돌리지 못했어요."; return; } el.querySelectorAll("[data-f]").forEach(i => { i.value = ""; }); seoCount(el); msg.textContent = "기본값으로 되돌렸어요."; return; }
  const og = v("og_image"); if (og && !/^https:\/\//i.test(og)) { msg.textContent = "이미지 주소는 https:// 로 시작해야 해요."; return; }
  if (!v("title") && !v("description") && !og) { msg.textContent = "입력한 내용이 없어요. (되돌리려면 '기본값으로 되돌리기')"; return; }
  e.target.disabled = true;
  const { error } = await sb.from("seo_settings").upsert({ page: k, title: v("title") || null, description: v("description") || null, og_image: og || null, updated_at: new Date().toISOString() }, { onConflict: "page" });
  e.target.disabled = false;
  msg.textContent = error ? "저장하지 못했어요. (44 SQL 실행 여부를 확인해 주세요)" : "저장했어요. 사이트에는 새로고침하면 반영돼요.";
};

/* ---------- 광고 관리 (46 SQL) ---------- */
let adRows = [], adEdit = null, adStats = {};
const AUD = { influencer: "인플루언서만", advertiser: "광고주·사업자만", all: "모두" };
const adImg = u => (/^https:\/\//.test(u) ? u : "/" + String(u).replace(/^\/+/, ""));
async function loadAds() {
  const [{ data, error }, st] = await Promise.all([sb.from("ads").select("*").order("sort", { ascending: true }).order("created_at", { ascending: false }), sb.rpc("admin_ad_stats")]);
  adStats = {}; ((st && st.data) || []).forEach(s => { adStats[s.ad_id] = s; });   // 47 SQL 전이면 클릭 수는 '-'
  if (error) { adRows = []; $("adm-list").innerHTML = ""; $("adm-empty").hidden = false; $("adm-empty").textContent = "광고를 불러오지 못했어요. (46 SQL 실행 여부를 확인해 주세요)"; return; }
  adRows = data || []; $("adm-empty").hidden = adRows.length > 0; $("adm-empty").textContent = "등록된 광고가 없어요.";
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  $("adm-list").innerHTML = adRows.length ? `<thead><tr><th>이미지</th><th>이름</th><th>대상</th><th>이동 주소</th><th>기간</th><th>순서</th><th>클릭 (오늘 / 7일 / 누적)</th><th>상태</th><th>관리</th></tr></thead><tbody>${adRows.map(a => {
    const live = a.active && (!a.starts_on || a.starts_on <= today) && (!a.ends_on || a.ends_on >= today);
    return `<tr data-id="${esc(a.id)}"><td><img src="${esc(adImg(a.image_url))}" alt="" style="width:54px;border-radius:8px;border:1px solid #e5e7eb"></td><td class="t">${esc(a.title)}</td><td>${AUD[a.audience] || ""}</td>
      <td>${a.link_url ? `<a href="${esc(a.link_url)}" target="_blank" rel="noopener noreferrer">열기 ↗</a>` : '<span class="muted">없음</span>'}</td><td>${esc(a.starts_on || "~")} ~ ${esc(a.ends_on || "")}</td><td>${a.sort}</td>
      <td>${!a.link_url ? '<span class="muted">주소 없음</span>' : adStats[a.id] ? `${num(adStats[a.id].today)} / ${num(adStats[a.id].last7)} / <b>${num(adStats[a.id].total)}</b>` : (st && st.error ? "-" : "0 / 0 / <b>0</b>")}</td>
      <td><span class="tag ${live ? "ok" : "mid"}">${live ? "노출 중" : a.active ? "기간 밖" : "꺼짐"}</span></td>
      <td class="ap-btns"><button type="button" data-ad="edit">수정</button><button type="button" data-ad="toggle">${a.active ? "끄기" : "켜기"}</button><button type="button" data-ad="del">삭제</button></td></tr>`;
  }).join("")}</tbody>` : "";
}
function openAd(a) {
  adEdit = a || null; $("adm-title").textContent = a ? "광고 수정" : "광고 추가"; $("adm-msg").textContent = "";
  $("adm-name").value = a ? a.title : ""; $("adm-link").value = a && a.link_url || ""; $("adm-aud").value = a ? a.audience : "influencer"; $("adm-sort").value = a ? a.sort : 100;
  $("adm-from").value = a && a.starts_on || ""; $("adm-to").value = a && a.ends_on || ""; $("adm-on").checked = a ? a.active : true; $("adm-file").value = "";
  const pv = $("adm-prev"); if (a) { pv.src = adImg(a.image_url); pv.style.display = "block"; } else pv.style.display = "none";
  $("adm-dlg").showModal();
}
$("adm-new").onclick = () => openAd(null); $("adm-x").onclick = () => $("adm-dlg").close();
$("adm-file").onchange = e => { const f = e.target.files[0], pv = $("adm-prev"); if (f) { pv.src = URL.createObjectURL(f); pv.style.display = "block"; } };
const sniffImg = async f => { const b = new Uint8Array(await f.slice(0, 12).arrayBuffer()), t = i => String.fromCharCode(...b.slice(i, i + 4)); return b[0] === 0xFF && b[1] === 0xD8 ? "jpg" : b[0] === 0x89 && t(1).startsWith("PNG") ? "png" : t(0) === "RIFF" && t(8) === "WEBP" ? "webp" : null; };
$("adm-save").onclick = async () => {
  const m = $("adm-msg"), name = $("adm-name").value.trim(), link = $("adm-link").value.trim(), f = $("adm-file").files[0]; m.textContent = "";
  if (!name) return (m.textContent = "관리용 이름을 입력해 주세요.");
  if (link && !/^https:\/\//i.test(link)) return (m.textContent = "이동 주소는 https:// 로 시작해야 해요. (없으면 비워 두세요)");
  if (!adEdit && !f) return (m.textContent = "이미지를 올려 주세요.");
  const from = $("adm-from").value || null, to = $("adm-to").value || null; if (from && to && from > to) return (m.textContent = "종료일이 시작일보다 빨라요.");
  $("adm-save").disabled = true;
  try {
    let image_url = adEdit && adEdit.image_url;
    if (f) {
      if (f.size > 2 * 1024 * 1024) throw new Error("이미지는 2MB 이하만 올릴 수 있어요.");
      const ext = await sniffImg(f); if (!ext) throw new Error("JPG·PNG·WebP 이미지만 올릴 수 있어요.");
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`, up = await sb.storage.from("ad-images").upload(path, f, { contentType: { jpg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext] });
      if (up.error) throw new Error("이미지를 올리지 못했어요. (46 SQL 실행 여부를 확인해 주세요)");
      image_url = sb.storage.from("ad-images").getPublicUrl(path).data.publicUrl;
    }
    const row = { title: name, image_url, link_url: link || null, audience: $("adm-aud").value, sort: Math.max(0, Math.min(100000, Number($("adm-sort").value) || 100)), starts_on: from, ends_on: to, active: $("adm-on").checked };
    const r = adEdit ? await sb.from("ads").update(row).eq("id", adEdit.id) : await sb.from("ads").insert(row);
    if (r.error) throw new Error("저장하지 못했어요. 입력값을 확인해 주세요.");
    $("adm-dlg").close(); await loadAds();
  } catch (e) { m.textContent = e.message; }
  $("adm-save").disabled = false;
};
$("adm-list").onclick = async e => {
  const act = e.target.dataset.ad; if (!act) return; const id = e.target.closest("tr").dataset.id, a = adRows.find(x => x.id === id); if (!a) return;
  if (act === "edit") return openAd(a);
  if (act === "toggle") { const { error } = await sb.from("ads").update({ active: !a.active }).eq("id", id); if (error) return alert("바꾸지 못했어요."); return loadAds(); }
  if (act === "del") { if (!confirm(`'${a.title}' 광고를 삭제할까요?`)) return; const { error } = await sb.from("ads").delete().eq("id", id); if (error) return alert("삭제하지 못했어요."); loadAds(); }
};


/* ---------- 왼쪽 메뉴 '새 글' 숫자 (마지막으로 그 메뉴를 연 이후 들어온 건수) ---------- */
var NB = { members: 1, campaigns: 1, apps: 1 };
var seenKey = n => "adm-seen-" + n;
function seenGet(n) { try { const v = localStorage.getItem(seenKey(n)); if (v) return v; const now = new Date().toISOString(); localStorage.setItem(seenKey(n), now); return now; } catch (e) { return new Date(Date.now() - 864e5).toISOString(); } }
function seenSet(n) { try { localStorage.setItem(seenKey(n), new Date().toISOString()); } catch (e) {} }
function nbShow(n, c) { const b = $("nb-" + n); if (!b) return; const on = c > 0 && (location.hash || "#dashboard").slice(1).split("?")[0] !== n; b.hidden = !on; b.textContent = c > 99 ? "99+" : c; }
async function newBadges() {
  try {
    const cnt = async (t, n) => { const r = await sb.from(t).select("id", { count: "exact", head: true }).gt("created_at", seenGet(n)); return r.error ? 0 : (r.count || 0); };
    nbShow("members", await cnt("profiles", "members"));
    nbShow("campaigns", await cnt("campaigns", "campaigns"));
    const since = seenGet("apps"), r = await sb.rpc("admin_recent_applications", { lim: 200 });
    nbShow("apps", r.error ? 0 : (r.data || []).filter(x => x.created_at > since).length);
  } catch (e) { /* 배지는 부가 기능이라 실패해도 조용히 넘어감 */ }
}


/* ---------- 쪽지 (운영자 → 체험단 등록자) ---------- */
let msgTo = null, msgCamp = null;
function openMsg(campId, ownerId, nick, title) {          // 체험단 관리에서: 등록자에게
  return openMsgTo({ to: ownerId, nick, camp: campId, campTitle: title, subject: "[체험단 수정 요청] " + title.slice(0, 40),
    body: "안녕하세요, 우리들 체험단 운영팀입니다.\n\n등록하신 체험단의 제목·안내 내용(또는 링크)을 확인해 주세요. 아래와 같이 수정이 필요합니다.\n\n- \n\n수정하지 않으면 노출이 제한되거나 삭제될 수 있어요. 문의가 있으시면 답장 대신 고객센터로 알려 주세요." });
}
async function openMsgTo(o) {                              // 공용: 받는 사람 · (선택) 체험단 · 제목/내용 기본값
  msgTo = o.to; msgCamp = o.camp || null;
  $("ms-to").textContent = (o.nick || "회원") + " 님";
  $("ms-ctxw").hidden = !o.camp; $("ms-camp").textContent = o.campTitle || "";
  $("ms-subject").value = o.subject || "[운영팀 안내] ";
  $("ms-body").value = o.body || "안녕하세요, 우리들 체험단 운영팀입니다.\n\n";
  $("ms-msg").textContent = ""; $("ms-send").disabled = false; $("ms-hist").textContent = "";
  $("msg-dlg").showModal();
  if (o.camp) {
    const { data } = await sb.rpc("admin_sent_messages", { p_campaign: o.camp });
    if (Array.isArray(data) && data.length) $("ms-hist").textContent = `이 체험단으로 보낸 쪽지 ${data.length}건 (읽음 ${data.filter(x => x.read_at).length}건) · 마지막 ${full(data[0].created_at)}`;
  }
}
// 승인·반려·인증 결과를 회원에게 쪽지로 자동 안내 (실패해도 처리 자체는 그대로 — 058 SQL 전이면 조용히 넘어감)
async function autoMsg(userId, subject, body) {
  try { await sb.rpc("admin_send_message", { p_to: userId, p_subject: subject, p_body: body, p_campaign: null }); } catch (_) {}
}
$("ms-x").onclick = () => $("msg-dlg").close();
$("ms-send").onclick = async () => {
  const subject = $("ms-subject").value.trim(), body = $("ms-body").value.trim();
  if (!subject || !body) { $("ms-msg").textContent = "제목과 내용을 입력해 주세요."; return; }
  if (!confirm(`'${$("ms-to").textContent}'에게 쪽지를 보낼까요? 보낸 쪽지는 취소할 수 없어요.`)) return;
  $("ms-send").disabled = true;
  const { data, error } = await sb.rpc("admin_send_message", { p_to: msgTo, p_subject: subject, p_body: body, p_campaign: msgCamp });
  if (error || !data || !data.ok) {
    $("ms-send").disabled = false;
    const KO = { forbidden: "운영자만 보낼 수 있어요.", bad_subject: "제목은 1~80자로 써 주세요.", bad_body: "내용은 1~2000자로 써 주세요.", no_user: "받는 회원을 찾지 못했어요." };
    $("ms-msg").textContent = (data && KO[data.error]) || (error && /admin_send_message|schema cache/i.test(error.message || "") ? "쪽지 기능용 DB가 아직 없어요. Supabase에서 058 SQL을 실행해 주세요." : "보내지 못했어요. 잠시 후 다시 시도해 주세요.");
    return;
  }
  $("msg-dlg").close(); alert("쪽지를 보냈어요.");
};
