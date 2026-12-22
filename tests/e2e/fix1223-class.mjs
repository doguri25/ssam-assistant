// 2026-12-22 여덟 번째 버그 찾기(학급·연수) 화면: 주 가운데서 교시 수를 줄인 주의 주간학습안내, 체크한 뒤 재량휴업일이 된 날의 시수, 누적 폼 응답 다시 넣기, 명단 붙여넣기. 예시 이름은 지어낸 것
import { open, run, assert, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-11-18T09:00:00')); // 수요일
const C = 'section[data-menu="class"]', V = 'section[data-menu="training"]';
const stored = k => page.evaluate(k => JSON.parse(localStorage.getItem('ssam:' + k) || 'null'), k);
const day = async d => { await page.fill(`${C} #clsDate`, d); await page.waitForTimeout(120); };
const form = async rows => { await page.setInputFiles(`${V} #trFormFile`, [{ name: '응답.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeff타임스탬프,성명,이수번호\n' + rows.join('\n') + '\n') }]); await page.waitForTimeout(300); };
await page.goto(url);
await page.waitForTimeout(400);
await page.evaluate(() => localStorage.setItem('ssam:training:board', JSON.stringify({ staff: [{ id: 'a', name: '김하늘', dept: '교무부' }, { id: 'b', name: '김하늘', dept: '행정실' }],
  courses: [{ id: 'c1', title: '청렴교육' }], marks: {} })));

await run('fix1223-class', [
  ['[2] 수요일부터 5교시로 줄여도 이번 주 월·화 6교시가 주간학습안내에 그대로', async () => {
    await enter(page, 'class', 'today');
    await page.click(`${C} .cls-today [data-t="sample"]`);
    await page.waitForSelector(`${C} .cls-today li[data-p="1"]`);
    // 예시 시간표 월요일에 6교시를 넣음
    await page.evaluate(async () => { const M = await import('./menus/class/class-model.js'); const v = M.getTimetable(); v.cells[0][5] = '체육'; M.setTimetable(v); });
    // 체크한 지난날이 있어야 「언제부터」를 물음
    await day('2026-11-13');
    await page.locator(`${C} .cls-today li[data-p="1"] [data-mark="done"]`).click();
    await enter(page, 'class', 'progress');
    if (await page.isVisible(`${C} [data-pg="setup"]`)) await page.click(`${C} [data-pg="setup"]`);
    await page.waitForSelector(`${C} .cls-setup #clsPeriods`);
    await page.selectOption(`${C} #clsPeriods`, '5');
    await page.click('#clsWhenToday');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('ssam:class:timetable')).periods === 5);
    await enter(page, 'class', 'weekly');
    await page.waitForSelector(`${C} textarea[data-wc="0-1"]`);
    while (!(await page.textContent(`${C} .cls-weekly`)).includes('11/16')) await page.click(`${C} [data-w="prev"]`);
    const mon6 = await page.inputValue(`${C} textarea[data-wc="0-6"]`);
    assert(mon6.includes('체육'), `월 6교시 「${mon6}」`);
    // 고친 칸도 남고, 다음 주는 5교시까지
    await page.fill(`${C} textarea[data-wc="0-6"]`, '학급 회의');
    await page.click(`${C} [data-w="next"]`);
    assert(!(await page.$(`${C} textarea[data-wc="0-6"]`)) && await page.$(`${C} textarea[data-wc="0-5"]`), '다음 주 5교시');
    await page.click(`${C} [data-w="prev"]`);
    assert(await page.inputValue(`${C} textarea[data-wc="0-6"]`) === '학급 회의', '고친 칸');
  }],
  ['[3] 완료로 체크한 날을 재량휴업일로 넣으면 실시 시수에서 빠짐', async () => {
    await enter(page, 'class', 'today');
    await day('2026-11-17');
    const name = (await stored('class:timetable')).cells[1][0], m = page.locator(`${C} .cls-today li[data-p="1"] [data-mark="done"]`);
    if ((await m.getAttribute('aria-pressed')) !== 'true') { await m.click(); await page.waitForTimeout(200); if (await page.$('#sheetRoot [data-close]')) await page.keyboard.press('Escape'); }
    const done = () => page.evaluate(async n => { const M = await import('./menus/class/class-model.js'); const c = M.makeCtx(), s = M.findSubject(c.subjects, n); return s ? M.hours(c, s).done : -1; }, name);
    const before = await done();
    assert(before > 0, `${name} 실시 ${before}`);
    await page.evaluate(async () => { const S = await import('./core/store.js'); const s = S.get('school', {}) || {}; S.set('school', { ...s, breaks: [...(s.breaks || []), { from: '2026-11-17', to: '2026-11-17', label: '재량휴업일' }] }); });
    assert(await done() < before, `뺀 뒤 ${await done()} / ${before}`);
    assert((await stored('class:log'))['2026-11-17'][1].status === 'done', '기록은 남음');
  }],
  ['[5] 누적 폼 응답을 다시 넣어도 「골라 주세요」 줄이 겹치지 않고, 골라 넣은 응답은 다시 안 물음', async () => {
    await enter(page, 'training', 'board');
    const rows = ['2026/11/02 10:00:00,김하늘,충남-직무-2026-001', '2026/11/03 10:00:00,김하늘,충남-직무-2026-002'];
    const pend = () => page.$$eval(`${V} .tr-pend-list li`, l => l.length);
    await form(rows);
    assert(await pend() === 2, '처음 ' + await pend());
    await page.selectOption(`${V} [data-tr-psid="0"]`, 'a');
    await form(rows);
    assert(await pend() === 2 && await page.inputValue(`${V} [data-tr-psid="0"]`) === 'a', '다시 ' + await pend());
    await page.click(`${V} [data-tr="bpPut"][data-i="0"]`);
    assert((await stored('training:board')).marks.c1.a.code === '충남-직무-2026-001', '넣기');
    await form(rows);
    assert(await pend() === 1, '넣은 뒤 ' + await pend());
  }],
  ['[1] 번호·쉼표·부서 앞 명단 붙여넣기', async () => {
    await page.click(`${V} [data-tr="staff"]`);
    await page.fill('#trStaffText', '1 이바다\n교무부: 한가람, 박솔빛\n오새봄(연구부)');
    await page.click('#trStaffAdd');
    const s = (await stored('training:board')).staff.slice(2).map(x => `${x.name}|${x.dept}`).join();
    assert(s === '이바다|,한가람|교무부,박솔빛|교무부,오새봄|연구부', s);
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
