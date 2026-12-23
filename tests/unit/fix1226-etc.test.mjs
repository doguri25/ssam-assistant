// 2026-12-23 버그 찾기(문서·소통, 채팅, 이름 가리기). 이름은 모두 지어낸 것
import { test } from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
const W = '../../web/';
const D = await import(W + 'core/chat-data.js'), R = await import(W + 'core/chat-route.js'), X = await import(W + 'core/redact.js'), N = await import(W + 'core/chat-names.js');
const { cleanSheet } = await import(W + 'menus/evaluate/activity/activity-read.js');
const T = await import(W + 'menus/etc/letter-translate.js'), A = await import(W + 'menus/etc/minutes-ai.js'), M = await import(W + 'menus/etc/minutes-model.js');
const { normMessage } = await import(W + 'menus/etc/message-ai.js'), { normLetter } = await import(W + 'menus/etc/letter-ai.js');
const TODAY = '2026-12-23';

test('[fix1226-day] 채팅 날짜 말: 내년·다음 달·말일·며칠 뒤, 달·해 옮기기', () => {
  for (const [t, d] of [['내년 3월 2일 시간표', '2027-03-02'], ['다음 달 5일 시간표', '2027-01-05'], ['말일 시간표', '2026-12-31'], ['12월 말일 시간표', '2026-12-31'], ['3일 뒤 시간표', '2026-12-26'], ['일주일 뒤 시간표', '2026-12-30']])
    assert.equal((D.dataQuestion(t.includes('시간표') ? t : `${t} 시간표`, { today: TODAY }) || {}).day, d, t);
  assert.equal(D.monthShift('다다음 달 일정'), 2); assert.equal(D.monthShift('지지난달 일정'), -2);
  assert.equal(D.yearShift('내후년 3월 일정'), 2); assert.equal(D.yearShift('재작년'), -2);
});

test('[fix1226-jobs] 한 문장에 두 가지 일은 나누고, 한 가지 일은 나누지 않음', () => {
  assert.equal((R.splitJobs('3번 발표 잘함 메모하고 오늘 시간표 알려줘') || []).length, 2);
  assert.equal((R.splitJobs('오늘 할 일 알려주고 방학식 안내 쪽지도 써 줘') || []).length, 2);
  for (const t of ['오늘 시간표 알려줘', '방학식 안내 쪽지 써 줘', '준비물 챙기고 일찍 오라고 쪽지 써 줘']) assert.equal(R.splitJobs(t), null, t);
});

test('[fix1226-back] 「아까 그 쪽지에 …」「그거 말고 쪽지로」를 새 글 내용으로 쓰지 않음', () => {
  for (const t of ['아까 그 쪽지에 준비물 추가해 줘', '그거 말고 쪽지로 써 줘']) {
    const r = R.routeText(t), p = r.payload || {};
    assert.ok(!r.intent || p.edit || p.that || !p.text, `${t} → ${JSON.stringify(r)}`);
  }
});

const FOREIGN = [['응우옌티란 학생은 한국어가 서툼', '응우옌'], ['응우옌 티 란 학생이 전입함', '응우옌'], ['알리나가 울었음', '알리나'], ['압둘라 어머니 상담', '압둘라'], ['다문화 학생: 응우옌티란, 압둘라, 왕샤오밍', '압둘라'],
  ['소피아 로드리게스 학생', '로드리게스'], ['Nguyen Thi Lan 학생이 전입함', 'Nguyen'], ['Kim Haneul 학생', 'Haneul'], ['Alina가 결석함', 'Alina'], ['이름: Nguyen Thi Lan', 'Lan'], ['제임스 홉킨스 선생님께', '홉킨스'], ['3번 유키 발표', '유키'], ['유키에게 안내함', '유키'], ['Mohammed Ali 결석', 'Ali'], ['원어민 강사 마이클 스미스', '스미스'],
  ['김 하 늘 학생 상담', '하 늘'], ['황보 바다 선생님', '바다'], ['전입생: 탁보결', '탁보결'], ['신고자 남다율', '남다율']];
