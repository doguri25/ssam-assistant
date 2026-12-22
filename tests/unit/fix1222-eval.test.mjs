/* 평가 메뉴 버그 고침(2026-12-22) — 다시 생기지 않게 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gradeCell, shortAnswers } from '../../web/menus/evaluate/unit/unit-grade.js';

const item = answer => ({ no: 1, type: 'short', answer, points: 5 });
const g = (answer, read, points) => gradeCell(item(answer), { read, points, sure: true });

test('단답 정답이 「등」으로 끝나는 낱말이면 끝 글자를 떼지 않음', () => {
  for (const a of ['평등', '1등', '일등', '자유/평등', '(예) 평등']) {
    const read = a.replace(/^\(예\) |^자유\//, ''), c = g(a, read, 5);
    assert.equal(c.pts, 5, a); assert.ok(!c.flag, `${a} → ${c.flag}`);
  }
  const wrong = g('평등', '평', 0);
  assert.equal(wrong.pts, 0, '「평」은 만점이 아님');
  assert.deepEqual(shortAnswers('평등'), ['평등']);
});

test('띄어 쓰거나 문장 부호 뒤에 붙인 「등」은 지금처럼 뗌', () => {
  assert.deepEqual(shortAnswers('평등 등'), ['평등']);
  assert.deepEqual(shortAnswers('기울기 등 '), ['기울기']);
  assert.deepEqual(shortAnswers('꾸준히 노력해야 함.등'), ['꾸준히노력해야함']);
  assert.deepEqual(shortAnswers('(예) 바이올렛이 최고 등'), ['바이올렛이최고']);
});
