// 견적서 금액 계산·표기 시험 (doc-calc.js, doc-data.js)
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../../doc-calc.js');
globalThis.window = {}; require('../../doc-data.js'); const D = globalThis.window.DOCS;
let pass = 0, fail = 0;
const t = (n, f) => { try { f(); pass++; console.log('PASS', n); } catch (e) { fail++; console.log('FAIL', n, e.message); } };

t('won / man formatting', () => { assert.equal(C.won(3960000), '3,960,000원'); assert.equal(C.man(3600000), '360만원'); assert.equal(C.man(2600000), '260만원'); assert.equal(C.man(1234567), '1,234,567원'); });
t('hangul amount reading', () => {
  assert.equal(C.hangul(3960000), '삼백구십육만'); assert.equal(C.hangul(3000000), '삼백만'); assert.equal(C.hangul(600000), '육십만');
  assert.equal(C.hangul(120345), '일십이만삼백사십오'); assert.equal(C.hangul(100000000), '일억'); assert.equal(C.hangul(0), '영');
});
t('items: unit × qty from the owner sheet (3,000,000×1 and 30,000×20)', () => {
  assert.deepEqual(D.items.map(i => [i.name, i.qty, i.unit]), [['다국어 웹블로그 구축·운영', 1, 3000000], ['브랜드 블로그 업로드', 20, 30000]]);
  const T = C.totals(D.items, { mode: 'none' }); assert.deepEqual(T.lines.map(l => l.amount), [3000000, 600000]); assert.equal(T.supply, 3600000); assert.equal(T.tax, 0); assert.equal(T.total, 3600000);
});
t('VAT extra 10%: supply 3,600,000 + 360,000 = 3,960,000', () => { const T = C.totals(D.items, D.vat); assert.equal(D.vat.mode, 'extra'); assert.equal(T.supply, 3600000); assert.equal(T.tax, 360000); assert.equal(T.total, 3960000); });
t('plans: 5개국어 first 2,000,000(+600,000), then 1,500,000(+600,000); 10개국어 3,000,000 / 2,000,000', () => {
  const rec = D.items.filter(i => i.recurring), P = C.plans(D.options, rec, D.vat);
  assert.deepEqual(P.map(p => [p.label, p.first, p.next]), [['5개국어', 2600000, 2100000], ['10개국어', 3600000, 2600000]]);
  assert.deepEqual(P.map(p => [p.firstWithVat, p.nextWithVat]), [[2860000, 2310000], [3960000, 2860000]]);
  assert.equal(D.options.find(o => o.base).id, 'ten');
});
t('plans without VAT mode keep supply amounts', () => { const P = C.plans(D.options, D.items.filter(i => i.recurring), { mode: 'none' }); assert.equal(P[1].firstWithVat, 3600000); });
t('data has no hand-typed totals that could drift (no 3,960,000 / 3,600,000 literals in doc-data.js)', () => { const src = require('node:fs').readFileSync(new URL('../../doc-data.js', import.meta.url), 'utf8'); assert.ok(!/3,?960,?000|3,?600,?000/.test(src)); });
console.log(pass, 'passed', fail ? fail + ' FAILED' : ''); process.exit(fail ? 1 : 0);
