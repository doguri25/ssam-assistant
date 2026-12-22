// 전담 모드 버그 고침(2026-12-22 「모든 곳에서 버그를 찾아줘」): 반 고치기·결석·쪽 수·다시 쓰기·붙여넣는 중·우리 반 번호. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open({ height: 1000 });
const { page, url, errors } = t;
await page.addInitScript(() => { if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true })); });
// 화면만으로는 안 보이는 상태(번호·쪽·결석)를 보려고 시험에서만 evaluate.js 안쪽을 들여다볼 창을 냄
await page.route('**/menus/evaluate/evaluate.js*', async r => { const x = await r.fetch(), b = await x.text(), i = b.lastIndexOf('})'); await r.fulfill({ response: x, body: b.slice(0, i) + ';window.__ev = c => eval(c);\n' + b.slice(i) }); });
let seq = 0; const prompts = [];
await mockClaude(page, async ({ prompt }) => {
  if (prompt.includes('교과학습발달상황')) { prompts.push(prompt); return JSON.stringify([...prompt.matchAll(/^- (\d+)번/gm)].map(m => { const k = ++seq; return { no: +m[1], text: `${'가나다라마바사아자차카타파하'[k % 14]}${k}째 방법으로 물음에 ${['길게', '짧게', '크게'][k % 3]} 대답하며 ${k * 7}가지 낱말을 씀.` }; })); }
  if (prompt.includes('수행평가를 채점하는')) return JSON.stringify({ score: 80, summary: '물음에 맞게 대답함', evidence: ['대답이 맞음'], strengths: '또렷함', improve: '속도', unreadable: false });
  return '[]';
});
const sheet = f => readFileSync(join(FIXTURES, `sheet-${f}.png`));
const png = (name, k) => ({ name, mimeType: 'image/png', buffer: sheet(k % 3 + 1) });
const G = fn => page.evaluate(c => window.__ev(c), `(${fn})()`);
const upload = async files => { const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]); await fc.setFiles(files); };
const goBan = async (i) => { await page.click(`.jd-ban[data-i="${i}"]`); await page.waitForFunction(i => window.__ev('JD.set.cur') === i, i); await page.waitForTimeout(80); };
const toast = () => page.evaluate(() => [...document.querySelectorAll('.toast,#toast,[class*=toast]')].map(x => x.textContent).join(' '));
const idle = () => page.waitForFunction(() => window.__ev('!grBusy() && !GR.loading'), null, { timeout: 30000 });
const paste = async s => { await page.click('[data-jd="paste"]'); await page.fill('#jdPaste', s); await page.click('#jdPut'); await page.waitForTimeout(250); };
const bans = async s => { await page.click('[data-jd="edit"]'); await page.fill('#jdLines', s); await page.click('#jdSave'); await page.waitForTimeout(300); };
const nos = () => G(() => grNeisList().map(s => s.no).join());

await page.goto(url); await page.waitForTimeout(400);
await page.evaluate(() => { localStorage.setItem('ssam:class', JSON.stringify({ count: 8, except: [] })); localStorage.setItem('ssam:grset', JSON.stringify({ maskOn: false, mask: [] })); });
await page.goto(url); await page.waitForTimeout(500);
await page.click('nav.app-side [data-menu-go="evaluate"]'); await page.evaluate(() => import('./core/shell.js').then(s => s.go('evaluate', 'gr'))); await page.waitForSelector('#grDrop');

