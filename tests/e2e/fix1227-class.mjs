// 2026-12-23 열한 번째 버그 찾기(학급·연수·오늘·학년도) 화면: 부서 빈칸 묻기, 영어식 폼 시각, 우리 반 시간표 파일, 새 학년도 시작 앞 알림, 3월인데 지난 학년도. 예시 이름은 지어낸 이름
import { open, run, assert, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
const H = 'section[data-menu="home"]', C = 'section[data-menu="class"]', B = 'section[data-menu="training"]';
const at = async d => { await page.clock.setFixedTime(new Date(`${d}T08:30:00`)); await page.reload(); await page.waitForTimeout(600); };
const text = s => page.locator(s).innerText();
const board = () => page.evaluate(async () => (await import('./menus/training/training-model.js')).getBoard());
const csv = (name, body) => ({ name, mimeType: 'text/csv', buffer: Buffer.from('\ufeff' + body) });

await page.clock.setFixedTime(new Date('2026-12-23T08:30:00'));
await page.goto(url);
await page.waitForTimeout(400);
await page.evaluate(async () => {
  const set = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  set('school', { name: '새싹초등학교', classes: 12, students: 250, breaks: [{ label: '겨울방학', from: '2027-01-09', to: '2027-02-07' }, { label: '학년말방학', from: '2027-02-13', to: '2027-02-28' }] });
  (await import('./menus/class/class-model.js')).setInfo({ grade: 3, room: 2 });
});

await run('fix1227-class', [
  ['교직원 명단: 부서 칸이 하나만 비면 위 부서인지 묻고, 누르면 채움 · 명단에서 부서를 고침', async () => {
    await enter(page, 'training', 'board');
    await page.click(`${B} [data-tr="staff"]`);
    await page.fill('#trStaffText', '교무부\t김하늘\n\t이바다\n연구부\t한가람\n체육부\t박솔빛');
    await page.click('#trStaffAdd');
    await page.waitForSelector('#trBlank');
    assert((await text('#trBlank')).includes('이바다'), await text('#trBlank'));
    await page.click('#trBlank [data-tr-above]');
    await page.waitForTimeout(200);
    assert(!(await page.locator('#trBlank').count()), '채운 뒤에는 물음이 사라짐');
    const id = (await board()).staff.find(s => s.name === '박솔빛').id;
    await page.fill(`[data-tr-dept="${id}"]`, '생활안전부');
    await page.press(`[data-tr-dept="${id}"]`, 'Tab');
    await page.keyboard.press('Escape');
    const b = await board();
    assert(JSON.stringify(b.staff.map(s => [s.name, s.dept])) === JSON.stringify([['김하늘', '교무부'], ['이바다', '교무부'], ['한가람', '연구부'], ['박솔빛', '생활안전부']]), JSON.stringify(b.staff));
  }],
  ['영어식 시각의 구글 폼 응답(「12/5/2026 2:03:22 PM」)도 제출한 날을 읽음', async () => {
    await page.evaluate(async () => { const T = await import('./menus/training/training-model.js'), b = T.getBoard(); T.saveBoard({ ...b, courses: [{ id: 'c1', title: '청렴교육', due: '2026-12-31' }, { id: 'c2', title: '안전교육', due: '2027-03-31' }], marks: { c2: { [b.staff[0].id]: { s: 'sent', at: 1 } } } }); });
    await at('2026-12-23');
    await enter(page, 'training', 'board');
    await page.setInputFiles(`${B} #trFormFile`, csv('응답.csv', '타임스탬프,이름,연수 이름,이수번호\n12/5/2026 2:03:22 PM,김하늘,청렴교육,가나-2026-11\n12/18/2026 9:10:00 AM,이바다,청렴교육,가나-2026-12\n'));
    await page.waitForTimeout(600);
    const b = await board(), of = n => b.marks.c1 && b.marks.c1[b.staff.find(s => s.name === n).id];
    assert(of('김하늘') && of('김하늘').s === 'sent' && of('이바다').code === '가나-2026-12', JSON.stringify(b.marks));
    if (await page.locator('.sheet').count()) await page.keyboard.press('Escape');
  }],
  ['반 이름 칸이 없는 우리 반 시간표 파일도 AI 없이 읽음', async () => {
    await enter(page, 'class', 'progress');
    await page.setInputFiles(`${C} #clsTtFile`, csv('우리 반 시간표.csv', '교시,시간,월,화,수,목,금\n1교시,09:00~09:40,국어,수학,사회,과학,영어\n2교시,09:50~10:30,국어,수학,사회,과학,영어\n쉬는 시간,10:30~10:50,,,,,\n3교시,10:50~11:30,체육,음악,미술,도덕,창체\n4교시,11:40~12:20,체육,음악,미술,도덕,창체\n'));
    await page.waitForTimeout(500);
    const tt = await page.evaluate(async () => (await import('./menus/class/class-model.js')).getTimetable());
    assert(tt.periods === 4 && tt.cells[0].slice(0, 4).join() === '국어,국어,체육,체육' && tt.cells[4][2] === '창체', JSON.stringify(tt));
  }],
  ['학년말 마감의 연수 줄은 다음 학년도 기한(3월)을 세지 않음', async () => {
    await at('2027-02-10');
    await page.locator(`${H} [data-ye-open]`).first().click();
    await page.waitForSelector('#yeSheet [data-ye-row="training"]');
    const row = await text('#yeSheet [data-ye-row="training"]');
    assert(row.includes('청렴교육 2명') && !row.includes('안전교육'), row);
    await page.keyboard.press('Escape');
  }],
  ['새 학년도 시작: 남은 수업이 있으면 먼저 알리고, 3월 기한 현황판 연수는 받은 것까지 가져감', async () => {
    await enter(page, 'settings', 'years');
    await page.click('[data-set="newYear"]');
    await page.waitForSelector('#yrNewOk');
    const s = await text('.sheet');
    assert(/남은 수업 3일\(마지막 2\/12\(금\)\)/.test(s), s);
    await page.click('.sheet [data-close]');
    await at('2027-02-26');
    await enter(page, 'settings', 'years');
    await page.click('[data-set="newYear"]');
    await page.waitForSelector('#yrNewOk');
    assert(!(await text('.sheet')).includes('더 나오지 않아요'), '학년말방학에는 알리지 않음');
    await page.click('#yrNewOk');
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('ssam:years') || '{}')).current === 2027);
    await page.waitForTimeout(800);
    const b = await board();
    assert(b.courses.map(c => `${c.title}${c.due}`).join() === '청렴교육,안전교육2027-03-31' && Object.keys(b.marks).join() === 'c2', JSON.stringify(b));
  }],
  ['3월인데 아직 지난 학년도: 오늘 화면·오늘 수업·주간학습안내에 알리고 학년도 화면으로 감', async () => {
    await enter(page, 'settings', 'years');
    await page.evaluate(async () => {
      localStorage.setItem('ssam:years', JSON.stringify({ current: 2026 }));
      (await import('./menus/class/class-model.js')).setTimetable({ periods: 4, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학']) });
      window.SSAM.flush && window.SSAM.flush();
    });
    await at('2027-03-03');
    assert((await text(`${H} .hm-late`)).includes('아직 2026학년도 자료'), '오늘 화면');
    for (const tab of ['weekly', 'today']) { await enter(page, 'class', tab); assert(await page.locator(`${C} .cls-late:visible`).count() === 1, tab); }
    await page.locator(`${C} .cls-late:visible [data-go-years]`).click();
    assert(await page.locator('[data-set="newYear"]').isVisible(), '설정 › 학년도로');
    await page.evaluate(() => localStorage.setItem('ssam:years', JSON.stringify({ current: 2027 })));
    await at('2027-03-03');
    assert(!(await page.locator('.hm-late').count()), '새 학년도면 없음');
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join('\n')); }]
]);
await t.close();
