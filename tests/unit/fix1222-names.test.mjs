/* 2026-12-22 버그 찾기 — 이름·연락처가 AI로 새던 꼴과 보통 말을 지나치게 가리던 꼴. 예시 이름은 모두 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as store from '../../web/core/store.js';
import { stripNames, maskStaff, maskContacts } from '../../web/core/privacy.js';
import { maskPersons } from '../../web/core/chat-names.js';
import { redactText } from '../../web/core/redact.js';
import { safeText, maskMemo } from '../../web/core/chat-route.js';
import { cleanSheet } from '../../web/menus/evaluate/activity/activity-read.js';
import { cleanText } from '../../web/menus/etc/handover-model.js';
import { redactInput } from '../../web/menus/etc/minutes-ai.js';
import { maskName, normGongmun } from '../../web/menus/etc/gongmun-ai.js';
import { guard } from '../../web/menus/etc/letter-translate.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i], get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));
const NAMES = ['김하늘', '이바다', '한가람', '박솔빛', '오새봄', '최이든', '남다율', '탁보결', '서가은', '서지한', '안지한', '정하은', '안송이', '장준서', '김서연'];
const leak = t => NAMES.filter(n => String(t).includes(n));
const src = p => readFileSync(new URL('../../web/' + p, import.meta.url), 'utf8');
// 세 길: 쪽지·공문·가정통신문 / 인수인계서 / 회의록(문서 다듬기·계획)
const WAYS = [['sheet', t => cleanSheet(t).text], ['hand', t => cleanText(t)], ['min', t => redactInput(t).text]];
const hides = s => { for (const [k, f] of WAYS) assert.deepEqual(leak(f(s)), [], `${k}: ${s} → ${f(s)}`); };
const keeps = s => { for (const [k, f] of WAYS) assert.equal(f(s), s, `${k}: ${s}`); };

test('25 행사계획: 구성안(소개·시간표·장소·필요 인력·예산 이름)과 검토 AI 제목의 행사명·장소도 이름을 가려서 보냄', () => {
  const ev = src('menus/plan/event.js');
  const evAI = v => maskStaff(maskPersons(maskContacts(v)).text, { colonOnly: true }).text.trim();
  for (const s of ['개회(사회 한가람 교사)', '이바다 선생님 교실', '이야기 듣기(강사 김하늘)', '안전 담당 한가람 교사, 이바다 교사 2명', '박솔빛 강사비']) assert.deepEqual(leak(evAI(s)), [], s);
  for (const s of ['학년별 이어달리기', '줄다리기(청군·백군)', '교장 선생님 말씀']) assert.equal(evAI(s), s);
  const docs = ev.slice(ev.indexOf('function docsPrompt'), ev.indexOf('async function runDocs'));
  for (const k of ['o.summary', 't.activity', 't.place', 'o.staffNeed', 'b.name']) assert.ok(docs.includes(`evAI(${k})`), k);
  const review = ev.slice(ev.indexOf('function reviewDocs'), ev.indexOf('const rvBox'));
  assert.ok(review.includes('evAI(e.name)') && review.includes('evAI(e.place)'));
});

test('32 「정산이 늦어 마감이 지연됨」 같은 문장은 명단이 아님 — 줄이 사라지지 않음', () => {
  for (const s of ['정산이 늦어 마감이 지연됨', '예산 신청이 늦어 구입이 지연됨', '버스 임차가 어려워 일정이 변경됨', '도서관 공사가 길어져 장소가 변경됨', '구입 신청이 몰려 배송이 지연됨',
    '원고가 늦어 인쇄가 지연됨', '심사가 길어져 공지가 지연됨', '학생 이동이 많아 안전이 우려됨', '주문이 늦어 제작이 지연됨', '서류 제출이 늦어 정산이 지연됨']) keeps(s);
  assert.equal(cleanText('첫 줄\n예산 신청이 늦어 구입이 지연됨\n끝 줄'), '첫 줄\n예산 신청이 늦어 구입이 지연됨\n끝 줄');
});
test('32 진짜 명단 줄은 그대로 빼거나 가림(「~됨」이 붙어도, 은·이·한으로 끝나는 이름도)', () => {
  for (const s of ['김서연 장준서 안송이 선정됨', '서가은 서지한 정하은 선정됨', '김하늘 이바다 박솔빛', '김하늘, 이바다, 한가람 결석', '서가은 늦어 정하은 제외됨 안송이 선정됨']) {
    hides(s);
    assert.deepEqual(leak(stripNames(s).text), [], s);
  }
  assert.equal(stripNames('김서연 장준서 안송이 선정됨').dropped, 1);
});
test('32 인수인계서: 명단으로 본 줄도 말없이 사라지지 않고 이름만 ○○○', () => {
  assert.equal(cleanText('대표 학생\n박솔빛, 오새봄, 최이든\n끝'), '대표 학생\n○○○, ○○○, ○○○\n끝');
  assert.equal(cleanText('김서연 장준서 박솔빛 안지한이'), '○○○ ○○○ ○○○ ○○○이');
  assert.equal(cleanText('준비물: 도시락, 우비, 안내문, 신분증'), '준비물: 도시락, 우비, 안내문, 신분증');
});

test('33 표의 「성명 | 박솔빛」 옆 칸 이름을 가림', () => {
  for (const l of ['성명', '이름', '학생명', '학생 이름', '담당자', '담당', '업무담당자', '강사', '강사명', '수상자', '작성자', '발신자']) hides(`${l} | 박솔빛`);
  hides('성명 | 박솔빛\n학교 | 새싹초\n담당자 | 최이든');
  hides('성명 | 박솔빛\n임용일 | 2020. 3. 1.');
  hides('성명 | 오새봄(남) | 학년 | 6');
  hides('6 | 2 | 12 | 오새봄 | 남');
});
test('33 머리 줄의 옆 칸은 이름이 아님(아래 칸 이름은 가림)', () => {
  assert.equal(stripNames('성명 | 임용일 | 경력\n박솔빛 | 2020 | 6년').text, '성명 | 임용일 | 경력\n○○○ | 2020 | 6년');
  for (const s of ['담당 | 예산액 | 비고', '강사 | 강의명', '담당 | 연구부', '성명 | 연락처', '이름 | 성별', '담당자 | 행정실']) assert.equal(stripNames(s).text, s);
});

test('34 반·번호 바로 뒤 학생 이름을 가림', () => {
  for (const s of ['대상 학생: 6학년 2반 박솔빛(남)', '6-2 오새봄: 교우 관계 어려움', '6학년 2반 12번 오새봄', '6학년 2반 박솔빛', '6학년2반12번오새봄', '상담(6-2 오새봄)', '6학년 2반 12번 오새봄 교우 관계 어려움']) hides(s);
  assert.deepEqual(leak(cleanSheet('6학년 2반 박솔빛(남)', { staff: false }).text), []);
  assert.equal(stripNames('6학년 2반 안송이(여)\n6학년 2반 3번 안송이\n6학년 2반 김솔(남)').text, '6학년 2반 ○○○(여)\n6학년 2반 3번 ○○○\n6학년 2반 ○○○(남)');
});
test('34 「n반」「n-n」 뒤 보통 말은 그대로, 활동지의 「3-1 …」은 단원이라 보지 않음', () => {
  for (const s of ['3-1 이야기: 읽기', '1-2 문제집', '6학년 2반 연구실(본관)', '2반 안내문(회신)', '3반 유리창(파손)', '6학년 3반 선생님', '6학년 2반 1번 문제', '2반 전원(20명)']) keeps(s);
  assert.equal(cleanSheet('3-1 오새봄: 이야기', { staff: false }).text, '3-1 오새봄: 이야기');
});

test('35 회의록: 발언자·할 일 담당 자리의 이름을 배워 가리고 되돌림', () => {
  for (const s of ['박솔빛: 안내장은 제가 배부하겠습니다.', '- 안내장 배부 (박솔빛)', '안내장 배부 → 오새봄', '안내장 배부: 오새봄', '최이든: 찬성\n안내장은 최이든 담당 아님']) {
    const r = redactInput(s);
    assert.deepEqual(leak(r.text), [], r.text);
    assert.equal(r.back(r.text), s);
  }
  for (const s of ['장소명: 강당', '주제명: 독서', '소요액: 5만원', '기획안: 다음 주', '우천시: 강당', '문제점: 없음', '하지만: 보류', '공지글: 다시', '장소 정함 (운동장)', '장소: 도서실', '자료 → 안내문']) assert.equal(redactInput(s).text, s);
});
test('35 작성자·발신·문의처(부서 이름 뒤도) 뒤 이름을 가림', () => {
  for (const s of ['작성자: 박솔빛', '작성자 박솔빛', '발신: 박솔빛', '문의처: 교무기획부 박솔빛', '문의: 교무기획부 박솔빛', '담당: 연구부 오새봄']) hides(s);
  for (const s of ['발신: 인사과', '발신: 교육지원청', '문의처: 교무기획부', '작성자 의견', '신청자 전원이 참석', '문의: 행정실', '담당 교무부 업무']) keeps(s);
});

test('36 글자를 띄어 쓴 이름(직함·이름 칸 뒤)을 가림', () => {
  for (const s of ['새싹초등학교장  김 하 늘', '성명: 김 하 늘', '담임 김 하 늘', '교장 김 하 늘 (인)', '새 싹 초 등 학 교 장  김 하 늘', '성명 | 박 솔 빛'])
    for (const [k, f] of WAYS) assert.ok(!/[김박] [하솔] [늘빛]/.test(f(s)), `${k}: ${f(s)}`);
  for (const s of ['교사 한 두 명', '담임 이 세 명', '이름: 교사용 이 름:']) assert.equal(maskStaff(s).text, s);
  assert.equal(maskStaff('교장\n김 하 늘').text, '교장\n김 하 늘'); // 줄을 넘지 않음
});

test('37 전자 우편·+82 전화번호를 되돌려 넣지 않음', () => {
  const r = cleanSheet('문의: haneul@korea.kr 로 보내 주세요\n담당 연락처 +82-10-1234-5678');
  assert.equal(r.text, '문의: ○○○ 로 보내 주세요\n담당 연락처 ○○○');
  assert.equal(r.names, 2);
  assert.ok(!/1234/.test(cleanText('담당 연락처 +82-10-1234-5678 로 전화')));
  // 번역: 자리 표시로 보내고 문서에는 되돌림
  const g = guard('문의는 +82-10-1234-5678 로 하세요');
  assert.ok(!/1234/.test(g.text));
  assert.equal(g.back(g.text), '문의는 +82-10-1234-5678 로 하세요');
});

test('38 줄표 앞뒤를 띄우거나 긴 줄표를 쓴 전화번호도 보내지 않음', () => {
  for (const s of ['담임 김하늘 010 - 1234 - 5678', '행정실 061) 123 - 4567', '연락처: 010–1234–5678', '연락처 010- 1234- 5678', '문의: 교무실(061 - 123 - 4567)', '번호 +82 10 - 1234 - 5678', '번호 0507-1234-5678'])
    for (const [k, f] of [...WAYS, ['chat', safeText], ['guard', t => (guard(t) || { text: '' }).text]]) assert.ok(!/1234\D|4567|5678/.test(f(s)), `${k}: ${s} → ${f(s)}`);
  for (const s of ['2026. 03. 05 - 1200 - 1500', '06 - 2026 - 1234', '금액 1200000 1150000', '3000 4000 5000']) assert.equal(stripNames(s).text, s);
  assert.ok(!/1234/.test(JSON.stringify(normGongmun({ title: '안내 010 - 1234 - 5678', summary: '문의 (061 - 123 - 4567)', tasks: [] }, { year: 2026 }))));
});

test('40 직함·「문의」 뒤의 흔한 말은 그대로', () => {
  for (const s of ['학부모 문의 전화가 많아 안내문을 미리 보냄', '학생 전원이 참여하도록 버스를 늘림', '교사 전원이 참석', '담당 신청서를 제출', '담당 구역을 나눔', '학생 한명이 결석', '교사 한분이 맡음', '담임 안내가 늦음', '교사 안전이 우선', '담당 장소가 겹침', '담당 변경은 3월에']) keeps(s);
  for (const s of ['교사 박솔빛이 참석', '학생 오새봄이 결석', '문의 박솔빛', '담당 최이든이 준비']) hides(s);
});

test('41 파일 이름의 괄호 안 이름·번호 뒤 이름을 가림', () => {
  for (const s of ['출장신청서(박솔빛).hwp', '결석계_6학년2반12번오새봄.pdf', '체험학습신청서(6-2 오새봄).hwp', '결석계_12번오새봄.pdf']) assert.deepEqual(leak(maskName(s)), [], maskName(s));
  for (const s of ['운영 계획(최종안).hwp', '운영 계획(수정본).hwp', '운영 계획(연구부).hwp', '안내(전교생).hwp']) assert.equal(maskName(s), s);
});

test('42 성 없는 이름에 가족 말을 붙여 써도 가림', () => {
  for (const [s, n] of [['민수엄마가 전화했는데 뭐라고 답하지?', '민수'], ['서연이엄마가 화났어 어떻게 답할까?', '서연'], ['예린이어머니께 뭐라고 답장할까?', '예린'], ['하준네엄마가 왔어', '하준'], ['민재아빠가 왔어', '민재'], ['하준할머니가 오셨어', '하준'], ['하나엄마가 왔어', '하나']])
    for (const f of [safeText, t => maskMemo(t).text]) assert.ok(!f(s).includes(n), f(s));
  assert.equal(safeText('지원학부모회 일정 알려 줘'), '지원학부모회 일정 알려 줘');
});

test('45 성 없는 이름에 「도·만·와·과」가 붙거나 조사 없이 써도 가림', () => {
  for (const [s, n] of [['지호 때문에 수업이 힘들어 어떻게 지도하지?', '지호'], ['하준 때문에 힘들어', '하준'], ['지우 또 싸웠어 어떻게 하지', '지우'], ['민수도 상담해야 할까?', '민수'], ['민수만 숙제를 안 해', '민수'],
    ['민수와 지호가 싸웠어', '민수'], ['하준과 민재가 싸웠어', '하준'], ['민재의 태도', '민재'], ['민재처럼 하면', '민재'], ['민수 요즘 힘들어해', '민수'], ['하준한테 뭐라고 하지', '하준']]) assert.ok(!safeText(s).includes(n), safeText(s));
  for (const s of ['호진 또는 다른 말', '지우는 습관을 들이자', '하나도 없어', '정수와 분수', '우주의 크기', '지원 문제로 상담', '수정 또 해 줘']) assert.equal(maskPersons(s).text, s);
});
