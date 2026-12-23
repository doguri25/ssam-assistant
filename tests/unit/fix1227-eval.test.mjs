// 열한 번째 버그 찾기(2026-12-23) — 평가. 글·이름은 모두 지어낸 것
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as J from '../../web/menus/evaluate/subject-model.js';
import { parseKey, splitCombined } from '../../web/menus/evaluate/unit/unit-key.js';
import { blankRubric, mergeRubric } from '../../web/menus/evaluate/rubric-model.js';
import * as store from '../../web/core/store.js';
import * as U from '../../web/menus/evaluate/unit/unit-model.js';

const src = readFileSync(new URL('../../web/menus/evaluate/evaluate.js', import.meta.url), 'utf8');
const { grMerge, jdMerge } = new Function(`${src.slice(src.indexOf('const eqJ = '), src.indexOf('/* st: { key, obj:'))}; return { grMerge, jdMerge };`)();
const copy = x => JSON.parse(JSON.stringify(x));

/* ---- 두 창 맞춤 ---- */
const stu = (no, o = {}) => ({ id: 's' + no, no, n: 0, skip: 0, score: 80, score0: 80, level: 'high', manual: 0, summary: `${no}번 요약`, evidence: [], strengths: '', improve: '', unreadable: 0, text: `${no}번 평어임.`, d: 0, stale: 0, ...o });
const rec = (students, o = {}) => ({ kind: 'gr', title: '곱셈', unitId: '', criteria: '기준', critDocs: [], refs: [], calibrated: true, settings: { ratio: { top: 25, high: 25, mid: 25, low: 25 }, absent: [], pagesPer: 1 }, students, ...o });

