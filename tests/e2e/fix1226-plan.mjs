// 열 번째 버그 찾기 · 계획·품의 — 예시는 지어낸 것
//  1) 한글 견적서의 합친 칸(「구분」 두 줄): 둘째 줄부터 칸이 밀려 「5」가 품명·단가가 수량이 되지 않게
//  2) 부가세 별도 견적서를 붙여 넣으면 적힌 합계가 총액 칸에 들어가 확인 목록이 알려 줌
//  3) 확정한 연간계획의 업무명을 바꾸면 학사일정에 옛 이름 일정이 남지 않음
import { open, run, assert, enter } from './helpers.mjs';
import { makeHwpx } from '../../web/core/hwpx.js';
import { unzip, zipStore } from '../../web/core/zip.js';

const t = await open();
const { page, url } = t;
await page.clock.setFixedTime(new Date('2026-12-23T09:00:00'));
const YP = { id: 'yp1', name: '독서교육', year: 2026, goal: '책 읽기', owner: '', budget: '', sources: {}, sourceNames: {}, review: null, guide: null,
  draft: { purpose: '책을 즐긴다.', policy: '', details: '', evaluation: '', schedule: [{ title: '독서 주간', date: '2027-01-13' }], budget: [] }, rv: [], status: 'final', step: 5, maxStep: 5, updatedAt: 1 };
await page.addInitScript(p => {
  if (localStorage.getItem('ssam:__seeded')) return;
  localStorage.setItem('ssam:__seeded', '1');
  localStorage.setItem('ssam:purchase:view', JSON.stringify('full'));
  localStorage.setItem('ssam:yearplans', JSON.stringify([p]));
  localStorage.setItem('ssam:yearplan:current', JSON.stringify(p.id));
  localStorage.setItem('ssam:calendar', JSON.stringify([{ date: '2027-01-13', title: '독서교육: 독서 주간', source: 'year:yp1' }]));
}, YP);
/* 견적서 표: 「소모품」 칸이 두 줄에 걸침 */
async function quoteHwpx() {
  const rows = [['구분', '품명', '수량', '단가', '금액'], ['소모품', '색종이', '10', '3,000', '30,000'], ['@@', '풀', '5', '1,000', '5,000'], ['비품', '의자', '1', '50,000', '50,000'], ['합계', '', '', '', '85,000']];
  const files = await unzip(makeHwpx({ title: '견 적 서', blocks: [{ type: 'table', head: true, rows }] }));
  let x = new TextDecoder().decode(files.get('Contents/section0.xml'));
  x = x.replace(/<hp:tc\b(?:(?!<hp:tc\b)[\s\S])*?@@[\s\S]*?<\/hp:tc>/, '').replace(/(<hp:cellAddr colAddr="0" rowAddr="1"\/><hp:cellSpan colSpan="1" rowSpan=")1"/, '$12"');
  return Buffer.from(zipStore([...files].map(([name, data]) => ({ name, data: name === 'Contents/section0.xml' ? x : data }))));
}
const P = 'section[data-menu="purchase"]';
const form = () => page.evaluate(() => JSON.parse(localStorage.getItem('ssam:purchase:current')).form);
const items = async () => (await form()).items.filter(i => i.name).map(i => `${i.name} ${i.qty}×${i.price}`).join(' / ');
await page.goto(url);
await page.waitForTimeout(400);

await run('fix1226-plan', [
  ['한글 견적서: 합친 「구분」 칸 아래 줄도 품명·수량·단가가 제자리', async () => {
    await enter(page, 'purchase', 'new');
    await page.setInputFiles(`${P} #pcIntakeFile`, { name: '견적서.hwpx', mimeType: 'application/hwp+zip', buffer: await quoteHwpx() });
    await page.waitForFunction(() => /의자/.test(localStorage.getItem('ssam:purchase:current') || ''), null, { timeout: 8000 });
    assert(await items() === '색종이 10×3000 / 풀 5×1000 / 의자 1×50000', await items());
    assert(!(await form()).total, '합계가 맞으면 총액 칸은 빈칸');
  }],
  ['부가세 별도 견적서를 붙여 넣으면 총액이 달라요', async () => {
    await page.evaluate(() => { localStorage.removeItem('ssam:purchase:current'); });
    await page.reload(); await page.waitForTimeout(400);
    await enter(page, 'purchase', 'new');
    await page.fill(`${P} #pcIntake`, '품명\t수량\t단가\t금액\nA4용지\t5\t20,000\t100,000\n색종이\t10\t3,000\t30,000\n공급가액\t\t\t130,000\n부가세\t\t\t13,000\n합계\t\t\t143,000');
    await page.click(`${P} [data-pc="intake"]`);
    await page.waitForFunction(() => /색종이/.test(localStorage.getItem('ssam:purchase:current') || ''), null, { timeout: 8000 });
    assert((await form()).total === '143000', JSON.stringify((await form()).total));
    const toast = await page.evaluate(() => document.body.textContent);
    assert(/적힌 합계는 143,000원인데 품목 합은 130,000원/.test(toast), '넣은 뒤 알림 없음');
    assert(await page.inputValue(`${P} [data-k="total"]`) === '143000', '총액 칸');
  }],
  ['연간계획: 확정한 뒤 업무명을 바꾸면 학사일정의 옛 이름 일정이 빠지고 「작성 중」', async () => {
    await enter(page, 'plan', 'year');
    const Y = 'section[data-menu="plan"] .yp-box';
    await page.click(`${Y} [data-step="1"]`);
    await page.fill(`${Y} #ypName`, '책 읽는 학교');
    await page.waitForTimeout(600);
    const s = await page.evaluate(() => ({ cal: JSON.parse(localStorage.getItem('ssam:calendar')), st: JSON.parse(localStorage.getItem('ssam:yearplans'))[0].status }));
    assert(!s.cal.length && s.st === 'draft', JSON.stringify(s));
  }]
]);
await t.close();
