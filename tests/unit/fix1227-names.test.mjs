// 2026-12-23 이름 가리기·「쌤」 채팅(적어 둔 한계와 새 버그). 이름은 모두 지어낸 것
import { test } from 'node:test';
import assert from 'node:assert/strict';
const mem = new Map();
globalThis.localStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null, get length() { return mem.size; } };
const W = '../../web/';
const R = await import(W + 'core/chat-route.js'), X = await import(W + 'core/redact.js'), F = await import(W + 'core/foreign-names.js'), G = await import(W + 'core/given-names.js');
const { cleanSheet } = await import(W + 'menus/evaluate/activity/activity-read.js');
// AI로 가는 길: 채팅·쪽지(공문)·회의록(가리개 — 명단처럼 보여 뺀 줄은 빈 글)
const ways = l => [['채팅', R.safeText(l)], ['채팅에서 넘긴 글', R.handoffText(l)], ['쪽지·공문', cleanSheet(l).text], ['회의록', (X.makeRedactor().line(l) || { text: '' }).text]];
const gone = (l, names) => { for (const [k, v] of ways(l)) for (const n of names) assert.ok(!v.includes(n), `${k}: ${l} → ${v}`); };
const kept = l => { for (const [k, v] of ways(l)) assert.equal(v, l, k); };

test('[fix1227-dept] 부서·학년 옆에 하나만 적은 이름, 두 글자 이름', () => {
  for (const [l, n] of [['남다율 연구부', '남다율'], ['연구부 김솔', '김솔'], ['김솔 연구부', '김솔'], ['3학년 남다율', '남다율'], ['3학년 김솔', '김솔'], ['연구부 김솔이 제출', '김솔'], ['연구부 김솔 내일 출장', '김솔'], ['남다율 연구부, 탁보결 정보부', '탁보결'], ['1학년 김솔, 2학년 이산', '이산']]) gone(l, [n]);
  for (const l of ['연구부 회의', '교무부 여건이 어려움', '연구부 예산 정리', '과학부 이산화탄소 실험', '담당자 연구부', '정보부 안건', '3학년 전체 회의', '교무부 공람', '체육부 진단 활동']) kept(l);
});

test('[fix1227-bare] 앞뒤에 사람 말이 없는 이름(「선정됨」 옆, 줄 앞 「이름:」)', () => {
  for (const n of ['박솔빛', '남다율', '탁보결', '오새봄', '황이룸', '최윤슬', '김라엘', '박정식', '이영순', '한태린', '김고은', '오새벽']) for (const t of [`${n} 선정됨`, `${n}: 보고서를 확인했습니다`, `우수작은 ${n}`, `청렴교육_${n}.pdf`]) gone(t, [n]);
  gone('박솔 수상', ['박솔']); gone('김솔: 발표 자료', ['김솔']);
});

test('[fix1227-plain] 학교 글의 보통 말은 그대로(지나치게 가리지 않음)', () => {
  for (const l of ['국어 선정됨', '최종 선정됨', '조사원 선정됨', '준비물: 색연필, 가위, 풀', '여건: 좋음', '주의점: 안전 교육', '강사비: 200,000원', '10월 예정인 행사를 알려 주세요', '기이수자는 제외합니다', '공지사항을 공유하는 연수', '하루나 이틀 쉬어요',
    '연보라색 색종이', '여성용 화장실 공사', '추석용 선물 안내', '공지란에 올려 주세요', '정수기 필터 교체', '고정식 화이트보드', '선진국과 개발도상국', '성취율이 80%를 넘음', '안보리 결의안', '배정석 안내']) kept(l);
});

test('[fix1227-letter] 공문·가정통신문의 학교 낱말 + 조사, 「~하는·~되는」은 이름이 아님', () => {
  for (const l of ['교문 앞이 혼잡하니 지하철을 이용해 주세요', '개인 물통과 손수건을 챙겨 주세요', '한글날은 쉽니다', '성교육을 2시간 실시합니다', '성폭행을 예방하는 교육', '원천세가 빠졌습니다', '연수 성취율이 80%를 넘어야 합니다', '정답률이 낮은 문항', '우천용 신발과 여벌옷을 준비합니다',
    '학생을 지도하는 선생님은 안전에 유의합니다', '학생이 이용하는 시설을 점검합니다', '버스로 이동하는 동안 안전띠를 맵니다', '자료를 공유하는 방법', '배정되는 예산은 200만 원입니다', '연수에서 제공되는 교재', '지급되는 물품을 확인해 주세요', '기다리는 동안 책을 읽어요', '친구와 어울리는 방법을 배워요', '제출받은 서류는 보관합니다', '소나무가 많은 숲에서 체험합니다']) kept(l);
  // 같은 꼴의 이름은 계속 가림
  for (const [l, n] of [['이동하는 결석', '이동하'], ['조정하는 발표를 잘함', '조정하'], ['고민하는 오늘 전학', '고민하'], ['현미경 선생님께', '현미경']]) assert.ok(!cleanSheet(l).text.includes(n), l);
  for (const [l, n] of [['오새벽이 결석', '오새벽'], ['임새벽은 결석', '임새벽'], ['남다율이 결석', '남다율'], ['유성우가 결석', '유성우']]) gone(l, [n]);
});

