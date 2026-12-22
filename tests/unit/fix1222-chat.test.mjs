/* 버그 찾기(2026-12-22) — 「쌤」 채팅·오늘 할 일·가정통신문: 여러 학생 메모, 쓰던 품의를 고치는 말, 출결 규정 질문, 과목마다 단원평가, 「제주안내문」, 고친 가정통신문 표시. 다시 생기지 않게 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));

/* ---------- 여러 학생 메모 ---------- */
test('줄마다 「n번 …」이면 학생마다 따로(앞 학생 메모에 섞이지 않음)', async () => {
  const { routeText } = await import('../../web/core/chat-route.js');
  for (const [t, list] of [
    ['5번 청소 열심히 함\n8번 발표 잘함', [[[5], '청소 열심히 함'], [[8], '발표 잘함']]],
    ['12번 지각함\n\n15번 준비물 안 가져옴', [[[12], '지각함'], [[15], '준비물 안 가져옴']]],
    ['5번은 청소 열심히 함\n- 8번: 발표 잘함', [[[5], '청소 열심히 함'], [[8], '발표 잘함']]],
    ['3·5번 모둠 활동 잘함\n8번 친구를 도와줌', [[[3, 5], '모둠 활동 잘함'], [[8], '친구를 도와줌']]],
    ['5번 청소 열심히 함\n8번 발표 잘함 메모해 줘', [[[5], '청소 열심히 함'], [[8], '발표 잘함']]],
    ['5번 청소 열심히 함\n8번 발표 잘함\n메모해 줘', [[[5], '청소 열심히 함'], [[8], '발표 잘함']]]]) {
    const r = routeText(t);
    assert.equal(r.intent, 'memo', t);
    assert.deepEqual((r.payload.list || []).map(m => [m.nos, m.body]), list, t);
  }
});

test('한 줄에 다른 학생이 섞였거나 분명히 나눌 수 없으면 넣지 않고 되물음', async () => {
  const { routeText } = await import('../../web/core/chat-route.js');
  for (const t of ['5번 청소 열심히 함, 8번 발표 잘함', '5번 청소 열심히 함. 8번 발표 잘함', '5번 청소 열심히 함 8번 발표 잘함', '5번 청소 열심히 함 / 8번 발표 잘함', '5번 청소 열심히 함! 8번 발표 잘함', '5번 청소 열심히 함 (8번 발표 잘함)', '5번 청소 열심히 함 → 8번 발표 잘함', '5번 청소 잘하고 8번은 발표 잘함',
    '5번 지각 2번 함, 3번 결석함', '5번 줄넘기 연습함, 2번 칭찬받음', '5번 발표 잘함, 8번도 잘함',
    '5번 청소 열심히 함\n친구도 도움\n8번 발표 잘함', '5번\n청소 열심히 함\n8번\n발표 잘함', '5번 청소 열심히 함, 7번 지각함\n8번 발표 잘함',
    '5번 속상해함\n8번이 놀려서 울었음', '5번 친구를 잘 챙김\n8번의 발표를 도와줌', '5번 속상해함\n8번 때문에 울었음', '5번 발표 잘함\n8번도 잘함', '5번 속상해함\n8번과 다툼'])  {
    const r = routeText(t);
    assert.equal(r.intent, 'memo', t);
    assert.ok(r.payload.ask && !r.payload.list, t);
  }
});

test('한 학생 이야기 속 「n번」(횟수·상대 학생·문항)은 지금처럼 한 메모', async () => {
  const { routeText } = await import('../../web/core/chat-route.js');
  for (const [t, nos, body] of [['3번 5번과 다툼', [3], '5번과 다툼'], ['3번이 5번을 때림', [3], '5번을 때림'], ['5번 속상해함, 8번과 다툼', [5], '속상해함, 8번과 다툼'], ['5번 이번 주 지각 2번 함', [5], '이번 주 지각 2번 함'],
    ['5번 지각 3번, 결석 2번 있음', [5], '지각 3번, 결석 2번 있음'], ['5번 줄넘기 연습함, 2번 연속 성공함', [5], '줄넘기 연습함, 2번 연속 성공함'], ['5번 수학 어려워함, 3번 문항 틀림', [5], '수학 어려워함, 3번 문항 틀림'],
    ['5번 처음 2번 손들고 발표함', [5], '처음 2번 손들고 발표함'], ['5번 청소 열심히 함\n친구도 도와줌', [5], '청소 열심히 함 친구도 도와줌'], ['5번 수학 어려워함\n3번 문항 틀림', [5], '수학 어려워함 3번 문항 틀림'], ['5번 청소함, 5번 발표함', [5], '청소함, 5번 발표함']]) {
    const r = routeText(t);
    assert.equal(r.intent, 'memo', t);
    assert.deepEqual(r.payload, { nos, body }, t);
  }
});

