// AI읽는 블로그제작 신청 (회원용). 사업자등록증은 비공개 저장소(business-docs, 본인 폴더)에 올리고, 신청 내용은 apply_ai_blog 함수로 저장해요.
// 모든 값은 textContent 로만 화면에 넣어요. 서버(063 SQL)가 아직 준비되지 않았으면 "접수 준비 중"만 보여 주고 파일은 올리지 않아요.
(function () {
  const box = document.getElementById("ap-box"), cfg = window.WOORI || {};
  const sb = cfg.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const el = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e[k] = v; else e.setAttribute(k, v); } e.append(...kids.filter(x => x != null)); return e; };
  const card = (title, ...lines) => el("div", { class: "ab-card" }, el("b", { text: title }), ...lines.map(t => typeof t === "string" ? el("p", { text: t }) : t));
  const show = (...nodes) => box.replaceChildren(...nodes);
  const MSG = { login_required: "로그인이 필요해요.", bad_name: "업체명을 1~60자로 적어 주세요.", need_url: "홈페이지 주소나 네이버 플레이스 주소 중 하나는 꼭 넣어 주세요.", bad_url: "주소 형식이 맞지 않아요. 홈페이지는 https:// 로, 플레이스는 map.naver.com·place.naver.com·naver.me 주소로 넣어 주세요.", bad_doc: "파일을 올리지 못했어요. 다시 시도해 주세요.", already_pending: "이미 확인 중인 신청이 있어요." };
  const PLACE = /^https:\/\/(m\.place|place|map|m\.map|pcmap)\.naver\.com\/\S*$|^https:\/\/naver\.me\/[A-Za-z0-9]+$/;
  const OKTYPE = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

  async function init() {
    if (!sb) return show(card("신청 접수를 준비하고 있어요", "접수가 시작되면 이 자리에서 바로 신청할 수 있어요."));
    const { data } = await sb.auth.getSession(), user = data.session && data.session.user;
    if (!user) return show(card("로그인 후 신청할 수 있어요", "회원만 신청할 수 있어요.", el("p", {}, el("a", { class: "ab-btn", href: "login.html", text: "로그인하러 가기" }))));
    const { data: rows, error } = await sb.from("ai_blog_applications").select("id,business_name,status,reject_reason,created_at").order("created_at", { ascending: false }).limit(1);
    if (error) return show(card("신청 접수를 준비하고 있어요", "접수가 시작되면 이 자리에서 바로 신청할 수 있어요."));   // 서버 준비 전
    const last = rows && rows[0];
    if (last && last.status === "pending") return show(card("신청을 확인하고 있어요", `"${last.business_name}" 신청을 운영자가 확인하고 있어요. 승인되면 쪽지로 알려 드려요.`));
    if (last && last.status === "approved") return show(card("승인되어 초안이 만들어졌어요", `"${last.business_name}" 신청이 승인되었어요. 운영자가 초안을 확인한 뒤 공개하고, 쪽지로 알려 드려요.`, el("p", {}, el("a", { href: "messages.html", text: "쪽지함 보기" }))));
    const notes = last && last.status === "rejected" ? [card("이전 신청이 승인되지 않았어요", "사유: " + (last.reject_reason || "쪽지를 확인해 주세요."), "내용을 고쳐 다시 신청할 수 있어요.")] : [];
    show(...notes, form(user));
  }

  function form(user) {
    const name = el("input", { type: "text", id: "f-name", maxlength: "60", autocomplete: "organization" }), home = el("input", { type: "url", id: "f-home", maxlength: "290", placeholder: "https://" }),
      place = el("input", { type: "url", id: "f-place", maxlength: "290", placeholder: "https://map.naver.com/… 또는 https://naver.me/…" }),
      file = el("input", { type: "file", id: "f-doc", accept: "image/jpeg,image/png,image/webp,application/pdf" }),
      ag = el("input", { type: "checkbox", id: "f-ag" }), msg = el("p", { class: "ab-msg", role: "status" }), go = el("button", { class: "ab-btn", type: "submit", text: "신청하기" });
    const f = el("form", { class: "ab-form", novalidate: "" },
      el("label", { for: "f-name", text: "업체명 *" }), name,
      el("label", { for: "f-home" }, "업체 홈페이지 주소 ", el("span", { class: "h", text: "(없으면 비워 두세요)" })), home,
      el("label", { for: "f-place" }, "네이버 플레이스 주소 ", el("span", { class: "h", text: "(없으면 비워 두세요. 둘 중 하나는 꼭 넣어 주세요)" })), place,
      el("label", { for: "f-doc" }, "사업자등록증 * ", el("span", { class: "h", text: "(jpg·png·webp·pdf, 5MB 이하)" })), file,
      el("label", { class: "ag" }, ag, el("span", { text: "사업자등록증은 업체 확인 목적으로만 쓰이며, 비공개 저장소에 보관되어 운영자만 볼 수 있으며, 승인·반려 처리 후 6개월이 지나면 삭제합니다. 제출 내용이 사실임을 확인합니다. (대표자명·주소 등 개인정보가 들어 있으니, 확인에 필요하지 않은 부분은 가려서 올려도 됩니다.)" })), msg, go);
    const fail = t => { msg.className = "ab-msg err"; msg.textContent = t; };
    f.addEventListener("submit", async e => {
      e.preventDefault(); msg.className = "ab-msg"; msg.textContent = "";
      const n = name.value.trim(), h = home.value.trim(), p = place.value.trim(), d = file.files[0];
      if (!n) return fail(MSG.bad_name); if (!h && !p) return fail(MSG.need_url);
      if (h && !/^https?:\/\/\S{4,}$/i.test(h)) return fail(MSG.bad_url); if (p && !PLACE.test(p)) return fail(MSG.bad_url);
      if (!d) return fail("사업자등록증 파일을 올려 주세요."); const ext = OKTYPE[d.type]; if (!ext) return fail("jpg·png·webp·pdf 파일만 올릴 수 있어요."); if (d.size > 5 * 1024 * 1024) return fail("파일은 5MB 이하만 올릴 수 있어요.");
      if (!ag.checked) return fail("안내에 동의해 주세요.");
      go.disabled = true; msg.textContent = "올리는 중이에요…";
      const path = `${user.id}/aiblog-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await sb.storage.from("business-docs").upload(path, d, { contentType: d.type });
      if (up.error) { go.disabled = false; return fail("파일을 올리지 못했어요. 잠시 후 다시 시도해 주세요."); }
      const { data, error } = await sb.rpc("apply_ai_blog", { p_name: n, p_homepage: h, p_place: p, p_doc_path: path });
      if (error || !data || !data.ok) { go.disabled = false; return fail(MSG[data && data.error] || "신청하지 못했어요. 잠시 후 다시 시도해 주세요."); }
      show(card("신청이 접수되었어요", "운영자가 사업자등록증과 홈페이지(또는 플레이스)를 확인한 뒤 결과를 쪽지로 알려 드려요."));
    });
    return f;
  }
  init();
})();
