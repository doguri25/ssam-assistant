// 아홉 번째 버그 찾기(2026-12-24) — 평가: 다시 채점하다 실패해도 지난 결과 그대로, 저장 공간이 꽉 찬 활동지 채점, 채점 전 평가지가 말없이 사라지지 않게, 행특 메모 한꺼번에 넣기. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open({ height: 1000 });
const { page, url, errors } = t;
await page.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });
// 화면만으로는 안 보이는 상태(올려 둔 쪽·메모)를 보려고 시험에서만 evaluate.js 안쪽을 들여다볼 창을 냄
await page.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });

let fail = false, py = '', calls = 0, seq = 0, graded = 0, only = Infinity; // only: 평가지 채점을 이만큼만 답하고 나머지는 기다리게(멈추기 시험)
await mockClaude(page, async ({ prompt }) => {
  calls++;
  if (fail) return { status: 500, text: '' };
  if (prompt.includes('[활동지 채점]')) return JSON.stringify({ items: [{ no: 1, read: '3', mark: 'o', sure: true }, { no: 2, read: '증발', mark: 'o', sure: true }], level: 'ok', good: '잘함', next: '더' });
  if (prompt.includes('점수를 일관되게')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \| (\d+)점/gm)].map(m => ({ no: +m[1], score: +m[2] })));
  if (py && !prompt.includes('- 1번')) return py === 'bad' ? '없음' : py === 'ok' ? Array.from({ length: 60 }, () => { const k = ++seq; return `${'가나다라마바사아자차카타파하'[k % 14]}${k}째 방법으로 물음에 ${['길게', '짧게', '크게'][k % 3]} 대답하며 ${k * 7}가지 낱말을 알맞게 골라 씀.`; }).join('\n') : { status: +py, text: '' };
  if (prompt.includes('교과학습발달상황')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번/gm)].map(m => { const k = ++seq; return { no: +m[1], text: `${'가나다라마바사아자차카타파하'[k % 14]}${k}째 방법으로 물음에 ${['길게', '짧게', '크게'][k % 3]} 대답하며 ${k * 7}가지 낱말을 씀.` }; }));
  if (prompt.includes('수행평가를 채점하는')) { if (++graded > only) while (only !== Infinity) await new Promise(r => setTimeout(r, 50)); return JSON.stringify({ score: 60 + (seq++ % 30), summary: '물음에 맞게 대답함', evidence: ['대답이 맞음'], strengths: '또렷함', improve: '속도', unreadable: false }); }
  if (prompt.includes('단원평가')) return JSON.stringify({ items: Array.from({ length: 30 }, (_, i) => ({ no: i + 1, read: '1', points: 1, sure: true })) });
  return '{"items":[]}';
});

