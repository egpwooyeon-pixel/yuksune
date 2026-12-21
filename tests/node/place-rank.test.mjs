import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import * as fn from '../../supabase/functions/place-rank-sheet/index.ts';
const P = createRequire(import.meta.url)('../../place-rank-parse.js');

let fails = 0, pass = 0;
const t = (n, f) => Promise.resolve().then(f).then(() => { pass++; console.log('PASS', n); }, e => { fails++; console.log('FAIL', n, e.message); });

// ── 순위 문자열
await t('순위: 일반·광고 병행·오가닉·권외', () => {
  assert.deepEqual(P.parseRank('191위'), { rank: 191, adRank: null, raw: '191위' });
  assert.equal(P.parseRank('191위 (광고 1위 병행)').rank, 191); assert.equal(P.parseRank('191위 (광고 1위 병행)').adRank, 1);
  assert.equal(P.parseRank('1위 (오가닉 1위)').rank, 1); assert.equal(P.parseRank('1위 (오가닉 1위)').adRank, null);
  assert.equal(P.parseRank('100위 밖').rank, 0);
  const o = P.parseRank('100위 밖 (광고 1위 노출 중)'); assert.equal(o.rank, 0); assert.equal(o.adRank, 1);
  assert.equal(P.parseRank('305위').rank, 305); assert.equal(P.parseRank('').rank, null); assert.equal(P.parseRank(null).rank, null);
});
// ── 날짜
await t('날짜: UTC ISO 는 한국시간 하루 뒤로, 날짜만 있으면 그대로', () => {
  assert.equal(P.kstDay('2026-12-20T15:00:00.000Z'), '2026-12-21');
  assert.equal(P.kstDay('2026-12-20T14:59:59.000Z'), '2026-12-20');
  assert.equal(P.kstDay('2026-12-21'), '2026-12-21'); assert.equal(P.kstDay('2026. 12. 3'), '2026-12-03'); assert.equal(P.kstDay(''), '');
});
await t('측정일시: 시간대 표시가 없으면 한국시간으로 해석', () => {
  assert.equal(P.toMs('2026-12-21 14:30:00'), Date.parse('2026-12-21T05:30:00Z'));
});
// ── 묶음·대표값·증감
const R = (o) => ({ '측정일시': '2026-12-21T05:30:00.000Z', '측정일': '2026-12-20T15:00:00.000Z', '그룹': 'A', '키워드': '성수 카페', '타깃': '샘플', '정렬': '', '좌표정책': '', '현재순위': '10위', '저장수': '1,000', '블로그리뷰': 10, '방문자리뷰': '', '경쟁업체수': '', '매칭상호명': '샘플상호', '플레이스ID': '1234567', '광고제외': 'Y', '노출유형': '', '탐색정보': '', ...o });
await t('같은 날 여러 번 측정 → 측정일시가 가장 늦은 값이 대표', () => {
  const g = P.build([R({ '측정일시': '2026-12-21T01:00:00Z', '현재순위': '9위' }), R({ '측정일시': '2026-12-21T05:30:00Z', '현재순위': '7위' }), R({ '측정일시': '2026-12-21T03:00:00Z', '현재순위': '8위' })]);
  assert.equal(g.length, 1); assert.equal(g[0].series.length, 1); assert.equal(g[0].latest.rank, 7);
});
await t('묶음 키: 플레이스ID → 없으면 상호명 → 없으면 타깃', () => {
  const g = P.build([R(), R({ '플레이스ID': '', '매칭상호명': '다른상호' }), R({ '플레이스ID': '', '매칭상호명': '', '타깃': '타깃만' })]);
  assert.deepEqual(g.map(x => x.key).sort(), ['성수 카페|1234567', '성수 카페|다른상호', '성수 카페|타깃만'].sort());
});
await t('순위 등락: 하루 건너뛰면 가장 최근 이전 기록과 비교, 작아지면 상승', () => {
  const g = P.build([R({ '측정일': '2026-12-15', '측정일시': '2026-12-15T05:00:00Z', '현재순위': '20위' }), R({ '측정일': '2026-12-18', '측정일시': '2026-12-18T05:00:00Z', '현재순위': '17위' }), R({ '측정일': '2026-12-21', '측정일시': '2026-12-21T05:00:00Z', '현재순위': '25위' })])[0];
  assert.deepEqual(g.series.map(s => s.day), ['2026-12-21', '2026-12-18', '2026-12-15']);
  assert.deepEqual(g.series[1].rankDelta, { kind: 'up', n: 3 }); assert.deepEqual(g.series[0].rankDelta, { kind: 'down', n: 8 }); assert.equal(g.series[2].rankDelta, null);
});
await t('권외가 끼면 숫자 대신 진입/이탈, 둘 다 권외면 표시 없음', () => {
  assert.deepEqual(P.rankDelta(0, 30), { kind: 'enter', n: 0 }); assert.deepEqual(P.rankDelta(30, 0), { kind: 'exit', n: 0 }); assert.equal(P.rankDelta(0, 0), null); assert.equal(P.rankDelta(null, 5), null);
});
await t('지표 증감: 현재 − 직전, 0이거나 이전 값이 없으면 숨김(null/0)', () => {
  const g = P.build([R({ '측정일': '2026-12-20', '측정일시': '2026-12-20T05:00:00Z', '저장수': 1000, '블로그리뷰': 10 }), R({ '측정일': '2026-12-21', '측정일시': '2026-12-21T05:00:00Z', '저장수': '1,014', '블로그리뷰': 10 })])[0];
  assert.equal(g.latest.d.save, 14); assert.equal(g.latest.d.blog, 0); assert.equal(g.latest.d.visitor, null); assert.equal(g.series[1].d.save, null);
});
await t_summ();
async function t_summ() {
  await t('요약: 키워드/그룹/순위권/상위5/상승·하락/기준', () => {
    const g = P.build([
      R({ '키워드': 'a', '측정일': '2026-12-20', '측정일시': '2026-12-20T05:00:00Z', '현재순위': '9위' }), R({ '키워드': 'a', '측정일': '2026-12-21', '측정일시': '2026-12-21T05:00:00Z', '현재순위': '4위' }),
      R({ '키워드': 'b', '그룹': 'B', '측정일': '2026-12-20', '측정일시': '2026-12-20T05:00:00Z', '현재순위': '4위' }), R({ '키워드': 'b', '그룹': 'B', '측정일': '2026-12-21', '측정일시': '2026-12-21T05:00:00Z', '현재순위': '100위 밖' }),
    ]);
    const s = P.summarize(g);
    assert.equal(s.keywords, 2); assert.equal(s.groups, 2); assert.equal(s.inRank, 1); assert.equal(s.top5, 1); assert.equal(s.up, 1); assert.equal(s.down, 1); assert.equal(s.basis, '광고 제외');
  });
}
await t('플레이스 링크: 5자리 이상 숫자만', () => {
  assert.equal(P.placeUrl('12345'), 'https://map.naver.com/p/entry/place/12345'); assert.equal(P.placeUrl('1234'), ''); assert.equal(P.placeUrl('abc12345'), ''); assert.equal(P.placeUrl(''), '');
});
await t('최근 N일: 오늘이 맨 앞, 7개', () => {
  const d = P.lastDays(7, '2026-12-21'); assert.equal(d.length, 7); assert.equal(d[0], '2026-12-21'); assert.equal(d[6], '2026-12-15'); assert.equal(P.dow('2026-12-21'), '월');
});
await t('CSV: 따옴표 이스케이프 + 수식 실행 방지', () => {
  assert.equal(P.csvCell('a,b'), '"a,b"'); assert.equal(P.csvCell('say "hi"'), '"say ""hi"""'); assert.equal(P.csvCell('=1+1'), "'=1+1"); assert.equal(P.csvCell(null), '');
});
await t('시트에 HTML 이 들어 있어도 데이터로만 다룸(문자열 그대로 보존)', () => {
  const g = P.build([R({ '키워드': '<img src=x onerror=alert(1)>' })]); assert.equal(g[0].keyword, '<img src=x onerror=alert(1)>');
});

