// 평가지 채점 전담 모드(2026-12-22 「수행평가에 전담교사모드를 만들어서 한 과목을 200명 넘게 평어를 작성할 수 있게 해줘」, 스펙 2026-12-22-subject-teacher-design.md):
// 반 줄 읽기, 수준 표(엑셀에서 붙여 넣기) 읽기, 파일 이름의 반, 반 사이 겹침, 진행 셈, 교과 평어·한눈에에서 반마다 따로. 이름은 지어낸 것
import test from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../../web/menus/evaluate/subject-model.js';
import { maskPersons } from '../../web/core/chat-names.js';
import { routeText } from '../../web/core/chat-route.js';
import { offlineAnswer, searchGuide } from '../../web/core/chat-knowledge.js';
import { grStage, mergeSets } from '../../web/menus/evaluate/eval-stage.js';

const T = s => s.split('\n').map(l => l.split('\t'));
const cls = (...bans) => bans.map(b => ({ ban: b, count: 25, except: [] }));

test('반 이름: 학년·반을 「3-1」로, 숫자만이면 반, 한글 반 이름은 그대로', () => {
  for (const [a, b] of [['3-1', '3-1'], ['3학년 1반', '3-1'], ['3-1반', '3-1'], ['3 - 01', '3-1'], ['3–2', '3-2'], ['1반', '1'], ['2', '2'], ['가람반', '가람'], ['4학년 가람반', '4-가람'], ['03월 01일', '3-1'], ['2026-03-02', '3-2'], ['', '']]) assert.equal(J.normBan(a), b, a);
  assert.deepEqual(['3-1', '1', '가람', '4-가람'].map(J.banLabel), ['3-1반', '1반', '가람반', '4-가람반']);
  assert.deepEqual(['3-1', '1', '가람', '6-가람'].map(J.banGrade), [3, 0, 0, 6]);
});

test('반 넣기: 한 줄에 한 반 — 학생 수, 결번. 못 읽은 줄·겹친 반은 알려 줌', () => {
  const r = J.parseClasses('3-1 25\n3학년 2반 26명 결번 7, 15\n3-3\t24\t3\n가람반 20\n\n모르는 줄\n3-1 30\n3-4 0\n3-5 61');
  assert.deepEqual(r.classes, [{ ban: '3-1', count: 25, except: [] }, { ban: '3-2', count: 26, except: [7, 15] }, { ban: '3-3', count: 24, except: [3] }, { ban: '가람', count: 20, except: [] }]);
  assert.deepEqual(r.bad, ['모르는 줄', '3-1 30', '3-4 0', '3-5 61']);
  // 결번은 그 반 학생 수 안만, 다시 줄로 쓰면 같은 반
  assert.deepEqual(J.parseClasses('3-1 25 결번 7, 40').classes[0].except, [7]);
  assert.equal(J.classLines(r.classes), '3-1 25\n3-2 26 결번 7, 15\n3-3 24 결번 3\n가람 20');
  assert.deepEqual(J.parseClasses(J.classLines(r.classes)).classes, r.classes);
  assert.equal(J.makeLines(3, 4, 28), '3-1 28\n3-2 28\n3-3 28\n3-4 28');
  assert.equal(J.studentCount(r.classes), 25 + 24 + 23 + 20);
});

test('수준 표: 머리(반·번호·이름·수준·메모)를 알아보고 이름은 버림, 결석은 따로', () => {
  const r = J.parseLevels(T('반\t번호\t이름\t평가 결과\t비고\n3-1\t1\t김하늘\t상\t발음이 또렷함\n3-1\t2\t이바다\t매우 잘함\t\n3-1\t3\t한가람\t결석\t\n3학년 2반\t1\t박솔빛\t노력 요함\t\n3-2\t2\t새벽\t보통\t친구를 도움\n3-9\t1\t없는반\t상\t'), { classes: cls('3-1', '3-2') });
  assert.deepEqual(r.items, [
    { ban: '3-1', no: 1, level: 'high', score: null, memo: '발음이 또렷함', absent: false },
    { ban: '3-1', no: 2, level: 'top', score: null, memo: '', absent: false },
    { ban: '3-1', no: 3, level: null, score: null, memo: '', absent: true },
    { ban: '3-2', no: 1, level: 'low', score: null, memo: '', absent: false },
    { ban: '3-2', no: 2, level: 'mid', score: null, memo: '친구를 도움', absent: false }]);
  assert.ok(!JSON.stringify(r).includes('김하늘') && !JSON.stringify(r).includes('없는반'), '이름은 결과 어디에도 없음');
  assert.deepEqual(r.skipped.map(x => [x.line, x.why]), [[7, '명단에 없는 반(3-9반)']]);
});

