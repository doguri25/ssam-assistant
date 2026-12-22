// 아홉 번째 버그 찾기 · 계획·품의 — 고친 글을 묻지 않고 바꾸지 않기, 뜻이 둘인 금액·반품 줄. 예시는 지어낸 것
//  1) 결과 보고 [다시 쓰기]·[새 결과 보고]·[열기]: 손으로 고친 글, 아직 쓰지 않은 한 일 메모가 있으면 먼저 물음
//  2) 행사 설문 CSV를 다시 올려도 AI가 실패하면 고쳐 둔 결과 보고서·내년 메모가 그대로, 되기 전에 바꿀지 물음
//  3) 품의 [초안 만들기]를 다시 누르면 손으로 고친 제목·사유를 바꾸기 전에 물음
//  4) 넣기 칸: 「물티슈 100매 x 20개 24,000원」은 못 읽은 줄, 반품·할인 줄은 더하지 않고 못 읽은 줄
//  5) 연간계획 예산 칸에 「50만원」
import { join } from 'node:path';
import { open, run, assert, enter, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-12-24T09:00:00'));
const EV = { id: 'evA', kind: 'sports', name: '가을 운동회', purpose: '협동심', grades: '전교생', date: '2026-10-14', place: '운동장', outdoor: true, budget: '', lastSurvey: '', refs: [],
  options: null, picked: null, docs: { plan: '1. 목적', safety: '', letter: '', rain: '', done: false }, survey: null, status: 'draft', step: 4, maxStep: 4, updatedAt: 1 };
await page.addInitScript(ev => {
  if (localStorage.getItem('ssam:__seeded')) return;
  localStorage.setItem('ssam:__seeded', '1');
  localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true }));
  localStorage.setItem('ssam:purchase:view', JSON.stringify('full'));
  localStorage.setItem('ssam:events', JSON.stringify([ev]));
  localStorage.setItem('ssam:event:current', JSON.stringify(ev.id));
}, EV);
let n = 0, failSurvey = false;
const count = {};
await mockClaude(page, async ({ prompt }) => {
  const kind = (/^\[([^\]]+)\]/.exec(prompt) || [])[1] || '';
  count[kind] = (count[kind] || 0) + 1;
  if (kind === '품의 초안') return JSON.stringify({ title: `과학 재료 구입 ${++n}`, intro: `과학 실험 재료를 구매하고자 합니다(${n}).`, fields: {} });
  if (kind === '품의 검토') return JSON.stringify({ items: [] });
  if (kind === '설문 결과') return failSurvey ? { status: 500, text: '' } : JSON.stringify({ textSummary: '요약', report: `AI 보고서 ${++n}`, nextMemo: `AI 메모 ${n}` });
  if (kind === '품의 넣기') return '{}';
  return JSON.stringify({ name: `과학의 날 행사 ${++n}`, period: { start: '2026-04-21' }, place: '강당', summary: '실험', sections: [{ h: '목적', lines: ['흥미'] }, { h: '운영 결과', lines: ['실험함'] }], photos: [] });
});
const R = 'section[data-menu="plan"] .rp-box', V = 'section[data-menu="plan"] .ev-box', P = 'section[data-menu="purchase"]';
const sheet = () => page.evaluate(() => { const b = document.querySelector('dialog.ask[open]') || document.querySelector('#sheetRoot .sheet, #sheetRoot [role="dialog"]'); return b && b.getClientRects().length ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });
const closeSheet = async () => { await page.click(await page.$('dialog.ask') ? 'dialog.ask [data-ask="0"]' : '#sheetRoot [data-close]:visible >> nth=-1'); await page.waitForTimeout(250); };
const wrote = k => page.waitForFunction(([s, m]) => { const b = document.querySelector(`${s} [data-rp="write"]`), i = document.querySelector(`${s} [data-rf="name"]`); return b && !b.disabled && i && i.value === m; }, [R, k], { timeout: 8000 });
const cur = () => page.evaluate(() => JSON.parse(localStorage.getItem('ssam:report:cur')));
await page.goto(url);
await page.waitForTimeout(400);