test('채점 기록 합치기: 두 창이 고친 다른 학생·다른 칸이 모두 남고, 같은 칸은 이 창 것', () => {
  const base = rec([1, 2, 3, 4].map(n => stu(n))), mine = copy(base), theirs = copy(base);
  Object.assign(mine.students[0], { score: 55, score0: 55, summary: '다시 채점', stale: 1 });
  Object.assign(theirs.students[0], { d: 1 }); Object.assign(theirs.students[1], { text: '고친 글임.', d: 1 }); Object.assign(theirs.students[2], { level: 'low', manual: 1, stale: 1 });
  mine.students[3].text = '이 창 글임.'; theirs.students[3].text = '다른 창 글임.';
  const s = grMerge(mine, base, theirs).students;
  assert.deepEqual([s[0].score, s[0].summary, s[0].stale, s[0].d], [55, '다시 채점', 1, 1]);
  assert.deepEqual([s[1].text, s[1].d], ['고친 글임.', 1]);
  assert.deepEqual([s[2].level, s[2].manual, s[2].stale], ['low', 1, 1]);
  assert.equal(s[3].text, '이 창 글임.');
  // 글은 다른 창, 수준은 이 창에서 바꿈 → 글은 남기되 다시 쓸 평어로
  const m2 = copy(base), t2 = copy(base); Object.assign(m2.students[0], { level: 'low', manual: 1 }); t2.students[0].text = '높은 수준 글임.';
  assert.deepEqual((x => [x.level, x.text, x.stale])(grMerge(m2, base, t2).students[0]), ['low', '높은 수준 글임.', 1]);
});
test('채점 기록 합치기: 같은 번호가 두 칸이 되지 않고, 번호 차례 그대로', () => {
  const base = rec([stu(1), stu(3)]), slot = (no, id) => stu(no, { id, skip: 1, score: null, score0: null, level: null, summary: '', text: '' });
  const mine = rec([stu(1), slot(2, 'a'), stu(3)]), theirs = rec([stu(1), stu(2, { id: 'b' }), stu(3), stu(4)]);
  assert.deepEqual(grMerge(mine, base, theirs).students.map(s => [s.no, s.id]), [[1, 's1'], [2, 'b'], [3, 's3'], [4, 's4']]);
  // 이 창에 평가지가 있는 학생(n)은 다른 창이 만든 칸으로 바꾸지 않음
  assert.deepEqual(grMerge(rec([stu(1), stu(2, { id: 'a', n: 2 })]), rec([stu(1)]), rec([stu(1), stu(2, { id: 'b' })])).students.map(s => s.id), ['s1', 'a']);
  // 다른 창이 뺀(고치지 않은) 학생은 빠지고, 이 창에서 고쳤으면 남음
  assert.deepEqual(grMerge(rec([stu(1), stu(3)]), rec([stu(1), stu(3)]), rec([stu(1)])).students.map(s => s.no), [1]);
  assert.deepEqual(grMerge(rec([stu(1), stu(3, { text: '고침' })]), rec([stu(1), stu(3)]), rec([stu(1)])).students.map(s => s.no), [1, 3]);
});
test('채점 기록 합치기: 비율은 통째로, 채점하는 창(own)의 제목·기준은 그대로', () => {
  const base = rec([stu(1)]), mine = copy(base), theirs = copy(base);
  mine.settings.pagesPer = 2; theirs.settings.ratio = { top: 10, high: 20, mid: 50, low: 20 }; theirs.title = '나눗셈'; theirs.criteria = '새 기준';
  const a = grMerge(mine, base, theirs);
  assert.deepEqual([a.settings.pagesPer, a.settings.ratio.mid, a.title, a.criteria], [2, 50, '나눗셈', '새 기준']);
  const b = grMerge(mine, base, theirs, true);
  assert.deepEqual([b.settings.ratio.mid, b.title, b.criteria], [25, '곱셈', '기준']);
});
test('전담 묶음 합치기: 칸마다·반마다, 뺀 반은 빠지고 같은 이름의 반은 하나', () => {
  const c = (gid, ban, o = {}) => ({ gid, ban, count: 20, except: [], ...o }), S = (classes, o = {}) => ({ id: 'j', title: '말하기', criteria: '', cur: 0, settings: { ratio: { top: 25, high: 25, mid: 25, low: 25 }, pagesPer: 1 }, classes, ...o });
  const base = S([c('a', '3-1'), c('b', '3-2')]);
  const x = jdMerge(S([c('a', '3-1', { count: 22 }), c('b', '3-2'), c('m', '3-3')], { criteria: '또렷함', cur: 1 }), base, S([c('a', '3-1', { except: [7] }), c('t', '3-3'), c('u', '3-4')], { title: '노래', cur: 2 }));
  assert.deepEqual([x.title, x.criteria, x.cur], ['노래', '또렷함', 1]);
  assert.deepEqual(x.classes.map(y => [y.gid, y.ban, y.count, y.except.join()]), [['a', '3-1', 22, '7'], ['t', '3-3', 20, ''], ['u', '3-4', 20, '']]);
  // 이 창이 뺀 반은 다른 창 것으로 되살아나지 않음
  assert.deepEqual(jdMerge(S([c('a', '3-1')]), base, S([c('a', '3-1'), c('b', '3-2')], { title: '노래' })).classes.map(y => y.gid), ['a']);
});
test('수준별 기준표 합치기: 다른 요소는 합치고, 같은 요소·단계를 바꾸면 null(물음)', () => {
  const base = blankRubric({ subject: '영어', elem: '말하기', crit: {} }), set = (rb, i, w) => { const x = copy(rb); x.rows[i].cells.high.text = w; return x; };
  const a = mergeRubric(set(base, 0, '이 창'), base, set(base, 1, '다른 창'));
  assert.deepEqual(a.rows.map(r => r.cells.high.text), ['이 창', '다른 창', '']);
  assert.equal(mergeRubric(set(base, 0, '이 창'), base, set(base, 0, '다른 창')), null);
  const del = copy(base); del.rows.splice(2, 1);
  assert.equal(mergeRubric(del, base, set(base, 0, '다른 창')).rows.length, 2);
  assert.equal(mergeRubric(del, base, set(base, 2, '다른 창')), null, '뺀 요소를 다른 창이 고침');
  assert.equal(mergeRubric(set(base, 0, '이 창'), base, { ...copy(base), levels: ['top', 'high', 'mid', 'low'] }), null);
  assert.equal(mergeRubric(base, null, base), null);
});

