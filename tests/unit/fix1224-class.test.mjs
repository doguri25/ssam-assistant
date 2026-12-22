// 2026-12-22 아홉 번째 버그 찾기 — 학급·연수·오늘 화면. 예시 이름은 지어낸 이름
import { test, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import { zipStore } from '../../web/core/zip.js';
import { readSheets } from '../../web/core/sheet.js';
import * as T from '../../web/menus/training/training-model.js';
import * as I from '../../web/menus/class/class-import.js';
import * as M from '../../web/menus/class/class-model.js';
import { lessonCard } from '../../web/menus/home/home-model.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
afterEach(() => mock.timers.reset());
// 「오늘」을 그날로
const clock = d => { mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: new Date(`${d}T09:00:00`) }); };
const staff = (text, note) => T.parseStaff(text, note).map(s => `${s.name}|${s.dept}`);

/* 시험용 엑셀: sheets [{ name, rows, merges: ['A2:A4'] }] */
const COL = i => String.fromCharCode(65 + i), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
export function xlsx(sheets) {
  const f = (name, data) => ({ name, data });
  return zipStore([
    f('xl/workbook.xml', `<workbook><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>`),
    f('xl/_rels/workbook.xml.rels', `<Relationships>${sheets.map((s, i) => `<Relationship Id="r${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
    ...sheets.map((s, i) => f(`xl/worksheets/sheet${i + 1}.xml`, `<worksheet><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => (c === '' ? `<c r="${COL(x)}${y + 1}" s="1"/>` : `<c r="${COL(x)}${y + 1}" t="inlineStr"><is><t>${esc(c)}</t></is></c>`)).join('')}</row>`).join('')}</sheetData>${s.merges ? `<mergeCells count="${s.merges.length}">${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}</worksheet>`))
  ]);
}

/* ---------- 학급: 학기 경계 ---------- */
const TT = { periods: 6, cells: [1, 2, 3, 4, 5].map(() => ['국어', '수학', '사회', '과학', '체육', '미술']) };
const plan = (n, weeks, title) => M.normLessons(Array.from({ length: n }, (_, i) => ({ week: Math.floor(i / 5) + 1, period: weeks[Math.floor(i / 5)] || '', unit: '1. 단원', title: `${title} ${i + 1}` })), 2026);
const week = (today, mon) => M.weekView({ ...M.makeCtx(today), assume: true }, mon).map(d => d.off ? '쉼' : d.slots[0].lesson ? d.slots[0].lesson.title : d.slots[0].early ? '앞' : '끝');

test('2월에 넣은 3월 진도표: 첫 주가 1차시부터(그 앞 남은 겨울 수업 시간만큼 밀리지 않음)', () => {
  clock('2026-02-23');
  M.setTimetable(TT);
  M.addSubject({ name: '국어', lessons: plan(20, ['3.2~3.6', '3.9~3.13', '3.16~3.20', '3.23~3.27'], '국어') });
  assert.deepEqual(week('2026-02-23', '2026-03-02'), ['쉼', '국어 1', '국어 2', '국어 3', '국어 4']); // 3/2 대체공휴일
  assert.deepEqual(week('2026-02-23', '2026-03-09')[0], '국어 5');
  // 3월이 되면 오늘부터 세던 예전과 같음
  assert.deepEqual(week('2026-03-03', '2026-03-02').slice(1), ['국어 1', '국어 2', '국어 3', '국어 4']);
});

test('방학 앞에 2학기 진도표로 바꾸면: 개학 주가 1차시부터, 남은 1학기 날에는 2학기 차시를 적지 않음', () => {
  clock('2026-07-05');
  M.setTimetable(TT);
  store.set('school', { breaks: [{ label: '여름방학', from: '2026-07-25', to: '2026-08-23' }] });
  M.addSubject({ name: '국어', lessons: plan(100, [], '1학기 국어') });
  // 1학기에 한 기록
  clock('2026-07-13');
  for (const d of ['2026-07-06', '2026-07-07']) M.setMark(d, 1, '국어', 'done');
  M.replaceLessons(M.listSubjects()[0], plan(30, ['8.24~8.28', '8.31~9.4', '9.7~9.11', '9.14~9.18', '9.21~9.25', '9.28~10.2'], '2학기 국어'));
  assert.equal(M.listSubjects()[0].since, '2026-08-24');
  assert.deepEqual(week('2026-07-13', '2026-08-24'), ['2학기 국어 1', '2학기 국어 2', '2학기 국어 3', '2학기 국어 4', '2학기 국어 5']);
  assert.deepEqual(week('2026-07-13', '2026-07-13'), ['앞', '앞', '앞', '앞', '쉼']); // 7/17 제헌절
  // 오늘 화면·주간학습안내: 「다 마쳤어요」가 아님
  const v = M.dayView(M.makeCtx('2026-07-13'), '2026-07-13');
  assert.equal(v.slots[0].finished, false);
  assert.equal(M.cellText(v.slots[0]), '국어');
  assert.doesNotMatch(JSON.stringify(lessonCard(v, '08:00', { hasTimetable: true })), /다 마쳤어요/);
  // 지난 학기 날을 다시 봐도 2학기 1차시가 아님
  assert.equal(M.dayView(M.makeCtx('2026-09-02'), '2026-07-06').slots[0].early, true);
});

