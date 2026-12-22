/* 2026-12-22 버그 찾기(문서·소통, 채팅, 공통): 앱을 다시 켠 뒤 넣은 새 메모가 지난 회의록·쪽지를 덮지 않게 묻기,
   긴 공문·인수인계서·다면평가·가정통신문 글이 잘리면 알림. 예시 이름은 지어낸 것 */
import { open, run, assert, mockClaude, enter } from './helpers.mjs';
const t = await open(); const { page, url, errors } = t;
await page.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });
const prompts = []; let reply = {};
await mockClaude(page, async ({ prompt }) => { prompts.push(prompt); return JSON.stringify(reply); });
const P = 'section[data-menu="etc"]', B = `${P} .mn-box`;
const stored = k => page.evaluate(k => JSON.parse(localStorage.getItem(k) || '[]'), k);
const until = async (f, why) => { for (let i = 0; i < 60; i++) { if (await f()) return; await page.waitForTimeout(100); } throw new Error(typeof why === 'function' ? await why() : why); };
const toastHas = async w => { await until(async () => (await page.textContent('#toast')).includes(w), async () => `알림: ${await page.textContent('#toast')}`); };
const asked = async () => { await page.waitForSelector('#etcReread', { timeout: 4000 }); };
const name = r => (r.m || r).title, titles = async k => (await stored(k)).map(name);
const A = { title: '3학년 협의회', date: '2026-12-15', agenda: [{ title: '체험학습', decisions: ['과학관으로 정함'] }], todos: [{ task: '버스 예약', due: '2026-12-24' }] };
const Z = { title: '학년말 협의회', date: '2026-12-22', agenda: [{ title: '졸업식', decisions: ['1월 8일'] }], todos: [{ task: '송사 쓰기' }] };
const MEMO_A = '3학년 협의회 12월 15일 체험학습 과학관으로 정함 버스 예약 12월 24일', MEMO_Z = '학년말 협의회 12월 22일 졸업식 1월 8일로 정함. 송사 쓰기';
const readMn = async text => { if (text != null) await page.fill(`${B} #mnPaste`, text); await page.click(`${B} [data-mn="read"]`); };
const readMsg = async text => { if (text != null) await page.fill(`${P} #msgPaste`, text); await page.click(`${P} [data-msg="read"]`); };