test('[fix1227-given] 성과 함께 볼 때만의 이름: 보통 말과 같은 성은 뺌', () => {
  for (const n of ['남다율', '이도윤', '박요한', '김보라', '이소라', '정하율', '최이한']) assert.ok(G.fullName(n), n);
  for (const n of ['강요한', '주요한', '안이한', '연보라', '정해진', '편하진', '원주율', '연예인', '하루나', '마다해']) assert.ok(!G.fullName(n), n);
  assert.ok(!G.fullName('정보라', '는')); assert.ok(G.fullName('정보라'));
});

test('[fix1227-foreign] 다문화 학생이 많은 나라의 이름: 목록·성과 이름 꼴·사람에게 생긴 일', () => {
  for (const [l, n] of [['스레이넛이 발표함', '스레이넛'], ['네르구이: 발표 자료', '네르구이'], ['카리모바 어머니 상담', '카리모바'], ['뭉흐사이항이 전학', '뭉흐사이항'], ['셰흐로즈가 발표', '셰흐로즈'], ['왕웨이가 전학 왔어요', '왕웨이'], ['쩐 민 호앙 결석', '호앙'], ['팜 투 흐엉 어머니께', '흐엉'],
    ['유키가 오늘 결석했어요', '유키'], ['사라가 친구랑 다퉜어요', '사라'], ['슈레스타가 전입함', '슈레스타'], ['누르바예바 어머니 상담', '누르바예바'], ['사토 유이: 발표', '사토'], ['솜폰이 울었음', '솜폰'], ['히마리가 결석', '히마리'], ['란 어머니 전화', '란 ']]) gone(l, [n]);
  assert.equal(R.safeText('오윤서가 결석'), '○○○가 결석');
  for (const l of ['몇 마리야?', '프랑스의 수도는 파리다', '맛이 밍밍하고 싱거움', '자연의 이치로 설명', '학생을 타일러 주세요', '칭기스 칸의 정복', '오스만 제국의 흥망', '고흐의 해바라기', '바흐의 음악 감상', '보사노바 리듬', '강물흐름 관찰', '스카우트 어머니 회의', '위통이 심함', '교실 안전 존 학생 배치']) assert.equal(F.maskForeign(l).masked, 0, l);
});

test('[fix1227-account] 상품·주문·사업자 번호는 계좌로 보지 않고, 계좌는 계속 가림', () => {
  for (const l of ['상품번호 1234-5678-9012 색연필 주문', '모델: 1234-5678-9012', '사업자등록번호 123-45-67800', '123-45-67800 문구점 견적', '주문번호 2026-1223-123456 배송 문의']) { assert.equal(R.safeText(l), l); assert.ok(X.makeRedactor().line(l), l); }
  for (const l of ['123-45-67800으로 입금해 주세요', '농협 123-45-67800', '123-45-67892 문구점', '1234-5678-9012', '계좌번호 1234-5678-9012', '카드번호 1234-5678-9012-3456', '환불 계좌 상품번호 1234-5678-9012', '사업자번호: 123-45-67800 계좌: 123456-01-234567']) {
    assert.ok(!/\d{4}-\d{4}-\d{4}|123456-01|으로 입금/.test(R.safeText(l).replace(/○○○으로 입금/, '')), R.safeText(l)); assert.equal(X.makeRedactor().line(l), null, l);
  }
});