await run('fix1222-subject-bugs', [
  ['반 고치기: 열지 않은 반의 결번·학생 수도 나이스 차례와 교과 평어에 바로 맞음', async () => {
    await page.click('[data-jd="many"]'); await bans('3-1 6\n3-2 6 결번 3\n3-3 6');
    await paste(['반\t번호\t수준', ...[1, 2, 4, 5, 6].map(n => `3-2\t${n}\t상`), ...[1, 2, 3].map(n => `3-1\t${n}\t중`)].join('\n'));
    await goBan(1); assert(await nos() === '1,2,4,5,6', '결번 3을 뺀 차례: ' + await nos());
    await goBan(0); await bans('3-1 6\n3-2 7 결번 5\n3-3 6');
    const rec = await G(() => { const b = JSON.parse(localStorage.getItem('ssam:gr:' + JD.set.classes[1].gid)); return { e: b.settings.except.join(), n: b.jd.count }; });
    assert(rec.e === '5' && rec.n === 7, '열지 않은 반 기록의 명단: ' + JSON.stringify(rec));
    await goBan(1); assert(await nos() === '1,2,3,4,6,7', '새 명단 차례(3번 빈 칸): ' + await nos());
    assert(await G(() => GR.students.find(s => s.no === 4).level) === 'high', '수준은 번호 그대로');
  }],
  ['결석만 넣은 반도 저장됨', async () => {
    await goBan(0); await paste('3-3\t2\t결석'); await goBan(2);
    assert(await G(() => GR.settings.absent.join()) === '2', '결석 번호가 남음: ' + await G(() => GR.settings.absent.join()));
  }],
  ['학생당 쪽 수를 바꿔도 수준만 넣은 반은 그대로', async () => {
    await goBan(0); const n = await G(() => GR.students.filter(s => s.level).length);
    const per = v => page.evaluate(v => { const e = document.getElementById('grPer'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    await per('2'); await page.waitForTimeout(200);
    assert(n === 3 && await G(() => GR.students.filter(s => s.level).length) === 3, '수준 3명 그대로');
    await per('1'); await page.waitForTimeout(200);
  }],
  ['평가지를 올린 반에 결석을 넣으면 평가지 번호가 다시 매겨지고 사라지지 않음', async () => {
    await goBan(2); await G(() => { GR.settings.absent = []; });
    await upload([0, 1, 2, 3, 4].map(k => png(`3-3_${k + 1}.png`, k))); await page.waitForTimeout(400); await idle();
    await paste('3-3\t2\t결석');
    const r = await G(() => ({ s: GR.students.filter(s => s.pages.length).map(s => s.no + ':' + s.pages[0]).join(), all: grNeisList().map(s => s.no).join() }));
    assert(r.s === '1:0,3:1,4:2,5:3,6:4', '2번을 건너뛰고 5장 그대로: ' + JSON.stringify(r)); assert(r.all === '1,2,3,4,5,6', r.all);
  }],
  ['평가지를 읽는 동안 다른 반을 눌러도 그 평가지는 처음 반에', async () => {
    await goBan(0); await G(() => { window.__h = window.__h || jdPutFiles; });
    await upload([png('scan1.png', 0), png('scan2.png', 1)]);
    // 결과가 있는 반이면 물음 → 새로 넣기
    const yes = page.locator('.sheet .btn.primary, dialog .btn.primary, .modal .btn.primary').last(); if (await yes.isVisible().catch(() => false)) await yes.click();
    await page.evaluate(() => { const b = document.querySelector('.jd-ban[data-i="1"]'); if (b && !b.disabled) b.click(); });
    await page.waitForTimeout(500); await idle();
    assert(await G(() => (JD.set.cur === 1 ? GR.pages.length : (JD.mem.get(JD.set.classes[1].gid) || { pages: [] }).pages.length)) === 0, '3-2에는 평가지가 없음');
  }],
  ['AI가 채점한 학생에 적은 메모는 이름을 가려 보냄', async () => {
    await goBan(1); await G(() => { const s = GR.students.find(x => x.no === 1); delete s.given; s.score = s.score0 = 85; s.summary = 'AI 요약'; s.text = ''; });
    await page.click('[data-jd="pick"]').catch(() => {}); 
    if (!(await page.locator('#jdPick').count())) await G(() => SSAM.jd.openPick({ c: jdClass(), students: GR.students, absent: GR.settings.absent, onPut: jdPutLevels }));
    await page.fill('#jdPick li[data-no="1"] input', '한가람과 역할을 나눔'); 
    await page.fill('#jdPick li[data-no="3"] input', '메모만 적음'); await page.click('#jdPickOk'); await page.waitForTimeout(150);
    assert(await page.locator('#jdPick').count() === 1, '3번은 수준이 없어 저장하지 않고 알림');
    await page.click('#jdPick li[data-no="3"] [data-lv="mid"]'); await page.click('#jdPickOk'); await page.waitForTimeout(250);
    assert(await G(() => GR.students.find(x => x.no === 1).memo) === 1, '메모 표시');
    const w = await G(() => grEvList(GR.students.find(x => x.no === 1)).map(x => x.ai).join('\n'));
    assert(w.includes('역할을 나눔') && !w.includes('한가람'), '이름을 가림: ' + w);
    assert(await G(async () => { await GRStore.write(); return JSON.parse(localStorage.getItem('ssam:gr:' + GR.id)).students.find(x => x.no === 1).memo; }) === 1, '저장에도 표시');
  }],
  ['과목을 나중에 적어도 모든 반 기록의 이름이 같음', async () => {
    await G(async () => { GR.subject = '영어'; JD.set.subject = '영어'; jdSave(); await GRStore.write(); });
    const s = await G(() => JD.set.classes.map(c => { const b = JSON.parse(localStorage.getItem('ssam:gr:' + c.gid) || 'null'); return b ? b.subject : '-'; }).join());
    assert(!/전담 과목/.test(s) && s.split(',').filter(x => x === '영어').length >= 1 && s.split(',').every(x => x === '영어' || x === '-'), s);
  }],
  ['쓰는 중에는 지난 기록을 열지 않아 반이 묶음에서 떨어지지 않음', async () => {
    const r = await G(async () => { const gid = JD.set.classes[0].gid, id = GR.id; JD.run = { at: 1, n: 2 }; await grOpenHistory(gid); JD.run = null; const b = JSON.parse(localStorage.getItem('ssam:gr:' + JD.set.classes[1].gid)); return { on: JD.on, same: GR.id === id, jd: !!(b && b.jd) }; });
    assert(r.on && r.same && r.jd, JSON.stringify(r));
  }],
  ['나이스에 붙여넣는 중에는 수준·반 단추가 물러남', async () => {
    const before = await G(() => JD.set.cur);
    const r = await G(async () => { const s = NEIS.state, src = NEIS.src; NEIS.src = GR_NEIS_SRC; NEIS.state = 'running'; const ok = neisIsGr(); document.querySelector('[data-jd="one"]').disabled = false; document.querySelector('[data-jd="one"]').click(); await new Promise(z => setTimeout(z, 150)); const on = JD.on, n = await jdPutLevels([{ ban: '3-1', no: 1, level: 'top', score: null, memo: '' }]); NEIS.state = s; NEIS.src = src; return { ok, on, n }; });
    assert(r.ok, '붙여넣는 중으로 봄'); assert(r.on, '전담 그대로'); assert(r.n === 0 || before === 0, '넣지 못했으면 0명: ' + JSON.stringify(r));
  }],
  ['대명사 고치기가 전담 기록을 옛 사본으로 덮지 않음(지금 저장된 것에 그 글만)', async () => {
    const src = readFileSync(new URL('../../web/menus/evaluate/evaluate.js', import.meta.url), 'utf8');
    assert(/const now = Store\.lsGet\('ssam:gr:' \+ h\.id, null\)/.test(src), '다시 읽어 고침');
  }],
  ['전담에 다녀오는 동안 학급 예외 번호를 고치면 우리 반 평가지 번호도 맞춤', async () => {
    await page.click('[data-jd="one"]'); await page.waitForTimeout(250); await G(() => { if (GR.id || GR.students.length) grNew(false); renderGR(); });
    await upload([0, 1, 2].map(k => png(`p${k}.png`, k))); await page.waitForTimeout(400); await idle();
    await page.click('[data-jd="many"]'); await page.waitForTimeout(250);
    await G(() => { CLASS.except = [2]; onClassChange(); }); await page.click('[data-jd="one"]'); await page.waitForTimeout(250);
    assert(await G(() => GR.students.filter(s => s.pages.length).map(s => s.no).join()) === '1,3,4', '2번을 건너뜀: ' + await G(() => GR.students.map(s => s.no).join()));
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join('\n')); }]
]);
await t.close();
