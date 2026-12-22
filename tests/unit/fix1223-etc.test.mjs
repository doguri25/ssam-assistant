/* 2026-12-23 버그 찾기 — 잘린 AI 답의 조각, 번역본에서 뒤바뀐 이름, 이름으로 잘못 가린 보통 말, 인수인계서 담당자 칸의 직함. 예시 이름은 모두 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import { parseJSON, generateJSON } from '../../web/core/ai.js';
import { maskStaff, PLAIN_JOSA } from '../../web/core/privacy.js';
import { GIVEN } from '../../web/core/chat-names.js';
import { safeText } from '../../web/core/chat-route.js';
import { cleanSheet } from '../../web/menus/evaluate/activity/activity-read.js';
import { cleanText, nameTokens, collectHandover } from '../../web/menus/etc/handover-model.js';
import { redactInput, validMinutes } from '../../web/menus/etc/minutes-ai.js';
import { guard, planTr } from '../../web/menus/etc/letter-translate.js';
import { newPlan, savePlan, normDraft } from '../../web/menus/plan/year-model.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
// 네 길: 쪽지·공문·가정통신문 / 인수인계서 / 회의록(문서 다듬기) / 채팅
const WAYS = [['sheet', t => cleanSheet(t).text], ['hand', t => cleanText(t)], ['min', t => redactInput(t).text], ['chat', safeText]];
const keeps = s => { for (const [k, f] of WAYS) assert.equal(f(s), s, `${k}: ${s}`); };
const hides = (s, ...names) => { for (const [k, f] of WAYS) for (const n of names) assert.ok(!f(s).includes(n), `${k}: ${s} → ${f(s)}`); };

const MINUTES = JSON.stringify({ title: '3학년 학년 협의회', date: '2026-11-12', time: '15:00', place: '연구실', attendees: '5명',
  agenda: [{ title: '현장체험학습 장소', discussion: ['과학관이 가까움'], decisions: ['과학관으로 정함'] }, { title: '학예회', discussion: ['곡을 정함'], decisions: [] }],
  todos: [{ task: '버스 예약', who: '', due: '2026-11-20' }], next: { date: '', topic: '' } });

test('AI 답이 길이 한도에서 잘리면 안쪽 조각(안건 하나)을 온전한 답으로 읽지 않음 — 어디서 잘려도', () => {
  for (let n = 1; n < MINUTES.length; n++) assert.equal(parseJSON(MINUTES.slice(0, n)), null, `${n}자: ${JSON.stringify(parseJSON(MINUTES.slice(0, n)))}`);
  assert.equal(parseJSON('회의록입니다.\n```json\n' + MINUTES.slice(0, 200)), null);
  assert.equal(parseJSON('[{"id":1,"text":"가"},{"id":2,"te'), null, '목록의 앞 것 하나만 읽지 않음');
  // 따옴표를 잘못 쓴 답도 안쪽 조각을 답으로 읽지 않음
  assert.equal(parseJSON('{"title":"그는 "좋다"고 함","agenda":[{"title":"안건","discussion":[]}]}'), null);
  // 온전한 답·앞뒤 설명은 예전대로
  assert.deepEqual(parseJSON(`정리했어요.\n${MINUTES}\n[참고] {{1}}은 그대로 두었습니다.`), JSON.parse(MINUTES));
  assert.deepEqual(parseJSON('예: {"a":…} 답: {"title":"x"}'), { title: 'x' });
});

test('잘린 답이면 한 번 더 묻고, 그래도 잘리면 bad_json(쓰던 글은 그대로)', async () => {
  const had = globalThis.window;
  try {
    let n = 0;
    globalThis.window = { SSAM: { ai: { generate: async () => ({ text: ++n === 1 ? MINUTES.slice(0, 200) : MINUTES }) } } };
    assert.equal((await generateJSON('p', { valid: validMinutes })).title, '3학년 학년 협의회');
    assert.equal(n, 2);
    globalThis.window.SSAM.ai.generate = async () => ({ text: MINUTES.slice(0, 200), truncated: true });
    await assert.rejects(generateJSON('p', { valid: validMinutes }), e => e.code === 'bad_json');
  } finally { if (had === undefined) delete globalThis.window; else globalThis.window = had; }
});

test('번역본: 한 줄에 이름이 둘이면 번역이 말 차례를 바꿔도 서로 바뀌지 않음', () => {
  const g = guard('김하늘 학생의 담임은 한가람 선생님입니다. 문의 041-123-4567');
  assert.ok(!/김하늘|한가람|4567/.test(g.text), g.text);
  const [, a, b] = /(\{\{\d+\}\}) 학생의 담임은 (\{\{\d+\}\}) 선생님/.exec(g.text), ph = /문의 (\{\{\d+\}\})/.exec(g.text)[1];
  assert.equal(new Set([a, b, ph]).size, 3);
  assert.equal(g.back(`Teacher ${b} is the homeroom teacher of ${a}. Call ${ph}.`), 'Teacher 한가람 is the homeroom teacher of 김하늘. Call 041-123-4567.');
  // 같은 이름이 두 번이면 같은 표시, 이름이 하나면 예전처럼 ○○○ — 번역이 두 번 써도 모두 되돌림
  const r = guard('이바다 선생님은 월요일, 김하늘 선생님은 화요일, 이바다 선생님은 금요일에 상담합니다.');
  assert.equal(r.text.match(/\{\{\d+\}\}/g).length, 3); assert.equal(new Set(r.text.match(/\{\{\d+\}\}/g)).size, 2);
  assert.equal(guard('한가람 선생님께 문의하세요').back('Ask Teacher ○○○. ○○○ will help.'), 'Ask Teacher 한가람. 한가람 will help.');
  // 문서까지: 보내는 글에 이름이 없고, 돌아온 번역에 제 이름이 들어감
  const ko = '3학년 담임 김하늘 선생님과 보건교사 이바다 선생님께 알려 주세요.', plan = planTr({ title: '', body: [ko] }, {});
  assert.ok(!/김하늘|이바다/.test(plan.jobs[0].text), plan.jobs[0].text);
  const [x, y] = plan.jobs[0].text.match(/\{\{\d+\}\}/g);
  assert.equal(plan.finish({ [plan.jobs[0].id]: `Tell nurse ${y} and teacher ${x}.` }).units[ko], 'Tell nurse 이바다 and teacher 김하늘.');
});

test('이름 가리기: 「공문의 제목」의 「문의」를 문의 머리로 보고 뒤 낱말을 이름으로 배워 글 전체에서 가리지 않음', () => {
  for (const s of ['공문의 제목을 확인합니다.\n제목: 연수 안내\n제목은 짧게 씁니다.', '공문의 주요 내용을 정리합니다.\n주요 내용은 다음과 같습니다.', '설문의 문항을 고칩니다.\n문항은 다섯 개입니다.',
    '공문의 제출 기한을 지켜 주세요.', '안내문의 문장이 길어요.', '논문의 주제를 정합니다.', '설문의 선택지를 줄입니다.']) keeps(s);
  // 진짜 「문의」 뒤, 「~문의」 뒤라도 이름 꼴이면 그대로 가림
  hides('문의: 박솔빛', '박솔빛'); hides('문의 오새봄', '오새봄'); hides('상담문의 남다율', '남다율'); hides('설문의 박솔빛 응답을 봅니다', '박솔빛'); hides('공문의 탁보결 확인', '탁보결'); hides('공문의 천노을 확인', '천노을');
  for (const n of ['김순자', '최명란', '박영자', '김정', '이은', '박선', '남연', '탁지']) { hides(`공문의 ${n} 확인`, n); hides(`설문의 ${n} 응답`, n); }
  for (const w of ['반영', '최선', '정정', '표지', '연수', '제목', '주요']) keeps(`설문의 ${w} 내용을 봅니다.`);
  assert.equal(maskStaff('문의 김솔').text, '문의 ○○○'); assert.equal(maskStaff('상담문의: 김솔').text, '상담문의: ○○○');
});

test('이름 가리기: 직함 뒤 보통 말(「학생 이름이」「담당 서류를」「강사 원고료를」)은 ○○○이 되지 않음', () => {
  for (const s of ['학생 이름이 들어가지 않게 합니다.', '학생 전체가 참여합니다.', '학생 반응이 좋았습니다.', '학생 문제지를 나눠 줍니다.', '학생 정보는 보내지 않습니다.', '교사 전체가 참석합니다.',
    '담당 서류를 정리합니다.', '담당 제출 기한은 금요일입니다.', '담당자 정보가 바뀌었습니다.', '담당자 서명이 필요합니다.', '담당자 이메일로 보내 주세요.', '강사 원고료를 지급합니다.', '강사 이력서를 받습니다.',
    '강사 성범죄 경력을 조회합니다.', '강사 안내문을 보냅니다.', '선생님 도움을 받습니다.', '선생님 설명이 이어집니다.', '선생님 양해를 구합니다.', '문의 주시면 안내해 드립니다.',
    '원하는 선생님은 신청해 주세요.', '신청한 선생님은 강당으로 오세요.', '도움 주신 선생님께 감사드립니다.', '학생을 위한 선생님의 역할', '규칙을 지키는 학생에게 도장을 줍니다.',
    '서류가 하나라도 빠지면 다시 냅니다.', '학교 기준 양식에 맞춥니다.', '반별 교사 배치표', '성별 학생 수', '공정성과 신뢰성을 높입니다.', '담당 부서: 연구부, 정보부, 안전부', '제출 서류: 이력서, 원고료 청구서, 신청서']) keeps(s);
  // 0.40.0에서 새로 가려지던 것: 단원-차시 뒤 낱말, 표 머리 칸, 띄어 쓴 말
  for (const s of ['3-1 지구본, 자석', '1-2 주사위', '3학년 1반: 전통놀이', '담당 | 연구실', '성명 | 소속교', '교장 한 말 씀', '성명 서 명 란']) keeps(s);
  // 같은 자리의 이름은 그대로 가림. 보통 말이면서 이름일 수 있는 것(지원이·연수가·이수한)도
  hides('담당 박솔빛', '박솔빛'); hides('학생 오새봄이 발표함', '오새봄'); hides('강사 남다율을 모시고', '남다율'); hides('신청한 박솔빛 선생님', '박솔빛'); hides('3-1 박솔빛, 이바다', '박솔빛', '이바다');
  hides('담당 | 박솔빛', '박솔빛'); hides('성명 박 솔 빛', '박 솔 빛'); hides('학생 지원이 결석', '지원이'); hides('강사 연수가 옴', '연수가'); hides('이수한 선생님', '이수한');
  hides('학생 이해은이 결석', '이해은'); hides('김솔 양 결석', '김솔');
  // 보통 말이 섞인 명단 줄은 예전처럼 빼거나 가림(문서 세 길)
  for (const t of ['연구부 남다율, 정보부 탁보결, 안전부 오새봄', '이메일 남다율 이력서 탁보결 연구실 박솔빛']) for (const [k, f] of WAYS.slice(0, 3)) assert.ok(!/남다율|탁보결|오새봄|박솔빛/.test(f(t)), `${k}: ${f(t)}`);
});

test('보통 말 목록에는 흔한 이름과 같은 꼴(성 + 이름, 이름 + 이·가)이 없음', () => {
  // 변경은: 예전부터 있던 말(「경은」)
  assert.deepEqual(PLAIN_JOSA.filter(w => w !== '변경은' && (GIVEN.has(w.slice(1)) || GIVEN.has(w.slice(0, 2)))), []);
});

test('인수인계서: 연간계획 담당자 칸의 직함·업무(「보건교사」「과학정보」)는 이름으로 보지 않아 문서 곳곳에서 ○○○이 되지 않음', () => {
  store.set('years', { current: 2026 });
  savePlan({ ...newPlan(), year: 2026, name: '보건 교육', owner: '보건교사', goal: '보건교사와 담임이 함께 건강 습관을 기른다', draft: normDraft({ schedule: [{ title: '보건교사 협의회', date: '2026-04-01' }] }) });
  savePlan({ ...newPlan(), year: 2026, name: '과학정보 행사', owner: '과학정보', goal: '과학정보 업무를 넘겨받는다' });
  savePlan({ ...newPlan(), year: 2026, name: '연구학교 운영', owner: '연구 오새봄', goal: '연구학교 보고회를 연다. 오새봄 정리' });
  const d = collectHandover({ year: 2026, school: '새싹초등학교' }).duties, of = n => d.find(x => x.name === n);
  assert.equal(of('보건 교육').goal, '보건교사와 담임이 함께 건강 습관을 기른다'); assert.equal(of('보건 교육').schedule[0].title, '보건교사 협의회');
  assert.equal(of('과학정보 행사').goal, '과학정보 업무를 넘겨받는다');
  assert.equal(of('연구학교 운영').goal, '연구학교 보고회를 연다. ○○○ 정리');
  for (const v of ['교감', '담임교사', '원어민교사', '교무기획', '미정', '업무 담당자']) assert.deepEqual(nameTokens(v), [], v);
  // 이름은 예전대로(직함을 붙여 쓴 것도)
  for (const [v, n] of [['김솔', '김솔'], ['김수원', '김수원'], ['과학 남다율', '남다율'], ['이바다담당', '이바다담당'], ['김솔교사', '김솔교사']]) assert.deepEqual(nameTokens(v), [n], v);
});
