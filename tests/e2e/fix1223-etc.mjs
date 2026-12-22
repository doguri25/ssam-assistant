// 버그 찾기(2026-12-23) — 길이 한도에서 잘린 AI 답: 회의록은 한 번 더 묻고(안건 하나가 회의록 전체가 되지 않음), 그래도 잘리면 쓰던 회의록·쪽지가 그대로 ·
// 쪽지·회의록 넣기 칸에 글을 끌어 놓아도 써 둔 글이 남음 · 아주 긴 메모는 어디까지 정리했는지 알림. 글은 모두 지어낸 것
import { open, run, assert, mockClaude, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-11-13T10:00:00'));
await page.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });
const MIN = { title: '3학년 학년 협의회', date: '11-12', time: '15:00', place: '연구실', attendees: '5명',
  agenda: [{ title: '현장체험학습 장소', discussion: ['과학관이 가까움'], decisions: ['과학관으로 정함'] }, { title: '학예회', discussion: ['곡을 정함'], decisions: [] }], todos: [{ task: '버스 예약', who: '', due: '11-20' }], next: { date: '', topic: '' } };
const MSG = { kind: 'training', title: 'AI 활용 수업 연수', when: [{ date: '2026-11-20', time: '15:00' }], place: '시청각실', target: '전 교직원', apply: { due: '', how: '' }, bring: '', notes: '', points: ['수업 사례'] };
const prompts = []; let cut = () => false;
await mockClaude(page, async ({ prompt }) => {
  prompts.push(prompt);
  const full = prompt.startsWith('[회의록 정리]') ? JSON.stringify(MIN) : prompt.startsWith('[쪽지 안내]') ? JSON.stringify(MSG) : '{}';
  return cut(prompts.length) ? full.slice(0, prompt.startsWith('[회의록 정리]') ? 200 : 110) : full;
});
const P = 'section[data-menu="etc"]';
const toastHas = s => page.waitForFunction(s => ((document.querySelector('#toast') || {}).textContent || '').includes(s), s);
const minutes = () => page.evaluate(() => { const l = JSON.parse(localStorage.getItem('ssam:minutes:list') || '[]'); return l.length ? { title: l[0].title, agenda: l[0].agenda.map(a => a.title), todos: l[0].todos.length } : null; });
const until = async (fn, what) => { for (let i = 0; i < 100; i++) { if (await fn()) return; await page.waitForTimeout(50); } throw new Error(what); };
// 바깥 프로그램에서 고른 글을 놓기 칸 둘레에 놓음
const dropText = (zone, text) => page.evaluate(([zone, text]) => { const dt = new DataTransfer(); dt.setData('text/plain', text); document.querySelector(zone).dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true })); }, [zone, text]);
// 넣기 칸 안에서 첫 낱말을 골라 마우스로 끌어 옮김
const dragWord = async (id, n) => {
  await page.evaluate(([id, n]) => { const el = document.querySelector(id); el.focus(); el.setSelectionRange(0, n); }, [id, n]);
  const b = await page.locator(id).boundingBox();
  await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 70, b.y + 22, { steps: 5 }); await page.mouse.move(b.x + 220, b.y + 22, { steps: 5 }); await page.mouse.up();
};
await page.goto(url);
await page.waitForSelector('#inboxFab');

