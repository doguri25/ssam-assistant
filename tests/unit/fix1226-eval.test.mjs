// 열 번째 버그 찾기(2026-12-23) — 평가: 채점한 단원평가에 답안을 다시 넣거나 문항을 더할 때(unit-grade rekey·blankCells),
// 두 창에서 같은 자료를 고칠 때 합치기(evaluate.js merge3·patchTo), 두 줄 머리 수준 표(subject-model), 두 단·작은 문항 정답표(unit-key). 글·이름은 모두 지어낸 것
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rekey, blankCells, gradeCell, studentTotal, needsCheck } from '../../web/menus/evaluate/unit/unit-grade.js';

const it = (no, type, answer, points) => ({ no, type, answer, points });
/* 3명: 1번은 단답 「빗물」을 AI가 맞다고 보고 선생님이 [확인], 2번은 서술형 점수를 선생님이 5점으로 고침, 3번은 채점 전 */
function graded() {
  const t = { key: { items: [it(1, 'choice', '③', 5), it(2, 'short', '비', 5), it(3, 'essay', '까닭', 5)] }, students: [1, 2, 3].map(no => ({ no, status: no < 3 ? 'done' : 'idle', items: {} })) };
  const g = (s, no, read, points) => { s.items[no] = gradeCell(t.key.items[no - 1], { read, points, sure: true }); };
  const [a, b] = t.students;
  g(a, 1, '③', 5); g(a, 2, '빗물', 5); a.items[2].ok = true; g(a, 3, '잘 씀', 5);
  g(b, 1, '③', 5); g(b, 2, '비', 5); g(b, 3, '잘 씀', 4); b.items[3].manual = true; b.items[3].pts = 5;
  a.items[3].ok = b.items[3].ok = true; // 서술형은 늘 확인할 칸이라 확인해 둔 것으로
  return t;
}
const checks = s => Object.keys(s.items).filter(no => needsCheck(s.items[no])).map(Number);

test('답안 다시 넣기: 배점이 바뀐 서술형 만점은 새 배점의 만점으로, 선생님이 고친 칸도 같은 비율로', () => {
  const t = graded(), prev = t.key.items;
  t.key = { items: [it(1, 'choice', '③', 10), it(2, 'short', '비', 5), it(3, 'essay', '까닭', 10)] };
  assert.deepEqual(rekey(t, prev), []);
  assert.deepEqual(t.students[0].items[3].pts, 10);
  assert.deepEqual(t.students[1].items[3].pts, 10);
  assert.deepEqual([1, 2].map(n => studentTotal(t, t.students[n - 1]).pct), [100, 100]);
});
test('답안 다시 넣기: 바뀌지 않은 문항은 AI 판단과 [확인]을 지킴', () => {
  const t = graded(), prev = t.key.items, was = JSON.stringify(t.students);
  t.key = { items: prev.map(x => ({ ...x })) };
  assert.deepEqual(rekey(t, prev), []);
  assert.equal(JSON.stringify(t.students), was);
});
test('답안 다시 넣기: 정답이 바뀐 문항만 읽은 답으로 다시 맞춤', () => {
  const t = graded(), prev = t.key.items;
  t.key = { items: [it(1, 'choice', '②', 5), it(2, 'short', '비', 5), it(3, 'essay', '까닭', 5)] };
  rekey(t, prev);
  assert.equal(t.students[0].items[1].pts, 0);
  assert.equal(t.students[0].items[2].pts, 5);
  assert.equal(t.students[0].items[2].ok, true);
});
test('채점한 뒤 생긴 문항: 말없이 0점이 아니라 「확인할 칸」, 채점 전 학생은 그대로', () => {
  const t = graded(), prev = t.key.items;
  t.key = { items: [...prev, it(4, 'choice', '②', 10)] };
  assert.deepEqual(rekey(t, prev), [4]);
  assert.deepEqual(t.students.map(checks), [[4], [4], []]);
  assert.deepEqual(t.students[2].items, {});
  // [문항 더하기]도 같게
  const u = graded(); u.key.items.push(it(4, 'short', '', 0));
  assert.equal(blankCells(u, 4), 2);
  assert.deepEqual(u.students.map(checks), [[4], [4], []]);
  assert.equal(blankCells(u, 4), 0, '이미 있는 칸은 그대로');
});
test('정답표를 처음 넣을 때(채점 전)는 아무것도 묻지 않음', () => {
  const t = graded(); t.students.forEach(s => { s.status = 'idle'; s.items = {}; });
  assert.deepEqual(rekey(t, []), []);
  assert.ok(t.students.every(s => !Object.keys(s.items).length));
});

/* evaluate.js는 화면 묶음(IIFE)이라 합치기 함수 글만 떼어 돌림 */
const src = readFileSync(new URL('../../web/menus/evaluate/evaluate.js', import.meta.url), 'utf8');
const cut = src.slice(src.indexOf('const eqJ = '), src.indexOf('/* st: { key, obj:'));
const { merge3, patchTo } = new Function(`${cut}; return { merge3, patchTo };`)();
const S = (id, memo, more = {}) => ({ id, no: +id.slice(1), memo, results: [], ...more });

