// 평가지 채점: 결번과 결석을 따로 (2026-12-10 선생님 요청 「결번과 결석생을 따로 입력하게 해주고 … 결석생은 비우고 다음 학생에게 제대로 넣게 해줘.
// 결번은 나이스에도 목록에 없으니 지금처럼」). 결석 번호는 평가지를 나눌 때 건너뛰고 그 자리를 「결석」(빈 칸)으로 남겨 나이스에 붙여넣을 때 칸을 비움,
// 결번(학급 명단의 예외 번호)은 지금처럼 나이스 목록에서 뺌. 글은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
await page.addInitScript(() => {
  if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true }));
  // Windows 앱 흉내: 나이스 차례로 붙여넣기에 넘기는 글을 받아 둠
  window.__inv = [];
  window.__TAURI__ = {
    core: { invoke: async (cmd, args) => { window.__inv.push({ cmd, args }); if (cmd === 'neis_arm') return { gen: window.__inv.filter(x => x.cmd === 'neis_arm').length, secs: 300 }; if (cmd === 'app_version') return '0.0.0'; if (cmd === 'check_update') return { available: false }; return null; } },
    event: { listen: async () => () => {} }
  };
});
await mockClaude(page, async ({ prompt }) => {
  if (prompt.startsWith('[문장 검토]')) return JSON.stringify({ items: [] });
  if (prompt.includes('수행평가를 채점하는')) return JSON.stringify({ score: 80, summary: '바르게 풀었음', evidence: ['풀이가 맞음'], strengths: '꼼꼼함', improve: '검산', unreadable: false });
  if (prompt.includes('채점 결과입니다')) return '[]';
  if (prompt.includes('교과학습발달상황')) return JSON.stringify([...prompt.matchAll(/^- (\d+)번 \(/gm)].map(m => ({ no: +m[1], text: `${m[1]}번 학생은 곱셈 과정을 차근차근 설명함.` })));
  return '[]';
});
const until = async (fn, ms = 20000) => { const end = Date.now() + ms; while (!(await fn())) { if (Date.now() > end) throw new Error('시간 초과'); await new Promise(r => setTimeout(r, 80)); } };
const rows = () => page.$$eval('#grResults [data-grrow]', els => els.map(e => e.querySelector('.badge').textContent.trim() + (e.classList.contains('skip') ? 's' : '')));
const lastArm = () => page.evaluate(() => { const a = window.__inv.filter(x => x.cmd === 'neis_arm').pop(); return a ? a.args.texts : null; });
const goTab = async tab => { await page.click('nav.app-side [data-menu-go="evaluate"]'); await page.evaluate(t => import('./core/shell.js').then(s => s.go('evaluate', t)), tab); };
const openFold = async key => { await page.waitForSelector(`[data-fold="${key}"]`); if (!(await page.$eval(`[data-fold="${key}"]`, d => d.open))) await page.click(`[data-fold="${key}"] > summary`); };
const setField = async (sel, v) => { await page.fill(sel, v); await page.dispatchEvent(sel, 'change'); await page.waitForTimeout(300); };
const sheets = n => Array.from({ length: n }, (_, i) => ({ name: `sheet-${i + 1}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${(i % 3) + 1}.png`)) }));
const upload = async n => {
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]);
  await fc.setFiles(sheets(n));
  await page.waitForFunction(n => document.querySelector('#grSetup').textContent.includes(`학생 ${n}명`), n);
  await page.waitForTimeout(600); // 작은 그림을 만든 뒤 다시 그리기까지
};
const fresh = async (cls = { count: 6, except: [] }) => {
  await page.goto(url, { timeout: 30000 }); await page.waitForTimeout(300);
  await page.evaluate(cls => {
    for (const k of Object.keys(localStorage)) if (/^ssam:(gr:|grs$|grset$|class$|neis)/.test(k)) localStorage.removeItem(k);
    localStorage.setItem('ssam:class', JSON.stringify(cls));
    localStorage.setItem('ssam:grset', JSON.stringify({ maskOn: false, mask: [] }));
  }, cls);
  await page.goto(url, { timeout: 30000 }); await page.waitForTimeout(500);
  await goTab('gr');
  await page.waitForSelector('#grDrop');
};

