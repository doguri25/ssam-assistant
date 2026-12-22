// 여덟 번째 버그 찾기(2026-12-22) — 평가: 전담 모드 쪽 수·멈춘 반·결석 번호·한꺼번에 넣기, 채점 실패 뒤 더 올리기, 채점에서 빼기, 행특 후보. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';
import { zipStore } from '../../web/core/zip.js';

const t = await open({ height: 1000 });
const { page, ctx, url, errors } = t;
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url.replace(/\/$/, '') });
await page.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });
// 화면만으로는 안 보이는 상태(학생마다 붙은 쪽·저장할 것)를 보려고 시험에서만 evaluate.js 안쪽을 들여다볼 창을 냄
await page.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });

let seq = 0, holdCal = false, holdHk = false, fail = false;
const W = ms => page.waitForTimeout(ms), until = async on => { while (on()) await new Promise(r => setTimeout(r, 50)); };
await mockClaude(page, async ({ prompt }) => {
  if (fail) return { status: 401, text: '' };
  if (prompt.includes('점수를 일관되게')) { await until(() => holdCal); return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \| (\d+)점/gm)].map(m => ({ no: +m[1], score: +m[2] }))); }
  if (prompt.includes('행동특성')) { await until(() => holdHk); return JSON.stringify([1, 2, 3].map(k => ({ text: `새로 쓴 ${k}번 글로 맡은 일을 끝까지 해내고 친구의 이야기를 귀 기울여 들으며 모둠을 도움. ${k}번째로 책을 읽음.` }))); }
  if (prompt.includes('교과학습발달상황')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번/gm)].map(m => { const k = ++seq; return { no: +m[1], text: `${'가나다라마바사아자차카타파하'[k % 14]}${k}째 방법으로 물음에 ${['길게', '짧게', '크게'][k % 3]} 대답하며 ${k * 7}가지 낱말을 씀.` }; }));
  if (prompt.includes('수행평가를 채점하는')) return JSON.stringify({ score: 60 + (seq++ % 30), summary: '물음에 맞게 대답함', evidence: ['대답이 맞음'], strengths: '또렷함', improve: '속도', unreadable: false });
  return '[]';
});

