// 로그인 상태 관리 + 헤더 표시 (모든 페이지 공통)
(function () {
  const cfg = window.WOORI || {};
  window.sbReady = !!(cfg.SUPABASE_ANON_KEY && window.supabase);
  window.sb = window.sbReady ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  if (!window.sb) return;

  const util = document.getElementById("util");
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

  sb.auth.getSession().then(async ({ data }) => {
    const user = data.session && data.session.user;
    window.currentUser = user || null;
    if (user) {   // 메뉴 노출: 'AI 리뷰 원고'·'광고' = 승인된 인플루언서(+운영자), '결제기반 AI 마케팅' = 광고주·대행사(+운영자). 실제 접근 제한은 서버가 따로 확인함
      let { data: p, error: pe } = await sb.from("profiles").select("role,community,business_status").eq("id", user.id).maybeSingle();
      if (pe) ({ data: p } = await sb.from("profiles").select("role,community").eq("id", user.id).maybeSingle());
      const admin = !!p && p.role === "admin", comm = p && p.community, kind = user.user_metadata && user.user_metadata.kind;
      const infl = admin || comm === "influencer";
      const adv = admin || (p && p.business_status === "approved") || comm === "agency" || (kind === "business" && comm !== "influencer");
      const rd = document.getElementById("gnb-rd");
      if (rd && infl) { rd.hidden = false; document.querySelectorAll(".rd-link").forEach(x => { x.hidden = false; }); }
      if (infl) document.querySelectorAll(".infl-link").forEach(x => { x.hidden = false; });
      if (adv) document.querySelectorAll(".pay-link").forEach(x => { x.hidden = false; });
    }
    if (!user || !util) return;
    const nick = (user.user_metadata && user.user_metadata.nickname) || user.email.split("@")[0];
    util.innerHTML = `<span><b>${esc(nick)}</b>님</span><i></i><a href="mypage.html">마이페이지</a><i></i><a href="my.html">내 체험단</a><i></i><a href="#" id="logout">로그아웃</a>`;
    document.getElementById("logout").onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location.reload(); };
  });
})();
