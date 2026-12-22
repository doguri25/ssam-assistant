// 아홉 번째 버그 찾기(2026-12-24) — 평가: 행특 「메모 한꺼번에 넣기」 한 줄에 여러 학생(memo-split.js), 전담 수준 붙여넣기 한 줄 두 학생. 글·이름은 모두 지어낸 것
import test from 'node:test';
import assert from 'node:assert/strict';
import { bulkMemos, settle } from '../../web/menus/evaluate/memo-split.js';
import { parseLevels, toRows } from '../../web/menus/evaluate/subject-model.js';

const plain = (text, has) => { const { rows } = bulkMemos(text, has); assert.ok(rows.every(r => !r.ask), '묻지 않음: ' + text); return rows.map(r => [r.no, r.memo]); };
const asked = (text, has) => { const { rows } = bulkMemos(text, has); assert.ok(rows.some(r => r.ask), '물음: ' + text); return settle(rows, true).map(r => [r.no, r.memo]); };

test('한 줄의 두 학생: 분명하면 나눔', () => {
  assert.deepEqual(plain('5번 성실 8번 차분'), [[5, '성실'], [8, '차분']]);
  assert.deepEqual(plain('5번 성실함, 8번은 급식을 잘 먹음'), [[5, '성실함'], [8, '급식을 잘 먹음']]);
  assert.deepEqual(plain('3번 발표 잘함, 7번 배려심 깊음\n4번 차분함'), [[3, '발표 잘함'], [7, '배려심 깊음'], [4, '차분함']]);
  assert.deepEqual(plain('1번 성실 2번 차분 3번 밝고 명랑함'), [[1, '성실'], [2, '차분'], [3, '밝고 명랑함']]);
  assert.deepEqual(plain('5번 성실, 8·9번 차분'), [[5, '성실'], [8, '차분'], [9, '차분']]);
});
test('줄 앞 번호: 「5번은」「3, 5번」「3~5번」도 그 번호 학생에게(차례대로 1번부터 들어가지 않음)', () => {
  assert.deepEqual(plain('5번은 발표를 잘함\n8번은 차분함'), [[5, '발표를 잘함'], [8, '차분함']]);
  assert.deepEqual(plain('3, 5번 청소를 잘함'), [[3, '청소를 잘함'], [5, '청소를 잘함']]);
  for (const s of ['3~5번 청소를 잘함', '3-5번 청소를 잘함']) assert.deepEqual(plain(s), [3, 4, 5].map(n => [n, '청소를 잘함']));
  assert.deepEqual(plain('- 5번 성실함\n- 8번 차분함'), [[5, '성실함'], [8, '차분함']]);
  assert.deepEqual(plain('5번이 8번을 도와줌'), [[5, '8번을 도와줌']]);
});
test('횟수·점수·친구 말은 나누지도 묻지도 않음', () => {
  for (const s of ['줄넘기 8번 성공', '심부름을 8번 다녀옴', '발표 잘함, 하루에 8번 발표함', '성실함, 3번 지각함', '줄넘기 10번 연속 성공', '수학 90점, 8번 문제를 풂', '모둠 활동 때 9번과 다툼 뒤 화해함', '8번을 도와줌', '발표 8번 적극적으로 함', '1인 1역 꾸준함, 발표 자신감 생김'])
    assert.deepEqual(plain('5번 ' + s), [[5, s]]);
  // 우리 반에 없는 번호는 횟수
  assert.deepEqual(plain('5번 줄넘기 잘함, 30번 뛰어넘음', n => n <= 25), [[5, '줄넘기 잘함, 30번 뛰어넘음']]);
});
test('분명하지 않으면 나눈 안을 붙여 묻고, 그대로 넣기도 됨', () => {
  assert.deepEqual(asked('3번 5번 청소를 잘함'), [[3, '청소를 잘함'], [5, '청소를 잘함']]);
  assert.deepEqual(asked('5번 청소 잘함, 8번 급식 잘 먹음'), [[5, '청소 잘함'], [8, '급식 잘 먹음']]);
  const { rows } = bulkMemos('3, 5번 청소 잘함, 8번 급식 잘 먹음\n9번 밝음');
  assert.deepEqual(settle(rows, true), [{ no: 3, memo: '청소 잘함' }, { no: 5, memo: '청소 잘함' }, { no: 8, memo: '급식 잘 먹음' }, { no: 9, memo: '밝음' }]);
  assert.deepEqual(settle(rows, false), [{ no: 3, memo: '청소 잘함, 8번 급식 잘 먹음' }, { no: 5, memo: '청소 잘함, 8번 급식 잘 먹음' }, { no: 9, memo: '밝음' }]);
});
test('번호 없는 줄: 자리가 없으면 앞 학생 글의 이어짐, 자리가 있으면 차례대로(지금처럼)', () => {
  assert.deepEqual(plain('3 성실함\n발표도 잘함\n4 차분함'), [[3, '성실함, 발표도 잘함'], [4, '차분함']]);
  assert.deepEqual(plain('1 성실함\n차분함\n3 밝음'), [[1, '성실함'], [null, '차분함'], [3, '밝음']]);
  assert.deepEqual(plain('성실함\n차분함'), [[null, '성실함'], [null, '차분함']]);
});
test('엑셀 붙여넣기(번호⇥이름⇥메모)는 예전 그대로', () => {
  const r = bulkMemos('번호\t이름\t메모\n1\t김하늘\t성실함\n2\t이바다\t\n3\t한가람\t"차분함\n발표 잘함"');
  assert.deepEqual(r.rows, [{ no: 1, memo: '성실함' }, { no: 2, memo: '' }, { no: 3, memo: '차분함, 발표 잘함' }]);
  assert.equal(r.names, 3);
});
test('전담 수준 붙여넣기: 「5번 상 성실 8번 중 차분」을 두 학생으로, 횟수는 메모 그대로', () => {
  const classes = [{ ban: '3-1', count: 10, except: [] }, { ban: '3-2', count: 10, except: [] }];
  const L = s => parseLevels(toRows(s), { classes, cur: '3-1' }).items.map(x => [x.ban, x.no, x.level, x.memo]);
  assert.deepEqual(L('5번 상 성실 8번 중 차분'), [['3-1', 5, 'high', '성실'], ['3-1', 8, 'mid', '차분']]);
  assert.deepEqual(L('3-2 5번 상 성실함 6번 하 노력 9번 중'), [['3-2', 5, 'high', '성실함'], ['3-2', 6, 'low', '노력'], ['3-2', 9, 'mid', '']]);
  assert.deepEqual(L('5번 상 8번 중 2번 성공'), [['3-1', 5, 'high', '8번 중 2번 성공']]);
  assert.deepEqual(L('5번 상 8번 상 받음'), [['3-1', 5, 'high', '8번 상 받음']]);
});