const png = (name, k) => ({ name, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${k % 3 + 1}.png`)) });
const G = fn => page.evaluate(c => window.__ev(c), `(${fn})()`), eq = (a, b, m = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${m} ${JSON.stringify(a)}`);
const idle = () => page.waitForFunction(() => window.__ev('!grBusy() && !GR.loading'), null, { timeout: 30000 });
const go = tab => page.evaluate(x => import('./core/shell.js').then(s => s.go('evaluate', x)), tab);
const upload = async files => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]); await fc.setFiles(files); await W(500); await idle(); };
const goBan = async i => { await page.click(`.jd-ban[data-i="${i}"]`); await page.waitForFunction(i => window.__ev('JD.set.cur') === i, i); await W(80); };
const change = (id, v) => page.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
const toast = () => page.evaluate(() => [...document.querySelectorAll('.toast,#toast,[class*=toast]')].map(x => x.textContent).join(' '));
const paste = async s => { await page.click('[data-jd="paste"]'); await page.fill('#jdPaste', s); await page.click('#jdPut'); await W(250); };
const start = async (keep = {}) => {
  await page.goto(url); await page.evaluate(k => { localStorage.clear(); const L = (a, b) => localStorage.setItem(a, JSON.stringify(b)); L('ssam:mig:pron', 1); L('ssam:class', { count: 8, except: [] }); L('ssam:grset', { maskOn: false, mask: [] }); for (const [a, b] of Object.entries(k)) L(a, b); }, keep);
  await page.goto(url); await W(500); await go('gr'); await page.waitForSelector('#grDrop');
};
const many = async lines => { await start(); await page.click('[data-jd="many"]'); await page.click('[data-jd="edit"]'); await page.fill('#jdLines', lines); await page.click('#jdSave'); await W(300); await page.fill('#grTitle', '영어 말하기'); };
const three = b => [1, 2, 3].map(k => png(`${b}_${k}.png`, k));
const LV4 = '반\t번호\t수준\n3-1\t1\t상\n3-1\t2\t상\n3-1\t3\t중\n3-1\t4\t하';
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const xlsx = sheets => Buffer.from(zipStore([
  { name: 'xl/workbook.xml', data: `<workbook ${NS}><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>` },
  { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="r${i + 1}" Target="worksheets/s${i + 1}.xml"/>`).join('')}</Relationships>` },
  ...sheets.map(([, rows], i) => ({ name: `xl/worksheets/s${i + 1}.xml`, data: `<worksheet ${NS}><sheetData>${rows.map(r => `<row>${r.map(c => `<c t="inlineStr"><is><t>${c}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>` }))
]));

await run('fix1223-eval', [
  ['학생당 쪽 수를 바꾸면 평가지를 올려 둔 다른 반도 다시 나눔(결석 번호는 그대로)', async () => {
    await many('3-1 3\n3-2 4'); await goBan(1); await change('grAbsent', '2');
    await upload(['3-1', '3-2'].flatMap(b => [1, 2, 3, 4, 5, 6].map(k => png(`${b}_${k}.png`, k))));
    await goBan(0); await change('grPer', '2'); await W(150);
    const st = () => G(() => JD.set.classes.map(c => jdRec(c).students.map(s => s.no + '[' + s.pages.join('') + ']').join(' ')));
    eq(await st(), ['1[01] 2[23] 3[45]', '1[01] 2[] 3[23] 4[45]']);
    await goBan(1); eq(await st(), ['1[01] 2[23] 3[45]', '1[01] 2[] 3[23] 4[45]'], '반을 열어도');
    assert(await G(() => JD.set.classes.every(c => !jdMismatch(c))), '명단과 맞는데 다르다고 알림');
  }],
  ['점수를 맞추는 중에 멈춘 반도 [모든 반 평어 쓰기]가 이어서 씀', async () => {
    await many('3-1 3\n3-2 3'); await upload([...three('3-1'), ...three('3-2')]);
    holdCal = true; await page.click('[data-jd="runAll"]'); await page.waitForFunction(() => window.__ev('GR.phase') === 'ranking', null, { timeout: 20000 });
    await page.click('[data-jd="stop"]'); holdCal = false; await W(600); await idle();
    assert(await G(() => GR.students.every(s => s.status === 'done' && !s.level)), '점수만 있는 상태가 아님');
    const label = await page.textContent('[data-jd="runAll"]'); assert(/2개 반 · 6명/.test(label), label);
    await page.click('[data-jd="runAll"]'); await W(400); await idle(); await W(500);
    eq(await G(() => JD.set.classes.map(c => jdRec(c).students.filter(s => s.level && s.text).length)), [3, 3]);
    assert(/2개 반 6명/.test(await toast()), await toast());
  }],
  ['한꺼번에 넣기: 결석 번호만 적은 반의 결석과 모든 반이 쓰는 제목·기준을 지우지 않음', async () => {
    await many('3-1 4\n3-2 4'); await page.fill('#grCrit', '또렷하면 상'); await goBan(1); await change('grAbsent', '2'); await W(100);
    const r = await G(() => { const pg = n => ({ name: n, url: 'x' + n, w: 10, h: 10 }); grPutBundle({ pages: ['a', 'b', 'c'].map(pg), roles: ['student', 'student', 'student'], doc: { teacher: '1번 정답 456', student: '' } }); return { t: GR.title, c: GR.criteria, d: GR.critDocs.length, s: GR.students.map(s => s.no + (s.skip ? 'x' : '')).join() }; });
    eq(r, { t: '영어 말하기', c: '또렷하면 상', d: 1, s: '1,2x,3,4' });
  }],
  ['이미 평어가 있는 번호를 결석 번호에 적으면 비운다고 하지 않고 알림', async () => {
    await many('3-1 5\n3-2 4'); await paste(LV4); await page.click('[data-jd="runAll"]'); await W(500); await idle();
    await change('grAbsent', '3, 5'); await W(150);
    const s = await toast(); assert(/5번은 결석으로 나이스 칸을 비워/.test(s) && /3번은 이미/.test(s), s);
    assert(await page.inputValue('#grAbsent') === '5', await page.inputValue('#grAbsent'));
    eq(await G(() => ({ ab: GR.settings.absent, t: !!GR.students.find(x => x.no === 3).text, p: JM().progress(JD.set.classes, JD.set.classes.map(jdRec)).classes[0].absent })), { ab: [5], t: true, p: 1 });
  }],
  ['채점에서 뺀 학생은 새로 열어도 빠져 있음', async () => {
    await many('3-1 4\n3-2 4'); await paste(LV4); await W(900);
    await page.locator('[data-grskip]').nth(1).click(); await W(900); await page.reload(); await W(900); await go('gr'); await W(300);
    eq(await G(() => GR.students.map(s => s.no + (s.skip ? 'x' : '')).join()), '1,2x,3,4');
  }],
  ['하나도 채점하지 못한 뒤 평가지를 더 올리면 앞 평가지에 이어서 더함', async () => {
    await start(); await page.fill('#grTitle', '수학'); await upload(three('a'));
    fail = true; await page.click('[data-gr="start"]'); await W(1200); await idle(); fail = false; errors.length = 0; // 일부러 낸 401
    await upload([4, 5].map(k => png(`a${k}.png`, k)));
    eq(await G(() => [GR.pages.length, GR.students.map(s => s.no).join()]), [5, '1,2,3,4,5']);
    // 결과가 있는 채점 뒤에는 예전처럼 새 채점
    await page.click('[data-gr="start"]'); await W(500); await idle(); await upload(three('b')); eq(await G(() => GR.pages.length), 3, '새 채점');
  }],
  ['반마다 시트를 나눈 엑셀은 시트 이름의 반으로', async () => {
    await many('3-1 4\n3-2 4'); await goBan(1); await page.click('[data-jd="paste"]');
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#jdFile')]);
    await fc.setFiles({ name: '영어.xlsx', mimeType: 'application/octet-stream', buffer: xlsx([['3-1', [['번호', '수준'], ['1', '상'], ['2', '중']]], ['3-2', [['번호', '수준'], ['1', '하']]]]) });
    await page.waitForSelector('#jdPreview table'); await page.click('#jdPut'); await W(300);
    eq(await G(() => JD.set.classes.map(c => jdRec(c).students.filter(s => s.level).map(s => s.no + s.level).join())), ['1high,2mid', '1low']);
  }],
  ['행특: 쓰는 동안 후보를 고쳐 후보가 늘어도 고른 새 글이 저장됨', async () => {
    const C = k => `${'가나다'[k]}번째 후보로 맡은 역할을 끝까지 책임 있게 해내며 친구를 잘 도와주는 모습을 보임. 청소도 잘함.`;
    await start({ 'ssam:hk': { settings: { unit: 'char', min: 40, max: 400, variants: 3, ending: 'eum', grade: 4 }, students: [{ id: 'a1', no: 1, label: '', memo: '책임감이 강함', done: 0, results: [0, 1, 2].map(k => ({ t: C(k), d: 0 })) }] } });
    await go('hk'); await page.click('[data-hkstu="a1"]'); holdHk = true; await page.click('[data-hk="gen"]'); await W(200);
    await page.click('[data-hkr="edit"][data-i="0"]'); await page.fill('[data-edit="0"]', C(0) + ' 고친 글임.'); await page.click('[data-hkr="edit"][data-i="0"]');
    holdHk = false; await page.waitForFunction(() => !window.__ev('HK.running.size')); await W(200);
    await page.click('[data-hkcand="5"]'); await page.click('[data-pick="5"]'); await W(900);
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:hk')).students.find(x => x.id === 'a1'));
    eq([s.results.length, s.results.filter(r => r.d).map(r => r.t.slice(0, 7)), s.done], [6, ['새로 쓴 3번'], 1]);
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join('\n')); }]
]);
await t.close();
