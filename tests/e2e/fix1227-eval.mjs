// 열한 번째 버그 찾기(2026-12-23) — 평가: 두 창에서 전담 묶음·기준표·평가계획을 고칠 때, 채점하는 동안 다른 창에서 고친 다른 학생, 점수·수준이 여러 벌인 표 붙여 넣기. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open({ height: 1000 });
const { page, url, errors, ctx } = t;
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
await ctx.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });

const st = { hold: false, score: null, seq: 0, prompts: [] };
const CH = '가나다라마바사아자차카타파하';
/* 두 창 모두: 평가 화면 안쪽을 들여다볼 창(__ev)과 흉내 AI */
const hook = async p => {
  await p.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });
  await mockClaude(p, async ({ prompt }) => {
    st.prompts.push(prompt);
    while (st.hold) await new Promise(r => setTimeout(r, 50));
    if (prompt.includes('점수를 일관되게')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \| (\d+)점/gm)].map(m => ({ no: +m[1], score: +m[2] })));
    if (/^- \d+번/m.test(prompt)) return JSON.stringify([...prompt.matchAll(/^- (\d+)번/gm)].map(m => { const k = ++st.seq; return { no: +m[1], text: `${CH[k % 14]}${k}째 방법으로 물음에 ${['길게', '짧게', '크게'][k % 3]} 대답하며 ${k * 7}가지 낱말을 씀.` }; }));
    if (prompt.includes('수행평가를 채점하는')) return JSON.stringify({ score: st.score != null ? st.score : 95 - (st.seq++ % 12) * 5, summary: '물음에 맞게 대답함', evidence: ['대답이 맞음'], strengths: '또렷함', improve: '속도', unreadable: false });
    return '{"items":[]}';
  });
};
await hook(page);

const png = k => ({ name: `s${k}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${k % 3 + 1}.png`)) });
const W = ms => page.waitForTimeout(ms);
const eq = (a, b, m = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const go = (tab, p = page) => p.evaluate(x => import('./core/shell.js').then(s => s.go('evaluate', x)), tab);
const G = (code, p = page) => p.evaluate(c => window.__ev(c), code);
const store = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
const idle = () => page.waitForFunction(() => window.__ev('!grBusy() && !GR.loading'), null, { timeout: 60000 });
const upload = async files => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]); await fc.setFiles(files); await W(500); await idle(); };
const start = async (keep = {}) => {
  st.hold = false; st.score = null; st.seq = 0; st.prompts = [];
  await page.goto(url);
  await page.evaluate(k => { localStorage.clear(); const L = (a, b) => localStorage.setItem(a, JSON.stringify(b)); L('ssam:mig:pron', 1); L('ssam:class', { count: 12, except: [] }); L('ssam:grset', { maskOn: false, mask: [] }); for (const [a, b] of Object.entries(k)) L(a, b); }, keep);
  await page.goto(url); await W(500);
};
const second = async tab => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e))); await hook(p); await p.goto(url); await W(500); await go(tab, p); await W(500); return p; };
const kids = (p = page) => G('GR.students.map(s => [s.no, s.status, s.score, s.level, s.d, s.text || ""])', p);
const grade = async () => { await page.click('[data-gr="start"]'); await W(400); await idle(); await W(300); };
const toastText = (p = page) => p.evaluate(() => (document.querySelector('.toast') || {}).textContent || '');

const unit = (id, elem) => ({ id, subject: '수학', area: '수와 연산', unit: '곱셈', elem, std: '[4수01-04] 곱셈을 한다.', focus: '', crit: { top: '잘함', high: '함', mid: '조금 함', low: '도움 받음' } });
const PLAN = { 'ssam:plan:p1': { kind: 'plan', title: '3학년 1학기', grade: 3, createdAt: 1, subjects: [{ name: '수학', units: [unit('u1', '세 자리 수의 곱셈'), unit('u2', '나눗셈의 뜻')] }] }, 'ssam:plans': ['p1'], 'ssam:prefs': { current: 'p1', settings: {} } };
/* ---- 전담 ---- */
const SET = { 'ssam:jds': ['j1'], 'ssam:grmode': { jd: 'j1', on: 1 }, 'ssam:jd:j1': { v: 1, id: 'j1', title: '말하기', subject: '영어', unitId: '', criteria: '또렷하게 말함', critDocs: [], cur: 0, createdAt: 1, settings: null, classes: [1, 2].map(n => ({ gid: `j1-${n}`, ban: `3-${n}`, count: 5, except: [] })) } };
const put = (rows, p = page) => G(`jdPutLevels(${JSON.stringify(rows.map(([ban, no, level, memo = '']) => ({ ban, no, level, score: null, memo, absent: false })))})`, p);
const set = () => store('ssam:jd:j1');
/* ---- 기준표 ---- */
const RB = '#rbSheet', openRb = p => G('window.SSAM.rubric.open(allUnits()[0])', p);
const fillRow = async (p, i, name, word) => { await p.fill(`${RB} [data-rbf="name"][data-r="${i}"]`, name); for (const lv of ['top', 'high', 'mid', 'low']) await p.fill(`${RB} [data-rbf="text"][data-r="${i}"][data-lv="${lv}"]`, `${word} ${lv}`); };
const saveRb = async p => { await p.click(`${RB} [data-rb-act="save"]`); await W(300); };
const rbRows = async () => Object.values((await store('ssam:rubrics')).items)[0].rows.map(r => `${r.name}:${r.cells.high.text}`);

