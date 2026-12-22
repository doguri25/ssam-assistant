/* 2026-12-22 버그 찾기(학급·연수·공휴일) — 다시 생기지 않게. 예시 이름은 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import * as T from '../../web/menus/training/training-model.js';
import * as I from '../../web/menus/class/class-import.js';
import * as M from '../../web/menus/class/class-model.js';
import { HOLIDAYS, dayIssues } from '../../web/core/calendar.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
const staff = rows => T.parseStaff(rows.map(r => r.join('\t')).join('\n')).map(s => `${s.name}|${s.dept}${s.kind ? '|' + s.kind : ''}`);

test('[1] 두 단·세 단 교직원 명단: 단마다 한 사람씩, 부서도 그 단 것(왼쪽 단 먼저)', () => {
  assert.deepEqual(staff([['연번', '부서', '성명', '연번', '부서', '성명'], ['1', '교무부', '김하늘', '3', '연구부', '한가람'], ['2', '행정실', '이바다', '4', '과학부', '박솔빛']]),
    ['김하늘|교무부', '이바다|행정실', '한가람|연구부', '박솔빛|과학부']);
  // 이름이 앞인 차례, 오른쪽 단이 먼저 끝난 줄
  assert.deepEqual(staff([['성명', '부서', '성명', '부서'], ['김하늘', '교무부', '한가람', '연구부'], ['이바다', '행정실', '', '']]), ['김하늘|교무부', '이바다|행정실', '한가람|연구부']);
  // 단 사이 빈 칸, 구분 칸
  assert.deepEqual(staff([['순', '구분', '성명', '', '순', '구분', '성명'], ['1', '교원', '김하늘', '', '2', '공무직', '박솔빛']]), ['김하늘||교원', '박솔빛||공무직']);
  // 부서 칸 하나에 이름 칸 여럿
  assert.deepEqual(staff([['부서', '성명', '성명'], ['교무부', '김하늘', '이바다']]), ['김하늘|교무부', '이바다|교무부']);
  assert.equal(staff([['부서', '성명', '부서', '성명', '부서', '성명'], ['교무부', '김하늘', '연구부', '이바다', '행정실', '한가람']]).join(), '김하늘|교무부,이바다|연구부,한가람|행정실');
});
test('[1] 그대로 지킴: 되풀이가 아닌 두 이름 칸은 첫 칸만', () => {
  assert.deepEqual(staff([['부서', '성명(한글)', '성명(한자)'], ['교무부', '김하늘', '金하늘']]), ['김하늘|교무부']);
  assert.deepEqual(staff([['연번', '소속', '직위', '성명'], ['1', '교무부', '부장', '김하늘']]), ['김하늘|교무부 부장']);
});
test('[6] 띄어 쓴 머리·부서명·담당업무 칸도 부서로, 부서 없이 넣은 사람은 다시 넣으면 부서를 채움', () => {
  assert.deepEqual(staff([['연번', '소 속', '직 위', '성 명'], ['1', '교무부', '교사', '김하늘'], ['2', '행정실', '주무관', '이바다']]), ['김하늘|교무부 교사', '이바다|행정실 주무관']);
  assert.deepEqual(staff([['순', '부서명', '이름'], ['1', '교무부', '김하늘']]), ['김하늘|교무부']);
  assert.deepEqual(staff([['이름', '담당 업무(2026)'], ['김하늘', '생활지도']]), ['김하늘|생활지도']);
  assert.deepEqual(staff([['구 분', '성 명'], ['공무직', '김하늘']]), ['김하늘||공무직']);
  // 머리 말뿐인 줄(이름 칸 없음)은 사람이 아님
  assert.deepEqual(staff([['순', '부서명', '담당업무'], ['1', '교무부', '김하늘']]), ['김하늘|교무부']);
  const m = T.mergeStaff([{ id: 's0', name: '김하늘', dept: '', kind: '' }], [{ name: '김하늘', dept: '3학년 담임' }, { name: '이바다', dept: '행정실' }]);
  assert.deepEqual([m.added, m.filled, m.staff.length], [1, 1, 2]);
  assert.deepEqual(m.staff[0], { id: 's0', name: '김하늘', dept: '3학년 담임', kind: '교원' });
  // 같은 이름 두 사람을 한 번에 넣으면 둘, 고른 구분은 그대로
  assert.equal(T.mergeStaff([], [{ name: '김하늘', dept: '' }, { name: '김하늘', dept: '교무부' }]).staff.length, 2);
  assert.equal(T.mergeStaff([{ id: 's0', name: '김하늘', dept: '', kind: '직원' }], [{ name: '김하늘', dept: '3학년 담임' }]).staff[0].kind, '직원');
});
test('[9] 명단 아래 합계 줄은 사람이 아님(성이 계씨인 사람은 그대로)', () => {
  assert.deepEqual(staff([['부서', '성명'], ['교무부', '김하늘'], ['행정실', '계하늘'], ['계', '2명']]), ['김하늘|교무부', '계하늘|행정실']);
  assert.deepEqual(staff([['성명', '부서'], ['김하늘', '교무부'], ['합 계', '1명']]), ['김하늘|교무부']);
  assert.deepEqual(staff([['연번', '부서', '성명', '연번', '부서', '성명'], ['1', '교무부', '김하늘', '2', '연구부', '한가람'], ['3', '행정실', '이바다', '', '계', '3명']]), ['김하늘|교무부', '이바다|행정실', '한가람|연구부']);
  for (const tail of ['합계\t2명', '계 2명', '총 2명', '총원, 2명', '계']) assert.deepEqual(T.parseStaff(`김하늘\t교무부\n이바다\t행정실\n${tail}`).map(s => s.name), ['김하늘', '이바다'], tail);
});

test('[2] 이름이 조금만 겹치는 이수증은 맞추지 않음', () => {
  const items = T.DEFAULTS.map((title, i) => ({ id: 'i' + i, title }));
  const best = t => (T.bestCourse(items, t) || {}).title || null;
  for (const t of ['정보보안교육 이수증.pdf', '장애인 인권교육 이수증.pdf', '디지털 교과서 활용\n한국장애인고용공단']) assert.equal(best(t), null, t);
  assert.equal(best('개인정보 이수증'), '개인정보보호 교육');
  assert.equal(best('장애인식개선.pdf'), '장애인식개선 교육');
  assert.equal(best('직장 내 장애인 인식개선 교육 이수증.pdf'), '장애인식개선 교육');
  assert.equal(best('직장 내 괴롭힘 예방교육.pdf'), '직장 내 괴롭힘 예방교육');
  assert.equal(best('직장내괴롭힘.pdf'), '직장 내 괴롭힘 예방교육');
  assert.equal(best('심폐소생술 이수증'), '심폐소생술 등 응급처치 교육');
  assert.equal(best('자살예방교육'), '생명존중(자살예방) 교육');
  assert.equal(best('아동학대예방'), '아동학대 예방 및 신고의무자 교육');
});

test('[3] 폼 응답을 다시 넣어도 확인·이수일·이수번호는 그대로, 반려는 새 응답으로', () => {
  const h = { link: '', date: '2026-11-02', code: '' };
  assert.deepEqual(T.formMark({ s: 'ok', date: '2026-10-30', code: '충남-직무-2026-001', file: 'a.pdf' }, h), { s: 'ok', file: '구글 폼', link: '', code: '충남-직무-2026-001', date: '2026-10-30', note: '' });
  assert.deepEqual(T.formMark({ s: 'back', date: '2026-10-30', note: '다시', kept: true, file: 'a.pdf' }, { ...h, link: 'https://x/1' }), { s: 'sent', file: 'a.pdf', link: 'https://x/1', code: '', date: '2026-11-02', note: '' });
  assert.deepEqual(T.formMark(null, h), { s: 'sent', file: '구글 폼', link: '', code: '', date: '2026-11-02', note: '' });
});

test('[10] 폼에서 연수를 여러 개 고른 응답은 연수마다 제출', () => {
  const b = { staff: [{ id: 'a', name: '김하늘', dept: '' }, { id: 'b', name: '이바다', dept: '' }], marks: {},
    courses: [{ id: 'x', title: '청렴교육' }, { id: 'y', title: '학교폭력 예방교육' }, { id: 'z', title: '학교폭력 예방교육 심화' }, { id: 'p', title: '개인정보보호 교육' }] };
  const f = (cell, name = '김하늘', code = '') => T.formResponses([['성명', '연수', '이수번호'], [name, cell, code]], b);
  const ids = r => r.hits.map(h => h.cid).sort().join();
  assert.equal(ids(f('청렴교육, 학교폭력 예방교육')), 'x,y');
  assert.equal(ids(f('학교폭력 예방교육 심화')), 'z', '긴 이름 안의 짧은 이름은 아님');
  assert.equal(ids(f('학교폭력 예방교육, 학교폭력 예방교육 심화')), 'y,z');
  assert.equal(ids(f('청렴')), 'x');
  // 이수번호 하나는 어느 연수 것인지 몰라 비움
  const r = f('청렴교육, 개인정보보호 교육', '김하늘', '충남-직무-2026-001');
  assert.deepEqual(r.hits.map(h => [h.cid, h.code, h.codeLost]).sort(), [['p', '', true], ['x', '', true]]);
  assert.deepEqual(f('청렴교육', '김하늘', '충남-직무-2026-001').hits.map(h => [h.code, h.codeLost]), [['충남-직무-2026-001', undefined]]);
  // 이름을 못 맞추면 연수마다 골라 달라고
  assert.deepEqual(f('청렴교육, 개인정보보호 교육', '최누리').miss.map(m => m.course).sort(), ['p', 'x']);
});

test('[8] 이수증 기간 끝에 연도가 없으면 앞 날짜의 연도로', () => {
  const d = (t, today = '2026-12-22') => T.certDate(t, today);
  assert.equal(d('연수기간: 2026. 3. 2. ~ 3. 20.\n2026년 3월 20일\n원장'), '2026-03-20');
  assert.equal(d('연수기간: 2026.03.02.~03.20.\n새싹연수원\n2026. 3. 25.'), '2026-03-20');
  assert.equal(d('교육기간 2026년 3월 2일 ~ 3월 20일'), '2026-03-20');
  assert.equal(d('교육기간 2026년 3월 2일(월)부터 3월 20일(금)까지'), '2026-03-20');
  assert.equal(d('연수기간: 2026. 3. 2.(월) ~ 20.(금)'), '2026-03-20');
  assert.equal(d('연수기간: 2026. 3. 2. 09:00 ~ 3. 20. 15:00'), '2026-03-20');
  assert.equal(d('연수기간: 2025. 12. 20. ~ 1. 10.'), '2026-01-10', '해를 넘김');
  assert.equal(d('연수기간: 2026. 3. 2. ~ 2026. 3. 20.'), '2026-03-20');
  // 시각·시간은 날짜가 아님
  for (const t of ['~ 15:30', '~ 3시간', '~ 3.5시간', '- 30시간', '09:00 ~ 15:30', '09:00~16시', '~ 3차시', '~ 20일간', '~ 3. 20:30', '']) assert.equal(d(`교육기간: 2026. 3. 2. ${t}`), '2026-03-02', t);
  // 끝나지 않은 기간은 첫날(지금 규칙)
  assert.equal(d('학습기간: 2026. 3. 2. ~ 12. 31.', '2026-11-19'), '2026-03-02');
});

const jindo = (head, rows, sep = ' | ') => I.parseJindo(['2026학년도', '수학과 교육과정 연간지도계획', head.join(sep), ...rows.map(r => r.join(sep))].join('\n'), { today: '2026-03-02', year: 2026 });
const pick = r => r.subjects[0].lessons.map(l => [l.week, l.from, l.unit, l.title, l.no, l.pages, l.memo]);
test('[4] 「차시」 칸이 「학습 주제」 앞에 있는 진도표', () => {
  const head = ['주', '기간', '단원명', '차시', '학습 주제', '쪽수', '비고'];
  const want = [[1, '2026-03-02', '1. 곱셈', '곱셈 알기', '1/3', '8~9', ''], [1, '2026-03-02', '1. 곱셈', '곱셈하기', '2/3', '10~11', '평가'], [2, '2026-03-09', '1. 곱셈', '정리하기', '3/3', '12~13', '']];
  // 한글 표(합친 칸은 빠짐)와 엑셀(빈 칸)
  assert.deepEqual(pick(jindo(head, [['1', '3.2~3.6', '1. 곱셈', '1/3', '곱셈 알기', '8~9', ''], ['2/3', '곱셈하기', '10~11', '평가'], ['2', '3.9~3.13', '3/3', '정리하기', '12~13', '']])), want);
  assert.deepEqual(pick(jindo(head, [['1', '3.2~3.6', '1. 곱셈', '1/3', '곱셈 알기', '8~9', ''], ['', '', '', '2/3', '곱셈하기', '10~11', '평가'], ['2', '3.9~3.13', '', '3/3', '정리하기', '12~13', '']], '\t')), want);
  // 차시와 주제 사이 성취기준 칸(아래 줄은 합쳐져 빠짐)
  assert.deepEqual(pick(jindo(['단원', '차시', '성취기준', '학습 내용', '쪽수'], [['1. 곱셈', '1/2', '[4수01-01]', '곱셈 알기', '8~9'], ['2/2', '곱셈하기', '10~11']])).map(l => [l[2], l[3], l[5]]), [['1. 곱셈', '곱셈 알기', '8~9'], ['1. 곱셈', '곱셈하기', '10~11']]);
});
test('[4] 제재 칸이 앞에 있어도 학습 주제 칸, 쪽수는 「교과서(쪽)」 칸', () => {
  assert.deepEqual(pick(jindo(['단원', '제재', '차시', '학습 주제', '학습 활동', '교과서(쪽)', '비고'], [['1. 시', '봄', '1/1', '시 읽기', '낭송', '4~5', '평가']])).map(l => l.slice(3)), [['시 읽기', '1/1', '4~5', '평가']]);
});
test('[4] 그대로 지킴: 차시가 주제 뒤인 표, 다음 교과 표는 따로 봄', () => {
  const r = I.parseJindo(['2026학년도', '수학과 교육과정 연간지도계획', '단원 | 차시 | 학습 주제 | 쪽수', '1. 곱셈 | 1/1 | 곱셈 알기 | 8~9',
    '국어과 교육과정 연간지도계획', '단원 | 학습 주제 | 차시 | 쪽수 | 학습 내용', '1. 시 | 시 읽기 | 1/1 | 4~5 | 낭송'].join('\n'), { today: '2026-03-02', year: 2026 });
  assert.deepEqual(r.subjects.map(s => [s.lessons[0].unit, s.lessons[0].title, s.lessons[0].pages, s.lessons[0].memo]), [['1. 곱셈', '곱셈 알기', '8~9', ''], ['1. 시', '시 읽기', '4~5', '낭송']]);
});
test('[5] 「2주」「4월」「3월 9일~3월 13일」 칸은 단원이 아님', () => {
  const head = ['주', '기간', '단원', '학습 주제', '차시', '쪽수'], first = ['1주', '3.2~3.6', '1. 곱셈', '곱셈 알기', '1/3', '8~9'];
  const last = r => pick(r).pop();
  for (const w of ['2주', '2주차', '제2주', '제 2 주']) assert.deepEqual(last(jindo(head, [first, [w, '3.9~3.13', '정리하기', '3/3', '12~13']])), [2, '2026-03-09', '1. 곱셈', '정리하기', '3/3', '12~13', ''], w);
  for (const m of ['3월', '3월 2주']) assert.deepEqual(last(jindo(head, [first, [m, '2', '3.9~3.13', '정리하기', '3/3', '12~13']])), [2, '2026-03-09', '1. 곱셈', '정리하기', '3/3', '12~13', ''], m);
  for (const p of ['3월 9일~3월 13일', '3월 9일(월) ~ 3월 13일(금)', '3월 9일~13일', '3월 9일(월)∼13일(금)']) assert.deepEqual(last(jindo(head, [first, ['2', p, '정리하기', '3/3', '12~13']])), [2, '2026-03-09', '1. 곱셈', '정리하기', '3/3', '12~13', ''], p);
  assert.equal(I.periodStart('2월 28일~3월 6일', 2027), '2027-02-28');
  assert.equal(I.periodStart('1월 4일~8일', 2026), '2027-01-04');
  assert.equal(I.jindoYear(['3월 8일~12일'], { today: '2027-04-01', year: 2026 }), 2027);
  // 월·주로 시작하는 진짜 단원 이름은 그대로
  assert.equal(last(jindo(head, [['1', '3.2~3.6', '3월의 노래', '노래하기', '1/1', '8~9']]))[2], '3월의 노래');
});

test('[7] 노동절·제헌절(2026년부터)과 대체공휴일', () => {
  const want = { '2026-05-01': '노동절', '2026-07-17': '제헌절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일(노동절)', '2027-07-17': '제헌절', '2027-07-19': '대체공휴일(제헌절)', '2028-05-01': '노동절', '2028-07-17': '제헌절' };
  for (const [d, n] of Object.entries(want)) assert.equal(HOLIDAYS[d], n, d);
  assert.deepEqual(dayIssues('2027-07-19', {}), ['공휴일(대체공휴일(제헌절))']);
  assert.equal(HOLIDAYS['2025-07-17'], undefined);
});

test('[11] 교시 수 줄이기: 오늘부터면 지난날은 그때 교시 수, 처음부터면 모든 판', () => {
  const r = ['국어', '수학', '사회', '과학', '체육', '영어'], cells = [r, r, r, r, r];
  const tt = M.normTimetable({ periods: 6, cells });
  const a = M.setPeriods(tt, 5, '2026-12-22');
  assert.deepEqual([M.periodsOn(a, '2026-12-21'), M.periodsOn(a, '2026-12-22'), a.periods], [6, 5, 5]);
  const ctx = { tt: a, subjects: [], log: { '2026-12-16': { 6: { status: 'done', subject: '영어' } } }, breaks: [], events: [], extra: {}, today: '2026-12-22' };
  assert.deepEqual(M.slotsOn(ctx, '2026-12-16').pop(), { period: 6, subject: '영어' });
  assert.equal(M.slotsOn(ctx, '2026-12-17').length, 6);
  assert.equal(M.slotsOn(ctx, '2026-12-23').length, 5);
  // 처음부터: 예전 시간표 판(칸)은 남고 교시 수만 모두
  const two = M.replaceTimetable(tt, { periods: 6, cells: [r, r, r, r, ['미술', ...r.slice(1)]] }, '2026-11-02');
  const all = M.setPeriods(two, 5);
  assert.deepEqual([M.periodsOn(all, '2026-10-01'), M.periodsOn(all, '2026-12-01')], [5, 5]);
  assert.deepEqual([M.cellsOn(all, '2026-10-01')[4][0], M.cellsOn(all, '2026-12-01')[4][0]], ['국어', '미술']);
  // 같은 날 다시 늘리면 처음 시간표로
  assert.equal(M.setPeriods(a, 6, '2026-12-22').versions, undefined);
});