await run('fix1223-etc', [
  ['회의록: 잘린 답이 오면 한 번 더 물어 온전한 회의록을 넣음(안건 하나가 회의 이름이 되지 않음)', async () => {
    await enter(page, 'etc', 'minutes'); await page.waitForSelector(`${P} #mnPaste`);
    await page.fill('#mnPaste', '학년 협의회 메모. 체험학습은 과학관으로 정함. 학예회 곡을 정함');
    cut = n => n === 1;
    await page.click(`${P} [data-mn="read"]`);
    await toastHas('회의록을 정리했어요');
    assert(prompts.length === 2, 'AI 요청 ' + prompts.length);
    const m = await minutes();
    assert(m.title === '3학년 학년 협의회' && m.agenda.join('|') === '현장체험학습 장소|학예회' && m.todos === 1, JSON.stringify(m));
  }],
  ['회의록: 두 번 다 잘리면 읽지 못했다고 알리고 쓰던 회의록은 그대로', async () => {
    cut = () => true;
    await page.click(`${P} [data-mn="read"]`);
    await toastHas('AI 답을 읽지 못했어요');
    const m = await minutes();
    assert(m.title === '3학년 학년 협의회' && m.agenda.length === 2 && m.todos === 1, JSON.stringify(m));
    assert((await page.inputValue('#mnPaste')).startsWith('학년 협의회 메모'), '넣기 칸 글');
    cut = () => false;
  }],
  ['회의록: 아주 긴 메모는 어디까지 정리했는지 알림', async () => {
    await page.fill('#mnPaste', '그 부분은 조금 더 이야기해 보기로 했습니다.\n'.repeat(700));
    await page.click(`${P} [data-mn="read"]`);
    await page.click('#etcReread [data-reread="again"]'); // 이미 정리한 회의록에 다른 메모라 물음(2026-12-24)
    await toastHas('메모가 길어 앞 12,000자까지만 정리했어요');
  }],
  ['회의록 넣기 칸: 칸 안에서 낱말을 끌어 옮기면 옮겨지기만 하고(끝에 또 붙지 않음), 바깥 글은 끝에 더함', async () => {
    await page.fill('#mnPaste', '첫째 안건을 정함');
    await dragWord('#mnPaste', 2);
    await until(async () => (await page.inputValue('#mnPaste')).indexOf('첫째') > 0, await page.inputValue('#mnPaste'));
    assert((await page.inputValue('#mnPaste')).split('첫째').length === 2, await page.inputValue('#mnPaste'));
    await page.fill('#mnPaste', '써 둔 메모');
    await dropText('[data-mn-drop]', '끌어온 글');
    assert((await page.inputValue('#mnPaste')) === '써 둔 메모\n\n끌어온 글', await page.inputValue('#mnPaste'));
  }],
  ['쪽지 넣기 칸: 글을 끌어 놓아도 써 둔 글이 남고, 그 글로 쪽지를 씀', async () => {
    await enter(page, 'etc', 'message'); await page.waitForSelector(`${P} #msgPaste`);
    await page.fill('#msgPaste', '첫째 줄 연수 안내');
    await dragWord('#msgPaste', 2);
    await until(async () => (await page.inputValue('#msgPaste')).indexOf('첫째') > 0, '낱말만 남음: ' + await page.inputValue('#msgPaste'));
    assert((await page.inputValue('#msgPaste')).includes('줄 연수 안내'), await page.inputValue('#msgPaste'));
    await page.fill('#msgPaste', 'AI 활용 수업 연수 11월 20일 15시');
    await dropText('[data-msg-drop]', '장소는 시청각실');
    assert((await page.inputValue('#msgPaste')) === 'AI 활용 수업 연수 11월 20일 15시\n\n장소는 시청각실', await page.inputValue('#msgPaste'));
    await page.click(`${P} [data-msg="read"]`);
    await toastHas('쪽지를 썼어요');
    const p = prompts[prompts.length - 1];
    assert(p.includes('11월 20일 15시') && p.includes('장소는 시청각실'), p.slice(-400));
  }],
  ['쪽지: 답이 두 번 다 잘리면 써 둔 쪽지가 빈 칸으로 바뀌지 않음', async () => {
    const before = await page.inputValue(`${P} #msgBody`);
    assert(before.includes('AI 활용 수업 연수'), before);
    cut = () => true;
    await page.click(`${P} [data-msg="read"]`);
    await toastHas('AI 답을 읽지 못했어요');
    assert((await page.inputValue(`${P} #msgBody`)) === before, await page.inputValue(`${P} #msgBody`));
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join('\n')); }]
]);
await t.close();