await run('fix1227-eval', [
  ['전담: 다른 창에서 바꾼 제목·더한 반이 이 창에서 반만 바꿔도 되돌아가지 않음', async () => {
    await start(SET); await go('gr'); await W(500);
    const B = await second('gr');
    await B.fill('#grTitle', '노래 부르기'); await W(700);
    await G(`(JD.set.classes.push({ gid: 'j1-9', ban: '3-3', count: 7, except: [] }), jdSave())`, B); await W(300);
    await page.bringToFront(); await page.click('[data-jd="ban"][data-i="1"]'); await W(900);
    const s = await set(); eq([s.title, s.classes.map(c => c.ban)], ['노래 부르기', ['3-1', '3-2', '3-3']], '저장된 묶음');
    eq(await G('[GR.title, JD.set.classes.length, jdClass().ban]'), ['노래 부르기', 3, '3-2'], '이 창 화면');
    // 두 창이 서로 다른 칸을 바꿈
    await G(`(GR.criteria = '크게 말함', jdSave())`); await G(`(GR.settings.ratio = { top: 10, high: 20, mid: 50, low: 20 }, jdSave())`, B); await W(400);
    const s2 = await set(); eq([s2.criteria, s2.settings.ratio.mid, s2.title], ['크게 말함', 50, '노래 부르기'], '다른 칸은 함께');
    await B.close();
  }],
  ['전담: 다른 창에서 넣은 다른 반 수준이 남고, 뺀 반·지운 묶음은 되살아나지 않음', async () => {
    await start(SET); await go('gr'); await W(500);
    await put([['3-1', 1, 'high', '또렷함'], ['3-2', 1, 'mid', '작게 말함']]); await W(800);
    const B = await second('gr');
    await put([['3-2', 2, 'top', '크게 말함']], B); await W(800);
    await page.bringToFront(); await put([['3-1', 2, 'low', '도움 받음']]); await W(800);
    await page.click('[data-jd="ban"][data-i="1"]'); await W(700);
    eq((await kids()).filter(x => x[3]).map(x => [x[0], x[3]]), [[1, 'mid'], [2, 'top']], '이 창의 3-2반');
    // 다른 창에서 보고 있던 반을 뺌
    await G(`(async () => { const c = JD.set.classes.find(x => x.ban === '3-2'); await jdGo(0, { quiet: true }); JD.set.classes = JD.set.classes.filter(x => x !== c); JD.recs.delete(c.gid); await GRStore.del(c.gid); jdSave(); })()`, B); await W(500);
    eq(await G('[JD.set.classes.map(c => c.ban), jdClass().ban]'), [['3-1'], '3-1'], '뺀 반은 이 창에서도');
    await page.click('#grTitle'); await page.keyboard.type('!'); await W(900);
    assert(await page.evaluate(() => !localStorage.getItem('ssam:gr:j1-2')), '지운 반 기록이 되살아나지 않음');
    // 묶음을 지움
    await G(`(async () => { for (const c of JD.set.classes) await GRStore.del(c.gid); JD.set = null; clearTimeout(JD.t); localStorage.removeItem('ssam:jd:j1'); Store.lsSet('ssam:jds', []); })()`, B); await W(900);
    eq(await G('[!!JD.set, GR.students.length]'), [false, 0], '묶음이 닫힘');
    assert(await page.evaluate(() => !localStorage.getItem('ssam:jd:j1')), '지운 묶음이 되살아나지 않음');
    await B.close();
  }],
  ['전담: 다른 창이 반을 더한 뒤 열어 둔 [반 고치기]를 저장해도 그 반이 지워지지 않음', async () => {
    await start(SET); await go('gr'); await W(500);
    await put([['3-1', 1, 'high']]); await W(700);
    await page.click('[data-jd="edit"]'); await W(300);
    const B = await second('gr');
    await G(`(async () => { JD.set.classes.push({ gid: 'j1-9', ban: '3-3', count: 7, except: [] }); jdSave(); await jdPutLevels([{ ban: '3-3', no: 4, level: 'top', score: null, memo: '', absent: false }]); })()`, B); await W(900);
    await page.bringToFront(); await page.evaluate(() => [...document.querySelectorAll('.sheet button')].find(b => /저장|넣기|고치기/.test(b.textContent) && !b.disabled).click()); await W(900);
    eq((await set()).classes.map(c => c.ban), ['3-1', '3-2', '3-3'], '반');
    eq((await store('ssam:gr:j1-9')).students.filter(s => s.level).map(s => [s.no, s.level]), [[4, 'top']], '더한 반의 수준');
    await B.close();
  }],
  ['채점하는 동안 다른 창에서 고친 다른 학생의 평어·메모·사용함이 남음', async () => {
    await start(); await go('gr'); await page.waitForSelector('#grDrop'); await page.fill('#grTitle', '수학 곱셈');
    await upload([1, 2, 3, 4].map(png)); await grade();
    const id = await G('GR.id'), B = await second('gr');
    await G(`grOpenHistory('${id}')`, B); await W(500);
    await page.bringToFront(); st.hold = true; st.score = 55;
    await page.evaluate(() => document.querySelectorAll('[data-grregrade]')[0].click()); await W(500);
    await G(`(() => { GR.students[2].text = '다른 창에서 고친 세 번째 학생 글임.'; GR.students[1].d = 1; GR.students[3].summary = '다른 창 메모'; GR.students[3].memo = 1; GRStore.save(); })()`, B); await W(900);
    st.hold = false; await idle(); await W(1200);
    const s = (await store('ssam:gr:' + id)).students;
    eq([s[0].score, s[2].text, s[1].d, s[3].summary], [55, '다른 창에서 고친 세 번째 학생 글임.', 1, '다른 창 메모'], '저장된 기록');
    eq((await kids()).map(x => x[5]), s.map(x => x.text), '이 창'); eq((await kids(B)).map(x => [x[2], x[5]]), s.map(x => [x.score, x.text]), '다른 창');
    await B.close();
  }],
  ['수준별 기준표: 두 창에서 다른 요소를 고치면 합치고, 같은 요소면 물음', async () => {
    await start(PLAN); await go('pyeongeo'); await W(400);
    await openRb(page); for (const [i, n] of ['식 세우기', '계산하기', '설명하기'].entries()) await fillRow(page, i, n, n); await saveRb(page);
    const B = await second('pyeongeo');
    await openRb(page); await openRb(B); await fillRow(page, 0, '식 세우기', '이 창'); await fillRow(B, 1, '계산하기', '다른 창'); await saveRb(B);
    await page.bringToFront(); await saveRb(page);
    eq(await rbRows(), ['식 세우기:이 창 high', '계산하기:다른 창 high', '설명하기:설명하기 high'], '합침'); assert(/합쳐/.test(await toastText()), '알림');
    await openRb(page); await openRb(B); await fillRow(page, 0, '식 세우기', '가'); await fillRow(B, 0, '식 세우기', '나'); await saveRb(B);
    await page.bringToFront(); await saveRb(page);
    assert(await page.isVisible('[data-rb-act="otherMine"]'), '어느 것을 쓸지 물음'); eq((await rbRows())[0], '식 세우기:나 high', '묻는 동안은 그대로');
    await page.click('[data-rb-act="otherMine"]'); await W(300); eq((await rbRows())[0], '식 세우기:가 high', '이 창의 것으로');
    await B.close();
  }],
  ['다른 창에서 지운 평가계획은 이 창에서도 닫히고, 평어 설정은 서로 되돌리지 않음', async () => {
    await start(PLAN); await go('pyeongeo'); await W(400);
    const B = await second('pyeongeo');
    await G(`(S.settings.ending = 'da', Store.setPrefs({ current: S.planId, settings: S.settings }))`, B); await W(300);
    eq(await G('S.settings.ending'), 'da', '끝맺음');
    await G(`(S.plan = null, S.planId = null, Store.deletePlan('p1'))`, B); await W(500);
    eq(await G('[S.plan, S.planId]'), [null, null], '닫힘'); await B.close();
  }],
  ['전담 붙여 넣기: 점수·수준이 여러 벌이면 어느 것을 읽었는지 알리고 고르게 함', async () => {
    await start(SET); await go('gr'); await W(500);
    await page.click('[data-jd="paste"]'); await page.fill('#jdPaste', '번호\t성명\t수행평가 1\t\t수행평가 2\t\n\t\t점수\t수준\t점수\t수준\n1\t김하늘\t95\t최상\t60\t중\n2\t이바다\t75\t상\t92\t최상');
    assert(/2가지.*「수행평가 1」/.test(await page.textContent('#jdSetsT')), '알림');
    await page.click('[data-jdset="1"]'); eq(await page.getAttribute('[data-jdset="1"]', 'aria-pressed'), 'true', '고름');
    await page.click('#jdPut'); await W(700);
    eq((await kids()).filter(x => x[3]).map(x => [x[0], x[2], x[3]]), [[1, 60, 'mid'], [2, 92, 'top']], '고른 벌');
  }],
  ['화면 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
