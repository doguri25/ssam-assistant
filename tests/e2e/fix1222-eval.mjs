// 평가 메뉴 버그 고침(2026-12-22): 채점 중 다시 쓰기, 행특 메모 차례·후보, 나이스 사용함 표시, 활동지 문항 바꿈, 점수 null. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open({ height: 1000 });
const { page, ctx, url, errors } = t;
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
// 화면만으로는 안 보이는 상태(점수·쪽 수)를 보려고 시험에서만 evaluate.js 안쪽을 들여다볼 창을 냄
await page.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });
const G = fn => page.evaluate(c => window.__ev(c), `(${fn})()`);
const st = (id, no, text) => ({ id, no, n: 1, skip: 0, score: 90 - no, level: 'high', manual: 0, summary: '실험 결과를 표로 정리함', evidence: ['근거'], strengths: '', improve: '', unreadable: 0, text, d: 0 });
const OLD = { kind: 'gr', title: '식물의 한살이', unitId: '', criteria: '', critDocs: [], createdAt: 5, settings: { maskOn: false, mask: [], ratio: { top: 10, high: 30, mid: 40, low: 20 } },
  students: [st('x1', 1, '강낭콩의 자람을 꾸준히 관찰하여 기록함.'), st('x3', 3, '씨앗이 싹트는 조건을 실험으로 확인함.'), st('x5', 5, '한살이 과정을 그림으로 나타냄.'), st('x6', 6, '잎의 길이를 재어 표로 정리함.')] };
const C1 = '가나다 첫 후보로 맡은 역할을 끝까지 책임 있게 해내며 친구를 잘 도와주는 모습을 보임.', C2 = '라마바 두 번째 후보로 청소 시간에 앞장서서 정리하며 모둠 활동에 꾸준히 참여함.';
const HKS = () => ({ settings: { unit: 'char', min: 40, max: 400, variants: 2, ending: 'eum', grade: 4 }, students: [{ id: 'a1', no: 1, label: '', memo: '책임감이 강함', done: 0, results: [{ t: C1, d: 0 }, { t: C2, d: 0 }] }] });
const it = (no, ask, answer) => ({ no, type: 'short', ask, answer, ok: '', part: '', src: 'answer' });
const act = id => ({ id, meta: { subject: '사회', unit: '1', lesson: '1', pages: '', title: '우리 고장 ' + id, date: '2026-09-10', term: 2 }, sheet: { student: '1\n2\n3', teacher: '' }, items: [it(1, '이름 쓰는 칸', '자유'), it(2, '우리나라 수도는?', '서울'), it(3, '가장 큰 섬은?', '제주도')], confirmed: true, students: [], done: false, link: null, createdAt: 1 });
await page.addInitScript(([g, hk, as]) => {
  if (localStorage.getItem('sd')) return; localStorage.setItem('sd', '1'); localStorage.setItem('ssam:mig:pron', '1');
  const L = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  L('ssam:engine', { engine: 'claude', keys: { claude: 'sk-test' }, remember: true });
  L('ssam:class', { count: 6, except: [2, 4] }); L('ssam:grset', { maskOn: false, mask: [] });
  L('ssam:grs', ['old']); L('ssam:gr:old', g); L('ssam:hk', hk);
  L('ssam:activity:set', { pagesPer: 1, maskOn: false, mask: [], maskAll: false });
  as.forEach(a => L('ssam:activity:a:' + a.id, a)); L('ssam:activity:list', as.map(a => ({ id: a.id, title: a.meta.title, subject: '사회', date: '2026-09-10', term: 2, n: 0, done: false, at: 1 })));
}, [OLD, HKS(), [act('A'), act('B')]]);

