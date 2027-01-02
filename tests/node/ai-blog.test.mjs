import { renderLlms, LLMS_MARK, validate, homeGraph, postGraph, renderHome, renderPost, renderIndex, build, imageOk, CATEGORIES } from '../../tools/build-ai-blog.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let fails = 0, pass = 0;
const t = (n, f) => Promise.resolve().then(f).then(() => { pass++; console.log('PASS', n); }, e => { fails++; console.log('FAIL', n, e.message); });
const SITE = { siteName: '업체 소개', baseUrl: 'https://wereview.kr/ai-blog', indexable: true, imageHosts: ['yslmnvsetuzxytevydbw.supabase.co'], disclosure: '광고성 콘텐츠' };
const post = (o = {}) => ({ slug: 'intro', title: '처음 찾는 분께 드리는 안내', description: '업체가 제공한 정보를 정리한 글입니다.', sections: [{ heading: '객실 안내', paragraphs: ['2인실이 있습니다.'] }], faq: [{ q: '주차가 되나요?', a: '업체에 확인해 주세요.' }], ...o });
const blog = (o = {}) => ({ slug: 'good-stay', category: 'stay', title: '좋은숙소 안내 블로그', description: '좋은숙소의 소개와 안내를 정리한 블로그입니다.', publishedAt: '2027-01-02',
  business: { name: '좋은숙소', region: '강릉', url: 'https://example.com', phone: '033-000-0000', address: '해변로 12' },
  hero: { headline: '바다 가까운 좋은숙소', lead: '업체 홈페이지에 적힌 내용을 정리했습니다.' }, about: { heading: '좋은숙소 소개', paragraphs: ['2인실과 4인실이 있습니다.'] },
  services: [{ title: '2인 객실', body: '2인이 쓰는 객실입니다.' }], faq: [{ q: '예약은?', a: '전화로 받습니다.' }], posts: [post(), post({ slug: 'visit', title: '찾아오는 길 안내' })], ...o });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aib-'));
const mkSrc = (site, arts) => { const d = tmp(); fs.writeFileSync(path.join(d, '_site.json'), JSON.stringify(site)); arts.forEach((a, i) => fs.writeFileSync(path.join(d, `a${i}.json`), JSON.stringify(a))); return d; };