// ── 서버 함수
const URL_OK = 'https://script.google.com/macros/s/AKfyc_test-123/exec';
const mk = (o = {}) => {
  const calls = []; let clock = 1_000_000;
  const deps = {
    env: k => ({ PLACE_RANK_SHEET_API_URL: URL_OK, ...(o.env || {}) })[k], now: () => clock,
    isAdmin: async () => o.admin ?? { ok: true },
    fetch: async u => { calls.push(u); return o.fetchImpl ? o.fetchImpl(u) : new Response(JSON.stringify({ ok: true, rows: [{ a: 1 }] }), { status: 200 }); },
  };
  return { deps, calls, tick: ms => { clock += ms; } };
};
const post = (body) => new Request('https://x.test/f', { method: 'POST', body: JSON.stringify(body || {}) });
const call = async (h, body) => { const r = await fn.handle(post(body), h.deps); return { status: r.status, body: await r.json() }; };

await t('함수: 운영자가 아니면 거부, 시트는 부르지 않음', async () => {
  fn._resetCache(); const h = mk({ admin: { ok: false, why: 'not_admin' } }); const r = await call(h);
  assert.equal(r.status, 403); assert.equal(r.body.error, 'unauthorized'); assert.equal(h.calls.length, 0);
});
await t('함수: 주소 미설정/형식 오류 → not_configured', async () => {
  fn._resetCache(); assert.equal((await call(mk({ env: { PLACE_RANK_SHEET_API_URL: '' } }))).body.error, 'not_configured');
  fn._resetCache(); assert.equal((await call(mk({ env: { PLACE_RANK_SHEET_API_URL: 'https://evil.example/exec' } }))).body.error, 'not_configured');
});
await t('함수: 고정 탭 이름으로 호출, 토큰은 설정했을 때만 붙임, 응답에 주소가 없음', async () => {
  fn._resetCache(); const h = mk({ env: { PLACE_RANK_SHEET_TOKEN: 'tok' } }); const r = await call(h);
  const u = new URL(h.calls[0]); assert.equal(u.searchParams.get('sheet'), '플레이스_순위추적'); assert.equal(u.searchParams.get('token'), 'tok');
  assert.ok(!JSON.stringify(r.body).includes('script.google.com'));
  fn._resetCache(); const h2 = mk(); await call(h2); assert.equal(new URL(h2.calls[0]).searchParams.has('token'), false);
});
await t('함수: 10분 캐시, 새로고침은 30초 뒤부터 다시 읽음', async () => {
  fn._resetCache(); const h = mk(); await call(h); assert.equal(h.calls.length, 1);
  h.tick(5 * 60_000); const c = await call(h); assert.equal(h.calls.length, 1); assert.equal(c.body.cached, true);
  const rf = await call(h, { refresh: true }); assert.equal(h.calls.length, 2); assert.equal(rf.body.cached, false);       // 5분 지났으니 강제 새로고침은 통과
  const rf2 = await call(h, { refresh: true }); assert.equal(h.calls.length, 2); assert.equal(rf2.body.cached, true);        // 방금 읽었으니 30초 쿨다운
  h.tick(11 * 60_000); await call(h); assert.equal(h.calls.length, 3);                                                         // 10분 지나면 자동 갱신
});
await t('함수: 시트가 HTML/오류를 주면 502, 이전 값이 있으면 그걸 대신 보여줌', async () => {
  fn._resetCache(); const bad = mk({ fetchImpl: () => new Response('<html>login</html>', { status: 200 }) }); const r = await call(bad);
  assert.equal(r.status, 502); assert.equal(r.body.error, 'sheet_bad');
  fn._resetCache(); const h = mk(); await call(h); h.tick(11 * 60_000); h.deps.fetch = async () => new Response('<html>', { status: 200 });
  const s = await call(h); assert.equal(s.status, 200); assert.equal(s.body.stale, true);
  fn._resetCache(); assert.equal((await call(mk({ fetchImpl: () => new Response('{"ok":false}', { status: 200 }) }))).body.error, 'sheet_error');
  fn._resetCache(); assert.equal((await call(mk({ fetchImpl: () => { throw new Error('net'); } }))).body.error, 'sheet_unreachable');
});

console.log(`\n${pass} 통과 / ${fails} 실패`); process.exit(fails ? 1 : 0);
