/* 날짜·공휴일·학사일정. 날짜는 'YYYY-MM-DD' 글, 요일은 UTC로 계산(시간대에 따라 밀리지 않게).
   학사일정(ssam:calendar)은 연간계획·행사계획을 확정하면 들어감 — 나중에 학급 메뉴·서버가 씀 */
import { get, set } from './store.js';

const KEY = 'calendar';

/* 2026년 ~ 2030년 2월 공휴일 (대체공휴일·선거일 포함). 노동절(5/1)·제헌절(7/17)은 2026년부터 관공서 공휴일(대체공휴일도).
   2030년 1·2월은 2029학년도 계획에 씀. 설날·추석·부처님오신날은 음력으로 셈한 날 — 시험(fix1227-calendar)이 음력 달력과 대체공휴일 규칙으로 다시 맞춰 봄 */
export const HOLIDAYS = {
  '2026-01-01': '신정', '2026-02-16': '설날', '2026-02-17': '설날', '2026-02-18': '설날',
  '2026-03-01': '삼일절', '2026-03-02': '대체공휴일(삼일절)', '2026-05-01': '노동절', '2026-05-05': '어린이날',
  '2026-05-24': '부처님오신날', '2026-05-25': '대체공휴일(부처님오신날)', '2026-06-03': '전국동시지방선거',
  '2026-06-06': '현충일', '2026-07-17': '제헌절', '2026-08-15': '광복절', '2026-08-17': '대체공휴일(광복절)',
  '2026-09-24': '추석', '2026-09-25': '추석', '2026-09-26': '추석',
  '2026-10-03': '개천절', '2026-10-05': '대체공휴일(개천절)', '2026-10-09': '한글날', '2026-12-25': '성탄절',
  '2027-01-01': '신정', '2027-02-06': '설날', '2027-02-07': '설날', '2027-02-08': '설날', '2027-02-09': '대체공휴일(설날)',
  '2027-03-01': '삼일절', '2027-05-01': '노동절', '2027-05-03': '대체공휴일(노동절)', '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-06-06': '현충일',
  '2027-07-17': '제헌절', '2027-07-19': '대체공휴일(제헌절)',
  '2027-08-15': '광복절', '2027-08-16': '대체공휴일(광복절)',
  '2027-09-14': '추석', '2027-09-15': '추석', '2027-09-16': '추석',
  '2027-10-03': '개천절', '2027-10-04': '대체공휴일(개천절)', '2027-10-09': '한글날', '2027-10-11': '대체공휴일(한글날)',
  '2027-12-25': '성탄절', '2027-12-27': '대체공휴일(성탄절)',
  '2028-01-01': '신정', '2028-01-26': '설날', '2028-01-27': '설날', '2028-01-28': '설날',
  '2028-03-01': '삼일절', '2028-04-12': '국회의원선거', '2028-05-01': '노동절', '2028-05-02': '부처님오신날', '2028-05-05': '어린이날', '2028-06-06': '현충일',
  '2028-07-17': '제헌절', '2028-08-15': '광복절', '2028-10-02': '추석', '2028-10-03': '추석·개천절', '2028-10-04': '추석', '2028-10-05': '대체공휴일(개천절)',
  '2028-10-09': '한글날', '2028-12-25': '성탄절',
  '2029-01-01': '신정', '2029-02-12': '설날', '2029-02-13': '설날', '2029-02-14': '설날',
  '2029-03-01': '삼일절', '2029-05-01': '노동절', '2029-05-05': '어린이날', '2029-05-07': '대체공휴일(어린이날)',
  '2029-05-20': '부처님오신날', '2029-05-21': '대체공휴일(부처님오신날)', '2029-06-06': '현충일',
  '2029-07-17': '제헌절', '2029-08-15': '광복절', '2029-09-21': '추석', '2029-09-22': '추석', '2029-09-23': '추석', '2029-09-24': '대체공휴일(추석)',
  '2029-10-03': '개천절', '2029-10-09': '한글날', '2029-12-25': '성탄절',
  '2030-01-01': '신정', '2030-02-02': '설날', '2030-02-03': '설날', '2030-02-04': '설날', '2030-02-05': '대체공휴일(설날)'
};

const RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const toUTC = s => { const m = RE.exec(s); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN; };
const fromUTC = t => new Date(t).toISOString().slice(0, 10);

