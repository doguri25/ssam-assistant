// 평가지 채점 전담 모드 (2026-12-22 선생님 요청 「수행평가에 전담교사모드를 만들어서 한 과목을 200명 넘게 평어를 작성할 수 있게 해줘.」):
// 8개 반 224명을 한 묶음으로 — 반 넣기, 엑셀에서 수준 붙여 넣기, 모든 반 평어(반 사이 겹치지 않게), 반마다 나이스, 평가지 스캔, 다시 열기. 글·이름은 모두 지어낸 것
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, mockClaude, FIXTURES } from './helpers.mjs';
import { tooClose } from '../../web/menus/evaluate/subject-model.js';

const t = await open({ height: 1000 });
const { page, url, errors } = t;
await page.addInitScript(() => {
  if (!localStorage.getItem('ssam:engine')) localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true }));
  window.__inv = [];
  window.__TAURI__ = {
    core: { invoke: async (cmd, args) => { window.__inv.push({ cmd, args }); if (cmd === 'neis_arm') return { gen: window.__inv.filter(x => x.cmd === 'neis_arm').length, secs: 300 }; if (cmd === 'app_version') return '0.0.0'; if (cmd === 'check_update') return null; if (cmd === 'save_download') return 'C:\\다운로드\\' + args.name; return null; } },
    event: { listen: async () => () => {} }
  };
});
// 가짜 AI: 낱말을 바꿔 늘 다른 문장, 처음 몇 번은 일부러 같은 문장(반 사이 겹침)
const A = ['알맞은 억양으로', '또박또박 큰 소리로', '짝과 눈을 맞추며', '몸짓을 곁들여', '그림 카드를 보고', '노래 가락에 맞추어', '상황을 떠올리며', '천천히 생각하면서', '새로 배운 낱말을 넣어', '묻는 말을 귀담아듣고', '스스로 고쳐 가며', '모둠 친구들 앞에서', '차례를 지키면서', '칠판에 적힌 문장을 보며', '친구의 발음을 견주어 보고', '짧은 만화를 바탕으로', '주사위 놀이를 하면서', '손뼉으로 강세를 살려', '모르는 말을 되물으며', '학습지 없이 외워서', '두 사람씩 역할을 나누어', '상대의 표정을 살피며', '예시 대화를 바꾸어'];
const B = ['좋아하는 음식을 묻고 답하며', '하루 일과를 영어로 말하며', '물건의 값을 묻는 대화를 이어 가며', '길을 알려 주는 표현을 쓰며', '날씨에 어울리는 옷차림을 설명하며', '가족을 소개하는 문장을 만들며', '할 수 있는 일을 자신 있게 말하며', '시각을 묻는 말에 바르게 대답하며', '전화로 약속을 정하는 역할놀이를 하며', '동물의 생김새를 짧게 표현하며', '주말 계획을 친구와 나누며'];
const C = ['발표를 즐김', '낱말 뜻을 정확히 앎', '끝까지 참여함', '표현이 자연스러움', '듣기 활동에 집중함', '문장 순서를 지킴', '배운 말을 생활에서 써 봄'];
let seq = 0, writes = 0, grades = 0; const prompts = [];
let mode = ''; // same: 처음 답은 늘 같은 문장을 섞음, stuck: 다시 쓰라고 해도 같은 문장, limit: 넷째부터 키 오류
await mockClaude(page, async ({ prompt, images }) => {
  if (prompt.startsWith('[문장 검토]')) return JSON.stringify({ items: [] });
  if (prompt.includes('수행평가를 채점하는')) { grades++; prompts.push(prompt); return JSON.stringify({ score: 95 - (grades * 7) % 60, summary: '물음에 맞게 대답함', evidence: ['대답이 맞음'], strengths: '또렷함', improve: '속도', unreadable: false }); }
  if (prompt.includes('채점 결과입니다')) return '[]';
  if (prompt.includes('교과학습발달상황')) {
    prompts.push(prompt); writes++;
    if (mode === 'limit' && writes > 3) return { status: 401, text: '' };
    const nos = [...prompt.matchAll(/^- (\d+)번/gm)].map(m => +m[1]);
    return JSON.stringify(nos.map((no, i) => { const k = (mode === 'same' && i === 0 && writes % 5 === 1) || (mode === 'stuck' && i === 0) ? 0 : ++seq; return { no, text: `${A[k % 23]} ${B[k % 11]} ${C[k % 7]}.` }; }));
  }
  return '[]';
});
const goTab = async tab => { await page.click('nav.app-side [data-menu-go="evaluate"]'); await page.evaluate(t => import('./core/shell.js').then(s => s.go('evaluate', t)), tab); };
const txt = async sel => ((await page.textContent(sel)) || '').replace(/\s+/g, ' ').trim();
const sheet = f => readFileSync(join(FIXTURES, `sheet-${f}.png`));
const setField = async (sel, v) => { await page.fill(sel, v); await page.dispatchEvent(sel, 'change'); await page.waitForTimeout(250); };
const lastArm = () => page.evaluate(() => { const a = window.__inv.filter(x => x.cmd === 'neis_arm').pop(); return a ? a.args.texts : null; });
const jdSet = () => page.evaluate(() => { const id = JSON.parse(localStorage.getItem('ssam:jds') || '[]')[0]; return id ? JSON.parse(localStorage.getItem('ssam:jd:' + id)) : null; });
const recs = () => page.evaluate(() => { const id = JSON.parse(localStorage.getItem('ssam:jds'))[0], b = JSON.parse(localStorage.getItem('ssam:jd:' + id)); return b.classes.map(c => ({ ban: c.ban, rec: JSON.parse(localStorage.getItem('ssam:gr:' + c.gid) || 'null') })); });
// 가짜 AI는 금방 끝나서 「하고 있어요」가 보이기를 기다리지 않고, 누른 뒤 멈출 때까지만 기다림
const go = async a => { await page.click(`[data-jd="${a}"]`); await page.waitForTimeout(250); await allDone(); await page.waitForTimeout(150); };
const allDone = () => page.waitForFunction(() => !document.querySelector('.jd-run'), null, { timeout: 60000 });
const ban = async l => { await page.click(`.jd-ban:has(b:text-is("${l}"))`); await page.waitForFunction(l => (document.querySelector('.jd-ban[aria-pressed="true"] b') || {}).textContent === l, l); await page.waitForTimeout(120); };
const LV = ['최상', '상', '중', '하'];
const BANS = [1, 2, 3, 4].flatMap(n => [`3-${n}`, `4-${n}`]).sort();

