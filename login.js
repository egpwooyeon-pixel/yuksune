let mode = new URLSearchParams(location.search).get("mode") === "signup" ? "signup" : "login";
const $ = id => document.getElementById(id), form = $("form"), msg = $("msg");

function setMode(m) {
  mode = m;
  $("tab-login").classList.toggle("on", m === "login");
  $("tab-signup").classList.toggle("on", m === "signup");
  $("nick-row").hidden = m !== "signup"; $("kind-row").hidden = m !== "signup";
  $("agree-row").hidden = m !== "signup"; form.agree.required = m === "signup";
  form.nickname.required = m === "signup";
  form.password.autocomplete = m === "signup" ? "new-password" : "current-password";
  $("pw2-row").hidden = m !== "signup"; form.password2.required = m === "signup"; form.password2.value = ""; $("pw-hint").textContent = "";
  $("submit").textContent = m === "signup" ? "가입하기" : "로그인";
  msg.textContent = "";
}
const KIND_HINT = {
  business: "가입 후 사업자등록번호와 대표자 이름만 입력하면 바로 광고주로 체험단을 등록할 수 있어요.",
  influencer: "가입 후 인플루언서 커뮤니티 가입을 신청하면 운영자가 확인해 열어 드려요.",
  agency: "가입 후 사업자등록증을 제출하면 운영자가 확인해 24시간 이내에 승인해 드려요.",
};
document.querySelectorAll('input[name="kind"]').forEach(r => r.onchange = () => { $("kind-hint").textContent = KIND_HINT[r.value]; });
// 가입 유형에 맞는 다음 단계 안내 (이미 마친 단계는 건너뜀). 가입 유형은 화면 안내용이고, 실제 권한은 운영자 승인이 정해요.
async function kindTarget() {
  const { data } = await sb.auth.getSession(); const u = data.session && data.session.user, kind = u && u.user_metadata && u.user_metadata.kind;
  if (!kind) return null;
  let { data: p, error } = await sb.from("profiles").select("role,business_status,community,community_req").eq("id", u.id).maybeSingle();
  if (error) ({ data: p } = await sb.from("profiles").select("role,business_status").eq("id", u.id).maybeSingle());
  if (!p || p.role === "admin") return null;
  if (kind === "business" && p.business_status === "none") return "biz.html";
  if (kind === "influencer" && !p.community && p.community_req !== "influencer") return "board.html?b=influencer";
  if (kind === "agency" && !p.community && p.community_req !== "agency") return "board.html?b=agency";
  return null;
}
// 비밀번호 확인: 입력하는 동안 같은지 바로 알려 줌
const checkPw = () => { const h = $("pw-hint"), a = form.password.value, b = form.password2.value; if (!b) { h.textContent = ""; return; } const ok = a === b; h.textContent = ok ? "✓ 비밀번호가 같아요." : "비밀번호가 서로 달라요."; h.style.color = ok ? "#0c8f66" : "#d63a3a"; };
form.password.addEventListener("input", checkPw); form.password2.addEventListener("input", checkPw);
// Google로 계속하기: Supabase 기본 Google 로그인. 비밀값은 Supabase 대시보드에만 있고 이 파일에는 없어요.
// 돌아오면 아래에서 로그인 상태를 확인해 원래 보던 화면(next)으로 보냄
$("google-btn").onclick = async () => {
  const m = $("sns-msg"), b = $("google-btn"); m.hidden = true;
  if (!window.sbReady) { m.hidden = false; m.textContent = "서버 연결 키가 설정되지 않았어요."; return; }
  b.disabled = true;
  try { sessionStorage.setItem("g_oauth", "1"); } catch (e) { }
  const nx = new URLSearchParams(location.search).get("next") || "";
  const redirectTo = location.origin + location.pathname + (/^[a-z]+\.html(\?[\w=&%.-]*)?$/.test(nx) ? "?next=" + encodeURIComponent(nx) : "");
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
  if (error) { m.hidden = false; m.textContent = /provider is not enabled|Unsupported provider/i.test(error.message || "") ? "Google 로그인은 아직 준비 중이에요. 이메일로 로그인해 주세요." : "Google 로그인을 시작하지 못했어요. 잠시 후 다시 시도해 주세요."; b.disabled = false; }
};
(async () => {   // Google에서 돌아온 경우: 로그인 되어 있으면 원래 화면으로
  let flag = ""; try { flag = sessionStorage.getItem("g_oauth") || ""; } catch (e) { }
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ""));
  const m = $("sns-msg");
  if (h.get("error_description") || q.get("error_description")) { try { sessionStorage.removeItem("g_oauth"); } catch (e) { } m.hidden = false; m.textContent = "Google 로그인을 마치지 못했어요. 다시 시도하거나 이메일로 로그인해 주세요."; return; }
  if (!flag || !window.sbReady) return;
  for (let i = 0; i < 20; i++) {   // 주소의 로그인 정보를 처리하는 시간을 잠시 기다림
    const { data } = await sb.auth.getSession();
    if (data.session) {
      try { sessionStorage.removeItem("g_oauth"); } catch (e) { }
      const to = nextParam(); location.href = to || ((await kindTarget()) || "index.html"); return;
    }
    await new Promise(r => setTimeout(r, 250));
  }
  try { sessionStorage.removeItem("g_oauth"); } catch (e) { }
})();
// 네이버로 계속하기: 공식 OAuth (서버에서 검증). 로그인 후 원래 보던 화면(next)으로 돌아옴
const nextParam = () => { const n = new URLSearchParams(location.search).get("next") || ""; return /^[a-z]+\.html(\?[\w=&%.-]*)?$/.test(n) ? n : ""; };
$("naver-btn").onclick = async () => {
  const m = $("sns-msg"), b = $("naver-btn"); m.hidden = true; b.disabled = true;
  try { await naverStart("login", nextParam()); }
  catch (e) { m.hidden = false; m.textContent = e.message; b.disabled = false; }
};
(async () => {   // 네이버에서 돌아온 경우
  const q = new URLSearchParams(location.search), m = $("sns-msg");
  if (q.get("naver_error")) { m.hidden = false; m.textContent = naverErr(q.get("naver_error")); history.replaceState(null, "", location.pathname + (nextParam() ? "?next=" + encodeURIComponent(nextParam()) : "")); return; }
  if (!q.get("naver_state") || !window.sbReady) return;
  try { const to = await naverFinish(); if (to) location.href = to; }
  catch (e) { m.hidden = false; m.textContent = e.message; }
})();
$("tab-login").onclick = () => setMode("login");
$("tab-signup").onclick = () => setMode("signup");
setMode(mode);
if (!window.sbReady) $("no-key").hidden = false;

