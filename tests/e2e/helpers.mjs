// 화면 시험 도우미: web/ 폴더를 작은 서버로 띄우고 Playwright로 연다
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const WEB = join(ROOT, 'web');
export const FIXTURES = join(ROOT, 'tests', 'fixtures');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

export function startServer(root = WEB) {
  const server = http.createServer(async (req, res) => {
    try {
      let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
      if (p.startsWith('..')) throw new Error('bad path');
      let f = join(root, p);
      if ((await stat(f).catch(() => null))?.isDirectory()) f = join(f, 'index.html');
      const body = await readFile(f);
      res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
      res.end(body);
    } catch (e) { res.writeHead(404); res.end('not found'); }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise(r => server.close(r)) })));
}

/* 브라우저 + 서버를 열고, 페이지 오류를 모아 둠. 끝나면 close() */
export async function open({ width = 1280, height = 860 } = {}) {
  const srv = await startServer();
  // 컨테이너 기본 로캘(C)에서는 한글 파일 이름 내려받기가 「download」로 바뀌어서 UTF-8로 띄움
  const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|net::ERR/.test(m.text())) errors.push(m.text()); });
  // 시험 중에는 바깥 글꼴을 부르지 않음
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, body: '' }));
  // 시험용 업스테이지 중계(Vercel)는 시험에서 「없음」 — 시험마다 따로 정하면 그것이 앞섬
  await page.route(/ssam-relay[\w-]*\.vercel\.app/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"available":false,"until":"2027-03-31","daily":400}' }));
  // 앱의 되묻는 창(core/ask.js)을 브라우저 확인 창과 같은 'dialog' 사건으로 알림: page.on('dialog', d => d.accept()) 그대로 씀(진짜 단추를 누름). 받는 곳이 없으면 창을 그대로 둠
  await page.exposeBinding('__asked', async (_, text) => {
    if (!page.listenerCount('dialog')) return;
    const press = n => page.locator(`dialog.ask [data-ask="${n}"]`).click();
    page.emit('dialog', { type: () => 'confirm', message: () => text, accept: () => press(1), dismiss: () => press(0) });
  });
  await page.addInitScript(() => { new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches('dialog.ask')) requestAnimationFrame(() => window.__asked([...n.querySelectorAll('h3,p')].map(x => x.textContent).join('\n'))); }).observe(document, { childList: true, subtree: true }); });
  const close = async () => { await browser.close(); await srv.close(); };
  return { page, ctx, browser, url: srv.url, errors, close };
}

/* 되묻는 창에 답한 뒤(위 'dialog' 다리가 단추를 누름) 창이 닫힐 때까지 기다림 — 바로 결과를 보는 시험에서 */
export const answered = page => page.waitForFunction(() => !document.querySelector('dialog.ask'));

/* 메뉴(·탭)로 들어가기: 앱은 켜면(새로 고침도) 「오늘」부터 보여서(스펙 2026-11-11 §1), 다른 메뉴를 시험하려면 먼저 들어감.
   세로 메뉴 버튼을 누름 — 휴대폰 폭(아래 탭)에서도 되게 화면에서가 아니라 버튼을 바로 누름. 탭을 주면 그 탭도 */
export async function enter(page, menu, tab) {
  await page.waitForFunction(m => !!document.querySelector(`nav.app-side [data-menu-go="${m}"]`), menu);
  await page.evaluate(m => document.querySelector(`nav.app-side [data-menu-go="${m}"]`).click(), menu);
  // 평가 「생활기록부」 안 탭(교과 평어·평가지 채점·창체·행특)은 생활기록부 칸 → 칸 안 전환으로(선생님이 누르는 차례)
  if (tab) await page.evaluate(t => {
    const b = document.querySelector(`#menuTabs [data-tab="${t}"]`);
    if (b) { b.click(); return; }
    const f = document.querySelector('#menuTabs [data-fold="rec"]');
    if (!f) throw new Error('탭 없음: ' + t);
    f.click();
    const r = document.querySelector(`section[data-menu="evaluate"] .rec-switch [data-rec-go="${t}"]`);
    if (!r) throw new Error('탭 없음: ' + t);
    r.click();
  }, tab);
}
/* 평가 › 생활기록부 안의 탭(pyeongeo·gr·cc·hk)으로: 가로 메뉴 「생활기록부」 → 칸 안 전환 */
export async function recTab(page, id) {
  await page.click('#menuTabs [data-fold="rec"]');
  await page.click(`section[data-menu="evaluate"] .rec-switch [data-rec-go="${id}"]`);
}

/* Claude API 가짜 응답. handler({ prompt(글 조각을 모두 이음), images(그림 수), content, body }) → 돌려줄 글,
   또는 { text, usage: { input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens }, status }(status 429면 한도) */
export async function mockClaude(page, handler) {
  await page.route('https://api.anthropic.com/**', async route => {
    const body = JSON.parse(route.request().postData());
    const c = body.messages[0].content;
    const prompt = typeof c === 'string' ? c : c.filter(x => x.type === 'text').map(x => x.text).join('\n');
    const images = typeof c === 'string' ? 0 : c.filter(x => x.type === 'image').length;
    const r = await handler({ prompt, images, content: c, body });
    const o = r && typeof r === 'object' ? r : { text: r };
    if (o.status && o.status !== 200) {
      await route.fulfill({ status: o.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'error', error: { type: o.status === 429 ? 'rate_limit_error' : 'api_error', message: 'mock' } }) });
      return;
    }
    const u = o.usage || {};
    const ev = [
      ...(o.usage ? [{ type: 'message_start', message: { usage: { input_tokens: u.input_tokens || 0, cache_creation_input_tokens: u.cache_creation_input_tokens || 0, cache_read_input_tokens: u.cache_read_input_tokens || 0, output_tokens: 1 } } }] : []),
      { type: 'content_block_delta', delta: { type: 'text_delta', text: o.text } },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, ...(o.usage ? { usage: { output_tokens: u.output_tokens || 0 } } : {}) }];
    await route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: ev.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
  });
}

/* 시험을 차례로 돌리고 결과를 찍음. 하나라도 실패하면 종료 코드 1 */
export async function run(name, cases) {
  let fail = 0;
  for (const [title, fn] of cases) {
    try { await fn(); console.log(`ok   ${name} · ${title}`); }
    catch (e) { fail++; console.log(`FAIL ${name} · ${title}\n     ${String(e && e.message || e).split('\n')[0]}`); }
  }
  console.log(`${name}: ${cases.length - fail}/${cases.length} 통과`);
  if (fail) process.exitCode = 1;
}

export function assert(cond, msg) { if (!cond) throw new Error(msg); }
