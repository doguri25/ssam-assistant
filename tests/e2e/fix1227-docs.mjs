// 열한 번째 버그 찾기 · 계획·품의·문서 — 예시는 지어낸 것
//  1) 다면평가 학교 이름이 설정을 따름(고친 이름은 지킴), 칸에 쓴 긴 글이 탭을 옮겨도 남음, 새 기준 양식이 쓴 글을 지우기 전에 물음
//  2) 품의: 「부가세 별도」 견적이면 알리고 「부가세 포함」을 끔, 템플릿의 관련 칸은 지금 학교·올해로, 암호 걸린 PDF는 암호라고
//  3) 행사계획: 4,000자 넘는 계획서에서 [검토 안 쓰기]를 해도 뒷부분이 남음
//  4) 문서 다듬기: 글상자 속 제목도 줄로 보이고 바뀜
//  5) 가정통신문·인수인계서에 길게 쓴 글이 새로 고친 뒤에도 그대로
//  6) 회신서 스캔이 80장을 넘어도 모든 장을 보고 가리고, 읽은 줄이 다 남음
//  7) 학급운영계획: 평가계획 두 개(2만 자 넘음)의 뒤 교과까지 평가 표에, 긴 지침은 AI에 앞부분만 간다고 알림
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { open, run, assert, enter, mockClaude, FIXTURES } from './helpers.mjs';
import { makeHwpx } from '../../web/core/hwpx.js';
import { readForm } from '../../web/core/hwpx-form.js';
import { unzip, zipStore } from '../../web/core/zip.js';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-12-23T09:00:00'));
await page.addInitScript(() => {
  if (localStorage.getItem('ssam:__seeded')) return;
  localStorage.setItem('ssam:__seeded', '1');
  localStorage.setItem('ssam:engine', JSON.stringify({ engine: 'claude', keys: { claude: 'sk-test' }, remember: true }));
  const main = { engine: 'claude', model: 'claude-haiku-5-5' };
  localStorage.setItem('ssam:ai-roles', JSON.stringify({ review: null, tasks: { plan: { main, reviewOn: true, review: main } } }));
  localStorage.setItem('ssam:school', JSON.stringify({ name: '새싹초등학교' }));
  localStorage.setItem('ssam:purchase:view', JSON.stringify('full'));
});
const LONG = '1. 개요\n' + Array.from({ length: 120 }, (_, i) => `${i + 1}) 학년별로 정한 자리에서 차례를 지켜 활동하고 안전 요원이 함께 지켜본다 ${i + 1}번째 줄`).join('\n') + '\n9. 예산: 1,500,000원';
const evalAsk = [];
await mockClaude(page, async ({ prompt }) => {
  if (prompt.startsWith('[행사 구성안]')) return JSON.stringify({ options: [{ label: '새로운 안', summary: '한 줄', timetable: [{ time: '09:00', activity: '개회식', place: '운동장' }], pros: ['좋음'], staffNeed: '교사 8명', budget: [{ name: '상품', amount: 300000 }] }] });
  if (prompt.startsWith('[행사 문서]')) return JSON.stringify({ plan: LONG, safety: '- 그늘막', letter: '일시·준비물·복장·문의', rain: '' });
  if (prompt.startsWith('[계획 검토]')) { const s = prompt.split('[plan] 계획서\n')[1].split('\n[safety]')[0]; return JSON.stringify({ items: [{ section: 'plan', problem: '학년도 확인', fix: s.replace('1. 개요', '1. 행사 개요') }] }); }
  if (prompt.startsWith('[가정통신문]')) return JSON.stringify({ title: '돌봄 안내', greeting: ['안녕하십니까?'], intro: '취지.', items: ['1. 안내'], closing: '감사합니다.', reply: { need: true, title: '신청서', fields: ['신청 여부: □ 신청  □ 미신청'], due: '28일까지' }, related: [], target: '전교생 보호자', short: '짧은 글' });
  if (prompt.includes('번째 회신서 그림입니다')) return JSON.stringify({ no: +/(\d+)번째 회신서/.exec(prompt)[1], answers: {}, unsure: [] });
  if (prompt.startsWith('[평가계획 읽기]')) {
    const subs = [...new Set([...prompt.matchAll(/^(\S+)\t\d+단원/gm)].map(m => m[1]))];
    evalAsk.push(prompt.length);
    return JSON.stringify({ rows: subs.map(s => ({ subject: s, unit: '1단원', standard: '성취기준', method: '관찰', when: '4월' })) });
  }
  return '{}';
});
const toasts = [];
await page.exposeFunction('__toast', x => toasts.push(x));
await page.addInitScript(() => new MutationObserver(() => { const s = (document.querySelector('#toast') || {}).textContent; if (s) window.__toast(s); }).observe(document, { childList: true, subtree: true, characterData: true }));
const told = async re => { for (let i = 0; i < 40 && !toasts.some(x => re.test(x)); i++) await page.waitForTimeout(100); assert(toasts.some(x => re.test(x)), `알림 ${re}: ${toasts.slice(-4).join(' | ')}`); toasts.length = 0; };
const again = async (menu, tab) => { await page.waitForTimeout(500); await page.reload(); await page.waitForTimeout(400); await enter(page, menu, tab); };
const store = (k, v) => page.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [k, v]);
const lines = (n, s) => Array.from({ length: n }, (_, i) => `${i + 1}. ${s}`).join('\n');
const P = 'section[data-menu="purchase"]', E = 'section[data-menu="etc"]', PL = 'section[data-menu="plan"]';
await page.goto(url);
await page.waitForTimeout(400);

