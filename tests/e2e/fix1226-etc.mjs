/* 2026-12-23 버그 찾기(문서·소통, 채팅): 앱이 실제로 보내는 요청에 외국 이름·번호가 남지 않는지, 넣어 둔 글을 두고 다른 것을 열면 묻는지,
   채팅에서 한 문장에 두 가지 일. 예시 이름은 지어낸 것 */
import { open, run, assert, mockClaude, enter, answered } from './helpers.mjs';
const t = await open(); const { page, url, errors } = t;
await page.addInitScript(() => {
  if (localStorage.getItem('ssam:engine')) return;
  const put = (k, v) => localStorage.setItem(`ssam:${k}`, JSON.stringify(v));
  put('engine', { engine: 'claude', keys: { claude: 'sk-test' }, remember: true });
  put('letter:list', [{ id: 'lt1', at: 1, sources: [], memo: '옛 메모', out: { title: '지난 안내', date: '2026-12-01', body: ['1. 가'], replyOn: false, reply: { title: '', fields: [], due: '' }, short: '' }, send: { title: '', body: '' } }]);
  put('minutes:list', [{ id: 'mn1', at: 1, kind: 'etc', title: '지난 협의회', date: '2026-12-01', agenda: [{ title: '가', discussion: ['나'], decisions: [] }], todos: [], next: {} }]);
  put('msg:list', [{ id: 'msg1', at: 1, title: '지난 쪽지', kind: 'etc', m: { kind: 'etc', title: '지난 쪽지', when: [], apply: {} }, len: 'base', attach: [] }]);
});
const prompts = [];
await mockClaude(page, async ({ body }) => { prompts.push(JSON.stringify(body)); return '{"title":"겨울방학 안내","agenda":[],"todos":[],"when":[],"items":["1. 가"]}'; });
const P = 'section[data-menu="etc"]', NEW = '오늘 적은 새 메모예요. 아직 정리하지 않았어요';
const until = async (f, why) => { for (let i = 0; i < 60; i++) { if (await f()) return; await page.waitForTimeout(100); } throw new Error(why); };
await page.goto(url);
/* [탭, 넣기 칸, 최근 열기, 정리 단추] */
const TABS = [['letter', '#lfMemo', '[data-lf-open="lt1"]', '[data-lf="write"]'], ['minutes', '#mnPaste', '[data-mn-open="mn1"]', '[data-mn="read"]'], ['message', '#msgPaste', '[data-msg-open="msg1"]', '[data-msg="read"]']];
await run('문서·소통 버그(2026-12-23)', [
  ...TABS.map(([tab, box, op]) => [`${tab}: 넣어 둔 글을 두고 최근 것을 열면 묻고, 그만두면 글이 그대로`, async () => {
    await enter(page, 'etc', tab);
    await page.fill(`${P} ${box}`, NEW);
    let asked = '';
    page.once('dialog', d => { asked = d.message(); d.dismiss(); });
    await page.click(`${P} ${op}`);
    await until(async () => !!asked, '묻지 않음'); await answered(page);
    assert(await page.inputValue(`${P} ${box}`) === NEW, '넣은 글이 사라짐');
    page.once('dialog', d => d.accept());
    await page.click(`${P} ${op}`);
    await until(async () => (await page.inputValue(`${P} ${box}`)) !== NEW, '비우고 넘어가지 않음');
  }]),
  ...TABS.map(([tab, box, , read]) => [`${tab}: AI로 보낸 요청에 외국 이름·번호가 없음`, async () => {
    await enter(page, 'etc', tab);
    await page.click(`${P} [data-${{ letter: 'lf', minutes: 'mn', message: 'msg' }[tab]}="new"]`);
    await page.fill(`${P} ${box}`, '다문화 학생: 응우옌티란, 압둘라\n3번 김하늘 어머니 상담 010/1234/5678\n알리나가 결석함\nNguyen Thi Lan 학생 전입\n전입생: 탁보결\n겨울방학 안내 회의 12월 31일');
    const n = prompts.length;
    await page.click(`${P} ${read}`);
    await until(async () => prompts.length > n, 'AI를 부르지 않음');
    const sent = prompts.slice(n).join('\n'), left = ['응우옌', '압둘라', '김하늘', '알리나', 'Nguyen', '탁보결', '010/1234'].filter(x => sent.includes(x));
    assert(sent.includes('겨울방학 안내') && !left.length, `남은 것: ${left.join(', ')}`);
  }]),
  ['채팅: 「3번 … 메모하고 오늘 시간표 알려줘」는 두 가지를 모두 함', async () => {
    await page.click('#inboxFab');
    const ta = page.locator('#chatPanel textarea');
    await ta.fill('3번 발표를 잘함 메모하고 오늘 시간표 알려줘'); await ta.press('Enter');
    await until(async () => page.evaluate(() => Object.keys(localStorage).some(k => (localStorage.getItem(k) || '').includes('발표를 잘함'))), '메모가 저장되지 않음');
    await until(async () => /시간표/.test(await page.evaluate(() => { const c = document.querySelector('#chatPanel').cloneNode(true); c.querySelectorAll('textarea').forEach(x => x.remove()); return c.textContent.replace('오늘 시간표 알려줘', ''); })), '시간표 답이 없음');
  }],
  ...[['minutes', '#mnPaste', './menus/etc/minutes.js', 'putMinutesText', '2학기 학년 협의회 메모: 현장 체험 학습 장소 정함'], ['message', '#msgPaste', './menus/etc/message.js', 'putMessageFiles', '2월 5일 졸업식 준비 안내']].map(([tab, box, mod, fn, text]) =>
    [`${tab}: 채팅에서 넘긴 글도 넣기 칸의 안 쓴 글을 묻지 않고 바꾸지 않음`, async () => {
      await enter(page, 'etc', tab);
      await page.click(`${P} [data-${{ minutes: 'mn', message: 'msg' }[tab]}="new"]`);
      await page.fill(`${P} ${box}`, NEW);
      const put = () => page.evaluate(async ([m, f, t]) => { const x = await import(m); return f === 'putMinutesText' ? x[f](t) : x[f]([], { text: t }); }, [mod, fn, text]);
      let asked = '';
      page.once('dialog', d => { asked = d.message(); d.dismiss(); });
      assert(await put() === 'ask', '묻는 상태가 아님'); await until(async () => !!asked, '묻지 않음'); await answered(page);
      assert(await page.inputValue(`${P} ${box}`) === NEW, '넣은 글이 사라짐');
      page.once('dialog', d => d.accept());
      const n = prompts.length;
      await put();
      await until(async () => prompts.length > n, '비우고 넘어가도 읽지 않음');
      assert(prompts[n].includes(text.slice(0, 8)), '넘긴 글을 읽지 않음');
      await page.waitForTimeout(300);
    }]),
  ['쪽지: 스캔이 4쪽을 넘으면 뒤쪽을 읽지 않았다고 알림', async () => {
    await enter(page, 'etc', 'message');
    await page.click(`${P} [data-msg="new"]`);
    await page.evaluate(() => { const px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='; window.SSAM.files.toImages = async () => Array.from({ length: 6 }, () => ({ mime: 'image/png', data: px.split(',')[1], url: px })); });
    await page.setInputFiles(`${P} #msgFile`, { name: '스캔.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') });
    await page.click(`${P} [data-msg="read"]`);
    await until(async () => page.evaluate(() => document.body.innerText.includes('앞 4쪽까지만 읽어서')), '알리지 않음');
  }],
  ['화면 오류 없음', async () => assert(!errors.length, errors.join(' / '))]
]);
await t.close();