test('메모 속 학생 이름: 표의 이름 칸에서 배운 이름은 읽을 때 지움(성 없이 부른 이름도), 낱말은 그대로', () => {
  const r = J.parseLevels(T('반\t번호\t이름\t수준\t비고\n3-1\t1\t김하늘\t상\t박솔빛과 짝을 이끔\n3-1\t2\t박솔빛\t중\t하늘이와 다툰 뒤 화해함\n3-1\t3\t남궁다율\t하\t남궁다율은 솔빛에게 물어봄\n3-1\t4\t이바다\t상\t바다를 그린 그림을 설명함, 바다이야기\n3-1\t5\t최정수\t중\t정수를 바르게 더함'), { classes: cls('3-1') });
  assert.deepEqual(r.items.map(x => x.memo), ['○○○과 짝을 이끔', '○○○이와 다툰 뒤 화해함', '○○○은 ○○○에게 물어봄', '바다를 그린 그림을 설명함, 바다이야기', '정수를 바르게 더함']);
});

test('메모를 AI로 보낼 때: 「빛」으로 끝나는 이름도 가림, 빛깔 낱말은 그대로', () => {
  const m = s => maskPersons(s, { memo: true }).text;
  assert.deepEqual(['박솔빛과 짝 활동을 이끔', '이한빛을 도움', '최은빛이 발표함'].map(m), ['○○○과 짝 활동을 이끔', '○○○을 도움', '○○○이 발표함']);
  for (const s of ['하늘빛을 표현함', '노을빛과 어울리는 색을 고름', '주황빛이 나게 칠함', '연두빛을 섞음', '황금빛으로 꾸밈', '구릿빛이 도는 색을 만듦']) assert.equal(m(s), s);
});

test('수준 표: 학년·반 칸이 따로, 반 칸이 비면(셀 병합) 위 반, 점수만 있으면 90·70·40으로', () => {
  const r = J.parseLevels(T('학년\t반\t번호\t점수\n4\t1\t1\t95\n\t\t2\t70\n\t\t3\t69\n4\t2\t1\t39\n\t\t2\t\n\t\t99\t80'), { classes: cls('4-1', '4-2') });
  assert.deepEqual(r.items.map(x => [x.ban, x.no, x.level, x.score]), [['4-1', 1, 'top', 95], ['4-1', 2, 'high', 70], ['4-1', 3, 'mid', 69], ['4-2', 1, 'low', 39]]);
  assert.deepEqual(r.skipped.map(x => x.why), ['4-2반 명단에 없는 번호(99번)']); // 빈 수준은 말없이 넘어감
});

test('수준 표: 번호 × 반 표(머리에 반 이름)', () => {
  const r = J.parseLevels(T('번호\t3-1\t3-2\t3-3\n1\t상\t중\t하\n2\t잘함\t\t결석\n3\tA\t보통\t△'), { classes: cls('3-1', '3-2', '3-3') });
  assert.deepEqual(r.items.map(x => `${x.ban}:${x.no}:${x.absent ? '결석' : x.level}`), ['3-1:1:high', '3-2:1:mid', '3-3:1:low', '3-1:2:high', '3-3:2:결석', '3-1:3:high', '3-2:3:mid', '3-3:3:low']);
});

test('수준 표: 머리가 없어도 — 「3-1 5 상 메모」, 반이 없으면 지금 고른 반, A~D는 D가 있으면 최상부터', () => {
  const a = J.parseLevels(T('3-1\t5\t상\t목소리가 큼\n3-2\t6\t중'), { classes: cls('3-1', '3-2') });
  assert.deepEqual(a.items.map(x => [x.ban, x.no, x.level, x.memo]), [['3-1', 5, 'high', '목소리가 큼'], ['3-2', 6, 'mid', '']]);
  const b = J.parseLevels(T('1\t상\n2\t김하늘\t중\n3\t하'), { classes: cls('3-1', '3-2'), cur: '3-2' });
  assert.deepEqual(b.items.map(x => [x.ban, x.no, x.level, x.memo]), [['3-2', 1, 'high', ''], ['3-2', 2, 'mid', ''], ['3-2', 3, 'low', '']]);
  const lv = t => J.parseLevels(T(t), { classes: cls('3-1'), cur: '3-1' }).items.map(x => x.level).join();
  assert.equal(lv('1\tA\n2\tB\n3\tC'), 'high,mid,low');
  assert.equal(lv('1\tA\n2\tB\n3\tC\n4\tD'), 'top,high,mid,low');
  // 같은 번호가 두 번이면 뒤 줄로
  assert.equal(lv('1\t상\n1\t하'), 'low');
  assert.deepEqual(J.parseLevels([], { classes: cls('3-1'), cur: '3-1' }), { items: [], skipped: [], scored: 0, top: 0 });
});