test('[fix1227-alone] 성 없이 쓴 이름은 흔한 이름 목록에 없어도 가리고, 「지역 강사」「학생 지각함」은 이름이 아님', () => {
  for (const [l, n] of [['다율이가 오늘 울었어요', '다율'], ['솔빛이 어머니께 뭐라고 하지', '솔빛'], ['보결이는 발표를 잘해요', '보결'], ['우리 반 다율이 상담', '다율'], ['다율이네 집에 전화', '다율'], ['솔빛 어머니 상담', '솔빛']]) gone(l, [n]);
  for (const l of ['새벽이 밝았어요', '정성이 가득한 급식', '재정이 어려운 가정', '수정이 필요한 학부모', '벌써 겨울이네', '민원 학부모 상담', '어린이가 놀아요', '지역 강사 모집', '재능 기부 강사 모집', '현직 강사 초빙', '5번 학생 지워줘', '학생 도와줘', '남학생 지각함', '학생 노력함', '학생 유의점']) kept(l);
});

test('[fix1227-leak] 보통 말을 풀면서 진짜 이름이 새지 않음: 끝 글자·「~하는」·서술어가 이름과 같은 꼴', () => {
  for (const n of ['이병률', '김경률', '김용치', '박금줄', '정다함', '정다감', '김말점']) for (const t of [`학생 ${n}`, `${n} 선생님`, `이름: ${n}`, `1 ${n} 남\n2 김하늘 여\n3 이바다 남`]) for (const [k, v] of ways(t).slice(2)) assert.ok(!v.includes(n), `${k}: ${t} → ${v}`);
  gone('이병률이 결석', ['이병률']); gone('정다함이 결석', ['정다함']); gone('담임 이병률', ['이병률']);
  for (const n of ['양도하', '안도하', '공유하', '엄선하', '이동하', '문진하']) for (const t of [`${n}는 오늘 지각했다`, `오늘 ${n}는 결석`, `${n}는 시간을 잘 지킨다`, `${n}는 활동에 열심`]) for (const [k, v] of ways(t).slice(2)) assert.ok(!v.includes(n), `${k}: ${t} → ${v}`);
  for (const l of ['자료를 공유하는 방법', '학생을 지도하는 교사', '물건을 양도하는 경우', '추진하는 사업의 성과', '이동하는 동안 안전에 주의', '진학률이 높음', '정답률이 높음', '최선을 다함', '기대치가 낮음', '고무줄을 준비']) kept(l);
});

/* ---------- 「쌤」 채팅·빠른 찾기 ---------- */
const D = await import(W + 'core/chat-data.js'), FM = await import(W + 'core/find-model.js'), I = await import(W + 'menus/purchase/intake.js');
const pay = t => R.routeText(t);

test('[fix1227-edit] 쓰던 글을 고쳐 달라는 말로 새 글을 쓰지 않음(앞말이 없어도)', () => {
  for (const [t, id] of [['쪽지 좀 짧게 줄여줘', 'message'], ['쪽지에 회의 장소 넣어줘', 'message'], ['가정통신문 말투를 친절하게 고쳐줘', 'letter'], ['가정통신문 한 장으로 줄여줘', 'letter'], ['가정통신문에 준비물 추가해줘', 'letter'], ['가정통신문 날짜 12월 30일로 바꿔줘', 'letter'],
    ['결과보고서 짧게 줄여줘', 'report'], ['품의 수량 20개로 바꿔줘', 'purchase'], ['품의에 색연필 10개 추가해 줘', 'purchase'], ['품의 3번 항목 삭제해줘', 'purchase']]) {
    const r = pay(t); assert.equal(r.intent, id, t); assert.deepEqual([r.payload.text, r.payload.edit], ['', true], t);
  }
  // 새로 쓰라는 말·넣을 내용은 그대로
  for (const [t, x] of [['현장체험학습 안내 가정통신문에 준비물도 넣어서 써줘', '준비물도 넣어서'], ['쪽지 내일 회의 3시로 변경 안내', '3시로 변경'], ['품의 색연필 10개 추가해 줘', '색연필 10개'], ['쪽지 내용: 내일 회의 3시로 변경', '3시로 변경'], ['쪽지 글짓기 대회 일정 변경', '글짓기 대회']]) { const r = pay(t); assert.ok(!r.payload.edit && r.payload.text.includes(x), t); }
});

