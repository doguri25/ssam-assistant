// 2026-12-23 열한 번째 버그 찾기(학급·연수·오늘·설정). 예시 이름은 모두 지어낸 이름
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import * as T from '../../web/menus/training/training-model.js';
import * as M from '../../web/menus/class/class-model.js';
import { carryOver } from '../../web/core/years.js';
import { sampleData } from '../../web/menus/class/class-sample.js';
import { parseTimetable, parseJindo, periodStart } from '../../web/menus/class/class-import.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
store.useStorage(mem());
const clock = d => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: new Date(d) }); };
const staff = (t, note = {}) => T.parseStaff(t, note).map(s => `${s.name}|${s.dept}`);

/* ---------- 연수 명단: 부서 빈칸 하나(적어 둔 한계) ---------- */
test('명단 붙여넣기: 합친 칸인지 정말 빈칸인지 모르는 부서 빈칸은 비워 두고 누구인지·위 부서가 무엇인지 알림', () => {
  const ask = t => { const note = {}; const l = staff(t, note); return [l, (note.unsure || []).map(u => `${u.name}|${u.above}`), note.filled || 0]; };
  assert.deepEqual(ask('부서\t성명\n교무부\t김하늘\n\t이바다\n연구부\t한가람\n체육부\t박솔빛'), [['김하늘|교무부', '이바다|', '한가람|연구부', '박솔빛|체육부'], ['이바다|교무부'], 0]);
  assert.deepEqual(ask('교무부\t김하늘\n\t이바다\n연구부\t한가람\n체육부\t박솔빛')[1], ['이바다|교무부'], '머리 줄 없이');
  assert.deepEqual(ask('부서\t성명\n교무부\t김하늘\n연구부\t이바다\n체육부\t한가람\n\t박솔빛')[1], ['박솔빛|체육부'], '맨 끝');
  // 직위만 있는 분도(「교사」) — 위 부서를 앞에
  assert.deepEqual(ask('부서\t직위\t성명\n교무부\t교사\t김하늘\n\t교사\t이바다\n연구부\t교사\t한가람\n체육부\t교사\t박솔빛').slice(0, 2), [['김하늘|교무부 교사', '이바다|교사', '한가람|연구부 교사', '박솔빛|체육부 교사'], ['이바다|교무부']]);
});
test('명단 붙여넣기: 부서 줄이 모두 부장이고 빈 줄이 교사면 합친 칸으로 보고 채움', () => {
  const note = {};
  assert.deepEqual(staff('부서\t직위\t성명\n교무부\t부장\t김하늘\n\t교사\t이바다\n연구부\t부장\t한가람\n체육부\t부장\t박솔빛', note), ['김하늘|교무부 부장', '이바다|교무부 교사', '한가람|연구부 부장', '박솔빛|체육부 부장']);
  assert.deepEqual([note.filled, (note.unsure || []).length], [1, 0]);
});
test('명단 붙여넣기: 표 모양으로 아는 빈칸은 묻지 않음(줄마다 적은 표·교장·업무 칸)', () => {
  const none = t => { const note = {}; staff(t, note); assert.deepEqual(note.unsure || [], [], t); };
  none('부서\t성명\n교무부\t김하늘\n교무부\t이바다\n\t한가람\n연구부\t박솔빛');
  none('부서\t직위\t성명\n\t교장\t김하늘\n교무부\t부장\t한가람\n연구부\t부장\t박솔빛\n체육부\t부장\t이바다\n\t행정실장\t남다율');
  none('김하늘\t교무부\t방송\n이바다\t교무부\t\n한가람\t연구부\t정보\n박솔빛\t연구부\t평가');
  none('김하늘\t교무부\n이바다\t');
  none('이름\t부서\n김하늘\t교무부\n이바다\t3학년\n한가람\t행정실\n박솔빛');
  none('교무부\t김하늘\n\t이바다\n연구부\t한가람');
});

