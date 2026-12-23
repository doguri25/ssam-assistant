// AI 모델 목록 올리기(2026-12-23): 저장해 둔 예전 모델 → 이어받은 새 모델(기본 AI는 한 번만, 업무별 AI는 목록에 없을 때),
// Gemini 4세대의 생각 수준, 쓰다가 거절한 답은 버림. 교과 평어 지시문은 평범하고 두루 쓸 수 있는 말로(문장 모음·평가지 채점)
import { join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { open, run, assert, FIXTURES, recTab } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
const calls = [];
let stop = 'end_turn', reply = '확인';
const sse = ev => ({ status: 200, headers: { 'content-type': 'text/event-stream' }, body: ev.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('') });
await page.route('https://api.anthropic.com/**', async r => {
  const body = JSON.parse(r.request().postData()), c = body.messages[0].content;
  const prompt = typeof c === 'string' ? c : c.filter(x => x.type === 'text').map(x => x.text).join('\n');
  calls.push({ p: 'claude', model: body.model, body, prompt });
  await r.fulfill(sse([{ type: 'content_block_delta', delta: { type: 'text_delta', text: typeof reply === 'function' ? reply(prompt) : reply } }, { type: 'message_delta', delta: { stop_reason: stop } }]));
});
let fin = 'STOP', gmText = '확인';
await page.route('https://generativelanguage.googleapis.com/**', async r => {
  calls.push({ p: 'gemini', model: decodeURIComponent(/models\/([^:]+):/.exec(r.request().url())[1]), body: JSON.parse(r.request().postData()) });
  await r.fulfill(sse([{ candidates: [{ content: { parts: gmText ? [{ text: gmText }] : [] }, finishReason: fin }] }]));
});
await page.route('https://api.openai.com/**', async r => { calls.push({ p: 'openai', model: JSON.parse(r.request().postData()).model }); await r.fulfill(sse([{ choices: [{ delta: { content: '확인' } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }] }])); });
await page.route('https://api.upstage.ai/**', async r => { calls.push({ p: 'upstage', model: JSON.parse(r.request().postData()).model }); await r.fulfill(sse([{ choices: [{ delta: { content: '확인' } }] }])); });

const KEYS = { claude: 'k1', gemini: 'k2', openai: 'k3', upstage: 'k4' };
/* 예전 버전이 저장해 둔 것처럼 넣고 다시 엶. mig: 이미 새 목록으로 바꾼 뒤인지 */
const boot = async ({ engine = 'claude', models = {}, roles = null, mig = false }) => {
  await page.evaluate(({ engine, models, roles, mig, KEYS }) => {
    localStorage.setItem('ssam:engine', JSON.stringify({ engine, models, keys: KEYS, remember: true })); sessionStorage.setItem('ssam:keys', JSON.stringify(KEYS));
    if (!mig) localStorage.removeItem('ssam:mig:models');
    if (roles) localStorage.setItem('ssam:ai-roles', JSON.stringify(roles)); else localStorage.removeItem('ssam:ai-roles');
  }, { engine, models, roles, mig, KEYS });
  await page.reload(); await page.waitForFunction(() => window.SSAM && window.SSAM.ai && window.SSAM.aiRoles);
};
/* 앱의 AI 부르기 → { text } 또는 { err: 코드 } */
const ask = (o = {}) => page.evaluate(async o => { const ai = await import('./core/ai.js'); try { const r = await ai.generate('[시험] 한마디', o); return { text: r && r.text != null ? r.text : r }; } catch (e) { return { err: e.code }; } }, o);
const last = p => calls.filter(c => c.p === p).at(-1);
const PLAIN = '어느 반 어느 수업에나 맞는 평범하고 쉬운 말로 씁니다';

await page.goto(url); await page.waitForTimeout(300);
await run('fix1226-ai-models', [
  ['예전에 고른 모델은 네 회사 모두 이어받은 새 모델로 부름(저장값도 바뀜)', async () => {
    const OLD = { claude: 'claude-opus-5-5', gemini: 'gemini-3.1-pro-preview', openai: 'gpt-6-sol', upstage: 'solar-pro2' };
    const NEW = { claude: 'claude-opus-5-6', gemini: 'gemini-4-neon', openai: 'gpt-6.2-sol', upstage: 'solar-pro4' };
    for (const engine of Object.keys(OLD)) {
      await boot({ engine, models: OLD });
      const r = await ask();
      assert(!r.err && last(engine).model === NEW[engine], engine + ' ' + JSON.stringify(r) + ' ' + (last(engine) || {}).model);
    }
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ssam:engine')).models);
    assert(JSON.stringify(saved) === JSON.stringify(NEW), JSON.stringify(saved));
  }],
  ['지금도 고를 수 있는 모델(Gemini 3.8 Flash)과, 바꾼 뒤에 직접 넣은 예전 모델은 그대로', async () => {
    await boot({ engine: 'gemini', models: { gemini: 'gemini-3.8-flash' } });
    await ask(); assert(last('gemini').model === 'gemini-3.8-flash', last('gemini').model);
    await boot({ engine: 'claude', models: { claude: 'claude-sonnet-5-5' }, mig: true });
    await ask(); assert(last('claude').model === 'claude-sonnet-5-5', last('claude').model);
  }],
  ['업무별 AI에 정해 둔 예전 모델도 새 모델로(「기본 AI로」 떨어지지 않음), AI 줄 이름도', async () => {
    await boot({ roles: { review: { engine: 'openai', model: 'gpt-6-sol' }, tasks: { grade: { main: { engine: 'claude', model: 'claude-opus-5-5' }, reviewOn: true, review: null } } } });
    await ask({ task: 'grade' }); assert(last('claude').model === 'claude-opus-5-6', last('claude').model);
    await ask({ task: 'grade', role: 'review' }); assert(last('openai').model === 'gpt-6.2-sol', last('openai').model);
    const row = await page.evaluate(async () => (await import('./core/ai-roles.js')).rowText('grade'));
    assert(row === 'AI: Claude Opus 5.6 · 검토: GPT-6.2 Sol', row);
  }],
  ['모델 고르기: 회사마다 새 목록, 끝난 모델은 없음', async () => {
    const list = await page.evaluate(() => Object.fromEntries(window.SSAM.ai.providers().map(p => [p.id, p.models.map(m => m[0])])));
    assert(list.claude[0] === 'claude-sonnet-5-6' && list.gemini[0] === 'gemini-helium' && list.openai[0] === 'gpt-6-luna' && list.upstage[0] === 'solar-pro4', JSON.stringify(list));
    assert(!/(opus|sonnet)-5-5|solar-pro[23]|gpt-5\.4|3\.1-pro/.test(JSON.stringify(list)), JSON.stringify(list));
  }],
  ['Gemini 4세대는 생각 수준을 정해 보내고(글쓰기 낮게·채점 보통) 3.8 Flash는 예전 그대로', async () => {
    await boot({ engine: 'gemini' });
    const lv = () => { const g = last('gemini').body.generationConfig; return g && g.thinkingConfig.thinkingLevel; };
    await ask(); assert(last('gemini').model === 'gemini-helium' && lv() === 'LOW', last('gemini').model + ' ' + lv());
    await ask({ careful: true }); assert(lv() === 'MEDIUM', lv());
    await boot({ engine: 'gemini', models: { gemini: 'gemini-3.8-flash' } });
    await ask(); assert(!last('gemini').body.generationConfig, JSON.stringify(last('gemini').body).slice(0, 200));
  }],
  ['쓰다가 거절한 답은 쓰지 않음(반쪽 글이 저장되지 않게), Gemini가 막은 답도 「빈 답」이 아니라 거절', async () => {
    fin = 'SAFETY'; gmText = '';
    let r = await ask(); assert(r.err === 'refused', JSON.stringify(r)); fin = 'STOP'; gmText = '확인';
    await boot({});
    stop = 'refusal'; reply = '글을 쓰다가 멈';
    r = await ask(); assert(r.err === 'refused', JSON.stringify(r)); stop = 'end_turn';
    const msg = await page.evaluate(() => window.SSAM.ai.errMsg('refused', { provider: 'gemini' }));
    assert(msg.startsWith('Gemini API가 이 내용으로는'), msg);
  }],
  ['문장 모음 지시문: 평범하고 두루 쓸 수 있는 말로, 예전의 이상적인 수업 장면을 시키는 말은 없음', async () => {
    let k = 0; const syl = n => String.fromCharCode(0xAC00 + (n % 399) * 28);
    reply = p => (p.includes('평어 문장을 정확히') ? Array.from({ length: 60 }, (_, j) => `${syl(++k * 7)}${syl(j * 5 + k)} 낱말의 뜻을 알고 문장에 알맞게 씀.`).join('\n') : '[]');
    await page.click('nav.app-side [data-menu-go="evaluate"]'); await recTab(page, 'pyeongeo');
    await page.waitForFunction(() => [...document.querySelectorAll('#srcPaste, [data-pyv="pool"]')].some(e => e.checkVisibility()));
    if (await page.isVisible('[data-pyv="pool"]')) await page.click('[data-pyv="pool"]');
    await page.click('#srcPaste');
    await page.fill('#pasteBox', await page.getAttribute('#pasteBox', 'placeholder'));
    await page.click('#pasteGo'); await page.keyboard.press('Escape');
    await page.waitForSelector('#units .unit'); await page.click('#units .unit');
    calls.length = 0;
    await page.click('#pane [data-act="genUnit"]');
    const end = Date.now() + 8000;
    while (calls.filter(c => c.prompt && c.prompt.includes('평어 문장을 정확히')).length < 4 && Date.now() < end) await page.waitForTimeout(100);
    const ps = calls.filter(c => c.prompt && c.prompt.includes('평어 문장을 정확히')).map(c => c.prompt);
    if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(ps));
    assert(ps.length >= 4, '요청 ' + ps.length);
    for (const p of ps) { assert(p.includes(PLAIN), p.slice(0, 300)); assert(!/협력, 태도와 습관, 실생활 적용|새로운 상황에 적용|창의적으로 넓히|구체적인 활동과 행동이 드러나게/.test(p), p.slice(400, 1800)); }
  }],
  ['평가지 채점 평어: 섞어서·평가계획 위주는 평범한 말, 평가지 위주는 근거에 없는 장면만 막음', async () => {
    reply = p => (p.includes('수행평가를 채점하는') ? JSON.stringify({ score: 80, summary: '바르게 풀었음', evidence: ['풀이가 맞음'], strengths: '꼼꼼함', improve: '검산', unreadable: false })
      : JSON.stringify([...p.matchAll(/^- (\d+)번/gm)].map(m => ({ no: +m[1], score: 80, text: `${m[1]}번째로 수를 바르게 계산하고 풀이를 차례대로 씀.` }))));
    await page.evaluate(() => localStorage.setItem('ssam:grset', JSON.stringify({ maskOn: false, mask: [] })));
    await page.reload(); await page.waitForTimeout(400);
    await page.click('nav.app-side [data-menu-go="evaluate"]'); await recTab(page, 'gr'); await page.waitForSelector('#grDrop');
    const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('#grDrop')]);
    await fc.setFiles([1, 2].map(i => ({ name: `sheet-${i}.png`, mimeType: 'image/png', buffer: readFileSync(join(FIXTURES, `sheet-${i}.png`)) })));
    await page.waitForFunction(() => document.querySelector('#grSetup').textContent.includes('학생 2명'));
    await page.fill('#grTitle', '세 자리 수 덧셈'); await page.dispatchEvent('#grTitle', 'input');
    calls.length = 0;
    await page.click('[data-gr="start"]');
    const end = Date.now() + 15000; const wr = () => calls.filter(c => c.prompt && c.prompt.includes('수준으로 판정되었습니다'));
    while (!wr().length && Date.now() < end) await page.waitForTimeout(100);
    assert(wr().length && wr().every(c => c.prompt.includes(PLAIN)), wr().length + '번');
  }],
  ['페이지 오류 없음', async () => { assert(!errors.length, errors.join(' | ')); }]
]);
await t.close();
