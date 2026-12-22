// 2026-12-22 아홉 번째 버그 찾기(학급·연수·오늘) 화면: 방학 앞 2학기 진도표, 시트가 여럿인 엑셀 진도표, 합친 부서 칸 명단, 폼 응답 다시 넣기·반려 뒤 다시 낸 응답. 예시 이름은 지어낸 이름
import { open, run, assert, enter } from './helpers.mjs';
import { zipStore } from '../../web/core/zip.js';

const t = await open();
const { page, url, errors } = t;
await page.clock.setFixedTime(new Date('2026-07-13T07:30:00')); // 월요일
const C = 'section[data-menu="class"]', V = 'section[data-menu="training"]', H = 'section[data-menu="home"]';
const stored = k => page.evaluate(k => JSON.parse(localStorage.getItem('ssam:' + k) || 'null'), k);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const xlsx = sheets => Buffer.from(zipStore([
  { name: 'xl/workbook.xml', data: `<workbook><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>` },
  { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships>${sheets.map((s, i) => `<Relationship Id="r${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>` },
  ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `<worksheet><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="inlineStr"><is><t>${esc(c)}</t></is></c>`).join('')}</row>`).join('')}</sheetData>${s.merges ? `<mergeCells>${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}</worksheet>` }))
]));
const XL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const WEEKS = ['8.24~8.28', '8.31~9.4', '9.7~9.11', '9.14~9.18'];
const sheet = name => ({ name, rows: [['주', '기간', '단원명', '학습 주제', '차시', '쪽수'], ...Array.from({ length: 20 }, (_, i) => [i % 5 ? '' : String(i / 5 + 1), i % 5 ? '' : WEEKS[i / 5], i ? '' : `1. ${name} 단원`, `2학기 ${name} ${i + 1}`, `${i + 1}/20`, String(10 + i)])] });
const form = async (rows, head = '타임스탬프,성명') => { await page.setInputFiles(`${V} #trFormFile`, [{ name: '응답.csv', mimeType: 'text/csv', buffer: Buffer.from(`\ufeff${head}\n${rows.join('\n')}\n`) }]); await page.waitForTimeout(300); };
const names = async () => (await stored('training:board')).staff.map(x => `${x.name}|${x.dept}`).join();

await page.goto(url);
await page.waitForTimeout(400);
await page.evaluate(() => {
  const set = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  set('school', { ...(JSON.parse(localStorage.getItem('ssam:school') || 'null') || {}), breaks: [{ label: '여름방학', from: '2026-07-25', to: '2026-08-23' }] });
});

await run('fix1224-class', [
  ['[A·G] 방학 앞에 시트가 교과마다 따로인 2학기 진도표 엑셀을 넣으면: 두 교과 모두, 개학 주가 1차시부터', async () => {
    await page.evaluate(async () => {
      const M = await import('./menus/class/class-model.js');
      M.setTimetable({ periods: 6, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학', '체육', '미술']) });
      const L = n => M.normLessons(Array.from({ length: 90 }, (_, i) => ({ week: 1, period: '', unit: '1학기', title: `1학기 ${n} ${i + 1}` })), 2026);
      for (const n of ['국어', '수학']) { M.addSubject({ name: n, lessons: L(n) }); M.setMark('2026-07-10', n === '국어' ? 1 : 2, n, 'done'); }
    });
    await enter(page, 'class', 'progress');
    if (await page.isVisible(`${C} [data-pg="setup"]`)) await page.click(`${C} [data-pg="setup"]`);
    await page.setInputFiles(`${C} #clsJindoFile`, [{ name: '2학기 진도표.xlsx', mimeType: XL, buffer: xlsx([sheet('국어'), sheet('수학'), { name: '명렬표', rows: [['번호', '이름'], ['1', '김하늘']] }]) }]);
    await page.waitForSelector('.cls-pick li');
    const list = await page.$$eval('.cls-pick li b', l => l.map(x => x.textContent).join());
    assert(list === '국어,수학', `고르기 ${list}`);
    await page.click('[data-c="pickOk"]');
    await page.waitForTimeout(300);
    await enter(page, 'class', 'weekly');
    await page.waitForSelector(`${C} textarea[data-wc="0-1"]`);
    for (let i = 0; i < 9 && !(await page.textContent(`${C} .cls-weekly`)).includes('8/24'); i++) await page.click(`${C} [data-w="next"]`);
    const cell = k => page.inputValue(`${C} textarea[data-wc="${k}"]`);
    const got = [await cell('0-1'), await cell('0-2'), await cell('4-1')];
    assert(/2학기 국어 1 /.test(got[0]) && /2학기 수학 1 /.test(got[1]) && /2학기 국어 5 /.test(got[2]), got.join(' / '));
  }],
  ['[A] 남은 1학기 날: 오늘 수업·오늘 화면에 2학기 차시나 「다 마쳤어요」가 나오지 않고 체크는 됨', async () => {
    await enter(page, 'class', 'today');
    const li = `${C} .cls-today li[data-p="1"]`;
    await page.waitForSelector(li);
    const text = await page.textContent(li);
    assert(/새 진도표는/.test(text) && !/2학기 국어|모두 마쳤어요/.test(text), text);
    await page.click(`${li} [data-mark="done"]`);
    await page.waitForFunction(() => { const l = JSON.parse(localStorage.getItem('ssam:class:log') || '{}'); return l['2026-07-13'] && l['2026-07-13'][1].status === 'done'; });
    await enter(page, 'home');
    const home = await page.textContent(H);
    assert(!/다 마쳤어요|2학기 국어/.test(home) && /새 진도표 시작 전/.test(home), home.slice(0, 600));
  }],
  ['[D] 명단 엑셀의 합친 부서 칸: 아래 줄 사람도 그 부서, 합치지 않은 빈칸은 그대로', async () => {
    await enter(page, 'training', 'board');
    await page.setInputFiles(`${V} #trStaffFile`, [{ name: '교직원 명단.xlsx', mimeType: XL, buffer: xlsx([{ name: '명단', merges: ['A2:A3'], rows: [['부서', '성명'], ['교무부', '김하늘'], ['', '이바다'], ['연구부', '한가람'], ['체육부', '박솔빛'], ['', '오새봄']] }]) }]);
    await page.waitForFunction(() => ((JSON.parse(localStorage.getItem('ssam:training:board') || 'null') || {}).staff || []).length === 5);
    assert(await names() === '김하늘|교무부,이바다|교무부,한가람|연구부,박솔빛|체육부,오새봄|', await names());
  }],
  ['[D·E] 명단 붙여넣기: 표(rowspan)로 복사한 합친 칸, 글로만 온 빈칸(알림), 「안전 ⇥ 이름」', async () => {
    const reset = () => page.evaluate(() => localStorage.setItem('ssam:training:board', JSON.stringify({ staff: [], courses: [], marks: {} })));
    const go = async () => { await reset(); await enter(page, 'home'); await enter(page, 'training', 'board'); await page.click(`${V} [data-tr="staff"]`); await page.waitForSelector('#trStaffText'); };
    await go();
    await page.evaluate(() => {
      const d = new DataTransfer();
      d.setData('text/html', '<html><body><table><tr><td>부서</td><td>성명</td></tr><tr><td rowspan=2>교무부</td><td>김하늘</td></tr><tr><td>이바다</td></tr><tr><td>연구부</td><td>한가람</td></tr><tr><td>체육부</td><td>박솔빛</td></tr><tr><td></td><td>오새봄</td></tr></table></body></html>');
      d.setData('text/plain', '부서\t성명\n교무부\t김하늘\n\t이바다\n연구부\t한가람\n체육부\t박솔빛\n\t오새봄');
      const ta = document.querySelector('#trStaffText');
      ta.focus();
      ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    });
    await page.click('#trStaffAdd');
    assert(await names() === '김하늘|교무부,이바다|교무부,한가람|연구부,박솔빛|체육부,오새봄|', await names());
    await go();
    await page.fill('#trStaffText', '교무부\t김하늘\n\t이바다\n연구부\t한가람\n\t오새봄\n안전\t박솔빛');
    await page.click('#trStaffAdd');
    assert(await names() === '김하늘|교무부,이바다|교무부,한가람|연구부,오새봄|연구부,박솔빛|안전', await names());
    assert((await page.textContent('body')).includes('부서가 빈 2명은 합친 칸으로 보고'), '알림');
  }],
  ['[C] 파일 주소·이수번호 없는 폼 응답: 골라 넣은 뒤 같은 응답을 다시 넣어도 묻지 않음', async () => {
    await page.evaluate(() => localStorage.setItem('ssam:training:board', JSON.stringify({ staff: [{ id: 'a', name: '김하늘', dept: '교무부' }, { id: 'b', name: '김하늘', dept: '행정실' }, { id: 'c', name: '이바다', dept: '' }], courses: [{ id: 'c1', title: '청렴교육' }], marks: {} })));
    await enter(page, 'home');
    await enter(page, 'training', 'board');
    const pend = () => page.$$eval(`${V} .tr-pend-list li`, l => l.length), rows = ['2026/07/06 10:00:00,김하늘', '2026/07/06 11:00:00,이바다'];
    await form(rows);
    assert(await pend() === 1, '처음 ' + await pend());
    await page.selectOption(`${V} [data-tr-psid="0"]`, 'a');
    await page.click(`${V} [data-tr="bpPut"][data-i="0"]`);
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('ssam:training:board')).marks.c1 || {}).a);
    await form(rows);
    assert(await pend() === 0, '다시 넣은 뒤 ' + await pend());
    // 새로 고친 뒤에도
    await page.reload();
    await enter(page, 'training', 'board');
    await form(rows);
    assert(await pend() === 0, '새로 고친 뒤 ' + await pend());
  }],
  ['[B] 반려한 뒤 폼으로 다시 낸 응답은 「제출」로, 반려하기 전 응답은 그대로 반려', async () => {
    const st = async () => ((await stored('training:board')).marks.c1.c || {}).s;
    await page.click(`${V} [data-tr="course"]`);
    await page.selectOption('#trCourseSheet [data-tr-cs="c"]', 'back');
    await page.click('#trCsOk');
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('ssam:training:board')).marks.c1.c.s === 'back');
    await form(['2026/07/06 11:00:00,이바다']);
    assert(await st() === 'back', '예전 응답 ' + await st());
    await page.clock.setFixedTime(new Date('2026-07-15T09:00:00'));
    await form(['2026/07/06 11:00:00,이바다', '2026/07/14 10:00:00,이바다']);
    assert(await st() === 'sent', '다시 낸 응답 ' + await st());
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
