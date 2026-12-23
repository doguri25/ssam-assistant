// AI 모델 목록 올리기와 평범한 평어(2026-12-23)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
globalThis.localStorage = globalThis.localStorage || (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; })();
const { renew, pick, setTaskRole, setDefaultReview, resetRoles, rowText } = await import('../../web/core/ai-roles.js');
const { PLAIN_RULE, STYLE_RULES } = await import('../../web/core/write-style.js');
const { pyeongeoPrompt } = await import('../../web/menus/evaluate/unit/unit-ai.js');
const { sentencePrompt } = await import('../../web/menus/evaluate/record/record-ai.js');
const SRC = readFileSync(new URL('../../web/menus/evaluate/evaluate.js', import.meta.url), 'utf8');

const env = (over = {}) => ({ engine: 'claude', current: { engine: 'claude', model: 'new-a' }, keys: { claude: true, openai: false }, models: { claude: ['new-a', 'new-b'] }, next: { claude: { 'old-a': 'new-a', 'old-b': 'new-b' } }, labels: { claude: 'Claude' }, modelLabels: { 'new-a': '새 모델 가 · 추천', 'new-b': '새 모델 나' }, ...over });

test('renew: 목록에서 빠진 예전 모델은 이어받은 모델로, 목록에 있거나 모르는 모델은 그대로', () => {
  assert.deepEqual(renew({ engine: 'claude', model: 'old-b' }, env()), { engine: 'claude', model: 'new-b' });
  assert.deepEqual(renew({ engine: 'claude', model: 'new-a' }, env()), { engine: 'claude', model: 'new-a' });
  assert.deepEqual(renew({ engine: 'claude', model: 'typed' }, env()), { engine: 'claude', model: 'typed' });
  // 설정 › AI에 직접 넣은 예전 모델은 목록에 들어 있으므로 바꾸지 않음
  assert.equal(renew({ engine: 'claude', model: 'old-b' }, env({ models: { claude: ['new-a', 'new-b', 'old-b'] } })).model, 'old-b');
  assert.equal(renew(null, env()), null);
  assert.equal(renew({ engine: 'claude', model: 'old-b' }, env({ next: undefined })).model, 'old-b');
});

test('업무별 AI·기본 검토 AI에 예전 모델을 정해 두었어도 새 모델로 부르고 AI 줄에도 새 이름', () => {
  resetRoles();
  setTaskRole('grade', { main: { engine: 'claude', model: 'old-b' }, reviewOn: true });
  setDefaultReview({ engine: 'claude', model: 'old-a' });
  assert.equal(pick('grade', 'main', env()).model, 'new-b');
  assert.equal(pick('grade', 'review', env()).model, 'new-a');
  assert.equal(rowText('grade', env()), 'AI: 새 모델 나 · 검토: 새 모델 가');
  resetRoles();
});

test('모델 목록: 이어받는 표(next)의 새 모델은 모두 목록에 있고, 예전 모델은 목록에 없음', () => {
  const body = SRC.slice(SRC.indexOf('const PROVIDERS = {'), SRC.indexOf('/* next: 목록에서 빠진'));
  const P = new Function(body + '; return PROVIDERS;')();
  for (const [id, p] of Object.entries(P)) {
    const ids = p.models.map(m => m[0]);
    assert.ok(ids.length >= 2 && new Set(ids).size === ids.length, id);
    for (const [from, to] of Object.entries(p.next)) { assert.ok(ids.includes(to), `${id} ${from} → ${to}`); assert.ok(!ids.includes(from), `${id} ${from}`); }
  }
  // 업스테이지가 끝낸 모델은 모두 이어받을 모델이 있음(없으면 빈 모델로 부름)
  const retired = new Function(/const UPSTAGE_RETIRED = \[[^\]]*\];/.exec(SRC)[0] + ' return UPSTAGE_RETIRED;')();
  for (const m of retired) assert.ok(P.upstage.next[m], m);
});

test('교과 평어를 쓰는 지시문은 모두 평범한 말 규칙을 담음(문장 모음·평가지 채점·단원평가·한 문장 고치기)', () => {
  const list = [{ no: 1, level: 'high', good: ['분수의 덧셈'], weak: [], ev: [] }];
  assert.ok(pyeongeoPrompt('수학', list).includes(PLAIN_RULE));
  assert.ok(sentencePrompt({ field: 'py', text: '글', sentence: '글', list: [] }).includes(PLAIN_RULE));
  // 행동특성·창체는 관찰 메모·활동으로 쓰는 글이라 그대로
  for (const field of ['hk', 'cc']) assert.ok(!sentencePrompt({ field, text: '글', sentence: '글', list: [] }).includes(PLAIN_RULE));
  assert.equal(SRC.split('window.SSAM_STYLE.PLAIN_RULE').length - 1, 2);
  // 이상적인 수업을 시키던 예전 말
  for (const old of ['새로운 상황에 적용하거나', '창의적으로 넓히거나', '실생활 적용, 성장과 변화', '구체적인 활동과 행동이 드러나게']) assert.ok(!SRC.includes(old), old);
  assert.ok(PLAIN_RULE.includes('이 규칙이 먼저') && STYLE_RULES.includes('구체적인 까닭'));
  // 모둠 토의는 써도 됨(선생님 요청) — 지어내지 말라는 활동 목록에 다시 넣지 않음
  assert.match(PLAIN_RULE, /모둠 토의나 모둠 활동[^.]*써도 되지만/);
  assert.ok(!/그 밖의 활동\([^)]*모둠/.test(PLAIN_RULE) && !/쓰지 않음: '[^']*모둠/.test(PLAIN_RULE));
});
