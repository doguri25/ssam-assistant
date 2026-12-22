/* 2026-12-24 버그 찾기(문서·소통, 채팅, 공통) — 부서 이름 뒤 이름 가리기, 지난 회의록·쪽지를 덮지 않기. 예시 이름은 모두 지어낸 것 */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../web/core/store.js';
import { safeText, handoffText } from '../../web/core/chat-route.js';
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