/* ---- 전담 붙여 넣기: 점수·수준이 여러 벌 ---- */
const cls = [{ ban: '3-1', count: 10, except: [] }, { ban: '3-2', count: 10, except: [] }];
const P = (t, pick) => { const r = J.parseLevels(J.toRows(t), { classes: cls, cur: '3-1', pick }); return { sets: r.sets, rows: r.items.map(x => [x.no, x.level, x.score, x.memo]), skip: r.skipped.length }; };
test('붙여 넣기: 두 줄 머리·한 줄 머리에 점수·수준이 여러 벌이면 이름을 알리고 고른 벌을 읽음', () => {
  const two = '번호\t성명\t수행평가 1\t\t수행평가 2\t\t비고\n\t\t점수\t수준\t점수\t수준\t\n1\t김하늘\t95\t최상\t60\t중\t성실\n2\t이바다\t75\t상\t92\t최상\t';
  assert.deepEqual(P(two), { sets: ['수행평가 1', '수행평가 2'], rows: [[1, 'top', 95, '성실'], [2, 'high', 75, '']], skip: 0 });
  assert.deepEqual(P(two, 1).rows, [[1, 'mid', 60, '성실'], [2, 'top', 92, '']]);
  const one = '번호\t이름\t1차 점수\t2차 점수\n1\t김하늘\t95\t60\n2\t이바다\t75\t92';
  assert.deepEqual([P(one).sets, P(one, 1).rows.map(x => x[2])], [['1차 점수', '2차 점수'], [60, 92]]);
});
test('붙여 넣기: 「듣기 | 말하기」처럼 영역 이름만 있는 표 — 나머지 칸이 메모로 들어가지 않음', () => {
  const t = '번호\t이름\t듣기\t말하기\t읽기\n1\t김하늘\t상\t중\t하\n2\t이바다\t중\t상\t상';
  assert.deepEqual(P(t), { sets: ['듣기', '말하기', '읽기'], rows: [[1, 'high', null, ''], [2, 'mid', null, '']], skip: 0 });
  assert.deepEqual(P(t, 2).rows.map(x => x[1]), ['low', 'high']);
  assert.deepEqual(P('번호\t이름\t말하기\t메모\n1\t김하늘\t상\t또렷함\n2\t이바다\t중\t작음'), { sets: undefined, rows: [[1, 'high', null, '또렷함'], [2, 'mid', null, '작음']], skip: 0 });
  // 머리 없이 수준만 잇달아
  assert.deepEqual([P('3-1\t1\t상\t중\n3-1\t2\t중\t상').sets, P('3-1\t1\t상\t중\n3-1\t2\t중\t상', 1).rows.map(x => [x[1], x[3]])], [['1번째 수준', '2번째 수준'], [['mid', ''], ['high', '']]]);
});
test('붙여 넣기: 점수는 여럿인데 수준이 하나면 수준 바로 앞 점수(총점), 반별 두 줄 머리는 예전처럼', () => {
  assert.deepEqual(P('번호\t1차 점수\t2차 점수\t총점\t수준\n1\t95\t60\t78\t상'), { sets: undefined, rows: [[1, 'high', 78, '']], skip: 0 });
  const r = J.parseLevels(J.toRows('번호\t3-1\t\t3-2\t\n\t점수\t수준\t점수\t수준\n1\t95\t최상\t60\t중'), { classes: cls, cur: '3-1' });
  assert.deepEqual([r.sets, r.items.map(x => [x.ban, x.level])], [undefined, [['3-1', 'top'], ['3-2', 'mid']]]);
});

