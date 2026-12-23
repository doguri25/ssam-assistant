// 열 번째 버그 찾기(2026-12-23) — 평가: 다시 채점하다 실패하거나 멈춰도 다른 학생 수준·평어는 그대로, 평어를 쓴 뒤 늦게 들어온 학생,
// 두 창에서 같은 자료를 고칠 때, 단원평가 답안 다시 넣기·문항 더하기, 평어 안 줄바꿈과 [복사], 저장 공간이 꽉 찬 때, 만들던 활동지 문항. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open({ height: 1000 });
const { page, url, errors, ctx } = t;
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
await ctx.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });

const st = { fail: false, hold: false, score: null, seq: 0 };
const CH = '가나다라마바사아자차카타파하';
/* 두 창 모두: 평가 화면 안쪽을 들여다볼 창(__ev)과 흉내 AI */
const hook = async p => {
  await p.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });
  await mockClaude(p, async ({ prompt }) => {
    if (st.fail) return { status: 500, text: '' };
    while (st.hold) await new Promise(r => setTimeout(r, 50));
    if (prompt.startsWith('[수업 아이디어]')) return JSON.stringify({ ideas: [1, 2].map(n => ({ title: `분류 놀이 ${n}`, summary: '사진을 나눠요', form: '모둠', materials: '사진 카드', look: '설명', flow: [{ stage: '도입', min: 5, text: '보기' }, { stage: '전개', min: 25, text: '나누기' }, { stage: '정리', min: 10, text: '발표' }] })) });
    if (prompt.startsWith('[활동지 만들기]')) return JSON.stringify({ title: '분류 활동지', items: [{ kind: 'think', ask: '새로 만든 문항', answer: '다리 수', ok: '맞음', part: '조금' }] });
    if (prompt.includes('점수를 일관되게')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \| (\d+)점/gm)].map(m => ({ no: +m[1], score: +m[2] })));
    if (/^- \d+번/m.test(prompt)) return JSON.stringify([...prompt.matchAll(/^- (\d+)번/gm)].map(m => { const k = ++st.seq; return { no: +m[1], text: `${CH[k % 14]}${k}째 방법으로 물음에 ${['길게', '짧게', '크게'][k % 3]} 대답하며 ${k * 7}가지 낱말을 씀.` }; }));
    if (prompt.includes('수행평가를 채점하는')) return JSON.stringify({ score: st.score != null ? st.score : 95 - (st.seq++ % 12) * 5, summary: '물음에 맞게 대답함', evidence: ['대답이 맞음'], strengths: '또렷함', improve: '속도', unreadable: false });
    if (prompt.includes('곱셈')) return Array.from({ length: 24 }, () => { const k = ++st.seq; return `${CH[k % 14]}로 시작하는 ${k}번째 식을 바르게 세워 곱셈을 정확하게 계산하고 그 까닭을 말함.`; }).join('\n');
    return '{"items":[]}';
  });
};
await hook(page);

const png = k => ({ name: `s${k}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${k % 3 + 1}.png`)) });
const E = 'section[data-menu="evaluate"]', V = `${E} .unit-box`, W = ms => page.waitForTimeout(ms);
const eq = (a, b, m = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
const go = (tab, p = page) => p.evaluate(x => import('./core/shell.js').then(s => s.go('evaluate', x)), tab);
const G = (code, p = page) => p.evaluate(c => window.__ev(c), code);
const store = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
const idle = () => page.waitForFunction(() => window.__ev('!grBusy() && !GR.loading'), null, { timeout: 60000 });
const upload = async files => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]); await fc.setFiles(files); await W(500); await idle(); };
const start = async (keep = {}) => {
  st.fail = st.hold = false; st.score = null; st.seq = 0;
  await page.goto(url);
  await page.evaluate(k => { localStorage.clear(); const L = (a, b) => localStorage.setItem(a, JSON.stringify(b)); L('ssam:mig:pron', 1); L('ssam:class', { count: 12, except: [] }); L('ssam:grset', { maskOn: false, mask: [] }); for (const x of ['unit', 'activity']) L(`ssam:${x}:set`, { pagesPer: 1, maskOn: false, mask: [], maskAll: false }); for (const [a, b] of Object.entries(k)) L(a, b); }, keep);
  await page.goto(url); await W(500);
};
const second = async tab => { const p = await ctx.newPage(); p.on('pageerror', e => errors.push(String(e))); await hook(p); await p.goto(url); await W(500); await go(tab, p); await W(400); return p; };