await run('fix1224-plan', [
  ['결과 보고: 고치지 않았으면 [다시 쓰기]가 바로, 소제목 내용을 고쳤으면 먼저 묻고 [그만두기]면 그대로', async () => {
    await enter(page, 'plan', 'report');
    await page.fill(`${R} #rpMemo`, '4월 21일 강당에서 실험');
    await page.click(`${R} [data-rp="write"]`);
    await wrote('과학의 날 행사 1');
    await page.click(`${R} [data-rp="write"]`);
    await wrote('과학의 날 행사 2');
    await page.fill(`${R} [data-rs-l="1"]`, '3~6학년 발명품 만들기를 이어서 함\n발표 시간이 모자랐음');
    await page.click(`${R} [data-rp="write"]`);
    await page.waitForTimeout(500);
    assert((await sheet()).includes('사라져요'), '묻지 않음: ' + (await sheet()));
    await closeSheet();
    assert((await page.inputValue(`${R} [data-rs-l="1"]`)).includes('발명품 만들기'), '고친 글이 사라짐');
    assert((count[Object.keys(count)[0]] || 0) === 2, 'AI를 부름 ' + JSON.stringify(count));
  }],
  ['결과 보고: 새로 고침해도 고친 것을 기억하고, 묻는 창에서 [다시 쓰기]면 새 글로(그 뒤로는 다시 묻지 않음)', async () => {
    await page.waitForTimeout(500);
    await page.reload(); await page.waitForTimeout(400);
    await enter(page, 'plan', 'report');
    await page.click(`${R} [data-rp="write"]`);
    await page.waitForSelector('dialog.ask [data-ask="1"]');
    await page.click('dialog.ask [data-ask="1"]');
    await wrote('과학의 날 행사 3');
    await page.click(`${R} [data-rp="write"]`);
    await wrote('과학의 날 행사 4');
  }],
  ['결과 보고: 공문 본문만 고쳐도 [다시 쓰기] 전에 물음', async () => {
    await page.fill(`${R} #rpBody`, '1. 관련: 새싹초등학교-1234\n고친 본문');
    await page.click(`${R} [data-rp="write"]`);
    await page.waitForSelector('dialog.ask [data-ask="1"]');
    await closeSheet();
    assert((await page.inputValue(`${R} #rpBody`)).includes('고친 본문'), '본문');
  }],
  ['결과 보고: 다 쓴 것은 [새 결과 보고]가 바로, 아직 쓰지 않은 한 일 메모가 있으면 [새 결과 보고]·[열기] 전에 물음', async () => {
    await page.click(`${R} [data-rp="new"]`);
    assert((await page.inputValue(`${R} #rpMemo`)) === '' && !(await sheet()), '바로 새 결과 보고가 아님');
    await page.fill(`${R} #rpMemo`, '5월 체육대회: 전교생 320명 참여, 줄다리기');
    await page.click(`${R} [data-rp="new"]`);
    await page.waitForTimeout(400);
    assert((await sheet()).includes('사라져요'), '[새 결과 보고]가 묻지 않음');
    await closeSheet();
    assert((await page.inputValue(`${R} #rpMemo`)).includes('줄다리기'), '메모가 사라짐');
    await page.click(`${R} #rpRecent [data-rp-open]`);
    await page.waitForTimeout(400);
    assert((await sheet()).includes('사라져요'), '[열기]가 묻지 않음');
    await closeSheet();
    assert((await cur()).memo.includes('줄다리기'), '메모가 사라짐');
    await page.click(`${R} #rpRecent [data-rp-open]`);
    await page.click('dialog.ask [data-ask="1"]');
    await page.waitForSelector(`${R} #rpBody`);
    assert((await page.inputValue(`${R} #rpBody`)).includes('고친 본문'), '연 글');
  }],
  ['행사 설문: CSV를 다시 올렸는데 AI가 실패하면 고쳐 둔 결과 보고서·내년 메모가 그대로', async () => {
    await enter(page, 'plan', 'event');
    const up = async f => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(`${V} [data-e="csv"]`)]); await fc.setFiles(join(FIXTURES, f)); };
    await up('survey-12.csv');
    await page.waitForFunction(s => /^AI 보고서/.test((document.querySelector(`${s} #evReport`) || {}).value || ''), V, { timeout: 8000 });
    // 고치지 않았으면 다시 올릴 때 묻지 않음
    await page.fill(`${V} #evNext`, '- 그늘막을 두 개 더\n- 줄다리기 줄 새로 사기');
    await page.fill(`${V} #evReport`, '고쳐 쓴 결과 보고서');
    await page.waitForTimeout(500);
    failSurvey = true;
    await up('survey-4.csv');
    await page.waitForFunction(s => (document.querySelector(`${s} #evResult`) || {}).textContent?.includes('4명') || !!document.querySelector('#sheetRoot [data-sv-ask="new"]'), V, { timeout: 8000 });
    if (await page.$('#sheetRoot [data-sv-ask="new"]')) await page.click('#sheetRoot [data-sv-ask="new"]');
    await page.waitForFunction(s => !!document.querySelector(`${s} #evReport`) && document.querySelector(`${s} #evResult`).textContent.includes('4명'), V, { timeout: 20000 });
    assert((await page.inputValue(`${V} #evReport`)).includes('고쳐 쓴 결과 보고서'), '보고서: ' + await page.inputValue(`${V} #evReport`));
    assert((await page.inputValue(`${V} #evNext`)).includes('그늘막'), '내년 메모: ' + await page.inputValue(`${V} #evNext`));
  }],
  ['행사 설문: 고친 글이 있으면 먼저 묻고, [글은 그대로 두기]면 결과만 바뀜', async () => {
    failSurvey = false;
    const up = async f => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(`${V} [data-e="csv"]`)]); await fc.setFiles(join(FIXTURES, f)); };
    const before = count['설문 결과'];
    await up('survey-12.csv');
    await page.waitForSelector('#sheetRoot [data-sv-ask="keep"]');
    await page.click('#sheetRoot [data-sv-ask="keep"]');
    await page.waitForFunction(s => document.querySelector(`${s} #evResult`).textContent.includes('12명'), V);
    assert((await page.inputValue(`${V} #evReport`)).includes('고쳐 쓴 결과 보고서') && count['설문 결과'] === before, '글이 바뀜');
    await up('survey-12.csv');
    await page.click('#sheetRoot [data-sv-ask="new"]');
    await page.waitForFunction(s => /^AI 보고서/.test((document.querySelector(`${s} #evReport`) || {}).value || ''), V, { timeout: 8000 });
    // AI가 쓴 글 그대로면 묻지 않음
    await up('survey-4.csv');
    await page.waitForFunction(s => (document.querySelector(`${s} #evReport`) || {}).value?.startsWith('응답이 적어요(4명)'), V, { timeout: 8000 });
  }],
  ['품의: 고친 사유·제목이 있으면 [초안 만들기]를 다시 누를 때 물음, 고치지 않았으면 바로', async () => {
    await enter(page, 'purchase', 'new');
    await page.fill(`${P} #pcIntake`, '비커 8개 4,500원');
    await page.click(`${P} [data-pc="intake"]`);
    await page.waitForFunction(s => !!document.querySelector(`${s} [data-item="0"][data-f="name"]`)?.value, P);
    await page.fill(`${P} #pcPurpose`, '용해와 용액 실험');
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForSelector(`${P} #pcReason`);
    const t1 = await page.inputValue(`${P} #pcTitle`);
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForFunction(([s, v]) => { const e = document.querySelector(`${s} #pcTitle`); return e && e.value && e.value !== v; }, [P, t1]);
    await page.waitForTimeout(300);
    const old = await page.inputValue(`${P} #pcReason`);
    await page.fill(`${P} #pcReason`, old + '\n라. 실험 뒤 남은 재료는 과학실에 보관함');
    await page.waitForTimeout(300);
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForTimeout(700);
    assert((await sheet()).includes('사라져요'), '묻지 않음');
    await closeSheet();
    assert((await page.inputValue(`${P} #pcReason`)).includes('과학실에 보관함'), '고친 사유가 사라짐');
    await page.click(`${P} [data-pc="draft"]`);
    await page.click('dialog.ask [data-ask="1"]');
    await page.waitForFunction(s => { const e = document.querySelector(`${s} #pcReason`); return e && !e.value.includes('과학실에 보관함'); }, P);
    await page.fill(`${P} #pcTitle`, '5학년 과학 실험 재료 구입');
    await page.waitForTimeout(300);
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForSelector('dialog.ask [data-ask="1"]');
    await closeSheet();
    assert(await page.inputValue(`${P} #pcTitle`) === '5학년 과학 실험 재료 구입', '고친 제목');
  }],
  ['품의 넣기: 뜻이 둘인 줄·반품·할인 줄은 품목에 넣지 않고 못 읽은 줄로 알림', async () => {
    const fresh = async () => { await page.click(`${P} [data-pc="fresh"]`); await page.waitForTimeout(200); if (await page.$('#sheetRoot #pcSwapOk')) await page.click('#sheetRoot #pcSwapOk'); await page.waitForTimeout(200); };
    const put = async text => { await page.fill(`${P} #pcIntake`, text); await page.click(`${P} [data-pc="intake"]`); await page.waitForFunction(s => !!document.querySelector(`${s} [data-item="0"][data-f="name"]`)?.value, P); await page.waitForTimeout(200); };
    const sum = async () => (await page.textContent(`${P} #pcSum`)).replace(/\D/g, '');
    await fresh();
    await put('색종이 10묶음 3,000원\n물티슈 100매 x 20개 24,000원');
    assert(await sum() === '30000', '합계 ' + await sum());
    assert(/못 읽은 줄 1개/.test(await page.textContent(P) + await page.textContent('#toast')), '알림 없음');
    await fresh();
    await put('품명\t수량\t단가\t금액\nA4용지\t5\t20,000\t100,000\n색종이(반품)\t-2\t3,000\t-6,000\n할인\t1\t-5,000\t-5,000');
    assert(await sum() === '100000', '합계 ' + await sum());
    assert(/못 읽은 줄 2개/.test(await page.textContent(P) + await page.textContent('#toast')), '알림 없음');
  }],
  ['연간계획: 예산 칸에 「50만원」을 넣으면 합계가 50만 원(예전에는 0원)', async () => {
    await page.evaluate(async () => {
      (await import('./core/store.js')).flushAll();
      const m = await import('./menus/plan/year-model.js');
      const p = { ...m.newPlan(), name: '과학교육', goal: '탐구', step: 4, maxStep: 5 };
      p.draft = m.normDraft({ purpose: '탐구하는 힘을 기름', schedule: [], budget: [{ name: '재료', amount: 0, note: '' }, { name: '간식', amount: '3만원', note: '' }] });
      m.savePlan(p); m.setCurrent(p.id);
    });
    await page.reload(); await page.waitForTimeout(400);
    await enter(page, 'plan', 'year');
    const Y = 'section[data-menu="plan"] .yp-box';
    assert(await page.textContent(`${Y} #ypBudSum`) === '30,000', 'AI가 준 「3만원」: ' + await page.textContent(`${Y} #ypBudSum`));
    await page.fill(`${Y} [data-bud="0"][data-f="amount"]`, '50만원');
    assert(await page.textContent(`${Y} #ypBudSum`) === '530,000', await page.textContent(`${Y} #ypBudSum`));
  }],
  ['페이지 오류 없음', async () => { assert(errors.filter(e => !/500/.test(e)).length === 0, errors.join(' | ')); }]
]);
await t.close();