await page.goto(url);
await run('문서·소통 버그(0.42.0)', [
  ['회의록: 같은 메모를 다시 정리할 때는 묻지 않음', async () => {
    await enter(page, 'etc', 'minutes');
    reply = A; await readMn(MEMO_A);
    await until(async () => (await page.inputValue(`${B} [data-mnf="title"]`)) === A.title, '정리 안 됨');
    const n = prompts.length;
    await readMn(`${MEMO_A}\n간식은 학년비로`);
    await until(() => prompts.length > n, '다시 정리하지 않음');
    assert(!(await page.$('#etcReread')), '같은 메모인데 물음');
  }],
  ['회의록: 다시 켠 뒤 다른 회의 메모를 넣으면 묻고, 새 회의록으로 정리하면 지난 회의록이 남음', async () => {
    await page.reload(); await enter(page, 'etc', 'minutes');
    assert(await page.inputValue(`${B} [data-mnf="title"]`) === A.title, '지난 회의록이 열려 있어야 함');
    const n = prompts.length; reply = Z;
    await readMn(MEMO_Z); await asked();
    assert(prompts.length === n, '묻기 전에 AI를 부름');
    await page.click('#etcReread [data-close]');
    assert((await titles('ssam:minutes:list')).join() === A.title, '그만뒀는데 바뀜');
    assert(await page.inputValue(`${B} #mnPaste`) === MEMO_Z, '넣은 메모가 사라짐');
    await readMn(); await asked();
    await page.click('#etcReread [data-reread="fresh"]');
    await until(async () => (await page.inputValue(`${B} [data-mnf="title"]`)) === Z.title, '새 회의록이 안 됨');
    const list = await stored('ssam:minutes:list');
    assert(list.length === 2 && list.some(r => r.title === A.title && r.todos[0].task === '버스 예약'), `지난 회의록이 사라짐: ${JSON.stringify(list.map(r => r.title))}`);
  }],
  ['회의록: [이 회의록을 다시 정리]는 그 회의록을 바꿈', async () => {
    reply = { ...Z, title: '학년말 협의회(고침)', agenda: [{ title: '교실 정리', decisions: ['12월 30일'] }] };
    await readMn('교실 사물함 비우기와 게시판 떼기는 삼십일까지 마치기'); await asked();
    await page.click('#etcReread [data-reread="again"]');
    await until(async () => (await titles('ssam:minutes:list')).includes('학년말 협의회(고침)'), async () => JSON.stringify(await titles('ssam:minutes:list')));
    assert((await stored('ssam:minutes:list')).length === 2, '회의록이 늘어남');
  }],
  ['쪽지: 다시 켠 뒤 다른 안내를 넣으면 묻고, 어제 고친 장소가 새 쪽지에 남지 않음', async () => {
    await enter(page, 'etc', 'message');
    reply = { kind: 'work', title: '연수 이수증 제출', when: ['12월 24일까지'], place: '교무실', target: '전 교직원', items: ['이수증 제출'] };
    await readMsg('연수 이수증을 12월 24일까지 교무실로 제출해 주세요.');
    await until(async () => (await titles('ssam:msg:list')).includes('연수 이수증 제출'), async () => JSON.stringify([await titles('ssam:msg:list'), prompts.length, await page.textContent('.toast').catch(() => '')]));
    await page.fill(`${P} [data-mf="place"]`, '3층 교무실');
    await until(async () => (await stored('ssam:msg:list'))[0].m.place === '3층 교무실', '장소 저장');
    await page.reload(); await enter(page, 'etc', 'message');
    reply = { kind: 'work', title: '방학 중 근무 안내', when: ['1월 4일'], place: '본관 1층', target: '전 교직원', items: ['근무표 확인'] };
    await readMsg('방학 중 근무는 1월 4일부터 본관 1층에서 합니다. 근무표를 확인해 주세요.'); await asked();
    await page.click('#etcReread [data-reread="fresh"]');
    await until(async () => (await stored('ssam:msg:list')).length === 2, async () => JSON.stringify(await titles('ssam:msg:list')));
    const l = await stored('ssam:msg:list'), old = l.find(r => name(r) === '연수 이수증 제출'), now = l.find(r => name(r) === '방학 중 근무 안내');
    assert(old && old.m.place === '3층 교무실', '어제 쪽지가 바뀜');
    assert(now && now.m.place === '본관 1층' && !now.body.includes('3층 교무실'), `새 쪽지 장소: ${now && now.m.place}`);
  }],
  ['쪽지: 다시 켠 뒤 다른 파일을 넣어도 묻고, 새 쪽지에는 그 파일만 붙음', async () => {
    await page.reload(); await enter(page, 'etc', 'message');
    reply = { kind: 'work', title: '도서 반납', when: ['1월 6일'], place: '도서실', target: '전 교직원', items: ['반납'] };
    const n = prompts.length;
    await page.setInputFiles(`${P} #msgFile`, [{ name: '도서 반납 안내.txt', mimeType: 'text/plain', buffer: Buffer.from('빌린 책은 1월 6일까지 도서실에 반납합니다.') }]);
    await page.waitForTimeout(300); assert(prompts.length === n, '묻지 않고 읽음');
    await readMsg(); await asked();
    await page.click('#etcReread [data-reread="fresh"]');
    await until(async () => (await titles('ssam:msg:list')).includes('도서 반납'), async () => JSON.stringify(await titles('ssam:msg:list')));
    const l = await stored('ssam:msg:list');
    assert(l.length === 3 && l[0].attach.map(a => a.name).join() === '도서 반납 안내', JSON.stringify(l.map(r => [name(r), r.attach])));
    // 같은 화면에서 붙여 넣은 글을 조금 고쳐 다시 쓰기: 파일이 그대로 있어 묻지 않음
    const k = prompts.length; await readMsg('장소는 새 도서실로'); await until(() => prompts.length > k, '다시 읽지 않음');
    assert(!(await page.$('#etcReread')), '파일이 그대로인데 물음');
  }],
  ['공문 처리: 8,000자가 넘는 공문은 어디까지 넣었는지 알림', async () => {
    await enter(page, 'etc', 'gongmun');
    reply = { title: '학교 평가 계획 안내', due: '', tasks: [], kinds: [] };
    await page.fill(`${P} #gmPaste`, '학교 평가 계획 안내\n' + '평가 영역마다 자료를 모아 정리합니다.\n'.repeat(450));
    await page.click(`${P} [data-gm="paste"]`);
    await toastHas('앞 8,000자까지만 넣었어요');
    await page.setInputFiles(`${P} #gmFile`, [{ name: '학교 평가.txt', mimeType: 'text/plain', buffer: Buffer.from('학교 평가 안내\n' + '평가 영역마다 자료를 모아 정리합니다.\n'.repeat(450)) }]);
    await toastHas('「학교 평가.txt」 글이 길어 앞 8,000자까지만');
  }],
  ['가정통신문: 넣을 내용이 길어 뒤쪽을 보내지 않으면 알림', async () => {
    await enter(page, 'etc', 'letter');
    reply = { title: '겨울 체험 안내', greeting: ['안녕하십니까?'], intro: '안내드립니다.', items: ['1. 일시: 1. 8.(금)'], closing: '감사합니다.', reply: { need: false }, short: '안내' };
    await page.fill(`${P} #lfMemo`, '겨울 체험 안내\n' + '준비물과 일정을 자세히 적었습니다.\n'.repeat(260));
    await page.click(`${P} [data-lf="write"]`);
    await toastHas('넣을 내용이 길어 앞 4,000자까지만');
  }],
  ['다면평가: 줄글이 길면 어디까지 나눴는지 알림', async () => {
    await enter(page, 'etc', 'multi');
    await page.click(`${P} [data-mv-view="qual"]`);
    reply = { basics: {}, sections: [] };
    await page.fill(`${P} #mvDraft`, '학생 상담을 하고 수업 자료를 만들었습니다.\n'.repeat(600));
    await page.click(`${P} [data-mv="fill"]`);
    await toastHas('줄글이 길어 앞 12,000자까지만');
  }],
  ['인수인계서: 내용이 길어 뒤쪽을 AI가 보지 못하면 알림', async () => {
    await page.evaluate(async () => {
      const ev = await import('./menus/plan/event-model.js'), { schoolYearOf } = await import('./core/calendar.js'), t = new Date();
      const y = schoolYearOf(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-15`);
      for (let i = 0; i < 30; i++) ev.saveEvent({ ...ev.newEvent(), name: `학년 행사 ${i + 1}`, date: `${y}-${String(4 + (i % 9)).padStart(2, '0')}-10`, status: 'final',
        survey: { target: 'student', items: [], formUrl: '', result: null, textSummary: '', report: '', nextMemo: '점심시간을 늘리고 안내 시각을 앞당겨요. '.repeat(25) } });
    });
    await enter(page, 'etc', 'handover'); await page.waitForSelector(`${P} #hoPrev h1`);
    reply = { lines: ['3월 첫 주에 행사 계획부터 확정해요.', '점심시간을 늘려요.'] };
    await page.click(`${P} #hoAi`);
    await toastHas('내용이 길어 앞 12,000자까지만');
  }],
]);
assert(!errors.length, errors.join('\n')); await t.close();
