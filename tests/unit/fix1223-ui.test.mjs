// 0.41.0 화면(스펙 2026-12-23-ux-upgrade-design): 빠른 찾기 규칙·글자 크기·그림 글자
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { TAB_WORDS, ACTIONS, screenItems, actionItems, studentItems, search, idleGroups, pushRecentKey, chosung } from '../../web/core/find-model.js';
import { SIZES, scaleMedia } from '../../web/core/size.js';
import { ico, ICO_PATH } from '../../web/core/icons.js';
import { isYearKey } from '../../web/core/years.js';

const WEB = new URL('../../web/', import.meta.url).pathname;
const MENUS = [{ id: 'home', label: '오늘', tabs: [] }, { id: 'class', label: '학급', tabs: [{ id: 'today', label: '오늘 수업' }, { id: 'weekly', label: '주간학습안내' }] }, { id: 'etc', label: '문서·소통', tabs: [{ id: 'gongmun', label: '공문 처리' }, { id: 'minutes', label: '회의록' }] }];
const all = [...screenItems(MENUS), ...actionItems()];
const first = (q, items = all, o = {}) => { const g = search(q, items, o)[0]; return g ? g.items[0].title : ''; };

test('화면 이름·다르게 부르는 말·초성·치는 도중 글자로 찾음', () => {
  assert.equal(first('주간'), '주간학습안내');
  assert.equal(first('알림장'), '주간학습안내');
  assert.equal(first('ㅎㅇㄹ'), '회의록');
  assert.equal(first('회의ㄹ'), '회의록');
  assert.equal(chosung('단원평가'), 'ㄷㅇㅍㄱ');
  assert.deepEqual(search('쿼카랜드', all), []);
  assert.deepEqual(search('  ', all), []);
});
test('저장한 것은 제목으로, 특수 글자를 쳐도 그대로 글로만 봄', () => {
  const saved = [{ id: 's:1', group: 'saved', title: '안전 교육 실적 (2차)', sub: '공문', words: '공문', at: 1 }];
  assert.equal(first('실적 안전', [...all, ...saved]), '안전 교육 실적 (2차)');
  assert.doesNotThrow(() => search('(.*[', [...all, ...saved]));
});
test('학생 번호: 결번과 명단 밖은 없음', () => {
  const o = { count: 5, except: [3] };
  assert.ok(studentItems('5번', o).length && studentItems('5', o).every(x => x.no === 5));
  assert.deepEqual(studentItems('3번', o), []);
  assert.deepEqual(studentItems('9번', o), []);
  assert.deepEqual(studentItems('3학년', o), []);
});
test('처음 화면: 최근에 연 화면(지금 화면은 뺌)과 바로 하기', () => {
  const g = idleGroups(all, ['class/weekly', 'etc/minutes', 'no/such'], 'class/weekly');
  const t = g.flatMap(x => x.items.map(i => i.title));
  assert.equal(t[0], '회의록');
  assert.ok(!t.includes('주간학습안내') && t.includes(ACTIONS[0].title));
  assert.equal(pushRecentKey(['a', 'b'], 'b')[0], 'b');
  assert.equal(pushRecentKey(['a', 'b'], 'b').length, 2);
});
test('모든 화면에 다르게 부르는 말이 있음(탭을 더하면 함께 더하기)', () => {
  const shell = readFileSync(join(WEB, 'core/shell.js'), 'utf8');
  for (const k of Object.keys(TAB_WORDS)) { const [m, t] = k.split('/'); assert.ok(shell.includes(`'${m}'`) && (!t || shell.includes(`'${t}'`)), k); }
});
test('글자 크기: 화면 폭 조건도 같은 비율로, 다른 조건은 그대로', () => {
  assert.deepEqual(SIZES.map(s => s.id), ['base', 'big', 'xl']);
  assert.equal(scaleMedia('(max-width: 1100px)', 1.2), '(max-width: 1320px)');
  assert.equal(scaleMedia('(min-width:761px) and (max-width:900px)', 1.1), '(min-width:837.1px) and (max-width:990px)');
  assert.equal(scaleMedia('(prefers-reduced-motion: reduce)', 1.2), '(prefers-reduced-motion: reduce)');
  assert.equal(scaleMedia('print', 1.2), 'print');
});
test('글자 크기·최근 화면은 학년도와 상관없이 그대로', () => {
  assert.equal(isYearKey('size'), false);
  assert.equal(isYearKey('nav:recent'), false);
});
test('그림(ico)은 읽어 주지 않고, textContent에 넣지 않음', () => {
  assert.match(ico('x'), /aria-hidden="true"/);
  const files = []; const walk = d => { for (const e of readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (e.name !== 'vendor') walk(join(d, e.name)); } else if (e.name.endsWith('.js')) files.push(join(d, e.name)); } };
  walk(join(WEB, 'core')); walk(join(WEB, 'menus'));
  for (const f of files) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/\bico\('([\w-]+)'/g)) assert.ok(ICO_PATH[m[1]], `${f}: 없는 그림 ${m[1]}`);
    for (const line of s.split('\n')) assert.ok(!/\.(textContent|innerText|title)\s*=\s*[^;=]*\b(ico|CHEV)\(/.test(line), `${f}: ${line.trim().slice(0, 90)}`);
  }
});