// Supabase 영문 오류 → 한글
const KO = [
  ["Invalid login credentials", "이메일 또는 비밀번호가 맞지 않습니다."],
  ["User already registered", "이미 가입된 이메일입니다."],
  ["Password should be at least", "비밀번호는 8자 이상이어야 합니다."],
  ["Email not confirmed", "이메일 인증이 필요합니다. 메일함을 확인해 주세요."],
  ["For security purposes", "보안을 위해 1분 뒤에 다시 시도해 주세요. 이미 가입 요청을 보냈다면 '로그인' 탭에서 로그인해 보세요."],
  ["rate limit", "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."],
];
const ko = e => (KO.find(([k]) => (e.message || "").includes(k)) || [0, e.message])[1];

form.onsubmit = async e => {
  e.preventDefault();
  if (!window.sbReady) { msg.textContent = "서버 연결 키가 설정되지 않았습니다."; return; }
  const btn = $("submit"); btn.disabled = true; msg.textContent = "";
  const email = form.email.value.trim(), password = form.password.value;
  try {
    if (mode === "signup") {
      if (form.password2.value !== password) throw new Error("비밀번호가 서로 달라요. 다시 확인해 주세요.");
      const nickname = form.nickname.value.trim();
      if (nickname.length < 2) throw new Error("닉네임은 2자 이상 입력해 주세요.");
      const kind = form.kind.value;
      if (!["business", "influencer", "agency"].includes(kind)) throw new Error("가입 유형(개인사업자·인플루언서·대행사)을 선택해 주세요.");
      const options = { data: { nickname, kind } };
      // 인증 후 돌아올 주소 (인터넷 주소로 접속 중일 때만. Supabase 'Redirect URLs'에 등록된 주소여야 적용됨)
      if (location.protocol.startsWith("http")) options.emailRedirectTo = location.origin + location.pathname;
      const { data, error } = await sb.auth.signUp({ email, password, options });
      if (error) throw error;
      if (!data.session) { showSent(email); return; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    const next = new URLSearchParams(location.search).get("next") || "";
    location.href = /^[a-z]+\.html(\?[\w=&%.-]*)?$/.test(next) ? next : ((await kindTarget()) || "index.html");
  } catch (err) {
    msg.style.color = ""; msg.textContent = ko(err); btn.disabled = false;
  }
};

// 인증 메일 안내 화면
function showSent(email) {
  form.hidden = true; $("foot-note").hidden = true; document.querySelector(".tabs").hidden = true;
  $("sent-email").textContent = email; $("sent").hidden = false;
  $("goto-login").onclick = () => { location.href = "login.html"; };
  $("resend").onclick = async () => {
    const out = $("resend-msg"), b = $("resend"); b.disabled = true; out.style.color = ""; out.textContent = "";
    const { error } = await sb.auth.resend({ type: "signup", email });
    if (error) { out.textContent = ko(error); b.disabled = false; return; }
    out.style.color = "#2db27a"; out.textContent = "인증 메일을 다시 보냈어요.";
    setTimeout(() => { b.disabled = false; }, 60000);  // 서버 제한(약 1분)에 맞춤
  };
}