test('[fix1226-foreign] 외국 이름·로마자 이름·띄어 쓴 이름·전입생/신고자 뒤 이름을 가림', () => {
  for (const [l, n] of FOREIGN) {
    const rd = X.makeRedactor().line(l);
    for (const [k, v] of [['쪽지·가정통신문', cleanSheet(l).text], ['채팅', R.safeText(l)], ['메모', R.maskMemo(l).text], ['회의록', rd ? rd.text : '']]) assert.ok(!v.includes(n), `${k}: ${l} → ${v}`);
  }
  // 가린 이름은 되돌아오고, 같은 외국 이름은 다른 줄에서도 가림
  const r = X.makeRedactor(), out = r.lines(['응우옌티란 학생 상담', '한국어 교실에 응우옌티란 배정']);
  assert.ok(out.every(x => !x.text.includes('응우옌')), JSON.stringify(out));
  assert.equal(r.back(out[0].text), '응우옌티란 학생 상담');
});
test('[fix1226-foreign-neg] 우리말·도구 이름은 그대로', () => {
  for (const l of ['하산 시 안전 지도', '사쿠라 꽃', '타로 카드 놀이', '언제 알리나요?', '안나와서 확인', 'Google Classroom 학생 초대', 'Canva 학생 계정 만들기', '이 반 저 반 학생들', '전 학 년 학생', '주황반 안내'])
    assert.equal(N.maskPersons(l).text, l);
});

test('[fix1226-member] 위원장·위원·간사 뒤 이름은 목록에 없어도 가리고, 보통 말은 그대로', () => {
  for (const l of ['위원장 탁보결', '위원 남다율', '부위원장 남다율', '위원장: 탁보결', '심의위원 탁보결', '학교운영위원회 위원장 탁보결', '외부위원 남다율 위촉', '간사 탁보결', '| 위원장 | 탁보결 |', '위원장\t탁보결', '위원장님 탁보결', '위원 남다율, 탁보결', '위원 남다율 탁보결 박솔빛', '위원장 탁보결이 개회를 선언함', '위원장 : 탁보결 (인)']) {
    const rd = X.makeRedactor().line(l);
    for (const v of [cleanSheet(l).text, R.safeText(l), R.maskMemo(l).text, N.maskPersons(l).text, rd ? rd.text : '']) assert.ok(!/탁보결|남다율|박솔빛/.test(v), `${l} → ${v}`);
  }
  for (const l of ['위원장 선출', '위원 위촉', '위원 구성', '위원 명단', '위원장 인사말', '위원 전원 찬성', '위원장 직무대행', '위원 과반수 출석', '위원 신청서', '위원장 임명장', '위원 모집중', '위원 정족수', '위원장 교감', '간사 선출', '위원장이 개회함', '위원 남교사', '위원 임기는 1년']) {
    const rd = X.makeRedactor().line(l);
    assert.deepEqual([cleanSheet(l).text, R.safeText(l), N.maskPersons(l).text, rd && rd.text], [l, l, l, l], l);
  }
});

test('[fix1226-num] 여러 꼴의 전화·이메일·주민번호·계좌는 AI로 가지 않음', () => {
  for (const [l, n] of [['김하늘 010/1234/5678', '1234'], ['연락처 ０１０－１２３４－５６７８', '５６７８'], ['haneul(at)school.kr 로 회신', 'haneul'], ['주민번호 1503123123456', '3123456'], ['여권번호 M12345678', 'M12345678'], ['계좌 농협 301-1234-5678-91', '5678']])
    assert.ok(!R.safeText(l).includes(n), `${l} → ${R.safeText(l)}`);
  for (const l of ['예산 1012345678원', '행사일 2026-11-15', '문의 1588-1234']) assert.equal(R.safeText(l), l);
});

