/* 빠른 찾기(Ctrl+K)의 규칙 (화면 없음 — Node 시험에서도 씀). 스펙: docs/superpowers/specs/2026-12-23-ux-upgrade-design.md §1
   찾는 것: 화면(메뉴 › 탭)·자주 하는 일·저장한 것(공문·쪽지·평가·품의 …)·학생 번호. AI를 부르지 않고 이 컴퓨터 안에서만 찾음.
   항목 { id, group, title, sub, words(다르게 부르는 말), at(고친 때), route | act } */

/* 화면마다 다르게 부르는 말(선생님이 떠올리는 말) */
export const TAB_WORDS = {
  home: '홈 처음 오늘 할 일 첫 화면',
  'evaluate/board': '평가 현황 진행 선생님 차례', 'evaluate/unit': '시험 쪽지시험 수학 단원 채점 점수 성적 답안 오답 복습 결과지',
  'evaluate/activity': '학습지 워크시트 활동지 만들기 수업 아이디어', 'evaluate/pyeongeo': '교과 세특 교과학습 발달상황 생기부 생활기록부 평가계획',
  'evaluate/gr': '수행평가 전담 여러 반 스캔 루브릭 기준표', 'evaluate/cc': '창체 자율 동아리 진로 봉사 생기부 생활기록부 자율활동 봉사활동', 'evaluate/hk': '행특 행동발달 종합의견 관찰 메모 생기부 생활기록부',
  'evaluate/check': '생기부 점검 금지어 맞춤법 글자 수 나이스',
  'training/mine': '의무연수 법정연수 이수증 이수번호', 'training/board': '연수 수합 교직원 명단 미제출 이수 실적 자율연수 교내연수 전달연수',
  'plan/year': '업무 계획 연간 운영 계획서', 'plan/event': '운동회 학예회 체험학습 현장학습 행사 안전 현장체험학습 수학여행 소풍', 'plan/class': '학급경영 급훈 학급 운영', 'plan/report': '결과보고서 사진 만족도 설문',
  'class/today': '시간표 교시 수업 체크 교체 보강 메모', 'class/progress': '진도 시수 남은 시간 차시 시간표 넣기', 'class/weekly': '주안 주간 학습 안내 알림장', 'class/camp': '교과캠프 보충 부진 출석부 기초 학력',
  'purchase/new': '물품 구입 에듀파인 견적서 강사비 협의회 지출 결의 품의서 협의회비 간식비 구매', 'purchase/budget': '집행 남은 돈 사업비 잔액', 'purchase/templates': '자주 쓰는 품의', 'purchase/recent': '지난 품의 예전 품의',
  'etc/message': '메신저 이음 안내 쪽지', 'etc/letter': '학부모 안내장 회신서 동의서 번역 다문화 가통 안내문 통신문', 'etc/gongmun': '제출 기한 공문서 접수', 'etc/minutes': '협의록 회의 메모 할 일', 'etc/docedit': '교정 문장 고치기 맞춤법', 'etc/handover': '인계 업무 인수', 'etc/multi': '성과급 다면 자기실적 정량평가 정성평가',
  'settings/roster': '학생 수 번호 결번 전출 전입 명단 명렬표 전학생 학생 명단', 'settings/ai': 'API 키 클로드 제미나이 챗지피티 업스테이지 비용 보낸 글', 'settings/screen': '테마 글꼴 글자 크기 크게 색 떠 있는 버튼 어두운 화면 다크모드', 'settings/school': '학교 이름 방학 재량휴업일 학급 수', 'settings/years': '백업 불러오기 새 학년도 저장 공간 지우기 복원 가져오기 자료 옮기기', 'settings/purchase': '계약 기준 금액', 'settings/about': '버전 라이선스 만든이 출처'
};
/* 자주 하는 일(누르면 그 화면으로 가서 그 단추까지) — act는 find.js가 함 */
export const ACTIONS = [
  { id: 'month', title: '한 달 달력 보기', sub: '공문 기한·학사일정·수업을 한 달로', words: '일정 달력 월간 캘린더' },
  { id: 'newUnit', title: '새 단원평가 만들기', sub: '평가 › 단원평가', words: '시험 채점 시작' },
  { id: 'idea', title: '수업 아이디어 얻기', sub: '평가 › 활동지', words: '수업 활동 놀이 도입' },
  { id: 'subject', title: '전담 — 여러 반 채점하기', sub: '평가 › 평가지 채점', words: '전담교사 교과전담 200명' },
  { id: 'yearend', title: '학년말 마감 점검표', sub: '빠뜨린 일이 없는지', words: '마감 학기말 정리 종업식' },
  { id: 'backup', title: '백업 파일 만들기', sub: '설정 › 학년도', words: '저장 옮기기 내보내기 컴퓨터 바꿈' },
  { id: 'size', title: '글자 크게 보기', sub: '설정 › 화면', words: '글씨 확대 돋보기 크기' },
  { id: 'tour', title: '3분 둘러보기', sub: '지어낸 자료로 체험', words: '사용법 도움말 안내 연습' }
];

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
/* 비교하는 글: 소문자, 빈칸·부호 없이 */
export const plain = s => String(s == null ? '' : s).normalize('NFC').toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎ]/g, '');
/* 「단원평가」 → 「ㄷㅇㅍㄱ」 */
export const chosung = s => [...plain(s)].map(c => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? CHO[Math.floor(n / 588)] : c; }).join('');
const isCho = q => /^[ㄱ-ㅎ]+$/.test(q);
/* 한글을 치는 도중(「단원ㅍ」)도 찾게: 앞 글자는 그대로, 끝 자음은 초성으로 */
function partial(q, text) {
  const m = /^(.+?)([ㄱ-ㅎ]+)$/.exec(q);
  if (!m || isCho(q)) return -1;
  const i = text.indexOf(m[1]);
  return i >= 0 && chosung(text.slice(i + m[1].length)).startsWith(m[2]) ? i : -1;
}