test('8개 반 224명도 한 번에 읽음', () => {
  const bans = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `5-${n}`), lv = ['최상', '상', '중', '하'];
  const rows = [['반', '번호', '수준'], ...bans.flatMap(b => Array.from({ length: 28 }, (_, i) => [b, String(i + 1), lv[i % 4]]))];
  const r = J.parseLevels(rows, { classes: bans.map(ban => ({ ban, count: 28, except: [] })) });
  assert.equal(r.items.length, 224); assert.equal(r.skipped.length, 0);
  assert.deepEqual(J.levelSummary(r.items)[0], { ban: '5-1', n: 28, absent: 0, top: 7, high: 7, mid: 7, low: 7 });
  assert.equal(J.levelSummary(r.items).length, 8);
});

test('넣은 수준을 학생 칸으로: 명단 번호를 모두 채우고(수준 없는 학생·결석은 빈 자리), 바뀐 학생만 평어를 다시', () => {
  const c = { ban: '3-1', count: 5, except: [4] }, mk = no => ({ id: 'x' + no, no, pages: [], skip: true, status: 'idle', score: null, level: null, text: '' });
  const items = [{ no: 1, level: 'high', score: null, memo: '큰 소리로 읽음', absent: false }, { no: 2, level: 'mid', score: 60, memo: '', absent: false }, { no: 3, level: null, score: null, memo: '', absent: true }];
  const a = J.applyLevels([], items, c, { slot: mk, id: () => 'n' });
  assert.deepEqual(a.students.map(s => [s.no, s.skip, s.level, s.status]), [[1, false, 'high', 'done'], [2, false, 'mid', 'done'], [3, true, null, 'idle'], [5, true, null, 'idle']]);
  assert.deepEqual(a.absent, [3]);
  assert.deepEqual([a.students[0].summary, a.students[0].given, a.students[1].score], ['큰 소리로 읽음', 1, 60]);
  a.students[0].text = '첫째 평어.'; a.students[1].text = '둘째 평어.'; a.students[1].d = 1;
  const b = J.applyLevels(a.students, [{ ...items[0] }, { ...items[1], level: 'low' }, { no: 5, level: 'top', score: null, memo: '', absent: false }], c, { slot: mk, id: () => 'm', absent: a.absent });
  const s = n => b.students.find(x => x.no === n);
  assert.deepEqual([s(1).text, !!s(1).stale, s(2).level, s(2).stale, s(5).level, b.changed], ['첫째 평어.', false, 'low', true, 'top', 2]);
  assert.deepEqual(b.absent, [3], '이번에 넣지 않은 결석 번호는 그대로');
  // 결석이던 학생에게 수준을 넣으면 결석에서 빠짐
  assert.deepEqual(J.applyLevels(b.students, [{ no: 3, level: 'mid', score: null, memo: '', absent: false }], c, { slot: mk, id: () => 'k', absent: b.absent }).absent, []);
});

test('파일 이름에서 반 찾기', () => {
  const c = cls('3-1', '3-2', '4-1', '가람');
  for (const [f, b] of [['3-1.pdf', '3-1'], ['영어 말하기_3학년 2반.pdf', '3-2'], ['4_1 스캔.PDF', '4-1'], ['가람반.pdf', '가람'], ['scan0001.pdf', null], ['3-11.pdf', null], ['2026-3-1 스캔.pdf', null], ['13-1.pdf', null], ['3-1_1.png', '3-1'], ['3-2_0007.jpg', '3-2'], ['3-1 (2).pdf', '3-1'], ['3-1-2.png', '3-1'], ['2026_3-2 영어.pdf', '3-2'], ['20260302_4-1.pdf', '4-1'], ['3-1-2026.pdf', null], ['2026_3_1.pdf', null]]) assert.equal(J.banOfFile(f, c), b, f);
  assert.equal(J.banOfFile('2반.pdf', cls('5-1', '5-2')), '5-2', '한 학년뿐이면 반만으로');
  assert.equal(J.banOfFile('1반.pdf', c), null, '1반이 두 학년에 있으면 모름');
});