/* ---------- 학급: 진도표 파일 ---------- */
test('진도표 기간 칸의 다른 꼴: 「1주(8.24~8.28)」·연도·괄호·「8.24~28」도 날짜로', () => {
  for (const p of ['1주(8.24~8.28)', '1주 8.24~8.28', '제1주(8. 24.~8. 28.)', '(8.24~8.28)', '2026. 8. 24. ~ 2026. 8. 28.', '2026.8.24~8.28', '2026-08-24~2026-08-28', '8.24∼28', '8.24.(월)~28.(금)', '8.24~8.28', '8월 24일~28일'])
    assert.equal(I.periodStart(p, 2026), '2026-08-24', p);
  // 한 주를 넘거나 거꾸로인 점 꼴·쪽수는 아님
  for (const p of ['8.24~12', '1.2~30', '10~11', '국어 8.24~8.28']) assert.equal(I.periodStart(p, 2026), '', p);
  const r = I.parseJindo('국어과 연간지도계획\n기간\t단원\t학습 주제\t차시\t쪽수\n1주(8.24~8.28)\t1. 봄\t가\t1/2\t10\n2주(8.31~9.4)\t\t나\t2/2\t11', { today: '2026-08-20', year: 2026 });
  assert.deepEqual(r.subjects[0].lessons.map(l => [l.week, l.from, l.unit]), [[1, '2026-08-24', '1. 봄'], [2, '2026-08-31', '1. 봄']]);
});

const jindo = (sub, title) => [...(title ? [[title]] : []), ['주', '기간', '단원명', '학습 주제', '차시', '쪽수', '비고'], ['1', '8.24~8.28', `1. ${sub} 단원`, `${sub} 첫째`, '1/2', '10', ''], ['', '', '', `${sub} 둘째`, '2/2', '11', '']];
const subjectsOf = async (sheets, opts) => I.parseJindo(I.sheetsText(await readSheets(xlsx(sheets)), opts), { today: '2026-08-20', year: 2026 }).subjects.map(s => `${s.name} ${s.lessons.length} ${s.lessons[0].title}`);
test('엑셀 진도표: 교과마다 시트가 따로여도 모두, 시트 이름만 교과여도, 여러 학년이면 우리 학년만', async () => {
  assert.deepEqual(await subjectsOf([{ name: '국어', rows: jindo('국어', '국어과 교육과정 연간지도계획') }, { name: '수학', rows: jindo('수학', '수학과 교육과정 연간지도계획') }, { name: '명렬표', rows: [['번호', '이름'], ['1', '김하늘']] }], { grade: 3 }), ['국어 2 국어 첫째', '수학 2 수학 첫째']);
  assert.deepEqual(await subjectsOf([{ name: '국어', rows: jindo('국어') }, { name: '수학과(2학기)', rows: jindo('수학') }], { grade: 3 }), ['국어 2 국어 첫째', '수학 2 수학 첫째']);
  assert.deepEqual(await subjectsOf([1, 2, 3].map(g => ({ name: `${g}학년`, rows: jindo(`국어${g}`, `${g}학년 국어과 교육과정 연간지도계획`) })), { grade: 3 }), ['국어 2 국어3 첫째']);
  // 진도표가 아닌 시트(명렬표)는 글에 넣지 않음
  const text = I.sheetsText(await readSheets(xlsx([{ name: '국어', rows: jindo('국어') }, { name: '명렬표', rows: [['번호', '이름'], ['1', '김하늘']] }])), { grade: 3 });
  assert.doesNotMatch(text, /김하늘/);
});

test('엑셀 시간표: 반마다 시트가 따로여도 우리 반을 찾음', async () => {
  const tt = (n, s) => [[`3-${n}`, '월', '화', '수', '목', '금'], ...[1, 2, 3, 4].map(p => [String(p), s, '수학', '사회', '과학', '체육'])];
  const text = I.sheetsText(await readSheets(xlsx([{ name: '1반', rows: tt(1, '국어') }, { name: '2반', rows: tt(2, '음악') }])));
  assert.equal(I.parseTimetable(text, { grade: 3, room: 2 }).cells[0][0], '음악');
  assert.equal(I.parseTimetable(text, { grade: 3, room: 1 }).cells[0][0], '국어');
});

