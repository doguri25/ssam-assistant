// 여덟 번째 버그 찾기 · 품의 — 예산 장부와 품의의 이어짐, 넣기 칸의 표·합계 줄. 예시는 지어낸 것
//  1) 예산 탭에서 [장부에서 빼기] 한 품의는 고치거나 [열기]해도 「예정」으로 되살아나지 않음 → [에듀파인에 올렸어요]를 누르면 다시 들어감
//  2) 초안을 쓰는 중에 [새로 쓰기]를 눌러도 그 품의가 장부(예정)에 들어감
//  3) 도서 구입 표 + 「소요예산: 금…원(금…)」 줄: 권수·단가가 바뀌지 않고 총액이 두 배가 되지 않음
import { open, run, assert, enter, mockClaude } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-12-23T09:00:00'));
await page.addInitScript(() => {
  if (localStorage.getItem('ssam:__seeded')) return;
  localStorage.setItem('ssam:__seeded', '1');
  localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true }));
  localStorage.setItem('ssam:purchase:view', JSON.stringify('full'));
  localStorage.setItem('ssam:budget:projects', JSON.stringify([{ id: 'bpA', name: '과학실 운영', amount: 500000, due: '' }]));
});
let slow = 0;
await mockClaude(page, async ({ prompt }) => {
  if (prompt.startsWith('[품의 초안]')) { if (slow) await new Promise(r => setTimeout(r, slow)); return JSON.stringify({ title: '과학 실험 재료 구입', intro: '과학 실험 재료를 구매하고자 합니다.', fields: {} }); }
  if (prompt.startsWith('[품의 검토]')) return JSON.stringify({ items: [] });
  return '{}';
});
const P = 'section[data-menu="purchase"]';
const ledger = async () => JSON.stringify((await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:budget:ledger') || '[]'))).map(l => [l.project, l.amount, l.posted]));
const intake = async text => {
  await page.fill(`${P} #pcIntake`, text);
  await page.click(`${P} [data-pc="intake"]`);
  await page.waitForFunction(s => !!document.querySelector(`${s} [data-item="0"][data-f="name"]`)?.value, P);
};
const fresh = async () => {
  await page.click(`${P} [data-pc="fresh"]`);
  await page.waitForTimeout(200);
  if (await page.$('#sheetRoot #pcSwapOk')) await page.click('#sheetRoot #pcSwapOk');
  await page.waitForTimeout(200);
};
await page.goto(url);
await page.waitForTimeout(400);

await run('fix1223-plan', [
  ['[장부에서 빼기] 한 품의는 고치거나 [열기]해도 되살아나지 않고, [에듀파인에 올렸어요]면 다시 들어감', async () => {
    await enter(page, 'purchase', 'new');
    await intake('비커 8개 4,500원');
    await page.fill(`${P} #pcPurpose`, '용해와 용액 실험');
    await page.selectOption(`${P} #pcProjectSel`, 'bpA');
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForSelector(`${P} [data-pc="post"]`);
    assert(await ledger() === '[["bpA",36000,false]]', '초안 뒤 ' + await ledger());
    await enter(page, 'purchase', 'budget');
    await page.waitForSelector(`${P} [data-bd="rm"]`, { state: 'attached' });
    await page.evaluate(s => document.querySelector(`${s} [data-bd="rm"]`).click(), P);
    assert(await ledger() === '[]', '뺀 뒤 ' + await ledger());
    await enter(page, 'purchase', 'new');
    await page.fill(`${P} #pcMemo`, '과학실');
    await page.waitForTimeout(300);
    assert(await ledger() === '[]', '칸을 고친 뒤 ' + await ledger());
    await fresh();
    await enter(page, 'purchase', 'recent');
    await page.click(`${P} [data-recent-open]`);
    await page.waitForSelector(`${P} [data-pc="post"]`);
    assert(await ledger() === '[]', '[열기] 뒤 ' + await ledger());
    await page.click(`${P} [data-pc="post"]`);
    await page.waitForSelector(`${P} #pcPosted`);
    assert(await ledger() === '[["bpA",36000,true]]', '올린 뒤 ' + await ledger());
  }],
  ['초안을 쓰는 중에 [새로 쓰기]를 눌러도 그 품의가 장부에 예정으로 들어감', async () => {
    await fresh();
    await intake('시험관 10개 2,000원');
    await page.fill(`${P} #pcPurpose`, '용해와 용액 실험');
    slow = 1200;
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForTimeout(200);
    await fresh();
    await page.waitForTimeout(1800);
    slow = 0;
    assert((await ledger()).includes('20000,false'), await ledger());
  }],
  ['도서 구입 표: 정가·할인가·수량을 바로 읽음, 「소요예산: 금…」 줄은 품목이 아니라 총액', async () => {
    const vals = f => page.$$eval(`${P} [data-item][data-f="${f}"]`, els => els.map(e => e.value).join('/'));
    await fresh();
    await intake('도서명\t저자\t출판사\t정가\t할인가\t수량\t금액\n아홉 살 마음 사전\t박솔빛\t새싹\t12,000\t10,800\t5\t54,000');
    assert(await vals('qty') === '5' && (await vals('price')).replace(/,/g, '') === '10800', `${await vals('qty')} × ${await vals('price')}`);
    await fresh();
    await intake('1. 색종이 10묶음 3,000원\n2. 1.5V 건전지 20개 500원\n소요예산: 금40,000원(금사만원)');
    assert(await vals('name') === '색종이/1.5V 건전지', await vals('name'));
    assert((await page.inputValue(`${P} [data-k="total"]`)).replace(/\D/g, '') === '40000', '총액 칸');
  }],
  ['페이지 오류 없음', async () => { assert(errors.length === 0, errors.join(' | ')); }]
]);
await t.close();