/* 한 낱말이 항목에 맞는 정도(0이면 안 맞음). 제목 처음 > 제목 안 > 제목 초성 > 다르게 부르는 말 > 아래 줄 */
function wordScore(q, it) {
  const t = plain(it.title);
  if (t === q) return 120;
  if (t.startsWith(q)) return 100;
  if (t.includes(q) || partial(q, t) >= 0) return 80;
  if (isCho(q) && q.length > 1) { const c = chosung(it.title); return c.startsWith(q) ? 70 : c.includes(q) ? 55 : chosung(it.words || '').includes(q) ? 30 : 0; }
  if (plain(it.words).includes(q)) return 50;
  return plain(it.sub).includes(q) ? 35 : 0;
}
/* 친 글이 항목에 맞는 정도: 빈칸으로 나눈 낱말이 모두 맞아야 함(통째로 맞으면 더 위) */
export function score(query, it) {
  const all = plain(query);
  if (!all) return 0;
  const whole = wordScore(all, it);
  const ws = String(query).trim().split(/\s+/).map(plain).filter(Boolean);
  if (ws.length < 2) return whole;
  const each = ws.map(w => wordScore(w, it));
  return Math.max(whole, each.every(Boolean) ? each.reduce((a, b) => a + b, 0) / ws.length - 5 : 0);
}

/* 화면 항목. menus: shell.js MENUS, fold: 접는 탭의 묶음 이름({ rec: '생활기록부' }) */
export function screenItems(menus, fold = {}) {
  return (Array.isArray(menus) ? menus : []).flatMap(m => (m.tabs.length ? m.tabs : [{ id: '', label: m.label }]).map(t => {
    const key = t.id ? `${m.id}/${t.id}` : m.id;
    return { id: 'go:' + key, group: 'screen', icon: m.id, title: t.label, sub: t.id ? [m.label, fold[t.fold]].filter(Boolean).join(' › ') : '앱을 켜면 보이는 화면', words: `${m.label} ${TAB_WORDS[key] || ''}`, route: { menu: m.id, tab: t.id } };
  }));
}
export const actionItems = () => ACTIONS.map(a => ({ ...a, id: 'do:' + a.id, group: 'action', act: a.id }));

/* 「5번」「5」「3번 행특」 → 그 학생에게 갈 수 있는 곳. count: 학생 수(모르면 0 — 60번까지), except: 결번 */
export function studentItems(query, { count = 0, except = [] } = {}) {
  const m = /^\s*(\d{1,2})\s*번?(?:\s+(.*))?$/.exec(String(query || ''));
  const no = m ? +m[1] : 0;
  if (!no || no > (count || 60) || (except || []).includes(no)) return [];
  const list = [{ id: `no:hk:${no}`, title: `${no}번 관찰 메모·행동특성`, sub: '평가 › 행동특성', act: 'hk', words: '행특 행동특성 및 종합의견' }, { id: `no:py:${no}`, title: `${no}번 교과 평어 모아 보기`, sub: '평가 › 교과 평어', act: 'py', words: '세특 성적' }]
    .map(x => ({ ...x, group: 'student', icon: 'class', no }));
  // 「3번 행특」「3번 행특 메모」: 낱말마다 이름·자리·다르게 부르는 말에 있으면
  const rest = String(m[2] || '').split(/\s+/).map(plain).filter(Boolean);
  return list.filter(x => rest.every(w => plain(x.title + x.sub + x.words).includes(w)));
}

export const GROUPS = { recent: '최근에 연 화면', student: '학생', screen: '화면', action: '바로 하기', saved: '저장한 것' };
const ORDER = ['student', 'screen', 'action', 'saved'];
/* 찾기: 묶음마다 맞는 차례로, 가장 잘 맞는 것이 든 묶음이 위로. [{ group, label, items }] */
export function search(query, items, { per = 6, savedPer = 8, student } = {}) {
  if (!plain(query)) return [];
  const hit = [...studentItems(query, student), ...items.map(it => ({ ...it, s: score(query, it) })).filter(it => it.s > 0)].map(it => ({ s: 130, ...it }));
  return ORDER.map(g => ({ group: g, label: GROUPS[g], items: hit.filter(x => x.group === g).sort((a, b) => b.s - a.s || (b.at || 0) - (a.at || 0)).slice(0, g === 'saved' ? savedPer : per) }))
    .filter(x => x.items.length).sort((a, b) => b.items[0].s - a.items[0].s || ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
}

/* 아무것도 치지 않았을 때: 최근에 연 화면(지금 화면은 뺌) + 바로 하기 */
export function idleGroups(items, recent, here = '') {
  const by = new Map(items.map(x => [x.id, x]));
  const rec = (Array.isArray(recent) ? recent : []).map(k => by.get('go:' + k)).filter(x => x && x.id !== 'go:' + here).slice(0, 5);
  return [...(rec.length ? [{ group: 'recent', label: GROUPS.recent, items: rec }] : []), { group: 'action', label: GROUPS.action, items: items.filter(x => x.group === 'action') }];
}
export const RECENT_KEY = 'ssam:nav:recent';
/* 최근에 연 화면 열쇠 목록(앞이 새것, 12개까지). 모양이 다르면 빈 것에서 시작 */
export function pushRecentKey(list, key, max = 12) {
  const l = (Array.isArray(list) ? list : []).filter(k => typeof k === 'string' && k && k !== key);
  return key ? [key, ...l].slice(0, max) : l.slice(0, max);
}
