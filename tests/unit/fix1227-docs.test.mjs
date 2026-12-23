// 열한 번째 버그 찾기 · 계획·품의·문서 — 예시는 지어낸 것. 화면은 tests/e2e/fix1227-docs.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
class LS { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
globalThis.localStorage ||= new LS();
globalThis.document ||= { addEventListener() {}, dispatchEvent() {}, querySelector: () => null };
globalThis.window ||= globalThis;
const { readIntake } = await import('../../web/menus/purchase/intake.js');
const { checkPurchase, freshRelated, emptyForm } = await import('../../web/menus/purchase/rules.js');
const { normInfo, followSchool } = await import('../../web/menus/etc/multi-model.js');
const T = (...lines) => lines.join('\n');
const row = it => `${it.name}${it.spec ? `|${it.spec}` : ''} ${it.qty}${it.unit || ''}×${it.price}`;
const read = async t => { const r = await readIntake({ text: t, noAI: true }); return [r.items.map(row).join(' ; '), r.fields.total || '', r.missed.length].join(' / '); };

test('다면평가 학교 이름: 손대지 않았으면 설정을 따르고, 고친 이름은 지킴', () => {
  const i = followSchool(normInfo({}), '새싹초등학교');
  assert.equal(i.school, '새싹초등학교');
  assert.equal(followSchool(normInfo(JSON.parse(JSON.stringify(i))), '한빛초등학교').school, '한빛초등학교');
  // 고친 이름·설정에 이름이 없을 때는 그대로
  assert.equal(followSchool(normInfo({ ...i, school: '새싹초 병설유치원' }), '한빛초등학교').school, '새싹초 병설유치원');
  assert.equal(followSchool(normInfo(i), '').school, '새싹초등학교');
  // 예전 자료(표시 없음): 지금 설정과 같으면 앱이 채운 값으로 보고, 다르면 고친 것인지 몰라 그대로
  assert.equal(followSchool(normInfo({ school: '새싹초등학교' }), '새싹초등학교').schoolAuto, '새싹초등학교');
  assert.equal(followSchool(normInfo({ school: '옛날초등학교' }), '새싹초등학교').school, '옛날초등학교');
});

test('관련 칸의 빈 자리(학교 이름·연도)만 지금 값으로', () => {
  const c = { school: '새싹초등학교', year: 2027 };
  assert.equal(freshRelated('xx초등학교-xxxxx(2026. xx. xx.) 「과학의 날 계획」', c), '새싹초등학교-xxxxx(2027. xx. xx.) 「과학의 날 계획」');
  assert.equal(freshRelated('새싹초등학교-xxxxx(2026. xx. xx.)', c), '새싹초등학교-xxxxx(2027. xx. xx.)');
  for (const t of ['새싹초등학교-1234(2026. 3. 5.) 「과학의 날 계획」', '', '2026학년도 과학의 날 계획']) assert.equal(freshRelated(t, c), t);
  assert.equal(freshRelated('교무부-xxxxx(2026. xx. xx.)', c), '교무부-xxxxx(2027. xx. xx.)');
});

test('금액이 아닌 수(주문번호·사업자번호·인원, 수량인지 모르는 작은 수)는 품목이 되지 않음', async () => {
  assert.equal(await read(T('주문번호 2026110312345', '색종이 10묶음 3,000원', '풀 20개 500')), '색종이 10묶음×3000 ; 풀 20개×500 /  / 1');
  for (const t of ['사업자등록번호 1234567890', '참가 인원 120', '학생 수 250', '색종이 10', '상품코드 12345']) assert.equal(await read(t), ' /  / 1', t);
  // 「원」 없이 적은 금액은 지금처럼
  assert.equal(await read(T('아두이노 Uno 25000', '전기 코드 5000', '공책 100쪽 2000')), '아두이노 Uno 1×25000 ; 전기 코드 1×5000 ; 공책 100쪽 1×2000 /  / 0');
});

test('금액 같은 열이 둘인 표: 줄 합계가 금액, 하나 값이 단가', async () => {
  assert.equal(await read(T('상품명\t상품금액\t수량\t주문금액', '줄넘기\t5,000원\t20\t100,000원')), '줄넘기 20×5000 /  / 0');
  assert.equal(await read(T('품명\t수량\t금액\t총액', '풀\t10\t500\t5,000', '가위\t5\t1,000\t5,000', '합계\t\t\t10,000')), '풀 10×500 ; 가위 5×1000 /  / 0');
  assert.equal(await read(T('상품명\t옵션\t수량\t상품금액\t옵션금액\t합계', '티셔츠\tXL\t10\t10,000\t1,000\t110,000')), '티셔츠|XL 10×11000 /  / 0');
  assert.equal(await read(T('품명\t수량\t금액', '풀\t10\t5,000')), '풀 10×500 /  / 0');
});

test('배송비 칸이 따로 있으면 배송비도 품목으로(결제금액에 이미 들었거나 합계에서 뺀 배송비는 아님)', async () => {
  assert.equal(await read(T('상품명\t판매가\t수량\t배송비', '줄넘기\t5,000원\t20\t3,000원', '공\t2,000원\t5\t무료')), '줄넘기 20×5000 ; 공 5×2000 ; 배송비 1건×3000 /  / 0');
  assert.equal(await read(T('상품명\t수량\t배송비\t결제금액', '줄넘기\t20\t3,000\t103,000')), '줄넘기 20×5150 /  / 0');
  assert.equal(await read(T('상품명\t판매가\t수량\t배송비\t합계', '줄넘기\t5,000\t20\t3,000\t100,000', '합계\t\t\t\t100,000')), '줄넘기 20×5000 /  / 0');
  assert.equal(await read(T('색종이 10묶음 3,000원', '총 배송비 0원')), '색종이 10묶음×3000 /  / 0');
  assert.equal(await read(T('색종이 10묶음 3,000원', '총 배송비 3,000원')), '색종이 10묶음×3000 ; 배송비 1건×3000 /  / 0');
});

test('나란한 두 단 품목 표는 둘째 단까지', async () => {
  assert.equal(await read(T('번호\t품명\t수량\t단가\t번호\t품명\t수량\t단가', '1\t풀\t10\t500\t3\t자\t5\t1,000', '2\t가위\t5\t1,000\t4\t공\t2\t3,000', '\t\t\t\t합계\t\t\t21,000')), '풀 10×500 ; 가위 5×1000 ; 자 5×1000 ; 공 2×3000 /  / 0');
});

test('줄마다 합한 금액을 적은 견적: 적힌 합계와 맞으면 금액 ÷ 수량', async () => {
  for (const t of [T('A4용지 5박스 115,000원', '볼펜 3다스 18,000원', '합계 133,000원'), T('A4용지\t5박스\t115,000', '볼펜\t3다스\t18,000', '합계\t\t133,000'), 'A4용지 5박스 115,000원, 볼펜 3다스 18,000원, 합계 133,000원'])
    assert.ok((await read(t)).startsWith('A4용지 5박스×23000 ; 볼펜 3다스×6000 /'), t);
  // 한 개 값으로 셈해야 합계가 맞거나, 합계가 없으면 지금처럼
  assert.equal(await read(T('색종이 10묶음 3,000원', '풀 20개 500원', '합계 40,000원')), '색종이 10묶음×3000 ; 풀 20개×500 / 40000 / 0');
  assert.equal(await read('색종이 10묶음 3,000원'), '색종이 10묶음×3000 /  / 0');
});

test('「산출식」 칸도 산출 근거로, 「V.A.T」 줄은 품목이 아님', async () => {
  assert.equal(await read(T('내역\t산출식\t금액', '탁구공\t6,500원 × 10팩\t65,000')), '탁구공 10팩×6500 /  / 0');
  assert.equal(await read(T('품명\t수량\t단가\t금액', '현수막\t2\t45,000\t90,000', 'V.A.T\t\t\t9,000', '합계\t\t\t99,000')), '현수막 2×45000 / 99000 / 0');
});

test('「부가세 별도」 견적은 알려 줌(세액 줄·칸이 있으면 이미 셈에 들어감)', async () => {
  const out = async t => !!(await readIntake({ text: t, noAI: true })).vatOut;
  assert.equal(await out(T('현수막 1장 45,000원', '※ 부가세 별도')), true);
  assert.equal(await out(T('품명\t수량\t단가(VAT 별도)', '현수막\t2\t45,000')), true);
  assert.equal(await out(T('품명\t수량\t단가\t금액\n현수막\t2\t45,000\t90,000\n부가세\t\t\t9,000\n합계\t\t\t99,000\n(부가세 별도)')), false);
  assert.equal(await out('현수막 1장 45,000원(부가세 포함)'), false);
  const f = { ...emptyForm('goods'), items: [{ name: '현수막', qty: '2', price: '45000' }] };
  assert.ok(checkPurchase({ ...f, vat: false }).warnings.some(w => w.includes('99,000원')));
  assert.ok(!checkPurchase(f).warnings.some(w => w.includes('부가세')));
});

test('문서 다듬기: 글상자 제목과 표가 걸린 문단의 글도 줄로 보이고 바뀜(예전에는 「2026학년도」가 그대로 남았음), 표 칸과 함께 고쳐도 둘 다 남음', async () => {
  const { makeHwpx } = await import('../../web/core/hwpx.js'), { unzip, zipStore } = await import('../../web/core/zip.js');
  const { readForm, checkXml } = await import('../../web/core/hwpx-form.js'), { writeHwpx } = await import('../../web/core/hwpx-edit.js');
  const { startItems, swapItems, editsOf, applyChanges, changesOf } = await import('../../web/menus/etc/docedit-model.js');
  const files = await unzip(new Uint8Array(await makeHwpx({ title: '계획', blocks: [{ type: 'p', text: '1. 2026학년도 목적' }, { type: 'table', rows: [['2026학년도', '내용'], ['가', '나']] }, { type: 'p', text: '끝' }] })));
  const sec = 'Contents/section0.xml';
  let xml = new TextDecoder().decode(files.get(sec));
  // 「1. … 목적」 문단에 제목 글상자와 표를 걺
  const end = xml.indexOf('</hp:t>', xml.indexOf('1. 2026학년도 목적')) + 7, tbl = xml.slice(xml.indexOf('<hp:tbl'), xml.indexOf('</hp:tbl>') + 9);
  const box = '<hp:rect id="900"><hp:drawText><hp:subList id=""><hp:p id="901" paraPrIDRef="0" styleIDRef="0"><hp:run charPrIDRef="0"><hp:t>2026학년도 독서 교육 계획</hp:t></hp:run></hp:p></hp:subList></hp:drawText></hp:rect>';
  xml = xml.slice(0, end) + box + tbl + xml.slice(end);
  const u8 = zipStore([...files].map(([name, data]) => ({ name, data: name === sec ? xml : data })));
  const form = await readForm(u8, { all: true }), items = startItems(form.lines);
  assert.deepEqual(items.slice(1, 4).map(x => [x.where || '', x.text]), [['', '1. 2026학년도 목적'], ['글상자', '2026학년도 독서 교육 계획'], ['표 칸', '2026학년도']]);
  const text = async bytes => { const f = await readForm(bytes, { all: true }); f.secs.forEach(s => checkXml(s.xml)); return f.lines.map(l => l.text); };
  const r = swapItems(items, '2026학년도', '2027학년도');
  assert.equal(r.n, 4);
  assert.ok(!(await text(writeHwpx(form, editsOf(r.items)).bytes)).join('\n').includes('2026학년도'));
  // 표가 걸린 문단은 지우고 그 표 칸은 고침 → 문단 글만 비고 표 칸은 고친 글
  const edited = applyChanges(items, [{ id: 2, op: 'delete' }, { id: 4, op: 'replace', text: '올해' }, { id: 3, op: 'replace', text: '새 제목' }]);
  assert.equal(changesOf(edited).find(c => c.id === 3).where, '글상자');
  const w = writeHwpx(form, editsOf(edited)), got = await text(w.bytes);
  assert.deepEqual(w.warn, []);
  assert.ok(got.includes('새 제목') && got.includes('올해') && !got.some(t => t.includes('목적')), got.join(' / '));
  // 양식 채우기가 쓰는 줄은 예전 그대로
  assert.ok(!(await readForm(u8)).lines.some(l => l.text.includes('독서 교육 계획')));
});

test('계획 초안 검토: 칸 글을 앞 4,000자만 보내 [검토 안 쓰기]가 뒷부분을 지우지 않게 — 통째로 보내고, 너무 긴 고친 글은 버림', async () => {
  const doc = globalThis.document; delete globalThis.document; // 화면 파일은 화면이 없으면 그리지 않음
  const { planReviewPrompt, normPlanReview, MAX_PLAN_SEC } = await import('../../web/core/ai-review.js');
  globalThis.document = doc;
  const text = '가'.repeat(6000) + ' 9. 예산: 1,500,000원';
  assert.ok(planReviewPrompt('계획', [{ key: 'plan', label: '계획서', text }], '').includes('9. 예산: 1,500,000원'));
  const fix = n => normPlanReview({ items: [{ section: 'plan', problem: '학년도', fix: '나'.repeat(n) }] }, ['plan']);
  assert.equal(fix(6000)[0].fix.length, 6000);
  assert.equal(fix(MAX_PLAN_SEC + 5).length, 0);
});
