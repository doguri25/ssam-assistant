// 열한 번째 버그 찾기(2026-12-23) — 평가: 두 창에서 전담 묶음·기준표·평가계획을 고칠 때, 채점하는 동안 다른 창에서 고친 다른 학생, 점수·수준이 여러 벌인 표 붙여 넣기,
// 채점한 뒤 시작 번호·쪽 수·쪽 순서·결번·결석을 바꿀 때, 손으로 고치던 글, 마친 단원평가의 번호를 바꿀 때. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open({ height: 1000 });
const { page, url, errors, ctx } = t;
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
await ctx.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });

// 나이스 차례 복사를 보는 시험만 Windows 앱처럼(부른 것은 __inv에)
await ctx.addInitScript(() => { if (!localStorage.getItem('t:app')) return; window.__inv = []; window.__TAURI__ = { core: { invoke: async (cmd, args) => { window.__inv.push({ cmd, args }); return cmd === 'neis_arm' ? { gen: window.__inv.filter(x => x.cmd === 'neis_arm').length, secs: 300 } : cmd === 'app_version' ? '0.0.0' : cmd === 'check_update' ? { available: false } : null; } }, event: { listen: async () => () => {} } }; });

const st = { hold: false, score: null, seq: 0, prompts: [], delay: 0, custom: null };
const CH = '가나다라마바사아자차카타파하';
/* 두 창 모두: 평가 화면 안쪽을 들여다볼 창(__ev)과 흉내 AI */
const hook = async p => {
  await p.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });
  await mockClaude(p, async ({ prompt }) => {
    st.prompts.push(prompt);
    if (st.delay) await new Promise(r => setTimeout(r, st.delay));
    while (st.hold) await new Promise(r => setTimeout(r, 50));
    if (st.custom) { const r = st.custom(prompt); if (r != null) return r; }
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
  st.hold = false; st.score = null; st.seq = 0; st.prompts = []; st.delay = 0; st.custom = null;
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
/* ---- 채점한 뒤 바꾸기 ---- */
const graded = async (n, keep) => { await start(keep); await go('gr'); await page.waitForSelector('#grDrop'); await page.fill('#grTitle', '수학 곱셈'); await upload(Array.from({ length: n }, (_, i) => png(i + 1))); await grade(); return kids(); };
const setNo = async (sel, v) => { await page.evaluate(() => { document.querySelector('[data-fold="gr-pages"]').open = true; }); await page.fill(sel, v); await page.press(sel, 'Tab'); await W(400); };
const asks = () => page.evaluate(() => (document.querySelector('dialog.ask') || {}).innerText || '');
const answer = async n => { await page.click(`dialog.ask [data-ask="${n}"]`); await W(400); };
const armed = () => page.evaluate(() => window.__inv.filter(x => x.cmd === 'neis_arm').pop().args.texts);
const HKT = n => `${n}번째 학생은 맡은 일을 끝까지 하고 친구의 말을 귀 기울여 들으며 차분하게 생활함.`;
const HKS = { 'ssam:class': { count: 3, except: [] }, 'ssam:hk': { settings: { min: 20, max: 500, variants: 1, unit: 'char', ending: 'eum', grade: 3 }, students: [1, 2, 3].map(n => ({ id: 's' + n, no: n, label: '', memo: '성실함', done: 0, results: [{ t: HKT(n), d: 0 }] })) } };
const hkEdit = async v => { await page.click('[data-hkr="edit"]'); await page.fill('[data-edit]', v); };
/* ---- 단원평가 ---- */
const um = code => page.evaluate(c => import('./menus/evaluate/unit/unit-model.js').then(m => new Function('m', c)(m)), code);
const UT = id => ({ id, meta: { subject: '수학', grade: 3, term: 2, unitNo: 1, unitName: '곱셈', round: 1, date: '2026-10-22' }, key: { domains: ['계산'], items: [{ no: 1, content: '1번 내용', domain: '계산', type: 'choice', answer: '③', points: 10, criteria: '', pages: '' }] }, paper: { text: '' }, done: true, createdAt: 1,
  students: [1, 2, 3, 4].map(no => ({ no, status: 'done', items: { 1: { read: '③', pts: 10, ai: 10, flag: '', why: '', ok: false, manual: false } }, good: `${no}번째 답안 잘함`, cheer: '힘내요' })) });
const openUnit = async ids => {
  await start(); await um(`${JSON.stringify(ids.map(UT))}.forEach(t => m.saveTest(t)); m.savePyeongeo('수학', { off: [], cuts: { top: 90, high: 80, mid: 60 }, students: Object.fromEntries([1, 2, 3, 4].map(n => [n, { level: 'top', text: n + '번째 답안의 평어임.', manual: false }])) });`);
  await page.reload(); await W(500); await go('unit'); await page.click(`[data-un-open="${ids[0]}"]`); await W(300);
};
const pyNos = async () => Object.entries((await store('ssam:unit:pyeongeo:수학')).students).map(([n, v]) => n + ':' + v.text[0]).join(' ');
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
  ['전담 붙여 넣기: 평어를 쓴 번호가 「결석」이면 지우기 전에 물음', async () => {
    await start(SET); await go('gr'); await W(500); await put([['3-1', 1, 'top'], ['3-1', 2, 'mid']]);
    await G(`(GR.students.find(s => s.no === 2).text = '노래를 또렷하게 부름.', GRStore.save())`); await W(500);
    const paste = async t => { await page.click('[data-jd="paste"]'); await page.fill('#jdPaste', t); await page.click('#jdPut'); await W(700); }, two = async () => (await kids()).filter(x => x[0] === 2).map(x => [x[1], x[5]]);
    await paste('반\t번호\t수준\n3-1\t2\t결석\n3-1\t3\t상');
    assert(/3-1반 2번/.test(await asks()), '물음'); await answer(0); eq([await two(), (await kids()).filter(x => x[3]).length], [[['done', '노래를 또렷하게 부름.']], 2], '그대로');
    await paste('반\t번호\t수준\n3-1\t2\t결석\n3-1\t3\t상'); await answer(1); await W(500);
    eq([(await two())[0][1], (await kids()).filter(x => x[3]).map(x => x[0])], ['', [1, 3]], '결석으로');
    await paste('반\t번호\t수준\n3-1\t2\t결석\n3-1\t4\t결석'); eq(await asks(), '', '글이 없으면 묻지 않음');
  }],
  ['전담: 평가지 몇 장과 수준만 넣은 학생이 섞인 반에서도 [이름 칸 정하기]가 열림', async () => {
    await start(SET); await go('gr'); await W(500); await upload([1, 2].map(png)); await put([['3-1', 5, 'top']]); await W(300);
    await G('(GR.settings.maskOn = true, renderGR())'); await page.click('[data-gr="mask"]'); await W(500);
    assert(await page.$('#sheetRoot .sheet'), `창 ${errors.splice(0).join('|')}`); await page.keyboard.press('Escape');
  }],
  ['채점한 뒤 시작 번호·쪽 순서를 바꾸면 결과가 평가지를 따라 옮겨짐(예전에는 모두 지워짐)', async () => {
    const was = await graded(4);
    await setNo('#grStartNo', '3');
    eq(await kids(), was.map((k, i) => [i + 3, ...k.slice(1)]), '시작 번호');
    await setNo('#grStartNo', '1'); await page.click('[data-gr="reverse"]'); await W(500);
    eq((await kids()).map(k => [k[0], k[5]]), was.map((_, i) => [i + 1, was[3 - i][5]]), '거꾸로');
  }],
  ['채점한 뒤 학생당 쪽 수를 바꾸면 물은 뒤에만 다시 나눔', async () => {
    const was = await graded(4);
    await setNo('#grPer', '2'); assert(/채점/.test(await asks()), '물음'); await answer(0);
    eq([await kids(), await page.inputValue('#grPer')], [was, '1'], '그대로 두기');
    await setNo('#grPer', '2'); await answer(1); eq((await kids()).map(k => [k[0], k[2] == null]), [[1, true], [2, true]], '다시 나눔');
  }],
  ['행동특성 화면에서 결번을 넣어도 채점 결과 번호가 함께 옮겨짐 · 채점 전 평가지가 남았으면 [새 채점]이 물음', async () => {
    const was = await graded(3);
    await go('hk'); await W(300); await G(`setClass(12, [2], 'roster')`); await W(300); await go('gr'); await W(300);
    eq((await kids()).map(k => [k[0], k[5]]), [1, 3, 4].map((n, i) => [n, was[i][5]]), '번호');
    await G(`(GR.students[2].status = 'idle', delete GR.students[2].score, GR.students[2].text = '', renderGR())`);
    await page.click('[data-gr="new"]'); await page.waitForSelector('#grLoseSheet'); await page.click('.sheet:has(#grLoseSheet) [data-close], #grLoseSheet [data-close]'); await W(300);
    eq((await kids()).length, 3, '그대로 둠');
  }],
  ['채점하다 멈추고 직접 정한 수준은 이어서 채점해도 그대로', async () => {
    await start(); await go('gr'); await page.waitForSelector('#grDrop'); await page.fill('#grTitle', '수학 곱셈'); await upload([1, 2, 3, 4].map(png));
    st.delay = 700; await page.click('[data-gr="start"]'); await W(1800); await page.click('[data-gr="stop"]'); await W(900); st.delay = 0;
    // 수준을 정하자 쓰기 시작한 평어도 멈춤 → 글은 없고 직접 정한 수준만 있음
    const first = await page.waitForSelector('[data-grlv]'); st.delay = 900; await first.selectOption('low'); await W(300); await page.click('[data-gr="stop"]'); await W(900); st.delay = 0; await idle(); eq((await kids())[0].slice(3), ['low', null, ''], '정한 뒤'); await grade();
    eq((await kids()).map(k => !!k[5]), [true, true, true, true], '모두 씀');
    eq(await G('GR.students.filter(s => s.manual).map(s => s.level)'), ['low'], '직접 정한 수준');
  }],
  ['나이스 차례 복사를 준비한 뒤 결석·글이 바뀌면 새 목록으로 다시 준비함', async () => {
    const was = await graded(3, { 't:app': 1 }); await page.click('[data-gr="copyAll"]'); await W(600);
    eq(await armed(), was.map(k => k[5]), '준비');
    await page.fill('#grAbsent', '2'); await page.press('#grAbsent', 'Tab'); await W(1900);
    eq(await armed(), [was[0][5], '', was[1][5], was[2][5]], '결석 뒤');
    await G(`(() => { GR.students.find(s => s.text).text = '새로 고친 글임.'; GRStore.save(); renderGRResults(); })()`); await W(1900);
    eq((await armed())[0], '새로 고친 글임.', '글을 고친 뒤');
  }],
  ['창체: 쓴 글이 있는 활동을 빼면 물음(빈 활동은 바로 뺌)', async () => {
    await start(); await go('cc'); await W(300);
    st.custom = p => (p.includes('특기사항') ? Array.from({ length: 24 }, () => { const k = ++st.seq; return `${CH[k % 14]}로 시작하는 ${k}번째 역할을 스스로 골라 한 학기 동안 성실하게 맡아 실천함.`; }).join('\n') : null);
    await page.fill('[data-ccf="name"][data-cck="auto"]', '1인 1역'); await page.locator('[data-cc="genAll"], [data-cc="gen"]').first().click(); await W(600); await page.waitForFunction(() => window.__ev('!ccBusy()'));
    const was = await G(`ccText('auto', 1)`); assert(was, '글이 있음');
    await page.click('[data-ccadd="auto"]'); await W(200); await page.locator('[data-ccdel][data-cck="auto"]').nth(0).click(); await W(300);
    assert(await asks(), '물음'); await answer(0); eq(await G(`ccText('auto', 1)`), was, '그대로');
    await page.locator('[data-ccdel][data-cck="auto"]').nth(1).click(); await W(300); eq([await asks(), await G(`ccArea('auto').acts.length`)], ['', 1], '빈 활동');
  }],
  ['행동특성: 손으로 고치던 글이 복사·나이스·새로 고침에서 남고, AI가 다시 쓰는 동안 고친 글을 덮지 않음', async () => {
    const V = '고친 글임. 친구를 도와줌.', saved = async () => (await store('ssam:hk')).students[0].results[0].t, open1 = async () => { await start({ ...HKS, 't:app': 1 }); await go('hk'); await W(500); };
    await open1(); await hkEdit(V); await page.click('[data-pick]'); await W(1000); eq([await page.evaluate(() => navigator.clipboard.readText()), await saved()], [V, V], '복사');
    await open1(); await hkEdit(V); await page.click('[data-hk="neis"]'); await W(600); eq(await armed(), [V, HKT(2), HKT(3)], '나이스');
    await open1(); await hkEdit(V); await page.reload(); await W(700); eq(await saved(), V, '새로 고침');
    await open1(); st.delay = 1200; st.custom = () => JSON.stringify({ results: [{ sentences: [{ t: '다시 쓴 글로 맡은 일을 끝까지 하고 친구의 말을 귀 기울여 들으며 차분하게 지냄.', src: ['m1'] }] }] });
    await page.click('[data-hkr="longer"]'); await W(200); await hkEdit(V); await page.click('[data-hkr="edit"]'); await W(2000); eq(await G('HK.students[0].results[0].t'), V, '길게 하는 동안 고침');
  }],
  ['교과 평어 학생별: 고치던 글이 다음 학생으로 가거나 나이스 차례 복사를 눌러도 남음', async () => {
    const S = n => ({ id: 'g' + n, no: n, n: 1, skip: 0, score: 90, score0: 90, level: 'high', text: HKT(n), d: 0, summary: '', evidence: [] });
    await start({ 't:app': 1, 'ssam:class': { count: 3, except: [] }, 'ssam:grs': ['r1'], 'ssam:gr:r1': { kind: 'gr', title: '곱셈', unitId: '', criteria: '', critDocs: [], createdAt: 1, settings: {}, students: [1, 2, 3].map(S) } });
    await go('pyeongeo'); await W(500); await page.waitForSelector('[data-pystu]'); await W(400);
    const edit = async v => { await page.click('[data-py="edit"]'); await page.fill('#pyEdit', v); };
    await edit('고친 평어임.'); await page.click('[data-py="next"]'); await W(500); eq((await store('ssam:gr:r1')).students[0].text, '고친 평어임.', '다음 학생');
    await page.click('[data-pystu="2"]'); await W(200); await edit('고친 평어 둘임.'); await page.click('[data-py="neis"]'); await W(700); eq(await armed(), ['고친 평어임.', '고친 평어 둘임.', HKT(3)], '나이스');
  }],
  ['마친 단원평가에 결석 번호를 뒤늦게 적으면 써 둔 교과 평어도 답안을 따라 옮겨짐(여러 평가로 쓴 글은 알림만)', async () => {
    const absent = async v => { if (await page.$('[data-step="2"]')) await page.click('[data-step="2"]'); await W(300); await page.fill('#unAbsent', v); await page.press('#unAbsent', 'Tab'); await W(500); };
    await openUnit(['uA']); await absent('2'); eq(await pyNos(), '1:1 3:2 4:3 5:4', '옮김'); assert(/옮겼어요/.test(await toastText()), '알림');
    await absent(''); eq(await pyNos(), '1:1 2:2 3:3 4:4', '되돌림');
    await openUnit(['uA', 'uB']); await absent('2'); eq(await pyNos(), '1:1 2:2 3:3 4:4', '여러 평가'); assert(/다른 학생 글/.test(await toastText()), '확인하라고 알림');
  }],
  ['단원평가 피드백: [다시 쓰기] 하는 동안 고친 칸은 그대로 둠', async () => {
    await openUnit(['uA']); st.delay = 1200; st.custom = () => JSON.stringify({ items: [{ no: 1, good: '다시 쓴 잘한 점', cheer: '다시 쓴 격려' }], students: [{ no: 1, good: '다시 쓴 잘한 점', cheer: '다시 쓴 격려' }] });
    await page.click('[data-un="fbRedo"][data-no="1"]'); await W(200); await page.fill('[data-fb="1-good"]', '선생님이 고친 잘한 점'); await page.press('[data-fb="1-good"]', 'Tab'); await W(2000);
    const s = (await store('ssam:unit:t:uA')).students[0]; eq([s.good, s.cheer], ['선생님이 고친 잘한 점', '다시 쓴 격려'], '1번');
  }],
  ['활동지: 직접 고친 기준이 있으면 [AI로 기준 다시 만들기]가 먼저 물음', async () => {
    await start(); st.custom = () => JSON.stringify({ items: [{ no: 1, type: 'write', ask: '새 물음', answer: '새 답', ok: '새 기준', part: '새 조금' }] });
    const id = await page.evaluate(async () => { const m = await import('./menus/evaluate/activity/activity-model.js'), a = m.newActivity({ title: '놀이', subject: '국어', date: '2026-10-22', term: 2 }); a.sheet.student = '1. 놀이를 써 보세요'; a.items = [{ no: 1, type: 'write', ask: '물음', answer: '답', ok: '선생님이 고친 기준', part: '', src: 'edit' }]; m.saveActivity(a); return a.id; });
    const ok1 = () => page.evaluate(async id => (await import('./menus/evaluate/activity/activity-model.js')).getActivity(id).items[0].ok, id);
    await page.reload(); await W(500); await go('activity'); await page.click(`[data-ac-open="${id}"]`); await W(300); if (await page.$('[data-step="2"]')) await page.click('[data-step="2"]'); await W(200);
    await page.click('[data-ac="criteria"]'); await W(500); assert(/고친 기준/.test(await asks()), '물음'); await answer(0); await W(500); eq(await ok1(), '선생님이 고친 기준', '그대로 두기');
    await page.click('[data-ac="criteria"]'); await W(300); await answer(1); await W(700); eq(await ok1(), '새 기준', '다시 만들기');
  }],
  ['활동지: 스캔을 같은 학생 수로 다시 올리고 [남은 학생·다시 채점]을 누르면 물은 뒤 다시 채점함(고친 칸은 그대로)', async () => {
    await start(); let mark = 'o'; st.custom = () => JSON.stringify({ items: [1, 2].map(no => ({ no, read: mark, mark, why: '', sure: true })), good: '잘함 ' + mark, next: '', level: 'ok', levelWhy: '' });
    const id = await page.evaluate(async () => { const m = await import('./menus/evaluate/activity/activity-model.js'), a = m.newActivity({ title: '놀이', subject: '국어', date: '2026-10-22', term: 2 }); a.sheet.student = '1. 놀이'; a.items = [1, 2].map(no => ({ no, type: 'write', ask: no + '물음', answer: '답', ok: '기준', part: '', src: 'ai' })); a.confirmed = true; m.saveActivity(a); m.saveSet({ ...m.getSet(), maskOn: false }); return a.id; });
    const marks = async () => (await store('ssam:activity:a:' + id)).students.map(s => [s.marks[1].mark, s.marks[2].mark, s.good, !!s.stale]);
    await page.reload(); await W(500); await go('activity'); await page.click(`[data-ac-open="${id}"]`); await W(300);
    const put3 = async () => { await page.setInputFiles('#bundleFile-act3', [1, 2].map(png)); await W(1000); await page.click('[data-step="4"]'); await W(200); };
    await put3(); await page.click('[data-ac="grade"]'); await W(1200); eq(await marks(), [1, 2].map(() => ['o', 'o', '잘함 o', false]), '채점');
    await page.click('[data-cell="1|2"]'); await page.click('[data-set-mark="t"]'); await page.click('#acCellOk'); await W(200);
    await page.click('[data-step="3"]'); await W(200); mark = 'x'; await put3();
    await page.click('[data-ac="grade"]'); await W(300); assert(/모두 다시/.test(await asks()), '물음'); await answer(0); eq((await marks())[1], ['o', 'o', '잘함 o', false], '그대로 두기');
    await page.click('[data-ac="grade"]'); await W(300); await answer(1); await W(1200); eq(await marks(), [['x', 't', '잘함 x', false], ['x', 'x', '잘함 x', false]], '다시 채점');
  }],
  ['수업 아이디어: 다른 차시를 고른 뒤나 지난 아이디어를 다시 열어 활동지를 만들어도 그 아이디어를 낸 차시로 만듦', async () => {
    const les = (unit, title, no) => ({ week: null, period: '', from: '', unit, title, no, pages: '', memo: '' }), sub = n => [{ id: 'sci', name: '과학', start: '', offset: n, total: null, lessons: [les('2. 동물의 생활', '동물 찾기', '1/3'), les('2. 동물의 생활', '동물 분류하기', '2/3'), les('2. 동물의 생활', '카드 만들기', '3/3')] }];
    await start({ 'ssam:class:info': { grade: 3, room: 1 }, 'ssam:class:subjects': sub(0) });
    st.custom = p => (p.startsWith('[수업 아이디어]') ? JSON.stringify({ ideas: [1, 2].map(n => ({ title: '찾기 놀이 ' + n, summary: '동물을 찾아요', form: '짝', materials: '카드', look: '말하기', flow: [{ stage: '도입', min: 5, text: '찾기' }] })) }) : p.startsWith('[활동지 만들기]') ? JSON.stringify({ title: '찾기', items: [{ kind: 'think', ask: '쓰세요.', answer: '예', ok: '맞음', part: '일부' }] }) : null);
    const enterIdea = async () => { await go('activity'); await W(300); await page.click('[data-ac="idea"]'); await page.waitForSelector('[data-ix="make"]'); };
    const sent = async () => { await page.locator('[data-ix="toAct"]').first().click(); await W(300); if (await asks()) await answer(1); await page.waitForSelector('.mk-item'); await W(300); return (st.prompts.filter(p => p.startsWith('[활동지 만들기]')).pop().match(/- 2\. 동물의 생활.*/) || [''])[0]; };
    await enterIdea(); await page.click('[data-ix="make"]'); await page.waitForSelector('.idea-card');
    await page.click('[data-mp="lesson"][value="0"]'); await page.click('[data-mp="lesson"][value="2"]'); const k = await sent(); assert(/1\/3차시/.test(k), `고른 차시를 바꾼 뒤: ${k}`);
    await page.evaluate(s => localStorage.setItem('ssam:class:subjects', JSON.stringify(s)), sub(2)); await page.reload(); await W(500); // 진도가 나가 다음 차시가 3차시
    await enterIdea(); assert(await page.isChecked('[data-mp="lesson"][value="2"]'), '다음 차시'); await page.click('[data-ix="open"]'); await page.waitForSelector('.idea-card');
    const l = await sent(); assert(/1\/3차시/.test(l), `지난 아이디어: ${l}`);
    // 진도표를 다시 넣어 그 차시가 다른 자리로 갔으면 아이디어에 적힌 단원·차시로
    await page.evaluate(s => { s[0].lessons.unshift({ ...s[0].lessons[2], title: '새 차시', no: '9/9', unit: '1. 힘' }); localStorage.setItem('ssam:class:subjects', JSON.stringify(s)); }, sub(2)); await page.reload(); await W(500);
    await enterIdea(); await page.click('[data-ix="open"]'); await page.waitForSelector('.idea-card'); const m = await sent(); assert(/2\. 동물의 생활.*1\/3차시/.test(m), `다시 넣은 진도표: ${m}`);
  }],
  ['화면 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