test('겹침: 첫 18자가 같거나 아주 비슷하면, 조사 몇 글자 다른 글도 잡고 다른 글은 잡지 않음', () => {
  const a = '영어로 자기소개하는 표현을 정확하게 익혀 친구와 자신 있게 대화를 나눔.';
  assert.ok(J.tooClose(a, a));
  assert.ok(J.tooClose(a, '영어로 자기소개하는 표현을 정확하게 익혀 짝과 역할을 바꾸어 묻고 답함.'), '첫 18자');
  assert.ok(J.tooClose(a, '자기소개하는 영어 표현을 정확하게 익혀 친구와 자신 있게 대화를 나눔.'), '비슷한 글');
  assert.ok(!J.tooClose(a, '좋아하는 음식을 묻고 답하는 말을 알맞은 억양으로 주고받으며 즐겁게 참여함.'));
  const list = [{ k: 1, t: a }, { k: 2, t: '전혀 다른 문장으로 듣기 활동에 꾸준히 참여함.' }];
  assert.equal(J.findClose('영어로 자기소개하는 표현을 정확하게 익혀 발표함.', list).k, 1);
  assert.equal(J.findClose('노래를 부르며 낱말의 소리를 익힘.', list), null);
});

test('서로 비슷한 평어 찾기: 반을 넘어 뒤에 쓴 것만, 사용함으로 표시한 글은 고칠 글로 세지 않음', () => {
  const a = '영어로 자기소개하는 표현을 정확하게 익혀 친구와 자신 있게 대화를 나눔.', b = '좋아하는 음식을 묻고 답하는 말을 알맞은 억양으로 주고받음.';
  const s = (id, no, text, o = {}) => ({ id, no, text, level: 'high', ...o });
  const recs = [{ students: [s('a1', 1, a), s('a2', 2, b)] }, { students: [s('b1', 1, a), s('b2', 2, b, { d: 1 }), s('b3', 3, '새로운 낱말을 소리 내어 읽고 뜻을 바르게 설명함.'), s('b4', 4, a, { skip: 1 })] }, null];
  assert.deepEqual(J.closeTexts(recs), [{ i: 0, id: 'a2' }, { i: 1, id: 'b1' }]);
  assert.deepEqual(J.closeTexts([{ students: [s('x', 1, a, { d: 1 }), s('y', 2, a, { d: 1 })] }]), [], '둘 다 사용함이면 고칠 글이 없음');
});

test('진행 셈: 반마다 쓴 학생·쓸 학생·결석, 모두 합쳐 몇 명', () => {
  const g = (no, o = {}) => ({ no, skip: 0, level: 'mid', given: 1, text: '', ...o });
  const p = J.progress([{ ban: '3-1', count: 25, except: [3] }, { ban: '3-2', count: 26, except: [] }], [
    { students: [g(1, { text: 'ㄱ' }), g(2), g(4, { text: 'ㄴ', stale: 1 }), { no: 5, skip: 1 }] }, null]);
  assert.deepEqual(p.classes.map(c => [c.ban, c.total, c.ready, c.written, c.todo, c.state]), [['3-1', 24, 3, 1, 2, 'part'], ['3-2', 26, 0, 0, 0, 'none']]);
  assert.deepEqual([p.bans, p.total, p.ready, p.written, p.todo], [2, 50, 3, 1, 2]);
  // 결석은 쓸 학생이 아니라서, 나머지를 다 쓰면 끝
  const q = J.progress([{ ban: '3-1', count: 3, except: [] }], [{ students: [g(1, { text: 'a' }), g(3, { text: 'b' }), { no: 2, skip: 1 }], settings: { absent: [2] } }]);
  assert.deepEqual([q.total, q.absent, q.written, q.pct], [3, 1, 2, 100]);
  assert.equal(p.pct, 2);
  assert.equal(J.progress([{ ban: '1', count: 2, except: [] }], [{ students: [g(1, { text: 'a' }), g(2, { text: 'b' })] }]).classes[0].state, 'done');
});

