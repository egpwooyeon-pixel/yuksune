// 개발 중 확인용 샘플 (실제 시트 값이 아님). admin-place-rank.html?sample=1 로 열거나, 연결 오류 화면의 '샘플로 디자인 보기'로 볼 수 있어요.
// 업체명·키워드는 모두 가상입니다.
window.PR_SAMPLE = {
  make(todayStr) {
    const P = window.PRParse, rows = [];
    const days = P.lastDays(16, todayStr).reverse();      // 과거 → 오늘
    const defs = [
      { g: "제주 숙소", k: "제주 감성숙소", n: "샘플 스테이 제주", id: "1234567890", base: 12, sort: "관련도순", coord: "지도 중심", type: "플레이스", save: 14000, blog: 804, vis: 656, comp: 6181 },
      { g: "제주 숙소", k: "제주 독채 펜션", n: "샘플 스테이 제주", id: "1234567890", base: 191, sort: "관련도순", coord: "주변 검색", type: "펜션 병행", save: 14000, blog: 804, vis: 656, comp: 6181, ad: true },
      { g: "서울 카페", k: "성수 카페", n: "샘플 로스터스", id: "9876543210", base: 3, sort: "관련도순", coord: "지도 중심", type: "플레이스", save: 3200, blog: 120, vis: 980, comp: 2400 },
      { g: "서울 카페", k: "성수동 디저트", n: "샘플 로스터스", id: "9876543210", base: 0, sort: "관련도순", coord: "지도 중심", type: "플레이스", save: 3200, blog: 120, vis: 980, comp: 2400, ad: true },
      { g: "부산 맛집", k: "해운대 맛집", n: "샘플 식당", id: "", base: 48, sort: "거리순", coord: "주변 검색", type: "플레이스", save: 0, blog: 0, vis: 0, comp: 0 },
    ];
    defs.forEach((d, di) => days.forEach((day, i) => {
      if ((i + di) % 5 === 3) return;                       // 군데군데 측정이 빠진 날
      const wob = ((i * 7 + di * 3) % 5) - 2;
      const r = d.base === 0 ? 0 : Math.max(1, d.base + wob * (d.base > 20 ? 4 : 1));
      const at = Date.parse(day + "T05:30:00Z");            // 한국시간 14:30
      const txt = r === 0 ? "100위 밖" : r + "위";
      const ad = d.ad && i % 3 === 0 ? ` (광고 ${1 + (i % 4)}위 ${r === 0 ? "노출 중" : "병행"})` : "";
      const row = (extra) => ({
        "측정일시": new Date(at + extra).toISOString(), "측정일": new Date(Date.parse(day + "T00:00:00+09:00")).toISOString(), "그룹": d.g, "키워드": d.k, "타깃": d.n,
        "정렬": d.sort, "좌표정책": d.coord, "현재순위": txt + ad, "전회대비": "",
        "저장수": d.save ? d.save + i * 10 : "", "블로그리뷰": d.blog ? d.blog + i : "", "방문자리뷰": d.vis ? d.vis + i * 2 : "", "경쟁업체수": d.comp ? d.comp + (i % 3 === 0 ? 1 : 0) : "",
        "매칭상호명": d.n, "플레이스ID": d.id, "광고제외": "Y", "노출유형": d.type, "탐색정보": "샘플 · 모바일 통합검색 " + (r === 0 ? "100위 밖" : r + "위에서 확인"),
      });
      if (i === 5) rows.push(row(-36e5 * 3));               // 같은 날 두 번 측정된 경우(늦은 쪽이 대표값)
      rows.push(row(0));
    }));
    return rows;
  },
};
