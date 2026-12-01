// 랜딩의 요금제·제공 범위 섹션 + 히어로 사진 시험 (정적 파일을 직접 열어 확인)
const { chromium } = require('playwright');
const path = require('path');
const URL0 = 'file://' + path.resolve(__dirname, '../../landing.html');
let fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };

(async () => {
  const b = await chromium.launch();
  const open = async (query, cfg, w = 1280) => {
    const p = await b.newPage({ viewport: { width: w, height: 900 } }); const errs = []; p.on('pageerror', e => errs.push(String(e)));
    await p.route('**/cdn.jsdelivr.net/**', r => r.abort());
    if (cfg) await p.route('**/landing-config.js', async r => { const real = require('fs').readFileSync(path.resolve(__dirname, '../../landing-config.js'), 'utf8'); await r.fulfill({ contentType: 'application/javascript', body: real + '\n;(' + cfg.toString() + ')(window.LANDING);' }); });
    await p.goto(URL0 + (query || '')); await p.waitForTimeout(250); p._errs = errs; return p;
  };

  // 기본(스위치 꺼짐): 요금제는 숨김, 기존 화면은 그대로
  let p = await open('');
  ok('default: pricing section hidden, nav link hidden', await p.$eval('#pricing', e => e.hidden) && await p.$eval('#nav-pricing', e => e.hidden) && !(await p.isVisible('#pricing')));
  ok('default: FAQ unchanged (4 items), no placeholder marks anywhere', (await p.$$('#faq-list details')).length === 4 && (await p.$$('mark.ph')).length === 0);
  ok('default: existing CTAs/links intact', await p.$eval('.hero-cta', e => e.querySelector('a[href="#contact"]') && e.querySelector('a[href="diagnose.html"]')) && await p.$eval('#nav', e => !!e.querySelector('a[href="overseas-report.html"]') && !!e.querySelector('a[href="#faq"]')));
  // 히어로 사진
  ok('hero photo: real <img> with alt, size attrs, and visible "연출 이미지" caption (no text drawn into the image)', await p.$eval('.hero-photo', f => { const i = f.querySelector('img'); return i.alt.includes('연출 이미지') && i.getAttribute('width') === '1672' && i.getAttribute('height') === '941' && /연출 이미지이며 실제 고객 사례가 아닙니다/.test(f.querySelector('figcaption').textContent); }));
  ok('hero photo: loaded (natural size > 0) and not overflowing', await p.$eval('.hero-photo img', i => i.complete && i.naturalWidth > 0) && await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok('hero photo: mobile source uses the smaller file', await p.$eval('.hero-photo source', s => s.srcset === 'assets/egp-hero-small-business-960.webp'));
  ok('no page errors (default)', p._errs.length === 0); await p.close();

  // 미리보기 주소(?pricing=preview): 숨김 상태여도 편집용 초안이 보임
  p = await open('?pricing=preview');
  ok('preview: section + nav link visible', await p.isVisible('#pricing') && await p.isVisible('#nav-pricing'));
  ok('preview: 3 plan cards, middle one featured (chip "대표", purple button)', (await p.$$('.plan')).length === 3 && await p.$eval('.plan:nth-child(2)', e => e.classList.contains('featured') && !!e.querySelector('.plan-chip') && e.querySelector('.btn').classList.contains('brand')) && (await p.$$('.plan.featured')).length === 1);
  ok('preview: every card has price, summary, feature groups and a CTA to the existing contact form', await p.$$eval('.plan', cs => cs.every(c => c.querySelector('.plan-price') && c.querySelector('.plan-sum') && c.querySelectorAll('.plan-list li').length >= 2 && c.querySelector('a.btn').getAttribute('href') === '#contact')));
  ok('preview: placeholders [ ] highlighted + draft warning shown', (await p.$$('mark.ph')).length > 20 && await p.isVisible('#pr-draft'));
  ok('preview: prices are exactly the owner-decided values (월 25만원 / 월 130만원 / 월 250만원부터, 부가세 별도); no other numbers invented', await p.$$eval('.plan-price', es => JSON.stringify(es.map(e => [e.firstChild.textContent, e.querySelector('small').textContent])) === JSON.stringify([['월 25만원', '부가세 별도'], ['월 130만원', '부가세 별도'], ['월 250만원부터', '부가세 별도']])) && await p.$$eval('.plan-sum, .plan-list b', es => es.every(e => !/\d/.test(e.textContent))));
  ok('preview: tiers BASIC / STANDARD / PREMIUM with 기본형 / 확장형 / 맞춤형 badges', await p.$$eval('.plan', cs => cs.map(c => c.querySelector('.plan-tier').textContent + '/' + c.querySelector('.plan-name').textContent).join() === 'BASIC/기본형,STANDARD/확장형,PREMIUM/맞춤형'));
  ok('preview: compare table is keyboard-focusable region with 4 columns', await p.$eval('.pr-tw', e => e.tabIndex === 0 && e.getAttribute('role') === 'region') && (await p.$$('.pr-table thead th')).length === 4);
  ok('preview: steps 1..4 use only the confirmed process text; last step is a placeholder', await p.$$eval('#pr-steps li', ls => ls.length === 4 && ls[1].textContent.includes('업종, 대상 지역, 살펴볼 질문 범위') && ls[3].querySelector('mark.ph') !== null));
  ok('preview: FAQ gains 4 price/scope/period/materials items with placeholder answers', (await p.$$('#faq-list details')).length === 8 && (await p.$$('#faq-list details.pr-faq mark.ph')).length === 4);
  ok('preview: CTA buttons go to existing destinations', await p.$eval('.pr-cta', e => e.querySelector('a[href="#contact"]') && e.querySelector('a[href="diagnose.html"]')));
  await p.click('#plans .plan:nth-child(2) a'); await p.waitForTimeout(1200);
  ok('preview: card CTA scrolls to the contact form', await p.$eval('#contact', e => Math.abs(e.getBoundingClientRect().top) < 120));
  ok('desktop: 3 columns side by side, equal height', await p.$$eval('.plan', cs => { const r = cs.map(c => c.getBoundingClientRect()); return r[0].top === r[1].top && r[1].top === r[2].top && Math.abs(r[0].height - r[1].height) < 2 && r[0].right < r[1].left && r[1].right < r[2].left; }));
  ok('no page errors (preview)', p._errs.length === 0); await p.close();

  // 모바일: 한 열, 가로 넘침 없음, 비교표만 가로 스크롤 영역
  p = await open('?pricing=preview', null, 390);
  ok('mobile: cards stack in one column, button full width and tall enough to tap', await p.$$eval('.plan', cs => { const r = cs.map(c => c.getBoundingClientRect()); return r[0].left === r[1].left && r[0].bottom < r[1].top && r[1].bottom < r[2].top; }) && await p.$eval('.plan .btn', e => e.getBoundingClientRect().height >= 44 && e.getBoundingClientRect().width > 250));
  ok('mobile: no horizontal page scroll; compare table scrolls inside its own region', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1) && await p.$eval('.pr-tw', e => e.scrollWidth > e.clientWidth));
  ok('mobile: hero photo below the text box, not overflowing', await p.evaluate(() => { const a = document.querySelector('.hero-box').getBoundingClientRect(), b = document.querySelector('.hero-photo').getBoundingClientRect(); return b.top >= a.bottom && b.right <= innerWidth + 1; }));
  ok('mobile: nav menu includes 요금제 link after opening', await (async () => { await p.click('#menu-btn'); return p.isVisible('#nav-pricing'); })());
  await p.close();

  // SHOW_PRICING:true 이면 미리보기 주소 없이도 보임
  p = await open('', l => { l.SHOW_PRICING = true; });
  ok('SHOW_PRICING=true: visible without preview param', await p.isVisible('#pricing') && await p.isVisible('#nav-pricing')); await p.close();

  // 값이 확정돼 [ ] 가 없으면 초안 안내가 사라지고, 설정에 태그가 있어도 문자로만 표시(XSS)
  p = await open('', l => {
    l.SHOW_PRICING = true;
    l.PRICING = { title: '요금제', intro: '', plans: [0, 1, 2].map(i => ({ tier: i === 0 ? '<img src=x onerror="window.__x=1">' : '이름' + i, badge: '배지', price: '<b id="hack">1원</b>', priceNote: '', summary: '요약', features: [{ group: '구분', text: '내용' }], featured: i === 1, href: 'javascript:alert(1)' })), compare: [{ label: '항목', values: ['a', 'b', 'c'] }], steps: [{ t: '하나', d: '설명' }], faq: [{ q: '질문?', a: '답' }] };
  });
  ok('XSS: markup in config is shown as text', (await p.evaluate(() => window.__x)) === undefined && (await p.$('#hack')) === null && (await p.$eval('#plans', e => e.textContent.includes('<img src=x'))));
  ok('unsafe href (javascript:) falls back to the contact form', await p.$$eval('.plan a.btn', as => as.every(a => a.getAttribute('href') === '#contact')));
  ok('no placeholders -> draft warning hidden, no yellow marks', !(await p.isVisible('#pr-draft')) && (await p.$$('mark.ph')).length === 0);
  ok('no page errors (custom config)', p._errs.length === 0); await p.close();

  await b.close();
  console.log(fail ? fail + ' FAILED' : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