test('모든 반 엑셀(CSV): 반·번호·수준·점수·평어, 엑셀이 날짜·수식으로 읽지 않게', () => {
  const csv = J.allCsv([{ ban: '3-1', count: 3, except: [] }, { ban: '3-2', count: 1, except: [] }], [
    { students: [{ no: 2, level: 'high', score: 80, text: '말하기에 "자신" 있음, 또렷함.' }, { no: 1, level: 'low', given: 1, text: '=위험' }, { no: 3, skip: 1 }], settings: { absent: [3] } }, null]);
  assert.equal(csv, '\uFEFF반,번호,수준,점수,평어\r\n3-1반,1,하,,\'=위험\r\n3-1반,2,상,80,"말하기에 ""자신"" 있음, 또렷함."\r\n3-1반,3,결석,,\r\n3-2반,1,,,\r\n');
});

test('한눈에·오늘 화면: 전담 묶음의 반 기록은 한 줄로(학생은 모두 합침), 우리 반 기록은 그대로', () => {
  const r = (id, ban, n, jd = 's1') => ({ id, title: `묻고 답하기${ban ? ` · ${ban}반` : ''}`, createdAt: 5, students: Array.from({ length: n }, (_, i) => ({ no: i + 1 })), ...(ban ? { jd: { set: jd, ban } } : {}) });
  const m = mergeSets([r('s1-1b', '3-2', 3), r('x', '', 2), r('s1-0a', '3-1', 4), r('s2-0a', '4-1', 1, 's2')]);
  assert.deepEqual(m.map(b => [b.id, b.title, b.students.length, (b.parts || []).map(p => p.id).join()]), [['s1-0a', '묻고 답하기 · 2개 반', 7, 's1-0a,s1-1b'], ['x', '묻고 답하기', 2, ''], ['s2-0a', '묻고 답하기 · 4-1반', 1, 's2-0a']]);
});

test('한눈에 단계: 수준만 넣은 반(점수 없음)도 채점한 것으로', () => {
  assert.equal(grStage({ students: [{ no: 1, given: 1, level: 'mid', score: null, text: '' }] }), 'result');
  assert.equal(grStage({ students: [{ no: 1, given: 1, level: 'mid', score: null, text: '글' }] }), 'done');
  assert.equal(grStage({ students: [{ no: 1, score: null }] }), 'prep');
});

test('「쌤」: 전담·여러 반 평어는 평가지 채점으로, 전담 시수·우리 반 평어는 예전대로', () => {
  for (const t of ['전담인데 여러 반 평어 써줘', '영어 전담 수행평가 평어 200명 써야 해', '여러 반 평어 한꺼번에 쓰기', '8개 반 수행평가 평어 쓰고 싶어', '전담교사 모드 열어줘']) assert.equal(routeText(t).intent, 'gr', t);
  assert.equal(routeText('전담 시수 체크').intent, 'progress');
  assert.equal(routeText('국어 교과 평어 써줘').intent, 'pyeongeo');
  assert.equal(searchGuide('전담 여러 반 평어는 어떻게 써?', 1)[0].id, 'gr-many');
  assert.match(offlineAnswer('전담 선생님 여러 반 평어 쓰는 방법').text, /전담 · 여러 반/);
});

/* ---------- 버그 찾기에서 확인된 것(2026-12-22) ---------- */
const P = (text, classes = cls('3-1', '3-2'), cur = classes[0].ban) => J.parseLevels(J.toRows(text), { classes, cur });
const short = r => r.items.map(x => `${x.ban}:${x.no}:${x.absent ? '결석' : x.level}${x.memo ? ':' + x.memo : ''}`);

test('빈칸으로 나눈 줄: 「매우 잘함」「노력 요함」은 한 칸, 메모는 끝까지', () => {
  assert.deepEqual(short(P('3-1 1 매우 잘함 발음이 또렷함\n3-1 2 노력 요함 자주 되물음\n3-1 3 번 결석')), ['3-1:1:top:발음이 또렷함', '3-1:2:low:자주 되물음', '3-1:3:결석']);
  assert.deepEqual(short(P('반 번호 수준 메모\n3-2 4 상 발음이 또렷하고 큼')), ['3-2:4:high:발음이 또렷하고 큼']);
});