test('명단: 부서를 고치면 짐작한 구분도 다시, 직접 고른 구분은 그대로. 「체육부」 같은 업무 부서는 교원', () => {
  const st = [{ id: 'a', name: '이바다', dept: '', kind: '' }, { id: 'b', name: '한가람', dept: '교무부', kind: '직원' }];
  assert.deepEqual(T.setDept(st, 'a', ' 교무부 ').map(s => `${s.dept}|${s.kind}`), ['교무부|교원', '교무부|직원']);
  assert.deepEqual(T.setDept(st, 'b', '행정실').map(s => `${s.dept}|${s.kind}`), ['|', '행정실|직원']);
  assert.deepEqual(['체육부', '생활안전부', '정보과학부', '행정실', '급식부', '교무실무사', '학부모부', ''].map(T.guessKind), ['교원', '교원', '교원', '직원', '', '공무직', '교원', '']);
});

/* ---------- 연수: 구글 폼 응답 시각의 다른 꼴(적어 둔 한계) ---------- */
const FB = () => T.normBoard({ staff: ['김하늘', '이바다', '한가람', '박솔빛'].map((name, i) => ({ id: 'abcd'[i], name, dept: '' })), courses: [{ id: 'c1', title: '청렴교육' }] });
const form = (stamps, now = '2026-12-23T09:00:00') => {
  clock(now);
  try {
    const names = ['김하늘', '이바다', '한가람', '박솔빛'], r = T.formResponses([['Timestamp', '성명'], ...stamps.map((s, i) => [s, names[i % 4]])], FB());
    return r.hits.map(h => { const d = new Date(r.when.get(h)), p = n => String(n).padStart(2, '0'); return `${h.date} ${p(d.getHours())}:${p(d.getMinutes())}`; });
  } finally { mock.timers.reset(); }
};
test('폼 응답: 영어식 시각(11/2/2026 14:03:22, 2:03:22 PM)도 읽고, 월·일 차례는 파일 전체로 정함', () => {
  assert.deepEqual(form(['11/2/2026 14:03:22', '11/13/2026 9:00:00']), ['2026-11-02 14:03', '2026-11-13 09:00']);
  assert.deepEqual(form(['11/2/2026 2:03:22 PM', '11/2/2026 12:10:00 AM']), ['2026-11-02 14:03', '2026-11-02 00:10']);
  assert.deepEqual(form(['2/11/2026 14:03:22', '13/11/2026 9:00:00']), ['2026-11-02 14:03', '2026-11-13 09:00'], '일/월(영국식) — 13이 앞');
  // 둘 다 되는 날뿐이면: 시각 차례대로인 쪽 → 아직 오지 않은 날이 없는 쪽 → 월/일(영어 폼 기본)
  assert.deepEqual(form(['11/2/2026 9:00:00', '12/1/2026 9:00:00']), ['2026-11-02 09:00', '2026-12-01 09:00'], '월/일로만 차례가 맞음');
  assert.deepEqual(form(['2/11/2026 9:00:00', '1/12/2026 9:00:00']), ['2026-11-02 09:00', '2026-12-01 09:00'], '일/월로만 차례가 맞음');
  assert.deepEqual(form(['11/2/2026 9:00:00'], '2026-11-05T09:00:00'), ['2026-11-02 09:00']);
  assert.deepEqual(form(['5/11/2026 9:00:00'], '2026-11-05T12:00:00'), ['2026-05-11 09:00'], '하나뿐이고 둘 다 지난 날이면 월/일');
  assert.deepEqual(form(['10/12/2026 9:00:00'], '2026-11-05T12:00:00'), ['2026-10-12 09:00']);
  assert.deepEqual(form(['12/11/2026 9:00:00'], '2026-11-20T12:00:00'), ['2026-11-12 09:00'], '월/일이면 아직 오지 않은 날');
  assert.deepEqual(form(['2/11/2026 9:00:00']), ['2026-11-02 09:00'], '월/일이면 지난 학년도');
  assert.deepEqual(form(['5/11/2026 9:00:00', '6/11/2026 9:00:00']), ['2026-11-05 09:00', '2026-11-06 09:00'], '한 달 차이보다 하루 차이인 쪽');
});
test('폼 응답: 오전·오후가 시각 뒤에 와도(구글 폼 CSV 「2026/11/02 3:15:00 오후 GMT+9」) 오후로, 예전 꼴은 그대로', () => {
  assert.deepEqual(form(['2026/11/02 3:15:00 오후 GMT+9', '2026/11/02 12:05:00 오전 GMT+9']), ['2026-11-02 15:15', '2026-11-02 00:05']);
  assert.deepEqual(form(['2026. 11. 2 오후 3:15:00', '2026/11/02 15:15:00', '2026-11-02']), ['2026-11-02 15:15', '2026-11-02 15:15', '2026-11-02 00:00']);
  const r = T.formResponses([['Timestamp', '성명'], ['시각 모름', '김하늘'], ['13/13/2026 9:00', '이바다']], FB());
  assert.deepEqual(r.hits.map(h => [h.date, r.when.get(h)]), [['', 0], ['', 0]]);
});

