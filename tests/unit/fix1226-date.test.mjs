import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixYear } from '../../web/core/date-input.js';

test('fixYear: 두 자리로 친 연도만 2000년대로, 나머지는 그대로', () => {
  assert.equal(fixYear('0026-12-26'), '2026-12-26');
  assert.equal(fixYear('0007-03-02'), '2007-03-02');
  for (const v of ['2026-12-26', '0202-12-26', '1999-01-01', '', '09:00']) assert.equal(fixYear(v), v);
  assert.equal(fixYear(null), '');
});
test('바뀌면 화면을 다시 그리는 날짜 칸에는 data-late가 붙음', () => {
  const src = p => readFileSync(new URL(`../../web/menus/${p}`, import.meta.url), 'utf8');
  assert.match(src('class/today.js'), /type="date" data-late id="clsDate"/);
  assert.match(src('class/setup.js'), /type="date" data-late class="field" data-start=/);
  assert.match(src('class/camp.js'), /type="date" data-late data-ss=/);
  assert.match(src('evaluate/activity/activity.js'), /'actDate', '날짜', m\.date, 'type="date" data-late'/);
});
test('날짜 칸 도움(date-input.js)을 화면에 얹음', () => {
  assert.match(readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8'), /core\/date-input\.js/);
});
