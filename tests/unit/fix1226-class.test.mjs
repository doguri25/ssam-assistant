// 2026-12-23 열 번째 버그 찾기 — 학급·연수·오늘 화면·학년도. 예시 이름은 지어낸 이름
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import * as M from '../../web/menus/class/class-model.js';
import * as I from '../../web/menus/class/class-import.js';
import * as T from '../../web/menus/training/training-model.js';
import * as P from '../../web/menus/class/camp-plan.js';
import { carryOver, prepYear } from '../../web/core/years.js';
import { briefing } from '../../web/core/briefing.js';
import { deadlineLines } from '../../web/menus/etc/message-model.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
afterEach(() => mock.timers.reset());
const clock = d => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: new Date(`${d}T09:00:00`) }); };
const TT = { periods: 6, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학', '체육', '미술']) };
const lessons = n => M.normLessons(Array.from({ length: n }, (_, i) => ({ week: Math.floor(i / 5) + 1, period: ['3.2~3.5', '3.8~3.12'][Math.floor(i / 5)] || '', unit: '1. 단원', title: `국어 ${i + 1}` })), 2027);
const snapOf = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, JSON.stringify(v)]));

/* ---------- 2월에 새 학년도를 먼저 시작한 뒤 ---------- */
test('2월에 2027학년도를 시작하면: 3월 1일 앞 날에는 새 시간표 수업이 나오지 않고 그날 체크는 새 학년도 시수로 세지 않음', () => {
  clock('2027-02-22');
  store.set('years', { current: 2027 });
  M.setTimetable(TT);
  M.addSubject({ name: '국어', lessons: lessons(10) });
  assert.equal(M.dayView(M.makeCtx('2027-02-22'), '2027-02-22').off, '2027학년도 시작 전');
  // 앞 판에서 2월에 체크해 둔 기록(지우지는 않고 세지 않음)
  M.setMark('2027-02-22', 1, '국어', 'done');
  const actual = ctx => M.summary(ctx).find(x => x.sub.name === '국어').actual;
  assert.equal(actual({ ...M.makeCtx('2027-03-02'), first: '' }), 1, '고치기 전에는 세었음');
  assert.equal(actual(M.makeCtx('2027-03-02')), 0);
  const d = M.dayView(M.makeCtx('2027-03-02'), '2027-03-02');
  assert.equal(d.off, '');
  assert.equal(d.slots[0].lesson.title, '국어 1');
  assert.ok(M.getLog()['2027-02-22'], '기록은 남음');
});

test('학년도를 저장하지 않았거나 체험용(9999)이면 예전 그대로, 지난 학년도의 2월은 수업일', () => {
  clock('2027-02-10');
  M.setTimetable(TT);
  for (const y of [null, { current: 9999 }, { current: 2026 }]) {
    if (y) store.set('years', y);
    assert.equal(M.dayView(M.makeCtx('2027-02-10'), '2027-02-10').off, '', JSON.stringify(y));
  }
});

/* ---------- 방학 금요일의 주간학습안내 줄 ---------- */
test('다음 주가 모두 방학이면 금요일에 「다음 주 주간학습안내 만들기」를 내지 않음(하루라도 수업이 있으면 냄)', () => {
  clock('2027-01-08');
  store.set('years', { current: 2026 });
  store.set('school', { name: '새싹초등학교', breaks: [{ label: '겨울방학', from: '2027-01-09', to: '2027-02-03' }] });
  M.setTimetable(TT);
  const ctx = M.makeCtx('2027-01-08');
  assert.equal(M.weekOff(ctx, '2027-01-11'), true);
  assert.equal(M.weekOff(ctx, '2027-02-01'), false); // 2/4 개학
  const has = off => briefing({ today: '2027-01-08', weekly: { started: false, off } }).some(x => x.kind === 'weekly');
  assert.equal(has(true), false);
  assert.equal(has(false), true);
});

