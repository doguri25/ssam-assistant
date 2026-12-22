/* 2026-12-22 여덟 번째 버그 찾기(학급·연수) — 다시 생기지 않게. 예시 이름은 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import * as T from '../../web/menus/training/training-model.js';
import * as I from '../../web/menus/class/class-import.js';
import * as M from '../../web/menus/class/class-model.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
const staff = text => T.parseStaff(text).map(s => `${s.name}|${s.dept}`);
const week = ['국어', '수학', '사회', '과학', '체육', '미술', ''];
const timetable = () => M.setTimetable({ periods: 6, cells: [1, 2, 3, 4, 5].map(() => week.slice()) });

/* ---------- 1. 교직원 명단 ---------- */
test('[1] 명단 붙여넣기: 번호를 띄어 쓴 줄은 이름만', () => {
  assert.deepEqual(staff('1 김하늘\n2 이바다\n10 한가람'), ['김하늘|', '이바다|', '한가람|']);
  assert.deepEqual(staff('1 김하늘 교무부\n2 이바다 교감'), ['김하늘|교무부', '이바다|교감']);
});
test('[1] 명단 붙여넣기: 쪽마다 되풀이되는 머리 줄은 사람이 아님, 아래 표의 칸 자리가 달라도', () => {
  assert.deepEqual(staff('연번\t성명\n1\t김하늘\n연번\t성명\n2\t이바다'), ['김하늘|', '이바다|']);
  assert.deepEqual(staff('부서\t성명\n교무부\t김하늘\n성명\t직위\n이바다\t주무관'), ['김하늘|교무부', '이바다|주무관']);
});
test('[1] 명단 붙여넣기: 한 칸·한 줄에 적은 여러 사람은 사람마다', () => {
  assert.deepEqual(staff('부서\t성명\n교무부\t김하늘, 이바다\n연구부\t한가람'), ['김하늘|교무부', '이바다|교무부', '한가람|연구부']);
  // 엑셀 칸 안 줄바꿈
  assert.deepEqual(staff('부서\t성명\n교무부\t"김하늘\n이바다"\n연구부\t한가람'), ['김하늘|교무부', '이바다|교무부', '한가람|연구부']);
  assert.deepEqual(staff('김하늘, 이바다, 한가람'), ['김하늘|', '이바다|', '한가람|']);
  assert.deepEqual(staff('교무부: 김하늘, 이바다\n연구부: 한가람'), ['김하늘|교무부', '이바다|교무부', '한가람|연구부']);
});
test('[1] 명단 붙여넣기: 「김하늘(교무부)」「1학년 1반 이바다」도 이름과 부서로', () => {
  assert.deepEqual(staff('김하늘(교무부)\n이바다(3-2)'), ['김하늘|교무부', '이바다|3-2']);
  assert.deepEqual(staff('1학년 1반 이바다\n행정실장 한가람'), ['이바다|1학년 1반', '한가람|행정실장']);
});
test('[1] 명단 그대로 지킴: 「이름, 부서」·이름 모양 부서·같은 이름을 가르는 괄호·성 띄운 이름', () => {
  assert.deepEqual(staff('김하늘, 교무부\n이바다, 육아휴직\n한가람\t위클래스'), ['김하늘|교무부', '이바다|육아휴직', '한가람|위클래스']);
  assert.deepEqual(staff('성명\t부서\n김하늘(A)\t교무부\n김하늘(B)\t행정실'), ['김하늘(A)|교무부', '김하늘(B)|행정실']);
  assert.deepEqual(staff('성명\t부서\n김 하늘\t교무부'), ['김 하늘|교무부']);
});

/* ---------- 2. 주간학습안내 교시 수 ---------- */
test('[2] 주 가운데 날부터 교시 수를 줄여도 그 주 앞 날의 6교시가 주간학습안내에 남음', () => {
  timetable();
  assert.equal(M.setTimetable(M.setPeriods(M.getTimetable(), 5, '2026-12-09')), true);
  const ctx = M.makeCtx('2026-12-09'), days = M.weekView(ctx, '2026-12-07');
  assert.equal(M.weekRows(ctx.tt, days), 6);
  const doc = M.weeklyDoc(days, { cells: {}, notes: {} }, { periods: M.weekRows(ctx.tt, days) }), rows = doc.blocks.find(b => b.rows && b.rows.some(r => /교시/.test(r[0]))).rows;
  assert.equal(rows.find(r => r[0] === '6교시')[1], '미술');
  // 줄인 뒤의 주는 5교시까지, 지난주는 6교시까지
  assert.equal(M.weekRows(ctx.tt, M.weekView(ctx, '2026-12-14')), 5);
  assert.equal(M.weekRows(ctx.tt, M.weekView(ctx, '2026-11-30')), 6);
});

/* ---------- 3. 체크한 뒤 쉬는 날이 된 날 ---------- */
test('[3] 체크한 날을 재량휴업일로 넣으면 시수·진도에서 빼고, 되돌리면 다시 셈', () => {
  timetable();
  M.setSubjects([{ id: 'art', name: '미술', total: 40, start: '2026-12-07', offset: 0, lessons: Array.from({ length: 40 }, (_, i) => ({ title: `미술 ${i + 1}` })) }]);
  for (const d of ['2026-12-07', '2026-12-08', '2026-12-09']) M.markDay(M.makeCtx('2026-12-10'), d, 'done');
  const now = () => { const ctx = M.makeCtx('2026-12-10'), p = M.progressOf(ctx, M.listSubjects()[0]); return [p.done, p.diff, p.next, M.extraSummary(ctx).find(x => x.name === '국어').done]; };
  assert.deepEqual(now(), [3, 0, 4, 3]);
  store.set('school', { breaks: [{ from: '2026-12-08', to: '2026-12-08', label: '재량휴업일' }] });
  assert.deepEqual(now(), [2, 0, 3, 2]);
  store.set('school', { breaks: [] });
  assert.deepEqual(now(), [3, 0, 4, 3]);
});