await run('fix1227-docs', [
  ['다면평가: 설정에서 학교 이름을 바꾸면 따라가고, 선생님이 고친 이름은 지킴', async () => {
    await enter(page, 'etc', 'multi');
    const F = `${E} .mv-info [data-mi="school"]`, school = async () => { await page.evaluate(() => { document.querySelector('.mv-info').open = true; }); return page.inputValue(F); };
    await school(); await page.fill(`${E} .mv-info [data-mi="name"]`, '김하늘'); // 무엇이든 넣으면 자료로 저장됨
    assert(await school() === '새싹초등학교', await school());
    await page.waitForTimeout(400);
    await store('ssam:school', { name: '푸른초등학교' });
    await again('etc', 'multi');
    assert(await school() === '푸른초등학교', `옛 이름 그대로: ${await school()}`);
    await page.fill(F, '푸른초등학교병설유치원'); await page.waitForTimeout(500);
    await store('ssam:school', { name: '새싹초등학교' });
    await again('etc', 'multi');
    assert(await school() === '푸른초등학교병설유치원', `고친 이름을 덮음: ${await school()}`);
  }],
  ['다면평가: 긴 글이 탭을 옮겼다 와도 남고, 새 기준 양식이 쓴 글을 지우게 되면 먼저 물음', async () => {
    await page.click(`${E} [data-mv-view="qual"]`);
    const v = '교육감 표창과 연구대회 입상 실적이 있음. '.repeat(20).trim(), q = `${E} [data-mv-path="basics.그 밖의 실적사항"]`;
    await page.click(`${E} [data-mv="fill"]`); // 줄글이 비면 AI 없이 기초 자료 칸만
    await page.fill(q, v); await page.waitForTimeout(300);
    await enter(page, 'etc', 'letter'); await enter(page, 'etc', 'multi');
    assert(await page.inputValue(q) === v, `잘림: ${(await page.inputValue(q)).length}/${v.length}`);
    const form = '교사 자기실적평가서\n4. 평가자 기초 자료\n○ 담당 학년 및 학급: \n○ 담당 업무: \n5. 자기실적 평가\n가. 수업 활동\n ◦ 수업 목표 -\n ◦ 수업 성과 -\n나. 생활지도\n ◦ 추진 목표 -\n ◦ 추진 실적 -\n※ 자기 평가 종합\n';
    await page.setInputFiles('#mvQualFile', { name: '새 양식.txt', mimeType: 'text/plain', buffer: Buffer.from(form) });
    await page.waitForSelector('#sheetRoot [data-ask="go"]');
    assert((await page.textContent('#sheetRoot')).includes('그 밖의 실적사항'), await page.textContent('#sheetRoot'));
    await page.click('#sheetRoot [data-close]');
    await page.waitForTimeout(200);
    assert(await page.inputValue(q) === v, '취소했는데 글이 바뀜');
  }],
  ['품의: 「부가세 별도」 견적이면 알리고 「부가세 포함」을 끔, 확인 목록에 부가세를 더한 금액', async () => {
    toasts.length = 0;
    await enter(page, 'purchase', 'new');
    await page.fill(`${P} #pcIntake`, '견적서 (부가세 별도)\n품명\t수량\t단가\t금액\nA4용지\t5\t20,000\t100,000\n색종이\t10\t3,000\t30,000');
    await page.click(`${P} [data-pc="intake"]`);
    await told(/부가세 별도/);
    assert(!(await page.isChecked(`${P} #pcVat`)), '부가세 포함이 켜져 있음');
    await page.click(`${P} [data-pc="draft"]`);
    await page.waitForSelector(`${P} #pcChecks`);
    assert((await page.textContent(`${P} #pcChecks`)).includes('143,000원'), await page.textContent(`${P} #pcChecks`));
  }],
  ['품의: 암호 걸린 PDF는 암호라고 알리고 AI로 보내지 않음', async () => {
    let asked = 0;
    const on = r => { if (/api\.anthropic\.com/.test(r.url())) asked++; };
    page.on('request', on);
    await page.setInputFiles(`${P} #pcIntakeFile`, { name: '견적서.pdf', mimeType: 'application/pdf', buffer: readFileSync(join(FIXTURES, 'locked.pdf')) });
    await told(/암호/);
    page.off('request', on);
    assert(!asked, `AI ${asked}번`);
  }],
  ['품의 템플릿: 지난해·예전 학교 이름의 관련 칸은 지금 학교·올해로', async () => {
    await page.evaluate(() => localStorage.removeItem('ssam:purchase:current'));
    await page.reload(); await page.waitForTimeout(300);
    await page.evaluate(() => localStorage.setItem('ssam:purchase:templates', JSON.stringify([{ id: 'tp1', name: '과학실 물품', savedAt: 1, form: { type: 'goods', related: 'xx초등학교-xxxxx(2025. xx. xx.)', items: [{ name: '비커', qty: '3', price: '4000' }] } }])));
    await again('purchase', 'templates');
    await page.click(`${P} [data-tpl-load="tp1"]`);
    await page.waitForFunction(() => /비커/.test(localStorage.getItem('ssam:purchase:current') || ''));
    const rel = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:purchase:current')).form.related);
    assert(rel === '새싹초등학교-xxxxx(2026. xx. xx.)', rel);
  }],
  ['행사계획: 긴 계획서에서 [검토 안 쓰기]를 해도 뒷부분이 남음', async () => {
    await enter(page, 'plan', 'event');
    await page.fill('#evName', '봄 운동회'); await page.fill('#evGrades', '전교생'); await page.fill('#evPlace', '운동장'); await page.fill('#evDate', '2027-05-06');
    await page.click('[data-e="next"]'); await page.click('[data-pick="0"]'); await page.click('[data-e="next"]'); await page.click('.ev-page [data-e="docs"]');
    await page.waitForSelector('[data-rv-use="plan"]', { timeout: 8000 });
    await page.click('[data-rv-use="plan"]');
    const v = await page.inputValue('[data-docf="plan"]');
    assert(v === LONG.replace('1. 개요', '1. 행사 개요'), `${LONG.length} → ${v.length}자, 끝 「${v.slice(-20)}」`);
  }],
  ['문서 다듬기: 글상자 속 제목도 줄로 보이고 [날짜·학년도 바꾸기]로 바뀜', async () => {
    const files = await unzip(new Uint8Array(await makeHwpx({ title: '계획', blocks: [{ type: 'p', text: '1. 목적' }, { type: 'p', text: '2026학년도 독서 교육을 한다.' }] })));
    const name = [...files.keys()].find(n => /section0/.test(n)), xml = new TextDecoder().decode(files.get(name)), at = xml.indexOf('</hp:t>', xml.indexOf('1. 목적')) + 7;
    const rect = '<hp:rect id="900"><hp:sz width="100" height="100"/><hp:drawText lastWidth="100" name="" editable="0"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="CENTER"><hp:p id="901" paraPrIDRef="0" styleIDRef="0" pageBreak="0" columnBreak="0" merged="0"><hp:run charPrIDRef="0"><hp:t>글상자 제목 2026학년도</hp:t></hp:run></hp:p></hp:subList></hp:drawText></hp:rect>';
    const doc = zipStore([...files].map(([n, d]) => ({ name: n, data: n === name ? xml.slice(0, at) + rect + xml.slice(at) : d })));
    await enter(page, 'etc', 'docedit');
    await page.setInputFiles(`${E} .de-box #deFile`, { name: '독서 계획.hwpx', mimeType: 'application/octet-stream', buffer: Buffer.from(doc) });
    await page.waitForFunction(s => (document.querySelector(s) || {}).textContent?.includes('글상자 제목 2026학년도'), `${E} .de-box`);
    await page.click(`${E} [data-de-chip="swap"]`);
    await page.fill(`${E} #deFrom`, '2026학년도'); await page.fill(`${E} #deTo`, '2027학년도'); await page.click(`${E} [data-de="swap"]`);
    await page.waitForFunction(s => (document.querySelector(s) || {}).textContent?.includes('글상자 제목 2027학년도'), `${E} .de-box`);
    const [d] = await Promise.all([page.waitForEvent('download'), page.click(`${E} .de-box [data-de="download"]`)]);
    const back = await readForm(new Uint8Array(readFileSync(await d.path())), { all: true });
    assert(back.lines.some(l => l.text === '글상자 제목 2027학년도'), back.lines.map(l => l.text).join(' / '));
  }],
  ['가정통신문·인수인계서: 길게 쓴 글이 새로 고친 뒤에도 그대로', async () => {
    const kept = async (menu, tab, sel, v) => { await page.fill(sel, v); await again(menu, tab); const got = await page.inputValue(sel); assert(got === v, `${sel}: ${v.length} → ${got.length}자`); };
    await enter(page, 'etc', 'letter');
    await page.fill('#lfMemo', '돌봄 교실 신청 안내'); await page.click('[data-lf="write"]');
    await page.waitForSelector('#lfShort');
    await kept('etc', 'letter', '#lfShort', lines(60, '알림장에 넣을 안내 글을 길게 씁니다.'));
    await kept('etc', 'letter', '[data-lr="fields"]', Array.from({ length: 12 }, (_, i) => `항목${i + 1}: □ 예  □ 아니요`).join('\n'));
    await kept('etc', 'letter', '[data-lo="body"]', lines(260, '안내 사항을 자세히 적습니다.'));
    await enter(page, 'etc', 'handover');
    await kept('etc', 'handover', '#hoNote', lines(200, '다음 담당자가 알아야 할 일을 적습니다.'));
  }],
  ['회신서 모으기: 80장이 넘어도 이름을 가렸는지 모든 장을 볼 수 있고, 읽은 표가 다시 열어도 다 남음', async () => {
    await enter(page, 'etc', 'letter');
    await page.waitForSelector('#lfCollect');
    await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = c.height = 20;
      const url = c.toDataURL(), f = window.SSAM.files;
      f.readPages = async () => ({ pages: Array.from({ length: 95 }, (_, i) => ({ url, name: String(i + 1) })), skipped: [] });
      f.pageImage = async () => ({ mime: 'image/png', data: url.split(',')[1] });
    });
    await page.setInputFiles('#lfRcFile', { name: '회신서.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
    await page.click('[data-lf="rcMask"]:not([disabled])');
    await page.click('#mkPrev');
    assert((await page.textContent('#mkWho')).startsWith('95장'), `마지막 장: ${await page.textContent('#mkWho')}`);
    const b = await page.locator('#mkStage').boundingBox();
    await page.mouse.move(b.x + 5, b.y + 5); await page.mouse.down(); await page.mouse.move(b.x + 40, b.y + 15); await page.mouse.up();
    await page.click('#mkOk'); await page.click('[data-lf="rcRead"]:not([disabled])');
    await page.waitForFunction(() => document.querySelectorAll('[data-rc-row]').length === 95, null, { timeout: 15000 });
    await again('etc', 'letter');
    const n = await page.locator('[data-rc-row]').count();
    assert(n === 95, `다시 열면 ${n}줄`);
  }],
  ['학급운영계획: 평가계획 두 개(2만 자 넘음)의 뒤 교과까지 평가 표에, 긴 지침은 앞부분만 간다고 알림', async () => {
    const V = `${PL} .cp-box`;
    const doc = subs => '2026학년도 3학년 평가계획\n' + subs.map(s => Array.from({ length: 60 }, (_, i) => `${s}\t${i + 1}단원\t성취기준을 이해하고 자기 말로 설명한다\t관찰 평가\t${(i % 5) + 3}월`).join('\n')).join('\n');
    await enter(page, 'plan', 'class');
    await page.selectOption(`${V} #cpGrade`, '3'); await page.fill(`${V} #cpRoom`, '2');
    for (const [n, subs] of [['1학기 평가계획.txt', ['국어', '수학', '사회', '과학', '영어', '음악', '미술']], ['2학기 평가계획.txt', ['체육', '도덕', '통합', '창체']]]) {
      const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click(`${V} [data-file="attach"]`)]);
      await fc.setFiles({ name: n, mimeType: 'text/plain', buffer: Buffer.from(doc(subs)) });
      await page.waitForFunction(([s, n]) => (document.querySelector(`${s} #cpAttach`) || {}).textContent?.includes(n), [V, n]);
    }
    const cap = `${V} [data-cap="guide"]`;
    assert(await page.isHidden(cap), '짧은데 알림이 보임');
    await page.fill(`${V} textarea[data-src="guide"]`, lines(900, '학급 운영에 꼭 넣을 지침이다.'));
    assert(await page.isVisible(cap) && (await page.textContent(cap)).includes('앞 15,000자까지만'), await page.textContent(cap));
    for (let i = 0; i < 3; i++) { await page.click(`${V} [data-c="next"]`); await page.waitForTimeout(150); }
    await page.click(`${V} [data-c="evalRead"]`);
    await page.waitForSelector(`${V} #cpEval`);
    const subs = await page.$$eval('#cpEval input[data-ek="subject"]', a => a.map(x => x.value));
    assert(evalAsk.length > 1 && ['국어', '미술', '체육', '도덕', '통합', '창체'].every(s => subs.includes(s)), `${evalAsk.join(',')} · ${subs.join(',')}`);
  }],
  ['오류 없음', async () => { assert(!errors.length, errors.join('\n')); }]
]);
await t.close();