/* ---- 가로 정답표 ---- */
const K = t => { const k = parseKey(t); return k && [k.items.map(i => [i.no, i.answer, i.points, i.type]), !!k.pointsGuessed]; };
test('가로 정답표: 번호·정답·배점이 모두 맞을 때만 규칙으로 읽음', () => {
  assert.deepEqual(K('3-2 과학 단원평가 정답\n문항 | 1 | 2 | 3 | 계\n정답 | ③ | 물 | ②, ④ | \n배점 | 30 | 30 | 40 | 100'), [[[1, '③', 30, 'choice'], [2, '물', 30, 'short'], [3, '②, ④', 40, 'choice']], false]);
  assert.deepEqual(K('번호 | 1 | 2 | 3\n답 | ③ | ① | 7\n번호 | 4 | 5\n답 | ② | ④')[0].map(x => x[0]), [1, 2, 3, 4, 5]);
  assert.equal(K('번호 | 1 | 2 | 3\n답 | ③ | ① | 7')[1], true, '배점이 없으면 짐작');
  assert.equal(parseKey('과학\n문항 | 1 | 2 | 3\n정답 | ③ | ① | 7').meta.subject, '과학');
});
test('가로 정답표: 빈칸·건너뛴 번호·칸 수 다름·해설 참조는 AI로(null)', () => {
  for (const t of ['번호 | 1 | 2 | 3\n답 |  |  | ', '문항 | 1 | 2 | 4\n정답 | ③ | ① | 7', '문항 | 1 | 2 | 3\n정답 | ③ | ①', '문항 | 1 | 2 | 3\n정답 | ③ | ① | 해설 참조', '문항 | 1 | 2 | 3\n정답 | ③ | ① | 7\n배점 | 30 | | 40', '반 | 1 | 2 | 3\n학생 수 | 20 | 21 | 22', '문항 | 1 | 2 | 3\n정답 | ③ | ① | 7\n문항 | 5 | 6\n정답 | ③ | ①']) assert.equal(parseKey(t), null, t);
});
test('문제지 끝에 가로 정답표가 붙은 한 파일: 「문항」 줄부터 정답으로', () => {
  const r = splitCombined('1. 물이 아닌 것은 무엇입니까? ( )\n2. 알맞은 것은 무엇입니까? ( )\n3. 쓰시오.\n\n문항 | 1 | 2 | 3\n정답 | ③ | ① | 7');
  assert.ok(!/정답|문항/.test(r.paper)); assert.equal(parseKey(r.key).items.length, 3);
});

/* ---- 마친 단원평가의 번호가 바뀔 때 교과 평어 ---- */
test('단원평가 번호가 바뀌면 교과 평어가 답안을 따라 옮겨지고, 다른 평가와 함께 쓴 글·빈 글·겹치는 자리는 그대로', () => {
  const m = new Map(); const prev = store.useStorage({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } });
  const mk = (id, o = {}) => ({ id, createdAt: 1, meta: { subject: '수학', grade: 3, term: 2, unitNo: 1, unitName: '곱셈', round: 1, date: '2026-10-22', ...o.meta }, key: { domains: [], items: [] }, paper: { text: '' }, done: o.done !== false, students: [] });
  const py = (list, off = []) => U.savePyeongeo('수학', { off, cuts: { top: 90, high: 80, mid: 60 }, students: Object.fromEntries(list.map(n => [n, { level: 'top', text: `${n}번째 답안.`, manual: false }])) });
  const now = () => Object.entries(U.getPyeongeo('수학').students).map(([n, v]) => `${n}:${parseInt(v.text, 10)}`).join(' ');
  const A = mk('uA'), SHIFT = [[1, 1], [2, 3], [3, 4]]; U.saveTest(A); py([1, 2, 3]);
  assert.equal(U.movePyeongeo(A, SHIFT), 'moved'); assert.equal(now(), '1:1 3:2 4:3');
  assert.equal(U.movePyeongeo(A, SHIFT.map(([a, b]) => [b, a])), 'moved'); assert.equal(now(), '1:1 2:2 3:3');
  assert.equal(U.movePyeongeo(A, [[1, 1], [2, 2]]), '', '바뀐 번호 없음');
  assert.equal(U.movePyeongeo(A, [[2, 3]]), 'check', '옮길 자리에 다른 글'); assert.equal(now(), '1:1 2:2 3:3');
  assert.equal(U.movePyeongeo(mk('uA', { done: false }), SHIFT), '', '마치지 않은 평가'); assert.equal(U.movePyeongeo(A, [[7, 8]]), '', '글 없는 번호');
  U.saveTest(mk('uB')); assert.equal(U.movePyeongeo(A, SHIFT), 'check', '두 평가로 쓴 글'); assert.equal(now(), '1:1 2:2 3:3');
  py([1, 2, 3], ['uB']); assert.equal(U.movePyeongeo(A, SHIFT), 'moved', '빼 둔 평가는 세지 않음');
  store.useStorage(prev);
});