test('[fix1227-gongmun] 받은 공문을 보거나 찾는 말은 새 공문 글이 아님', () => {
  for (const t of ['처리해야 할 공문', '아직 처리 안 한 공문', '마감 임박 공문', '이번 주에 내야 하는 공문', '기한이 오늘인 공문', '내일까지 제출해야 할 공문', '연수 관련 공문 찾아줘', '제출 안 한 공문 알려줘', '공문 다 처리했어', '공문 하나 지워줘']) { const r = pay(t); assert.deepEqual([r.intent, r.payload.text], ['gongmun', ''], t); }
  for (const t of ['12월 3일까지 방과후 신청서 제출 공문', '학교폭력 실태조사 결과 11월 30일까지 교육지원청 제출 공문 처리해 줘']) assert.ok(pay(t).payload.text.length > 10, t);
});

test('[fix1227-memo] 물음표 없는 물음·점수 이름은 메모로 저장하지 않고, 「메모 3번 …」은 메모', () => {
  for (const t of ['3번 결석 며칠이야', '3번 키가 몇이야', '3번 결석 며칠 했지', '3번 생일이 언제야', '3번 국어 평어', '3번 수학 점수', '3번, 5번, 7번 제외하고 모두 제출']) assert.notEqual(pay(t).intent, 'memo', t);
  for (const t of ['3번 언제나 밝게 웃어요', '3번 몇 번 넘어졌지만 끝까지 했어요', '3번 누구에게나 친절해요', '3번 뭐든지 열심히 해요', '3번 수학 점수 많이 오름', '3번 결석']) assert.equal(pay(t).intent, 'memo', t);
  for (const t of ['메모 3번 발표 잘함', '메모해줘 3번 발표 잘함', '행특 메모: 3번 발표 잘함', '3번 발표 잘함이라고 메모해줘']) { const r = pay(t); assert.deepEqual([r.intent, r.payload.nos, r.payload.body], ['memo', [3], '발표 잘함'], t); }
  assert.deepEqual(pay('오늘 메모\n3번 발표 잘함\n5번 지각').payload.list, [{ nos: [3], body: '발표 잘함' }, { nos: [5], body: '지각' }]);
  assert.equal(pay('3번(김하늘) 발표 잘함').intent, 'memo');
  // 적어 둔 메모를 묻는 말은 새 메모로 저장하지 않음, 「3번이랑 5번」도 두 학생
  for (const t of ['3번 메모 뭐 적었더라', '3번 메모 뭐 적었어', '3번 메모 몇 개야', '3번 메모 뭐 있어']) { const r = pay(t); assert.deepEqual([r.intent, r.payload.nos], ['memoView', [3]], t); }
  for (const t of ['3번 메모 뭐든지 잘함', '3번 메모 몇 번 넘어짐']) assert.equal(pay(t).intent, 'memo', t);
  assert.deepEqual([pay('3번이랑 5번 메모 보여줘').intent, pay('3번이랑 5번 메모 보여줘').payload.nos], ['memoView', [3, 5]]);
  assert.deepEqual(pay('3번이랑 5번 발표 잘함').payload, { nos: [3, 5], body: '발표 잘함' });
  assert.equal(D.dataQuestion('3번 수학 점수', { today: '2026-12-23' }).kind, 'student');
});

test('[fix1227-table] 엑셀에서 복사한 표를 채팅에 붙여도 수량·단가 칸이 그대로, 시키는 말만 있는 줄은 넣을 내용이 아님', async () => {
  for (const t of ['품의해줘\n품명\t수량\t단가\t금액\n색연필\t10\t5000\t50000\n도화지\t100\t30\t3000', '품명\t수량\t단가\t금액\n색연필\t10\t5000\t50000\n도화지\t100\t30\t3000\n품의 써줘', '이거 품의해줘\n색연필\t10\t5000\n도화지\t100\t30']) {
    const o = await I.readIntake({ text: pay(R.handoffText(t)).payload.text, noAI: true });
    assert.deepEqual(o.items.map(i => [i.name, +i.qty, +i.price]), [['색연필', 10, 5000], ['도화지', 100, 30]], t);
  }
  assert.equal(pay('아래 품목으로 품의해줘\n색연필 10개 5,000원').payload.text, '색연필 10개 5,000원');
  assert.equal(pay('위 내용으로 쪽지 써줘\n내일 3시 교무실 회의').payload.text, '내일 3시 교무실 회의');
  assert.equal(pay('내일 3시 교무실 회의\n자료 지참\n쪽지 써줘').payload.text, '내일 3시 교무실 회의\n자료 지참');
});

