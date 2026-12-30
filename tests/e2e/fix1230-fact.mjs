// 평어를 부풀리지 않게(선생님 요청 2026-12-30: 「완벽하게 용어는 사용하지 말고 … 실제 수행과 대조하고 관찰 가능한 구체적 표현을」「실수 없이도 사용하지 않도록」)
// AI가 「완벽하게」「실수 없이」를 써 보내도 교과 평어 문장 모음·평가지 채점 평어·행동특성에 남지 않고, 지시문에는 규칙이 들어가고, 이미 써 둔 글은 기재 점검이 찾음
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { open, run, assert, mockClaude, FIXTURES, recTab } from './helpers.mjs';

const BAD = /완벽|실수\s*없이/;
const t = await open();
const { page, url, errors } = t;
const PLAN = { kind: 'plan', title: '2학기 평가계획', grade: 3, source: '', createdAt: 1, subjects: [{ name: '수학', units: [
  { id: 'u1', subject: '수학', period: '', std: '[4수01-03] 세 자리 수의 덧셈과 뺄셈의 계산 원리를 이해하고 그 계산을 할 수 있다.', unit: '1. 덧셈과 뺄셈', area: '수와 연산', elem: '세 자리 수의 덧셈과 뺄셈 하기', focus: '',
    crit: { top: '', high: '세 자리 수의 덧셈과 뺄셈을 실수 없이 계산하고 방법을 설명할 수 있다.', mid: '세 자리 수의 덧셈과 뺄셈을 계산할 수 있다.', low: '도움을 받아 세 자리 수의 덧셈과 뺄셈을 할 수 있다.' } }] }] };
await page.addInitScript(PLAN => {
  if (localStorage.getItem('test:seeded')) return;
  localStorage.setItem('test:seeded', '1'); localStorage.setItem('ssam:mig:pron', '1');
  localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true }));
  localStorage.setItem('ssam:plan:P1', JSON.stringify(PLAN)); localStorage.setItem('ssam:plans', JSON.stringify(['P1'])); localStorage.setItem('ssam:prefs', JSON.stringify({ current: 'P1' }));
  localStorage.setItem('ssam:grset', JSON.stringify({ maskOn: false, mask: [], ratio: { top: 0, high: 100, mid: 0, low: 0 } }));
  localStorage.setItem('ssam:hk', JSON.stringify({ settings: { unit: 'char', min: 60, max: 200, variants: 1, ending: 'eum', grade: 3 }, students: [
    { id: 'a', no: 1, label: '', memo: '우유 당번을 꾸준히 함\n모둠 활동에서 자료를 정리함', results: [], done: 0 },
    // 이미 써 둔 글(예전에 만든 글) — 기재 점검이 찾음
    { id: 'b', no: 2, label: '', memo: '청소를 맡음', results: [{ t: '맡은 청소를 완벽하게 해내고 정리를 실수 없이 마침.', d: 1 }], done: 1 }] }));
}, PLAN);

const calls = []; let k = 0;
const syl = n => String.fromCharCode(0xAC00 + (n % 399) * 28);
await mockClaude(page, ({ prompt, images }) => {
  calls.push(prompt);
  if (prompt.includes('평어 문장을 정확히')) return Array.from({ length: 60 }, (_, j) => `${syl(++k * 7)}${syl(j * 5 + k)} 자료를 보고 세 자리 수의 덧셈을 ${j % 2 ? '완벽하게' : '실수 없이'} 계산함.`).join('\n');
  if (prompt.includes('수행평가를 채점하는') && images) return JSON.stringify({ score: 80, summary: '받아올림을 표시하며 계산함.', evidence: ['세 문제의 답이 맞음'], strengths: '풀이를 차례대로 씀', improve: '검산하기', unreadable: false });
  if (prompt.startsWith('같은 수행평가를 본 학생')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \| (\d+)점/gm)].map(m => ({ no: +m[1], score: +m[2] })));
  if (prompt.includes("'교과학습발달상황' 평어")) return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \(/gm)].map(m => +m[1]).map(no => no === 1
    ? { no, sentences: [{ t: '받아올림을 표시하며', src: ['e2'] }, { t: '세 자리 수의 덧셈을 실수 없이 완벽하게 계산할 수 있음.', src: ['e3'] }] }
    : { no, text: '풀이 과정을 차례대로 쓰고 덧셈을 완벽히 계산함.' }));
  if (prompt.includes("'행동특성 및 종합의견'을 쓰는")) return JSON.stringify({ results: [{ sentences: [{ t: '우유 당번을 맡아 한 학기 동안 완벽하게 해내어 학급에 보탬이 됨.', src: ['m1'] }, { t: '모둠 활동에서 자료를 실수 없이 정리하여 친구들과 나누어 봄.', src: ['m2'] }] }] });
  return '[]';
});
const until = async (fn, ms = 20000, what = '') => { const end = Date.now() + ms; while (!(await fn())) { if (Date.now() > end) throw new Error('시간 초과 ' + what); await new Promise(r => setTimeout(r, 80)); } };
const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
const go = tab => page.evaluate(t => import('./core/shell.js').then(s => s.go('evaluate', t)), tab);

await page.goto(url);
await page.waitForTimeout(400);
const { FACT_RULE, WORD_RULE } = await import('../../web/core/write-style.js');

