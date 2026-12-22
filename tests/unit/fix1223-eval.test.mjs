// 여덟 번째 버그 찾기(2026-12-22) — 평가: 전담 모드 수준 붙여 넣기(표 위 반 이름, 학년·반 나뉜 칸, 두 단 표, 반마다 나눈 시트). 이름은 모두 지어낸 것
import test from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../../web/menus/evaluate/subject-model.js';
import * as SH from '../../web/core/sheet.js';
import { zipStore } from '../../web/core/zip.js';

const ROOM = (...l) => l.map(([ban, count]) => ({ ban, count, except: [] }));
const C4 = ROOM(['3-1', 25], ['3-2', 25], ['4-1', 24], ['4-2', 24]), C2 = C4.slice(0, 2);
const read = (s, o = {}) => J.parseLevels(typeof s === 'string' ? J.toRows(s) : s, { classes: C4, cur: '3-1', ...o });
const put = r => r.items.map(x => `${x.ban}/${x.no}/${x.absent ? '결석' : x.level}`).join(' ');

test('학년과 반이 다른 칸(머리 줄 없음): 고른 반이 아니라 적힌 반으로', () => {
  assert.equal(put(read('4학년\t1반\t5\t상\n4학년\t2반\t6\t중')), '4-1/5/high 4-2/6/mid');
  assert.equal(put(read('4학년\t1\t5\t상')), '4-1/5/high');
  assert.equal(put(read('4학년 1반 5번 상')), '4-1/5/high');
  assert.equal(put(read('3 학년 2 반 5 번 상')), '3-2/5/high');
  // 가르치지 않는 반이면 고른 반에 넣지 않고 알림
  const r = read('4학년 1반 5번 상', { classes: C2 });
  assert.equal(put(r), ''); assert.match(r.skipped[0].why, /명단에 없는 반\(4-1반\)/);
  // 학년만 적혔으면 고른 반이 그 학년일 때만
  const g = read('3학년 5 상\n4학년 6 상');
  assert.equal(put(g), '3-1/5/high'); assert.equal(g.skipped.length, 1);
  // 예전에 되던 꼴 그대로
  assert.equal(put(read('1반 5 상\n2반 5 중', { classes: C2 })), '3-1/5/high 3-2/5/mid');
  assert.equal(put(read('3 1 5 상')), '3-1/5/high');
  assert.equal(put(read('5 상\n6 중')), '3-1/5/high 3-1/6/mid');
});

test('표 위에 적힌 반: 그 반으로, 반마다 이어 붙인 표는 서로 덮어쓰지 않음', () => {
  assert.equal(put(read('4학년 1반 영어 말하기\n번호\t수준\n1\t상\n2\t중')), '4-1/1/high 4-1/2/mid');
  assert.equal(put(read('4학년 1반\t24\n번호\t수준\n1\t상')), '4-1/1/high');
  const two = '3학년 1반\n번호\t수준\n1\t상\n2\t중\n\n3학년 2반\n번호\t수준\n1\t하\n2\t결석';
  assert.equal(put(read(two)), '3-1/1/high 3-1/2/mid 3-2/1/low 3-2/2/결석');
  // 머리 줄이 한 번뿐이거나 없어도
  assert.equal(put(read('번호\t수준\n3학년 1반\t\n1\t상\n3학년 2반\t\n1\t하')), '3-1/1/high 3-2/1/low');
  assert.equal(put(read('3학년 1반\n1번 상\n2번 중\n\n3학년 2반\n1번 하')), '3-1/1/high 3-1/2/mid 3-2/1/low');
  // 쪽마다 머리 줄이 되풀이되는 표는 같은 반
  assert.equal(put(read('4학년 1반\n번호\t수준\n1\t상\n번호\t수준\n2\t중')), '4-1/1/high 4-1/2/mid');
  assert.equal(put(read('가람반\n번호\t수준\n1\t상\n\n솔빛반\n번호\t수준\n1\t하', { classes: ROOM(['가람', 25], ['솔빛', 25]), cur: '가람' })), '가람/1/high 솔빛/1/low');
  // 가르치지 않는 반의 표를 고른 반에 넣지 않음
  const r = read('5학년 1반\n번호\t수준\n1\t상');
  assert.equal(put(r), ''); assert.match(r.skipped[0].why, /5-1반/);
});

test('반이 아닌 글은 반으로 읽지 않음: 날짜, 여러 반, 학기 이름, 메모 줄', () => {
  for (const h of ['2026년 3월 2일 평가', '2026-03-02', '3학년 1~2반 영어', '3학년 1, 2반 영어', '수학 3-2 2단원', '우리반 결과']) assert.equal(put(read(`${h}\n번호\t수준\n1\t상`, { cur: '4-2' })), '4-2/1/high', h);
  assert.equal(put(read('번호\t수준\t메모\n1\t상\t발표를 잘하고\n\t\t2반 친구를 도움\n2\t중\t')), '3-1/1/high 3-1/2/mid');
  assert.equal(put(read('1\t상\t2반 친구를 도움\n2\t중\t')), '3-1/1/high 3-1/2/mid');
});