test('도우미(AI)가 메모를 골라도 학생마다 따로, 나눌 수 없으면 되물음', async () => {
  const { planActions, mentionedNos } = await import('../../web/core/chat-assist.js');
  const two = '5번 청소 열심히 함\n8번 발표 잘함';
  assert.deepEqual(mentionedNos(two), [5, 8]);
  assert.deepEqual(planActions([{ intent: 'memo', nos: [5] }], { raw: two }).run, [{ intent: 'memo', payload: { list: [{ nos: [5], body: '청소 열심히 함' }, { nos: [8], body: '발표 잘함' }] } }]);
  assert.deepEqual(planActions([{ intent: 'memo', nos: [5] }], { raw: '5번 청소 열심히 함, 8번 발표 잘함' }).run, [{ intent: 'memo', payload: { ask: true } }]);
});

/* ---------- 쓰던 것을 고치는 말 ---------- */
test('「품의 수정해줘」「어제 만든 가정통신문 보여줘」 — 고치기·지우기·내려받기 말뿐이면 넣을 글이 아님(그 탭만)', async () => {
  const { routeText, payloadFor } = await import('../../web/core/chat-route.js');
  for (const t of ['품의 수정해줘', '품의 수정 해 줘', '품의 수정', '품의 지워줘', '품의 취소해줘', '품의 복사해줘', '품의 제목 바꿔줘', '품의 금액 바꿔줘', '품의 수량 고쳐줘', '품의 제목을 더 짧게 고쳐 줘', '품의 한글 파일로 내려받아줘', '품의 한글 파일로 내려 받아 줘',
    '품의서 PDF로 저장해줘', '품의 인쇄해 주세요', '품의에서 제목 바꿔줘', '아까 만든 품의 열어줘', '어제 만든 품의 보여줘', '품의 다시 수정하고 싶어'])
    assert.equal(payloadFor('purchase', t).text, '', t);
  assert.deepEqual(payloadFor('purchase', '어제 만든 품의 보여줘'), { text: '', view: 'recent' });
  assert.deepEqual(payloadFor('purchase', '아까 만든 품의 열어줘'), { text: '', view: 'recent' });
  assert.deepEqual(payloadFor('purchase', '품의 수정해줘'), { text: '', view: '' });
  for (const [t, intent] of [['쪽지 수정해줘', 'message'], ['가정통신문 인쇄해줘', 'letter'], ['공문 삭제해줘', 'gongmun'], ['결과 보고서 수정해줘', 'report'], ['어제 만든 가정통신문 보여줘', 'letter'], ['어제 만든 가정통신문 열어줘', 'letter'],
    ['가정통신문 제목 바꿔줘', 'letter'], ['가정통신문 한글 파일로 내려받아줘', 'letter'], ['아까 만든 쪽지 복사해줘', 'message']]) {
    const r = routeText(t);
    assert.equal(r.intent, intent, t);
    assert.equal(r.payload.text, '', t);
  }
});

test('물건 이름·넣을 내용 속 「복사·수정·인쇄·파일·변경·취소」는 그대로 넘김', async () => {
  const { payloadFor } = await import('../../web/core/chat-route.js');
  for (const [intent, t, text] of [['purchase', '복사지 품의 써줘', '복사지'], ['purchase', '수정테이프 품의 써줘', '수정테이프'], ['purchase', '인쇄용지 10상자 품의 써줘', '인쇄용지 10상자'], ['purchase', '클리어 파일 품의 써줘', '클리어 파일'],
    ['purchase', '지우개 품의 써줘', '지우개'], ['purchase', '한글 교재 품의 써줘', '한글 교재'], ['purchase', '파일 20개 10,000원 품의 써줘', '파일 20개 10,000원'], ['purchase', '직접 만든 비누 재료 품의 써줘', '직접 만든 비누 재료'],
    ['message', '회의 시간 변경 안내 쪽지 써 줘', '회의 시간 변경 안내 쪽지'], ['letter', '현장체험학습 취소 안내 가정통신문 써 줘', '현장체험학습 취소 안내 가정통신문'], ['message', '날짜 변경 안내 쪽지 써 줘', '날짜 변경 안내 쪽지'],
    ['gongmun', '방과후 신청서를 수정해 제출하라는 공문', '방과후 신청서를 수정해 제출하라는 공문']])
    assert.equal(payloadFor(intent, t).text, text, t);
});