const png = k => ({ name: `s${k}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${k % 3 + 1}.png`)) });
const E = 'section[data-menu="evaluate"]', V = `${E} .unit-box`, W = ms => page.waitForTimeout(ms);
const until = async (fn, ms = 60000) => { const end = Date.now() + ms; while (!(await fn())) { if (Date.now() > end) throw new Error('시간 초과'); await new Promise(r => setTimeout(r, 80)); } };
const eq = (a, b, m = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${m} ${JSON.stringify(a)}`);
const go = tab => page.evaluate(x => import('./core/shell.js').then(s => s.go('evaluate', x)), tab);
const G = fn => page.evaluate(c => window.__ev(c), `(${fn})()`);
const idle = () => page.waitForFunction(() => window.__ev('!grBusy() && !GR.loading'), null, { timeout: 60000 });
const pickPages = async files => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]); await fc.setFiles(files); };
const upload = async files => { await pickPages(files); await W(500); await idle(); };
const toast = () => page.evaluate(() => [...document.querySelectorAll('.toast,#toast,[class*=toast]')].map(x => x.textContent).join(' '));
const store = k => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);
const pages = () => G(() => GR.pages.length), title = () => G(() => GR.title);
const lose = () => page.$('#grLoseSheet');
const start = async (keep = {}) => {
  await page.goto(url);
  await page.evaluate(k => { localStorage.clear(); const L = (a, b) => localStorage.setItem(a, JSON.stringify(b)); L('ssam:mig:pron', 1); L('ssam:class', { count: 8, except: [] }); L('ssam:grset', { maskOn: false, mask: [] }); for (const x of ['unit', 'activity']) L(`ssam:${x}:set`, { pagesPer: 1, maskOn: false, mask: [], maskAll: false }); for (const [a, b] of Object.entries(k)) L(a, b); }, keep);
  await page.goto(url); await W(500);
};
// 채점하다 멈춤: n명만 채점되고 나머지는 채점 전
const partial = async n => { graded = 0; only = n; await page.click('[data-gr="start"]'); await page.waitForFunction(n => window.__ev('GR.students.filter(s => s.status === "done").length') === n, n, { timeout: 20000 }); await page.click('[data-gr="stop"], [data-jd="stop"]'); await W(300); only = Infinity; await idle(); };

const ACT = { id: 'acT1', meta: { subject: '과학', unit: '1', lesson: '2', pages: '', title: '물의 여행', date: '2026-09-10', term: 2 }, sheet: { student: '1. 고르기\n2. 빈칸', teacher: '' }, items: [{ no: 1, type: 'choice', ask: '고르기', answer: '③', ok: '', part: '', src: 'answer' }, { no: 2, type: 'short', ask: '빈칸', answer: '증발', ok: '', part: '', src: 'answer' }], levels: { good: '', ok: '', low: '' }, confirmed: true, students: [], done: false, link: null, createdAt: 1 };
const act = () => store('ssam:activity:a:acT1');

await run('fix1224-eval', [
  ['단원평가: 모두 다시 채점하다 연결이 끊겨도 지난 점수는 그대로, 「다시 채점 못 함」만 붙음', async () => {
    await start({ 'ssam:class': { count: 3, except: [] } });
    const id = await page.evaluate(async () => {
      const m = await import('./menus/evaluate/unit/unit-model.js'), s = await import('./menus/evaluate/unit/unit-sample.js');
      const x = m.newTest({ meta: { ...s.SAMPLE_META, round: 1, date: '2026-10-29' }, key: { domains: ['지식', '이해'], items: s.SAMPLE_ITEMS }, paper: { text: '' } }); m.saveTest(x); return x.id;
    });
    const T = () => store('ssam:unit:t:' + id);
    await page.reload(); await W(500); await go('unit'); await page.click(`${V} [data-un-open="${id}"]`);
    await page.setInputFiles(`${V} #unAnsFile`, [1, 2, 3].map(png)); await until(async () => (await T()).students.length === 3);
    await page.click(`${V} [data-un="toGrade"]`); await page.click(`${V} [data-un="grade"]`);
    await until(async () => (await T()).students.every(s => s.status === 'done')); await until(async () => !(await page.$(`${V} [data-un="stop"]`))); await W(300);
    const score = () => page.$$eval(`${V} .un-grid tbody td.num`, l => l.map(x => x.textContent)), was = await score();
    assert(was.length === 3 && was.every(x => /\/\d/.test(x)), '채점한 점수: ' + was);
    fail = true; await page.click(`${V} [data-un="grade"]`); await page.click('#unRegradeOk'); await W(800);
    await until(async () => !(await page.$(`${V} [data-un="stop"]`))); fail = false; await W(300);
    eq((await T()).students.map(s => s.status), ['done', 'done', 'done'], '채점한 것으로 남음');
    eq(await score(), was, '점수 그대로');
    assert((await page.textContent(`${V} .un-grid`)).includes('다시 채점 못 함'), '실패한 것도 보임');
    // 한 명을 다시 채점해 되면 표시가 사라짐
    await page.click(`${V} [data-strow="1"] [data-un="retry"]`); await until(async () => !(await T()).students[0].err); await W(300);
    assert(!(await page.textContent(`${V} [data-strow="1"]`)).includes('다시 채점 못 함'), '다시 채점하면 표시가 사라짐');
  }],
  ['활동지: 기준을 바꿔 다시 채점하다 실패해도 지난 표시는 그대로(「다시 채점」으로 남음)', async () => {
    await start({ 'ssam:activity:a:acT1': ACT, 'ssam:activity:list': [{ id: 'acT1', title: '물의 여행', subject: '과학', date: '2026-09-10', term: 2, n: 0, done: false, at: 1 }] });
    await go('activity'); await page.click(`${E} [data-ac-open="acT1"]`); await page.waitForSelector(`${E} [data-bundle-pick="act3"]`);
    await page.setInputFiles('#bundleFile-act3', [1, 2, 3, 4, 5, 6].map(png)); await W(800);
    if (await page.$('#bundleOk')) await page.click('#bundleOk');
    await until(async () => (await act()).students.length === 6);
    await page.click(`${E} [data-ac="toGrade"]`); await page.click(`${E} [data-ac="grade"]`);
    await until(async () => (await act()).students.every(s => s.status === 'done')); await until(async () => !(await page.$(`${E} [data-ac="stop"]`))); await W(300);
    await page.evaluate(async () => { const m = await import('./menus/evaluate/activity/activity-model.js'), a = m.getActivity('acT1'); a.students.forEach(s => { s.stale = true; }); m.saveActivity(a); });
    await go('gr'); await go('activity'); await W(300);
    fail = true; await page.click(`${E} [data-ac="grade"]`); await W(800); await until(async () => !(await page.$(`${E} [data-ac="stop"]`))); fail = false; await W(300);
    const a = await act();
    assert(a.students.every(s => s.status === 'done' && s.stale && s.err), '채점한 것 + 다시 채점할 것: ' + JSON.stringify(a.students.map(s => [s.status, s.stale])));
    assert(await page.locator(`${E} #acGrid [data-cell]`).count() === 12, '표시 12칸이 그대로 보임');
    assert(await page.isEnabled(`${E} [data-ac="toResults"]`), '결과로 갈 수 있음');
  }],
  ['활동지: 저장 공간이 꽉 차면 남은 학생은 AI를 부르지 않음', async () => {
    await page.evaluate(() => { const o = Storage.prototype.setItem; window.__o = o; Storage.prototype.setItem = function (k, v) { if (/activity:a/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); }; });
    calls = 0; await page.click(`${E} [data-ac="grade"]`); await W(1000); await until(async () => !(await page.$(`${E} [data-ac="stop"]`)));
    const n = calls; await page.evaluate(() => { Storage.prototype.setItem = window.__o; });
    assert(n < 6, '6명 모두 부르지 않음: ' + n); assert((await toast()).includes('저장 공간이 모자라'), await toast());
  }],
  ['평가지 채점: 채점 전 평가지가 있으면 지난 채점을 열기 전에 물음', async () => {
    await start(); await go('gr'); await page.waitForSelector('#grDrop'); await page.fill('#grTitle', '수학 곱셈'); await upload([1, 2].map(png));
    await page.click('[data-gr="start"]'); await W(400); await idle(); await W(800);
    await page.click('[data-gr="new"]'); await page.fill('#grTitle', '국어 발표'); await upload([1, 2, 3].map(png));
    await page.click('[data-grhist]'); await W(300);
    assert(await lose() && (await page.textContent('#grLoseSheet')).includes('3명'), '몇 명인지 묻는 창');
    await page.click('#grLoseSheet [data-close]'); await W(200);
    eq([await pages(), await title()], [3, '국어 발표'], '그대로 두면 평가지 그대로');
    // 한눈에의 [결과 보기]로 열어도 같음
    await page.evaluate(() => { const b = JSON.parse(localStorage.getItem('ssam:grs'))[0]; window.SSAM.gr.open(b); }); await W(300);
    assert(await lose(), '다른 화면에서 열어도 물음'); await page.click('#grLoseOk'); await W(400);
    eq([await pages(), await title(), await G(() => GR.students.filter(s => s.text).length)], [0, '수학 곱셈', 2], '열기를 고르면 지난 채점');
  }],
  ['평가지 채점: 채점 전 평가지가 없으면 묻지 않고, 지금 열린 채점은 평가지를 지키며 결과만 보임', async () => {
    await page.click('[data-gr="new"]'); await page.fill('#grTitle', '사회 지도'); await upload([1, 2, 3].map(png));
    await page.click('[data-gr="start"]'); await W(400); await idle(); await W(800);
    const id = await G(() => GR.id); await page.click(`[data-grhist="${id}"]`); await W(300);
    assert(!(await lose()), '지금 채점은 묻지 않음'); eq(await pages(), 3, '올린 평가지 그대로');
    await page.locator(`[data-grhist]:not([data-grhist="${id}"])`).first().click(); await W(400);
    assert(!(await lose()), '모두 채점했으면 묻지 않음'); eq(await title(), '수학 곱셈');
  }],
  ['평가지 채점: 채점하다 멈춘 곳에 평가지를 더 올리면 남은 평가지가 사라지기 전에 물음', async () => {
    await page.click('[data-gr="new"]'); await page.fill('#grTitle', '과학 관찰'); await upload([1, 2, 3, 4, 5].map(png)); await partial(2);
    eq(await G(() => GR.students.filter(s => s.status === 'done').length), 2, '2명만 채점');
    await pickPages([png(1)]); await W(500);
    assert(await lose() && (await page.textContent('#grLoseSheet')).includes('3명'), '남은 3명을 말함');
    await page.click('#grLoseSheet [data-close]'); await W(300); eq(await pages(), 5, '그대로 두면 5쪽 그대로');
    await pickPages([png(1)]); await W(500); await page.click('#grLoseOk'); await W(500); await idle(); eq(await pages(), 1, '새 채점을 고르면 새로 1쪽');
  }],
  ['전담: 우리 반을 오가면 묻지 않고, 다른 평가를 열면 채점 전 평가지를 물음', async () => {
    await start(); await go('gr'); await page.waitForSelector('#grDrop');
    await page.click('[data-jd="many"]'); await page.click('[data-jd="edit"]'); await page.fill('#jdLines', '3-1 6\n3-2 6'); await page.click('#jdSave'); await W(300);
    await page.fill('#grTitle', '영어 말하기'); const A = await G(() => JD.set.id);
    await page.click('[data-jd="paste"]'); await page.fill('#jdPaste', '3-2\t1\t상\n3-2\t2\t중'); await page.click('#jdPut'); await W(300);
    await page.click('.jd-ban[data-i="0"]'); await W(200); await upload([1, 2, 3].map(png));
    await page.click('[data-jd="one"]'); await W(200); await page.click('[data-jd="many"]'); await W(400);
    assert(!(await lose()), '오가는 것은 묻지 않음'); await page.click('.jd-ban[data-i="0"]'); await W(200); eq(await pages(), 3, '반의 평가지 그대로');
    await page.click('.jd-ban[data-i="1"]'); await W(200);
    // 다른 평가(묶음)를 하나 더 만들어 둠 → 열 때 물음
    await page.evaluate(A => { const L = k => JSON.parse(localStorage.getItem(k)), b = L('ssam:jd:' + A); localStorage.setItem('ssam:jd:zz', JSON.stringify({ ...b, id: 'zz', title: '영어 쓰기', cur: 0, classes: b.classes.map((c, i) => ({ ...c, gid: 'zz-' + i })) })); localStorage.setItem('ssam:jds', JSON.stringify([...L('ssam:jds'), 'zz'])); }, A);
    await G(() => { jdLoadSets(); renderGR(); }); await page.click('[data-jd="open"][data-id="zz"]'); await W(300);
    assert(await lose() && (await page.textContent('#grLoseSheet')).includes('3명'), '다른 반(3-1)에 올려 둔 3명'); await page.click('#grLoseSheet [data-close]'); await W(200);
    eq(await G(() => JD.set.id), A, '그대로 둠'); await page.click('.jd-ban[data-i="0"]'); await W(200); eq(await pages(), 3, '평가지 그대로');
    await page.click('[data-jd="open"][data-id="zz"]'); await W(300); await page.click('#grLoseOk'); await W(400); eq(await G(() => JD.set.id), 'zz', '열기를 고르면 열림');
  }],
  ['전담: 채점하다 멈춘 반(점수만 있음)에 평가지를 다시 올리면 점수를 지우기 전에 물음', async () => {
    await upload([1, 2, 3, 4].map(png)); await partial(2);
    eq(await G(() => GR.students.filter(s => s.score != null).length), 2, '점수 2명');
    await pickPages([png(2)]); await W(600);
    assert(await page.$('#jdRedo'), '이미 결과가 있는 반이라고 물음'); await page.click('#sheetRoot [data-close]'); await W(200);
    eq([await pages(), await G(() => GR.students.filter(s => s.score != null).length)], [4, 2], '그대로');
  }],
  ['교과 평어: [다시 만들기]가 키·한도로 실패해도 지난 문장은 그대로, 다시 되면 새 문장으로', async () => {
    py = 'ok'; await start(); await go('pyeongeo');
    await page.click('#srcPaste'); await page.fill('#pasteBox', await page.getAttribute('#pasteBox', 'placeholder')); await page.click('#pasteGo'); await page.click('#genBtn'); await page.click('#pickGo');
    const quiet = () => page.waitForFunction(() => window.__ev('!S.queue.length && !S.running.size'), null, { timeout: 30000 });
    const sets = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('ssam:sets:'))))).map(x => x.items.map(i => i.t)));
    const same = async m => { const x = await sets(); assert(JSON.stringify(x) === JSON.stringify(was), `${m}: ${x.map(l => l.length)}`); };
    await quiet(); await W(400); const was = await sets(); eq(was.map(x => x.length), [50, 50, 50, 50], '만든 문장');
    py = '401'; await page.click('[data-act="regen"]'); await page.click('#okRegen'); await W(500); await quiet(); await same('한 수준 다시 만들기 실패');
    await page.click('[data-act="regenSubj"]'); await page.click('#regenSubjGo'); await W(700); await quiet(); await W(300); await same('과목 모두 다시 만들기 실패');
    // 알아볼 수 없는 답만 오면 그렇게 알리고, [다시 시도]로 새 문장
    py = 'bad'; await page.click('[data-act="regen"]'); await page.click('#okRegen'); await W(500); await quiet(); await W(300); await same('알아볼 수 없는 답');
    assert((await page.textContent('#pane')).includes('새 문장을 받지 못했어요'), '알림');
    py = 'ok'; await page.click('[data-act="retry"]'); await W(500); await quiet(); await W(400);
    const now = await sets(), n = now.filter((x, i) => x.length === 50 && !x.some(s => was[i].includes(s))).length; py = '';
    assert(n === 1 && now.filter((x, i) => JSON.stringify(x) === JSON.stringify(was[i])).length === 3, '그 수준만 새 문장: ' + n);
  }],
  ['행특 메모 한꺼번에 넣기: 한 줄의 두 학생을 나누고, 분명하지 않으면 물음', async () => {
    await start({ 'ssam:class': { count: 10, except: [] } }); await go('hk'); await W(300);
    const memos = () => G(() => HK.students.filter(s => s.memo).map(s => [s.no, s.memo]));
    const put = async s => { await G(() => { HK.students.forEach(s => { s.memo = ''; }); }); await page.click('[data-hk="bulk"]'); await page.fill('#hkBulkBox', s); await page.click('#hkBulkOk'); await W(200); };
    await put('5번 성실 8번 차분'); eq(await memos(), [[5, '성실'], [8, '차분']]);
    await put('5번은 발표를 잘함\n8번은 차분함'); eq(await memos(), [[5, '발표를 잘함'], [8, '차분함']], '「5번은」이 1번·2번에게 가지 않음');
    await put('3, 5번 청소를 잘함'); eq(await memos(), [[3, '청소를 잘함'], [5, '청소를 잘함']]);
    await put('5번 성실함\n5번 발표를 잘함'); eq(await memos(), [[5, '성실함, 발표를 잘함']], '같은 번호 두 줄');
    await put('3번 5번 청소를 잘함\n7번 줄넘기 10번 성공'); eq(await memos(), [], '물을 때는 아직 넣지 않음');
    assert((await page.textContent('#hkBulkAsk')).includes('3·5번 청소를 잘함') && !(await page.textContent('#hkBulkAsk')).includes('줄넘기'), await page.textContent('#hkBulkAsk'));
    await page.click('#hkBulkBack'); assert((await page.inputValue('#hkBulkBox')).startsWith('3번 5번'), '고쳐 쓰기는 친 글 그대로');
    await page.click('#hkBulkOk'); await page.click('#hkBulkSplit'); await W(200); eq(await memos(), [[3, '청소를 잘함'], [5, '청소를 잘함'], [7, '줄넘기 10번 성공']]);
    await put('3번 5번 청소를 잘함'); await page.click('#hkBulkKeep'); await W(200); eq(await memos(), [[3, '5번 청소를 잘함']]);
    await put('9 성실\n12 배려'); assert((await toast()).includes('12번은 학급 명단에 없는 번호'), await toast());
  }],
  ['화면 오류 없음', async () => { const l = errors.filter(x => !/status of (?:500|401)/.test(x)); assert(!l.length, l.join(' | ')); }]
]);
await t.close();