test('[fix1227-time] 「내일 몇 교시까지 있어?」「내일 체육 있어?」「2주 뒤 월요일 시간표」는 시간표로 답함', () => {
  const q = t => D.dataQuestion(t, { today: '2026-12-23' }); // 수요일
  assert.deepEqual([q('내일 몇 교시까지 있어?').kind, q('내일 몇 교시까지 있어?').day], ['timetable', '2026-12-24']);
  assert.equal(q('내일 체육 있어?').kind, 'timetable');
  assert.equal(q('2주 뒤 월요일 시간표').day, '2027-01-04'); assert.equal(q('다다음 주 화요일 시간표').day, '2027-01-05'); assert.equal(q('2027년 3월 2일 시간표').day, '2027-03-02');
  // 「시간표 넣고 싶어」는 묻는 말이 아니고, 「내야 하는 공문 있어?」는 공문 기한으로, 「3교시 완료」는 오늘 수업
  assert.equal(q('시간표 넣고 싶어'), null); assert.equal(q('오늘까지 내야 하는 공문 있어?').kind, 'gongmun');
  assert.equal(R.routeText('오늘 3교시 완료').intent, 'today'); assert.equal(R.routeText('6교시 완료 후 하교합니다 쪽지 써줘').intent, 'message');
  for (const t of ['내일 국어 시험 있어?', '오늘 과학 실험 준비물 있어?', '국어 몇 교시 남았어?', '학부모 공개수업 몇 교시야?', '방과후 시간표 안내 가정통신문 써줘', '내일 시간표 바꿔줘']) assert.equal(q(t), null, t);
});

test('[fix1227-view] 「품의 예전 거 보여줘」는 품명이 아니라 최근 품의 보기(「이전 설치비」는 품명 그대로)', () => {
  for (const t of ['품의 예전 거 보여줘', '이전 품의 보여줘', '품의 이전 거']) assert.deepEqual([pay(t).intent, pay(t).payload.view, pay(t).payload.text], ['purchase', 'recent', ''], t);
  assert.equal(pay('품의 이전 설치비 20만원').payload.text, '이전 설치비 20만원');
});

test('[fix1227-find] 빠른 찾기: 선생님이 쓰는 말(품의서·현장체험학습·정량평가·복원 …)로도 화면을 찾음', () => {
  const has = (key, w) => FM.TAB_WORDS[key].replace(/\s/g, '').includes(w);
  for (const [k, w] of [['purchase/new', '품의서'], ['plan/event', '현장체험학습'], ['etc/multi', '정량평가'], ['settings/years', '복원'], ['etc/letter', '가통'], ['evaluate/cc', '자율활동'], ['settings/roster', '전학생']]) assert.ok(has(k, w), w);
});

test('[fix1227-pii] 집 주소·아파트 동호수·국번 없는 전화·주민번호 앞자리·은행 이름 뒤 계좌번호도 가림(행사 장소 주소·호실·날짜는 그대로)', () => {
  for (const [l, n] of [['3번 집 주소 새싹아파트 101동 1001호로 바뀜', '1001'], ['집 주소는 새싹구 새싹로 12입니다', '새싹로'], ['사는 곳: 새싹동 12-3', '12-3'], ['새싹구 새싹로 12, 101동 1001호', '1001'], ['전화 1234-5678', '5678'], ['주민번호 앞자리 120501', '120501'], ['주민등록번호 120501-3', '120501']]) gone(l, [n]);
  assert.equal(R.safeText('카카오뱅크 3333011234567로 입금'), '카카오뱅크 ○○○로 입금'); assert.equal(X.makeRedactor().line('카카오뱅크 3333011234567로 입금'), null);
  for (const l of ['집 주소 변경 신고는 12월 30일까지', '집 주소가 바뀌면 3일 안에 알려 주세요', '본관 2동 301호에서 연수', '장소: 새싹시 새싹로 12 새싹회관', '주민등록번호는 수집하지 않습니다', '전화 상담 2026-1223 문서']) kept(l);
});

test('[fix1227-both] 보통 말이기도 하고 사람 이름이기도 한 세 글자는 가림(새는 것이 지나치게 가리는 것보다 나쁨)', () => {
  // 「유연성을 기르는」도 ○○○이 되지만, 학교 낱말 목록(SCHOOL·THING_WORD)에 넣으면 같은 이름의 학생이 AI로 감
  for (const n of ['유연성', '신기록', '오남용', '지도원', '한여름', '남성용', '구명복', '유병률', '신기술', '배정률', '강대국', '이해심']) for (const t of [`${n}이 결석했다`, `${n}은 발표를 잘함`]) assert.ok(!cleanSheet(t).text.includes(n), t);
});