const unit = (id, elem) => ({ id, subject: '수학', area: '수와 연산', unit: '곱셈', elem, std: '[4수01-04] 곱셈을 한다.', focus: '', crit: { top: '잘함', high: '함', mid: '조금 함', low: '도움 받음' } });
const PLAN = title => ({ kind: 'plan', title, grade: 3, createdAt: 1, subjects: [{ name: '수학', units: [unit('u1', '세 자리 수의 곱셈'), unit('u2', '나눗셈의 뜻')] }] });
/* 저장 공간이 꽉 찬 것처럼: 채점 기록·평어 묶음 쓰기가 실패함(window.__full = false면 다시 됨) */
const fill = () => page.evaluate(() => { const o = Storage.prototype.setItem; window.__full = true; Storage.prototype.setItem = function (k, v) { if (window.__full && /^ssam:(gr|sets):/.test(k)) throw new DOMException('꽉 참', 'QuotaExceededError'); return o.call(this, k, v); }; });

/* ---- 평가지 채점 ---- */
const kids = (p = page) => G('GR.students.map(s => [s.no, s.status, s.score, s.level, s.d, s.text || ""])', p);
const grade = async () => { await page.click('[data-gr="start"]'); await W(400); await idle(); await W(300); };
const regrade = i => page.evaluate(i => document.querySelectorAll('[data-grregrade]')[i].click(), i);
const prep = async (n, skipLast) => {
  await start(); await go('gr'); await page.waitForSelector('#grDrop'); await page.fill('#grTitle', '수학 곱셈');
  await upload(Array.from({ length: n }, (_, i) => png(i + 1)));
  if (skipLast) await page.evaluate(i => document.querySelectorAll('[data-grskip]')[i].click(), n - 1);
  await grade();
  await G('GR.students.forEach(s => { if (s.text) s.d = 1; }), GRStore.save()');
  const k = await kids();
  assert(k.slice(0, n - (skipLast ? 1 : 0)).every(x => x[1] === 'done' && x[5]), '채점·평어까지: ' + JSON.stringify(k));
  return k;
};

/* ---- 단원평가 ---- */
const IT = (no, type, answer, points, more = {}) => ({ no, content: `${no}번 내용`, domain: '계산', type, answer, points, criteria: type === 'essay' ? '까닭을 씀' : '', pages: '', ...more });
const cell = (read, pts, more = {}) => ({ read, pts, ai: pts, flag: '', why: '', ok: false, manual: false, ...more });
const TEST = { id: 'utA', meta: { subject: '수학', grade: 3, term: 2, unitNo: 1, unitName: '곱셈', round: 1, date: '2026-10-22' }, key: { domains: ['계산'], items: [IT(1, 'choice', '③', 5), IT(2, 'short', '비', 5), IT(3, 'essay', '까닭', 5)] }, paper: { text: '' }, createdAt: 1, gap: {}, done: true,
  students: [1, 2, 3].map(no => ({ no, status: 'done', items: { 1: cell('③', 5), 2: cell(no === 1 ? '빗물' : '비', 5, no === 1 ? { flag: 'similar', ok: true } : {}), 3: cell('잘 씀', 5, { flag: 'essay', ok: true }) }, good: '', next: '' })) };
const putTest = async () => { await start({ 'ssam:class': { count: 3, except: [] } }); await page.evaluate(async x => { const m = await import('./menus/evaluate/unit/unit-model.js'); m.saveTest(x); }, TEST); await page.reload(); await W(500); await go('unit'); };
const T = () => store('ssam:unit:t:utA');