test('두 창 합치기: 서로 다른 학생을 고치면 둘 다 남음', () => {
  const base = { settings: { min: 100 }, students: [S('s1', ''), S('s2', ''), S('s3', '')] };
  const mine = { ...base, students: [S('s1', '정리를 잘함'), S('s2', ''), S('s3', '')] };
  const theirs = { settings: { min: 200 }, students: [S('s1', ''), S('s2', '발표를 잘함'), S('s3', '')] };
  const all = merge3(mine, base, theirs);
  assert.deepEqual(all.students.map(s => s.memo), ['정리를 잘함', '발표를 잘함', '']);
  assert.equal(all.settings.min, 200);
});
test('두 창 합치기: 같은 칸을 둘 다 고치면 지금 쓰는 창, 지운 학생은 지워짐, 더한 학생은 더해짐', () => {
  const base = { students: [S('s1', '가'), S('s2', '나')] };
  assert.equal(merge3({ students: [S('s1', '내 글'), S('s2', '나')] }, base, { students: [S('s1', '다른 글'), S('s2', '나')] }).students[0].memo, '내 글');
  assert.deepEqual(merge3({ students: [S('s1', '가'), S('s2', '나')] }, base, { students: [S('s2', '나'), S('s3', '')] }).students.map(s => s.id), ['s2', 's3']);
  // 다른 창이 지웠어도 이 창에서 고친 학생은 남음
  assert.deepEqual(merge3({ students: [S('s1', '고침'), S('s2', '나')] }, base, { students: [S('s2', '나')] }).students.map(s => s.id), ['s1', 's2']);
});
test('두 창 합치기: 한 학생의 메모와 다른 창이 쓴 글이 함께 남음', () => {
  const base = { students: [S('s1', '가')] }, r = [{ t: '차분함.' }];
  const all = merge3({ students: [S('s1', '가나')] }, base, { students: [S('s1', '가', { results: r })] });
  assert.deepEqual([all.students[0].memo, all.students[0].results], ['가나', r]);
});
test('합친 것 옮기기: 쓰는 중인 학생 객체는 그대로 두고 달라진 칸만', () => {
  const live = { students: [S('s1', '가', { status: 'busy' }), S('s2', '')] }, a = live.students[0];
  const from = { students: [S('s1', '가'), S('s2', '')] }, to = { students: [S('s1', '가'), S('s2', '발표를 잘함'), S('s3', '')] };
  patchTo(live, from, to);
  assert.equal(live.students[0], a);
  assert.equal(a.status, 'busy');
  assert.deepEqual(live.students.map(s => s.memo), ['가', '발표를 잘함', '']);
});

/* ---------- 전담 수준 붙여 넣기: 합친 칸 때문에 머리가 두 줄인 표 ---------- */
const J = await import('../../web/menus/evaluate/subject-model.js');
const BANS = J.parseClasses('3-1 6 결번 4\n3-2 5').classes;
const lv = rows => J.parseLevels(rows, { classes: BANS, cur: '3-1' }).items.map(x => [x.ban, x.no, x.level, x.score]);

test('전담 붙여 넣기: 「수행평가」 아래 「점수·수준」인 두 줄 머리 — 점수를 번호로 읽어 다른 학생에게 넣지 않음', () => {
  assert.deepEqual(lv([['번호', '성명', '수행평가', ''], ['', '', '점수', '수준'], ['1', '김하늘', '6', '상'], ['2', '이바다', '3', '중'], ['3', '한가람', '2', '하']]),
    [['3-1', 1, 'high', 6], ['3-1', 2, 'mid', 3], ['3-1', 3, 'low', 2]]);
  assert.deepEqual(lv([['반', '번호', '수행평가', ''], ['', '', '점수(10점)', '수준'], ['3-1', '1', '6', '상'], ['', '2', '3', '중'], ['3-2', '1', '2', '하']]),
    [['3-1', 1, 'high', 6], ['3-1', 2, 'mid', 3], ['3-2', 1, 'low', 2]]);
  // 반마다 머리가 되풀이되는 표
  assert.deepEqual(lv([['3학년 1반'], ['번호', '성명', '수행평가', ''], ['', '', '점수', '수준'], ['1', '김하늘', '5', '상'], ['3학년 2반'], ['번호', '성명', '수행평가', ''], ['', '', '점수', '수준'], ['1', '이바다', '3', '하']]),
    [['3-1', 1, 'high', 5], ['3-2', 1, 'low', 3]]);
});
test('전담 붙여 넣기: 두 줄 머리에서 적어 둔 수준이 점수로 나눈 수준보다 먼저', () => {
  assert.deepEqual(lv([['번호', '성명', '수행평가 결과', ''], ['', '', '점수', '수준'], ['1', '김하늘', '95', '중'], ['2', '이바다', '60', '상']]), [['3-1', 1, 'mid', 95], ['3-1', 2, 'high', 60]]);
  assert.deepEqual(lv([['번호', '1반', '', '2반', ''], ['', '점수', '수준', '점수', '수준'], ['1', '95', '중', '60', '상']]), [['3-1', 1, 'mid', 95], ['3-2', 1, 'high', 60]]);
});
test('전담 붙여 넣기: 한 줄 머리와 머리 아래 안내 줄은 그대로', () => {
  assert.deepEqual(lv([['번호', '이름', '수준'], ['', '', '※ 수준은 상·중·하로 적어 주세요'], ['1', '김하늘', '상'], ['2', '이바다', '하']]), [['3-1', 1, 'high', null], ['3-1', 2, 'low', null]]);
  assert.deepEqual(lv([['번호', '점수', '수준'], ['1', '95', '상'], ['2', '80', '하']]), [['3-1', 1, 'high', 95], ['3-1', 2, 'low', 80]]);
});

