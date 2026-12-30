// 평어를 부풀리지 않게(선생님 요청 2026-12-30: 「완벽하게 용어는 사용하지 말고 단순 사실을 과장하지 않도록 실제 수행과 대조하고 관찰 가능한 구체적 표현을 사용하게 해줘」「실수 없이도 사용하지 않도록 해줘」)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLAIN_RULE, FACT_RULE, WORD_RULE, plainFact, overSpans } from '../../web/core/write-style.js';
import { normSentences, joinSentences, alignSentences } from '../../web/core/evidence.js';
import { pyeongeoPrompt, normPyeongeo } from '../../web/menus/evaluate/unit/unit-ai.js';
import { sentencePrompt, normOne } from '../../web/menus/evaluate/record/record-ai.js';
import { textReviewPrompt, normTextReview } from '../../web/core/ai-review.js';
import { fixPrompt, normFix } from '../../web/menus/evaluate/check/check-ai.js';
import { checkText, WHY_SHORT } from '../../web/menus/evaluate/check/check-rules.js';

const SRC = readFileSync(new URL('../../web/menus/evaluate/evaluate.js', import.meta.url), 'utf8');
const BAD = /완벽(?!주의)|(?:실수|오류|오답|오차)(?:가|도|는)?\s*(?:거의\s*)?없(?:이|는)/;

test('규칙 글: 쓰지 않을 말, 근거와 견주기, 눈으로 볼 수 있는 행동을 담음', () => {
  for (const w of ['완벽하게', '실수 없이', '완전히', '막힘없이', '항상']) assert.ok(WORD_RULE.includes(w), w);
  assert.ok(FACT_RULE.includes(WORD_RULE));
  assert.match(FACT_RULE, /실제로 한 일/);
  assert.match(FACT_RULE, /근거 목록[^.]*견주어/);
  assert.match(FACT_RULE, /보완할 점[^.]*해낸 것처럼 쓰지 않/);
  assert.match(FACT_RULE, /설명하거나 발표한 것이[^.]*없으면[^.]*덧붙이지 않/); // 작은 모델이 근거에 없는 「방법을 말로 설명하며」를 붙임
  assert.match(FACT_RULE, /보거나 들어서 확인할 수 있는 행동/);
  // 「이렇게 씀」 예시에는 쓰지 않을 말이 없음
  assert.equal(plainFact(FACT_RULE.split('이렇게 씀:')[1]), FACT_RULE.split('이렇게 씀:')[1]);
});

test('생활기록부 글을 쓰는 지시문은 모두 규칙을 담음(평어는 견주기까지, 행특·창체는 쓰지 않을 말)', () => {
  const list = [{ no: 1, level: 'high', good: ['분수의 덧셈'], weak: [], ev: [] }];
  assert.ok(pyeongeoPrompt('수학', list).includes(FACT_RULE));
  assert.ok(sentencePrompt({ field: 'py', text: '글', sentence: '글', list: [] }).includes(FACT_RULE));
  for (const field of ['hk', 'cc']) {
    const p = sentencePrompt({ field, text: '글', sentence: '글', list: [] });
    assert.ok(p.includes(WORD_RULE) && !p.includes(FACT_RULE), field);
  }
  assert.ok(fixPrompt({ text: '덧셈을 함.', issues: [] }).includes('부풀린 말'));
  assert.match(textReviewPrompt('gr', '', ['덧셈을 함.']), /완벽하게[^\n]*실수 없이/);
  const fn = name => { const i = SRC.indexOf(`function ${name}(`); assert.ok(i > 0, name); return SRC.slice(i, SRC.indexOf('\n}\n', i)); };
  for (const n of ['buildPrompt', 'grWritePrompt']) assert.match(fn(n), /factRule\(\)/, n);
  for (const n of ['hkPrompt', 'hkFixPrompt', 'ccPrompt', 'ccSheetRules']) assert.match(fn(n), /wordRule\(\)/, n);
  // 채점 결과(요약·근거)도 부풀리지 않은 글로 받아야 평어가 그 위에 쓰임
  assert.match(fn('grGradeParts'), /wordRule\(\)/);
});

test('수준 설명이 부풀린 말을 시키지 않음', () => {
  for (const old of ['완전히 충족', '더 정확하고 빠짐없이', '정확하고 능숙하게 해내는']) assert.ok(!SRC.includes(old), old);
});

