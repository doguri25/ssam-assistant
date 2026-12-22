// 여덟 번째 버그 찾기 · 품의 넣기와 예산 장부 — 예시는 지어낸 것
import { test } from 'node:test';
import assert from 'node:assert/strict';
class LS { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
globalThis.localStorage ||= new LS();
globalThis.document ||= { addEventListener() {}, dispatchEvent() {}, querySelector: () => null };
globalThis.window ||= globalThis;
const { parseLines, tableItems, readIntake } = await import('../../web/menus/purchase/intake.js');
const { findItems } = await import('../../web/core/sheet.js');
const BM = await import('../../web/menus/purchase/budget-model.js');
const row = it => `${it.name}${it.spec ? `|${it.spec}` : ''} ${it.qty}${it.unit || ''}×${it.price}`;
const line = t => { const r = parseLines(t); return r.items.map(row).join(' ; ') + (r.missed.length ? ` {못읽음 ${r.missed.length}}` : ''); };
const table = t => tableItems(t).items.map(row).join(' ; ');

test('「소요예산: 금125,000원(금십이만오천원)」 같은 줄은 품목이 아니라 총액(합계가 두 배가 되지 않음)', () => {
  for (const t of ['소요예산: 금125,000원(금십이만오천원)', '소요예산: 금 125,000원정', '소요액 금125,000원', '구입 금액: 금 125,000원', '총 소요액: 금 125,000원정', '품의 금액 125,000원',
    '총 구입 예정 금액: 125,000원', '전부 합쳐서 125,000원', '이상 총 125,000원', '일금 125,000원정', '금 125,000원(금십이만오천원)']) {
    const r = parseLines(`색종이 10묶음 3,000원\n${t}`);
    assert.deepEqual([r.items.map(row), r.fields.total, r.missed], [['색종이 10묶음×3000'], '125000', []], t);
  }
  // 「금」으로 끝나는 다른 이름은 그대로 품목
  assert.equal(line('현금 100,000원\n예금 통장 3,000원\n황금 색종이 3,000원\n상금 50,000원'), '현금 1×100000 ; 예금 통장 1×3000 ; 황금 색종이 1×3000 ; 상금 1×50000');
});

test('도서 구입 표·쇼핑몰 표: 정가·할인가·판매가·권수 머리줄을 알아 수량과 단가가 바뀌지 않음', () => {
  const T = {
    '도서명\t저자\t출판사\t정가\t수량\t금액\n아홉 살 마음 사전\t박솔빛\t새싹\t12,000\t5\t60,000': '아홉 살 마음 사전|박솔빛 5×12000',
    '도서명\t저자\t출판사\t정가\t할인가\t수량\t금액\n아홉 살 마음 사전\t박솔빛\t새싹\t12,000\t10,800\t5\t54,000': '아홉 살 마음 사전|박솔빛 5×10800',
    '연번\t도서명\t저자\t출판사\tISBN\t정가\t권수\n1\t아홉 살 마음 사전\t박솔빛\t새싹\t9788912345678\t12,000\t5': '아홉 살 마음 사전|박솔빛 5×12000',
    '도서명\t출판연도\t가격\t수량\n아홉 살 마음 사전\t2024\t12,000\t5': '아홉 살 마음 사전 5×12000',
    '도서명\t정가\t수량\t할인율\t합계\n아홉 살 마음 사전\t12,000\t5\t10%\t54,000': '아홉 살 마음 사전 5×10800',
    '상품정보\t판매가\t수량\t합계\n색종이\t3,000원\t10\t30,000원': '색종이 10×3000',
    '상품명\t수량\t상품금액\n색종이\t10\t30,000': '색종이 10×3000',
    '품명\t개당 단가\t구입 수량\t합계\n색종이\t3,000\t10\t30,000': '색종이 10×3000',
    '제품명\t수량\t소비자가\t공급가\t합계\n색종이\t10\t3,500\t3,000\t30,000': '색종이 10×3000',
    '내용\t단가\t수량\t금액\n색종이\t3,000\t10\t30,000': '색종이 10×3000',
    // 머리줄 없이 단가를 먼저 적은 줄
    '색종이\t3,000\t10\t30,000': '색종이 10×3000',
    '색종이\t3,000원\t10': '색종이 10×3000',
    // 그대로인 것
    '노트북\t20\t1,200,000': '노트북 20×1200000',
    '가정통신문 인쇄\t1000\t50\t50,000': '가정통신문 인쇄 1000×50',
    '품명\t수량\t단가\t공급가액\t세액\n색종이\t10\t2,727\t27,273\t2,727': '색종이 10×3000'
  };
  for (const [t, want] of Object.entries(T)) assert.equal(table(t), want, t);
  // 인원·응답 수를 센 표의 「합계」는 금액이 아님
  assert.deepEqual(findItems([['항목', '1반', '2반', '합계'], ['만족', '12', '11', '23']]), []);
});

test('예산 표 「(단위: 천원)」·「금액(천원)」은 천 원 단위로(예전에는 강사비 200원)', () => {
  assert.equal(table('(단위: 천원)\n항목\t금액\n강사비\t200\n간식비\t50\n합계\t250'), '강사비 1×200000 ; 간식비 1×50000');
  assert.equal(table('항목\t산출 내역\t금액(천원)\n강사비\t100,000원 × 2시간\t200\n재료비\t일괄\t300'), '강사비 2시간×100000 ; 재료비 1×300000');
  assert.equal(table('(단위: 천원)\n항목\t금액\n강사비\t200,000'), '강사비 1×200000', '천 원이라 적고 원으로 쓴 표');
  assert.equal(table('(단위: 원)\n항목\t금액\n강사비\t200,000'), '강사비 1×200000');
});

test('곱이 셋인데 단가가 가운데·끝: 하나를 버리지 않음', () => {
  assert.equal(line('간식 25명×2,500원×2회'), '간식|25명×2회 50×2500');
  assert.equal(line('간식 25명×2,500원×2회=125,000원'), '간식|25명×2회 50×2500');
  assert.equal(line('간식 2회 × 25명 × 2,500원'), '간식|2회×25명 50×2500');
  assert.equal(line('학습지 인쇄 25명 × 10장 × 50원'), '학습지 인쇄|25명×10장 250×50');
  assert.equal(line('현장체험학습 버스 임차료 2대*450,000원*1회'), '현장체험학습 버스 임차료|2대×1회 2×450000');
  assert.equal(table('항목\t산출 근거\t금액\n강사비\t100,000원×2시간\t200,000\n간식비\t25명×2,500원=62,500원\t62,500\n다과비\t2,500원×25명×2회\t125,000'), '강사비 2시간×100000 ; 간식비 25명×2500 ; 다과비|25명×2회 50×2500');
  // 규격이 든 곱은 그대로
  assert.equal(line('우유 200ml × 25개 × 1,000원'), '우유|200ml 25개×1000');
});

test('「1박스(5권)」「3다스(36자루)」: 괄호 속 낱개 수가 아니라 괄호 밖이 수량', () => {
  assert.equal(line('A4용지 1박스(5권) 25,000원'), 'A4용지|5권 1박스×25000');
  assert.equal(line('볼펜 3다스(36자루) 7,200원'), '볼펜|36자루 3다스×7200');
  assert.equal(line('수학 교구 5세트 (세트당 4개) 35,000원'), '수학 교구|세트당 4개 5세트×35000');
  // 적은 두 금액이 괄호 속 수와 맞으면 그 수
  assert.equal(line('필통 2박스(50개) 1,000원 50,000원'), '필통 2박스 50개×1000');
});

test('「25개에 30,000원」은 총액, 「@1,200」은 단가, 세는 말 없는 곱은 못 읽은 줄', () => {
  assert.equal(line('가위 25개에 30,000원'), '가위 25개×1200');
  assert.equal(line('귤 5kg 2박스에 5만원'), '귤|5kg 2박스×25000');
  assert.equal(line('음료수 25개에 1,000원씩'), '음료수 25개×1000');
  assert.equal(line('사탕 100개에 10,000원짜리 2봉지'), '사탕 100개에 2봉지×10000');
  assert.equal(line('가위 25개 @1,200 = 30,000'), '가위 25개×1200');
  assert.equal(line('가위 25*1200=30,000'), '가위 25개×1200');
  assert.equal(line('가위 25*1200'), ' {못읽음 1}');
  assert.equal(line('가위 1200*25'), ' {못읽음 1}');
});

test('칸 이름을 붙여 쓴 줄(수량·단가·금액)과 소수로 시작하는 품명', () => {
  assert.equal(line('태블릿 거치대 수량 5개 단가 12,000원'), '태블릿 거치대 5개×12000');
  assert.equal(line('태블릿 거치대, 수량: 5, 단가: 12,000원'), '태블릿 거치대 5개×12000');
  assert.equal(line('태블릿 거치대 5개 단가: 12,000원 금액: 60,000원'), '태블릿 거치대 5개×12000');
  // 한 품목을 여러 줄로 나눠 적은 글은 「수량」「단가」라는 품목을 만들지 않고 못 읽은 줄로(AI가 읽음)
  assert.equal(line('품명: 색종이\n수량: 10\n단가: 3,000원'), ' {못읽음 3}');
  assert.equal(line('1.5V 건전지 20개 500원'), '1.5V 건전지 20개×500');
  assert.equal(line('1. 색종이 10개 3,000원\n2.풀 5개 500원'), '색종이 10개×3000 ; 풀 5개×500');
});

test('세로줄로 나눈 표(채팅·문서에서 옮긴 표)도 표로 읽음', async () => {
  const r = await readIntake({ text: '| 품명 | 수량 | 단가 |\n|---|---|---|\n| 색종이 | 10 | 3,000 |\n| 풀 | 5 | 500 |', noAI: true });
  assert.deepEqual([r.items.map(row), r.missed], [['색종이 10×3000', '풀 5×500'], []]);
  assert.deepEqual((await readIntake({ text: '태블릿 거치대 | 5 | 12,000', noAI: true })).items.map(row), ['태블릿 거치대 5×12000']);
});

test('빈칸으로 칸을 맞춘 목록: 화면이 멈추지 않고 표로 읽음', async () => {
  const S = ' '.repeat(24), t0 = Date.now();
  const r = await readIntake({ text: `색종이${S}10${S}3,000${S}30,000\n풀${S}5${S}500${S}2,500\n합계${S}32,500`, noAI: true });
  assert.deepEqual([r.items.map(row), r.missed], [['색종이 10×3000', '풀 5×500'], []]);
  parseLines(`색종이${S}10${S}3,000${S}30,000`);
  assert.ok(Date.now() - t0 < 2000, `${Date.now() - t0}ms`); // 예전에는 한 줄에 10초 넘게
  // 줄글이 섞이면 줄글 규칙으로
  assert.deepEqual((await readIntake({ text: '색종이   10묶음   3,000원\n풀 5개 500원', noAI: true })).items.map(row), ['색종이 10묶음×3000', '풀 5개×500']);
});

test('[장부에서 빼기] 한 품의는 저장할 때 되살아나지 않고, 다시 올림 표시·사업 고르기(back)면 들어감', () => {
  localStorage.clear();
  const q = { id: 'q1', project: 'bpA', title: '과학 실험 재료 구입', kind: 'goods', amount: 36000, date: '2026-12-23' };
  BM.upsertDraft(q); assert.equal(BM.listLedger().length, 1);
  BM.dropLine('q1'); BM.upsertDraft(q);
  assert.deepEqual(BM.listLedger(), []);
  BM.upsertDraft({ ...q, back: true }); assert.equal(BM.listLedger().length, 1);
  BM.upsertDraft({ ...q, amount: 40000 }); assert.equal(BM.listLedger()[0].amount, 40000);
});
