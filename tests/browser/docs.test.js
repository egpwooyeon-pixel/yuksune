// 견적서(quote.html)·제안서(proposal.html) 화면 시험 — 정적 파일을 직접 열어 확인
const { chromium } = require('playwright');
const path = require('path');
const ROOT = 'file://' + path.resolve(__dirname, '../..') + '/';
let fail = 0;
const ok = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };

(async () => {
  const b = await chromium.launch();
  const open = async (page, query, w = 1100) => { const p = await b.newPage({ viewport: { width: w, height: 900 } }); p._errs = []; p.on('pageerror', e => p._errs.push(String(e))); await p.route('**/cdn.jsdelivr.net/**', r => r.abort()); await p.goto(ROOT + page + (query || '')); await p.waitForSelector('html[data-ready="1"]'); return p; };
  const text = (p, sel) => p.$eval(sel, e => e.textContent);

  // ----- 견적서 -----
  let p = await open('quote.html', '?client=%EC%98%88%EC%8B%9C%EC%9D%98%EC%9B%90&person=%ED%99%8D%EA%B8%B8%EB%8F%99&date=2026-12-01&no=Q-2026-001&validity=2026.12.31');
  const q = await text(p, '#doc');
  ok('quote: header values come from the address (client, person, date, no, validity)', ['예시의원', '홍길동', '2026.12.01', 'Q-2026-001', '2026.12.31'].every(s => q.includes(s)));
  ok('quote: issuer info from config.js (company name, 사업자번호)', ['주식회사 이지피', '653-87-02666'].every(s => q.includes(s)));
  ok('quote: line items match the owner sheet (3,000,000 x1 ; 30,000 x20 = 600,000)', await p.$$eval('table.items tr.item', rs => rs.length === 2 && rs[0].textContent.includes('3,000,000원') && rs[1].textContent.includes('20') && rs[1].textContent.includes('30,000원') && rs[1].textContent.includes('600,000원')));
  ok('quote: totals 3,600,000 / 360,000 / 3,960,000 and big box 일금 삼백구십육만원정', await p.$eval('.tot', e => ['3,600,000원', '360,000원', '3,960,000원'].every(s => e.textContent.includes(s))) && (await text(p, '.sum-v')).includes('일금 삼백구십육만원정 (₩3,960,000)'));
  ok('quote: plan table 5개국어 2,600,000/2,100,000 and 10개국어 3,600,000/2,600,000 (+VAT small print)', await p.$eval('table.plans', e => ['2,600,000원', '2,100,000원', '3,600,000원', '2,860,000원', '3,960,000원'].every(s => e.textContent.includes(s)) && e.textContent.includes('10개국어 (기본안)')));
  ok('quote: item 1 wording follows the revised sheet (문서 작업 1,500건 / 홈페이지 블로그 다국적 배포 200건; 개발·서버비·네이버·구글 등록비 포함)', await p.$eval('table.items', e => e.textContent.includes('월 문서 작업 1,500건 / 홈페이지 블로그 다국적 배포 200건') && e.textContent.includes('첫 달 개발·서버비, 네이버·구글 등록비 포함')));
  ok('quote: every item has a plain-language 쉽게 말하면 line', (await p.$$('.easy')).length === 2);
  ok('quote: no-guarantee and 의료광고 notes present; no guarantee wording', (await text(p, '.notes')).includes('보장하지 않습니다') && (await text(p, '.notes')).includes('의료광고 규정') && !/상위노출\s*(보장|확약)|효과 보장/.test(q));
  ok('quote: 검색 노출 작업 wording (owner-clarified): states the goal and that ranking is not guaranteed; no leftover 트래픽작업 wording', q.includes('웹사이트 검색 노출 작업') && q.includes('순위 자체는 보장하지 않습니다') && !q.includes('트래픽작업') && !q.includes('유입 확대'));
  ok('quote: placeholders highlighted + draft banner shown on screen', (await p.$$('mark.ph')).length >= 6 && await p.isVisible('#draft'));
  ok('quote: wide tables are focusable regions with unique labels', await p.$$eval('.tw', ws => ws.length === 2 && new Set(ws.map(w => w.getAttribute('aria-label'))).size === 2 && ws.every(w => w.tabIndex === 0 && w.getAttribute('role') === 'region')));
  ok('quote: title uses client; nav keeps the query and marks current page', (await p.title()).includes('예시의원') && await p.$eval('.bar nav a[aria-current]', a => a.textContent === '견적서') && await p.$eval('.bar nav a:not([aria-current])', a => a.getAttribute('href').startsWith('proposal.html?client=')));
  await p.emulateMedia({ media: 'print' });
  ok('print: toolbar and draft banner hidden; placeholders still marked', !(await p.isVisible('.bar')) && !(await p.isVisible('#draft')) && (await p.$$('mark.ph')).length >= 6);
  ok('quote: no page errors', p._errs.length === 0); await p.close();

  // 주소로 넣은 값은 문자로만 표시(XSS), 길이·형식 제한
  p = await open('quote.html', '?client=' + encodeURIComponent('<img src=x onerror="window.__x=1"><b id="hack">') + '&date=2026-13-99&no=' + 'N'.repeat(80));
  const meta = await text(p, '.meta');
  ok('XSS: client markup is text; bad date falls back; long number truncated', (await p.evaluate(() => window.__x)) === undefined && (await p.$('#hack')) === null && (await text(p, '#doc')).includes('<img src=x') && /\d{4}\.\d{2}\.\d{2}/.test(meta) && meta.includes('N'.repeat(30)) && !meta.includes('N'.repeat(31)));
  await p.close();

  p = await open('quote.html');
  ok('quote without params: client/person/number/validity are placeholders', await p.$$eval('.parties mark.ph, .doc-h mark.ph', m => m.length >= 3 && m.some(x => x.textContent === '[고객사명]'))); await p.close();

  // ----- 제안서 -----
  p = await open('proposal.html', '?client=%EC%98%88%EC%8B%9C%EC%9D%98%EC%9B%90');
  const pr = await text(p, '#doc');
  ok('proposal: required sections in order', JSON.stringify(await p.$$eval('.psec h2', h => h.map(x => x.textContent))) === JSON.stringify(['한눈에 보기', '왜 필요한가요?', '무엇을 해드리나요?', '어려운 말, 쉽게 풀어 드립니다', '이렇게 진행됩니다', '비용', '미리 알아 두실 점', '다음 단계']));
  ok('proposal: cover names client; summary shows computed prices (360만원, 260만원; 5개국어 260만원/210만원)', pr.includes('예시의원') && await p.$eval('.cards3', e => ['360만원', '260만원', '5개국어는 첫 달 260만원', '월 210만원'].every(s => e.textContent.includes(s))));
  ok('proposal: cost table equals the quote plan table', await p.$eval('table.plans', e => ['2,600,000원', '2,100,000원', '3,600,000원'].every(s => e.textContent.includes(s))));
  ok('proposal: first-month step and item 04 follow the revised sheet', pr.includes('개발·서버비와 네이버·구글 등록비가 이 달에 포함됩니다') && pr.includes('월 1,500건의 문서 작업과 홈페이지 블로그 다국적 배포 200건') && pr.includes('검색에서 잘 보이게 하기'));
  ok('proposal: glossary explains SEO / GEO·AEO / 크롤링 / 배포 / 언론배포', await p.$$eval('.gloss dt', d => ['SEO', 'GEO · AEO', '크롤링', '배포', '검색 등록', '언론배포'].every(t => d.some(x => x.textContent === t))));
  const stripped = pr.replace(/보장하지 않습니다|보장하지는 않습니다|보장하는 숫자가 아닙니다|순위 자체는 보장하지 않습니다/g, '');
  ok('proposal: no guarantee language; states what is NOT guaranteed', !/보장합니다|확실히 노출|1위|매출이/.test(stripped) && !/상위\s*노출(을|이)?\s*(보장|확약)/.test(stripped) && pr.includes('보장하지 않습니다'));
  ok('proposal: placeholders for unconfirmed items', ['[배포 채널 확인]', '[보고 시점·방식 확인]', '[확인 필요]', '[확인 담당·절차]'].every(s => pr.includes(s)));
  ok('proposal: no page errors', p._errs.length === 0); await p.close();

  // ----- 모바일 -----
  for (const pg of ['quote.html', 'proposal.html']) {
    p = await open(pg, '', 390);
    ok('mobile ' + pg + ': no horizontal page scroll', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    ok('mobile ' + pg + ': cards/steps stack in one column, parties stack', await p.$$eval('.cards3 .card, .cards2 .card, .flow3 li', cs => cs.length === 0 || cs.every(c => c.getBoundingClientRect().left === cs[0].getBoundingClientRect().left)) && await p.$$eval('.party', ps => ps.length === 0 || ps[0].getBoundingClientRect().bottom <= ps[1].getBoundingClientRect().top));
    await p.close();
  }
  await b.close();
  console.log(fail ? fail + ' FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
