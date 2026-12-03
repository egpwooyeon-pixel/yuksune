// 모든 페이지 공통: 헤더/푸터 + 전체메뉴 동작
const PAGE = document.body.dataset.page || "";  // 현재 메뉴 강조용
document.getElementById("header-slot").outerHTML = `<!-- 1. 헤더 -->
<header class="site-header" id="site-header">
  <div class="wrap header-top">
    <a class="logo" href="index.html">우리들<b>체험단</b></a>
    <form class="search" role="search">
      <input type="search" placeholder="원하시는 캠페인을 검색해주세요!" aria-label="검색">
      <button type="submit" aria-label="검색"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="9" cy="9" r="6.5"/><path d="M14 14l4 4"/></svg></button>
    </form>
    <nav class="util" id="util"><a href="login.html">로그인</a><i></i><a href="login.html?mode=signup">회원가입</a></nav>
  </div>
  <div class="gnb-area">
    <nav class="gnb wrap" aria-label="주요 메뉴">
      <button class="burger" id="burger" aria-label="전체 메뉴" aria-expanded="false"><svg width="14" height="12" viewBox="0 0 14 12" stroke="currentColor" stroke-width="1.3"><path d="M0 1h14M0 6h9M0 11h14"/></svg></button>
      <div class="gnb-dd"><a href="campaigns.html" data-key="campaigns">체험단모집</a><ul class="dd"><li><a href="campaigns.html?type=블로그">블로그체험단</a></li><li><a href="campaigns.html?type=인스타">인스타그램체험단</a></li><li><a href="campaigns.html?type=유튜브">유튜브체험단</a></li><li><a href="campaigns.html?type=구매평">구매평체험단</a></li></ul></div>
      <a href="pay-ai.html" data-key="pay-ai" class="pay-link" hidden>결제기반 AI 마케팅</a>
      <a href="board.html?b=ads" data-key="ads" class="infl-link ad-tab" hidden>광고 <em class="ad-badge">AD</em></a>
      <a href="place.html" data-key="place">플레이스 무료 진단<em class="wip">개발중</em></a>
      <a href="rank.html" data-key="rank">내 플레이스 순위확인하기<em class="wip">개발중</em></a>
      <a href="review-draft.html" data-key="review-draft" id="gnb-rd" hidden>AI 리뷰 원고</a>
      <div class="gnb-dd sepwrap"><a href="board.html?b=place" class="sep" data-key="community">커뮤니티</a><ul class="dd"><li><a href="board.html?b=notice">공지사항</a></li><li><a href="board.html?b=place">플레이스 사장님 커뮤니티</a></li><li><a href="board.html?b=ecom">E-커머스 사장님 커뮤니티</a></li><li><a href="board.html?b=influencer">인플루언서 커뮤니티</a></li><li><a href="board.html?b=agency">대행사 커뮤니티</a></li><li><a href="board.html?b=review">체험단 후기·노하우</a></li></ul></div>
    </nav>
    <div class="mega wrap" id="mega"><div class="mega-in">
      <div class="mgrid"><div class="mcol on"><a class="mh" href="campaigns.html">체험단모집</a><ul><li><a href="campaigns.html?type=블로그">블로그체험단</a></li><li><a href="campaigns.html?type=인스타">인스타그램체험단</a></li><li><a href="campaigns.html?type=유튜브">유튜브체험단</a></li><li><a href="campaigns.html?type=구매평">구매평체험단</a></li></ul></div><div class="mcol infl-link" hidden><a class="mh" href="board.html?b=ads">광고</a><ul><li><a href="board.html?b=ads">광고·협찬 소식</a></li></ul></div><div class="mcol pay-link" hidden><a class="mh" href="pay-ai.html">결제기반 AI 마케팅</a><ul><li><a href="pay-ai.html">상담 신청</a></li></ul></div><div class="mcol"><a class="mh" href="place.html">플레이스 분석</a><ul><li><a href="place.html">플레이스 무료 진단<em class="wip">개발중</em></a></li><li><a href="rank.html">내 플레이스 순위확인하기<em class="wip">개발중</em></a></li></ul></div><div class="mcol"><a class="mh" href="review-draft.html">AI 리뷰 원고</a><ul><li class="rd-link" hidden><a href="review-draft.html">사진으로 블로그 원고 만들기</a></li></ul></div><div class="mcol"><a class="mh" href="board.html?b=place">커뮤니티</a><ul><li><a href="board.html?b=notice">공지사항</a></li><li><a href="board.html?b=place">플레이스 사장님 커뮤니티</a></li><li><a href="board.html?b=ecom">E-커머스 사장님 커뮤니티</a></li><li><a href="board.html?b=influencer">인플루언서 커뮤니티</a></li><li><a href="board.html?b=agency">대행사 커뮤니티</a></li><li><a href="board.html?b=review">체험단 후기·노하우</a></li></ul></div></div>
      <button class="mclose" id="mclose" aria-label="메뉴 닫기"><svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1 7l5-5 5 5"/></svg></button>
    </div></div>
  </div>
</header>`;
document.getElementById("footer-slot").outerHTML = `<footer class="site-footer">
  <div class="wrap">
    <p><b>우리들 체험단</b> · 체험단과 광고주를 잇는 마케팅 커뮤니티</p>
    <p class="foot-links"><a href="privacy.html"><b>개인정보처리방침</b></a><i></i><a href="terms.html">이용약관</a></p>
    <p class="muted" id="foot-co"></p>
    <p class="muted">© 2026 우리들 체험단. All rights reserved.</p>
  </div>
</footer>`;