// 손으로 풀어 주는 문: 채점 답을 원하는 때까지 붙잡아 둠
let hold = null, open1 = () => {}, fail = false, scores = null, graded = 0, hkN = 0, review = null;
const lock = () => { hold = new Promise(r => { open1 = () => { hold = null; r(); }; }); };
await mockClaude(page, async ({ prompt }) => {
  if (fail) return { status: 400 };
  if (prompt.includes('수행평가를 채점하는')) { const k = graded++; if (hold) await hold; return JSON.stringify({ score: scores ? scores[k] : 80, summary: '바르게 계산함', evidence: ['1번'], strengths: '또렷함', improve: '', unreadable: false }); }
  if (prompt.includes('교과학습발달상황')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번/gm)].map(m => ({ no: +m[1], text: `${'가나다라마바사'[+m[1]]}${m[1]}째로 새로 쓴 평어로 자신의 생각을 조리 있게 설명함.` })));
  if (prompt.startsWith('[활동지 채점]')) {
    graded++; if (hold) await hold;
    const items = ['자유', '서울', '제주도', '세종'].filter(w => prompt.includes('정답: ' + w)).map((read, i) => ({ no: i + 1, read, mark: 'o', sure: true }));
    return JSON.stringify({ items, good: '좋아요', next: '더', level: 'good', levelWhy: '' });
  }
  if (prompt.includes('행동특성')) { if (hold) await hold; hkN++; return JSON.stringify([1, 2].map(k => ({ text: `새로 쓴 ${hkN}-${k}번 글로 맡은 일을 끝까지 해내고 친구의 이야기를 귀 기울여 들으며 모둠을 도움.` }))); }
  return '[]';
});
const ls = k => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k), W = ms => page.waitForTimeout(ms);
const go = x => page.evaluate(x => import('./core/shell.js').then(s => s.go('evaluate', x)), x);
const toast = () => page.evaluate(() => [...document.querySelectorAll('.toast,#toast,[class*=toast]')].map(x => x.textContent).join(' '));
const clip = () => page.evaluate(() => navigator.clipboard.readText());
const until = async (f, what) => { for (let i = 0; i < 100; i++) { if (await f()) return; await W(100); } throw new Error('기다림 끝: ' + what); };
const sheets = n => Array.from({ length: n }, (_, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${i + 1}.png`)) }));
const upload = async (n, title) => {
  await go('gr'); await W(200); await G(() => { grNew(false); GR.title = ''; renderGR(); });
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]); await fc.setFiles(sheets(n));
  await page.waitForFunction(n => window.__ev('GR.pages.length') === n && !window.__ev('GR.loading'), n); await page.fill('#grTitle', title);
};
const hk1 = async () => (await ls('ssam:hk')).students.find(s => s.id === 'a1');
const hkReset = async () => { await page.evaluate(h => localStorage.setItem('ssam:hk', JSON.stringify(h)), HKS()); await page.reload(); await W(400); await go('hk'); await page.waitForSelector('#hkList .rw-stu'); await page.click('[data-hkstu="a1"]'); await W(100); };

await page.goto(url); await W(500);

await run('fix1222-eval', [
  ['교과 평어 [나이스 차례로 복사]: 열지 않은 기록도 넣은 학생 모두 사용함으로 저장', async () => {
    await go('pyeongeo'); await page.waitForSelector('#pyRecView .rw-art');
    await page.click('#pyRecView [data-py="neis"]');
    await until(async () => (await ls('ssam:gr:old')).students.some(s => s.d), '사용함 저장');
    await W(200);
    const s = (await ls('ssam:gr:old')).students;
    assert(s.map(x => x.no + ':' + x.d).join() === '1:1,3:1,5:1,6:1', s.map(x => x.no + ':' + x.d).join());
    assert(s.map(x => x.text).join() === OLD.students.map(x => x.text).join(), '글은 그대로');
    assert(/다 씀\s*4\s*\/\s*4/.test(await page.textContent('#pyRecView .rw-list')), '화면도 넷 다 씀: ' + (await page.textContent('#pyRecView .rw-list')).slice(0, 60));
  }],
  ['채점하는 중에 교과 평어 [AI로 다시 쓰기]: 알리고 채점·평가지는 그대로', async () => {
    await upload(3, '분수의 덧셈'); lock(); graded = 0;
    await page.click('[data-gr="start"]'); await until(() => graded > 0, '채점 시작');
    await go('pyeongeo'); await page.waitForSelector('#pyRecView .rw-art');
    await page.click('#pyRecView [data-py="redo"]'); await W(200);
    assert((await toast()).includes('평가지 채점이 하던 일을 마친 뒤에'), '안내: ' + await toast());
    const r = await G(() => ({ mode: S.mode, title: GR.title, n: GR.pages.length, busy: grBusy() }));
    assert(r.mode === 'pyeongeo' && r.title === '분수의 덧셈' && r.n === 3 && r.busy, JSON.stringify(r));
    open1(); await page.waitForFunction(() => !window.__ev('grBusy()'), null, { timeout: 30000 }); await W(900);
    const ids = await ls('ssam:grs'); assert(ids.length === 2, '새 채점이 기록에 남음: ' + ids);
    const g = await ls('ssam:gr:' + ids.find(x => x !== 'old')); assert(g.title === '분수의 덧셈' && g.students.filter(s => s.text).length === 3, JSON.stringify(g.students.map(s => s.text)));
  }],
  ['채점하지 않을 때 [AI로 다시 쓰기]는 지금처럼 그 기록을 열어 다시 씀', async () => {
    await G(() => { grNew(false); PYR.recs = null; PYR.sub = null; PYR.sel = 1; PYR.pick = {}; }); await go('gr'); await go('pyeongeo'); await page.waitForSelector('#pyRecView .rw-art');
    await page.click('#pyRecView [data-pystu="6"]'); await page.click('#pyRecView [data-py="redo"]');
    await until(async () => (await ls('ssam:gr:old')).students.find(s => s.no === 6).text.includes('새로 쓴'), '6번 다시 씀');
    assert(await G(() => GR.id) === 'old' && await G(() => S.mode) === 'gr', '그 기록이 열림');
  }],
  ['AI가 점수를 null로 답하면 「알아보기 어려움」으로 확인받고, 견주기·검토의 null은 점수를 바꾸지 않음', async () => {
    await upload(3, '곱셈'); graded = 0; scores = [71, null, 73];
    await page.click('[data-gr="start"]'); await page.waitForFunction(() => !window.__ev('grBusy()') && window.__ev('GR.phase') === 'done', null, { timeout: 30000 }); scores = null;
    const s = await G(() => GR.students.filter(s => s.pages.length).map(s => ({ no: s.no, score: s.score, un: !!s.unreadable, st: s.status })));
    assert(s.filter(x => x.un).length === 1 && s.find(x => x.un).score === 0 && s.every(x => x.st === 'done'), '한 명만 확인할 것으로, 반은 멈추지 않음: ' + JSON.stringify(s));
    const nums = await G(() => [null, '', undefined, [], true, '82', 81.6].map(v => String(grNum(v))).join());
    assert(nums === 'NaN,NaN,NaN,NaN,NaN,82,82', nums);
  }],
  ['다시 견주기 답에 null이 섞여도 그 학생 점수는 그대로', async () => {
    const r = await G(async () => { const g = generate; GR.students.forEach((s, i) => { s.score = s.score0 = 60 + i * 10; }); const list = grActive().filter(s => s.status === 'done'); generate = async () => ({ text: JSON.stringify(list.map((s, i) => ({ no: s.no, score: i ? 90 : null }))) }); try { await grCalibrate(); } finally { generate = g; } return list.map(s => s.score).join(); });
    assert(r === '60,70,80', '처음 점수 그대로(0점이 되지 않음): ' + r);
  }],
  ['행특 메모 한꺼번에: 번호 없는 줄은 결번을 건너뛰어 화면 차례대로, 번호를 적은 줄은 그대로', async () => {
    await hkReset();
    const put = async s => { await page.click('[data-hk="bulk"]'); await page.fill('#hkBulkBox', s); await page.click('#hkBulkOk'); await W(600); return Object.fromEntries((await ls('ssam:hk')).students.map(s => [s.no, s.memo])); };
    let m = await put('일번메모\n삼번메모\n오번메모\n육번메모');
    assert(m[1] === '일번메모' && m[3] === '삼번메모' && m[5] === '오번메모' && m[6] === '육번메모' && !m[2] && !m[4], JSON.stringify(m));
    assert((await toast()).includes('4명의 메모를 넣었어요(1·3·5·6번)'), await toast());
    m = await put('3 셋째\n다섯째'); assert(m[3] === '셋째' && m[5] === '다섯째' && !m[4], '번호 뒤 줄도 결번 건너뜀: ' + JSON.stringify(m));
    await put(Array.from({ length: 60 }, (_, i) => `메모 글 ${'가나다라마'[i % 5]}`).join('\n'));
    assert(Math.max(...(await ls('ssam:hk')).students.map(s => s.no)) <= 60, '60번을 넘지 않음'); assert((await toast()).includes('60번을 넘는 2줄은 넣지 않았어요'), await toast());
  }],
  ['행특 후보를 바꿔 복사하면 마지막에 고른 글 하나만 고른 글', async () => {
    await hkReset();
    await page.click('#hkEditor [data-pick="0"]'); await W(200); await page.click('#hkEditor [data-hkcand="1"]'); await W(100); await page.click('#hkEditor [data-pick="1"]'); await W(700);
    assert((await hk1()).results.map(r => r.d).join() === '0,1', (await hk1()).results.map(r => r.d).join());
    await page.click('[data-hk="copyAll"]'); await W(200); assert((await clip()) === '1\t' + C2, await clip());
    await page.reload(); await W(400); await go('hk'); await page.click('[data-hkstu="a1"]');
    await page.click('#hkEditor [data-hk="neis"]'); await W(700); assert((await clip()).split('\n')[0] === C2, '다시 연 뒤에도 마지막 글: ' + await clip());
    await page.click('#hkEditor [data-hkcand="0"]'); await W(100); await page.click('#hkEditor [data-hk="neis"]'); await W(700);
    assert((await hk1()).results.map(r => r.d).join() === '1,0', '나이스 차례로 복사도 하나만: ' + (await hk1()).results.map(r => r.d).join());
  }],
  ['행특 [AI로 다시 쓰기]가 실패하면 고쳐 둔 글이 그대로, 되면 새 글로', async () => {
    await hkReset(); const mine = '손본 글로 친구의 이야기를 끝까지 듣고 의견을 나누며 모둠을 이끄는 힘이 있고 맡은 일을 해냄.';
    await page.click('#hkEditor [data-hkr="edit"]'); await page.fill('#hkEditor [data-edit="0"]', mine); await page.click('#hkEditor [data-hkr="edit"]'); await W(100);
    fail = true; await page.click('#hkEditor [data-hk="gen"]'); await page.waitForSelector('#hkEditor .banner.err', { timeout: 30000 }); fail = false; await W(700);
    assert((await hk1()).results.map(r => r.t).join('|') === mine + '|' + C2, JSON.stringify((await hk1()).results));
    await page.click('#hkEditor [data-hkcand="1"]'); await page.click('#hkEditor [data-hk="gen"]');
    await until(async () => (await hk1()).results.every(r => r.t.startsWith('새로 쓴')), '새 글로 바뀜'); await W(100);
    assert((await hk1()).results.length === 2 && (await page.textContent('#hkEditor .rw-text')).includes('새로 쓴'), JSON.stringify((await hk1()).results));
  }],
  ['행특을 다시 쓰는 동안 복사하거나 고친 후보는 잃지 않음', async () => {
    await hkReset(); lock(); await page.click('#hkEditor [data-hk="gen"]'); await W(200);
    await page.click('#hkEditor [data-pick="0"]'); await W(200); open1();
    await until(async () => (await hk1()).results.some(r => r.t.startsWith('새로 쓴')), '새 글'); let r = (await hk1()).results;
    assert(r.length === 3 && r[0].t === C1 && r[0].d === 1, '복사한 글은 남음: ' + JSON.stringify(r));
    await hkReset(); lock(); await page.click('#hkEditor [data-hkcand="1"]'); await page.click('#hkEditor [data-hk="gen"]'); await W(200);
    await page.click('#hkEditor [data-hkr="edit"]'); await page.fill('#hkEditor [data-edit="1"]', C2 + ' 고침'); open1();
    await until(async () => (await hk1()).results.some(r => r.t.startsWith('새로 쓴')), '새 글'); await W(100);
    assert(await page.inputValue('#hkEditor [data-edit="1"]') === C2 + ' 고침', '고치던 칸 그대로');
    await page.click('#hkEditor [data-hkr="edit"]'); await W(700); r = (await hk1()).results;
    assert(r.length === 4 && r[1].t === C2 + ' 고침', JSON.stringify(r.map(x => x.t.slice(-12))));
  }],
  ['활동지 채점 중에 문항을 빼거나 정답을 고치면 옛 기준의 답은 넣지 않음', async () => {
    const P = 'section[data-menu="evaluate"]';
    const start = async id => {
      await page.reload(); await W(400); await go('activity');
      if (!(await page.$(`${P} [data-ac-open="${id}"]`))) await page.click(`${P} [data-ac="back"]`);
      await page.click(`${P} [data-ac-open="${id}"]`); await page.waitForSelector('#bundleFile-act3', { state: 'attached' }); await page.setInputFiles('#bundleFile-act3', sheets(2));
      await until(async () => (await page.$('#sheetRoot #bundleOk')) || (await ls('ssam:activity:a:' + id)).students.length, '학생 쪽'); if (await page.$('#sheetRoot #bundleOk')) await page.click('#sheetRoot #bundleOk');
      await until(async () => (await ls('ssam:activity:a:' + id)).students.length >= 2, '학생 2명');
      await page.click(`${P} [data-ac="toGrade"]`); graded = 0; lock(); await page.click(`${P} [data-ac="grade"]`); await until(() => graded > 0, '활동지 채점 시작');
    };
    const rest = () => page.waitForFunction(() => { const b = document.querySelector('[data-ac="stop"]'); return !b; }, null, { timeout: 20000 });
    const a = id => ls('ssam:activity:a:' + id), marks = s => Object.entries(s.marks || {}).map(([k, c]) => `${k}:${c.read}`).join();
    await start('A'); await page.click(`${P} .steps [data-step="2"]`); await page.click(`${P} [data-ac="delItem"][data-no="1"]`); await W(100); open1();
    await until(async () => (await a('A')).students.some(s => s.status === 'done'), '둘째 학생'); await W(300);
    let x = await a('A'); const on = x.students.filter(s => s.status === 'done');
    assert(x.items.map(i => i.answer).join() === '서울,제주도' && on.length === 1 && marks(on[0]) === '1:서울,2:제주도', JSON.stringify(x.students.map(s => [s.no, s.status, marks(s)])));
    assert(x.students.filter(s => s.status !== 'done' && !marks(s)).length === 1, '채점하던 학생은 대기'); assert((await toast()).includes('문항이나 기준이 바뀌었어요'), await toast());
    const regrade = async () => { await page.click(`${P} [data-ac="confirm"]`); await W(150); await page.click(`${P} .steps [data-step="4"]`); graded = 0; await page.click(`${P} [data-ac="grade"]`); };
    const edit = async v => { await page.fill(`${P} [data-it="2"][data-f="answer"]`, v); await page.dispatchEvent(`${P} [data-it="2"][data-f="answer"]`, 'change'); await W(100); };
    // 다시 채점하면 맞는 칸에
    await regrade(); await until(async () => (await a('A')).students.every(s => s.status === 'done' && !s.stale), '모두 채점'); await rest();
    x = await a('A'); assert(x.students.every(s => marks(s) === '1:서울,2:제주도'), JSON.stringify(x.students.map(marks)));
    // 결과가 있는 학생을 다시 채점하는 중에 또 바뀌면 지난 결과를 두고 「다시 채점」
    await page.click(`${P} .steps [data-step="2"]`); await edit('독도'); lock(); await regrade(); await until(() => graded > 0, '다시 채점');
    await page.click(`${P} .steps [data-step="2"]`); await edit('제주도'); open1(); await until(async () => (await a('A')).students.some(s => !s.stale), '둘째 학생'); await W(300);
    x = await a('A'); assert(x.students.filter(s => s.stale && s.status === 'done' && marks(s) === '1:서울,2:제주도').length === 1, JSON.stringify(x.students.map(s => [s.no, s.status, s.stale, marks(s)])));
    await start('B'); await page.click(`${P} .steps [data-step="2"]`); await edit('세종'); open1();
    await until(async () => (await a('B')).students.some(s => s.status === 'done'), '둘째 학생'); await W(300); x = await a('B');
    assert(x.students.filter(s => s.status === 'done').every(s => !s.stale) && x.students.filter(s => s.status === 'done').length === 1, '정답을 고친 때 채점하던 학생은 채점 완료가 아님: ' + JSON.stringify(x.students.map(s => [s.no, s.status, s.stale])));
  }],
  ['페이지 오류 없음', async () => { const e = errors.filter(x => !/400/.test(x)); assert(!e.length, e.join('\n')); }]
]);
await t.close();
