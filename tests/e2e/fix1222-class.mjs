// 2026-12-22 버그 찾기(학급·연수) 화면: 교시 수를 줄이면 언제부터인지 묻기, 못 맞춘 폼 응답을 다시 넣어도 확인·이수번호 그대로, 연수를 여러 개 고른 응답. 예시 이름은 지어낸 것
import { open, run, assert, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-11-18T09:00:00')); // 수요일
const C = 'section[data-menu="class"]', V = 'section[data-menu="training"]';
const stored = k => page.evaluate(k => JSON.parse(localStorage.getItem('ssam:' + k) || 'null'), k);
const day = async d => { await page.fill(`${C} #clsDate`, d); await page.waitForTimeout(120); };
const lines = () => page.$$eval(`${C} .cls-today li[data-p]`, l => l.map(x => x.dataset.p).join());
const setup = async () => { await enter(page, 'class', 'progress'); if (await page.isVisible(`${C} [data-pg="setup"]`)) await page.click(`${C} [data-pg="setup"]`); await page.waitForSelector(`${C} .cls-setup #clsPeriods`); };
const form = async rows => { await page.setInputFiles(`${V} #trFormFile`, [{ name: '응답.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeff타임스탬프,성명,연수,이수번호\n' + rows.join('\n') + '\n') }]); await page.waitForTimeout(300); };
await page.goto(url);
await page.waitForTimeout(400);
await page.evaluate(() => localStorage.setItem('ssam:training:board', JSON.stringify({ staff: [{ id: 'a', name: '김하늘', dept: '교무부' }, { id: 'b', name: '이바다', dept: '행정실' }],
  courses: [{ id: 'c1', title: '청렴교육' }, { id: 'c2', title: '학교폭력 예방교육' }], marks: {} })));

await run('fix1222-class', [
  ['[11] 교시 수를 줄이면 언제부터인지 묻고, 취소하면 그대로', async () => {
    await enter(page, 'class', 'today');
    await page.click(`${C} .cls-today [data-t="sample"]`);
    await page.waitForSelector(`${C} .cls-today li[data-p="1"]`);
    await day('2026-11-12');
    await page.locator(`${C} .cls-today li[data-p="6"] [data-mark="done"]`).click();
    await setup();
    assert(await page.inputValue(`${C} #clsPeriods`) === '6', '예시 교시 수');
    await page.selectOption(`${C} #clsPeriods`, '5');
    await page.waitForSelector('#clsWhenToday');
    await page.click('#sheetRoot [data-close]');
    assert(await page.inputValue(`${C} #clsPeriods`) === '6' && (await stored('class:timetable')).periods === 6, '취소하면 그대로');
  }],
  ['[11] 「오늘부터」면 지난날 6교시는 그대로(보강 아님), 오늘부터 5교시', async () => {
    await page.selectOption(`${C} #clsPeriods`, '5');
    await page.click('#clsWhenToday');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('ssam:class:timetable')).periods === 5);
    assert(await page.inputValue(`${C} #clsPeriods`) === '5', '고른 값');
    await enter(page, 'class', 'today');
    await day('2026-11-12');
    assert((await lines()).endsWith('6') && !(await page.textContent(`${C} .cls-today li[data-p="6"]`)).includes('보강'), await page.textContent(`${C} .cls-today li[data-p="6"]`));
    await day('2026-11-11');
    assert((await lines()).endsWith('6'), '체크하지 않은 지난날 ' + await lines());
    await day('2026-11-19');
    assert((await lines()).endsWith('5'), '앞날 ' + await lines());
    // 늘릴 때는 묻지 않음
    await setup();
    await page.selectOption(`${C} #clsPeriods`, '6');
    assert(!(await page.$('#clsWhenToday')) && (await stored('class:timetable')).periods === 6, '늘리기');
  }],
  ['[3] 못 맞춘 폼 응답을 다시 넣어도 확인·이수일·이수번호 그대로', async () => {
    await enter(page, 'training', 'board');
    const row = '2026/11/02 10:00:00,김하늘 3-1반,청렴교육,';
    await form([row]);
    await page.selectOption(`${V} [data-tr-psid="0"]`, 'a');
    await page.fill(`${V} [data-tr-pcode="0"]`, '충남-직무-2026-001');
    await page.click(`${V} [data-tr="bpPut"]`);
    await page.click(`${V} [data-tr-cell="c1|a"]`);
    assert((await stored('training:board')).marks.c1.a.s === 'ok', '확인');
    await form([row.replace('11/02', '11/09')]);
    await page.selectOption(`${V} [data-tr-psid="0"]`, 'a');
    await page.click(`${V} [data-tr="bpPut"]`);
    const m = (await stored('training:board')).marks.c1.a;
    assert(m.s === 'ok' && m.code === '충남-직무-2026-001' && m.date === '2026-11-02', JSON.stringify(m));
  }],
  ['[10] 연수를 여러 개 고른 응답: 연수마다 제출, 이수번호는 비우고 알림. 다시 넣어도 그대로', async () => {
    const row = '2026/11/03 10:00:00,이바다,"청렴교육, 학교폭력 예방교육",충남-직무-2026-002';
    await form([row]);
    const b = await stored('training:board');
    assert(b.marks.c1.b.s === 'sent' && b.marks.c2.b.s === 'sent' && !b.marks.c1.b.code && !b.marks.c2.b.code, JSON.stringify(b.marks));
    const msg = await page.textContent('#toast');
    assert(msg.includes('응답 1명을') && msg.includes('여러 개 고른 1명은 이수번호'), msg);
    await form([row]);
    assert((await page.textContent('#toast')).includes('1명은 이미 넣은 응답'), await page.textContent('#toast'));
  }],
  ['[1] 두 단 명단 붙여넣기', async () => {
    await page.click(`${V} [data-tr="staff"]`);
    await page.fill('#trStaffText', '연번\t부서\t성명\t연번\t부서\t성명\n1\t연구부\t한가람\t2\t과학부\t박솔빛');
    await page.click('#trStaffAdd');
    const s = (await stored('training:board')).staff.map(x => `${x.name}|${x.dept}`);
    assert(s.includes('한가람|연구부') && s.includes('박솔빛|과학부') && s.length === 4, s.join());
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
