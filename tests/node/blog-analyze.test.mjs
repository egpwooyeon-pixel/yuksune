import * as m from '../../supabase/functions/blog-analyze/index.ts';
import assert from 'node:assert/strict';
let fails = 0, pass = 0;
const t = (n, f) => Promise.resolve().then(f).then(() => { pass++; console.log('PASS', n); }, e => { fails++; console.log('FAIL', n, e.message); });

const NOW = Date.parse('2026-12-30T00:00:00Z');
const item = (title, d, cat) => `<item><title><![CDATA[${title}]]></title><link>https://blog.naver.com/abc/${Math.floor(Math.random()*1e9)}</link><description><![CDATA[x]]></description><pubDate>${new Date(d).toUTCString()}</pubDate><category><![CDATA[${cat}]]></category></item>`;
const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title><![CDATA[맛집 &amp; 여행]]></title>${[
  item('A &amp; B', '2026-12-29T00:00:00Z', '맛집'), item('둘째', '2026-12-25T00:00:00Z', '맛집'),
  item('셋째', '2026-12-10T00:00:00Z', '여행'), item('넷째', '2026-11-01T00:00:00Z', ''),
].join('')}</channel></rss>`;
const mk = (o = {}) => { const rec = { fetch: [] }; return { rec, d: { now: () => NOW, user: async () => o.user || { ok: true, id: 'u1' },
  fetch: async u => { rec.fetch.push(u); return o.res ? o.res(u) : new Response(RSS, { status: 200 }); } } }; };
const post = (b) => new Request('http://x', { method: 'POST', body: JSON.stringify(b) });

await t('parseBlogId: 여러 주소 형태', () => {
  const ok = { 'abc123': 'abc123', 'https://blog.naver.com/Abc_1': 'abc_1', 'blog.naver.com/abc?Redirect=Log': 'abc', 'https://m.blog.naver.com/abc/223': 'abc',
    'https://blog.naver.com/PostView.naver?blogId=xyz9&logNo=1': 'xyz9', 'https://blog.naver.com/PostList.naver?blogId=Zed': 'zed' };
  for (const [i, o] of Object.entries(ok)) assert.equal(m.parseBlogId(i), o, i);
  for (const bad of ['', 'a', 'https://evil.com/abc', 'https://blog.naver.com.evil.com/abc', 'http://169.254.169.254/', 'javascript:alert(1)', 'https://blog.naver.com/', 'https://tistory.com/x', 'x'.repeat(300)]) assert.equal(m.parseBlogId(bad), null, bad);
});
await t('parseRss: 제목·CDATA·엔티티', () => {
  const r = m.parseRss(RSS);
  assert.equal(r.title, '맛집 & 여행'); assert.equal(r.items.length, 4); assert.equal(r.items[0].title, 'A & B'); assert.equal(r.items[3].category, '');
});
await t('summarize: 숫자', () => {
  const { stats, categories } = m.summarize(m.parseRss(RSS).items, NOW);
  assert.equal(stats.sampled, 4); assert.equal(stats.daysSinceLast, 1); assert.equal(stats.posts7d, 2); assert.equal(stats.posts30d, 3);
  assert.equal(stats.spanDays, 59); assert.equal(stats.perWeek, 0.5);
  assert.deepEqual(categories[0], { name: '맛집', count: 2 });
});
await t('정상 호출: 읽는 곳은 rss.blog.naver.com 한 곳', async () => {
  m._reset(); const { rec, d } = mk(); const r = await m.handle(post({ blog: 'https://blog.naver.com/abc' }), d); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.ok, true); assert.equal(j.blogId, 'abc'); assert.equal(rec.fetch[0], 'https://rss.blog.naver.com/abc.xml'); assert.equal(j.recent.length, 4);
});
await t('비로그인은 401', async () => { m._reset(); const r = await m.handle(post({ blog: 'abc' }), mk({ user: { ok: false } }).d); assert.equal(r.status, 401); });
await t('이상한 주소는 400, 네이버 요청 안 함', async () => { m._reset(); const { rec, d } = mk(); const r = await m.handle(post({ blog: 'https://evil.com/a' }), d); assert.equal(r.status, 400); assert.equal(rec.fetch.length, 0); });
await t('10분 캐시', async () => { m._reset(); const { rec, d } = mk(); await m.handle(post({ blog: 'abc' }), d); const r = await m.handle(post({ blog: 'abc' }), d); assert.equal((await r.json()).cached, true); assert.equal(rec.fetch.length, 1); });
await t('없는 블로그(404 / RSS 아님)는 404', async () => {
  m._reset(); let r = await m.handle(post({ blog: 'abc' }), mk({ res: () => new Response('nf', { status: 404 }) }).d); assert.equal(r.status, 404);
  m._reset(); r = await m.handle(post({ blog: 'abc' }), mk({ res: () => new Response('<html>없음</html>', { status: 200 }) }).d); assert.equal(r.status, 404);
});
await t('네이버 접속 실패는 502', async () => { m._reset(); const r = await m.handle(post({ blog: 'abc' }), mk({ res: () => { throw new Error('x'); } }).d); assert.equal(r.status, 502); });
await t('글이 없는 블로그', async () => { m._reset(); const r = await m.handle(post({ blog: 'abc' }), mk({ res: () => new Response('<rss><channel><title>t</title></channel></rss>') }).d); const j = await r.json(); assert.equal(j.empty, true); });
await t('회원당 10분 20번 제한', async () => {
  m._reset(); const { d } = mk(); let last;
  for (let i = 0; i < 21; i++) last = await m.handle(post({ blog: 'abc' + i }), d);
  assert.equal(last.status, 429);
});
await t('외부 링크는 네이버 블로그 주소만 내려줌', async () => {
  m._reset(); const bad = RSS.replace(/https:\/\/blog\.naver\.com\/abc\/\d+/, 'javascript:alert(1)');
  const j = await (await m.handle(post({ blog: 'abc' }), mk({ res: () => new Response(bad) }).d)).json();
  assert.ok(j.recent.every(x => x.link === '' || x.link.startsWith('https://blog.naver.com/')));
});
await t('여러 곳: 결과 순서·일부 실패·중복', async () => {
  m._reset(); const { rec, d } = mk({ res: u => u.includes('/nf.xml') ? new Response('x', { status: 404 }) : new Response(RSS) });
  const r = await m.handle(post({ blogs: ['abc', 'https://blog.naver.com/nf', 'https://evil.com/x', 'abc'] }), d); const j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.results.length, 4);
  assert.equal(j.results[0].ok, true); assert.equal(j.results[1].error, 'blog_not_found'); assert.equal(j.results[2].error, 'bad_blog'); assert.equal(j.results[3].blogId, 'abc');
  assert.equal(rec.fetch.length, 2);
});
await t('여러 곳: 5개 이상은 400', async () => { m._reset(); const r = await m.handle(post({ blogs: ['a1','a2','a3','a4','a5'] }), mk().d); assert.equal(r.status, 400); });
await t('여러 곳: 호출 횟수는 블로그 수만큼 셈', async () => {
  m._reset(); const { d } = mk(); let last;
  for (let i = 0; i < 5; i++) last = await m.handle(post({ blogs: ['b' + i + 'a', 'b' + i + 'b', 'b' + i + 'c', 'b' + i + 'd'] }), d);
  assert.equal(last.status, 200);
  last = await m.handle(post({ blogs: ['zz1', 'zz2'] }), d); assert.equal(last.status, 429);
});
await t('활동 상태 기준', () => {
  const L = (d, n) => m.activityLevel(d === null ? null : { daysSinceLast: d, posts30d: n });
  assert.equal(L(1, 12), 'active'); assert.equal(L(7, 8), 'active'); assert.equal(L(7, 7), 'normal'); assert.equal(L(14, 3), 'normal');
  assert.equal(L(15, 3), 'slow'); assert.equal(L(60, 0), 'slow'); assert.equal(L(61, 20), 'dormant'); assert.equal(L(null, 0), 'dormant');
});
await t('추정 주제: 3개 이상 근거가 있어야 표시', () => {
  const mkI = (ts) => ts.map(x => ({ title: x, category: '' }));
  assert.equal(m.guessTopic(mkI(['제주 여행 후기', '강릉 가볼만한 곳', '속초 숙소 추천', '오늘 점심'])), '국내여행');
  assert.equal(m.guessTopic(mkI(['제주 여행 후기', '오늘 점심', '일기'])), null);
  assert.equal(m.guessTopic([]), null);
});
await t('응답에 level·topic 포함', async () => { m._reset(); const j = await (await m.handle(post({ blog: 'abc' }), mk().d)).json(); assert.ok(['active','normal','slow','dormant'].includes(j.level)); assert.ok('topic' in j); });
console.log(`\n${pass} pass, ${fails} fail`); process.exit(fails ? 1 : 0);
