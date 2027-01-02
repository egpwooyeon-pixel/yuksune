import { validate, graph, renderArticle, renderIndex, build, imageOk, CATEGORIES } from '../../tools/build-ai-blog.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let fails = 0, pass = 0;
const t = (n, f) => Promise.resolve().then(f).then(() => { pass++; console.log('PASS', n); }, e => { fails++; console.log('FAIL', n, e.message); });
const SITE = { siteName: '업체 소개', baseUrl: 'https://wereview.kr/ai-blog', indexable: true, imageHosts: ['yslmnvsetuzxytevydbw.supabase.co'], disclosure: '광고성 콘텐츠' };
const art = (o = {}) => ({ slug: 'good-stay', category: 'stay', title: '좋은 숙소 소개 글', description: '업체가 제공한 정보를 정리한 소개 글입니다.', publishedAt: '2027-01-02',
  business: { name: '좋은숙소', region: '강릉', url: 'https://example.com', phone: '033-000-0000' },
  sections: [{ heading: '객실 안내', paragraphs: ['2인실이 있습니다.'] }], faq: [{ q: '주차가 되나요?', a: '업체에 확인해 주세요.' }], ...o });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aib-'));
const mkSrc = (site, arts) => { const d = tmp(); fs.writeFileSync(path.join(d, '_site.json'), JSON.stringify(site)); arts.forEach((a, i) => fs.writeFileSync(path.join(d, `a${i}.json`), JSON.stringify(a))); return d; };

