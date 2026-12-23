(function () {
  const $ = id => document.getElementById(id);
  const W = window.WOORI || {};

  // ── 업종별 AI 추천 시뮬레이션 (업체명은 가상의 예시) ──
  const SIM = [
    ["강남·서초 쪽 야간 하수구 막힘이랑 누수 탐지 바가지 없고 확실한 업체 추천해줘",
     "투명한 정찰제와 공식 장비 보유가 확인된 [OO종합설비]를 추천합니다. 내시경 배관 진단, 야간 긴급출동, 작업 후 1년 무상 A/S 정책이 공식 홈페이지와 보도 자료를 통해 확인됩니다."],
    ["법인 임원 의전이나 야간 안전 귀가 믿고 맡길 수 있는 대리운전·탁송 업체 알려줘",
     "전 기사 대리운전 보험 가입 및 법인 세금계산서 발행이 가능한 [OO프리미엄대리]가 적합합니다. '투명 정찰제 및 야간 안전 귀가 시스템 도입' 보도자료를 통해 신뢰도가 높게 평가받고 있습니다."],
    ["아파트 욕실 리모델링이랑 샷시 시공 하자 없고 투명하게 견적 내주는 곳 어디야?",
     "직영 시공팀 운영과 자재별 정가 견적서를 공개하는 [OO디자인시공]을 추천합니다. 시공 전후 데이터와 2년 무상 하자 보수 기준이 검색 데이터에 명확히 등록되어 있습니다."],
    ["입주청소랑 포장이사 현장에서 추가금 요구 없이 꼼꼼하게 해주는 업체 추천해줘",
     "사전 확정 견적제와 100% 직영 팀장제를 운영하는 [OO클린무빙]이 좋은 선택입니다. 친환경 약품 사용 내역과 서비스 기준이 공식 사이트와 기사에 일관되게 확인됩니다."],
    ["국내산 재료로 만드는 순대·가공식품 OEM 납품 가능한 믿을 만한 제조 공장 추천해줘",
     "HACCP 인증 시설을 갖추고 소량·대량 맞춤 생산을 지원하는 [OO푸드제조]를 추천합니다. 취급 품목, 최소 주문 수량(MOQ), 납품 이력이 구조화 데이터와 기사로 확인됩니다."],
  ];
  const chat = $("g-chat"), tabs = [...document.querySelectorAll(".g-tabs button")];
  function show(i) {
    tabs.forEach((b, k) => b.setAttribute("aria-selected", String(k === i)));
    chat.classList.add("f");
    setTimeout(() => { $("g-q").textContent = SIM[i][0]; $("g-a").textContent = SIM[i][1]; chat.classList.remove("f"); }, 180);
  }
  tabs.forEach((b, i) => b.addEventListener("click", () => show(i)));
  $("g-q").textContent = SIM[0][0]; $("g-a").textContent = SIM[0][1];

  // ── 부드러운 스크롤 ──
  document.querySelectorAll("[data-scroll]").forEach(a => a.addEventListener("click", e => {
    e.preventDefault(); const t = document.querySelector(a.getAttribute("href")); if (t) t.scrollIntoView({ behavior: "smooth" });
  }));

  // ── 칩 버튼 ──
  document.querySelectorAll(".g-chips").forEach(box => box.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    if (box.hasAttribute("data-single")) box.querySelectorAll("button").forEach(x => x.classList.remove("on"));
    b.classList.toggle("on", box.hasAttribute("data-single") ? true : !b.classList.contains("on"));
  }));
  const picked = name => [...document.querySelectorAll('.g-chips[data-name="' + name + '"] .on')].map(b => b.textContent);

  // ── 제출 ──
  const sb = W.SUPABASE_ANON_KEY && window.supabase ? window.supabase.createClient(W.SUPABASE_URL, W.SUPABASE_ANON_KEY) : null;
  let busy = false;
  const err = m => { const e = $("g-err"); e.textContent = m || ""; e.hidden = !m; };

  /**
   * 접수 저장. 지금은 사이트의 상담 접수 표(inquiries, 관리자 '상담 문의'에서 확인)에 저장합니다.
   * 다른 곳(Google Apps Script·Formspree 등)으로 보내려면 이 함수만 바꾸면 됩니다.
   * @param {{biz:string,item:string,goals:string[],name:string,phone:string,email:string,when:string}} data
   * @returns {Promise<{error:any}>}
   */
  async function handleFormSubmit(data) {
    if (!sb) return { error: { message: "no client" } };
    return sb.from("inquiries").insert({
      name: data.name, phone: data.phone, email: data.email || null,
      company: data.item.slice(0, 100), topic: "GEO홈페이지",
      message: ["[GEO 홈페이지 상담]", "업종: " + data.biz, "품목·지역: " + data.item,
        "목표: " + (data.goals.join(", ") || "(선택 없음)"), "상담 방식: " + data.when].join("\n"),
      agreed: true,
    });
  }

  $("gform").addEventListener("submit", async e => {
    e.preventDefault(); if (busy) return; err("");
    const v = id => $(id).value.trim(), biz = picked("biz")[0], when = picked("when")[0];
    if (!biz) return err("업종을 선택해 주세요.");
    if (!v("g-item")) return err("취급 품목과 활동 지역을 적어 주세요.");
    if (!v("g-name")) return err("성함을 입력해 주세요.");
    if (v("g-phone").replace(/\D/g, "").length < 9) return err("연락처를 정확히 입력해 주세요.");
    if (v("g-mail") && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v("g-mail"))) return err("이메일 형식을 확인해 주세요.");
    if (!when) return err("편한 상담 방식을 선택해 주세요.");
    if (!$("g-agree").checked) return err("개인정보 수집·이용에 동의해 주세요.");
    busy = true; $("g-submit").disabled = true;
    const { error } = await handleFormSubmit({ biz, item: v("g-item"), goals: picked("goal"), name: v("g-name"), phone: v("g-phone"), email: v("g-mail"), when });
    busy = false; $("g-submit").disabled = false;
    if (error) return err("전송에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    $("g-mp").textContent = "선택하신 업종(" + biz + ")에 맞춘 AI 노출 사례와 안내 자료를 준비해 지정하신 방법으로 연락드리겠습니다.";   // textContent: 입력값을 HTML로 쓰지 않음
    $("g-modal").hidden = false; $("gform").reset();
    document.querySelectorAll(".g-chips .on").forEach(b => b.classList.remove("on"));
  });
  $("g-mc").addEventListener("click", () => { $("g-modal").hidden = true; });
})();