test('반 칸이 「1」「2반」이어도 끝 이름이 같은 반이 하나뿐이면 그 반', () => {
  assert.deepEqual(short(P('반\t번호\t수준\n1\t1\t상\n2반\t1\t중')), ['3-1:1:high', '3-2:1:mid']);
  assert.deepEqual(short(P('번호\t1반\t2반\n1\t상\t중')), ['3-1:1:high', '3-2:1:mid']);
  const two = P('반\t번호\t수준\n1\t1\t상', cls('3-1', '4-1'));
  assert.equal(two.items.length, 0); assert.equal(two.skipped.length, 1);
});

test('두 줄 머리: 반 이름은 위 줄, 아래 줄은 「번호 | 수준 | 수준」', () => {
  assert.deepEqual(short(P('\t3-1\t3-2\n번호\t수준\t수준\n1\t상\t중', cls('3-1', '3-2'), '3-2')), ['3-1:1:high', '3-2:1:mid']);
  assert.deepEqual(P('\t1반\t\t2반\t\n번호\t점수\t수준\t점수\t수준\n1\t95\t상\t60\t중').items.map(x => [x.ban, x.level, x.score]), [['3-1', 'high', 95], ['3-2', 'mid', 60]]);
});

test('띄어 쓴 이름·영문 이름도 메모에서 가림', () => {
  const r = P('반\t번호\t이름\t수준\t메모\n3-1\t1\t응우옌 티 마이\t상\t응우옌 티 마이가 발표함. 마이는 마이크를 씀\n3-1\t2\tAnna\t중\tanna와 짝, 이바다 도움\n3-1\t3\t이바다\t중\t');
  assert.deepEqual(r.items.map(x => x.memo), ['○○○가 발표함. ○○○는 마이크를 씀', '○○○와 짝, ○○○ 도움', '']);
});

test('점수로 수준을 나눈 학생 수와 가장 높은 점수를 알려 줌(10점 만점 경고)', () => {
  const r = P('번호\t점수\n1\t10\n2\t7'); assert.deepEqual([r.scored, r.top], [2, 10]);
  const m = P('번호\t점수\t수준\n1\t10\t상'); assert.deepEqual([m.scored, m.top], [0, 0]);
});

test('AI가 채점한 학생에 메모를 적으면 선생님 메모로 표시', () => {
  const slot = no => ({ id: 's' + no, no, pages: [], skip: true, status: 'idle', score: null, level: null, text: '' });
  const ai = { id: 'a', no: 1, pages: [0], skip: false, status: 'done', score: 80, level: 'high', summary: 'AI 요약', text: '' };
  const put = (s, memo, o = {}) => J.applyLevels([s], [{ no: 1, level: 'high', score: null, memo, ...o }], { ban: '3-1', count: 1, except: [] }, { slot, id: () => 'x' }).students[0];
  const a = put({ ...ai }, '이바다와 역할을 나눔'); assert.equal(a.memo, 1); assert.equal(a.summary, '이바다와 역할을 나눔');
  const b = put({ ...ai }, '', { memoSet: true }); assert.equal(b.memo, undefined); assert.equal(b.summary, 'AI 요약');
  assert.equal(put(a, '', { memoSet: true }).summary, '');
});

test('여러 반 쪽지·통신문·품의 부탁은 평가지 채점으로 가지 않음', async () => {
  const { routeText } = await import('../../web/core/chat-route.js');
  for (const t of ['3개 반 수행평가 안내 쪽지 써줘', '여러 반 수행평가 재료 품의 써줘', '수행평가 안내 가정통신문 여러 반에 보낼 거 만들어줘', '여러 반 단원평가 채점']) assert.notEqual(routeText(t).intent, 'gr', t);
  for (const t of ['전담 모드 켜줘', '여러 반 평어 한꺼번에 써줘', '3개 반 수행평가 채점해줘']) assert.equal(routeText(t).intent, 'gr', t);
});

test('수준만 넣은 학생은 검토 AI가 다시 채점하지 않음', async () => {
  const { grReviewNeeded } = await import('../../web/core/ai-review.js');
  const s = (id, no, o) => ({ id, no, status: 'done', ...o });
  assert.deepEqual(grReviewNeeded([s('a', 1, { score: 95, level: 'top' }), s('b', 2, { score: null, level: 'high', given: 1 }), s('c', 3, { score: 96, level: 'top' })]), []);
});
