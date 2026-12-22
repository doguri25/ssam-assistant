// 버그 찾기(2026-12-22) — 채팅에 학생 여러 명을 줄마다 쓰면 학생마다 따로(되돌리기는 한 번에), 한 줄에 섞이면 되물음 · 「품의 수정해 줘」는 쓰던 품의를 치우지 않음 ·
// 출결 규정 질문은 기초학력 출석으로 답하지 않음 · 오늘 할 일의 평가지 채점 줄은 그 기록(전담이면 평어가 남은 반) · 고친 가정통신문은 다시 쓰기 전에 물음. 글은 모두 지어낸 것
import { open, run, assert, mockClaude, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-11-05T09:00:00'));
await page.addInitScript(() => {
  if (localStorage.getItem('ssam:seeded')) return;
  const put = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  put('seeded', 1);
  put('engine', { engine: 'claude', keys: { claude: 'sk-test' }, remember: true });
  put('hk', { settings: {}, students: [{ id: 'h5', no: 5, label: '', memo: '[11. 3.] 책을 즐겨 읽음', results: [], done: 0 }] });
  put('class', { count: 25, except: [] });
  put('purchase:current', { id: 'pc1', form: { type: 'goods', project: '과학 실험', items: [{ name: '비커', spec: '500ml', qty: 10, unit: '개', price: 3000 }] }, draft: { title: '과학 실험 재료 구입', intro: '과학 실험 재료를 구입하고자 합니다.' } });
  const st = (id, no, text) => ({ id, no, label: '', score: 90, level: 'high', text, status: 'done', skip: false });
  const rec = (title, students, more = {}) => ({ title, unitId: '', criteria: '', critDocs: [], students, createdAt: 1, settings: {}, ...more });
  // 우리 반: 다 쓴 기록과 평어 2명 남은 기록, 전담: 두 반 가운데 3-2만 평어가 남음
  put('gr:gA', rec('수학 분수', [st('a1', 1, '분수의 크기를 비교함.')]));
  put('gr:gB', rec('국어 발표', [st('b1', 1, '또렷하게 발표함.'), st('b2', 2, ''), st('b3', 3, '')]));
  put('gr:gC1', rec('영어 말하기 · 3-1반', [st('c1', 1, '알맞은 억양으로 말함.')], { jd: { set: 'j1', ban: '3-1', count: 1 } }));
  put('gr:gC2', rec('영어 말하기 · 3-2반', [st('d1', 1, '짝과 묻고 답함.'), st('d2', 2, '')], { jd: { set: 'j1', ban: '3-2', count: 2 } }));
  put('grs', ['gA', 'gB', 'gC1', 'gC2']);
  put('jds', ['j1']);
  put('jd:j1', { id: 'j1', title: '영어 말하기', unitId: '', criteria: '', critDocs: [], cur: 0, settings: {}, classes: [{ ban: '3-1', count: 1, except: [], gid: 'gC1' }, { ban: '3-2', count: 2, except: [], gid: 'gC2' }], createdAt: 1 });
});
const prompts = []; let letters = 0, hold = null;
await mockClaude(page, async ({ prompt }) => {
  prompts.push(prompt);
  if (prompt.includes('[쌤비서 채팅]\n')) return JSON.stringify({ reply: '질병 결석은 진료 확인서로 처리해요.', actions: [], choices: [] });
  if (prompt.includes('가정통신문')) { const n = ++letters; if (hold) await hold; return JSON.stringify({ title: `체험학습 안내 ${n}`, greeting: '안녕하십니까?', body: [`본문 ${n}`], short: `짧은 글 ${n}`, reply: { need: true, title: '참가 신청서', fields: ['참가 여부: 참가 / 불참'], due: '' }, related: [], target: '' }); }
  return '{}';
});
await page.goto(url);
await page.waitForSelector('#inboxFab');

const C = '#chatPanel';
const openChat = async () => { if (await page.isHidden(C)) await page.click('#inboxFab'); await page.waitForSelector(`${C}:not([hidden])`); };
const closeChat = async () => { if (await page.isVisible(C)) await page.click(`${C} [data-chat="close"]`); };
const lastBot = () => page.evaluate(() => { const l = [...document.querySelectorAll('#chatLog .chat-msg.bot .chat-bub')]; return l.length ? l[l.length - 1].innerText : ''; });
const lastId = () => page.evaluate(() => { const l = [...document.querySelectorAll('#chatLog .chat-msg')]; return l.length ? l[l.length - 1].dataset.id || '' : ''; });
const answered = prev => page.waitForFunction(prev => { const l = [...document.querySelectorAll('#chatLog .chat-msg')], m = l[l.length - 1];
  return !!m && m.classList.contains('bot') && !m.classList.contains('wait') && m.dataset.id !== prev; }, prev);
const sendWait = async text => { await openChat(); const prev = await lastId(); await page.fill('#chatText', text); await page.click('#chatSend'); await answered(prev); return lastBot(); };
const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem('ssam:' + k) || 'null'), k);
const memos = async () => Object.fromEntries((await ls('hk')).students.map(s => [s.no, s.memo]).filter(x => x[1]));
const same = async (want, what) => { for (let i = 0; i < 30 && JSON.stringify(await memos()) !== JSON.stringify(want); i++) await page.waitForTimeout(100); assert(JSON.stringify(await memos()) === JSON.stringify(want), `${what}: ${JSON.stringify(await memos())}`); };
const BASE = { 5: '[11. 3.] 책을 즐겨 읽음' };
const lcur = () => ls('letter:cur');
const waitTitle = v => page.waitForFunction(v => (document.querySelector('[data-lo="title"]') || {}).value === v, v);

