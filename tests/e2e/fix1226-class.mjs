// 2026-12-23 열 번째 버그 찾기(학급·연수·오늘·학년도) 화면: 방학 앞 금요일, 2월에 새 학년도 시작, 3월인데 지난 학년도, 저장 공간이 꽉 찼을 때 명단 넣기. 예시 이름은 지어낸 이름
import { open, run, assert, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
const H = 'section[data-menu="home"]', C = 'section[data-menu="class"]', S = 'section[data-menu="settings"]';
const at = async d => { await page.clock.setFixedTime(new Date(`${d}T08:30:00`)); await page.reload(); await page.waitForTimeout(600); };
const text = s => page.locator(s).innerText();

await page.clock.setFixedTime(new Date('2027-01-08T08:30:00')); // 금요일, 다음 주부터 겨울방학
await page.goto(url);
await page.waitForTimeout(400);
await page.evaluate(async () => {
  const set = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  set('school', { name: '새싹초등학교', classes: 12, students: 250, breaks: [{ label: '겨울방학', from: '2027-01-09', to: '2027-02-07' }, { label: '학년말방학', from: '2027-02-13', to: '2027-02-28' }] });
  const M = await import('./menus/class/class-model.js');
  M.setInfo({ grade: 3, room: 2 });
  M.setTimetable({ periods: 6, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학', '체육', '']) });
  M.addSubject({ name: '국어', lessons: M.normLessons(Array.from({ length: 20 }, (_, i) => ({ week: Math.floor(i / 5) + 1, period: '', unit: '1. 단원', title: `국어 ${i + 1}` })), 2026) });
  (await import('./menus/training/training-model.js')).saveMine([{ title: '청렴교육', due: '2027-03-19', at: 1 }]);
  (await import('./menus/etc/message-model.js')).pushMessage({ id: 'm1', title: '교육과정 협의회 안내', m: { apply: { due: '2027-03-05' } } });
});

await run('fix1226-class', [
  ['방학 앞 금요일에는 주간학습안내 줄이 없고, 개학 앞 금요일에는 있음', async () => {
    await at('2027-01-08');
    assert(!(await text(H)).includes('다음 주 주간학습안내'), '방학 앞 금요일');
    await at('2027-02-05');
    assert((await text(H)).includes('다음 주 주간학습안내'), '개학 앞 금요일');
  }],
  ['2월에 새 학년도를 시작하면(학급 준비 가져가기): 3월 앞 날에 새 시간표 수업이 없고, 3월 기한의 쪽지·필수연수가 오늘에 남음', async () => {
    await at('2027-02-19');
    await enter(page, 'settings', 'years');
    await page.click('[data-set="newYear"]');
    await page.check('#yrClassToo');
    await page.click('#yrNewOk');
    await page.waitForFunction(() => (JSON.parse(localStorage.getItem('ssam:years') || '{}')).current === 2027);
    await page.waitForTimeout(800);
    await at('2027-02-22');
    await enter(page, 'class', 'today');
    await page.waitForSelector(`${C} .cls-today, ${C} :text("시작 전")`);
    const c = await text(C);
    assert(c.includes('2027학년도 시작 전') && !c.includes('1교시'), c.slice(0, 200));
    await at('2027-03-05');
    const h = await text(H);
    assert(h.includes('국어 1') && h.includes('교육과정 협의회 안내') && h.includes('청렴교육'), h.slice(0, 600));
  }],
  ['3월인데 아직 지난 학년도: 학급 명단에 새 학년도를 먼저 시작하라는 안내', async () => {
    await page.evaluate(() => localStorage.setItem('ssam:years', JSON.stringify({ ...JSON.parse(localStorage.getItem('ssam:years')), current: 2026 })));
    await at('2027-03-03');
    await enter(page, 'settings', 'roster');
    assert((await text(S)).includes('2027학년도 명단이라면'), '안내 없음');
  }],
  ['저장 공간이 꽉 찼을 때 명렬표를 넣으면 「정했어요」가 아니라 저장하지 못했다고 알림, 저장되면 「정했어요」', async () => {
    const put = async () => {
      await page.setInputFiles(`${S} #rosterFile`, { name: '명렬표.csv', mimeType: 'text/csv', buffer: Buffer.from('\ufeff번호,이름\n1,김하늘\n2,이바다\n4,박솔빛\n') });
      await page.click('#rosterOk');
      await page.waitForTimeout(300);
      return (await page.$$eval('.toast', l => l.map(x => x.textContent))).join();
    };
    await page.evaluate(() => { const o = Storage.prototype.setItem; window.__full = true; Storage.prototype.setItem = function (k, v) { if (window.__full && k === 'ssam:class') { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; } return o.call(this, k, v); }; });
    const bad = await put();
    assert(/저장하지 못했어요/.test(bad) && !/정했어요/.test(bad), bad);
    await page.evaluate(() => { window.__full = false; });
    const good = await put();
    assert(/학생 4명으로 정했어요/.test(good), good);
    const c = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:class')));
    assert(c.count === 4 && c.except.join() === '3', JSON.stringify(c));
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' / ')); }]
]);
await t.close();