test('두세 단으로 나란한 표: 오른쪽 단 학생도 읽고, 이름은 메모에 남지 않음', () => {
  const r = read('번호\t이름\t수준\t번호\t이름\t수준\t비고\n1\t김하늘\t상\t14\t이바다\t중\t이바다가 김하늘을 도움\n2\t한가람\t중\t15\t박솔빛\t하\t');
  assert.equal(put(r), '3-1/1/high 3-1/2/mid 3-1/14/mid 3-1/15/low');
  assert.ok(!/하늘|바다|가람|솔빛/.test(JSON.stringify(r)), JSON.stringify(r));
  assert.equal(put(read('번호\t수준\t\t번호\t수준\n1\t상\t\t14\t중')), '3-1/1/high 3-1/14/mid');
  assert.equal(put(read('번호\t점수\t번호\t점수\n1\t95\t14\t60')), '3-1/1/top 3-1/14/mid');
  // 단마다 반이 다르면 차례대로
  assert.equal(put(read('3학년 1반\t\t3학년 2반\t\n번호\t수준\t번호\t수준\n1\t상\t1\t하\n2\t중\t3\t하')), '3-1/1/high 3-1/2/mid 3-2/1/low 3-2/3/low');
  // 머리 줄이 없을 때: 예전에는 「14 이바다 중」이 1번 학생 메모가 되었음
  const n = read('1\t김하늘\t상\t14\t이바다\t중\n2\t한가람\t중\t15\t박솔빛\t하\n3\t오새봄\t하\t\t\t');
  assert.equal(put(n), '3-1/1/high 3-1/14/mid 3-1/2/mid 3-1/15/low 3-1/3/low');
  assert.ok(n.items.every(x => !x.memo), JSON.stringify(n.items));
  assert.equal(put(read('1 상 2 중 3 하')), '3-1/1/high 3-1/2/mid 3-1/3/low');
  // 수준이 빈 학생의 이름도 다른 학생 메모에 남지 않음
  assert.equal(read('1\t김하늘\t상\t이바다와 발표함\n2\t이바다\t\t').items[0].memo, '○○○와 발표함');
  // 메모 속 숫자는 그대로 메모
  assert.equal(read('1\t상\t3\t중간에 멈춤\n2\t중\t발표\n3\t하\t없음').items[0].memo, '3 중간에 멈춤');
});

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const xlsx = sheets => zipStore([
  { name: '[Content_Types].xml', data: '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
  { name: 'xl/workbook.xml', data: `<workbook ${NS}><sheets>${sheets.map(([n, , st], i) => `<sheet name="${n}" sheetId="${i + 1}"${st ? ` state="${st}"` : ''} r:id="r${i + 1}"/>`).join('')}</sheets></workbook>` },
  { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="r${i + 1}" Target="worksheets/s${i + 1}.xml"/>`).join('')}</Relationships>` },
  ...sheets.map(([, rows], i) => ({ name: `xl/worksheets/s${i + 1}.xml`, data: `<worksheet ${NS}><sheetData>${rows.map(r => `<row>${r.map(c => `<c t="inlineStr"><is><t>${c}</t></is></c>`).join('')}</row>`).join('')}</sheetData></worksheet>` }))
]);
test('엑셀 파일: 반마다 시트를 나눴으면 시트 이름의 반으로 모두, 아니면 첫 시트만', async () => {
  const load = async (sheets, file = '영어.xlsx', cur = '3-2') => { const x = J.sheetLines(await SH.readSheets(xlsx(sheets)), C4, file); return put(J.parseLevels(x.rows, { classes: C4, cur: x.ban || cur })); };
  const T = (...l) => [['번호', '수준'], ...l];
  assert.equal(await load([['표지', [['영어']]], ['3-1', T(['1', '상'])], ['3학년 2반', T(['1', '하'])]]), '3-1/1/high 3-2/1/low');
  assert.equal(await load([['3-1', T(['1', '상'])], ['4-1', T(['1', '하']), 'hidden']]), '3-1/1/high');
  assert.equal(await load([['말하기', T(['1', '상'])], ['듣기', T(['1', '하'])]]), '3-2/1/high');
  assert.equal(await load([['Sheet1', T(['1', '상'])]], '3-1 영어.xlsx'), '3-1/1/high');
  assert.deepEqual((await SH.readXlsx(xlsx([['3-1', T(['1', '상'])], ['3-2', T(['1', '하'])]])))[1], ['1', '상']); // 다른 화면은 예전대로 첫 시트
});
