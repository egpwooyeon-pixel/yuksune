// 랜딩 페이지 설정 — 브랜드명·연락 수단·문의 수신 모드를 여기 한 곳에서 바꿉니다.
window.LANDING = {
  BRAND: "EGP AI 스튜디오",   // 브랜드명
  PHONE: "",                   // 예: "02-0000-0000" (비워 두면 전화 버튼 숨김)
  KAKAO_URL: "",               // 예: "https://pf.kakao.com/..." (비워 두면 카카오 버튼 숨김)
  // 문의 수신 모드
  //  false: 데모. 입력 검사만 하고 저장·전송하지 않습니다. (기본값)
  //  true : 실제 상담. config.js 의 Supabase 로 supabase/021_inquiries.sql 테이블에 저장합니다.
  //         true 로 바꾸기 전에 021 SQL 실행 + 승인된 개인정보처리방침(privacy.html, config.js 의 COMPANY)을 준비하세요.
  INQUIRY_LIVE: true,
  // AI 노출 진단(diagnose.html)
  //  false: 샘플 리포트만 보여 줍니다. (기본값)
  //  true : Supabase Edge Function aeo-diagnose 로 실제 측정합니다. 켜기 전에 supabase/GEMINI_SETUP.md 를 끝내세요.
  DIAGNOSE_LIVE: false,
  // 홈페이지 주소로 업체 정보 자동 채우기(진단 화면의 "정보 불러오기" 버튼).
  //  false: 버튼을 숨깁니다. (기본값)
  //  true : Supabase Edge Function aeo-prefill 을 부릅니다. 켜기 전에 023_prefill.sql 실행 + 함수 배포가 필요해요 (Gemini 키는 필요 없음).
  PREFILL_LIVE: true,
  // 해외 진단 페이지(overseas-report.html)의 "홈페이지 주소로 자동 점검".
  //  false: 입력해도 실제로 읽지 않고 "예시 결과"만 보여 줍니다. (기본값)
  //  true : Supabase Edge Function aeo-prefill(mode:"overseas")로 실제 홈페이지를 읽어 점검합니다. 켜기 전에 023_prefill.sql 실행 + 최신 aeo-prefill 배포가 필요해요(Gemini 키 불필요).
  OVERSEAS_LIVE: false,
  // 레퍼런스(한방병원 사례) 카드 표시. false 로 바꾸면 숨겨집니다.
  //  켜 두기 전에 사례로 쓰는 업체(병원)의 사용 동의와 의료광고 관련 문구 적합성을 확인하세요.
  SHOW_REFERENCE: true,
  // 발행 설정(진단 화면 아래의 "상품 선택 · 발행 수량과 기간"). 상품과 단가를 정한 뒤 ORDER_UI 를 true 로 켜세요.
  //  · 결제나 발행이 바로 진행되지는 않고, 고른 조건이 상담 신청 폼으로 넘어가요.
  //  · products 가 비어 있으면 켜도 보이지 않아요. price 를 비우면(null) 금액 대신 "상담 후 안내"로 표시돼요.
  //  · 다른 회사 서비스의 상품명·가격·홍보 문구를 그대로 쓰지 마세요.
  ORDER_UI: false,
  ORDER: {
    maxPerDay: 20,   // 하루 발행 건수 상한
    maxDays: 180,    // 진행 일수 상한
    products: [
      // { name: "상품 이름", unitLabel: "건당", price: 0, note: "설명 한 줄" },
    ],
  },
  // 요금제·제공 범위 섹션(랜딩의 "요금제" 카드 3개 + 비교표 + 진행 순서 + 추가 FAQ).
  //  false: 숨김 (기본값). 주소 끝에 ?pricing=preview 를 붙이면 숨김 상태에서도 편집용 초안을 볼 수 있어요.
  //  true : 모든 방문자에게 보여요. ★ 켜기 전에 아래 PRICING 의 [ ] 자리를 모두 확정된 값으로 바꾸세요 (확정된 요금·제공 범위만, 성과 보장 표현 금지).
  SHOW_PRICING: false,
  PRICING: {
    // ※ 요금제 개수(3개)·이름 체계·가격(월 25만원 / 130만원 / 250만원부터, 부가세 별도)은 사용자가 정한 값이에요.
    //   아래 [대괄호] 값은 아직 확정되지 않은 "자리표시자"입니다 — 제공 범위·계약 조건 등을 출시 전에 반드시 확인해서 바꾸세요.
    //   · [ ] 로 감싼 글자는 화면에서 노란색으로 표시되고, 하나라도 남아 있으면 SHOW_PRICING 을 켜지 마세요.
    //   · 다른 회사 서비스의 요금·기능·문구를 그대로 가져오지 마세요. 가격과 제공량은 EGP 에서 확정한 값만 쓰세요.
    title: "요금제와 제공 범위",
    intro: "[요금제 안내 문구 입력 — 예: 업종과 범위에 따라 달라지는 이유]",
    plans: [
      { tier: "BASIC", badge: "기본형", price: "월 25만원", priceNote: "부가세 별도", summary: "[한 줄 설명 입력]",
        features: [ { group: "[항목 구분 1]", text: "[제공 항목 확인]" }, { group: "[항목 구분 2]", text: "[제공 항목 확인]" } ],
        cta: "도입 문의", href: "#contact" },
      { tier: "STANDARD", badge: "확장형", price: "월 130만원", priceNote: "부가세 별도", summary: "[한 줄 설명 입력]", featured: true,
        features: [ { group: "[항목 구분 1]", text: "[제공 항목 확인]" }, { group: "[항목 구분 2]", text: "[제공 항목 확인]" }, { group: "[항목 구분 3]", text: "[제공 항목 확인]" } ],
        cta: "도입 문의", href: "#contact" },
      { tier: "PREMIUM", badge: "맞춤형", price: "월 250만원부터", priceNote: "부가세 별도", summary: "[한 줄 설명 입력]",
        features: [ { group: "[항목 구분 1]", text: "[제공 항목 확인]" }, { group: "[항목 구분 2]", text: "[제공 항목 확인]" }, { group: "[항목 구분 3]", text: "[제공 항목 확인]" } ],
        cta: "도입 문의", href: "#contact" },
    ],
    // 비교표: 각 줄의 values 는 위 plans 순서대로 3칸. 숫자·가격·제공량은 확정된 값만 넣으세요.
    compare: [
      { label: "[비교 항목 1]", values: ["[제공 항목 확인]", "[제공 항목 확인]", "[제공 항목 확인]"] },
      { label: "[비교 항목 2]", values: ["[제공 항목 확인]", "[제공 항목 확인]", "[제공 항목 확인]"] },
      { label: "[계약 조건]", values: ["[계약 조건 확인]", "[계약 조건 확인]", "[계약 조건 확인]"] },
    ],
    // 진행 순서: 현재 랜딩에 적힌 절차(업종·지역·질문 범위 확인 → 작업 범위와 견적 안내)만 썼어요. 그 뒤 단계는 확정되면 채우세요.
    steps: [
      { t: "문의", d: "아래 상담 신청 또는 무료 진단으로 시작합니다." },
      { t: "범위 확인", d: "업종, 대상 지역, 살펴볼 질문 범위를 확인합니다." },
      { t: "작업 범위·견적 안내", d: "확인한 내용을 바탕으로 작업 범위와 견적을 안내합니다." },
      { t: "진행", d: "[진행 방식 확인]" },
    ],
    // 요금제가 보일 때 FAQ 맨 아래에 이어 붙는 질문. 답이 정해지지 않았으면 [ ] 로 두세요.
    faq: [
      { q: "요금은 어떻게 정해지나요?", a: "[가격 안내 문구 입력]" },
      { q: "요금제에 무엇이 포함되나요?", a: "[제공 항목 확인]" },
      { q: "작업은 얼마나 걸리나요?", a: "[소요 기간 확인]" },
      { q: "어떤 자료가 필요한가요?", a: "[필요 자료 확인]" },
    ],
  },
  // 업체 사진 올리기(진단 화면의 "업체 사진" 카드). 비공개 보관함에 저장되고 운영자만 볼 수 있어요.
  //  false: 숨김 (기본값). true 로 켜기 전에 024_photos.sql 실행 + aeo-photo 함수 배포 + 개인정보 보관 기간 결정이 필요해요 (supabase/PHOTO_SETUP.md).
  PHOTO_UPLOAD_LIVE: false,
};