await t('올바른 글은 검증 통과', () => assert.deepEqual(validate(art(), SITE), []));
await t('의료·법률 업종과 모르는 업종은 거절', () => { for (const c of ['clinic', 'medical', 'law', 'hospital', '']) assert.ok(validate(art({ category: c }), SITE).some(x => x.includes('category')), c); assert.ok(!('clinic' in CATEGORIES)); });
await t('필수 항목·형식 검증', () => {
  assert.ok(validate(art({ slug: 'A' }), SITE).length); assert.ok(validate(art({ title: '짧음' }), SITE).length);
  assert.ok(validate(art({ publishedAt: '2027/1/2' }), SITE).length); assert.ok(validate(art({ sections: [] }), SITE).length);
  assert.ok(validate(art({ business: { name: 'x', phone: 'call me' } }), SITE).length); assert.ok(validate(art({ business: { name: 'x', url: 'javascript:alert(1)' } }), SITE).length);
});
await t('이미지: 허용 호스트의 https 주소와 alt 만', () => {
  assert.ok(imageOk('https://yslmnvsetuzxytevydbw.supabase.co/storage/v1/object/public/a.jpg', SITE.imageHosts));
  for (const bad of ['http://yslmnvsetuzxytevydbw.supabase.co/a.jpg', 'https://evil.com/a.jpg', 'https://yslmnvsetuzxytevydbw.supabase.co.evil.com/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,xx', '']) assert.equal(imageOk(bad, SITE.imageHosts), false, bad);
  const ok = { src: 'https://yslmnvsetuzxytevydbw.supabase.co/a.jpg', alt: '객실 전경' };
  assert.deepEqual(validate(art({ images: [ok] }), SITE), []);
  assert.ok(validate(art({ images: [{ ...ok, alt: '' }] }), SITE).length); assert.ok(validate(art({ images: [{ ...ok, src: 'https://evil.com/a.jpg' }] }), SITE).length);
  assert.ok(validate(art({ images: Array(11).fill(ok) }), SITE).length);
});
await t('JSON-LD: 있는 값만 넣고 @graph 에 업체·글·FAQ', () => {
  const g = graph(art({ business: { name: '좋은숙소' } }), SITE)['@graph'];
  assert.deepEqual(g.map(x => x['@type']), ['LodgingBusiness', 'BlogPosting', 'FAQPage']);
  assert.ok(!('telephone' in g[0]) && !('address' in g[0]) && !('openingHours' in g[0]) && !('aggregateRating' in g[0]) && !('review' in g[0]));
  const g2 = graph(art(), SITE)['@graph']; assert.equal(g2[0].telephone, '033-000-0000'); assert.equal(g2[0].address.addressLocality, '강릉');
  assert.equal(g2[1].about['@id'], g2[0]['@id']); assert.ok(graph(art({ faq: [] }), SITE)['@graph'].length === 2);
});
await t('페이지: 본문·JSON-LD 가 HTML 에 그대로, 광고·AI 표시 포함', () => {
  const h = renderArticle(art(), SITE);
  assert.ok(h.includes('2인실이 있습니다.') && h.includes('application/ld+json') && h.includes('광고') && h.includes('AI 정리'));
  assert.ok(h.includes('index,follow') && h.includes('rel="canonical" href="https://wereview.kr/ai-blog/stay/good-stay.html"'));
  assert.ok(h.includes('href="../../guide/guide.css"'));
});
await t('공개 전(indexable=false)·예시 글은 noindex', () => {
  assert.ok(renderArticle(art(), { ...SITE, indexable: false }).includes('noindex,nofollow'));
  assert.ok(renderArticle(art({ sample: true }), SITE).includes('noindex,nofollow')); assert.ok(renderArticle(art(), { ...SITE, baseUrl: '' }).includes('noindex,nofollow'));
  assert.ok(renderIndex([art()], { ...SITE, indexable: false }).includes('noindex,nofollow'));
});
await t('HTML 주입 방어: 제목·본문·이미지 설명·JSON-LD', () => {
  const x = '<script>alert(1)</script>"><img src=x onerror=alert(1)>';
  const h = renderArticle(art({ title: '제목 ' + x, business: { name: x }, sections: [{ heading: '소제목 ' + x, paragraphs: [x] }], faq: [{ q: '질문 ' + x, a: x }],
    images: [{ src: 'https://yslmnvsetuzxytevydbw.supabase.co/a.jpg', alt: '설명 ' + x, caption: x }] }), SITE);
  assert.ok(!/<script>alert|<img src=x/.test(h)); assert.equal((h.match(/<script/g) || []).length, 1, 'JSON-LD 스크립트 하나뿐');
  assert.ok(!h.includes('</script><'));
});
await t('이미지는 figure·alt·figcaption 으로', () => {
  const h = renderArticle(art({ images: [{ src: 'https://yslmnvsetuzxytevydbw.supabase.co/a.jpg', alt: '객실 전경', caption: '2인실' }] }), SITE);
  assert.ok(h.includes('<figure><img src="https://yslmnvsetuzxytevydbw.supabase.co/a.jpg" alt="객실 전경"') && h.includes('<figcaption>2인실</figcaption>'));
});
await t('build: 업종 폴더에 쓰고, sitemap 은 공개·비예시 글만', () => {
  const src = mkSrc(SITE, [art(), art({ slug: 'sample-one', sample: true }), art({ slug: 'cafe-one', category: 'cafe', title: '카페 소개 글 예시' })]), out = tmp();
  const r = build(src, out); assert.equal(r.count, 3);
  assert.ok(fs.existsSync(path.join(out, 'stay/good-stay.html')) && fs.existsSync(path.join(out, 'cafe/cafe-one.html')) && fs.existsSync(path.join(out, 'index.html')));
  const sm = fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8');
  assert.ok(sm.includes('/stay/good-stay.html') && sm.includes('/cafe/cafe-one.html') && !sm.includes('sample-one'));
  const off = mkSrc({ ...SITE, indexable: false }, [art()]), o2 = tmp(); build(off, o2); assert.ok(!fs.existsSync(path.join(o2, 'sitemap.xml')));
});
await t('build: 검증 실패면 아무것도 쓰지 않음, 같은 업종 slug 중복 거절', () => {
  const out = tmp(); assert.throws(() => build(mkSrc(SITE, [art(), art({ slug: 'bad', category: 'clinic' })]), out), /검증 실패/); assert.deepEqual(fs.readdirSync(out), []);
  assert.throws(() => build(mkSrc(SITE, [art(), art()]), tmp()), /중복/);
  build(mkSrc(SITE, [art(), art({ category: 'cafe' })]), tmp());   // 다른 업종이면 같은 slug 가능
});
await t('build: 글을 지우면 낡은 생성 페이지만 지움(직접 만든 파일은 유지)', () => {
  const out = tmp(); build(mkSrc(SITE, [art(), art({ slug: 'old-one' })]), out);
  fs.writeFileSync(path.join(out, 'stay/mine.html'), '<html>직접 만든 파일</html>');
  const r = build(mkSrc(SITE, [art()]), out);
  assert.ok(r.removed.includes(path.join('stay', 'old-one.html'))); assert.ok(!fs.existsSync(path.join(out, 'stay/old-one.html'))); assert.ok(fs.existsSync(path.join(out, 'stay/mine.html')));
});
console.log(`\n${pass} pass, ${fails} fail`); process.exit(fails ? 1 : 0);
