// Supabase 연결 정보. 둘 다 "공개용"이라 코드에 넣어도 안전합니다 (실제 보호는 DB의 RLS 규칙이 담당).
// 절대 service_role / secret 키를 여기에 넣지 마세요.
window.WOORI = {
  SUPABASE_URL: "https://yslmnvsetuzxytevydbw.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable__KXiHxPRWHbanj2fzAWXDg_xDUX5JMC", // 공개용(Publishable) 키
  // 운영자 정보: 개인정보처리방침·이용약관·하단 안내에 그대로 표시됩니다. 비워 두면 "(입력 필요)"로 보입니다. 공개 전에 꼭 채워 주세요.
  COMPANY: { name: "주식회사 이지피", ceo: "김우형", bizNo: "653-87-02666", address: "서울특별시 강남구 봉은사로25길 23 정선빌딩 2층", email: "egpholdings@naver.com", phone: "070-4518-9401", privacyOfficer: "" },  // privacyOfficer(개인정보 보호책임자)는 아직 미정 — 지정 후 입력
  LEGAL_DATE: "2026년 11월 24일",   // 시행일 (법적 문서를 공개하는 날짜로 바꿔 주세요)
  KAKAO_INQUIRY_URL: "https://pf.kakao.com/_gunPX/chat", // 체험단 문의하기 배너(카카오톡 채널/오픈채팅 주소, https://로 시작). 비워 두면 배너가 안 보여요.
  SNSGUZO_URL: "", // 왼쪽 SNSGUZO 광고 카드를 눌렀을 때 갈 주소(https://로 시작). 비워 두면 카드는 보이지만 눌러도 아무 일도 없어요.
  EMAIL_NOTIFY: false, // 선정 안내 메일 기능 스위치. 메일 설정(supabase/EMAIL_SETUP.md)을 끝낸 뒤 true 로 바꾸면 켜집니다.
};