await run('fix1230-fact', [
  ['교과 평어 문장 모음: 지시문에 규칙, 평가기준에 「실수 없이」가 있어도 만든 문장에는 없음', async () => {
    await page.click('nav.app-side [data-menu-go="evaluate"]'); await recTab(page, 'pyeongeo');
    await page.waitForFunction(() => document.querySelector('#units .unit') || document.querySelector('[data-pyv="pool"]'));
    if (await page.isVisible('[data-pyv="pool"]')) await page.click('[data-pyv="pool"]');
    await page.waitForSelector('#units .unit'); await page.click('#units .unit');
    await page.click('#pane [data-act="genUnit"]');
    await until(async () => { const s = await ls('ssam:sets:P1'); return s && ['u1_top', 'u1_high', 'u1_mid', 'u1_low'].every(x => s[x] && s[x].items.length >= 10); }, 25000, '문장');
    const s = await ls('ssam:sets:P1'), all = Object.values(s).flatMap(x => x.items.map(i => i.t));
    assert(all.length >= 40 && !all.some(x => BAD.test(x)), all.find(x => BAD.test(x)));
    assert(all.every(x => x.includes('덧셈을 바르게 계산함.')), all[0]);
    const ps = calls.filter(c => c.includes('평어 문장을 정확히'));
    assert(ps.length >= 4 && ps.every(p => p.includes(FACT_RULE)), '규칙');
    assert(!ps.some(p => /완전히 충족|더 정확하고 빠짐없이|능숙하게 해내는/.test(p)), '부풀린 수준 설명');
    if (process.env.DUMP) writeFileSync(process.env.DUMP + '/py.json', JSON.stringify(ps));
  }],
  ['평가지 채점 평어: 채점·평어 지시문에 규칙(세 가지 쓰는 방법 모두), 나눠 온 근거도 그대로 맞음', async () => {
    await go('gr'); await page.waitForSelector('#grDrop');
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]);
    await fc.setFiles([1, 2].map(i => ({ name: `sheet-${i}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${i}.png`)) })));
    await page.waitForFunction(() => document.querySelector('#grSetup').textContent.includes('학생 2명'));
    await page.fill('#grTitle', '세 자리 수의 덧셈'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-gr="start"]');
    await page.waitForSelector('[data-gr="copyAll"]:not([disabled])', { timeout: 20000 });
    await page.evaluate(() => window.SSAM.flush());
    const g = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:gr:' + JSON.parse(localStorage.getItem('ssam:grs'))[0])));
    const [s1, s2] = [1, 2].map(n => g.students.find(s => s.no === n));
    assert(s1.text === '받아올림을 표시하며 세 자리 수의 덧셈을 바르게 계산함.', s1.text);
    assert(s1.ev && s1.ev.sentences.map(x => x.t).join(' ') === s1.text && s1.ev.sentences[1].src.join() === 'e3', JSON.stringify(s1.ev));
    assert(s2.text === '풀이 과정을 차례대로 쓰고 덧셈을 바르게 계산함.', s2.text);
    assert(!BAD.test(await page.textContent('#grResults')), '화면');
    const w = calls.filter(c => c.includes("'교과학습발달상황' 평어") && c.includes('수준으로 판정')), gp = calls.filter(c => c.includes('수행평가를 채점하는'));
    assert(w.length && w.every(p => p.includes(FACT_RULE)) && gp.length && gp.every(p => p.includes(WORD_RULE) && p.includes('답안에서 눈으로 확인한 것만')), '규칙');
    if (process.env.DUMP) writeFileSync(process.env.DUMP + '/gr.json', JSON.stringify([w[0], gp[0]]));
  }],
  ['행동특성: 새로 쓴 글에는 없고, 문장마다 근거는 그대로', async () => {
    await go('hk'); await page.click('[data-hkstu="a"]'); await page.click('[data-hk="gen"]');
    await page.waitForSelector('#hkEditor .hk-res[data-ri="0"]');
    await until(async () => (((await ls('ssam:hk')).students[0].results) || []).length === 1, 8000, '저장');
    const r = (await ls('ssam:hk')).students[0].results[0];
    assert(r.t === '우유 당번을 맡아 한 학기 동안 바르게 해내어 학급에 보탬이 됨. 모둠 활동에서 자료를 바르게 정리하여 친구들과 나누어 봄.', r.t);
    assert(r.ev.sentences.length === 2 && r.ev.sentences[0].src.join() === 'm1', JSON.stringify(r.ev));
    assert(calls.filter(c => c.includes("'행동특성 및 종합의견'을 쓰는")).every(p => p.includes(WORD_RULE)), '규칙');
    assert((await ls('ssam:hk')).students[1].results[0].t.includes('완벽하게'), '선생님이 이미 고른 글은 앱이 몰래 바꾸지 않음');
  }],
  ['기재 점검: 이미 써 둔 글의 「완벽하게」「실수 없이」를 찾아 까닭을 보임', async () => {
    await page.click('#menuTabs [data-tab="check"]');
    const card = page.locator('.chk-row', { hasText: '맡은 청소를' });
    await card.first().waitFor();
    assert(JSON.stringify(await card.first().locator('mark.chk-hit').allTextContents()) === JSON.stringify(['완벽하게', '실수 없이']), JSON.stringify(await card.first().locator('mark.chk-hit').allTextContents()));
    assert((await card.first().locator('.chk-why').textContent()).includes('부풀린 말은 빼고 실제로 한 일을 써요'), '까닭');
    assert((await card.first().locator('.chk-tag').textContent()).trim() === '부풀린 말', '짧은 까닭');
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