await page.goto(url); await page.waitForTimeout(400);
await page.evaluate(() => {
  localStorage.setItem('ssam:class', JSON.stringify({ count: 23, except: [4] }));
  localStorage.setItem('ssam:grset', JSON.stringify({ maskOn: false, mask: [] }));
});
await page.goto(url); await page.waitForTimeout(500);
await goTab('gr'); await page.waitForSelector('#grDrop');

await run('fix1222-subject', [
  ['처음은 [우리 반] 그대로, [전담 · 여러 반]을 누르면 반 넣기부터', async () => {
    assert(await page.getAttribute('[data-jd="one"]', 'aria-pressed') === 'true', '처음은 우리 반');
    await page.fill('#grTitle', '우리 반 수학'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-jd="many"]');
    await page.waitForSelector('.jd-none');
    assert(!(await page.isVisible('#grDrop')), '반이 없는데 평가지 올리기가 보임');
    assert((await txt('#grResults')).includes('가르치는 반을 먼저 넣어'), await txt('#grResults'));
  }],
  ['반 넣기: 학년·반 수·학생 수로 줄을 만들고, 줄을 고쳐 결번을 넣음 → 8개 반 224명', async () => {
    await page.click('.jd-none [data-jd="edit"]');
    await page.waitForSelector('#jdLines');
    await page.selectOption('#jdG', '3'); await page.fill('#jdB', '4'); await page.fill('#jdN', '28'); await page.click('#jdAdd');
    await page.selectOption('#jdG', '4'); await page.click('#jdAdd');
    assert((await txt('#jdSum')).includes('8개 반 · 224명'), await txt('#jdSum'));
    // 4-2반은 학생 29명에 결번 7
    const v = await page.inputValue('#jdLines');
    await page.fill('#jdLines', v.replace('4-2 28', '4-2 29 결번 7') + '\n이상한 줄');
    assert(await page.isDisabled('#jdSave') && (await txt('#jdSum')).includes('이상한 줄'), await txt('#jdSum'));
    await page.fill('#jdLines', v.replace('4-2 28', '4-2 29 결번 7'));
    await page.click('#jdSave');
    await page.waitForSelector('.jd-bans');
    assert((await txt('.jd-top')).includes('8개 반 · 224명'), await txt('.jd-top'));
    assert((await page.$$('.jd-ban')).length === 8, '반 단추 8개');
    assert(await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:class')).except.join()) === '4', '우리 반 결번은 그대로');
  }],
  ['엑셀에서 수준 붙여 넣기: 224줄(이름 칸 포함)을 반마다 나눠 넣고 이름은 남기지 않음', async () => {
    await page.fill('#grTitle', '묻고 답하기'); await page.dispatchEvent('#grTitle', 'input');
    await page.fill('#jdSubject', '영어'); await page.dispatchEvent('#jdSubject', 'change');
    const rows = ['반\t번호\t이름\t수준\t비고'];
    for (const b of BANS) for (let n = 1; n <= (b === '4-2' ? 29 : 28); n++) { if (b === '4-2' && n === 7) continue; rows.push([b, n, '한가람', b === '3-1' && n === 5 ? '결석' : LV[n % 4], b === '3-1' && n === 2 ? '박솔빛과 짝 활동을 잘 이끔' : ''].join('\t')); }
    await page.click('[data-jd="paste"]');
    await page.waitForSelector('#jdPaste');
    await page.fill('#jdPaste', rows.join('\n'));
    assert((await txt('#jdPut')) === '8개 반 224명 넣기', await txt('#jdPut') + ' / ' + await txt('#jdPreview'));
    await page.click('#jdPut');
    await page.waitForFunction(() => /쓸 차례 223명/.test(document.querySelector('.jd-top').textContent.replace(/\s+/g, ' ')), null, { timeout: 15000 });
    await page.waitForTimeout(500);
    const r = await recs();
    assert(r.every(x => x.rec) && r.reduce((n, x) => n + x.rec.students.filter(s => !s.skip).length, 0) === 223, '반마다 기록');
    assert(!(await page.evaluate(() => JSON.stringify(localStorage))).includes('한가람'), '이름이 저장됨');
    assert((await txt('#grResults')).includes('28명의 수준을 넣었어요') || (await txt('#grResults')).includes('27명의 수준을 넣었어요'), (await txt('#grResults')).slice(0, 200));
  }],
  ['[모든 반 평어 쓰기]: 223명을 반 차례로 쓰고, 반이 달라도 겹치는 평어가 없음', async () => {
    mode = 'same'; prompts.length = 0;
    await go('runAll');
    assert((await txt('.jd-top')).includes('평어 223명'), await txt('.jd-top'));
    assert(!(await page.$('[data-jd="runAll"]')), '다 썼는데 단추가 남음');
    const r = await recs(), all = r.flatMap(x => x.rec.students.filter(s => s.text).map(s => ({ k: `${x.ban} ${s.no}`, t: s.text })));
    assert(all.length === 223, String(all.length));
    const dup = []; for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) if (tooClose(all[i].t, all[j].t)) dup.push(`${all[i].k}=${all[j].k}: ${all[i].t}`);
    assert(dup.length === 0, `겹침 ${dup.length}: ${dup.slice(0, 3).join(' | ')}`);
    mode = '';
  }],
  ['보낸 글: 전담교사·과목·학년, 넣은 메모는 이름을 가림, 점수를 지어내지 않음, 다른 반 평어를 함께 보냄', async () => {
    const p1 = prompts.find(p => p.includes('짝 활동을 잘 이끔')), p4 = prompts.filter(p => p.includes('[학년] 4학년'));
    assert(p1 && p1.includes('교과 전담교사') && p1.includes('[과목] 영어') && p1.includes('[학년] 3학년'), (p1 || '').slice(0, 400));
    assert(!prompts.some(p => p.includes('박솔빛')), '이름이 AI로 감');
    assert(!prompts.some(p => /번 \((-|null|undefined)점\)/.test(p)), '없는 점수');
    assert(p4.length > 0 && p4.some(p => /여러 반에 같은 평가/.test(p)), '전담 규칙');
  }],
  ['나이스는 반마다: 3-1반 5번(결석)은 빈 칸, 4-2반 7번(결번)은 목록에서 뺌, 창에 반 이름', async () => {
    await ban('3-1반');
    await page.click('[data-gr="copyAll"]');
    await page.waitForSelector('#neisPanel .neis-steps'); await page.waitForTimeout(400);
    let a = await lastArm();
    assert(a.length === 28 && a[4] === '' && a.filter(Boolean).length === 27, JSON.stringify([a.length, a[4]]));
    assert((await txt('#neisPanel')).includes('3-1반'), (await txt('#neisPanel')).slice(0, 200));
    await page.click('#neisPanel [data-neis="close"]');
    await ban('4-2반');
    const eight = await page.evaluate(() => [...document.querySelectorAll('#grResults [data-grrow]')].map(e => e.querySelector('.badge').textContent.trim()));
    assert(eight.length === 28 && !eight.includes('7') && eight.includes('29'), eight.join());
    await page.click('[data-gr="copyAll"]'); await page.waitForTimeout(500);
    a = await lastArm();
    assert(a.length === 28 && a.every(Boolean), String(a.length));
    await page.click('#neisPanel [data-neis="close"]');
  }],
  ['모든 반 엑셀로 받기: 반·번호·수준·평어 224줄', async () => {
    await page.click('[data-jd="csv"]'); await page.waitForTimeout(300);
    const f = await page.evaluate(() => { const a = window.__inv.filter(x => x.cmd === 'save_download').pop(); return a && { name: a.args.name, text: new TextDecoder().decode(new Uint8Array(a.args.bytes)) }; });
    assert(f && f.name === '영어_묻고 답하기_모든 반 평어.csv', f && f.name);
    const L = f.text.trim().split('\r\n');
    assert(L.length === 225 && L[1].startsWith('3-1반,1,') && L[5].startsWith('3-1반,5,결석'), [L.length, L[1], L[5]].join(' / '));
  }],
  ['교과 평어 › 학생별: 반마다 따로(영어 · 3-1반), 다른 반 같은 번호와 합치지 않음', async () => {
    await goTab('pyeongeo'); await page.waitForTimeout(300);
    const b = await page.$('[data-pyview="stu"]'); if (b) await b.click();
    await page.waitForTimeout(500);
    const s = await txt('section[data-menu="evaluate"]');
    assert(s.includes('영어 · 3-1반') && s.includes('영어 · 4-4반'), s.slice(0, 600));
    await goTab('gr');
  }],
  ['평가 › 한눈에는 전담 묶음을 카드 하나로, 기재 점검에서 고친 글은 그 반으로 돌아가도 그대로', async () => {
    await goTab('board'); await page.waitForSelector('.eb-page');
    const cards = await page.$$eval('.eb-card[data-eb-kind="gr"], .eb-done li[data-eb-kind="gr"]', els => els.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    assert(cards.length === 1 && cards[0].includes('묻고 답하기 · 8개 반'), JSON.stringify(cards));
    await goTab('gr'); await ban('3-2반'); await ban('3-1반'); // 3-2반은 치워 둔 반
    const r = (await recs()).find(x => x.ban === '3-2').rec, s = r.students.find(x => x.no === 1), gid = (await jdSet()).classes.find(c => c.ban === '3-2').gid;
    const ok = await page.evaluate(([gid, sid, from]) => window.SSAM.evalCheck.apply(['gr', gid, sid].join(':'), from, '고친 글로 묻고 답하는 표현을 또렷하게 말함.'), [gid, s.id, s.text]);
    assert(ok === true, '고친 글 쓰기 ' + ok);
    await ban('3-2반');
    assert((await txt('#grResults [data-grrow]:first-child')).includes('고친 글로 묻고 답하는'), await txt('#grResults [data-grrow]:first-child'));
    await ban('4-4반'); await page.waitForTimeout(500);
    assert((await recs()).find(x => x.ban === '3-2').rec.students.find(x => x.no === 1).text.startsWith('고친 글로'), '저장이 되돌아감');
  }],
  ['[우리 반]으로 돌아가면 하던 것이 그대로(제목·결번), 지난 채점 목록에 전담 반이 섞이지 않음', async () => {
    await page.click('[data-jd="one"]'); await page.waitForTimeout(300);
    assert(await page.inputValue('#grTitle') === '우리 반 수학', await page.inputValue('#grTitle'));
    assert(!(await page.$('[data-grhist]')), '전담 기록이 우리 반 목록에');
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]);
    await fc.setFiles([{ name: 'a.png', mimeType: 'image/png', buffer: sheet(1) }]);
    await page.waitForFunction(() => document.querySelector('#grSetup').textContent.includes('학생 1명')); await page.waitForTimeout(500);
    assert((await page.inputValue('#grExcept')) === '4', await page.inputValue('#grExcept'));
    await page.click('[data-jd="many"]'); await page.waitForSelector('.jd-bans');
    assert((await txt('.jd-top')).includes('평어 223명') && await page.inputValue('#grTitle') === '묻고 답하기', await txt('.jd-top'));
    await page.click('[data-jd="one"]'); await page.waitForTimeout(300);
    assert((await txt('#grSetup')).includes('학생 1명'), '올려 둔 우리 반 평가지가 사라짐');
    await page.click('[data-jd="many"]'); await page.waitForSelector('.jd-bans');
  }],
  ['새로 고쳐도 전담 그대로: 묶음·보던 반·평어', async () => {
    await ban('4-1반'); await page.waitForTimeout(600);
    await page.goto(url); await page.waitForTimeout(600); await goTab('gr');
    await page.waitForSelector('.jd-bans');
    assert((await txt('.jd-top')).includes('8개 반 · 224명') && (await txt('.jd-top')).includes('평어 223명'), await txt('.jd-top'));
    assert(await txt('.jd-ban[aria-pressed="true"] b') === '4-1반', await txt('.jd-ban[aria-pressed="true"] b'));
    assert(await page.inputValue('#jdSubject') === '영어', '과목');
  }],
  ['같은 반으로 새 평가 → 파일 이름의 반으로 여러 반 평가지를 한꺼번에, 수가 다른 반을 먼저 알림', async () => {
    await page.click('[data-jd="newSet"]');
    await page.waitForFunction(() => /평어 0명/.test(document.querySelector('.jd-top').textContent.replace(/\s+/g, ' ')));
    await page.click('[data-jd="edit"]'); await page.waitForSelector('#jdLines');
    await page.fill('#jdLines', '3-1 3\n3-2 3\n3-3 3'); await page.click('#jdSave');
    await page.waitForFunction(() => document.querySelectorAll('.jd-ban').length === 3);
    await page.fill('#grTitle', '자기소개'); await page.dispatchEvent('#grTitle', 'input');
    const f = (n, k) => ({ name: n, mimeType: 'image/png', buffer: sheet(k) });
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]);
    await fc.setFiles([f('3-1_1.png', 1), f('3-1_2.png', 2), f('3-1_3.png', 3), f('3학년 2반 a.png', 1), f('3학년 2반 b.png', 2), f('scan.png', 3)]);
    await page.waitForFunction(() => /평가지 2\/3/.test(document.querySelector('.jd-bans').textContent), null, { timeout: 15000 });
    assert((await txt('.jd-bans')).includes('3-1반평가지 3명'), await txt('.jd-bans'));
    await page.click('[data-jd="runAll"]');
    await page.waitForSelector('.jd-off');
    assert((await txt('.jd-off')).includes('3-2반 명단 3명 · 평가지 2명'), await txt('.jd-off'));
    await page.click('#jdOffFix'); await page.waitForTimeout(300);
    await setField('#grAbsent', '2');
    assert(!(await page.$('#jdMismatch')), '결석을 넣었는데 알림이 남음');
  }],
  ['평가지를 올린 반은 채점하고 평어까지, 수준만 넣은 반과 함께', async () => {
    await ban('3-3반');
    await page.click('[data-jd="pick"]'); await page.waitForSelector('#jdPick');
    await page.keyboard.press('2'); await page.keyboard.press('3'); await page.keyboard.press('0');
    await page.fill('#jdPick li:nth-child(1) input', '질문을 먼저 던짐');
    assert((await txt('#jdPickN')).startsWith('2/3명'), await txt('#jdPickN'));
    await page.click('#jdPickOk'); await page.waitForTimeout(400);
    grades = 0;
    await go('runAll');
    assert(grades === 5, `채점 ${grades}`);
    assert((await txt('.jd-top')).includes('평어 7명'), await txt('.jd-top'));
    await ban('3-2반');
    const rows = await page.evaluate(() => [...document.querySelectorAll('#grResults [data-grrow]')].map(e => e.querySelector('.badge').textContent.trim() + (e.classList.contains('skip') ? 's' : '')));
    assert(rows.join() === '1,2s,3', rows.join());
    await ban('3-3반');
    assert((await txt('#grResults')).includes('메모 · 질문을 먼저 던짐') && !/\d+점/.test(await txt('#grResults')), (await txt('#grResults')).slice(0, 300));
  }],
  ['지난 전담 채점에서 앞 평가를 다시 열고, 지우면 그 반 기록도 함께', async () => {
    await page.click('[data-jd="open"]:has-text("묻고 답하기")');
    await page.waitForFunction(() => /8개 반/.test(document.querySelector('.jd-top').textContent));
    const n = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:grs')).length);
    assert(n === 11, `기록 ${n}`);
    const del = '.gr-hist li:has-text("자기소개") [data-jd="setdel"]';
    await page.click(del); await page.click(del); await page.waitForTimeout(500);
    assert(await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:grs')).length) === 8 && !(await txt('#grSetup')).includes('자기소개'), '묶음 지우기');
    assert((await txt('.jd-top')).includes('평어 223명'), '열어 둔 묶음은 그대로');
  }],
  ['중간에 AI 키 오류가 나면 그 반에서 멈추고, 다시 누르면 남은 학생부터', async () => {
    await page.click('[data-jd="newSet"]'); await page.waitForFunction(() => /평어 0명/.test(document.querySelector('.jd-top').textContent));
    await page.fill('#grTitle', '노래 부르기'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-jd="paste"]');
    await page.fill('#jdPaste', ['번호\t3-1\t3-2\t3-3', ...Array.from({ length: 28 }, (_, i) => `${i + 1}\t${LV[i % 4]}\t중\t상`)].join('\n'));
    await page.click('#jdPut'); await page.waitForFunction(() => /쓸 차례 84명/.test(document.querySelector('.jd-top').textContent));
    writes = 0; mode = 'limit';
    await go('runAll');
    const w = +(/평어 (\d+)명/.exec(await txt('.jd-top')) || [])[1];
    assert(w > 0 && w < 84, `쓴 학생 ${w}`);
    mode = '';
    await go('runAll');
    assert((await txt('.jd-top')).includes('평어 84명'), await txt('.jd-top'));
  }],
  ['다시 써도 비슷한 평어가 남으면 알리고, [비슷한 것만 다시 쓰기]로 그 학생만', async () => {
    await page.click('[data-jd="newSet"]'); await page.waitForFunction(() => /평어 0명/.test(document.querySelector('.jd-top').textContent));
    await page.fill('#grTitle', '낱말 알기'); await page.dispatchEvent('#grTitle', 'input');
    await page.click('[data-jd="paste"]');
    await page.fill('#jdPaste', ['번호\t3-1\t3-2', ...Array.from({ length: 4 }, (_, i) => `${i + 1}\t중\t중`)].join('\n'));
    await page.click('#jdPut'); await page.waitForFunction(() => /쓸 차례 8명/.test(document.querySelector('.jd-top').textContent));
    mode = 'stuck'; seq = 1;
    await go('runAll');
    assert((await txt('.jd-close')).includes('비슷한 평어 1개'), await txt('.jd-box'));
    mode = ''; writes = 0; seq = 40;
    await go('close');
    assert(writes === 1 && !(await page.$('.jd-close')) && (await txt('.jd-top')).includes('평어 8명'), `${writes} ` + await txt('.jd-box'));
  }],
  ['페이지 오류 없음', async () => { const e = errors.filter(x => !/401/.test(x)); assert(e.length === 0, e.join(' | ')); }]
]);
await t.close();
