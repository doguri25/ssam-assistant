// 0.41.0 화면: 빠른 찾기(Ctrl+K — 화면·바로 하기·저장한 것·학생 번호·초성·쌤에게 물어보기), 글자 크기, 가운데 창 키보드, 화면마다 보던 자리,
// 「오늘」·「오늘 수업」 공문 줄 → 그 공문, 글 칸이 쓰는 만큼 커짐. 글은 모두 지어낸 것
import { open, run, assert } from './helpers.mjs';
const T = await open({ width: 1366, height: 900 });
const { page, url, errors } = T;
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
await page.addInitScript(([due]) => {
  if (localStorage.getItem('ssam:zz')) return;
  localStorage.setItem('ssam:zz', '1');
  const set = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
  set('class', { count: 5, except: [3] });
  set('gongmun:list', Array.from({ length: 6 }, (_, i) => ({ id: 'gm' + i, title: i === 5 ? '새싹 독서 행사 신청' : `지어낸 공문 ${i + 1}`, text: '글', at: 1000 + i, due, tasks: [], kinds: [], done: false })));
}, [day(2)]);
await page.goto(url); await page.waitForSelector('.hm-head');
const here = () => page.evaluate(() => { const h = window.SSAM.here(); return `${h.menu}/${h.tab}`; });
const F = '#findRoot:not([hidden])';
const type = async q => { await page.keyboard.press('Control+k'); await page.waitForSelector(F); await page.fill('#findInput', q); };
const titles = () => page.$$eval(`${F} .fi-row b`, l => l.map(x => x.textContent));
await run('fix1223-ui', [
  ['Ctrl+K로 열고 처음엔 바로 하기, Esc로 닫으면 누르던 곳으로', async () => {
    await page.click('#findTop'); await page.waitForSelector(F);
    assert((await titles()).includes('한 달 달력 보기') && !(await titles()).some(t => t.includes('물어보기')), (await titles()).join());
    assert(await page.evaluate(() => document.activeElement.id) === 'findInput', '초점');
    await page.keyboard.press('Escape');
    assert(!(await page.isVisible('#findRoot')) && await page.evaluate(() => document.activeElement.id) === 'findTop', '닫고 돌아옴');
  }],
  ['화면 찾기: 「주간」 Enter → 주간학습안내, 다르게 부르는 말 「에듀파인」 → 품의, 초성 「ㅎㅇㄹ」 → 회의록', async () => {
    await type('주간'); assert((await titles())[0] === '주간학습안내', (await titles()).join());
    await page.keyboard.press('Enter'); await page.waitForFunction(() => window.SSAM.here().tab === 'weekly');
    assert(await here() === 'class/weekly' && !(await page.isVisible('#findRoot')), await here());
    await type('에듀파인'); assert((await titles()).includes('새 품의'), (await titles()).join()); await page.keyboard.press('Escape');
    await type('ㅎㅇㄹ'); assert((await titles())[0] === '회의록', (await titles()).join()); await page.keyboard.press('Escape');
  }],
  ['저장한 것: 공문 제목으로 찾아 누르면 그 공문이 보임(표시)', async () => {
    await type('독서 행사'); await page.waitForSelector(`${F} .fi-row:has-text("새싹 독서 행사 신청")`);
    await page.click(`${F} .fi-row:has-text("새싹 독서 행사 신청")`);
    await page.waitForSelector('[data-gm-id="gm5"].spot');
    assert(await here() === 'etc/gongmun', await here());
    const b = await page.locator('[data-gm-id="gm5"]').boundingBox(); assert(b.y > 0 && b.y < 900, '보임 ' + b.y);
  }],
  ['학생 번호: 「5번」 → 관찰 메모, 결번(3번)·명단 밖(9번)은 없음', async () => {
    await type('3번'); assert(!(await titles()).some(t => t.startsWith('3번 관찰')), '결번'); await page.keyboard.press('Escape');
    await type('9번'); assert(!(await titles()).some(t => t.startsWith('9번 관찰')), '밖'); await page.keyboard.press('Escape');
    await type('5번'); assert((await titles())[0].startsWith('5번 관찰 메모'), (await titles()).join());
    await page.keyboard.press('Enter'); await page.waitForFunction(() => window.SSAM.here().tab === 'hk');
  }],
  ['↑↓로 고르기, 없는 말은 안내와 [쌤에게 물어보기] → 채팅으로', async () => {
    await type('평가'); await page.keyboard.press('ArrowDown');
    assert(await page.getAttribute('#findInput', 'aria-activedescendant') === 'fi-1' && await page.getAttribute(`${F} #fi-1`, 'aria-selected') === 'true', '아래로');
    await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
    assert((await page.textContent(`${F} [aria-selected="true"]`)).includes('물어보기'), '맨 위에서 위로 → 맨 아래'); await page.keyboard.press('Escape');
    await type('쿼카랜드'); assert((await page.textContent(`${F} .fi-none`)).includes('없어요'), '안내');
    await page.keyboard.press('Enter'); await page.waitForSelector('.chat-panel:not([hidden])');
    await page.waitForFunction(() => document.querySelector('.chat-panel').textContent.includes('쿼카랜드')); await page.keyboard.press('Escape');
  }],
  ['최근에 연 화면이 맨 위(지금 화면은 뺌)', async () => {
    await page.evaluate(() => import('./core/shell.js').then(s => { s.go('plan', 'year'); s.go('purchase', 'budget'); }));
    await page.keyboard.press('Control+k'); await page.waitForSelector(F);
    const t = await titles(); assert(t[0] === '연간계획' && !t.slice(0, 5).includes('예산'), t.join()); await page.keyboard.press('Escape');
  }],
  ['창: Tab은 창 안에서만, 닫으면 연 단추로. 창이 떠 있으면 찾기를 열지 않음', async () => {
    await page.evaluate(() => import('./core/shell.js').then(s => s.go('home'))); await page.click('.hm-month'); await page.waitForSelector('#sheetRoot .sheet');
    for (let i = 0; i < 60; i++) await page.keyboard.press('Tab');
    assert(await page.evaluate(() => document.getElementById('sheetRoot').contains(document.activeElement)), '창 밖으로 나감');
    assert(await page.getAttribute('#sheetRoot .sheet', 'aria-labelledby'), '창 이름');
    await page.keyboard.press('Control+k'); assert(!(await page.isVisible('#findRoot')), '창 위에 찾기');
    await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('sheetRoot').childElementCount);
    assert(await page.evaluate(() => document.activeElement.classList.contains('hm-month')), '연 단추로');
  }],
  ['오늘 화면 공문 줄 → 그 공문, 화면마다 보던 자리', async () => {
    const b = page.locator('.hm-gm [data-hm-gm]').last(), id = await b.getAttribute('data-hm-gm');
    await b.click(); await page.waitForSelector(`[data-gm-id="${id}"].spot`);
    await page.evaluate(() => { document.getElementById('app').scrollTop = 500; });
    const y = await page.evaluate(() => document.getElementById('app').scrollTop); assert(y > 100, '내릴 것 없음');
    await page.click('#menuTabs [data-tab="minutes"]'); assert(await page.evaluate(() => document.getElementById('app').scrollTop) === 0, '새 화면은 맨 위');
    await page.click('#menuTabs [data-tab="gongmun"]'); assert(Math.abs(await page.evaluate(() => document.getElementById('app').scrollTop) - y) < 3, '보던 자리');
  }],
  ['저장한 것 종류마다: 제목으로 찾아 누르면 그것이 열림(쪽지·가정통신문·회의록·활동지·단원평가·품의·연간계획·행사계획·결과 보고·기초학력·예산·템플릿)', async () => {
    await page.evaluate(async () => {
      const im = p => import('./menus/' + p + '.js'), set = (k, v) => localStorage.setItem('ssam:' + k, JSON.stringify(v));
      const [mn, am, um, yr, ev, cp, bg, lib] = await Promise.all(['etc/minutes-model', 'evaluate/activity/activity-model', 'evaluate/unit/unit-model', 'plan/year-model', 'plan/event-model', 'class/camp-model', 'purchase/budget-model', 'purchase/library'].map(im));
      set('msg:list', [{ id: 'm1', title: '가온 쪽지 안내', m: { title: '가온 쪽지 안내' }, edited: true, body: '가온 쪽지 안내\n지어낸 글', form: { title: '가온 쪽지 안내' }, at: 5 }]);
      set('letter:list', [{ id: 'l1', at: 5, kind: 'info', memo: '', out: { title: '가온 통신문', greeting: '', body: '지어낸 글', reply: null } }]);
      mn.saveMinutes({ ...mn.blankMinutes(), id: 'mn1', title: '가온 협의회', date: '2026-12-01', agenda: [{ t: '안건', d: '내용' }] });
      am.saveActivity({ ...am.newActivity({ title: '가온 활동지', subject: '국어' }), title: '가온 활동지' });
      const t = um.newTest({ meta: { subject: '수학', unitName: '가온 단원', grade: 3 } }); um.saveTest(t);
      yr.savePlan({ ...yr.newPlan(), name: '가온 독서교육' }); ev.saveEvent({ ...ev.newEvent(), name: '가온 운동회' });
      cp.saveCamp(cp.newCamp({ name: '가온 보충교실' })); bg.saveProject({ name: '가온 사업', amount: 100000 }); lib.saveTemplate('가온 틀', { project: '가온' });
      set('purchase:recent', [{ id: 'p1', at: 5, form: { project: '가온 물품' }, draft: null }]); set('report:list', [{ id: 'r1', title: '가온 결과', at: 5, memo: '글', sources: [], letter: { title: '가온 결과', body: '글' }, captions: [], r: { name: '가온 결과', related: [], period: { start: '', end: '', time: '' }, place: '', target: '', count: '', summary: '', sections: [], photos: [] } }]);
    });
    await page.reload(); await page.waitForSelector('.hm-head');
    const val = sel => page.waitForFunction(s => [...document.querySelectorAll(s)].some(e => e.getClientRects().length && (e.value ?? e.textContent).includes('가온')), sel, { timeout: 3000 });
    const bad = [];
    for (const [title, want, sel] of [['가온 쪽지 안내', 'etc/message', '#msgBody'], ['가온 통신문', 'etc/letter', 'section[data-menu="etc"] input'], ['가온 협의회', 'etc/minutes', 'section[data-menu="etc"] input'], ['가온 활동지', 'evaluate/activity', '.un-title'], ['가온 단원', 'evaluate/unit', '.un-title'],
      ['가온 물품', 'purchase/new', 'section[data-menu="purchase"] input'], ['가온 독서교육', 'plan/year', '#ypName, section[data-menu="plan"] input'], ['가온 운동회', 'plan/event', 'section[data-menu="plan"] input'], ['가온 결과', 'plan/report', 'section[data-menu="plan"] input'],
      ['가온 보충교실', 'class/camp', 'section[data-menu="class"] input, section[data-menu="class"] select'], ['가온 사업', 'purchase/budget', 'section[data-menu="purchase"] .m-page'], ['가온 틀', 'purchase/templates', 'section[data-menu="purchase"] .m-page']]) {
      await page.evaluate(() => import('./core/shell.js').then(s => s.go('settings', 'about')));
      await type(title);
      try { await page.click(`${F} .fi-row:has-text("${title}")`, { timeout: 2000 }); await page.waitForFunction(w => { const h = window.SSAM.here(); return `${h.menu}/${h.tab}` === w; }, want, { timeout: 2000 }); await val(sel); }
      catch (e) { bad.push(`${title}: ${await here()} ${String(e.message).split('\n')[0]}`); if (await page.isVisible('#findRoot')) await page.keyboard.press('Escape'); }
    }
    assert(!bad.length, bad.join(' | '));
  }],
  ['바로 하기: 새 단원평가·수업 아이디어·전담·학년말 마감·백업·글자 크기', async () => {
    for (const [q, sel] of [['새 단원평가', 'section[data-menu="evaluate"] .un-title'], ['수업 아이디어', '.un-title:has-text("수업 아이디어")'], ['여러 반 채점', '[data-jd="many"][aria-pressed="true"]'], ['학년말 마감', '#sheetRoot .sheet'], ['백업 파일', '[data-set="backup"]:focus'], ['글자 크게', '[data-size-pick]']]) {
      await page.evaluate(() => import('./core/shell.js').then(s => s.go('settings', 'about'))); await type(q); await page.keyboard.press('Enter');
      await page.locator(sel).filter({ visible: true }).first().waitFor({ timeout: 4000 }).catch(() => { throw new Error('안 열림: ' + q); });
      if (await page.locator('#sheetRoot .sheet').count()) { await page.keyboard.press('Escape'); await page.waitForFunction(() => !document.getElementById('sheetRoot').childElementCount); }
    }
  }],
  ['글자 크기: 크게·아주 크게가 바로 바뀌고 다시 켜도 그대로, 옆으로 넘치지 않음', async () => {
    await type('글씨'); await page.keyboard.press('Enter'); await page.waitForSelector('[data-size-pick="xl"]');
    const h = () => page.locator('.app-shell h2:visible').first().evaluate(e => e.getBoundingClientRect().height);
    const a = await h(); await page.click('[data-size-pick="xl"]'); const b = await h();
    assert(b / a > 1.15 && b / a < 1.25, `${a} → ${b}`);
    await page.reload(); await page.waitForSelector('.hm-head');
    assert(await page.evaluate(() => document.documentElement.dataset.size) === 'xl', '다시 켬');
    const M = await page.evaluate(() => import('./core/shell.js').then(s => s.MENUS.flatMap(m => (m.tabs.length ? m.tabs : [{ id: '' }]).map(t => [m.id, t.id]))));
    for (const [m, t] of M) { await page.evaluate(([m, t]) => import('./core/shell.js').then(s => s.go(m, t || undefined)), [m, t]); await page.waitForTimeout(60);
      const o = await page.evaluate(() => { const a = document.getElementById('app'); return [document.documentElement.scrollWidth - innerWidth, a.scrollWidth - a.clientWidth, document.querySelector('.app-shell').getBoundingClientRect().bottom - innerHeight]; });
      assert(o.every(x => x <= 2), `${m}/${t} 넘침 ${o}`); }
    await page.keyboard.press('Control+k'); await page.waitForSelector(F); const r = await page.locator('.fi').boundingBox(); assert(r.x >= 0 && r.x + r.width <= 1366 && r.y + r.height <= 900, '찾기 창'); await page.keyboard.press('Escape');
    await page.evaluate(() => import('./core/shell.js').then(s => s.go('settings', 'screen'))); await page.click('[data-size-pick="base"]');
    assert(await page.evaluate(() => !document.documentElement.dataset.size), '보통');
  }],
  ['글 칸: 두 줄 칸은 낮게 시작해 쓰는 만큼 커짐', async () => {
    await page.evaluate(() => import('./core/shell.js').then(s => s.go('plan', 'year')));
    const g = page.locator('#ypGoal'); const a = (await g.boundingBox()).height; assert(a < 100, '처음 ' + a);
    await g.fill(Array.from({ length: 8 }, (_, i) => `줄 ${i}`).join('\n')); const b = (await g.boundingBox()).height; assert(b > a + 60, `${a} → ${b}`);
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await T.close();