/* ---------- 앱 자료 답 ---------- */
test('출결 규정·성적 처리·시간표 등록하는 곳을 물으면 앱 자료로 답하지 않음(도우미·안내로)', async () => {
  const { dataQuestion } = await import('../../web/core/chat-data.js');
  const kind = t => (dataQuestion(t, { today: '2026-11-05' }) || {}).kind || null;
  for (const t of ['독감 걸리면 출석 인정 결석이야?', '체험학습 출석 인정 며칠까지야?', '결석 신고서 며칠까지 내야 해?', '결석계 언제까지 받아야 해?', '생리 결석은 출석 인정돼?', '3번 결석하면 어떻게 돼?',
    '성적 통지표 언제 나가?', '성적 처리 언제까지 해야 해?', '3번 성적 통지표 언제 나가?', '시간표 어디서 등록해?', '시간표 어디서 수정해?', '시간표 어디 있어?', '진도표 어디서 수정해?'])
    assert.equal(kind(t), null, t);
  for (const [t, k] of [['기초학력 출석률 알려줘', 'attendance'], ['캠프 2번 출석 어때?', 'attendance'], ['오늘 결석 누구야?', 'attendance'], ['출석률 얼마야?', 'attendance'], ['2번 결석 몇 번 했어?', 'attendance'], ['결석한 학생 몇 명이야?', 'attendance'], ['지금까지 결석 많은 학생 누구야?', 'attendance'], ['수학 진도 어디서 멈췄지?', 'progress'],
    ['12번 성적 알려줘', 'student'], ['수학 성적 어때?', 'unit'], ['우리 반 성적 알려줘', 'unit'], ['단원평가 성적 보여줘', 'unit'], ['오늘 시간표 알려줘', 'timetable'], ['수학 진도 어디까지 나갔지', 'progress'],
    ['남은 공문 언제까지 내야 해?', 'gongmun'], ['공문 처리 몇 개 남았어?', 'gongmun'], ['필수연수 언제까지 들어야 하는지 알려줘', 'training']])
    assert.equal(kind(t), k, t);
});

test('단원평가가 많아도 물은 과목은 그 과목 평가로 셈(과목을 거른 뒤 최근 것)', async () => {
  const M = await import('../../web/menus/evaluate/unit/unit-model.js'), { dataQuestion, answerFor } = await import('../../web/core/chat-data.js');
  const today = '2026-11-05', ask = async t => (await answerFor(dataQuestion(t, { today }), { today })).text;
  let n = 0;
  const add = (subject, date, meta = {}) => {
    const t = M.newTest({ meta: { subject, date, unitNo: ++n, unitName: `단원${n}`, ...meta }, key: { domains: [], items: [{ no: 1, points: 100, answer: '1', type: 'choice' }] } });
    t.students = [1, 2, 3].map(no => ({ id: 'x' + no, no, status: 'done', items: { 1: { score: no === 2 ? 0 : 100, pts: no === 2 ? 0 : 100, read: '1' } } }));
    M.saveTest(t);
  };
  add('음악', '2026-04-10');
  for (let i = 0; i < 22; i++) add(['국어', '수학', '과학'][i % 3], `2026-10-${String(i + 1).padStart(2, '0')}`);
  assert.match(await ask('음악 단원평가 평균 알려줘'), /음악 단원평가\(최근 1개/);
  assert.match(await ask('3번 음악 점수 알려줘'), /3번 학생 단원평가\(최근 1개 · 음악\)/);
  assert.match(await ask('국어 단원평가 평균 알려줘'), /국어 단원평가\(최근 3개/);
  assert.match(await ask('음악 도달 못한 학생 누구야'), /도달하지 못한 학생 1명[\s\S]*2번/);
  // 그 과목이 정말 없으면 「아직 채점한 단원평가가 없어요」가 아니라 그 과목 말
  assert.equal(await ask('미술 단원평가 평균 알려줘'), '미술 단원평가는 아직 채점한 것이 없어요.');
  assert.equal(await ask('미술 도달 못한 학생 누구야'), '미술 단원평가는 아직 채점한 것이 없어요.');
  // 진짜 평가가 있으면 예시는 과목이 맞아도 쓰지 않음
  add('미술', '2026-11-01', { sample: true });
  assert.equal(await ask('미술 단원평가 평균 알려줘'), '미술 단원평가는 아직 채점한 것이 없어요.');
});

/* ---------- 주간학습안내 줄임말 ---------- */
test('「제주안내문」「경주안내문」은 주간학습안내가 아님, 「다음주안」「1학기주안」은 주간학습안내', async () => {
  const { routeText } = await import('../../web/core/chat-route.js');
  for (const t of ['제주안내문 만들어줘', '경주안내문 써줘', '거주안내문 써줘', '음주안전교육 안내문 써줘', '입주안내문 써줘']) assert.equal(routeText(t).intent, 'letter', t);
  for (const t of ['주안 만들어줘', '다음주안 만들어줘', '이번주안내 써줘', '1학기주안 보여줘', '3학년 주안 써줘', '주간학습안내 써줘']) assert.equal(routeText(t).intent, 'weekly', t);
});

/* ---------- 가정통신문: 고친 글 표시 ---------- */
test('가정통신문: 고친 글 표시(outEdited)는 새로 고침·최근에서 열기 뒤에도 남음', async () => {
  const L = await import('../../web/menus/etc/letter-model.js');
  const x = { id: 'lt1', sources: [], memo: '체험학습', out: { title: '안내', date: '2026-11-05', body: ['본문'], replyOn: false, reply: {}, short: '' }, outEdited: true };
  L.saveCurrent(x); L.pushLetter(x);
  assert.equal(L.getCurrent().outEdited, true);
  assert.equal(L.listLetters()[0].outEdited, true);
  L.saveCurrent({ ...x, outEdited: undefined });
  assert.equal(L.getCurrent().outEdited, false);
});
