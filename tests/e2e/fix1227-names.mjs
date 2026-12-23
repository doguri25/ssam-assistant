/* 2026-12-23 이름 가리기·「쌤」 채팅(열한 번째 버그 찾기): 엑셀 표를 붙여 넣은 품의, 쓰던 글을 고쳐 달라는 말, 점수를 묻는 말, 공문 목록,
   AI로 실제 나가는 글에 홀로 놓인 이름·집 주소가 없는지, 빠른 찾기 말. 이름은 모두 지어낸 것 */
import { open, run, assert, mockClaude } from './helpers.mjs';
const t = await open(); const { page, url } = t;
await page.addInitScript(() => {
  if (localStorage.getItem('ssam:seeded')) return;
  const put = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  put('seeded', 1);
  put('engine', { engine: 'claude', keys: { claude: 'sk-test' }, remember: true });
  put('class', { count: 25, except: [] });
  put('letter:cur', { id: 'lt9', memo: '겨울방학 안내', sources: [], out: { title: '겨울방학 안내', date: '2026-12-20', body: ['1. 방학 기간'], replyOn: false, reply: { title: '', fields: [], due: '' }, short: '' }, send: { title: '', body: '' } });
});
const prompts = [];
await mockClaude(page, async ({ body, prompt }) => { prompts.push(JSON.stringify(body)); return prompt.includes('[쌤비서 채팅]\n') ? '{"reply":"네, 도와드릴게요.","actions":[],"choices":[]}' : '{}'; });
await page.goto(url);
await page.waitForSelector('#inboxFab');
const C = '#chatPanel';
const last = who => page.evaluate(w => { const l = [...document.querySelectorAll(`#chatLog .chat-msg${w}`)], m = l[l.length - 1]; return m ? { id: m.dataset.id, wait: m.classList.contains('wait'), bot: m.classList.contains('bot'), text: m.innerText } : { id: '' }; }, who);
const send = async text => {
  if (await page.isHidden(C).catch(() => true)) await page.click('#inboxFab');
  await page.waitForSelector(`${C}:not([hidden])`);
  const prev = (await last('')).id;
  await page.fill('#chatText', text); await page.click('#chatSend');
  for (let i = 0; i < 100; i++) { const m = await last(''); if (m.bot && !m.wait && m.id !== prev) return m.text; await page.waitForTimeout(100); }
  throw new Error('답이 없음: ' + text);
};
const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem('ssam:' + k) || 'null'), k);

await run('fix1227-names', [
  ['엑셀 표를 붙이고 「품의해줘」: 수량·단가가 제 칸에', async () => {
    await send('품의해줘\n품명\t수량\t단가\t금액\n색연필\t10\t5000\t50000\n도화지\t100\t30\t3000');
    let got = null;
    for (let i = 0; i < 60; i++) { const c = await ls('purchase:current'); got = c && c.form && c.form.items.filter(x => x.name).map(x => [x.name, Number(x.qty), Number(x.price)]); if (got && got.length === 2) break; await page.waitForTimeout(100); }
    assert(JSON.stringify(got) === JSON.stringify([['색연필', 10, 5000], ['도화지', 100, 30]]), JSON.stringify(got));
  }],
  ['「가정통신문 좀 더 부드럽게 바꿔줘」: 새로 쓰지 않고 쓰던 글 그대로', async () => {
    const wrote = () => prompts.filter(x => x.includes('부드럽게')).length, a = await send('가정통신문 좀 더 부드럽게 바꿔줘');
    assert(a.includes('쓰던 글은 그대로 두었어요'), a);
    const c = await ls('letter:cur');
    assert(c.memo === '겨울방학 안내' && c.out.title === '겨울방학 안내' && !wrote(), JSON.stringify(c));
  }],
  ['「결과보고서 짧게 줄여줘」「처리해야 할 공문」: 그 화면만 열고 AI를 부르지 않음', async () => {
    await page.waitForTimeout(500);
    const n = prompts.length;
    assert((await send('결과보고서 짧게 줄여줘')).includes('직접 고쳐 주세요'), '결과 보고 말');
    assert((await send('처리해야 할 공문')).includes('공문 처리로 왔어요'), '공문 말');
    assert(prompts.length === n, 'AI를 부름');
  }],
  ['「3번 수학 점수」는 메모로 넣지 않고 점수를 답함, 「메모 3번 발표 잘함」은 메모', async () => {
    const a = await send('3번 수학 점수');
    assert(/단원평가/.test(a) && !/넣었어요/.test(a), a);
    assert((await send('메모 3번 발표 잘함')).includes('넣었어요'), '메모에 넣지 않음');
    let memo = '';
    for (let i = 0; i < 30 && !memo; i++) { memo = (((await ls('hk')) || { students: [] }).students.find(s => s.no === 3) || {}).memo || ''; await page.waitForTimeout(100); }
    assert(memo.includes('발표 잘함') && !memo.includes('수학 점수'), `메모: ${memo}`);
    // 적어 둔 메모를 묻는 말은 메모에 넣지 않고 보여 줌, 「3교시 완료」는 시간표 답이 아니라 오늘 수업으로
    assert((await send('3번 메모 뭐 적었더라')).includes('발표 잘함'), '메모를 보여 주지 않음');
    assert((await send('오늘 3교시 완료')).includes('오늘 수업'), '오늘 수업으로 가지 않음');
  }],
  ['채팅에서 AI로 나가는 글에 홀로 놓인 이름·집 주소·전화가 없음', async () => {
    const n = prompts.length;
    await send('남다율 연구부, 박솔빛 선정됨. 스레이넛이 발표함. 3학년 탁보결. 집 주소 새싹아파트 101동 1001호, 전화 1234-5678. 어떻게 정리하면 좋을까?');
    const sent = prompts.slice(n).join('\n');
    assert(sent.includes('선정됨'), 'AI를 부르지 않음');
    const left = ['남다율', '박솔빛', '스레이넛', '탁보결', '1001호', '1234-5678'].filter(x => sent.includes(x));
    assert(!left.length, `남은 것: ${left.join(', ')}`);
  }],
  ['빠른 찾기: 「품의서」 → 새 품의, 「현장체험학습」 → 행사계획', async () => {
    if (await page.isVisible(C)) await page.click(`${C} [data-chat="close"]`);
    for (const [q, title] of [['품의서', '새 품의'], ['현장체험학습', '행사계획']]) {
      await page.keyboard.press('Control+k');
      await page.fill('#findInput', q);
      assert((await page.innerText('#findList .fi-row')).includes(title), q);
      await page.keyboard.press('Escape');
    }
  }]
]);
await t.close();