// 현재 페이지 메뉴 강조
document.querySelectorAll(".gnb a[data-key]").forEach(a => a.classList.toggle("on", a.dataset.key === PAGE));
// 현재 게시판/체험단 종류 메뉴 강조
document.querySelectorAll(".mcol li a").forEach(a => { const u = new URL(a.href, location.href); if (u.pathname === location.pathname && u.search && u.search === location.search) a.classList.add("cur"); });

const area = document.querySelector(".gnb-area"), burger = document.getElementById("burger");
let pinned = false;
const setOpen = v => { area.classList.toggle("open", v); burger.setAttribute("aria-expanded", v); };
burger.addEventListener("click", () => { pinned = !pinned; setOpen(pinned); });
document.getElementById("mclose").addEventListener("click", () => { pinned = false; setOpen(false); });
burger.addEventListener("mouseenter", () => setOpen(true));
area.addEventListener("mouseleave", () => { if (!pinned) setOpen(false); });
document.querySelectorAll(".mcol").forEach(c => c.addEventListener("mouseenter", () => {
  document.querySelectorAll(".mcol").forEach(x => x.classList.remove("on")); c.classList.add("on");
}));

// 상단 검색창: 체험단 검색 결과 페이지로 이동
const topSearch = document.querySelector(".search");
if (topSearch) topSearch.addEventListener("submit", e => {
  e.preventDefault();
  const q = topSearch.querySelector("input").value.trim();
  location.href = "campaigns.html" + (q ? "?q=" + encodeURIComponent(q) : "");
});

// 하단 운영자 정보 (config.js 의 COMPANY 가 채워져 있을 때만 표시)
(function () {
  const co = (window.WOORI && window.WOORI.COMPANY) || {}, el = document.getElementById("foot-co");
  if (!el) return;
  const parts = [co.name, co.ceo && "대표 " + co.ceo, co.bizNo && "사업자등록번호 " + co.bizNo, co.address, co.email, co.phone].filter(Boolean);
  el.textContent = parts.join(" · ");
})();

// 검색용 제목·설명: 관리자 'SEO 설정'에 저장된 값이 있으면 이 페이지의 기본값을 바꿔 적용 (44 SQL).
// 주의: 화면을 그린 뒤 바꾸므로 검색 로봇이 이 변경을 읽는지는 보장되지 않아요. 그래서 각 페이지 파일에도 기본 제목·설명이 직접 들어 있어요.
(function () {
  const cfg = window.WOORI || {}, page = (location.pathname.split("/").pop() || "").replace(/\.html$/, "");
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY || !/^[a-z0-9-]{1,40}$/.test(page) || ["index", "campaign", "admin"].includes(page)) return;
  fetch(`${cfg.SUPABASE_URL}/rest/v1/seo_settings?page=eq.${page}&select=title,description,og_image`, { headers: { apikey: cfg.SUPABASE_ANON_KEY } })
    .then(r => (r.ok ? r.json() : [])).then(rows => {
      const s = rows && rows[0]; if (!s) return;
      const meta = (sel, attr, key, val) => { let m = document.head.querySelector(sel); if (!m) { m = document.createElement("meta"); m.setAttribute(attr, key); document.head.append(m); } m.setAttribute("content", val); };
      if (s.title) { document.title = s.title; meta('meta[property="og:title"]', "property", "og:title", s.title); }
      if (s.description) { meta('meta[name="description"]', "name", "description", s.description); meta('meta[property="og:description"]', "property", "og:description", s.description); }
      if (s.og_image && /^https:\/\//.test(s.og_image)) meta('meta[property="og:image"]', "property", "og:image", s.og_image);
    }).catch(() => { /* 실패해도 기본 제목·설명이 그대로 */ });
})();
