/* 2026-12-22 버그 찾기(문서·소통, 채팅, 공통) — 부서 이름 뒤 이름 가리기, 지난 회의록·쪽지를 덮지 않기, 한 줄에 쓴 두 학생 메모, 긴 글이 잘렸다는 알림, 빠른 찾기의 학생 기록. 예시 이름은 모두 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import { safeText, handoffText, memoSplit, routeText } from '../../web/core/chat-route.js';
import { studentItems } from '../../web/core/find-model.js';
import { longNote } from '../../web/core/text-limit.js';
import { longSources, letterPrompt } from '../../web/menus/etc/letter-ai.js';
import { qualPrompt } from '../../web/menus/etc/multi-ai.js';
import { defaultQual } from '../../web/menus/etc/multi-qual.js';
import { sameText } from '../../web/menus/etc/reread.js';
import { cleanSheet } from '../../web/menus/evaluate/activity/activity-read.js';

const mem = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
beforeEach(() => store.useStorage(mem()));

test('채팅: 부서 이름 바로 뒤의 이름은 직함·호칭이 없고 드문 이름이어도 가림', () => {
  for (const t of ['연구부 남다율, 정보부 탁보결', '연구부 남다율', '교무부 남다율·연구부 탁보결', '교무부-남다율 / 연구부-탁보결', '연구부는 남다율 정보부는 탁보결이 해', '1학년부 남다율', '교무기획부: 남다율',
    '연구부 남다율 계획서 제출', '연구부|남다율|정보부|탁보결', '남다율(연구부), 탁보결(정보부)', '연구부(남다율), 정보부(탁보결)', '1학년 남다율, 2학년 탁보결', '행정실 남다율, 급식실 탁보결', '연구부 소속 남다율', '연구부 오새봄 남다율',
    '교무부\t남다율\n연구부\t탁보결', '연구부 김솔, 정보부 이산']) {
    for (const f of [safeText, handoffText]) assert.ok(!/남다율|탁보결|오새봄|김솔|이산/.test(f(t)), `${t} → ${f(t)}`);
  }
  // 쪽지·공문·가정통신문도 같은 규칙
  assert.equal(cleanSheet('연구부 남다율 계획서 제출').text, '연구부 ○○○ 계획서 제출');
});
test('채팅: 부서의 일·물건을 적은 말은 그대로', () => {
  for (const t of ['연구부 회의', '정보부 예산', '정보부 예산 정리', '연구부 계획서', '연구부 지도안 제출', '체육부 운동회 준비', '과학부 준비물 구입', '과학부 지점토', '정보부 마이크', '연구부 공모전', '연구부 이미지 파일', '연구부, 정보부 협의',
    '연구부 안건, 정보부 예산', '교무부 정리해 주세요', '교무부는 정리해 주세요', '연구부 설정은 그대로', '교육부 지정 연구학교', '일부 이미지', '출석부 정리', '3학년 한국사, 4학년 세계사', '3학년 한라산, 5학년 지리산', '방송부 이어폰 구입']) {
    assert.equal(safeText(t), t); assert.equal(handoffText(t), t);
  }
});

test('쪽지·회의록: 같은 메모를 고쳐 다시 읽는 것과 다른 메모를 가려냄(다른 메모이면 새것으로 할지 물음)', () => {
  const a = '3학년 협의회 12월 15일 체험학습 과학관으로 정함 버스 예약 12월 24일까지';
  assert.ok(sameText(a, a + '\n간식은 학년비로'), '뒤에 더 적음');
  assert.ok(sameText(a, a.slice(0, 20)), '일부를 지움');
  assert.ok(sameText(a, a.replace('과학관', '박물관').replace('24일', '26일')), '몇 군데 고침');
  assert.ok(!sameText(a, '학년말 협의회 12월 22일 졸업식 1월 8일로 정함. 송사 쓰기'), '다른 회의');
  assert.ok(!sameText('연수 이수증을 12월 24일까지 교무실로 제출해 주세요.', '방학 중 근무는 1월 4일부터 본관 1층에서 합니다. 근무표를 확인해 주세요.'));
  assert.ok(!sameText('', a) && !sameText(a, ''), '앱을 다시 켜 앞 글을 모르면 다른 메모로 봄');
});

test('채팅: 한 줄에 두 학생을 쓴 메모(「5번 성실 8번 차분」)는 5번에게 다 넣지 않고 되물음', () => {
  for (const t of ['5번 성실 8번 차분', '3번 배려 5번 협력 7번 리더십', '5번 매우 성실 8번 조금 산만', '5번 발표 8번 차분함', '3번 지각 5번 결석', '5번 성실 8번 차분 메모해 줘']) {
    assert.deepEqual(memoSplit(t), { ask: true }, t);
    const r = routeText(t);
    assert.ok(r.intent === 'memo' && r.payload.ask, `${t} ${JSON.stringify(r)}`);
  }
  // 횟수는 예전처럼 한 학생 메모
  for (const t of ['3번 지각 2번 함', '3번 결석 2번', '3번 줄넘기 2번 성공', '3번 발표를 2번 했음', '3번 이번 달 2번 지각', '3번 지각 5번 결석 2번', '3번 발표 2번 성실히 함', '3번 양보 2번 해 줌', '3번 청소 5번 도와줌', '3번 책임감 있게 청소함'])
    assert.equal(memoSplit(t), null, t);
});

test('빠른 찾기: 「5번 행특」으로 그 학생의 행동특성을 찾음', () => {
  const ids = q => studentItems(q, { count: 25 }).map(x => x.id);
  for (const q of ['5번 행특', '5 행특', '5번 행특 메모', '5번 관찰 메모', '5번 행동특성']) assert.deepEqual(ids(q), ['no:hk:5'], q);
  assert.deepEqual(ids('5번 평어'), ['no:py:5']);
  assert.equal(ids('5번').length, 2);
  assert.deepEqual(ids('5번 체험학습'), []);
});

test('긴 글: 뒤쪽이 AI로 가지 않으면 알림 글이 생기고, 다 가면 없음', () => {
  assert.equal(longNote('가'.repeat(8000), 8000), '');
  assert.equal(longNote('가'.repeat(8001), 8000), ' · 글이 길어 앞 8,000자까지만 읽었어요');
  assert.equal(longNote(null, 10), '');
  // 가정통신문: 자르는 길이와 알리는 길이가 같음
  const src = n => ({ sources: [{ name: '학사 운영 계획.hwpx', text: '가'.repeat(n) }], memo: '나'.repeat(100) });
  assert.equal(longSources(src(6000)), '');
  assert.ok(longSources(src(6001)).includes('「학사 운영 계획.hwpx」 글이 길어 앞 6,000자까지만'));
  assert.ok(!letterPrompt(src(6001)).includes('가'.repeat(6001)) && letterPrompt(src(6001)).includes('가'.repeat(6000)));
  assert.ok(longSources({ memo: '나'.repeat(4001) }).includes('넣을 내용이 길어 앞 4,000자까지만') && longSources({ memo: '나'.repeat(4000) }) === '');
});
test('다면평가 줄글: 6,000자가 넘어도 12,000자까지는 보냄(뒤쪽에 쓴 실적이 말없이 빠졌음)', () => {
  const draft = '수업 자료를 만들어 나눴습니다.\n'.repeat(400) + '학부모 상담 주간을 새로 열었습니다.';
  assert.ok(draft.length > 6000 && draft.length < 12000);
  assert.ok(qualPrompt({ parsed: defaultQual(), draft }, {}).includes('학부모 상담 주간을 새로 열었습니다.'));
});

test('행특 메모: 드문 이름의 친구도 가림(오새봄·황이룸·윤봄), 마음·동물·물건 말은 그대로', async () => {
  const { maskPersons: mp } = await import('../../web/core/chat-names.js');
  const m = t => mp(t, { memo: true }).text;
  for (const [t, n] of [['오새봄을 도와줌', '오새봄'], ['황이룸과 함께 청소함', '황이룸'], ['노을찬이 다쳤을 때 보건실에 데려감', '노을찬'], ['임새벽 도와줌', '임새벽'], ['윤봄에게 양보함', '윤봄'], ['오늘봄을 자주 도와줌', '오늘봄'], ['류하음이랑 다툼', '류하음'], ['최이랑한테 사과함', '최이랑']]) assert.ok(!m(t).includes(n) && m(t).includes('○○○'), `${t} → ${m(t)}`);
  for (const t of ['배려심이 깊음', '도마뱀을 좋아함', '강아지와 함께 산책함', '마이크를 먼저 양보함', '하급생을 도와줌', '장애인을 배려함', '조율을 도와줌', '차별을 당함', '의견을 조율함', '우유갑을 챙겨 줌', '모서리에 부딪힘', '남에게 피해를 주지 않음', '노인에게 자리를 양보함']) assert.equal(m(t), t);
});