export function isDate(s) {
  const t = toUTC(String(s || ''));
  return Number.isFinite(t) && fromUTC(t) === s;
}
export const addDays = (s, n) => fromUTC(toUTC(s) + n * 86400000);
/* 학년도: 3~12월은 그해, 1~2월은 전해 */
export function schoolYearOf(date) {
  const y = +String(date).slice(0, 4), m = +String(date).slice(5, 7);
  return m <= 2 ? y - 1 : y;
}
/* 연도 없는 날(달·일)의 해: 학년도 year의 3~12월은 그해, 1~2월은 다음 해 */
export const yearOfMonth = (mon, year) => (+mon <= 2 ? +year + 1 : +year);
export const weekday = s => new Date(toUTC(s)).getUTCDay();

/* ---------- 학사일정 ---------- */
export function listEvents() {
  const v = get(KEY, []);
  return (Array.isArray(v) ? v : [])
    .filter(e => e && isDate(e.date) && typeof e.title === 'string' && typeof e.source === 'string')
    .map(e => ({ date: e.date, title: e.title, source: e.source }));
}
/* 그 출처(예: 'year:<id>', 'event:<id>')의 일정을 통째로 바꿈 */
export function setEvents(source, items) {
  const keep = listEvents().filter(e => e.source !== source);
  const add = (Array.isArray(items) ? items : [])
    .filter(e => e && isDate(e.date)).map(e => ({ date: e.date, title: String(e.title || '').trim() || '일정', source }));
  set(KEY, [...keep, ...add]);
}
export const removeEvents = source => setEvents(source, []);

/* 학교가 문을 닫는 날(재량휴업일·개교기념일·휴업일·휴교): 설정 › 학교 정보에서 그런 이름으로 넣은 날과 학사일정의 그런 이름 일정.
   방학은 아님(방학 중 기초학력 캠프 — 「겨울방학(휴업일)」「학년말 휴업일」처럼 휴업일이라 적은 방학·한 주 넘는 기간도), 「… 계획 제출」 같은 일·공문 기한은 아님.
   기초학력 수업 날을 셀 때 공휴일처럼 건너뜀 → 날짜 Set */
const CLOSED_TITLE = /재량\s*휴업|개교\s*기념일|휴업일|휴교/;
const NOT_CLOSED = /제출|신청|조사|계획|보고|회신|안내|협의|회의|연수|공문|\[/;
export function closedDays() {
  const out = new Set(), sc = get('school', null);
  for (const b of (sc && Array.isArray(sc.breaks) ? sc.breaks : [])) {
    const label = String((b && b.label) || '');
    if (!b || !isDate(b.from) || !isDate(b.to) || b.from > b.to || !CLOSED_TITLE.test(label) || /방학/.test(label) || b.to > addDays(b.from, 6)) continue;
    for (let d = b.from, i = 0; d <= b.to && i < 60; d = addDays(d, 1), i++) out.add(d);
  }
  for (const e of listEvents()) if (e.source !== 'gongmun' && CLOSED_TITLE.test(e.title) && !NOT_CLOSED.test(e.title)) out.add(e.date);
  return out;
}

/* ---------- 겹침과 추천 ---------- */
const DAY = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];

/* 기한만 적은 일정의 출처(공문 기한·할 일, 필수연수 이수 기한) — 그날을 차지하지 않음 */
export const DUE_ONLY = new Set(['gongmun', 'training']);
/* 그날 행사·일정을 잡기 어려운 이유들. 빈 배열이면 괜찮은 날 */
export function dayIssues(date, { breaks = [], events = [], source = null } = {}) {
  if (!isDate(date)) return [];
  const out = [];
  const w = weekday(date);
  if (w === 0 || w === 6) out.push(DAY[w]);
  if (HOLIDAYS[date]) out.push(`공휴일(${HOLIDAYS[date]})`);
  for (const b of breaks || []) if (b && b.from <= date && date <= b.to) { out.push(String(b.label || '').trim() || '방학·재량휴업일'); break; }
  // 공문 제출 기한·할 일(source gongmun)과 필수연수 이수 기한(source training)은 그날을 차지하는 일정이 아니라 겹침으로 세지 않음
  for (const e of events || []) if (e && e.date === date && e.source !== source && !DUE_ONLY.has(e.source)) out.push(`「${e.title}」 일정과 겹쳐요`);
  return out;
}

/* 가까운 가능한 날짜: +1, −1, +2, −2 … 순서로 60일 안에서 찾은 순서대로 n개 */
export function suggestDates(date, ctx = {}, n = 2) {
  if (!isDate(date)) return [];
  const out = [];
  for (let d = 1; d <= 60 && out.length < n; d++) {
    for (const s of [addDays(date, d), addDays(date, -d)]) {
      if (out.length < n && !dayIssues(s, ctx).length) out.push(s);
    }
  }
  return out;
}
