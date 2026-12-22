// 아홉 번째 버그 찾기 · 계획·품의(글·표에서 금액 읽기, 고친 글 표시, 한글 파일 글자) — 예시는 지어낸 것. 화면은 tests/e2e/fix1224-plan.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
class LS { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
globalThis.localStorage ||= new LS();
globalThis.document ||= { addEventListener() {}, dispatchEvent() {}, querySelector: () => null };
globalThis.window ||= globalThis;
const { parseLines, tableItems, readIntake, normIntake } = await import('../../web/menus/purchase/intake.js');
const { findItems, isTotalName } = await import('../../web/core/sheet.js');
const EM = await import('../../web/menus/plan/event-model.js');
const YM = await import('../../web/menus/plan/year-model.js');
const RM = await import('../../web/menus/plan/report-model.js');
const { makeHwpx } = await import('../../web/core/hwpx.js');
const { unzip } = await import('../../web/core/zip.js');
const { esc: formEsc } = await import('../../web/core/hwpx-form.js');
const row = it => `${it.name}${it.spec ? `|${it.spec}` : ''} ${it.qty}${it.unit || ''}×${it.price}`;
const line = t => { const r = parseLines(t); return r.items.map(row).join(' ; ') + (r.missed.length ? `{못읽음 ${r.missed.length}}` : ''); };

test('규격 × 수량에 금액이 하나면(「물티슈 100매 x 20개 24,000원」) 한 개 값인지 몰라 못 읽은 줄, 적혀 있으면 그대로', () => {
  for (const t of ['물티슈 100매 x 20개 24,000원', '물티슈 100매x20개 24,000원', '물티슈 20개 x 100매 24,000원', '생수 500ml x 40병 8,000원', '물 500ml×20병 10,000원']) assert.equal(line(t), '{못읽음 1}', t);
  for (const t of ['물티슈 100매 x 20개 개당 1,200원', '물티슈 100매 x 20개 1,200원씩', '물티슈 100매 x 20개 @1,200', '물티슈 100매 x 20개 총 24,000원', '물티슈 100매 x 20개 = 24,000원',
    '물티슈 100매 x 20개 1,200원 24,000원', '물티슈 100매 × 20개 × 1,200원', '물티슈 100매 20개 1,200원', '물티슈 100매x20개 총 24,000원']) assert.equal(line(t), '물티슈|100매 20개×1200', t);
  // 규격끼리의 곱(「80g×500매」)·크기는 그대로
  assert.equal(line('A4용지 80g×500매 5박스 25,000원'), 'A4용지|80g 500매 5박스×25000');
  assert.equal(line('도화지(8절) 100매 × 80원'), '도화지(8절) 100매×80');
  // 다른 줄은 읽음
  assert.equal(line('색종이 10묶음 3,000원\n물티슈 100매 x 20개 24,000원'), '색종이 10묶음×3000{못읽음 1}');
});

test('괄호 안에만 수량이 둘 넘는 줄(「간식(과자 25개, 음료 25개) 75,000원」): 총액이면 총액만 맞게, 모르면 못 읽은 줄', () => {
  assert.equal(line('간식(과자 25개, 음료 25개) 75,000원'), '{못읽음 1}');
  assert.equal(line('간식(과자 25개, 음료 25개) 총 75,000원'), '간식|과자 25개, 음료 25개 1×75000');
  assert.equal(line('학용품(연필 10자루, 공책 5권) 총 15,000원'), '학용품|연필 10자루, 공책 5권 1×15000');
  assert.equal(line('간식(과자 25개, 음료 25개) 3,000원씩 75,000원'), '간식|과자 25개, 음료 25개 25×3000');
  assert.equal(line('볼펜(검정 10개, 빨강 5개) 1,000원 15,000원'), '볼펜|검정 10개, 빨강 5개 15개×1000');
  assert.equal(line('볼펜(검정 10개, 빨강 5개) 개당 1,000원'), '볼펜|검정 10개, 빨강 5개 15개×1000');
  assert.equal(line('공책(5권) 1,000원'), '공책 5권×1000');
});

test('「= 30,000원」은 모두 합한 값, 한 줄 끝 「총 103,000원」은 앞의 품목·배송비의 합', () => {
  assert.equal(line('색종이 10묶음 = 30,000원'), '색종이 10묶음×3000');
  assert.equal(line('색종이 10묶음 단가 = 3,000원'), '색종이 10묶음×3000');
  assert.equal(line('A4용지 5박스 20,000원, 배송비 3,000원, 총 103,000원'), 'A4용지 5박스×20000 ; 배송비 1건×3000');
  assert.equal(line('색종이 10묶음 총 30,000원'), '색종이 10묶음×3000');
});

test('반품·할인처럼 빼는 수가 든 줄은 더하지 않고 못 읽은 줄로(줄글·표·머리줄 없는 표)', () => {
  for (const t of ['색종이 -2개 3,000원', '색종이 10묶음 -3,000원', '반품 색종이 2묶음 -3,000원', '물감 △6,000원']) assert.equal(line(t), '{못읽음 1}', t);
  assert.equal(line('- 색종이 10묶음 3,000원\n색종이 - 10묶음 - 3,000원'), '색종이 10묶음×3000 ; 색종이 10묶음×3000');
  const H = '품명\t수량\t단가\t금액\nA4용지\t5\t20,000\t100,000\n';
  for (const r of ['색종이(반품)\t-2\t3,000\t-6,000', '물감 반품\t2\t3,000\t-6,000', '할인\t1\t-5,000\t-5,000', '쿠폰 할인\t\t\t5,000', '카드 할인\t\t\t△5,000', '에누리\t\t\t(5,000)']) {
    const t = tableItems(H + r);
    assert.deepEqual([t.items.map(row), t.missed.length], [['A4용지 5×20000'], 1], r);
  }
  const t = tableItems('A4용지\t5\t20,000\t100,000\n색종이\t-2\t3,000\t-6,000');
  assert.deepEqual([t.items.map(row), t.missed.length], [['A4용지 5×20000'], 1]);
  // 합계·부가세 줄은 못 읽은 줄로 세지 않음, 다른 곳(행사 예산 등)이 부르던 모양은 그대로(배열)
  assert.deepEqual(tableItems(H + '소계\t\t\t100,000\n부가세\t\t\t10,000\n합계\t\t\t110,000').missed, []);
  assert.equal(findItems([['품명', '수량', '단가'], ['색종이', '10', '3,000'], ['할인', '1', '-500']]).length, 1);
  assert.ok(isTotalName('에누리') && !isTotalName('할인 색종이'));
});

test('견적서 파일(CSV)의 할인·반품 줄도 못 읽은 줄로 알려 줌, AI가 음수로 읽은 줄은 더하지 않음', async () => {
  const r = await readIntake({ file: new File(['품명,수량,단가,금액\nA4용지,5,"20,000","100,000"\n색종이(반품),-2,"3,000","-6,000"\n할인,1,"-5,000","-5,000"\n합계,,,"89,000"\n'], '견적서.csv') });
  assert.deepEqual([r.items.map(row), r.missed.length], [['A4용지 5×20000'], 2]);
  const n = normIntake({ items: [{ name: 'A4용지', qty: 5, price: 20000 }, { name: '색종이(반품)', qty: -2, price: 3000 }, { name: '물감 환불', qty: 1, price: -6000 }] });
  assert.deepEqual([n.items.map(row), n.off.length], [['A4용지 5×20000'], 2]);
});

test('AI가 예산 금액을 「50만원」「15만 원」「5천원」으로 줘도 0원이 되지 않음(행사계획·연간계획), 예산 칸도', () => {
  const [o] = EM.normOptions([{ label: '새로운 안', timetable: [{ time: '09:00', activity: '개회식' }], budget: [{ name: '간식', amount: '15만 원' }, { name: '현수막', amount: '45,000원' }, { name: '상품', amount: 30000 }] }]);
  assert.deepEqual(o.budget.map(b => b.amount), [150000, 45000, 30000]);
  const d = YM.normDraft({ purpose: '목적', budget: [{ name: '재료', amount: '50만원' }, { name: '간식', amount: '5천원' }, { name: '반납', amount: -3000 }, { name: '미정', amount: '미정' }] });
  assert.deepEqual(d.budget.map(b => b.amount), [500000, 5000, -3000, 0]);
  assert.deepEqual(['50만', '1,200,000', '3만 5천원', ''].map(YM.num), [500000, 1200000, 35000, 0]);
});

test('결과 보고·행사 설문: 손으로 고쳤다는 표시가 저장되고, 표시가 없던 때 저장한 글은 고친 것으로 봄', () => {
  const base = { id: 'rpX', sources: [], memo: '', letter: { title: '', body: '' }, captions: [] };
  const edited = x => { RM.saveCurrent({ ...base, ...x }); return RM.getCurrent().edited; };
  assert.deepEqual([edited({ r: { name: '과학의 날' }, edited: true }), edited({ r: { name: '과학의 날' }, edited: false }), edited({ r: { name: '과학의 날' } }), edited({ r: null })], [true, false, true, false]);
  const sv = s => EM.saveEvent({ ...EM.newEvent(), name: '운동회', survey: s }).survey.edited;
  assert.deepEqual([sv({ report: '보고서', edited: false }), sv({ report: '보고서', edited: true }), sv({ report: '보고서' }), sv({ formUrl: 'https://forms.gle/a' })], [false, true, true, false]);
});

test('한글·워드 파일: XML에 쓸 수 없는 글자(PDF에서 복사한 글의 U+FFFE 등)는 빼서 파일이 열림', async () => {
  const bad = '과학\uFFFE 실험 & <안전>\u0001 점검\uFFFF';
  const z = await unzip(makeHwpx({ title: bad, blocks: [{ type: 'p', text: bad }, { type: 'table', head: true, rows: [['항목', bad], [bad]] }] }));
  const xml = [...z].filter(([n]) => /\.(xml|hpf)$/.test(n)).map(([, b]) => new TextDecoder().decode(b)).join('\n');
  assert.ok(xml.includes('과학 실험 &amp; &lt;안전&gt; 점검') && !/[\u0001\uFFFE\uFFFF]/.test(xml));
  assert.equal(formEsc(bad), '과학 실험 &amp; &lt;안전&gt; 점검');
});
