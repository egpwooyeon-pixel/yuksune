// 우리들 마크 달기: 내 마크 링크 코드(ref)를 받아 복사용 코드를 만들어 줘요 (52 SQL). 승인된 인플루언서(와 운영자)만.
const $ = id => document.getElementById(id);
const gate = t => { const g = $("mk-gate"); g.hidden = !t; g.innerHTML = t || ""; };
(async function () {
  if (!window.sbReady) return gate("서버 연결 키가 설정되지 않았어요.");
  const { data: s } = await sb.auth.getSession();
  if (!(s.session && s.session.user)) return gate('로그인이 필요해요. <a href="login.html?next=mark.html">로그인하러 가기 →</a>');
  const { data, error } = await sb.rpc("get_my_mark");
  if (error) return gate("마크 정보를 불러오지 못했어요. (52 SQL 실행 여부를 확인해 주세요)");
  if (data && data.error === "not_influencer") return gate('인플루언서로 등록된 회원만 쓸 수 있어요. 마이페이지에서 블로그나 인스타그램 주소를 등록하면 바로 인플루언서로 등록돼요. <a href="mypage.html">마이페이지로 →</a>');
  if (!data || data.error || !data.ref) return gate("마크 정보를 불러오지 못했어요.");
  const base = location.origin, link = `${base}/campaigns.html?m=${data.ref}`;
  const code = f => `<a href="${link}" target="_blank" rel="noopener"><img src="${base}/assets/${f}" alt="우리들체험단" width="160" height="50" style="border:0"></a>`;
  $("code-light").value = code("mark-light.png"); $("code-dark").value = code("mark-dark.png");
  $("mk-state").innerHTML = data.visits > 0
    ? `✓ 내 마크로 들어온 방문 <b>${Number(data.visits).toLocaleString("ko-KR")}회</b>${data.bonus ? " · 첫 방문 경험치 +50점이 쌓였어요." : ""}`
    : "아직 마크로 들어온 방문이 없어요. 마크를 달고 나면 방문이 생길 때 경험치 +50점이 쌓여요.";
  $("mk-body").hidden = false;
  document.querySelectorAll(".mk-copy").forEach(b => b.onclick = async () => {
    const t = $(b.dataset.for); const o = b.textContent;
    try { await navigator.clipboard.writeText(t.value); b.textContent = "복사됐어요 ✓"; } catch (_) { t.select(); b.textContent = "Ctrl+C 로 복사해 주세요"; }
    setTimeout(() => { b.textContent = o; }, 1800);
  });
})();
