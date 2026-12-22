/* 2026-12-22 버그 찾기 — 품의·계획(확인 11건). 다시 생기지 않게. 예시는 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
const row = it => `${it.name}|${it.spec}|${it.unit}|${it.qty}|${it.price}`;
const rows = items => items.map(row).join(' ; ');
const names = items => items.map(x => x.name);
const sum = items => items.reduce((n, x) => n + Number(x.qty) * Number(x.price), 0);
const { parseLines, tableItems, normIntake } = await import('../../web/menus/purchase/intake.js');

test('[20] 「(VAT 포함)」「(부가세 포함)」이 붙은 품목과 「산소계·염소계」 물품은 합계 줄이 아님', async () => {
  const { isTotalName, findItems } = await import('../../web/core/sheet.js');
  const { normQuoteItems } = await import('../../web/menus/purchase/quote.js');
  const { normOptions } = await import('../../web/menus/plan/event-model.js');
  for (const s of ['노트북(VAT 포함)', '빔프로젝터(부가세 포함)', '노트북 VAT 포함', '노트북 부가세 10% 별도', '[VAT포함] 노트북', '산소계 표백제', '염소계 소독제', '친환경 산소계 세제', '간식(부가세 포함)']) assert.ok(!isTotalName(s), s);
  for (const s of ['합', '합계', '물품 소계', '물품소계', '1차 소계', '인건비소계', '예산 소계', '예산소계', '소계(VAT 포함)', '총 액(부가세 포함)', '총액 VAT 포함', '합계 VAT 별도', 'VAT 별도', '부가세 포함', '부가세 포함 금액', '금액(합계)', '납품 금액(부가세 포함)', '부가세(VAT)', 'VAT 10%', '공급가액 VAT 별도', '결제금액 부가세 포함'])
    assert.ok(isTotalName(s), s);
  const tbl = [['품명', '수량', '단가', '금액'], ['빔프로젝터(부가세 포함)', '1', '800000', '800000'], ['산소계 표백제', '3', '9000', '27000'], ['HDMI 케이블', '2', '7000', '14000'], ['합계(VAT 포함)', '', '', '841000']];
  const want = ['빔프로젝터(부가세 포함)', '산소계 표백제', 'HDMI 케이블'];
  assert.deepEqual(names(findItems(tbl)), want);
  assert.deepEqual(names(normQuoteItems(findItems(tbl))), want, '견적서 파일');
  assert.deepEqual(names(tableItems(tbl.map(r => r.join('\t')).join('\n')).items), want, '붙여 넣은 표');
  assert.deepEqual(names(tableItems('부가세 포함 노트북\t1\t1250000\n산소계 표백제\t3\t9000').items), ['부가세 포함 노트북', '산소계 표백제'], '머리줄 없는 표');
  assert.deepEqual(names(normIntake({ items: [{ name: '프린터(VAT 포함)', qty: 1, price: 300000 }, { name: '산소계 표백제', qty: 3, price: 9000 }, { name: '합계(VAT 포함)', qty: 1, price: 327000 }] }).items), ['프린터(VAT 포함)', '산소계 표백제']);
  assert.deepEqual(names(normOptions([{ label: '새로운 안', timetable: [{ time: '09:00', activity: '개회식' }], budget: [{ name: '산소계 표백제', amount: 50000 }, { name: '간식(부가세 포함)', amount: 120000 }, { name: '합계', amount: 170000 }] }])[0].budget), ['산소계 표백제', '간식(부가세 포함)']);
  let r = parseLines('노트북(VAT 포함) 1,250,000원\n마우스 2개 10,000원');
  assert.equal(sum(r.items), 1270000);
  assert.deepEqual([r.fields.total, r.missed], [undefined, []]);
  r = parseLines('산소계 표백제 12,000원\n고무장갑 5켤레 2,000원\n합계 22,000원(VAT 포함)');
  assert.deepEqual(names(r.items), ['산소계 표백제', '고무장갑']);
  assert.equal(r.fields.total, '22000');
});

test('[21] 「규격 + 단가 × 수」: 500ml·80g은 규격, 곱한 수가 수량', () => {
  for (const [t, want] of [['비커 500ml 4,500원 × 8', '비커|500ml||8|4500'], ['A4용지 80g 25,000원 × 5', 'A4용지|80g||5|25000'], ['생수 2L 1,200원 × 30', '생수|2L||30|1200'],
    ['종이컵 100매 2,000원 x 5', '종이컵|100매||5|2000'], ['비커 500ml 8 × 4,500원', '비커|500ml||8|4500'], ['비커 500ml 4,500원 × 8 총 36,000원', '비커|500ml||8|4500'],
    // 예전 꼴은 그대로
    ['비커 500ml 4,500원 x 8개', '비커|500ml|개|8|4500'], ['비커 500ml 4,500원 × 8 = 36,000원', '비커 500ml|||8|4500'], ['색지 100매 2,000원', '색지||매|100|2000'], ['현수막 45,000원 × 2', '현수막|||2|45000']])
    assert.equal(rows(parseLines(t).items), want, t);
});

test('[27] 줄글의 「총액·합 N원」「N원(총액)」은 단가가 아니라 총액', () => {
  for (const [t, want] of [['볼펜 10자루 총액 5,000원', '볼펜||자루|10|500'], ['볼펜 10자루 총액: 5,000원', '볼펜||자루|10|500'], ['볼펜 10자루 합 5,000원', '볼펜||자루|10|500'], ['볼펜 10자루 (합 5,000원)', '볼펜||자루|10|500'],
    ['생수 40병 20,000원(총액)', '생수||병|40|500'], ['생수 40병 20,000원 (합계)', '생수||병|40|500'], ['생수 40병 2만원(총 금액)', '생수||병|40|500'], ['볼펜 10자루 500원 5,000원(총액)', '볼펜||자루|10|500'],
    ['볼펜 10자루 합계 5,000원', '볼펜||자루|10|500'], ['볼펜 10자루 총 5,000원', '볼펜||자루|10|500'],
    // 「합」이 든 낱말·세는 말 앞의 「합」은 총액이 아님
    ['선물 종합 5,000원', '선물 종합|||1|5000'], ['견과 혼합 3봉 5,000원', '견과 혼합||봉|3|5000'], ['꽃 합 3종 5,000원', '꽃 합 3종|||1|5000']])
    assert.equal(rows(parseLines(t).items), want, t);
});

test('[28] 「단가 × 4명 × 3회」: 이어서 곱한 수를 모두 곱함(끝에 「= 금액」이 없어도)', async () => {
  const { checkPurchase, emptyForm } = await import('../../web/menus/purchase/rules.js');
  for (const [t, want] of [['다과 8,000원 × 4명 × 3회', '다과|4명×3회||12|8000'], ['강사비 50,000원 × 2시간 × 3회', '강사비|2시간×3회||6|50000'], ['강사비 5만원 × 2시간 × 3회', '강사비|2시간×3회||6|50000'],
    ['간식 2,000원 × 25명 × 2일', '간식|25명×2일||50|2000'], ['간식 2,000×25명×2일', '간식|25명×2일||50|2000'], ['다과 8,000원 × 4명 × 3팀', '다과|4명×3팀||12|8000'], ['간식 1인당 2,000원 × 25명 × 2일', '간식|25명×2일||50|2000'],
    ['다과 8,000원 × 4명 × 3회 총 96,000원', '다과|4명×3회||12|8000'], ['간식 2,000원 × 20명 × 2일 × 3팀', '간식|20명×2일×3팀||120|2000'],
    // 예전 꼴은 그대로
    ['강사비 50,000원 × 2시간 × 3회 = 300,000원', '강사비|2시간×3회||6|50000'], ['다과 8,000원 × 4명', '다과||명|4|8000'], ['하드보드지 4,500원 × 30×40cm', '하드보드지|30×40cm||1|4500'], ['제3회 발표회 다과 8,000원 × 4명', '제3회 발표회 다과||명|4|8000']]) {
    const r = parseLines(t);
    assert.equal(rows(r.items), want, t);
    assert.deepEqual(r.missed, [], t);
  }
  // 곱과 적은 금액이 다르면 못 읽은 줄로
  assert.equal(parseLines('다과 8,000원 × 4명 × 3회 총 90,000원').missed.length, 1);
  // 협의회 1인당 상한은 단위가 비어도 봄
  assert.ok(checkPurchase({ ...emptyForm('meeting'), items: parseLines('저녁 50,000원 × 4명 × 2회').items }).warnings.some(w => /협의회 상한/.test(w)));
});

test('[29] 괄호 속 배송비·정가가 물품 단가를 덮지 않고, 배송비는 한 줄로 나눔', () => {
  for (const [t, want] of [['색종이 10묶음 3,000원(배송비 2,500원 별도)', '색종이||묶음|10|3000 ; 배송비||건|1|2500'], ['색종이 10묶음 3,000원 배송비 2,500원', '색종이||묶음|10|3000 ; 배송비||건|1|2500'],
    ['색종이 10묶음 3,000원 + 택배비 3천원', '색종이||묶음|10|3000 ; 택배비||건|1|3000'], ['색종이 10묶음 30,000원(배송비 2,500원 포함)', '색종이||묶음|10|30000'],
    ['색종이 10묶음 30,000원 (정가 35,000원)', '색종이||묶음|10|30000'], ['색종이 10묶음 30,000원 정가 35,000원', '색종이||묶음|10|30000'], ['색종이 10묶음 (정가 3,500원 → 3,000원)', '색종이||묶음|10|3000'], ['색종이 10묶음 3,000원(빨강, 정가 3,500원)', '색종이 (빨강)||묶음|10|3000'],
    // 괄호 속이 단가·수량·총액이면 예전처럼
    ['색종이 10묶음 30,000원(개당 3,000원)', '색종이||묶음|10|3000'], ['공책 5권 3,000원(권당 600원)', '공책||권|5|600'], ['볼펜 3,000원(3개 9,000원)', '볼펜||개|3|3000'], ['볼펜 10자루 500원(총 5,000원)', '볼펜||자루|10|500'],
    ['풀 5개 1,000원, 배송비 3,000원', '풀||개|5|1000 ; 배송비||건|1|3000'], ['배송비 3,000원', '배송비||건|1|3000'], ['비커 10개 1,200원 = 12,000원', '비커||개|10|1200']]) {
    const r = parseLines(t);
    assert.equal(rows(r.items), want, t);
    assert.deepEqual(r.missed, [], t);
  }
  // 어느 것이 단가인지 모르는 두 금액은 못 읽은 줄로(AI·선생님이 봄)
  for (const t of ['색종이 10묶음 30,000원 35,000원', '볼펜 10자루 500원(부가세 50원 별도)']) {
    const r = parseLines(t);
    assert.deepEqual([r.items.length, r.missed], [0, [t]], t);
  }
});

test('[30] 행사 예산 칸 「1,500천원」「150만 5천원」 → 원(첫 금액)', async () => {
  const B = await import('../../web/menus/purchase/budget-model.js');
  for (const [t, want] of [['1,500천원', 1500000], ['1,500 천원', 1500000], ['예산 800천원 이내', 800000], ['150만 5천원', 1505000], ['150만 5,000원', 1505000], ['150만 원', 1500000], ['학교 예산 150만 원(강사비 50만 원)', 1500000], ['1,500,000원(강사비 50만원)', 1500000],
    ['1,500,000원', 1500000], ['2026학년도 예산 150만원', 1500000], ['1500000', 1500000], ['5천원', 5000], ['', 0], ['정하지 않음', 0]])
    assert.equal(B.firstWon(t), want, t);
  assert.equal(B.toWon('1,500천원'), 1500000);
  assert.equal(B.toWon('5천원'), 5000);
  assert.equal(B.toWon('1만 5천원'), 15000);
  assert.equal(B.toWon('500,000'), 500000);
});

test('[31] AI가 수량 「10개」·금액 「1만원」으로 답해도 그대로 읽음', async () => {
  const { normQuoteItems } = await import('../../web/menus/purchase/quote.js');
  const v = { items: [{ name: '색연필', qty: '10개', price: '4,500원' }, { name: '풀', unit: '통', qty: '20개', price: '1만원' }, { name: '자', qty: '3 EA', price: '1만 5천원' }, { name: '공책', qty: 5, price: 1000 }, { name: '지우개', qty: '', price: 500 }],
    shipping: [{ vendor: '', fee: '3천원' }] };
  const r = normIntake(v, 'image');
  assert.equal(rows(r.items), '색연필||개|10|4500 ; 풀||통|20|10000 ; 자||EA|3|15000 ; 공책|||5|1000 ; 지우개|||1|500');
  assert.equal(r.shipping[0].fee, 3000);
  assert.deepEqual(normQuoteItems(v).map(x => [x.unit || '', x.qty, x.price]), [['개', 10, 4500], ['통', 20, 10000], ['EA', 3, 15000], ['', 5, 1000], ['', 1, 500]]);
  // 배송비를 두 곳에 넣어도 한 번만(고친 수량으로 견줌)
  assert.deepEqual(names(normIntake({ items: [{ name: '풀', qty: 1, price: 500 }, { name: '배송비', qty: '1건', price: '3천원' }], shipping: [{ vendor: '', fee: 3000 }] }).items), ['풀']);
});

test('[23·24] 학급운영계획 목차를 새로 바꿀 때 제목이 같은 칸은 글이 따라가고, 다른 제목 칸에 옛 글이 붙지 않음', async () => {
  const { carryOutline, parseOutline, STANDARD } = await import('../../web/menus/plan/classplan-model.js');
  const old = parseOutline('Ⅰ. 학급 현황\n글\nⅡ. 우리 반 특색\n글\nⅢ. 평가 계획\n글');
  const next = carryOutline(parseOutline('Ⅰ. 학급 교육 목표\n글\nⅡ. 학급  현황\n글\nⅢ. 상담 계획\n글'), old);
  assert.equal(next[1].id, old[0].id, '학급 현황');
  assert.equal(new Set([...old.map(x => x.id), next[0].id, next[2].id]).size, 5, '새 제목은 새 칸');
  // 표준 목차: 같은 제목·단계만 이어 받고 나머지는 겹치지 않는 id
  const std = carryOutline(STANDARD, old), by = t => std.find(x => x.level === 1 && x.title === t).id;
  assert.deepEqual([by('학급 현황'), by('평가 계획')], ['s1', 's3']);
  assert.ok(!std.some(x => x.id === 's2'));
  assert.equal(new Set(std.map(x => x.id)).size, STANDARD.length);
  // 이름을 고친 표준 목차에서 다시 표준 목차로: 고친 이름의 글이 원래 제목 밑으로 가지 않음
  const ren = STANDARD.map((x, i) => (i === 0 ? { ...x, title: '우리 반 이야기' } : x));
  assert.ok(!carryOutline(STANDARD, ren).some(x => x.id === ren[0].id));
  // 같은 이름의 작은 칸이 둘: 큰 칸이 같은 것끼리, 하나씩만
  const o = [{ id: 'a', title: '생활', level: 1 }, { id: 'a1', title: '목적', level: 2 }, { id: 'b', title: '학습', level: 1 }, { id: 'b1', title: '목적', level: 2 }];
  const sw = carryOutline([{ id: 'x', title: '학습', level: 1 }, { id: 'x1', title: '목적', level: 2 }, { id: 'y', title: '생활', level: 1 }, { id: 'y1', title: '목적', level: 2 }], o);
  assert.deepEqual(sw.map(x => x.id), ['b', 'b1', 'a', 'a1']);
});

test('[27·28] 「= 100,000」(원 없음)은 품명에 남지 않고, 빗금으로 이은 품목은 품목마다', () => {
  assert.equal(rows(parseLines('간식 2,000×25명×2일 = 100,000').items), '간식|25명×2일||50|2000');
  assert.equal(parseLines('간식 2,000×25명×2일 = 90,000').missed.length, 1);
  assert.equal(rows(parseLines('축구공 1개 25,000원 / 농구공 2개 30,000원').items), '축구공||개|1|25000 ; 농구공||개|2|30000');
  for (const t of ['풀 10개 / 500원', '간식 1인 2,500원 / 420명']) assert.equal(parseLines(t).items.length, 1, t);
});
