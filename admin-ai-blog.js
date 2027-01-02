// 업체 소개 글(AI 블로그) 만들기·검수 (운영자 전용). 글 만들기는 Edge Function ai-blog-generate 가, 승인/반려는 DB 함수 review_ai_blog_draft 가 처리해요.
// 모든 값은 textContent 로만 화면에 넣어요 (글이나 홈페이지에 HTML 이 들어 있어도 실행되지 않음).
const $ = id => document.getElementById(id);
const cfg = window.WOORI || {};
const sb = cfg.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
let cur = null;
const el = (tag, props, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) { if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.filter(x => x != null)); return e;
};
const MSG = {
  forbidden: "운영자만 쓸 수 있어요.", bad_url: "주소는 http:// 또는 https:// 로 시작하는 홈페이지 주소여야 해요.", blocked_url: "이 주소는 읽을 수 없어요. 공개된 홈페이지 주소를 넣어 주세요.",
  unsupported_naver: "네이버 플레이스·지도 주소는 지원하지 않아요. 업체 홈페이지 주소를 넣어 주세요.", unsupported_industry: "의료·법률·금융 등 광고 규제 업종은 만들지 않아요.",
  bad_place_phone: "플레이스 전화 형식이 맞지 않아요.", bad_kakao: "카카오톡 주소는 https://pf.kakao.com/… 또는 https://open.kakao.com/… 형식이어야 해요.", bad_booking: "네이버 예약 주소는 https://booking.naver.com/… 형식이어야 해요.", place_too_long: "플레이스 정보가 너무 길어요.", bad_place: "플레이스 정보 형식이 맞지 않아요.",
  need_source: "홈페이지 주소를 넣거나, 플레이스 정보(업체명과 80자 이상의 소개 글)를 넣어 주세요.", bad_place_url: "플레이스 주소는 https://map.naver.com/… 또는 https://naver.me/… 형식이어야 해요.",
  not_html: "웹 페이지가 아니에요.", too_large: "페이지가 너무 커서 읽지 못했어요.", fetch_failed: "홈페이지를 읽지 못했어요. 주소를 확인하거나 잠시 후 다시 시도해 주세요.",
  nothing_found: "페이지에서 업체 이름이나 주소를 찾지 못했어요.", too_little_text: "페이지에 글이 너무 적어 소개 글을 쓸 수 없어요.",
  rate_limited: "한 시간에 만들 수 있는 수를 넘었어요. 잠시 뒤에 다시 해 주세요.", not_configured: "Gemini 키가 서버에 설정되지 않았어요.", auth_failed: "Gemini 키가 거부됐어요.",
  timeout: "AI 응답이 오래 걸려 중단됐어요.", network: "AI에 연결하지 못했어요.", api_error: "AI 호출에 실패했어요.", bad_model_output: "AI가 형식에 맞지 않는 글을 보냈어요. 다시 시도해 주세요.",
  note_required: "검수 메모를 5자 이상 적어 주세요. (무엇을 확인했는지)", blocking_issues: "차단 항목이 남아 있어 승인할 수 없어요.", not_draft: "이미 승인되거나 반려된 글이에요.",
};
const errText = e => MSG[e] || "처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
async function fnError(error) { try { return (await error.context.json()).error; } catch (_) { return ""; } }
const STATUS = { draft: "초안", approved: "승인", rejected: "반려" };
const fmt = iso => { const d = new Date(iso); return isNaN(d) ? "" : `${d.getMonth() + 1}.${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const gate = t => { $("gate").hidden = false; $("app").hidden = true; $("gate").textContent = t; };

async function loadList(selectId) {
  const { data, error } = await sb.from("ai_blog_drafts").select("id,status,blocking,business,created_at").order("created_at", { ascending: false }).limit(100);
  const box = $("list"); box.replaceChildren();
  if (error) { $("list-empty").hidden = false; $("list-empty").textContent = "초안을 불러오지 못했어요. (supabase/062_ai_blog_drafts.sql 을 실행했는지 확인해 주세요)"; return; }
  const st = $("st").value, rows = (data || []).filter(r => !st || r.status === st);
  $("list-empty").hidden = rows.length > 0; $("list-empty").textContent = "초안이 아직 없어요.";
  for (const r of rows) box.append(el("button", { type: "button", "data-id": String(r.id), class: "dr-item" + (cur && cur.id === r.id ? " on" : ""), onclick: () => openDraft(r.id) },
    el("b", { text: (r.business && r.business.name) || "(이름 없음)" }), el("span", { class: "chip " + r.status, text: STATUS[r.status] || r.status }),
    r.blocking > 0 && r.status === "draft" ? el("span", { class: "chip block", text: "차단 " + r.blocking }) : null, el("small", { text: " " + fmt(r.created_at) })));
  if (selectId) openDraft(selectId);
}

async function openDraft(id) {
  const { data: r, error } = await sb.from("ai_blog_drafts").select("*").eq("id", id).maybeSingle();
  if (error || !r) { $("panel").replaceChildren(el("p", { class: "empty", text: "초안을 불러오지 못했어요." })); return; }
  cur = r; render(r);
  document.querySelectorAll(".dr-item").forEach(x => x.classList.toggle("on", x.dataset.id === String(id)));
}

function render(r) {
  const a = r.article || {}, b = r.business || {}, draft = r.status === "draft", p = $("panel"); p.replaceChildren();
  const msg = el("p", { class: "dr-msg", id: "e-msg", role: "status" });
  const note = el("textarea", { id: "e-note", rows: "2", maxlength: "1000", placeholder: "검수 메모 (5자 이상): 무엇을 확인했는지. 예: 홈페이지와 대조해 주소·전화 확인, 과장 표현 없음" });
  const review = action => async () => {
    msg.className = "dr-msg";
    const { error } = await sb.rpc("review_ai_blog_draft", { p_id: r.id, p_action: action, p_note: note.value });
    if (error) { msg.className = "dr-msg err"; msg.textContent = errText(String(error.message || "").trim()); return; }
    await openDraft(r.id); await loadList(); const m2 = $("e-msg"); if (m2) { m2.className = "dr-msg ok"; m2.textContent = action === "approve" ? "승인했어요. 공개하려면 내보내기 → 확인 → 배포가 더 필요해요." : "반려했어요."; }
  };
  const approve = el("button", { class: "btn ok", type: "button", id: "e-approve", text: "승인", onclick: review("approve") }), reject = el("button", { class: "btn", type: "button", id: "e-reject", text: "반려", onclick: review("reject") });
  const refresh = () => { const short = note.value.trim().length < 5; approve.disabled = !draft || r.blocking > 0 || short; reject.disabled = !draft || short; approve.title = r.blocking > 0 ? "차단 항목이 남아 있어요" : short ? "검수 메모를 5자 이상 적어 주세요" : ""; };
  note.addEventListener("input", refresh);
  const lint = r.lint || [];
  p.append(
    el("div", { class: "box-h" }, el("div", {}, el("span", { class: "chip " + r.status, text: STATUS[r.status] || r.status }), el("b", { text: " " + (b.name || "") + " · 블로그 초안 #" + r.id }))),
    el("div", { class: "dr-ro" }, el("div", { text: "업종 " + (a.category || "") + " · 지역 " + (b.region || "—") + " · 주소 " + (b.address || "—") + " · 전화 " + (b.phone || "—") }), el("div", { text: "읽은 주소: " + (r.url || "") }), el("div", { text: "슬러그 " + (a.slug || "") + " · 모델 " + (r.model || "—") })),
    el("h2", { text: "자동 검사" }),
    lint.length ? el("ul", { class: "dr-lint" }, ...lint.map(i => el("li", {}, el("span", { class: "chip " + (i.level === "block" ? "block" : "warn"), text: i.level === "block" ? "차단" : "확인" }), " " + i.msg))) : el("p", { class: "note", text: "자동 검사에서 걸린 항목이 없어요. 그래도 사람이 홈페이지와 사실을 꼭 대조하세요." }),
    el("h2", { text: a.title || "" }), el("p", { class: "note", text: a.description || "" }),
    ...(a.hero ? [el("h3", { text: "첫 화면" }), el("p", {}, el("b", { text: a.hero.headline })), el("p", { text: a.hero.lead })] : []),
    ...(a.about ? [el("h3", { text: "소개: " + a.about.heading }), ...a.about.paragraphs.map(t => el("p", { text: t }))] : []),
    ...((a.services || []).length ? [el("h3", { text: "서비스 안내" }), ...a.services.map(v => el("p", {}, el("b", { text: v.title + " " }), v.body))] : []),
    ...((a.faq || []).length ? [el("h3", { text: "자주 묻는 질문" }), ...a.faq.flatMap(f => [el("p", {}, el("b", { text: "Q. " + f.q })), el("p", { text: "A. " + f.a })])] : []),
    el("h2", { text: "블로그 글 " + (a.posts || []).length + "편" }),
    ...(a.posts || []).flatMap(x => [el("h3", { text: x.title }), el("p", { class: "note", text: x.description }), ...(x.sections || []).flatMap(s => [el("h4", { text: s.heading }), ...(s.paragraphs || []).map(t => el("p", { text: t }))]),
      ...(x.faq || []).flatMap(f => [el("p", {}, el("b", { text: "Q. " + f.q })), el("p", { text: "A. " + f.a })])]));
  if (draft) p.append(el("h2", { text: "검수" }), el("div", { class: "dr-f" }, el("label", { for: "e-note", text: "검수 메모" }), note), el("div", { class: "dr-act" }, approve, reject), msg);
  else p.append(el("div", { class: "dr-ro" }, el("div", { text: (STATUS[r.status] || r.status) + " · " + fmt(r.reviewed_at) }), el("div", { text: "검수 메모: " + (r.review_note || "—") })));
  refresh();
}

async function generate() {
  const msg = $("g-msg"), go = $("g-go"); msg.className = "dr-msg";
  const url = $("g-url").value.trim();
  if (url && !/^https?:\/\//i.test(url)) { msg.className = "dr-msg err"; msg.textContent = MSG.bad_url; return; }
  go.disabled = true; msg.textContent = "홈페이지를 읽고 AI가 글을 쓰는 중이에요. 최대 1분쯤 걸려요…";
  const v = id => $(id).value.trim(), place = { name: v("p-name"), url: v("p-url"), text: v("p-text"), phone: v("p-phone"), address: v("p-addr"), hours: v("p-hours"), kakao: v("p-kakao"), booking: v("p-book") };
  const body = {}; if (url) body.url = url; if (Object.values(place).some(Boolean)) body.place = place;
  const { data, error } = await sb.functions.invoke("ai-blog-generate", { body });
  go.disabled = false;
  if (error) { msg.className = "dr-msg err"; msg.textContent = errText(await fnError(error)); return; }
  msg.className = "dr-msg ok"; msg.textContent = "초안을 만들었어요. 아래에서 검수해 주세요."; await loadList(data && data.id);
}

const APPST = { pending: "확인 대기", approved: "승인·초안 생성됨", rejected: "반려" };
async function loadApps() {
  const box = $("apps"), { data, error } = await sb.from("ai_blog_applications").select("id,business_name,homepage_url,place_url,doc_path,status,created_at,reject_reason,doc_deleted_at").order("created_at", { ascending: false }).limit(50);
  box.replaceChildren();
  if (error) { box.append(el("p", { class: "note", text: "신청 목록을 불러오지 못했어요. (063 SQL 실행 여부를 확인해 주세요)" })); return; }
  if (!data.length) { box.append(el("p", { class: "note", text: "아직 신청이 없어요." })); return; }
  for (const a of data) {
    const link = (u, t) => u ? el("a", { href: u, target: "_blank", rel: "noopener noreferrer", text: t }) : null;
    const row = el("div", { class: "box", style: "margin:0 0 8px;padding:10px" }, el("b", { text: `${a.business_name} · ${APPST[a.status] || a.status} · ${fmt(a.created_at)}` }),
      el("div", { class: "note" }, "홈페이지: ", link(/^https?:\/\//i.test(a.homepage_url) ? a.homepage_url : "", a.homepage_url) || "없음", " · 플레이스: ", link(/^https:\/\//i.test(a.place_url) ? a.place_url : "", a.place_url) || "없음"));
    const docBtn = el("button", { class: "btn", type: "button", text: a.doc_deleted_at ? "서류 삭제됨" : "사업자등록증 열기", ...(a.doc_deleted_at ? { disabled: "" } : {}), onclick: async () => { const { data: s } = await sb.storage.from("business-docs").createSignedUrl(a.doc_path, 120); if (s && s.signedUrl) window.open(s.signedUrl, "_blank", "noopener"); else $("a-msg").textContent = "파일을 열지 못했어요."; } });
    row.append(el("div", { class: "dr-act" }, docBtn));
    if (a.status === "pending") {
      const act = el("div", { class: "dr-act" });
      act.append(el("button", { class: "btn", type: "button", text: "승인하고 블로그 만들기", onclick: () => approveApp(a, act) }), el("button", { class: "btn", type: "button", text: "반려", onclick: () => rejectApp(a) }));
      row.append(act);
    } else if (a.status === "rejected" && a.reject_reason) row.append(el("div", { class: "note", text: "사유: " + a.reject_reason }));
    box.append(row);
  }
}
async function purgeDocs() {
  const msg = $("a-msg"); msg.className = "dr-msg";
  const { data, error } = await sb.rpc("ai_blog_docs_due");
  if (error) { msg.className = "dr-msg err"; msg.textContent = "대상을 확인하지 못했어요."; return; }
  if (!data.length) { msg.textContent = "삭제할 서류가 없어요. (승인·반려 후 6개월이 지난 것만 대상이에요)"; return; }
  if (!confirm(`처리 후 6개월이 지난 사업자등록증 ${data.length}건을 삭제할까요? 되돌릴 수 없어요.`)) return;
  const rm = await sb.storage.from("business-docs").remove(data.map(r => r.doc_path));
  if (rm.error) { msg.className = "dr-msg err"; msg.textContent = "파일을 삭제하지 못했어요."; return; }
  const ok = await sb.rpc("ai_blog_docs_mark_deleted", { p_ids: data.map(r => r.id) });
  msg.className = ok.error ? "dr-msg err" : "dr-msg ok"; msg.textContent = ok.error ? "파일은 삭제했지만 기록하지 못했어요." : `${data.length}건을 삭제했어요.`; await loadApps();
}
async function approveApp(a, act) {
  const msg = $("a-msg"); if (!confirm(`"${a.business_name}" 신청을 승인하고 블로그 초안을 만들까요? 신청자에게 쪽지가 갑니다.`)) return;
  act.querySelectorAll("button").forEach(b => { b.disabled = true; }); msg.className = "dr-msg"; msg.textContent = "홈페이지를 읽고 AI가 글을 쓰는 중이에요. 최대 1분쯤 걸려요…";
  const { data, error } = await sb.functions.invoke("ai-blog-generate", { body: { application_id: a.id } });
  if (error) { const c = await fnError(error); msg.className = "dr-msg err"; msg.textContent = (c === "need_source" ? "홈페이지가 없는 신청이에요. 아래 '직접 만들기'에 플레이스 정보를 넣어 만든 뒤, 이 신청은 반려하지 말고 운영자에게 문의(개발자)해 주세요. " : "") + errText(c); act.querySelectorAll("button").forEach(b => { b.disabled = false; }); return; }
  msg.className = "dr-msg ok"; msg.textContent = data && data.notified ? "초안을 만들고 신청자에게 쪽지를 보냈어요. 아래에서 검수해 주세요." : "초안은 만들었지만 쪽지 발송에 실패했어요. 쪽지를 직접 보내 주세요.";
  await loadApps(); await loadList(data && data.id);
}
async function rejectApp(a) {
  const r = prompt("반려 사유를 5자 이상 적어 주세요. (신청자에게 쪽지로 전달돼요)"); if (r == null) return;
  const { data, error } = await sb.rpc("reject_ai_blog_application", { p_id: a.id, p_reason: r });
  const msg = $("a-msg"); if (error || !data || !data.ok) { msg.className = "dr-msg err"; msg.textContent = data && data.error === "bad_reason" ? "사유를 5자 이상 적어 주세요." : "처리하지 못했어요."; return; }
  msg.className = "dr-msg ok"; msg.textContent = "반려하고 쪽지를 보냈어요."; await loadApps();
}

async function init() {
  if (!sb) return gate("서버 연결 키가 설정되지 않았습니다.");
  const { data } = await sb.auth.getSession(), u = data.session && data.session.user;
  if (!u) return location.replace("admin-login.html");
  const { data: p } = await sb.from("profiles").select("nickname,role").eq("id", u.id).maybeSingle();
  if (!p || p.role !== "admin") return gate("관리자만 볼 수 있는 페이지예요.");
  $("gate").hidden = true; $("app").hidden = false;
  $("me-name").textContent = p.nickname || u.email.split("@")[0]; $("me-mail").textContent = u.email;
  $("g-go").addEventListener("click", generate); $("g-url").addEventListener("keydown", e => { if (e.key === "Enter") generate(); });
  $("st").addEventListener("change", () => loadList());
  $("a-purge").addEventListener("click", purgeDocs); await loadApps(); await loadList();
}
init();
