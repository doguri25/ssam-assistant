/* 0.42.0 화면 단계(스펙 2026-12-22-ui-system-design): 왼쪽 끝선, 오늘 화면 두 칸, 한 교시 두 줄, 근거 칸은 실제 폭으로, 되묻는 창(core/ask.js), 본문 건너뛰기, 못 누르는 단추 */
import { open, run, assert } from './helpers.mjs';
const { page, url, errors, close } = await open({ width: 1440, height: 900 });
const go = async (m, t) => { await page.evaluate(([m, t]) => import('./core/shell.js').then(s => s.go(m, t || undefined)), [m, t]); await page.waitForTimeout(250); };
const box = sel => page.locator(sel).first().boundingBox();
await page.goto(url); await page.waitForSelector('.hm-head');
await page.click('[data-tour="start"]'); // 체험 자료로
await Promise.all([page.waitForEvent('load'), page.locator('.sheet button.primary').first().click()]);
await page.waitForSelector('.hm-head'); await page.waitForTimeout(400); await page.keyboard.press('Escape');

await run('fix1224-ui', [
  ['오늘 화면: 오늘 수업이 넓은 왼쪽 칸, 기한·출석은 오른쪽에 위아래로 — 읽는 차례도 같음', async () => {
    const t = await box('.hm-today'), g = await box('.hm-gm'), c = await box('.hm-camp');
    assert(t.x < g.x && t.width > g.width * 1.3, `너비 ${t.width} / ${g.width}`);
    assert(Math.abs(g.x - c.x) < 1 && c.y > g.y + g.height, '출석이 기한 아래가 아님');
    assert(Math.abs(t.y - g.y) < 1, '머리가 안 맞음');
    const order = await page.$$eval('.hm-cards>*', l => l.map(e => ['hm-today', 'hm-gm', 'hm-camp'].find(k => e.classList.contains(k))).join());
    assert(order === 'hm-today,hm-gm,hm-camp', order);
    assert(c.height < 260 && g.height < 260, `빈 카드 ${g.height} ${c.height}`);
  }],
  ['오늘 수업: 한 교시는 84px 안쪽, 단추는 오른쪽 한 줄, 다섯 교시가 한 화면에', async () => {
    await go('class', 'today');
    const r = await page.$$eval('.cls-lesson', l => l.map(e => { const b = e.getBoundingClientRect(), k = [...e.children].map(x => x.getBoundingClientRect()); return { h: b.height, bottom: b.bottom, y: k.map(x => x.top + x.height / 2) }; }));
    assert(r.length >= 5, `교시 ${r.length}`);
    for (const x of r) { assert(x.h <= 84, `교시 높이 ${x.h}`); assert(Math.max(...x.y) - Math.min(...x.y) < 4, `한 줄이 아님 ${x.y}`); }
    assert(r[4].bottom <= 900, `다섯째 교시 ${r[4].bottom}`);
  }],
  ['주간학습안내: 칸 테두리는 표 선만, 고르면 초점 테두리', async () => {
    await go('class', 'weekly');
    const c = await page.$eval('.cls-week textarea', e => getComputedStyle(e).borderTopColor);
    assert(/, 0\)$|transparent/.test(c), c);
    await page.locator('.cls-week textarea').first().focus();
    const f = await page.$eval('.cls-week textarea', e => getComputedStyle(e).borderTopColor);
    assert(!/, 0\)$/.test(f), '초점 테두리 없음 ' + f);
  }],
  ['생활기록부 네 탭과 다른 화면의 왼쪽 끝선이 같음(1440·1920)', async () => {
    for (const w of [1440, 1920]) {
      await page.setViewportSize({ width: w, height: 900 });
      await go('evaluate', 'board'); const base = (await box('.eb-head h2')).x;
      for (const [tab, sel] of [['pyeongeo', '.py-page .rw-list'], ['gr', '#grSetup'], ['cc', '#ccSetup'], ['hk', '#hkList']]) {
        await go('evaluate', tab); const x = (await box(sel)).x, s = (await box('.rec-switch')).x;
        assert(Math.abs(x - base) <= 1 && Math.abs(x - s) <= 34, `${w} ${tab}: ${x} / ${base} / ${s}`);
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }],
  ['큰 글자·좁은 창: 근거가 글 칸을 덮지 않음(행특·교과 평어)', async () => {
    for (const [w, size] of [[1366, 'xl'], [1366, 'normal'], [1180, 'big'], [1024, 'normal']]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.evaluate(s => import('./core/size.js').then(m => m.setSize(s)), size);
      for (const [tab, root] of [['hk', '#hkView'], ['pyeongeo', '.py-page']]) {
        await go('evaluate', tab);
        const r = await page.evaluate(q => { const v = document.querySelector(q), a = v.querySelector('.rw-main'), b = v.querySelector('.rw-side'); const R = e => { const x = e.getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom]; };
          return { a: R(a), b: R(b), art: Math.max(...[...a.querySelectorAll('*')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect().right)) }; }, root);
        const beside = r.b[1] < r.a[3] - 1;
        if (beside) { assert(r.art <= r.b[0] + 1, `${w} ${size} ${tab}: 글 ${r.art} > 근거 ${r.b[0]}`); assert(r.a[2] - r.a[0] > 300, `${w} ${size} ${tab}: 글 칸 ${r.a[2] - r.a[0]}`); }
        else assert(r.b[1] >= r.a[3] - 1, '겹침');
      }
    }
    await page.evaluate(() => import('./core/size.js').then(m => m.setSize('normal'))); await page.setViewportSize({ width: 1440, height: 900 });
  }],
  ['나란한 고르기·글·날짜 칸은 높이가 같음', async () => {
    await go('etc', 'minutes');
    const h = await page.$$eval('.yp-f>:is(input,select).field', l => [...new Set(l.filter(e => e.offsetWidth).map(e => Math.round(e.getBoundingClientRect().height)))]);
    assert(h.length === 1, h.join());
  }],
  ['되묻는 창: 하는 일을 말하는 단추, 처음 초점은 그대로 두기, Esc·바깥 누름은 그대로, 닫으면 누른 단추로', async () => {
    await page.focus('#menuBtn, .app-top button');
    const call = o => page.evaluate(o => { window.__r = null; import('./core/ask.js').then(m => m.ask(o)).then(v => { window.__r = v; }); }, o);
    const got = async v => { await page.waitForFunction(() => window.__r !== null); assert(await page.evaluate(() => window.__r) === v, `답이 ${v}가 아님`); assert(await page.locator('dialog.ask').count() === 0, '창이 남음'); };
    const was = await page.evaluate(() => document.activeElement.outerHTML.slice(0, 60));
    await call({ title: '「<독서> 토론」을 지울까요?', text: '되돌릴 수 없어요.', ok: '지우기' }); await page.waitForSelector('dialog.ask[open]');
    assert((await page.textContent('dialog.ask h3')) === '「<독서> 토론」을 지울까요?', '제목');
    assert((await page.locator('dialog.ask button').allTextContents()).join() === '그대로 두기,지우기', '단추');
    assert(await page.evaluate(() => document.activeElement.dataset.ask) === '0', '처음 초점');
    await page.keyboard.press('Enter'); await got(false);
    assert(await page.evaluate(() => document.activeElement.outerHTML.slice(0, 60)) === was, '초점이 돌아가지 않음');
    await call({ title: '지울까요?', ok: '지우기' }); await page.click('dialog.ask [data-ask="1"]'); await got(true);
    await call({ title: '지울까요?', ok: '지우기' }); await page.keyboard.press('Escape'); await got(false);
    await call({ title: '지울까요?', ok: '지우기' }); await page.waitForSelector('dialog.ask[open]'); await page.mouse.click(20, 20); await got(false);
  }],
  ['되묻는 창의 Esc는 뒤에 뜬 창을 닫지 않음', async () => {
    await page.evaluate(() => { window.SSAM.openSheet('<h3>뒤 창</h3><button class="btn" id="zzB">단추</button>'); window.__r = null; import('./core/ask.js').then(m => m.ask({ title: '바꿀까요?', ok: '바꾸기', danger: false })).then(v => { window.__r = v; }); });
    await page.waitForSelector('dialog.ask[open]');
    assert(await page.evaluate(() => document.activeElement.dataset.ask) === '1', '위험하지 않은 일은 하기에 초점');
    await page.keyboard.press('Escape'); await page.waitForFunction(() => window.__r === false);
    assert(await page.locator('#zzB').isVisible(), '뒤 창도 닫힘');
    await page.evaluate(() => window.SSAM.closeSheet());
  }],
  ['처음 Tab은 「본문으로 건너뛰기」, 누르면 본문으로', async () => {
    await page.reload(); await page.waitForSelector('.hm-head'); await page.waitForTimeout(300);
    await page.evaluate(() => { document.activeElement.blur(); }); await page.focus('#skipLink');
    const b = await box('#skipLink'); assert(b.y >= 0, `안 보임 ${b.y}`);
    await page.keyboard.press('Enter'); await page.waitForTimeout(100);
    assert(await page.evaluate(() => document.activeElement.id) === 'app', '본문으로 안 감');
    assert((await box('#skipLink')).y < 0, '남아 있음');
    assert(await page.isVisible('.hm-head'), '화면이 바뀜');
  }],
  ['못 누르는 단추는 색 단추도 옅은 회색(누를 수 있어 보이지 않게)', async () => {
    await go('etc', 'docedit');
    const c = await page.evaluate(() => { const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = '만들기'; const box = document.querySelector('section[data-menu="etc"]'); box.append(b); const on = getComputedStyle(b).backgroundColor; b.disabled = true; b.style.transition = 'none'; const off = getComputedStyle(b).backgroundColor; b.remove(); return [on, off]; });
    assert(c[0] !== c[1], c.join());
  }],
  ['설정: 저장하지 않은 값은 옆 칸을 저장하거나 다른 탭에 다녀와도 그대로, 저장하면 표시가 사라짐', async () => {
    const note = k => page.isVisible(`[data-unsaved="${k}"]`);
    await go('settings', 'purchase');
    await page.fill('#limitWon', '3000000'); await page.fill('#meetCap', '45000');
    assert(await note('limit') && await note('cap'), '표시 없음');
    await page.click('[data-set="saveLimit"]');
    assert(await page.inputValue('#meetCap') === '45000' && !(await note('limit')) && await note('cap'), '옆 칸 값이 사라짐');
    await go('settings', 'school'); await page.fill('#schName', '새싹초등학교');
    await go('settings', 'purchase');
    assert(await page.inputValue('#meetCap') === '45000', '다른 탭에 다녀오니 사라짐');
    await page.click('[data-set="saveMeetCap"]'); assert(!(await note('cap')), '저장했는데 표시가 남음');
    await go('settings', 'school');
    assert(await page.inputValue('#schName') === '새싹초등학교' && await note('school'), '학교 이름이 사라짐');
    await page.click('[data-set="saveSchool"]'); assert(!(await note('school')), '저장했는데 표시가 남음(학교)');
  }],
  ['긴 화면 아래쪽의 숨은 글자(.sr-only)가 문서를 늘려 화면이 통째로 밀리지 않음', async () => {
    await page.evaluate(() => import('./core/shell.js').then(m => m.go('home'))); await page.waitForSelector('.hm-head');
    const r = await page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = '<div style="height:4000px"></div><span class="sr-only">숨은 글자</span>'; document.querySelector('section[data-menu="home"]').append(d);
      const el = document.scrollingElement, h = el.scrollHeight; d.lastChild.scrollIntoView(); const y = el.scrollTop, app = document.getElementById('app').scrollTop; d.remove(); return { h, ih: innerHeight, y, app }; });
    assert(r.h <= r.ih && r.y === 0 && r.app > 0, JSON.stringify(r));
  }],
  ['페이지 오류 없음', async () => assert(!errors.length, errors.join(' | '))],
]);
await close();