await run('fix1222-chat', [
  ['두 줄에 두 학생: 학생마다 따로 들어가고 [되돌리기]는 한 번에', async () => {
    const a = await sendWait('5번 청소 열심히 함\n8번 김하늘과 발표 잘함');
    assert(a.includes('5·8번 행동특성 메모에 따로 넣었어요') && a.includes('5번 「[11. 5.] 청소 열심히 함」') && a.includes('8번 「[11. 5.] ○○○과 발표 잘함」'), a);
    await same({ 5: '[11. 3.] 책을 즐겨 읽음\n[11. 5.] 청소 열심히 함', 8: '[11. 5.] ○○○과 발표 잘함' }, '메모');
    assert(!JSON.stringify(await ls('chat')).includes('김하늘'), '기록에 이름이 남음');
    const prev = await lastId();
    await page.click('#chatLog [data-undo]'); await answered(prev);
    assert((await lastBot()).includes('5·8번 메모를 되돌렸어요'), await lastBot());
    await same(BASE, '되돌린 메모');
  }],
  ['한 줄에 두 학생이 섞이면 넣지 않고 되물음', async () => {
    for (const s of ['5번 청소 열심히 함, 8번 발표 잘함', '5번 속상해함\n8번이 놀려서 울었음']) {
      const a = await sendWait(s);
      assert(a.includes('메모에 넣지 않았어요') && a.includes('줄을 바꿔'), `${s} → ${a}`);
    }
    await same(BASE, '메모가 바뀜');
  }],
  ['한 학생 메모는 지금처럼', async () => {
    const a = await sendWait('5번 8번과 토론함');
    assert(a.includes('5번 행동특성 메모에 넣었어요') && a.includes('\n「[11. 5.] 8번과 토론함」'), a);
  }],
  ['「품의 수정해줘」「품의 한글 파일로 내려받아줘」는 쓰던 품의를 그대로 두고 AI를 부르지 않음', async () => {
    const n0 = prompts.length;
    for (const s of ['품의 수정해줘', '품의 한글 파일로 내려받아줘']) { const a = await sendWait(s); assert(a.includes('새 품의로 왔어요'), `${s} → ${a}`); }
    assert((await sendWait('어제 만든 품의 보여줘')).includes('최근 작성으로 왔어요'), await lastBot());
    const c = await ls('purchase:current');
    assert(c.id === 'pc1' && c.draft.title === '과학 실험 재료 구입', JSON.stringify(c));
    assert((await sendWait('어제 만든 가정통신문 보여줘')).includes('가정통신문으로 왔어요'), await lastBot());
    assert(!(await lcur()), '새 가정통신문을 만듦');
    assert(prompts.length === n0, 'AI를 부름');
  }],
  ['「독감 걸리면 출석 인정 결석이야?」는 도우미가 답함', async () => {
    const a = await sendWait('독감 걸리면 출석 인정 결석이야?');
    assert(a.includes('진료 확인서') && !a.includes('기초학력'), a);
    await closeChat();
  }],
  ['오늘 할 일의 평가지 채점: 우리 반은 그 기록, 전담은 평어가 남은 반이 열림', async () => {
    const press = async title => { await enter(page, 'home'); await page.click(`[data-hm-row]:has-text("${title}")`); };
    await press('국어 발표');
    await page.waitForFunction(() => document.querySelector('#grTitle')?.value === '국어 발표');
    await press('영어 말하기');
    await page.waitForFunction(() => (document.querySelector('.jd-ban[aria-pressed="true"] b') || {}).textContent === '3-2반');
    // 채팅의 오늘 할 일 줄도(전담에서 우리 반 기록으로)
    await openChat(); await page.click('#chatLog .cb-line:has-text("국어 발표")'); await closeChat();
    await page.waitForFunction(() => document.querySelector('#grTitle')?.value === '국어 발표' && !document.querySelector('.jd-ban'));
  }],
  ['이미 열어 둔 기록이면 다시 읽어 열지 않음', async () => {
    await page.evaluate(() => { window.__opens = 0; const g = Storage.prototype.getItem; Storage.prototype.getItem = function (k) { if (k === 'ssam:gr:gB' && /grOpenHistory/.test(new Error().stack)) window.__opens++; return g.call(this, k); }; });
    await enter(page, 'home'); await page.click('[data-hm-row]:has-text("국어 발표")');
    await page.waitForSelector('#grTitle:visible'); await page.waitForTimeout(200);
    assert(await page.evaluate(() => window.__opens) === 0, '다시 엶');
    assert(await page.inputValue('#grTitle') === '국어 발표', '제목');
  }],
  ['가정통신문: 고치지 않았으면 묻지 않고 다시 쓰고, 고쳤으면 먼저 물음(취소하면 그대로)', async () => {
    const asked = []; let ok = false;
    const asks = async n => { for (let i = 0; i < 60 && asked.length < n; i++) await page.waitForTimeout(50); await page.waitForSelector('dialog.ask', { state: 'detached' }); };
    page.on('dialog', d => { asked.push(d.message()); return ok ? d.accept() : d.dismiss(); });
    await enter(page, 'etc', 'letter');
    await page.fill('#lfMemo', '11월 12일 과학관 체험학습'); await page.click('[data-lf="write"]'); await waitTitle('체험학습 안내 1');
    await page.click('[data-lf="write"]'); await waitTitle('체험학습 안내 2');
    assert(!asked.length, asked.join());
    const edits = [['[data-lo="title"]', '고친 제목'], ['[data-lo="body"]', '고친 본문'], ['[data-lr="title"]', '고친 신청서'], ['#lfShort', '고친 알림'], ['#lfSendBody', '고친 기안']];
    for (const [sel, v] of edits) {
      const n = asked.length, k = letters; ok = false;
      await page.fill(sel, v); await page.click('[data-lf="write"]'); await asks(n + 1);
      assert(asked.length === n + 1 && asked[n].includes('새로 쓸까요?'), `${sel} 묻지 않음`);
      assert(letters === k && await page.inputValue(sel) === v, `${sel} 취소했는데 바뀜`);
      ok = true; await page.click('[data-lf="write"]'); await waitTitle(`체험학습 안내 ${k + 1}`);
      const m = asked.length; await page.click('[data-lf="write"]'); await waitTitle(`체험학습 안내 ${k + 2}`);
      assert(asked.length === m, `${sel} 새로 쓴 뒤에도 물음`);
    }
    ok = false; await page.click('#lfReplyOn'); const n = asked.length; await page.click('[data-lf="write"]'); await asks(n + 1);
    assert(asked.length === n + 1, '회신서를 끈 것'); ok = true;
  }],
  ['가정통신문: 쓰는 동안 고친 글은 최근 가정통신문에 따로 남음', async () => {
    let free; hold = new Promise(r => { free = r; });
    const k = letters; await page.click('[data-lf="write"]');
    await page.waitForSelector('[data-lf="write"][disabled]');
    await page.fill('[data-lo="body"]', '쓰는 동안 고친 본문'); free(); hold = null;
    await waitTitle(`체험학습 안내 ${k + 1}`);
    const l = await ls('letter:list');
    assert(l[0].out.title === `체험학습 안내 ${k + 1}` && l[1].out.body.join() === '쓰는 동안 고친 본문' && l[0].id !== l[1].id, JSON.stringify(l.map(x => [x.id, x.out.title, x.out.body])));
  }],
  ['화면 오류 없음', async () => { assert(!errors.length, errors.join('\n')); }]
]);
await t.close();