/* ---------- 새 학년도로 가져가기 ---------- */
test('새 학년도로: 3월 기한인 미이수 필수연수는 기한을 지키고, 달력에는 넘긴 연수의 일정만', () => {
  const mine = [
    { id: 'a', title: '청렴교육', due: '2027-03-19', status: 'todo', hours: 2, from: '교육지원청' },
    { id: 'b', title: '안전교육', due: '2027-03-20', status: 'done', doneDate: '2027-02-10' },
    { id: 'c', title: '정보보호 교육', due: '2026-12-31', status: 'todo' }
  ];
  const out = carryOver(snapOf({ 'training:mine': mine, calendar: [
    { date: '2027-03-19', title: '[연수] 청렴교육 이수 기한', source: 'training' },
    { date: '2027-03-25', title: '[연수] 지운 연수 이수 기한', source: 'training' },
    { date: '2027-03-02', title: '입학식', source: 'manual' }] }), 2027);
  const got = JSON.parse(out['training:mine']);
  assert.deepEqual(got.map(x => [x.title, x.due || '', x.status]), [['청렴교육', '2027-03-19', 'todo'], ['안전교육', '', 'todo'], ['정보보호 교육', '', 'todo']]);
  assert.deepEqual([got[0].hours, got[0].from], [2, '교육지원청']);
  assert.deepEqual(JSON.parse(out.calendar).map(e => `${e.date} ${e.title}`).sort(), ['2027-03-02 입학식', '2027-03-19 [연수] 청렴교육 이수 기한']);
  assert.equal(T.carry(mine, null)['training:mine'][0].due, undefined, 'since를 주지 않으면 예전대로 비움');
});

test('새 학년도로: 3월에 마감인 쪽지만 가져가 「오늘」에 남음', () => {
  const msg = (id, title, due) => ({ id, title, at: 1, m: { apply: { due } } });
  const out = carryOver(snapOf({ 'msg:list': [msg('m1', '교육과정 협의회 안내', '2027-03-05'), msg('m2', '졸업식 안내', '2027-02-10'), msg('m3', '알림', '')] }), 2027);
  const list = JSON.parse(out['msg:list']);
  assert.deepEqual(list.map(x => x.title), ['교육과정 협의회 안내']);
  assert.equal(deadlineLines(list, '2027-03-03').length, 1);
  assert.equal(carryOver(snapOf({ 'msg:list': [msg('m2', '졸업식 안내', '2027-02-10')] }), 2027)['msg:list'], undefined);
});

test('3월이 되었는데 아직 지난 학년도면 새 학년도를 먼저 시작하라고 알림', () => {
  assert.equal(prepYear('2027-03-03', 2026), 2027);
  assert.equal(prepYear('2027-05-10', 2026), 2027);
  assert.equal(prepYear('2027-03-03', 2027), 0);
  assert.equal(prepYear('2027-03-03', 9999), 0); // 체험
  assert.equal(prepYear('2027-02-20', 2026), 2027);
  assert.equal(prepYear('2026-12-10', 2026), 0);
});

/* ---------- 시간표 파일의 빈 시간 표시 ---------- */
test('시간표의 빈 시간을 「-」「×」로 적은 파일: 교과로 넣지 않고 모두 빈 교시는 교시 수에서 뺌', () => {
  const rows = ['3-2 | 월 | 화 | 수 | 목 | 금', '1 | 국어 | 수학 | 국어 | 사회 | 수학', '2 | 국어 | 국어 | 수학 | 국어 | 과학', '3 | 수학 | 사회 | 영어 | 체육 | 국어', '4 | 과학 | 체육 | 창체 | 영어 | 미술',
    '5 | 음악 | 도덕 | - | 미술 | ×', '6 | - | － | X | / | ㅡ'];
  const t = I.parseTimetable(rows.join('\n'), { grade: 3, room: 2 });
  assert.equal(t.periods, 5);
  assert.deepEqual(t.cells.map(d => d[4]), ['음악', '도덕', '', '미술', '']);
  assert.equal(I.slotName('창체(자)'), '창체(자)');
  assert.equal(I.slotName('수 학'), '수학');
});

/* ---------- 기초학력 계획서 이름 ---------- */
test('기초학력 계획서의 「프로그램명:」 머리말은 이름에 넣지 않음', () => {
  const name = l => P.readPlan(`${l}\n기간: 2027. 1. 4.(월) ~ 1. 8.(금)`, { year: 2026, today: '2026-12-21' }).name;
  assert.equal(name('1. 프로그램명: 겨울 기초학력 캠프'), '겨울 기초학력 캠프');
  assert.equal(name('가. 사업명 : 겨울 기초학력 캠프'), '겨울 기초학력 캠프');
  assert.equal(name('프로그램명 | 수학 디딤 교실 | 대상 | 3학년'), '수학 디딤 교실');
  assert.equal(name('캠프명: 수학 디딤 여름학교'), '수학 디딤 여름학교');
  assert.equal(name('2026학년도 겨울방학 기초학력 캠프 운영 계획'), '겨울방학 기초학력 캠프');
});