await run('fix1226-eval', [
  ['평가지 채점: 한 학생 [다시 채점]이 실패해도 지난 점수·수준·평어가 모두 그대로(까닭만 보임)', async () => {
    const was = await prep(10);
    st.fail = true; await regrade(0); await W(800); await idle(); st.fail = false; await W(300);
    eq(await kids(), was, '모두 그대로');
    assert((await page.textContent('.gr-row')).includes('다시'), '못 했다는 표시: ' + (await page.textContent('.gr-row')).replace(/\s+/g, ' ').slice(0, 200));
  }],
  ['평가지 채점: [다시 채점]을 멈춰도 그대로, 그 뒤 새 채점은 수준·평어까지', async () => {
    const was = await prep(10);
    st.hold = true; await regrade(0); await W(500); await page.click('[data-gr="stop"]'); await W(200); st.hold = false; await W(500);
    eq(await kids(), was, '모두 그대로');
    await page.click('[data-gr="new"]'); await W(200); await page.fill('#grTitle', '국어 시'); await upload([1, 2, 3, 4, 5].map(png)); await grade();
    const k = await kids();
    assert(k.length === 5 && k.every(x => x[1] === 'done' && x[3] && x[5]), '새 채점: ' + JSON.stringify(k));
  }],
  ['평가지 채점: 평어까지 쓴 반에 늦게 들어온 학생을 채점해도 다른 학생 수준·평어는 그대로', async () => {
    const first = await prep(10, true);
    st.score = first[0][2]; await regrade(0); await W(800); await idle(); await W(300); // 한 명을 다시 채점한 뒤(점수는 그대로) 이어서 하기
    const was = (await kids()).slice(0, 9), low = Math.min(...was.map(x => x[2]));
    await page.evaluate(() => document.querySelectorAll('[data-grskip]')[9].click()); await W(200); st.score = low - 5; await grade();
    const k = await kids();
    eq(k.slice(1, 9), was.slice(1), '먼저 한 학생들(수준·사용함 표시·평어)'); // 1번은 방금 다시 채점해 평어를 다시 쓸 차례
    eq(k[0].slice(0, 4), was[0].slice(0, 4), '1번의 점수·수준');
    assert(k[9][1] === 'done' && k[9][2] === low - 5 && k[9][5], '늦게 온 학생: ' + JSON.stringify(k[9]));
    eq(k[9][3], was.find(x => x[2] === low)[3], '점수가 가까운 학생과 같은 수준');
  }],
  ['두 창: 한 창에서 다시 채점한 점수를 다른 창의 [복사] 표시 저장이 옛 점수로 되돌리지 않음', async () => {
    await start(); await go('gr'); await page.waitForSelector('#grDrop'); await page.fill('#grTitle', '수학 곱셈'); await upload([1, 2, 3, 4].map(png)); await grade(); await W(700);
    const id = await G('GR.id'), B = await second('gr');
    await G(`grOpenHistory('${id}')`, B); await W(500);
    const copy = (p, i) => p.evaluate(i => document.querySelectorAll('[data-grcopy]')[i].click(), i);
    await copy(page, 0); await W(900); await copy(B, 1); await W(900);
    const saved = async () => (await store('ssam:gr:' + id)).students;
    eq((await saved()).slice(0, 2).map(s => !!s.d), [true, true], '두 창의 사용함 표시');
    st.score = 41; await regrade(0); await W(800); await idle(); await W(900); st.score = null;
    const now = (await saved())[0].score;
    assert(now === 41, '다시 채점한 점수: ' + now);
    await copy(B, 2); await W(900);
    eq((await saved())[0].score, 41, '다른 창이 저장한 뒤에도');
    eq((await kids(B))[0][2], 41, '다른 창 화면도');
    await B.close();
  }],
  ['두 창: 행동특성 메모·창체 활동·학급 명단이 서로 지워지지 않음', async () => {
    await start({ 'ssam:class': { count: 5, except: [] } }); await go('hk'); await page.waitForSelector('#hkMemo'); await W(700);
    const B = await second('hk'), memos = async () => (await store('ssam:hk')).students.map(s => s.memo);
    const pick = (p, i) => G(`HK.sel = HK.students[${i}].id, renderHK()`, p);
    await pick(page, 0); await page.fill('#hkMemo', '청소를 끝까지 함'); await W(900);
    await pick(B, 1); await B.fill('#hkMemo', '친구 말을 잘 들음'); await W(900);
    await pick(page, 2); await page.fill('#hkMemo', '발표를 자주 함'); await W(900);
    eq(await memos(), ['청소를 끝까지 함', '친구 말을 잘 들음', '발표를 자주 함', '', ''], '저장된 메모');
    await go('cc'); await go('cc', B); await W(400);
    await G(`Object.values(CHE.areas)[0].acts[0].name = '입학식', CCStore.save()`); await W(700);
    await G(`ccArea('club').club = '종이접기부', CCStore.save()`, B); await W(700);
    const cc = Object.values((await store('ssam:cc')).areas);
    assert(cc.some(a => a.acts.some(x => x.name === '입학식')) && cc.some(a => a.club === '종이접기부'), '창체: ' + JSON.stringify(cc));
    await G(`setClass(6, [3], 'roster')`); await W(1200);
    eq(await G('[CLASS.count, CLASS.except]', B), [6, [3]], '다른 창 명단');
    await G(`setClass(CLASS.count, [4], 'roster')`, B); await W(1200);
    eq([(await store('ssam:class')).count, await G('CLASS.except')], [6, [4]], '이 창 명단');
    eq((await memos()).slice(0, 2), ['청소를 끝까지 함', '친구 말을 잘 들음'], '메모는 그대로');
    await B.close();
  }],
  ['두 창: 쓰고 있는 메모 칸은 다시 그리지 않고, 다른 창 메모는 들여옴', async () => {
    await start({ 'ssam:class': { count: 4, except: [] } }); await go('hk'); await page.waitForSelector('#hkMemo'); await W(700);
    const B = await second('hk'), pick = (p, i) => G(`HK.sel = HK.students[${i}].id, renderHK()`, p);
    await pick(page, 1); await page.click('#hkMemo'); await page.keyboard.type('정리를');
    await pick(B, 0); await B.fill('#hkMemo', '줄넘기를 잘함'); await W(900);
    await page.keyboard.type(' 잘함'); await W(900);
    eq(await page.inputValue('#hkMemo'), '정리를 잘함', '쓰던 글');
    eq((await store('ssam:hk')).students.slice(0, 2).map(s => s.memo), ['줄넘기를 잘함', '정리를 잘함'], '둘 다');
    await B.close();
  }],
  ['교과 평어: 다른 창이 만든 묶음, 다시 만드는 동안의 지난 문장이 사라지지 않음', async () => {
    await start({ 'ssam:plan:P1': PLAN('3학년 1학기'), 'ssam:plans': ['P1'], 'ssam:prefs': { current: 'P1' },
      'ssam:sets:P1': { u1_high: { items: [{ t: '하나를 씀.', d: 1 }, { t: '둘을 씀.', d: 0 }], want: 20 } } });
    await go('pyeongeo'); await W(500);
    const B = await second('pyeongeo'), sets = async () => Object.fromEntries(Object.entries(await store('ssam:sets:P1')).map(([k, v]) => [k, v.items.map(x => [x.t, !!x.d])]));
    const save = (p, u, l, code) => G(`(() => { const s = getSet('${u}','${l}'); ${code}; Store.saveSet(S.planId, '${u}_${l}', s); })()`, p);
    await save(B, 'u2', 'top', `s.items.push({ t: '나눔을 씀.', d: 0 }, { t: '똑같이 나눔.', d: 0 })`); await W(700);
    await save(page, 'u1', 'high', 's.items[1].d = 1'); await W(700);
    const both = await sets();
    eq(both, { u1_high: [['하나를 씀.', true], ['둘을 씀.', true]], u2_top: [['나눔을 씀.', false], ['똑같이 나눔.', false]] }, '두 창의 묶음');
    eq(await G(`getSet('u1','high').items.map(x => !!x.d)`, B), [true, true], '다른 창 화면의 표시');
    // 다시 만드는 중(답을 기다림)에 다른 묶음을 저장해도 저장된 지난 문장은 그대로 — 창을 닫아도 남게
    st.hold = true; await G(`(enqueue('u2','top',{ fresh: true }), pump())`); await W(500);
    await save(page, 'u1', 'high', 's.items[0].d = 0'); await W(700);
    eq((await sets()).u2_top, both.u2_top, '만드는 동안 저장된 지난 문장');
    st.hold = false; await W(1500);
    const end = await sets();
    assert(end.u2_top.length > 2 && !end.u1_high[0][1], '새 문장: ' + JSON.stringify(end).slice(0, 200));
    await B.close();
  }],
  ['단원평가: 채점한 뒤 배점이 바뀌고 문항이 늘어난 답안을 다시 넣기', async () => {
    await putTest(); await page.click(`${V} [data-un-open="utA"]`); await W(300);
    const key = '문항 이원 분류표\n문항 | 평가 내용 | 정답 | 배점 | 채점 기준\n1 | 곱셈 | ③ | 10 | \n2 | 물 | 비 | 5 | \n3 | 까닭 쓰기 | (예) 까닭 | 10 | 까닭을 씀\n4 | 나눗셈 | ② | 10 | ';
    const how = await page.evaluate(async ([key]) => { const m = await import('./menus/evaluate/unit/unit-key.js'); return m.parseKey(key).items.map(i => [i.no, i.type, i.points]); }, [key]);
    eq(how, [[1, 'choice', 10], [2, 'short', 5], [3, 'essay', 10], [4, 'choice', 10]], '정답표 읽기');
    await page.click(`${V} .steps [data-step="1"]`).catch(() => {}); await W(200);
    await page.setInputFiles(`${V} #unKeyFile`, { name: '답안.txt', mimeType: 'text/plain', buffer: Buffer.from(key) }); await W(900);
    const x = await T();
    eq(x.key.items.map(i => i.points), [10, 5, 10, 10], '새 배점');
    eq(x.students.map(s => [1, 2, 3].map(n => s.items[n].pts)), [[10, 5, 10], [10, 5, 10], [10, 5, 10]], '점수(1번의 단답 「빗물」 확인도 그대로)');
    const chk = await page.evaluate(async () => { const m = await import('./menus/evaluate/unit/unit-model.js'), g = await import('./menus/evaluate/unit/unit-grade.js'); return m.getTest('utA').students.map(s => g.needsCheck(s.items[4])); });
    eq(chk, [true, true, true], '4번은 확인할 칸');
    assert((await page.textContent(V)).includes('채점한 뒤 생긴 4번'), '안내');
  }],
  ['단원평가 평어: 칸에 줄바꿈을 넣어도 [모두 복사]·[나이스 차례로 복사]는 한 학생이 한 줄', async () => {
    await putTest(); const clip = () => page.evaluate(() => navigator.clipboard.readText());
    await page.click(`${V} [data-unv="results"]`).catch(() => {}); await page.click(`${V} [data-rv="pyeongeo"]`);
    for (const [no, s] of [[1, '곱셈을 바르게 함.\n까닭을 말함.'], [2, '올림이 있는 곱셈을 함.'], [3, '식을 세워 계산함.']]) { await page.fill(`${V} textarea[data-py="${no}"]`, s); await page.dispatchEvent(`${V} textarea[data-py="${no}"]`, 'change'); }
    await page.click(`${V} [data-un="pyCopyAll"]`); await W(200);
    eq((await clip()).split(/\r?\n/), ['1번\t곱셈을 바르게 함. 까닭을 말함.', '2번\t올림이 있는 곱셈을 함.', '3번\t식을 세워 계산함.'], '모두 복사');
    // 예전에 줄바꿈째 저장해 둔 글도 (교과 평어 › 학생별 [나이스 차례로 복사])
    await page.evaluate(() => { const k = 'ssam:unit:pyeongeo:수학', v = JSON.parse(localStorage.getItem(k)); v.students[1].text = '곱셈을 바르게 함.\n까닭을 말함.'; localStorage.setItem(k, JSON.stringify(v)); });
    await page.reload(); await W(500); await go('pyeongeo'); await W(300);
    await page.evaluate(() => window.SSAM.evalCheck.pyStudents()); await go('pyeongeo'); await W(500);
    await page.click(`${E} [data-py="neis"]`); await W(300);
    const lines = (await clip()).split(/\r?\n/);
    eq(lines, ['곱셈을 바르게 함. 까닭을 말함.', '올림이 있는 곱셈을 함.', '식을 세워 계산함.'], '나이스 차례');
  }],
  ['활동지: 만들던 문항이 있으면 수업 아이디어의 [이 아이디어로 활동지 만들기]가 먼저 묻고, 그대로 두면 남음', async () => {
    const L = (title, no) => ({ week: null, period: '', from: '', unit: '2. 동물의 생활', title, no, pages: '', memo: '' });
    await start({ 'ssam:class:info': { grade: 3, room: 1 }, 'ssam:class:subjects': [{ id: 'sci', name: '과학', start: '', offset: 0, total: null, lessons: [L('동물 찾기', '1/2'), L('동물 나누기', '2/2')] }] });
    const P = `${E} .act-page`, asks = () => page.$$eval(`${P} [data-mf="ask"]`, l => l.map(x => x.value)), toAct = async yes => { page.once('dialog', d => (yes ? d.accept() : d.dismiss())); await page.click(`${P} .idea-card >> nth=0 >> [data-ix="toAct"]`); await W(900); };
    await go('activity'); await page.click(`${E} [data-ac="make"]`); await page.click(`${P} [data-mk="add"]`); await page.fill(`${P} [data-mf="ask"]`, '직접 쓴 묻는 말');
    await page.click(`${P} [data-ac="back"]`); await page.click(`${E} [data-ac="idea"]`); await page.click(`${P} [data-ix="make"]`); await page.waitForSelector(`${P} .idea-card`);
    await toAct(false);
    assert(await page.$(`${P} .idea-card`), '아이디어 화면에 그대로');
    await page.click(`${P} [data-ac="back"]`); await page.click(`${E} [data-ac="make"]`); await W(200); eq(await asks(), ['직접 쓴 묻는 말'], '그대로 두기');
    await page.click(`${P} [data-ac="back"]`); await page.click(`${E} [data-ac="idea"]`); await toAct(true); eq(await asks(), ['새로 만든 문항'], '만들기');
  }],
  ['저장 공간이 꽉 차 저장하지 못한 채점: [새 채점]을 눌러도 「지난 채점」에서 다시 열리고, 자리가 나면 저장됨', async () => {
    await start(); await go('gr'); await page.waitForSelector('#grDrop');
    await fill();
    await page.fill('#grTitle', '수학 곱셈'); await upload([1, 2, 3, 4].map(png)); await grade(); await W(700);
    const was = await kids(), id = await G('GR.id');
    assert(await store('ssam:gr:' + id) === null && was.every(x => x[5]), '채점했지만 저장은 못 함');
    await page.click('[data-gr="new"]'); await W(500);
    assert((await page.textContent('#grHistBox')).includes('수학 곱셈'), '지난 채점 목록');
    await G(`grOpenHistory('${id}')`); await W(500);
    eq(await kids(), was, '다시 연 결과');
    // 자리가 난 뒤 다른 채점을 저장하면 못 쓴 것도 함께
    await page.click('[data-gr="new"]'); await W(300); await page.evaluate(() => { window.__full = false; });
    await page.fill('#grTitle', '국어 시'); await upload([1, 2].map(png)); await grade(); await W(900);
    eq(((await store('ssam:gr:' + id)) || { students: [] }).students.map(x => x.score), was.map(x => x[2]), '저장됨');
    eq((await store('ssam:grs')).length, 2, '목록');
  }],
  ['저장 공간이 꽉 차 저장하지 못한 교과 평어: 다른 평가계획에 다녀와도 남고, 자리가 나면 저장됨', async () => {
    await start({ 'ssam:plan:P1': PLAN('3학년 1학기'), 'ssam:plan:P2': PLAN('3학년 2학기'), 'ssam:plans': ['P1', 'P2'], 'ssam:prefs': { current: 'P1' }, 'ssam:sets:P1': { u1_high: { items: [{ t: '하나를 씀.', d: 1 }], want: 20 } } });
    await go('pyeongeo'); await W(500); await fill();
    const add = (u, tx) => G(`(() => { const s = getSet('${u}','top'); s.items.push({ t: '${tx}', d: 0 }); Store.saveSet(S.planId, '${u}_top', s); })()`);
    await add('u2', '나눔을 씀.'); await W(500);
    await G(`openPlan('P2')`); await W(500); await G(`openPlan('P1')`); await W(500);
    eq(await G(`getSet('u2','top').items.map(x => x.t)`), ['나눔을 씀.'], '다녀온 뒤');
    await page.evaluate(() => { window.__full = false; }); await add('u1', '셋을 씀.'); await W(500);
    eq(Object.keys(await store('ssam:sets:P1')).sort(), ['u1_high', 'u1_top', 'u2_top'], '모두 저장됨');
  }],
  ['행동특성 메모: 치고 바로(0.5초 안에) 새로 고쳐도 저장됨', async () => {
    await start({ 'ssam:class': { count: 4, except: [] } }); await go('hk'); await page.waitForSelector('#hkMemo'); await W(700);
    await page.click('#hkMemo'); await page.keyboard.type('줄넘기를 잘함'); await page.reload(); await W(500);
    eq((await store('ssam:hk')).students[0].memo, '줄넘기를 잘함', '새로 고친 뒤');
  }],
  ['화면 오류 없음', async () => { const l = errors.filter(x => !/status of 500/.test(x)); assert(!l.length, l.join(' | ')); }]
]);
await t.close();