/* ---------- 학급: 기간 없이 주 번호만 있는 진도표 ---------- */
const TT = { periods: 6, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학', '체육', '미술']) };
const BREAKS = [{ label: '여름방학', from: '2026-07-25', to: '2026-08-23' }, { label: '겨울방학', from: '2027-01-09', to: '2027-02-07' }];
const weeks = (nos, extra = {}) => M.normLessons(nos.flatMap(w => Array.from({ length: 5 }, (_, i) => ({ week: w, period: '', unit: '1. 단원', title: `국어 ${w}주 ${i + 1}`, ...extra }))), 2026);
const seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const mondays = (lessons, today = '2026-10-12', breaks = BREAKS) => { const sub = { id: 'k', name: '국어', lessons, start: '2026-03-02', offset: 0, hours0: 0 }, c = { tt: TT, subjects: [sub], log: {}, breaks, events: [], extra: {}, today, first: '2026-03-01' }; return w => M.lessonMonday(c, sub, lessons.findIndex(l => l.title === `국어 ${w} 1`)); };
test('주 번호만 있는 진도표: 방학 주를 건너뛰어 셈(방학 뒤에 방학 길이만큼 뒤처졌다고 나오지 않게)', () => {
  store.useStorage(mem());
  const at = mondays(weeks(seq(1, 34)));
  assert.deepEqual(['1주', '21주', '22주', '34주'].map(at), ['2026-03-02', '2026-07-20', '2026-08-24', '2026-11-16']);
  // 방학까지 세어 적은 진도표(22~25주가 비어 있음)는 달력대로, 방학을 모르면(설정에 없음) 예전처럼
  assert.equal(mondays(weeks([...seq(1, 21), ...seq(26, 40)]))('26주'), '2026-08-24');
  assert.equal(mondays(weeks(seq(1, 34)), '2026-10-12', [])('22주'), '2026-07-27');
});
test('주 번호만 있는 진도표를 9월에 넣으면 다음 차시가 그 주 차시, 2학기에 다시 1주부터 적었으면 앞 학기에 이어서', () => {
  store.useStorage(mem());
  store.set('school', { breaks: BREAKS });
  clock('2026-09-14T09:00:00');
  try {
    M.setTimetable(TT);
    M.addSubject({ name: '국어', lessons: weeks(seq(1, 34)), start: '2026-03-02' });
    const c = M.makeCtx();
    const s0 = M.listSubjects()[0];
    assert.equal(s0.lessons[M.progressOf(c, s0).next - 1].title, '국어 25주 1');
    const again = M.normLessons([...weeks(seq(1, 21)), ...weeks(seq(1, 17)).map(l => ({ ...l, title: `2학기 ${l.title}` }))], 2026), sub = { ...M.listSubjects()[0], lessons: again };
    assert.equal(M.lessonMonday({ ...c, subjects: [sub] }, sub, 21 * 5), '2026-08-24');
  } finally { mock.timers.reset(); }
});

/* ---------- 학급: 반 이름이 없는 우리 반 시간표 ---------- */
test('우리 반 시간표만 든 파일(반 이름 칸 없음)도 읽고, 다른 반이 적혀 있거나 표가 여럿이면 읽지 않음', () => {
  const me = { grade: 3, room: 2 };
  const a = parseTimetable('우리 반 시간표\n교시\t시간\t월\t화\t수\t목\t금\n1교시\t09:00~09:40\t국어\t수학\t사회\t과학\t영어\n2교시\t09:50~10:30\t국어\t수학\t사회\t과학\t-\n쉬는 시간\t10:30~10:50\n3교시\t10:50~11:30\t체육\t음악\t미술\t도덕\t창체\n4교시\t11:40~12:20\t체육\t음악\t미술\t도덕\t\n점심시간\n5교시\t13:10~13:50\t창체\t\t수학\t\t', me);
  assert.deepEqual([a.periods, a.cells[0], a.cells[4]], [5, ['국어', '국어', '체육', '체육', '창체'], ['영어', '', '창체', '', '']]);
  const own = head => `${head}\n\t월요일\t화요일\t수요일\t목요일\t금요일\n1\t국어\t수학\t사회\t과학\t영어\n2교시(09:50~10:30)\t국어\t수학\t사회\t과학\t영어\n3\t체육\t수학\t사회\t과학\t음악`;
  assert.equal(parseTimetable(own('3학년 2반 시간표'), me).cells[0][2], '체육');
  assert.equal(parseTimetable(own('3학년 1반 시간표'), me), null);
  assert.equal(parseTimetable(`${own('')}\n${own('')}`, me), null);
});

test('주 번호만 있는 한 해 진도표를 9·12월에 넣으면 1주는 3월 첫 수업 주(1주 1차시부터 나오지 않게), 한 학기 진도표·2월은 오늘부터', () => {
  const put = (day, n) => {
    store.useStorage(mem());
    store.set('years', { current: 2026 });
    store.set('school', { breaks: BREAKS });
    clock(`${day}T09:00:00`);
    try { M.setTimetable(TT); M.addSubject({ name: '국어', lessons: weeks(seq(1, n)) }); const s = M.listSubjects()[0]; return [s.start, (s.lessons[M.progressOf(M.makeCtx(), s).next - 1] || {}).title]; } finally { mock.timers.reset(); }
  };
  assert.deepEqual(put('2026-09-14', 40), ['2026-03-03', '국어 25주 1']);
  assert.equal(put('2026-12-21', 40)[0], '2026-03-03');
  assert.deepEqual(put('2026-08-24', 17), ['2026-08-24', '국어 1주 1']);
  assert.deepEqual(put('2027-02-10', 40), ['2027-02-10', '국어 1주 1']);
});

test('2월에 새 학년도를 먼저 시작하고 넣은 주 번호 진도표: 1주는 3월 첫 수업 주', () => {
  store.useStorage(mem());
  store.set('years', { current: 2027 });
  clock('2027-02-23T09:00:00');
  try {
    M.setTimetable(TT);
    M.addSubject({ name: '국어', lessons: weeks(seq(1, 34)) });
    const s = M.listSubjects()[0], c = M.makeCtx('2027-03-08');
    assert.equal(s.start, '2027-03-02');
    assert.equal(M.progressOf(c, s).expected, 5);
    assert.equal(M.lessonAt({ ...M.makeCtx(), assume: true }, s, '2027-03-02', 1), 0);
  } finally { mock.timers.reset(); }
});

/* ---------- 3월인데 지난 학년도 ---------- */
test('3월이 되었는데 지난 학년도 자료면 알림, 새 학년도 앞 화면을 미리 볼 때도', () => {
  store.useStorage(mem());
  store.set('years', { current: 2026 });
  assert.equal(M.lateText(M.makeCtx('2027-02-26')), '');
  assert.match(M.lateText(M.makeCtx('2027-02-26'), '2027-03-01'), /아직 2026학년도 자료.*2027학년도를 시작/);
  assert.equal(M.lateYear(M.makeCtx('2027-03-02')), 2026);
  store.set('years', { current: 2027 });
  assert.equal(M.lateText(M.makeCtx('2027-02-26')) + M.lateText(M.makeCtx('2027-03-02')), '');
});

/* ---------- 연수: 새 학년도로 ---------- */
test('새 학년도로: 3월 기한 현황판 연수·3월 교내 연수는 기한과 받은 것까지, 지난 연수는 이름만', () => {
  const board = { staff: [{ id: 'a', name: '김하늘', dept: '교무부' }, { id: 'b', name: '이바다', dept: '연구부' }],
    courses: [{ id: 'c1', title: '청렴교육', due: '2026-12-31' }, { id: 'c2', title: '안전교육', due: '2027-03-31', from: '교육지원청' }, { id: 'c3', title: '심폐소생술', inhouse: { date: '2027-03-10', place: '강당' } }],
    marks: { c1: { a: { s: 'ok', at: 1 } }, c2: { b: { s: 'sent', at: 2, code: '제2027-12호', kept: true } } } };
  const out = JSON.parse(carryOver({ 'training:board': JSON.stringify(board) }, 2027)['training:board']);
  assert.deepEqual(out.courses.map(c => [c.title, c.due || '', c.from || '', (c.inhouse && c.inhouse.date) || '']), [['청렴교육', '', '', ''], ['안전교육', '2027-03-31', '교육지원청', ''], ['심폐소생술', '', '', '2027-03-10']]);
  assert.deepEqual(Object.keys(out.marks), ['c2']);
  assert.deepEqual([out.marks.c2.b.s, out.marks.c2.b.code, out.marks.c2.b.kept], ['sent', '2027-12', false]);
  assert.deepEqual(T.carry(null, board)['training:board'].marks, {}, 'since가 없으면 예전대로');
});

test('예시 자료(3분 둘러보기): 12월 말·1월·2월·7월에도 진도표가 다 끝난 교과가 없음', () => {
  for (const t of ['2026-12-24', '2026-12-28', '2027-01-13', '2027-02-24', '2027-07-20']) {
    const d = sampleData(t), c = { tt: d.timetable, subjects: d.subjects, log: {}, breaks: [], events: [], extra: {}, today: t };
    for (const p of M.summary(c)) assert.ok(p.next && p.next + 5 <= p.plan, `${t} ${p.sub.name} ${p.next}/${p.plan}`);
  }
  assert.equal(sampleData('2026-10-29').subjects[0].lessons[0].from, '2026-08-24');
});

test('구글 폼 누적 응답: 지난 학년도에 낸 응답은 올해 「제출」로 넣지 않고 세어 알림, 2월 말에 낸 것은 올해 것', () => {
  assert.equal(T.formSince(2027, '2027-05-10'), '2027-02-01');
  assert.equal(T.formSince(2027, '2027-01-20'), '');
  const rows = [['타임스탬프', '이름', '연수 이름'], ['2026. 12. 5 오후 2:03:22', '김하늘', '청렴교육'], ['2026. 12. 6 오후 2:03:22', '남다율', '청렴교육'], ['2027. 2. 24 오전 9:00:00', '이바다', '청렴교육'], ['2027. 5. 3 오전 9:00:00', '한가람', '청렴교육']];
  const r = T.formResponses(rows, FB(), { since: T.formSince(2027, '2027-05-10') });
  assert.deepEqual([r.hits.map(h => h.sid), r.miss.length, r.old], [['b', 'c'], 0, 2]);
  assert.equal(T.formResponses(rows, FB()).hits.length, 3);
});

test('진도표: 「월 | 주」로 달마다 1주부터 다시 세는 표(기간 없음)는 그 달 그 주로, 이어 세는 주는 주 번호로', () => {
  const read = rows => parseJindo(`국어과 연간지도계획\n월 | 주 | 단원 | 학습 주제 | 차시 | 쪽수\n${rows.join('\n')}`, { today: '2026-12-23', year: 2026 }).subjects[0].lessons.map(l => [l.week, l.period, l.from]);
  assert.deepEqual(read(['3 | 1 | 1. 단원 | 가 | 1/4 | 8', ' | 4 |  | 나 | 2/4 | 9', '4 | 1 |  | 다 | 3/4 | 10', '1월 | 1주 |  | 라 | 4/4 | 11']),
    [[null, '3월 1주', '2026-03-02'], [null, '3월 4주', '2026-03-23'], [null, '4월 1주', '2026-03-30'], [null, '1월 1주', '2027-01-04']]);
  // 한글 표처럼 합친 칸이 빠진 줄(달·단원 칸 없음)
  assert.deepEqual(read(['12 | 4 | 6. 단원 | 가 | 1/3 | 8', '5 | 나 | 2/3 | 9', '1 | 1 | 다 | 3/3 | 10']).map(x => x[1]), ['12월 4주', '12월 5주', '1월 1주']);
  assert.deepEqual(read(['3 | 4 | 1. 단원 | 가 | 1/2 | 8', '4 | 5 |  | 나 | 2/2 | 9']), [[4, '', ''], [5, '', '']]);
  assert.equal(periodStart('3월 1주', 2027), '2027-03-01', '새 학년도로 가져가면 그 해 날짜로');
});
