// 슈퍼멤버스 순위 조회 결과 화면을 복사(Ctrl+A, Ctrl+C)해서 붙여넣은 글에서 순위·상위 %·분야별 비율을 읽어요.
// 그 사이트의 글자 배치가 바뀌면 못 읽을 수 있어요 — 읽은 값은 화면에서 사람이 확인하고 고쳐서 저장합니다. (데이터를 가져오는 것이 아니라 붙여넣은 글만 읽어요)
(function (root) {
  function parseSuperMembers(text) {
    const t = String(text || "").replace(/ /g, " ");
    const out = { rank: null, topPct: null, ratios: [] };
    const r = /([0-9][0-9,]{0,11})\s*위(?![가-힣])/.exec(t);
    if (r) { const n = Number(r[1].replace(/,/g, "")); if (n >= 1 && n <= 1e9) out.rank = n; }
    let p = /([0-9]{1,3}(?:\.[0-9]+)?)\s*%\s*상위\s*백분율/.exec(t) || /상위\s*백분율\s*([0-9]{1,3}(?:\.[0-9]+)?)\s*%/.exec(t);
    if (p) { const n = Number(p[1]); if (n >= 0 && n <= 100) out.topPct = n; }
    const i = t.indexOf("분야별");
    if (i >= 0) {
      const seg = t.slice(i, i + 500), re = /([가-힣A-Za-z][가-힣A-Za-z0-9/·&]*(?:[ ]?[가-힣A-Za-z0-9/·&]+)?)\s+([0-9]{1,3})\s*%/g, seen = new Set();
      let m; while ((m = re.exec(seg)) && out.ratios.length < 8) {
        const name = m[1].trim(), pct = Number(m[2]);
        if (!name || /상위|비용|비율|백분율|순위|추이/.test(name) || pct > 100 || seen.has(name)) continue;
        seen.add(name); out.ratios.push({ name: name.slice(0, 20), pct });
      }
    }
    return out;
  }
  // "음식점 60, IT/전자기기 13" ↔ [{name,pct}]
  const ratiosToText = a => (a || []).map(x => `${x.name} ${x.pct}`).join(", ");
  const textToRatios = s => String(s || "").split(/[,\n]/).map(x => x.trim()).filter(Boolean).map(x => { const m = /^(.+?)\s*([0-9]{1,3}(?:\.[0-9]+)?)\s*%?$/.exec(x); return m ? { name: m[1].trim().slice(0, 20), pct: Number(m[2]) } : null; }).filter(x => x && x.pct <= 100).slice(0, 8);
  const api = { parseSuperMembers, ratiosToText, textToRatios };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else Object.assign(root, api);
})(typeof window !== "undefined" ? window : globalThis);