/* ---------- 단원평가 정답표: 나란한 단·작은 문항 ---------- */
const { parseKey } = await import('../../web/menus/evaluate/unit/unit-key.js');
const tb = rows => rows.map(r => r.join(' | ')).join('\n');
const key = t => parseKey(t).items.map(i => [i.no, i.answer, i.points]);

test('단원평가 정답표: 두세 단으로 나란한 표의 오른쪽 단 문항도 읽음(예전에는 말없이 빠짐)', () => {
  assert.deepEqual(key(tb([['번호', '정답', '배점', '번호', '정답', '배점'], ['1', '③', '5', '4', '12', '5'], ['2', '①', '5', '5', '비', '5'], ['3', '②', '5', '', '', '']])),
    [[1, '③', 5], [2, '①', 5], [3, '②', 5], [4, '12', 5], [5, '비', 5]]);
  // 쪽이 나뉘어 머리가 되풀이되어도 번호 차례로
  const H = ['문항', '정답', '배점', '문항', '정답', '배점'];
  assert.deepEqual(key('3학년 수학 1단원 정답\n' + tb([H, ['1', '③', '5', '3', '12', '5'], ['2', '①', '5', '4', '비', '5']]) + '\n\n' + tb([H, ['5', '④', '5', '6', '7', '5']])).map(x => x[0]), [1, 2, 3, 4, 5, 6]);
});
test('단원평가 정답표: 「2-1」「2(2)」 작은 문항은 한 문항으로 합치고 배점을 더함', () => {
  const k = parseKey(tb([['번호', '정답', '배점'], ['1', '③', '5'], ['2-1', '12', '4'], ['2-2', '7', '6'], ['3', '④', '5']]));
  assert.deepEqual(k.items.map(i => [i.no, i.answer, i.points, i.criteria]), [[1, '③', 5, ''], [2, '(1) 12 (2) 7', 10, '(1) 4점 / (2) 6점'], [3, '④', 5, '']]);
  assert.deepEqual(key(tb([['번호', '정답', '배점'], ['1', '③', '5'], ['2', '', '10'], ['2(1)', '12', '4'], ['2(2)', '7', '6'], ['3', '④', '5']])), [[1, '③', 5], [2, '(1) 12 (2) 7', 10], [3, '④', 5]]);
  // 번호 칸이 빈 줄로 이어진 작은 문항도 배점을 더하고, 부분 점수 줄(답이 빈 줄)은 더하지 않음
  assert.deepEqual(key(tb([['번호', '정답', '배점'], ['1', '③', '5'], ['2', '(1) 12', '4'], ['', '(2) 7', '6'], ['3', '④', '5']]))[1], [2, '(1) 12 (2) 7', 10]);
  assert.deepEqual(key(tb([['번호', '정답', '배점', '채점 기준'], ['1', '③', '5', ''], ['2', '(예) 물이 줄어서', '10', '까닭을 바르게 씀'], ['', '', '5', '일부만 씀'], ['3', '④', '5', '']]))[1], [2, '(예) 물이 줄어서', 10]);
});

test('두 창 맞춤: 저장된 값이 null인 칸이 있어도 멈추지 않음', () => {
  const src = readFileSync(new URL('../../web/menus/evaluate/evaluate.js', import.meta.url), 'utf8');
  const code = src.slice(src.indexOf('const eqJ = '), src.indexOf('/* st: { key, obj'));
  const { merge3, patchTo } = new Function(code + '; return { merge3, patchTo };')();
  const base = { settings: { grade: 3, x: 1 } }, mine = { settings: { grade: 3, x: 2 } }, theirs = { settings: { grade: null, x: 1 } };
  const all = merge3(mine, base, theirs), obj = { settings: { grade: 3, x: 2 } };
  patchTo(obj, mine, all);
  assert.deepEqual(obj, { settings: { grade: null, x: 2 } });
});