test('plainFact: 「완벽하게」「실수 없이」를 뜻이 통하는 수수한 말로', () => {
  const T = [
    ['받아올림이 있는 덧셈을 완벽하게 계산함.', '받아올림이 있는 덧셈을 바르게 계산함.'],
    ['받아올림이 있는 덧셈을 실수 없이 계산함.', '받아올림이 있는 덧셈을 바르게 계산함.'],
    ['분수의 크기를 완벽히 비교함.', '분수의 크기를 바르게 비교함.'],
    ['덧셈을 실수 없이 완벽하게 계산함.', '덧셈을 바르게 계산함.'],
    ['덧셈을 실수 없이 정확하게 계산함.', '덧셈을 정확하게 계산함.'],
    ['받아올림을 바르게 표시하며 실수 없이 계산함.', '받아올림을 바르게 표시하며 계산함.'],
    ['완벽하고 정확하게 계산함.', '정확하게 계산함.'],
    ['정확하고 완벽하게 계산함.', '정확하고 바르게 계산함.'],
    ['완벽한 문장으로 글을 씀.', '정확한 문장으로 글을 씀.'],
    ['실수 없는 계산을 보임.', '정확한 계산을 보임.'],
    ['발음이 완벽하여 뜻이 잘 전해짐.', '발음이 정확하여 뜻이 잘 전해짐.'],
    ['완벽에 가까운 계산을 보임.', '정확한 계산을 보임.'],
    ['계산 실수 없이 문제를 해결함.', '바르게 문제를 해결함.'],
    ['맞춤법 실수 없이 문장을 씀.', '맞춤법에 맞게 문장을 씀.'],
    ['한 번의 실수도 없이 계산함.', '바르게 계산함.'],
    ['단 한 번의 실수 없이 계산함.', '바르게 계산함.'],
    ['거의 실수 없이 계산함.', '대체로 바르게 계산함.'],
    ['큰 실수 없이 계산함.', '대체로 바르게 계산함.'],
    ['실수가 거의 없이 계산함.', '대체로 바르게 계산함.'],
    ['곱셈을 실수하지 않고 계산함.', '곱셈을 바르게 계산함.'],
    ['오류 없이 그래프를 그림.', '바르게 그래프를 그림.'],
    ['나눗셈 계산에 실수가 없음.', '나눗셈 계산이 정확함.'],
    ['나눗셈 풀이에 실수가 없고 검산을 함.', '나눗셈 풀이가 정확하고 검산을 함.'],
    ['계산 과정에 실수가 거의 없으며 검산을 함.', '계산 과정이 대체로 정확하며 검산을 함.'],
    ['실수 없이도 잘 해냄.', '바르게 잘 해냄.'],
    ['꼼꼼하고 완벽하게 풀이를 정확히 적음.', '꼼꼼하고 바르게 풀이를 정확히 적음.'],
    ['리코더를 박자 실수 없이 연주함.', '리코더를 박자에 맞게 연주함.'],
    ['완벽하게 이해함. 실수 없이 계산함.', '바르게 이해함. 바르게 계산함.']
  ];
  for (const [a, b] of T) { assert.equal(plainFact(a), b, a); assert.equal(plainFact(b), b, '다시 해도 그대로: ' + b); assert.ok(!BAD.test(b), b); }
});

test('plainFact: 노력·성장을 적은 말과 보통 말은 그대로', () => {
  for (const t of ['실수를 줄이려고 풀이를 다시 살펴봄.', '실수를 두려워하지 않고 손을 들어 발표함.', '실수하지 않으려고 검산함.', '실수한 부분을 스스로 찾아 고침.', '맡은 우유 당번 일을 빠짐없이 해냄.',
    '완벽주의 성향이 있어 여러 번 고쳐 씀.', '완벽 주의가 있음.', '실수가 없도록 차분히 검산함.', '소수와 자연수, 실수의 뜻을 조사함.', '', '받아올림이 있는 덧셈을 바르게 계산함.']) assert.equal(plainFact(t), t, t);
  assert.equal(plainFact(null), '');
});

test('AI 답을 받는 곳마다 고침: 근거 문장·단원평가·한 문장·검토 제안·기재 점검 고치기', () => {
  const list = [{ id: 'e1', label: '가' }];
  const ss = normSentences([{ t: '덧셈을 완벽하게 계산함.', src: ['e1'] }, { t: '뺄셈을 실수 없이 계산함.', src: [] }], list);
  assert.equal(joinSentences(ss), '덧셈을 바르게 계산함. 뺄셈을 바르게 계산함.');
  assert.deepEqual(ss[0].src, ['e1']);
  assert.equal(alignSentences(ss, plainFact(joinSentences(ss))), ss);
  assert.equal(normPyeongeo({ students: [{ no: 1, text: '덧셈을 실수 없이 계산함.' }] })[1].text, '덧셈을 바르게 계산함.');
  assert.equal(normPyeongeo({ students: [{ no: 1, sentences: [{ t: '덧셈을 실수 없이 계산함.' }] }] })[1].text, '덧셈을 바르게 계산함.');
  assert.equal(normOne('{"t":"덧셈을 완벽하게 계산함.","src":["e1"]}', list).t, '덧셈을 바르게 계산함.');
  assert.equal(normOne('덧셈을 완벽하게 계산함.', list).t, '덧셈을 바르게 계산함.');
  assert.equal(normTextReview({ items: [{ i: 1, problem: '김', fix: '덧셈을 완벽하게 계산함.' }] }, 1)[0].fix, '덧셈을 바르게 계산함.');
  assert.equal(normFix({ text: '덧셈을 실수 없이 계산함.' }), '덧셈을 바르게 계산함.');
  const fn = name => { const i = SRC.indexOf(`function ${name}(`); return SRC.slice(i, SRC.indexOf('\n}\n', i)); };
  for (const n of ['cleanLine', 'hkClean']) assert.match(fn(n), /plainFact/, n);
});

test('기재 점검: 이미 써 둔 글의 부풀린 말을 찾아 줌', () => {
  const t = '덧셈을 완벽하게 계산하고 뺄셈을 실수 없이 계산함.';
  const got = checkText(t);
  assert.deepEqual(got.map(x => [x.kind, x.word]), [['ban', '완벽하게'], ['ban', '실수 없이']]);
  assert.equal(WHY_SHORT[got[0].why], '부풀린 말');
  assert.equal(got[0].word, t.slice(got[0].start, got[0].end));
  for (const ok of ['실수를 줄이려고 풀이를 다시 살펴봄.', '완벽주의 성향이 있어 여러 번 고쳐 씀.', '덧셈을 바르게 계산함.']) assert.deepEqual(checkText(ok), [], ok);
  assert.deepEqual(overSpans('바르게 계산함.'), []);
  assert.ok(fixPrompt({ text: t, issues: got }).includes('「완벽하게」'));
});

test('예시·안내 글에도 쓰지 않을 말이 없음', () => {
  assert.ok(!BAD.test(PLAIN_RULE));
});
