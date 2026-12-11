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
    { // 우리들 마크로 들어온 방문이면(?m=코드) 방문 수를 올림 — 세션당 한 번, 실패해도 화면에는 영향 없음 (52 SQL)
      const mk = new URLSearchParams(location.search).get("m");
      if (/^[a-z0-9]{8}$/.test(mk || "")) { let seen = false; try { seen = sessionStorage.getItem("mk_" + mk) === "1"; sessionStorage.setItem("mk_" + mk, "1"); } catch (_) { }
        if (!seen) Promise.resolve(sb.rpc("mark_visit", { p_ref: mk })).catch(() => {}); }
    }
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
    util.innerHTML = `<span><b>${esc(nick)}</b>님</span><i></i><a href="messages.html" class="msg-link" id="hd-msg" title="쪽지함">쪽지<b class="msg-cnt" hidden></b></a><i></i><a href="mypage.html">마이페이지</a><i></i><a href="my.html">내 체험단</a><i></i><a href="#" id="logout">로그아웃</a>`;
    // 안 읽은 쪽지 수: 헤더 '쪽지' 옆 숫자 + 새 쪽지가 늘면 알림(토스트). 쪽지 기능 DB(058)가 없거나 실패하면 조용히 넘어감
    const msgPoll = async () => {
      try {
        const r = await sb.from("admin_messages").select("id", { count: "exact", head: true }).is("read_at", null);
        if (!r || r.error) return;
        const n = r.count || 0, b = document.querySelector("#hd-msg .msg-cnt");
        if (b) { b.hidden = !n; b.textContent = n > 99 ? "99+" : String(n); }
        let seen = 0; try { seen = Number(sessionStorage.getItem("msg-seen") || 0); } catch (_) {}
        if (n > seen && !/messages\.html/.test(location.pathname)) msgToast(n);
        try { sessionStorage.setItem("msg-seen", String(n)); } catch (_) {}
      } catch (_) {}
    };
    function msgToast(n) {
      const old = document.getElementById("msg-toast"); if (old) old.remove();
      const t = document.createElement("a"); t.id = "msg-toast"; t.href = "messages.html"; t.setAttribute("role", "status");
      t.innerHTML = '<span class="mt-ic" aria-hidden="true">✉</span><span><b>새 쪽지가 도착했어요</b><small>안 읽은 쪽지 ' + n + '개 · 눌러서 쪽지함 열기</small></span><button type="button" class="mt-x" aria-label="닫기">✕</button>';
      t.querySelector(".mt-x").onclick = e => { e.preventDefault(); e.stopPropagation(); t.remove(); };
      document.body.appendChild(t); setTimeout(() => { if (t.isConnected) t.classList.add("out"); }, 7000); setTimeout(() => t.remove(), 7600);
    }
    window.refreshMsgBadge = msgPoll; msgPoll(); setInterval(msgPoll, 60000);
    document.getElementById("logout").onclick = async e => { e.preventDefault(); await sb.auth.signOut(); location.reload(); };
  });
})();
