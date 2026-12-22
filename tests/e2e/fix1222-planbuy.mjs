// 2026-12-22 버그 찾기(품의·계획): 에듀파인에 올린 품의에서 [바꾸기]로 새 품의를 써도 집행 기록이 남음, 학급운영계획 목차를 바꿀 때 써 둔 초안 글,
// 행사 예산 「1,500천원」, AI가 실패해도 쓰던 구성안·작년 평가·지침 항목이 남음. 예시는 지어낸 것
import { open, run, assert, enter, mockClaude } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-11-18T09:00:00'));
await page.addInitScript(() => {
  if (localStorage.getItem('ssam:__seeded')) return;
  const put = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  localStorage.setItem('ssam:__seeded', '1');
  put('engine', { engine: 'claude', keys: { claude: 'sk-test' }, remember: true });
  put('school', { name: '새싹초등학교' });
  put('purchase:view', 'full');
  put('budget:projects', [{ id: 'bpA', name: '과학 교육', amount: 500000, due: '', planKey: '과학교육', at: 1 }]);
  put('classplans', [{ id: 'c1', year: 2026, grade: 3, room: 2, sources: { lastPlan: 'Ⅰ. 학급 현황\n글\nⅡ. 우리 반 특색\n글\nⅢ. 평가 계획\n글', guide: '' },
    outline: [{ id: 's1', title: '학급 현황', level: 1 }, { id: 's2', title: '우리 반 특색', level: 1 }, { id: 's3', title: '평가 계획', level: 1 }],
    draft: { s1: '현황 글', s2: '특색 글', s3: '평가 글' }, step: 2, maxStep: 4, updatedAt: 1 }]);
  put('classplan:current', 'c1');
  put('events', [{ id: 'ev1', kind: 'sports', name: '가을 놀이', purpose: '체력', grades: '전교생', date: '2026-11-25', place: '강당', outdoor: false, budget: '1,500천원',
    options: [{ label: '새로운 안', summary: '한 줄', timetable: [{ time: '09:10', activity: '손으로 고친 개회식', place: '강당' }], pros: [], staffNeed: '', budget: [] }], picked: 0,
    docs: { plan: '가. 계획', safety: '- 점검', letter: '일시 준비물 복장 문의' }, step: 2, maxStep: 4, updatedAt: 1 }]);
  put('event:current', 'ev1');
  put('yearplans', [{ id: 'y1', name: '독서 교육', year: 2026, goal: '책 읽기', sources: { lastResult: '행사가 적었다', guide: '아침 독서를 한다', lastPlan: '' },
    review: { good: ['참여'], bad: [{ text: '행사 적음', ideas: ['행사 늘리기'] }], numbers: [], picked: ['행사 늘리기'] },
    guide: [{ item: '아침 독서', keywords: ['아침 독서'], sentence: '아침 독서를 한다.', section: 'details' }], step: 2, maxStep: 3, updatedAt: 1 }]);
  put('yearplan:current', 'y1');
});
let n = 0, failing = false;
await mockClaude(page, async ({ prompt }) => {
  if (failing) return { status: 500 };
  if (prompt.startsWith('[품의 초안]')) return JSON.stringify({ title: n++ ? '체육 수업 줄넘기 구입' : '과학 실험 재료 구입', intro: '수업에 쓸 물품을 구매하고자 합니다.', fields: {} });
  if (prompt.startsWith('[품의 검토]')) return JSON.stringify({ items: [] });
  if (prompt.startsWith('[행사 구성안]')) return JSON.stringify({ options: [{ label: '새로운 안', summary: '새 안', timetable: [{ time: '10:00', activity: '새 활동', place: '강당' }], pros: [], staffNeed: '', budget: [] }] });
  return '{}';
});
const B = 'section[data-menu="purchase"]', P = 'section[data-menu="plan"]', C = `${P} .cp-box`;
const ls = k => page.evaluate(async k => { (await import('./core/store.js')).flushAll(); return JSON.parse(localStorage.getItem('ssam:' + k) || 'null'); }, k);
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; while (!(await fn())) { if (Date.now() > end) throw new Error('시간 초과'); await new Promise(r => setTimeout(r, 60)); } };
const draft = async (text, replace) => {
  await page.fill(`${B} #pcIntake`, text);
  await page.click(`${B} [data-pc="intake"]`);
  if (replace) await page.click('#pcMergeReplace');
  await page.waitForTimeout(300);
  await page.fill(`${B} #pcPurpose`, '수업');
  await page.click(`${B} [data-pc="draft"]`);
  await page.waitForSelector(`${B} [data-pc="post"]`);
};
const texts = async () => { const c = (await ls('classplans'))[0]; return c.outline.map(o => `${o.title}=${(c.draft || {})[o.id] || ''}`); };

await page.goto(url);
await page.waitForTimeout(400);