/* ---------- 연수: 명단 ---------- */
test('명단 붙여넣기: 합친 부서 칸(첫 줄에만 글)은 아래 줄에도 이어 적고, 몇 명인지 알림', () => {
  const note = {};
  assert.deepEqual(staff('부서\t성명\n교무부\t김하늘\n\t이바다\n\t한가람\n연구부\t박솔빛\n\t오새봄', note), ['김하늘|교무부', '이바다|교무부', '한가람|교무부', '박솔빛|연구부', '오새봄|연구부']);
  assert.equal(note.filled, 3);
  assert.deepEqual(staff('연번\t부서\t직위\t성명\n1\t교무부\t부장\t김하늘\n2\t\t교사\t이바다\n3\t연구부\t부장\t한가람\n4\t\t교사\t박솔빛'), ['김하늘|교무부 부장', '이바다|교무부 교사', '한가람|연구부 부장', '박솔빛|연구부 교사']);
  // 머리 줄 없이, 나란한 두 단, 합친 칸이 아예 빠진 줄(사람이 말없이 빠졌음)
  assert.deepEqual(staff('교무부\t김하늘\n\t이바다\n연구부\t박솔빛'), ['김하늘|교무부', '이바다|교무부', '박솔빛|연구부']);
  assert.deepEqual(staff('부서\t성명\t부서\t성명\n교무부\t김하늘\t체육부\t박솔빛\n\t이바다\t\t오새봄\n연구부\t한가람'), ['김하늘|교무부', '이바다|교무부', '한가람|연구부', '박솔빛|체육부', '오새봄|체육부']);
  assert.deepEqual(staff('부서\t성명\n교무부\t김하늘\n이바다\n한가람\n연구부\t박솔빛\n이상'), ['김하늘|교무부', '이바다|교무부', '한가람|교무부', '박솔빛|연구부']);
});

test('명단 붙여넣기: 정말 부서가 없는 사람은 그대로 빈칸', () => {
  const same = (t, want) => { const note = {}; assert.deepEqual(staff(t, note), want, t); assert.ok(!note.filled, t); };
  same('부서\t성명\n교무부\t김하늘\n연구부\t이바다\n체육부\t한가람\n\t박솔빛', ['김하늘|교무부', '이바다|연구부', '한가람|체육부', '박솔빛|']);
  same('담당학년\t성명\n1학년\t김하늘\n2학년\t이바다\n3학년\t한가람\n\t박솔빛\n\t오새봄', ['김하늘|1학년', '이바다|2학년', '한가람|3학년', '박솔빛|', '오새봄|']);
  same('부서\t성명\n교무부\t김하늘\n교무부\t이바다\n\t한가람\n연구부\t박솔빛', ['김하늘|교무부', '이바다|교무부', '한가람|', '박솔빛|연구부']); // 줄마다 적은 표
  same('김하늘\t교무부\n이바다\t', ['김하늘|교무부', '이바다|']);
  same('김하늘\t교무부\t부장\n이바다\t교무부\t\n한가람\t연구부\t', ['김하늘|교무부 부장', '이바다|교무부', '한가람|연구부']); // 직위는 이어 적지 않음
  // 교장·교감·행정실장은 비워 두고, 그 뒤는 앞 부서를 잇지 않음
  assert.deepEqual(staff('부서\t직위\t성명\n\t교장\t김하늘\n교무부\t부장\t한가람\n\t교사\t박솔빛\n\t행정실장\t오새봄\n\t주무관\t이바다'), ['김하늘|교장', '한가람|교무부 부장', '박솔빛|교무부 교사', '오새봄|행정실장', '이바다|주무관']);
});

test('명단 엑셀: 실제로 합친 칸만 아래 줄에(하나만 합쳐도), 합치지 않은 빈칸은 그대로', async () => {
  const [s] = await readSheets(xlsx([{ name: '명단', merges: ['A1:C1', 'A3:A4'], rows: [['2026 교직원 명단', '', ''], ['부서', '성명', '비고'], ['교무부', '김하늘', ''], ['', '이바다', ''], ['연구부', '한가람', ''], ['체육부', '박솔빛', ''], ['', '오새봄', '']] }]));
  assert.deepEqual(T.staffFromRows(T.spreadMerges(s.rows, s.merges)).map(x => `${x.name}|${x.dept}`), ['김하늘|교무부', '이바다|교무부', '한가람|연구부', '박솔빛|체육부', '오새봄|']);
});

