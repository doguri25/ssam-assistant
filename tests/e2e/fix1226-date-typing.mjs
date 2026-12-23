// 2026-12-23 날짜 칸을 자판으로 칠 때: 다 치기 전에 화면이 바뀌거나 칸에서 튕기지 않고, 두 자리 연도(「26」)는 2026년으로. 예시는 지어낸 것
import { open, run, assert, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-12-23T08:30:00'));
await page.goto(url);
await page.waitForTimeout(400);
await page.evaluate(async () => {
  const M = await import('./menus/class/class-model.js');
  M.setInfo({ grade: 3, room: 2 });
  M.setTimetable({ periods: 6, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학', '체육', '']) });
  localStorage.setItem('ssam:school', JSON.stringify({ name: '새싹초등학교', breaks: [{ label: '겨울방학', from: '2027-01-09', to: '2027-02-07' }] }));
});
await page.reload();
await page.waitForTimeout(500);
const focused = sel => page.evaluate(s => document.activeElement === document.querySelector(s), sel);
const val = sel => page.locator(sel).first().inputValue();
const type = async (sel, keys) => { await page.locator(sel).first().click({ position: { x: 18, y: 12 } }); for (const k of keys) await page.keyboard.press(k); await page.waitForTimeout(80); };
const D = '#clsDate', B = '[data-break="0"][data-f="from"]', head = () => page.locator('section[data-menu="class"]').innerText();

await run('fix1226-date-typing', [
  ['오늘 수업 날짜: 11월을 치는 동안 1월로 넘어가지 않고, Enter를 누르면 그날로', async () => {
    await enter(page, 'class', 'today');
    await type(D, [...'11052026']);
    assert(await val(D) === '2026-11-05' && await focused(D), `치는 중 ${await val(D)}`);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    assert(await val(D) === '2026-11-05' && /11\. ?5\.|11월 5일/.test(await head()), (await head()).slice(0, 200));
  }],
  ['오늘 수업 날짜: 두 자리 연도는 칸을 벗어나면 2026년으로 바뀌어 그날로', async () => {
    await type(D, [...'120126', 'Tab', 'Tab']);
    await page.waitForTimeout(200);
    assert(await val(D) === '2026-12-01' && /12\. ?1\.|12월 1일/.test(await head()), await val(D));
  }],
  ['오늘 수업 날짜: 달력에서 고르면(자판을 쓰지 않으면) 바로 그날로', async () => {
    await page.locator(D).evaluate(el => { el.value = '2026-12-22'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
    await page.waitForTimeout(200);
    assert(/12\. ?22\.|12월 22일/.test(await head()), '달력');
  }],
  ['방학 칸: 「26」으로 친 해가 0026년으로 저장되지 않음', async () => {
    await enter(page, 'settings', 'school');
    await type(B, [...'122626', 'Tab', 'Tab']);
    assert(await val(B) === '2026-12-26', await val(B));
    await page.click('[data-set="saveSchool"]');
    await page.waitForTimeout(200);
    const from = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:school')).breaks[0].from);
    assert(from === '2026-12-26', from);
  }],
  ['페이지 오류 없음', async () => assert(!errors.length, errors.join('\n'))],
]);
await t.close();