await run('fix1222-planbuy', [
  ['[22] 에듀파인에 올린 품의에서 [바꾸기]: 앞 집행 줄·최근 작성은 그대로, 새 품의는 예정으로 따로 한 줄', async () => {
    await enter(page, 'purchase', 'new');
    await draft('알코올램프 10개 5,000원');
    await page.selectOption(`${B} #pcProjectSel`, 'bpA');
    await page.click(`${B} [data-pc="post"]`);
    await page.waitForSelector(`${B} #pcPosted`);
    await draft('줄넘기 20개 6,000원', true);
    const l = (await ls('budget:ledger')).map(x => [x.title, x.amount, x.posted, x.project]);
    assert(JSON.stringify(l) === JSON.stringify([['과학 실험 재료 구입', 50000, true, 'bpA'], ['체육 수업 줄넘기 구입', 120000, false, '']]), JSON.stringify(l));
    const r = (await ls('purchase:recent')).map(x => x.draft.title);
    assert(r.includes('과학 실험 재료 구입') && r.includes('체육 수업 줄넘기 구입'), r.join());
    assert(!(await page.$(`${B} #pcPostedNow`)), '「올린 뒤 금액이 바뀌었어요」가 뜨지 않음');
  }],
  ['[22] 올리지 않은 품의에서 [바꾸기]는 예전처럼 같은 줄(예정이 겹치지 않음)', async () => {
    await draft('훌라후프 5개 4,000원', true);
    const l = (await ls('budget:ledger')).map(x => [x.amount, x.posted]);
    assert(JSON.stringify(l) === '[[50000,true],[20000,false]]', JSON.stringify(l));
  }],
  ['[23] [표준 목차로 바꾸기]·글이 있는 칸 빼기: 글이 지워지면 먼저 묻고, 그만두면 그대로', async () => {
    await enter(page, 'plan', 'class');
    await page.click(`${C} [data-c="oStd"]`);
    await page.waitForSelector('#cpOutlineOk');
    const s = await page.textContent('#sheetRoot');
    assert(s.includes('우리 반 특색') && !s.includes('평가 계획'), '지워지는 칸만: ' + s);
    await page.click('#sheetRoot [data-close]');
    assert((await texts()).join() === '학급 현황=현황 글,우리 반 특색=특색 글,평가 계획=평가 글', (await texts()).join());
    await page.click(`${C} [data-odel="1"]`);
    await page.waitForSelector('#cpOutlineOk');
    await page.click('#sheetRoot [data-close]');
    // 순서 바꾸기·빈 칸 더하고 빼기는 묻지 않음
    await page.click(`${C} [data-odown="0"]`); await page.click(`${C} [data-oup="1"]`);
    await page.click(`${C} [data-c="oAdd"]`); await page.click(`${C} [data-odel="3"]`);
    assert(!(await page.$('#cpOutlineOk')) && (await texts()).length === 3, '묻지 않음');
  }],
  ['[24] 작년 계획서를 바꾸고 [작년 목차로 다시]: 제목이 같은 칸에만 글이 남음', async () => {
    await page.click(`${C} [data-step="1"]`);
    await page.fill(`${C} [data-src="lastPlan"]`, 'Ⅰ. 학급 교육 목표\n글\nⅡ. 학급 현황\n글\nⅢ. 상담 계획\n글');
    await page.click(`${C} [data-step="2"]`);
    await page.click(`${C} [data-c="oLast"]`);
    await page.click('#cpOutlineOk');
    assert((await texts()).join() === '학급 교육 목표=,학급 현황=현황 글,상담 계획=', (await texts()).join());
  }],
  ['[23] 표준 목차로 바꿔도 제목이 같은 칸의 글은 남고, 지워질 글이 없으면 묻지 않음', async () => {
    await page.click(`${C} [data-c="oStd"]`);
    await page.waitForTimeout(200);
    assert(!(await page.$('#cpOutlineOk')), '묻지 않음');
    const x = await texts();
    assert(x.length > 20 && x.filter(s => !s.endsWith('=')).join() === '학급 현황=현황 글', x.join());
  }],
  ['[26] 행사 [다시 만들기]: AI가 실패하면 쓰던 구성안·시간표가 남고, 되면 새 안으로', async () => {
    await enter(page, 'plan', 'event');
    failing = true;
    await page.click(`${P} [data-e="options"]`);
    await page.waitForSelector(`${P} .banner.err`, { timeout: 30000 });
    let e = (await ls('events'))[0];
    assert(e.picked === 0 && e.options[0].timetable[0].activity === '손으로 고친 개회식', JSON.stringify(e.options));
    failing = false;
    await page.click(`${P} [data-e="options"]`);
    await until(async () => ((await ls('events'))[0].options || [{}])[0].summary === '새 안');
    e = (await ls('events'))[0];
    assert(e.picked == null, '새 안은 다시 고름');
  }],
  ['[26] 연간계획 [다시 평가]·[다시 뽑기]: AI가 실패하면 쓰던 것이 남음', async () => {
    await enter(page, 'plan', 'year');
    failing = true;
    await page.click(`${P} [data-y="review"]`);
    await page.waitForSelector(`${P} .yp-box .banner.err`, { timeout: 30000 });
    let y = (await ls('yearplans'))[0];
    assert(y.review && y.review.picked[0] === '행사 늘리기', JSON.stringify(y.review));
    await page.click(`${P} .yp-box [data-step="3"]`);
    await page.click(`${P} [data-y="guide"]`);
    await page.waitForSelector(`${P} .yp-box .banner.err`, { timeout: 30000 });
    y = (await ls('yearplans'))[0];
    assert(y.guide && y.guide[0].item === '아침 독서', JSON.stringify(y.guide));
    failing = false;
  }],
  ['[30] 행사 예산 「1,500천원」 → 등록 카드 1,500,000원', async () => {
    await enter(page, 'plan', 'event');
    await page.click(`${P} [data-step="4"]`).catch(() => {});
    if (!(await page.$(`${P} [data-e="purchase"]`))) await page.click(`${P} [data-step="3"]`);
    await page.click(`${P} [data-e="purchase"]`);
    await page.waitForSelector(`${B} #pcReg`);
    const s = await page.textContent(`${B} #pcReg`);
    assert(s.includes('예산 1,500,000원'), s);
  }],
  ['페이지 오류 없음', async () => { assert(errors.filter(e => !/500/.test(e)).length === 0, errors.join(' | ')); }]
]);
await t.close();