test('명단 붙여넣기: 「안전 ⇥ 김하늘」처럼 「부」 없이 적은 부서를 이름으로 읽지 않음', () => {
  for (const w of ['안전', '생활', '인성', '문예', '홍보', '장학', '기획', '영어', '도덕', '인권', '유치원', '생활안전', '교육과정', '정보과학', '인성·생활']) {
    assert.deepEqual(staff(`${w}\t김하늘`), [`김하늘|${w}`], w);
    assert.deepEqual(staff(`${w} 김하늘`), [`김하늘|${w}`], w);
  }
  assert.deepEqual(staff('안전\t김하늘\t이바다\n유치원\t한가람\t박솔빛'), ['김하늘|안전', '이바다|안전', '한가람|유치원', '박솔빛|유치원']);
  assert.deepEqual(staff('1\t안전\t부장\t김하늘'), ['김하늘|안전 부장']);
  // 「문예」 같은 이름도 있음: 이름 자리면 그대로, 쉼표로 늘어놓은 명단도 그대로
  assert.deepEqual(staff('문예\t교무부\n김하늘\t안전'), ['문예|교무부', '김하늘|안전']);
  assert.deepEqual(staff('문예, 김하늘, 이바다'), ['문예|', '김하늘|', '이바다|']);
});

/* ---------- 연수: 구글 폼 응답 다시 넣기 ---------- */
const BOARD = () => T.normBoard({ staff: [{ id: 'a', name: '김하늘', dept: '교무부' }, { id: 'b', name: '김하늘', dept: '행정실' }, { id: 'c', name: '이바다', dept: '' }], courses: [{ id: 'c1', title: '청렴교육' }] });
const put = (b, p, sid) => { const old = T.markOf(b, 'c1', sid), m = { ...T.formMark(old, { link: p.link, date: p.date, code: p.code }), fk: [...((old && old.fk) || []), p.key] }; return T.normBoard(T.setMark(b, 'c1', sid, m.s, m)); };

test('폼 응답: 파일 주소·이수번호가 없어도 골라 넣은 응답은 다시 넣을 때 묻지 않음(같은 날 낸 같은 이름은 넣은 수만큼)', () => {
  const rows = [['타임스탬프', '성명'], ['2026. 11. 2 오후 3:15:00', '김하늘'], ['2026. 11. 2 오후 3:20:00', '김하늘']];
  let b = BOARD();
  const p = T.formPend([], T.formResponses(rows, b), b);
  assert.equal(p.length, 2);
  b = put(b, p[0], 'a');
  assert.equal(T.formPend([], T.formResponses(rows, b), b).length, 1, '하나만 넣었으면 하나는 물음');
  b = put(b, p[1], 'b');
  assert.equal(T.formPend([], T.formResponses(rows, b), b).length, 0);
  // 확인으로 바꾸고 현황판을 내보냈다 합쳐도
  b = T.normBoard(T.setMark(b, 'c1', 'a', 'ok'));
  assert.equal(T.formPend([], T.formResponses(rows, b), T.mergeBoards(BOARD(), b)).length, 0);
  // 새 응답은 물음, 미제출로 돌린 칸은 다시 물음
  assert.equal(T.formPend([], T.formResponses([...rows, ['2026. 11. 9 오전 9:00:00', '김하늘']], b), b).length, 1);
  assert.equal(T.formPend([], T.formResponses(rows, b), T.normBoard(T.setMark(b, 'c1', 'b', ''))).length, 1);
});

test('폼 응답: 반려한 뒤 다시 낸 응답은 새 응답(이수번호가 같거나 없어도), 반려하기 전 응답은 그대로 반려', () => {
  const at = new Date(2026, 10, 3, 12, 0).getTime(), same = (old, rows) => { const r = T.formResponses(rows, BOARD()), h = r.hits[0]; return T.sameForm(old, h, r.when.get(h)); };
  const back = { s: 'back', file: '구글 폼', link: '', code: '충남-직무-2026-001', date: '2026-11-02', at };
  const H = ['타임스탬프', '성명', '이수번호'], row = (t, code) => [H, [t, '이바다', code]];
  assert.equal(same(back, row('2026. 11. 2 오후 3:15:00', '충남-직무-2026-001')), true, '반려 앞 응답');
  assert.equal(same(back, row('2026. 11. 3 오전 11:59:00', '충남-직무-2026-001')), true, '같은 날 반려 앞');
  assert.equal(same(back, row('2026. 11. 3 오후 12:30:00', '충남-직무-2026-001')), false, '같은 날 반려 뒤');
  assert.equal(same(back, row('2026/11/04 9:00:00', '충남-직무-2026-001')), false);
  assert.equal(same({ ...back, code: '' }, [['타임스탬프', '성명'], ['2026-11-04 09:00:00', '이바다']]), false);
  // 반려가 아니면 예전처럼 그대로
  assert.equal(same({ ...back, s: 'ok' }, row('2026/11/04 9:00:00', '충남-직무-2026-001')), true);
});