await page.goto(url); await page.waitForTimeout(400);

await run('fix1210-gr-absent', [
  ['결번·결석 칸이 따로: 결번(학급 명단의 예외 번호, 나이스에 없는 번호)과 결석 번호(평가지가 없는 학생)', async () => {
    await fresh();
    await openFold('gr-pages');
    const exLab = (await page.textContent('label[for="grExcept"]')).replace(/\s+/g, ' ');
    assert(exLab.includes('결번') && exLab.includes('나이스'), exLab);
    assert(await page.isVisible('#grAbsent'), '결석 번호 칸이 보이지 않음');
    const abLab = (await page.textContent('label[for="grAbsent"]')).replace(/\s+/g, ' ');
    assert(abLab.includes('결석') && abLab.includes('비워'), abLab);
  }],
  ['결석 번호(2)는 건너뛰고 나눔: 평가지 3장 → 1·3·4번, 2번은 「결석」 빈 자리', async () => {
    await upload(3);
    await setField('#grAbsent', '2');
    await page.waitForFunction(() => document.querySelector('#grSetup').textContent.includes('2번 결석'));
    const sum = (await page.textContent('#grSetup')).replace(/\s+/g, ' ');
    assert(sum.includes('학생 3명') && sum.includes('1~4번'), sum);
    await page.fill('#grTitle', '곱셈 서술형'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-gr="start"]');
    await page.waitForSelector('[data-gr="copyAll"]:not([disabled])', { timeout: 20000 });
    assert(JSON.stringify(await rows()) === '["1","2s","3","4"]', JSON.stringify(await rows()));
    const r2 = (await page.textContent('#grResults [data-grrow]:nth-child(2)')).replace(/\s+/g, ' ');
    assert(r2.includes('결석') && !r2.includes('채점 안 함'), r2);
  }],
  ['[전체복사](Windows 앱): 결석생 칸은 비우고 다음 학생 평어는 제 칸에', async () => {
    await page.click('[data-gr="copyAll"]');
    await page.waitForSelector('#neisPanel .neis-steps');
    await until(async () => !!(await lastArm()), 3000);
    const texts = await lastArm(), panel = (await page.textContent('#neisPanel')).replace(/\s+/g, ' ');
    await page.click('#neisPanel [data-neis="close"]');
    assert(JSON.stringify(texts) === JSON.stringify(['1번 학생은 곱셈 과정을 차근차근 설명함.', '', '3번 학생은 곱셈 과정을 차근차근 설명함.', '4번 학생은 곱셈 과정을 차근차근 설명함.']), JSON.stringify(texts));
    assert(panel.includes('1번부터 4번까지 4명') && panel.includes('2번') && panel.includes('비워'), panel);
  }],
  ['결번(5)은 지금처럼 나이스 목록에서 뺌, 결석(2)은 빈 칸: 평가지 4장 → 1·3·4·6번', async () => {
    await fresh({ count: 6, except: [5] });
    await upload(4);
    await setField('#grAbsent', '2');
    await page.fill('#grTitle', '곱셈 서술형'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-gr="start"]');
    await page.waitForSelector('[data-gr="copyAll"]:not([disabled])', { timeout: 20000 });
    assert(JSON.stringify(await rows()) === '["1","2s","3","4","6"]', JSON.stringify(await rows()));
    await page.click('[data-gr="copyAll"]');
    await until(async () => !!(await lastArm()), 3000);
    const texts = await lastArm();
    await page.click('#neisPanel [data-neis="close"]');
    assert(JSON.stringify(texts.map(x => x.slice(0, 2))) === JSON.stringify(['1번', '', '3번', '4번', '6번']), JSON.stringify(texts));
  }],
  ['첫 번호 결석(1): 평가지 2장 → 2·3번, 1번은 「결석」 빈 자리로 목록 맨 앞', async () => {
    await fresh();
    await upload(2);
    await setField('#grAbsent', '1');
    await page.fill('#grTitle', '곱셈 서술형'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-gr="start"]');
    await page.waitForSelector('[data-gr="copyAll"]:not([disabled])', { timeout: 20000 });
    assert(JSON.stringify(await rows()) === '["1s","2","3"]', JSON.stringify(await rows()));
    await page.click('[data-gr="copyAll"]');
    await until(async () => (await lastArm() || []).length === 3, 3000);
    const steps = (await page.textContent('#neisPanel .neis-steps')).replace(/\s+/g, ' ');
    await page.click('#neisPanel [data-neis="close"]');
    assert(JSON.stringify((await lastArm()).map(x => x.slice(0, 2))) === JSON.stringify(['', '2번', '3번']), JSON.stringify(await lastArm()));
    assert(steps.includes('1번 학생'), steps);
  }],
  ['결석 번호를 지우면 다시 차례로(1·2번), 결석 자리도 사라짐', async () => {
    await fresh();
    await upload(2);
    await setField('#grAbsent', '1');
    const s1 = (await page.textContent('#grSetup')).replace(/\s+/g, ' ');
    assert(s1.includes('학생 2명 (1~3번, 1번 결석)'), s1);
    await setField('#grAbsent', '');
    const sum = ((await page.textContent('#grSetup')).replace(/\s+/g, ' ').match(/학생 \d+명 \([^)]*\)/) || [])[0];
    assert(sum === '학생 2명 (1~2번)', sum);
  }],
  ['결석 번호는 그 채점에만: 기록을 다시 열면 그대로, [새 채점]이면 비움 · 결번 칸(학급 명단)은 그대로', async () => {
    await fresh({ count: 6, except: [5] });
    await upload(2);
    await setField('#grAbsent', '1');
    await page.fill('#grTitle', '곱셈 서술형'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-gr="start"]');
    await page.waitForSelector('[data-gr="copyAll"]:not([disabled])', { timeout: 20000 });
    await page.waitForTimeout(900);
    const id = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:grs'))[0]);
    const g = await page.evaluate(id => JSON.parse(localStorage.getItem('ssam:gr:' + id)), id);
    assert(JSON.stringify(g.settings.absent) === '[1]', JSON.stringify(g.settings));
    await page.goto(url, { timeout: 30000 }); await page.waitForTimeout(500);
    await goTab('gr');
    assert(await page.inputValue('#grAbsent') === '', '새로 연 채점에 지난 결석 번호가 남음');
    await page.click(`[data-grhist="${id}"]`);
    await page.waitForSelector('[data-gr="copyAll"]');
    assert(await page.inputValue('#grAbsent') === '1', '기록의 결석 번호');
    assert(JSON.stringify(await rows()) === '["1s","2","3"]', JSON.stringify(await rows()));
    await page.click('[data-gr="new"]');
    await page.waitForTimeout(300);
    await openFold('gr-pages');
    assert(await page.inputValue('#grAbsent') === '' && await page.inputValue('#grExcept') === '5', [await page.inputValue('#grAbsent'), await page.inputValue('#grExcept')].join('|'));
  }],
  ['결석 번호에 결번을 적으면 결번으로 둠(두 번 빼지 않음)', async () => {
    await fresh({ count: 6, except: [5] });
    await upload(3);
    await setField('#grAbsent', '2, 5');
    assert(await page.inputValue('#grAbsent') === '2', await page.inputValue('#grAbsent'));
    const sum = (await page.textContent('#grSetup')).replace(/\s+/g, ' ');
    assert(sum.includes('1~4번') && sum.includes('2번 결석'), sum);
  }],
  ['페이지 오류 없음', async () => { assert(errors.length === 0, errors.join(' | ')); }]
]);
await t.close();
