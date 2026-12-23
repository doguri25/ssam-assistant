/* 공휴일 표를 규칙으로 다시 셈해 맞춰 봄: 양력 고정일 + 음력(설날·부처님오신날·추석) + 대체공휴일.
   선거일처럼 규칙으로 셀 수 없는 날은 따로 적음 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLIDAYS, addDays, weekday, dayIssues } from '../../web/core/calendar.js';

const lunar = new Intl.DateTimeFormat('en-u-ca-dangi', { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const lunarDay = (y, md) => { for (let d = `${y}-01-01`; d < `${y + 1}-01-01`; d = addDays(d, 1)) if (lunar.format(new Date(d + 'T00:00:00Z')) === md) return d; return ''; };
const ELECTION = ['2026-06-03', '2028-04-12'];

function build(y) {
  const seol = lunarDay(y, '1/1'), chu = lunarDay(y, '8/15'), out = new Set();
  const one = ['03-01', '05-01', '05-05', '07-17', '08-15', '10-03', '10-09', '12-25'].map(x => `${y}-${x}`).concat(lunarDay(y, '4/8'));
  const long = [seol, chu].map(d => [addDays(d, -1), d, addDays(d, 1)]);
  for (const d of [`${y}-01-01`, `${y}-06-06`, ...one, ...long.flat()]) out.add(d);
  const next = d => { do d = addDays(d, 1); while (out.has(d) || [0, 6].includes(weekday(d))); out.add(d); };
  // 연휴: 일요일이나 다른 공휴일과 겹치면 하루 더. 나머지: 토·일요일과 겹치면 하루 더
  for (const L of long) if (L.some(d => weekday(d) === 0 || one.includes(d))) next(L[2]);
  for (const d of one) if ([0, 6].includes(weekday(d)) && !long.flat().includes(d)) next(d);
  return out;
}

test('공휴일 표: 2026년부터 2030년 2월까지 규칙으로 셈한 날과 같음', t => {
  if (lunar.format(new Date('2028-01-27T00:00:00Z')) !== '1/1') { t.skip('음력 달력이 없는 Node'); return; }
  const want = [2026, 2027, 2028, 2029, 2030].flatMap(y => [...build(y)]).filter(d => d < '2030-03-01').concat(ELECTION).sort();
  assert.deepEqual(Object.keys(HOLIDAYS).sort(), want);
  assert.ok(dayIssues('2029-02-13').some(x => x.includes('설날')));
});