await t('올바른 블로그는 검증 통과 (랜딩 항목 없이도 통과)', () => { assert.deepEqual(validate(blog(), SITE), []); const { hero, about, services, faq, ...min } = blog(); assert.deepEqual(validate(min, SITE), []); });
await t('의료·법률 업종과 모르는 업종은 거절', () => { for (const c of ['clinic', 'medical', 'law', '']) assert.ok(validate(blog({ category: c }), SITE).some(x => x.includes('category')), c); assert.ok(!('clinic' in CATEGORIES)); });
await t('글·랜딩 항목 형식 검증', () => {
  assert.ok(validate(blog({ posts: [] }), SITE).length); assert.ok(validate(blog({ posts: Array(9).fill(0).map((_, i) => post({ slug: 'p' + i })) }), SITE).length);
  assert.ok(validate(blog({ posts: [post(), post()] }), SITE).some(x => x.includes('중복'))); assert.ok(validate(blog({ posts: [post({ slug: 'index' })] }), SITE).length);
  assert.ok(validate(blog({ posts: [post({ title: '짧음' })] }), SITE).length); assert.ok(validate(blog({ hero: { headline: '짧음', lead: '짧다' } }), SITE).length);
  assert.ok(validate(blog({ services: [{ title: 'x', body: 'y' }] }), SITE).length); assert.ok(validate(blog({ business: { name: 'x', url: 'javascript:alert(1)' } }), SITE).length);
  assert.ok(validate(blog({ business: { name: 'x', phone: 'call me' } }), SITE).length);
});
await t('이미지: 허용 호스트의 https 주소와 alt 만', () => {
  assert.ok(imageOk('https://yslmnvsetuzxytevydbw.supabase.co/a.jpg', SITE.imageHosts));
  for (const bad of ['http://yslmnvsetuzxytevydbw.supabase.co/a.jpg', 'https://evil.com/a.jpg', 'https://yslmnvsetuzxytevydbw.supabase.co.evil.com/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,xx', '']) assert.equal(imageOk(bad, SITE.imageHosts), false, bad);
  const ok = { src: 'https://yslmnvsetuzxytevydbw.supabase.co/a.jpg', alt: '객실 전경' };
  assert.deepEqual(validate(blog({ images: [ok] }), SITE), []); assert.ok(validate(blog({ images: [{ ...ok, alt: '' }] }), SITE).length); assert.ok(validate(blog({ images: [{ ...ok, src: 'https://evil.com/a.jpg' }] }), SITE).length);
});
await t('JSON-LD: 메인 = 업체+블로그(+FAQ), 글 = 글+업체+블로그(+FAQ), 있는 값만', () => {
  const g = homeGraph(blog(), SITE)['@graph']; assert.deepEqual(g.map(x => x['@type']), ['LodgingBusiness', 'Blog', 'FAQPage']); assert.equal(g[1].blogPost.length, 2);
  const a = blog({ business: { name: '좋은숙소' } }); const b = homeGraph(a, SITE)['@graph'][0]; assert.ok(!('telephone' in b) && !('address' in b) && !('openingHours' in b) && !('aggregateRating' in b) && !('review' in b));
  const pg = postGraph(blog(), blog().posts[0], SITE)['@graph']; assert.deepEqual(pg.map(x => x['@type']), ['LodgingBusiness', 'Blog', 'BlogPosting', 'FAQPage']);
  assert.equal(pg[2].isPartOf['@id'], pg[1]['@id']); assert.equal(pg[2].about['@id'], pg[0]['@id']); assert.equal(pg[0].telephone, '033-000-0000');
});
await t('메인: 메뉴·큰 첫 화면·전화 버튼·섹션 순서·표시 문구', () => {
  const h = renderHome(blog(), SITE);
  for (const x of ['class="anav"', 'href="#about"', 'href="#services"', 'href="#posts"', 'href="#faq"', 'href="#where"', 'tel:0330000000', '전화 문의 033-000-0000', '서비스 보기', '오시는 길', '바다 가까운 좋은숙소', 'AI 정리', '광고', 'application/ld+json']) assert.ok(h.includes(x), x);
  const pos = ['id="about"', 'id="services"', 'id="posts"', 'id="faq"', 'id="where"'].map(x => h.indexOf(x)); assert.deepEqual([...pos].sort((a, b) => a - b), pos);
  assert.ok(h.includes('canonical" href="https://wereview.kr/ai-blog/good-stay/"') && h.includes('index,follow'));
});
await t('메인: 없는 항목의 메뉴·버튼은 만들지 않음(전화 없음, 서비스 없음)', () => {
  const h = renderHome(blog({ business: { name: '좋은숙소' }, services: undefined, hero: undefined }), SITE);
  assert.ok(!h.includes('tel:') && !h.includes('href="#services"') && !h.includes('href="#where"') && !h.includes('서비스 보기'));
  assert.ok(renderHome(blog({ business: { name: '좋은숙소', phone: '전화 문의' } }), SITE).includes('tel:') === false);
});
await t('글 페이지: 본문·다른 글 링크·메인으로 돌아가기', () => {
  const h = renderPost(blog(), blog().posts[0], SITE); assert.ok(h.includes('2인실이 있습니다.') && h.includes('href="visit.html"') && h.includes('href="index.html"') && h.includes('이 블로그의 다른 글'));
  assert.ok(h.includes('canonical" href="https://wereview.kr/ai-blog/good-stay/intro.html"') && h.includes('href="../../guide/guide.css"'));
});
await t('공개 전(indexable=false)·예시 글은 noindex', () => {
  const off = { ...SITE, indexable: false };
  for (const [a, s] of [[blog(), off], [blog({ sample: true }), SITE], [blog(), { ...SITE, baseUrl: '' }]]) assert.ok(renderHome(a, s).includes('noindex,nofollow') && renderPost(a, a.posts[0], s).includes('noindex,nofollow'));
  assert.ok(renderIndex([blog()], off).includes('noindex,nofollow'));
});
await t('HTML 주입 방어: 제목·소개·서비스·FAQ·글·이미지 설명·JSON-LD', () => {
  const x = '<script>alert(1)</script>"><img src=x onerror=alert(1)>';
  const a = blog({ title: '제목 ' + x, business: { name: x, phone: '033-000-0000' }, hero: { headline: '큰제목 ' + x, lead: x + ' 설명입니다' }, about: { heading: '소개 ' + x, paragraphs: [x] }, services: [{ title: '서비스 ' + x, body: x + ' 본문' }], faq: [{ q: '질문 ' + x, a: x }],
    posts: [post({ title: '글 제목 ' + x, description: x + ' 설명 글', sections: [{ heading: '소제목 ' + x, paragraphs: [x] }], faq: [{ q: x + '?', a: x }] })], images: [{ src: 'https://yslmnvsetuzxytevydbw.supabase.co/a.jpg', alt: '설명 ' + x, caption: x }] });
  for (const h of [renderHome(a, SITE), renderPost(a, a.posts[0], SITE)]) { assert.ok(!/<script>alert|<img src=x/.test(h)); assert.equal((h.match(/<script/g) || []).length, 1, 'JSON-LD 스크립트 하나뿐'); }
});
await t('이미지: 첫 장은 소개 옆, 나머지는 갤러리 (figure·alt·figcaption)', () => {
  const m = n => ({ src: `https://yslmnvsetuzxytevydbw.supabase.co/${n}.jpg`, alt: '사진 ' + n, caption: '설명 ' + n }), h = renderHome(blog({ images: [m(1), m(2)] }), SITE);
  assert.ok(h.includes('class="aimg"') && h.includes('alt="사진 1"') && h.includes('<figcaption>설명 2</figcaption>') && h.includes('agrid has-img'));
});
await t('build: 블로그 폴더에 메인·글을 쓰고, sitemap 은 공개·비예시만', () => {
  const src = mkSrc(SITE, [blog(), blog({ slug: 'sample-one', sample: true }), blog({ slug: 'cafe-one', category: 'cafe', title: '카페 안내 블로그 예시' })]), out = tmp();
  assert.equal(build(src, out).count, 3);
  for (const f of ['good-stay/index.html', 'good-stay/intro.html', 'good-stay/visit.html', 'cafe-one/index.html', 'index.html']) assert.ok(fs.existsSync(path.join(out, f)), f);
  const sm = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8'); assert.ok(sm.includes('/good-stay/</loc>') && sm.includes('/good-stay/intro.html') && sm.includes('/cafe-one/') && !sm.includes('sample-one'));
  const o2 = tmp(); build(mkSrc({ ...SITE, indexable: false }, [blog()]), o2); assert.ok(!fs.existsSync(path.join(o2, 'sitemap.xml')));
});
await t('build: 검증 실패면 아무것도 쓰지 않음, 블로그 slug 중복 거절', () => {
  const out = tmp(); assert.throws(() => build(mkSrc(SITE, [blog(), blog({ slug: 'bad', category: 'clinic' })]), out), /검증 실패/); assert.deepEqual(fs.readdirSync(out), []);
  assert.throws(() => build(mkSrc(SITE, [blog(), blog()]), tmp()), /중복/);
});
await t('build: 글·블로그를 지우면 낡은 생성 페이지만 지움(직접 만든 파일은 유지)', () => {
  const out = tmp(); build(mkSrc(SITE, [blog(), blog({ slug: 'old-one' })]), out); fs.writeFileSync(path.join(out, 'good-stay/mine.html'), '<html>직접</html>');
  const r = build(mkSrc(SITE, [blog({ posts: [post()] })]), out);
  for (const f of ['good-stay/visit.html', 'old-one/index.html', 'old-one/intro.html']) { assert.ok(r.removed.includes(path.join(...f.split('/'))), f); assert.ok(!fs.existsSync(path.join(out, f)), f); }
  assert.ok(fs.existsSync(path.join(out, 'good-stay/mine.html')) && fs.existsSync(path.join(out, 'good-stay/intro.html')));
});
await t('llms.txt: 공개된 비예시 블로그만, 제목·설명·주소 그대로', () => {
  const src = mkSrc(SITE, [blog(), blog({ slug: 'sample-one', sample: true })]), out = tmp(), f = path.join(tmp(), 'llms.txt'); build(src, out, { llms: f });
  const x = fs.readFileSync(f, 'utf8'); assert.ok(x.startsWith(LLMS_MARK) && x.includes('# 업체 소개') && x.includes('(https://wereview.kr/ai-blog/good-stay/)') && x.includes('(https://wereview.kr/ai-blog/good-stay/visit.html)') && x.includes('광고성'));
  assert.ok(!x.includes('sample-one')); assert.ok(x.includes('## 좋은숙소 (강릉)'));
});
await t('llms.txt: 공개 전에는 만들지 않고, 이 생성기가 만든 것만 지움(직접 쓴 파일은 유지)', () => {
  const d = tmp(), f = path.join(d, 'llms.txt'); build(mkSrc({ ...SITE, indexable: false }, [blog()]), tmp(), { llms: f }); assert.ok(!fs.existsSync(f));
  fs.writeFileSync(f, '# 직접 쓴 파일'); build(mkSrc({ ...SITE, indexable: false }, [blog()]), tmp(), { llms: f }); assert.ok(fs.existsSync(f));
  build(mkSrc(SITE, [blog()]), tmp(), { llms: f }); assert.ok(fs.readFileSync(f, 'utf8').includes(LLMS_MARK));
  build(mkSrc({ ...SITE, indexable: false }, [blog()]), tmp(), { llms: f }); assert.ok(!fs.existsSync(f));
});
await t('llms.txt: 제목의 대괄호·줄바꿈이 링크 형식을 깨지 않음', () => {
  const x = renderLlms([blog({ title: '제목 [x](http://evil) 끝', description: '줄\n바꿈 설명입니다 설명' })], SITE); assert.ok(!x.includes('[x]') && !x.includes('\n바꿈'));
});
await t('바로가기 링크: 카카오톡·네이버 예약만 허용, 첫 화면에 버튼', () => {
  const b = { name: '좋은숙소', kakao: 'https://pf.kakao.com/_abcD12/chat', booking: 'https://booking.naver.com/booking/13/bizes/123' };
  assert.deepEqual(validate(blog({ business: b }), SITE), []);
  for (const bad of [{ kakao: 'http://pf.kakao.com/_a' }, { kakao: 'https://pf.kakao.com.evil.com/_a' }, { kakao: 'javascript:alert(1)' }, { booking: 'https://naver.me/x' }, { booking: 'https://evil.com/booking.naver.com/' }]) assert.ok(validate(blog({ business: { name: 'x', ...bad } }), SITE).length, JSON.stringify(bad));
  const h = renderHome(blog({ business: b }), SITE); assert.ok(h.includes('카카오톡 상담') && h.includes('네이버 예약') && h.includes('href="https://pf.kakao.com/_abcD12/chat"'));
  assert.ok(!renderHome(blog(), SITE).includes('카카오톡 상담'));
});
console.log(`\n${pass} pass, ${fails} fail`); process.exit(fails ? 1 : 0);