test('[fix1226-tr] 번역: AI가 자리 표시를 바꿔 써도 이름이 돌아오고, 빠진 이름은 줄 끝에', () => {
  const one = T.guard('김하늘 학생의 보호자님께'), two = T.guard('김하늘 학생의 담임 이바다 선생님'), tel = T.guard('담임 이바다(010-1234-5678)');
  for (const t of ['○○○', '〇〇〇', 'OOO', '{{○○○}}']) assert.equal(one.back(`To ${t}`), 'To 김하늘');
  assert.equal(one.back('To the guardian'), 'To the guardian 김하늘');
  for (const t of ['T {{2}} S {{1}}', 'T {2} S {1}', 'T ｛｛2｝｝ S ｛｛1｝｝', 'T [[2]] S [[1]]']) assert.equal(two.back(t), 'T 이바다 S 김하늘');
  assert.equal(two.back('Teacher {{2}}'), 'Teacher 이바다 김하늘');
  assert.equal(tel.back('Teacher ○○○ ({{1}})'), 'Teacher 이바다 (010-1234-5678)');
  // 두 줄을 합쳐 줄 수가 모자란 목록 답은 받지 않음(뒤 줄이 다른 줄 번역이 됨)
  const jobs = [{ id: '1' }, { id: '2' }, { id: '3' }];
  assert.deepEqual(T.normAnswers(['a', 'c'], jobs), {});
  assert.deepEqual(T.normAnswers(['a', 'b', 'c'], jobs), { 1: 'a', 2: 'b', 3: 'c' });
});

test('[fix1226-minutes] 긴 참석 명단·협의 줄이 저장에서 잘리지 않고, 뒤쪽 참석자 이름도 가림', () => {
  const att = [...Array.from({ length: 52 }, (_, i) => ['김하늘', '이바다', '한가람', '박솔빛'][i % 4]), '탁보결', '남다율'].join(', '), line = '체험학습 장소를 과학관으로 정함 '.repeat(20).trim();
  const x = { ...M.blankMinutes(), title: '교직원 회의', attendees: att, agenda: [{ title: '가', discussion: [line], decisions: [] }] };
  M.putMinutes(x);
  const y = M.getMinutes(x.id);
  assert.equal(y.attendees, att); assert.equal(y.agenda[0].discussion[0], line);
  assert.ok(A.minutesText(y).includes('남다율'));
  assert.ok(!/탁보결|남다율/.test(A.redactInput('탁보결 의견 있음\n남다율 정리함', { attendees: att }).text));
});
test('[fix1226-cap] AI가 정리한 안건·할 일·일시·항목이 말없이 빠지지 않음', () => {
  const n = A.normMinutes({ agenda: Array.from({ length: 16 }, (_, i) => ({ title: `안건 ${i + 1}`, discussion: Array.from({ length: 15 }, (_, k) => `협의 ${k + 1}`) })), todos: Array.from({ length: 26 }, (_, i) => ({ task: `할 일 ${i + 1}` })) }, { year: 2026, today: TODAY });
  assert.deepEqual([n.agenda.length, n.agenda[0].discussion.length, n.todos.length], [16, 15, 26]);
  assert.equal(normMessage({ when: Array.from({ length: 8 }, (_, i) => ({ date: `2027-01-0${i + 1}` })) }, { year: 2026, today: TODAY }).when.length, 8);
  assert.equal(normLetter({ items: Array.from({ length: 42 }, (_, i) => `| ${i + 1}반 | 월 |`) }, { year: 2026, today: TODAY }).items.length, 42);
});

test('fix1226-pages: 스캔을 앞 몇 쪽만 읽으면 알리는 말', async () => {
  const { pagesNote } = await import('../../web/core/text-limit.js');
  assert.equal(pagesNote(4, 4), ''); assert.equal(pagesNote(0, 3), ''); assert.match(pagesNote(6, 4), /앞 4쪽까지만/);
});