/* ---------- 4. 현황판 합치기 ---------- */
test('[4] 현황판 합치기: 한쪽에만 부서가 있는 같은 사람은 하나로, 동명이인은 그대로 둘', () => {
  const A = T.normBoard({ staff: [{ id: 's1', name: '김하늘', dept: '' }, { id: 's2', name: '이바다', dept: '행정실' }], courses: [{ id: 'c1', title: '청렴교육' }], marks: { c1: { s1: { s: 'sent' } } } });
  const B = T.normBoard({ staff: [{ id: 'x1', name: '김하늘', dept: '교무부' }, { id: 'x2', name: '이바다', dept: '' }], courses: [{ id: 'c9', title: '청렴교육' }], marks: { c9: { x2: { s: 'ok' } } } });
  const R = T.mergeBoards(A, B);
  assert.deepEqual(R.staff.map(s => `${s.id}|${s.name}|${s.dept}`), ['s1|김하늘|교무부', 's2|이바다|행정실']);
  assert.deepEqual([R.marks.c1.s1.s, R.marks.c1.s2.s, T.courseStats(R, 'c1').total], ['sent', 'ok', 2]);
  // 부서가 서로 다르거나 한쪽에 같은 이름이 둘이면 합치지 않음
  const two = T.normBoard({ staff: [{ id: 'y1', name: '김하늘', dept: '교무부' }, { id: 'y2', name: '김하늘', dept: '행정실' }], courses: [], marks: {} });
  assert.equal(T.mergeBoards(A, two).staff.filter(s => s.name === '김하늘').length, 3);
});

/* ---------- 5. 구글 폼 누적 응답 ---------- */
test('[5] 못 맞춘 폼 응답: 누적 시트를 다시 넣어도 한 번만, 골라 넣은 응답은 다시 안 물음', () => {
  let b = T.normBoard({ staff: [{ id: 's1', name: '김하늘', dept: '교무부' }, { id: 's2', name: '김하늘', dept: '행정실' }], courses: [{ id: 'c1', title: '청렴교육' }], marks: {} });
  const rows = [['타임스탬프', '성명', '이수번호'], ['2026. 11. 3. 오전 9:00:00', '김하늘', '충남-직무-2026-001'], ['2026. 11. 4. 오전 9:00:00', '김하늘', '충남-직무-2026-002']];
  let pend = T.formPend([], T.formResponses(rows, b), b);
  assert.equal(pend.length, 2);
  pend[0].sid = 's1'; // 고르는 중
  pend = T.formPend(pend, T.formResponses(rows, b), b);
  assert.deepEqual(pend.map(p => p.sid), ['s1', '']);
  // 첫 응답을 넣은 뒤 다시 넣으면 남은 것만
  b = T.setMark(b, 'c1', 's1', 'sent', { code: pend[0].code, file: '구글 폼' });
  assert.deepEqual(T.formPend(pend.slice(1), T.formResponses(rows, b), b).map(p => p.code), ['충남-직무-2026-002']);
  // 이수증 사진 등 폼이 아닌 줄은 그대로
  assert.equal(T.formPend([{ name: '이수증.pdf', sid: '', cid: '' }], T.formResponses(rows, b), b).length, 2);
});

/* ---------- 6. 진도표 단원 ---------- */
const jindo = (...rows) => I.parseJindo(`과학과 교육과정 연간지도계획\n총 시수: 2\n${rows.map(r => r.join(' | ')).join('\n')}`, { today: '2026-12-10', year: 2026 }).subjects[0].lessons.map(l => l.unit);
test('[6] 진도표 단원 뒤에 성취기준·영역 칸이 있어도 단원은 단원 칸, 합친 칸 줄도', () => {
  assert.deepEqual(jindo(['시기', '단원', '성취기준', '학습 주제', '차시', '쪽수'], ['3.2~3.6', '1. 온도와 열', '[6과01-01] 온도를 잰다', '온도 재기', '1/10', '10~11'], ['3.9~3.13', '[6과01-02] 열의 이동을 안다', '열의 이동', '2/10', '12~13']), ['1. 온도와 열', '1. 온도와 열']);
  assert.deepEqual(jindo(['시기', '단원', '영역', '학습 주제', '차시'], ['3.2~3.6', '1. 온도와 열', '물질', '온도 재기', '1/10']), ['1. 온도와 열']);
});
test('[6] 진도표 월 칸이 따로 있고 기간이 날짜뿐이어도(「9~13」) 단원은 앞 줄 것, 대단원·중단원은 중단원', () => {
  assert.deepEqual(jindo(['월', '주', '기간', '단원', '학습 주제', '차시'], ['3', '1', '2~6', '1. 온도와 열', '온도 재기', '1/10'], ['', '2', '9~13', '', '열의 이동', '2/10']), ['1. 온도와 열', '1. 온도와 열']);
  assert.deepEqual(jindo(['시기', '대단원', '중단원', '학습 주제', '차시'], ['3.2~3.6', '1. 온도와 열', '(1) 온도', '온도 재기', '1/10']), ['(1) 온도']);
});
