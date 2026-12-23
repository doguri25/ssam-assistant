/* 연수 메뉴 규칙·저장 (스펙 2026-11-18-training-design). 화면 없음 — Node 시험에서도 씀. 화면은 training.js.
   AI를 부르지 않음: 이수증·교직원 명단은 이 컴퓨터 안에서만 읽음(교직원 이름은 AI로 보내지 않음).
   저장(학년도 자료): training:mine(내 필수연수 줄), training:board(연수 현황판 — 담당 선생님의 명단·연수·제출 상태) */
import { get, set } from '../../core/store.js';
import { setEvents, schoolYearOf } from '../../core/calendar.js';
import { maskStaff, looksLikeName } from '../../core/privacy.js';

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const str = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
export const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const num = v => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 1000 ? Math.round(n * 10) / 10 : null; };
/* 손으로 넣은 시간 칸(내 필수연수 「시간」·교내 연수 「연수 시간」): 숫자(「2」「1.5」)에 더해 「2시간」「1시간 30분」「90분」「15차시」도(certHours). 못 읽으면 null */
export const hoursIn = v => num(v) ?? (v == null || typeof v !== 'string' ? null : certHours(v));
export const newId = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(2, '0');
const DAY = d => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : null; };
export const dday = (due, today) => { const a = DAY(due), b = DAY(today); return a == null || b == null ? null : Math.round(a - b); };
export const ddayText = n => (n == null ? '' : n === 0 ? '오늘' : n > 0 ? `D-${n}` : `${-n}일 지남`);
const WD = '일월화수목금토';
export const dotDate = d => (isDate(d) ? `${d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8, 10)}.(${WD[new Date(DAY(d) * 864e5).getUTCDay()]})` : '');

/* 법정 의무연수로 흔히 받는 것(이름만 — 시간·주기는 학교·교육청마다 달라 공문을 보고 넣음) */
export const DEFAULTS = ['성희롱·성폭력 예방교육', '아동학대 예방 및 신고의무자 교육', '장애인식개선 교육', '청렴교육(부패방지)', '개인정보보호 교육', '학교폭력 예방교육',
  '생명존중(자살예방) 교육', '심폐소생술 등 응급처치 교육', '직장 내 괴롭힘 예방교육', '가정폭력 예방교육', '성매매 예방교육'];

/* 연수 이름 열쇠: 띄어쓰기·가운뎃점·괄호 같은 것을 뺀 것(같은 연수인지) */
export const titleKey = t => String(t || '').toLowerCase().replace(/[\s·・‧ㆍ.,()（）[\]［］「」『』<>〈〉_\-–—/]+/g, '');

/* ---------- 내 필수연수 ---------- */
export const STATUS = [['todo', '미이수'], ['done', '이수함'], ['sent', '제출함'], ['ok', '확인 완료'], ['back', '반려']];
const ST = STATUS.map(s => s[0]);
export const statusLabel = s => (STATUS.find(x => x[0] === s) || STATUS[0])[1];
/* 이수한 것(이수함·제출함·확인 완료) */
export const isDone = s => s === 'done' || s === 'sent' || s === 'ok';

export function normItem(v) {
  if (!isObj(v) || !str(v.title, 100)) return null;
  return { id: typeof v.id === 'string' && v.id ? v.id.slice(0, 40) : newId('tm'), title: str(v.title, 100), hours: hoursIn(v.hours), due: isDate(v.due) ? v.due : '',
    where: str(v.where, 60), status: ST.includes(v.status) ? v.status : 'todo', doneDate: isDate(v.doneDate) ? v.doneDate : '', cert: str(v.cert, 120), certNo: codeNorm(v.certNo),
    note: str(v.note, 200), from: str(v.from, 60), at: Number(v.at) || 0 };
}
/* 차례: 미이수·반려(기한 가까운 것 먼저, 기한 없는 것은 뒤) → 이수함 → 제출함 → 확인 완료, 같으면 이름 */
const RANK = { back: 0, todo: 0, done: 1, sent: 2, ok: 3 };
export function sortMine(list) {
  return [...(list || [])].sort((a, b) => (RANK[a.status] - RANK[b.status]) || ((a.due ? 0 : 1) - (b.due ? 0 : 1)) || String(a.due).localeCompare(String(b.due))
    || a.title.localeCompare(b.title, 'ko'));
}
export const listMine = () => { const v = get('training:mine', []); return sortMine((Array.isArray(v) ? v : []).map(normItem).filter(Boolean)); };
/* 저장 + 학사일정의 연수 일정(training)을 다시 맞춤. 저장하지 못하면 false */
export function saveMine(list) {
  const clean = (list || []).map(normItem).filter(Boolean).slice(0, 60);
  if (!set('training:mine', clean)) return false;
  setEvents('training', mineEvents(clean));
  return true;
}
/* 학사일정 일정: 이수하지 않은 연수의 기한(선생님 일 — 학부모 안내에는 넣지 않음) */
export const mineEvents = list => (list || []).filter(x => x && !isDone(x.status) && isDate(x.due)).map(x => ({ date: x.due, title: `[연수] ${x.title} 이수 기한` }));
/* 기본 목록 더하기: 이미 있는 이름(열쇠가 같은 것)은 빼고 → 더한 줄 */
export function withDefaults(list, names = DEFAULTS) {
  const have = new Set((list || []).map(x => titleKey(x.title)));
  const add = names.filter(n => !have.has(titleKey(n))).map(title => normItem({ title, at: Date.now() }));
  return { list: [...(list || []), ...add], added: add.length };
}
export function mineSummary(list, today) {
  const l = list || [];
  const done = l.filter(x => isDone(x.status));
  const late = l.filter(x => !isDone(x.status) && isDate(x.due) && dday(x.due, today) < 0).length;
  return { total: l.length, done: done.length, hours: Math.round(done.reduce((s, x) => s + (x.hours || 0), 0) * 10) / 10, late, back: l.filter(x => x.status === 'back').length };
}

/* ---------- 이수증 읽기(AI 없이) ---------- */
// 연수 이름에서 견주지 않는 낱말(어느 연수에나 붙는 말)
const SKIP = /교육|연수|예방|이수증|수료증|이수|수료|온라인|원격|집합|과정|직무|증명서|확인서|및|등|교직원|교원|대상|필수|법정|의무|실시|안내|pdf|hwpx?|docx|jpe?g|png/g;
// 「직장 내」는 여러 연수에 붙는 말(「직장 내 장애인 인식개선 교육」이 「직장 내 괴롭힘 예방교육」으로 가지 않게)
const words = t => String(t || '').toLowerCase().replace(/직장\s*내/g, ' ').split(/[\s·・‧ㆍ.,()（）[\]［］「」『』<>〈〉_\-–—/]+/).map(w => w.replace(SKIP, '')).filter(w => w.length >= 2);
const grams = w => { const out = []; for (let i = 0; i + 1 < w.length; i++) out.push(w.slice(i, i + 2)); return out; };
/* 연수 이름이 글(파일 이름·이수증 글)과 얼마나 겹치는지: { whole(글에 통째로 든 낱말 수 — 「청렴」), hits(겹친 두 글자 묶음 수), ratio } */
export function courseScore(title, text) {
  const ws = [...new Set(words(title))], g = [...new Set(ws.flatMap(grams))];
  if (!g.length) return { whole: 0, hits: 0, ratio: 0 };
  const k = titleKey(text);
  const hits = g.filter(x => k.includes(x)).length;
  return { whole: ws.filter(w => k.includes(w)).length, hits, ratio: hits / g.length };
}
/* 글에 맞는 연수 하나(낱말이 통째로 들었거나 두 글자 묶음이 절반 넘게 겹치고 — 「정보보안교육」은 「개인정보보호 교육」이 아님, 가장 많이 겹친 것이 하나일 때). 없으면 null. one: 연수가 하나뿐이면 그것 */
export function bestCourse(courses, text, { one = false } = {}) {
  const list = (courses || []).filter(c => c && c.title);
  if (one && list.length === 1) return list[0];
  const sc = list.map(c => ({ c, ...courseScore(c.title, text) })).filter(x => x.whole >= 1 || (x.hits >= 1 && x.ratio >= 0.5))
    .sort((a, b) => b.whole - a.whole || b.hits - a.hits || b.ratio - a.ratio);
  if (!sc.length) return null;
  if (sc.length > 1 && sc[1].whole === sc[0].whole && sc[1].hits === sc[0].hits && sc[1].ratio === sc[0].ratio) return null;
  return sc[0].c;
}
/* 공문·쪽지에서 넣는 연수와 같은 연수(내 필수연수 줄·현황판 연수): 같은 공문에서 넣은 것, 이름 열쇠가 같은 것, 없으면
   아직 공문에 잇지 않은 것 가운데 넣는 이름의 낱말(교육·예방 같은 말을 뺀 것)이 모두 그 이름에 든 것 하나 —
   「청렴교육」 → 「청렴교육(부패방지)」, 「자살예방교육」 → 「생명존중(자살예방) 교육」(기본 목록 이름). 「학교폭력 사안처리 연수」는 「학교폭력 예방교육」이 아님. 없으면 null */
export function sameCourse(list, title, from = '') {
  const l = (list || []).filter(x => x && x.title), k = titleKey(title);
  const hit = l.find(x => (from && x.from === from) || titleKey(x.title) === k);
  if (hit) return hit;
  const ws = [...new Set(words(title))];
  if (!ws.length) return null;
  const cands = l.filter(x => !x.from && ws.every(w => titleKey(x.title).includes(w)));
  return cands.length === 1 ? cands[0] : cands.length ? bestCourse(cands, title) : null;
}
/* 글 속 날짜들(2026. 11. 3. · 2026-11-03 · 2026년 11월 3일 · 2026.11.03) → [{ iso, at }] */
const DATE_RE = /(20\d{2})\s*(?:[.\-/]|년)\s*(\d{1,2})\s*(?:[.\-/]|월)\s*(\d{1,2})\s*(?:일|\.)?/g;
function datesIn(text) {
  const out = [];
  for (const m of String(text || '').matchAll(DATE_RE)) {
    const mo = +m[2], d = +m[3];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) out.push({ iso: `${m[1]}-${pad(mo)}-${pad(d)}`, at: m.index });
  }
  return out;
}
/* 기간 줄의 날짜들: 끝 날에 연도가 없으면(「2026. 3. 2. ~ 3. 20.」「~ 20.」) 앞 날짜의 연도로(월이 더 작으면 다음 해). 시각·시간(「~ 15:30」「~ 3시간」)은 아님 */
const RANGE_RE = new RegExp(`${DATE_RE.source}\\s*(?:[(（][^)）]{1,3}[)）])?(?:\\s*\\d{1,2}\\s*(?::\\s*\\d{2}|시(?:\\s*\\d{1,2}\\s*분)?))?\\s*(?:[~∼〜～–-]|부터)\\s*`
  + '(?:(\\d{1,2})\\s*(?:[.\\-/]|월)\\s*(\\d{1,2})(?:\\s*[.일](?!\\d|간)|(?!\\d|\\s*[.:일시분차학회명%]))|(\\d{1,2})\\s*[.일](?!\\s*\\d|간))', 'g');
function periodDates(line) {
  const out = datesIn(line);
  for (const m of line.matchAll(RANGE_RE)) {
    const mo = +(m[4] || m[2]), d = +(m[5] || m[6]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || (!m[4] && d < +m[3])) continue;
    out.push({ iso: `${+m[1] + (mo < +m[2] ? 1 : 0)}-${pad(mo)}-${pad(d)}`, at: m.index + m[0].length });
  }
  return out.sort((a, b) => a.at - b.at);
}
/* 이수일: 「이수일·수료일·이수 일자·교육 기간·기간」 이름표가 있는 줄의 날짜(기간이면 끝 날), 없으면 글 속 마지막 날짜. 없으면 '' */
export function certDate(text, today = '') {
  const lines = String(text || '').split(/\n/), ok = d => !today || d <= today; // 앞날(교육 기간 끝·발급 예정)은 이수일이 아님
  const pick = re => { for (const l of lines) { if (!re.test(l)) continue; const ds = datesIn(l).map(x => x.iso).filter(ok); if (ds.length) return ds[ds.length - 1]; } return ''; };
  // 1) 「이수일·수료일(자)」 이름표(띄어 쓴 「이 수 일」도), 2) 끝난 기간의 끝 날, 3) 발급·발행·기간 줄을 뺀 글 속 마지막 날짜,
  // 4) 발급·발행 날짜, 5) 끝나지 않은 기간(「2026. 3. 1. ~ 2026. 12. 31.」 같은 1년 학습 기간)의 첫날 — 그 첫날은 이수일보다 나중 말이 없을 때만
  const a = pick(/이\s*수\s*일\s*자?|수\s*료\s*일\s*자?/);
  if (a) return a;
  const PERIOD = /(?:교\s*육|연\s*수|학\s*습)?\s*기\s*간/, ISSUE = /발\s*급|발\s*행/, iso = l => datesIn(l).map(x => x.iso);
  let start = '';
  for (const l of lines) {
    if (!PERIOD.test(l)) continue;
    const ds = periodDates(l).map(x => x.iso);
    if (!ds.length) continue;
    if (ok(ds[ds.length - 1])) return ds[ds.length - 1];
    if (!start) start = ds.find(ok) || '';
  }
  const all = lines.filter(l => !ISSUE.test(l) && !PERIOD.test(l)).flatMap(iso).filter(ok);
  if (all.length) return all[all.length - 1];
  // 발급일만 있으면 그 날(오늘보다는 이수일에 가까움)
  const iss = lines.filter(l => ISSUE.test(l)).flatMap(iso).filter(ok);
  return iss.length ? iss[iss.length - 1] : start;
}
/* 이수 시간: 「n시간」(없으면 「n차시」). 없으면 null */
export function certHours(text) {
  const t = String(text || '');
  const hm = /(\d{1,3})\s*시간\s*(\d{1,2})\s*분/.exec(t);
  if (hm) return num(+hm[1] + +hm[2] / 60);
  const h = /(\d{1,3}(?:\.\d)?)\s*시간/.exec(t);
  if (h) return num(h[1]);
  // 「학습시간: 120분」 — 교육 일시·발급 시각의 「14시 30분」「10시 20분」(바로 앞이 「n시」인 분)은 시간이 아님
  const m = /(?<!\d\s*시\s*)(\d{2,4})\s*분(?![가-힣])/.exec(t);
  if (m) return num(+m[1] / 60);
  const c = /(\d{1,3})\s*차시/.exec(t);
  return c ? num(c[1]) : null;
}
/* ---------- 이수번호(이수증 번호) — 이수증 파일은 보관하지 않고 이 번호만 남김(2026-11-19 선생님 요청) ---------- */
// 「중앙교육연수원-유초중-직무-2026-12345」「충남-특직-2026-001」 꼴: 하이픈으로 이은 마디(띄어 쓴 「충남 - 특직」도), 끝 「호」는 뺌
const SEG = '[가-힣A-Za-z0-9]{1,20}';
const CODE_ANY = new RegExp(`${SEG}(?:\\s*[-–]\\s*${SEG}){1,7}`, 'g');
export const codeNorm = v => String(v == null ? '' : v).replace(/\s*[-–]\s*/g, '-').replace(/^\s*제(?:\s+|(?=\d))/, '').replace(/\s*호\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 60);
// 이름표 없이 글 속에서 찾을 때: 마디 셋 넘게·한글/영문 마디·20xx 연도 마디·끝 마디에 숫자(날짜 2026-11-03·전화번호는 아님)
const strictCode = c => c.split('-').length >= 3 && /[가-힣A-Za-z]/.test(c) && /(?:^|-)20\d{2}(?:-|$)/.test(c) && /\d/.test(c.split('-').pop());
const CODE_LABEL = /(?:이\s*수\s*(?:증\s*)?번\s*호|증\s*서\s*번\s*호|수\s*료\s*(?:증\s*)?번\s*호|발\s*급\s*번\s*호|연\s*수\s*번\s*호)\s*[:：]?\s*(.+)/;
/* 이수증 글 → 이수번호. 1) 「이수번호·증서번호·수료번호·발급번호:」 또는 「제 … 호」 옆, 2) 글 속 「기관-구분-연도-번호」 꼴. 없으면 '' */
export function certCode(text) {
  const t = String(text || '');
  const pick = v => { for (const x of v.matchAll(CODE_ANY)) { const c = codeNorm(x[0]); if (c.includes('-') && /\d/.test(c)) return c; } return ''; };
  const ls = t.split(/\n/);
  // 1) 이름표(이수번호·증서번호…)가 있는 줄을 먼저 — 위쪽의 「(교육부 지정 제2015-3호)」「(제1-2호 과정)」보다
  for (const l of ls) { const m = CODE_LABEL.exec(l), c = m && pick(m[1]); if (c) return c; }
  // 2) 「제 … 호」: 괄호 안·「지정(번호)」 뒤·「과정」 앞은 아님, 「제주-…」처럼 제가 지역 이름 첫 글자인 것은 아님
  for (const l of ls) for (const m of l.matchAll(/(?:^|\s)제(?:\s+|(?=\d))([^호\n()（）]{3,60}?)\s*호(?![가-힣])/g)) {
    if (/지정\s*(?:번\s*호)?\s*$/.test(l.slice(0, m.index + (m[0][0] === '제' ? 0 : 1)))) continue;
    if (/^\s*과정/.test(l.slice(m.index + m[0].length))) continue;
    const c = pick(m[1]); if (c) return c;
  }
  for (const x of t.matchAll(CODE_ANY)) { const c = codeNorm(x[0]); if (strictCode(c)) return c; }
  return '';
}
/* 이수증 한 장 → 어느 줄인지(id, 못 맞추면 null)·이수일·시간·이수번호. name: 파일 이름, text: 읽은 글(사진·스캔은 '') */
export function readCert({ name = '', text = '' } = {}, items = [], today = '') {
  const pick = bestCourse(items, `${name}\n${text}`);
  return { id: pick ? pick.id : null, doneDate: certDate(text, today), hours: certHours(text), code: certCode(text) };
}
/* 이수증을 그 줄에 넣기 → 바뀐 줄 */
export const applyCert = (item, { name, doneDate, hours, code }, today) => ({ ...item, status: item.status === 'sent' || item.status === 'ok' ? item.status : 'done',
  cert: str(name, 120), certNo: codeNorm(code) || item.certNo || '', doneDate: doneDate || item.doneDate || today, hours: item.hours || hours || null, note: item.status === 'back' ? '' : item.note });

/* ---------- 공문에서 ---------- */
/* 연수 공문인지: 제목·요약·할 일·제출 내용에 연수·교육이 있고 이수·수료 말이 있음 */
export function trainingLike(doc) {
  if (!doc) return false;
  const t = [doc.title, doc.name, doc.summary, doc.dueNote, ...(doc.tasks || []).map(x => x && x.text)].filter(Boolean).join(' ');
  return /연수|교육/.test(t) && /이수|수료/.test(t);
}
/* 공문 제목 → 연수 이름: 앞의 [..]·학년도, 뒤의 「(이수) 실시 안내·알림·협조·요청·계획·…에 대한」 같은 꼬리를 뺌 */
export function courseTitle(title) {
  let t = String(title || '').replace(/^\s*(?:\[[^\]]*\]|【[^】]*】|\([^)]*\))\s*/, '').replace(/^\s*20\d{2}\s*(?:학년도|년)?\s*(?:[12]\s*학기)?\s*/, '').trim();
  for (let i = 0; i < 4; i++) {
    const n = t.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s*(?:에\s*대한|관련|건)\s*$/, '')
      .replace(/\s*(?:이수|실시|운영|참여|수강|이수증\s*제출|결과\s*제출|제출)?\s*(?:안내|알림|협조|요청|공문|계획|통보|알림\s*및\s*협조)\s*$/, '').trim();
    if (n === t) break;
    t = n;
  }
  t = t.replace(/^(?:교직원|교원|전\s*교직원)\s+/, '').trim();
  return str(t || title, 100);
}
/* 공문 → 내 필수연수 줄(또는 현황판 연수)의 이름·기한 */
export function fromGongmun(doc) {
  const due = isDate(doc && doc.due) ? doc.due : ((doc && doc.tasks) || []).map(x => x && x.due).filter(isDate).sort()[0] || '';
  return { title: courseTitle((doc && (doc.title || doc.name)) || '연수'), due, from: doc && doc.id ? `gongmun:${doc.id}` : '' };
}

/* ---------- 연수 현황판 ---------- */
export const MARKS = [['', '미제출'], ['sent', '제출'], ['ok', '확인'], ['back', '반려']];
export const markLabel = s => (MARKS.find(x => x[0] === (s || '')) || MARKS[0])[1];
const MK = ['sent', 'ok', 'back'];
/* 칸 누르기: 미제출 → 제출 → 확인 → 미제출(반려는 그 연수 시트에서) */
export const nextMark = s => (s === 'sent' ? 'ok' : s === 'ok' || s === 'back' ? '' : 'sent');
// 이름 뒤 호칭(「김하늘 선생님」)은 뺌
const cleanName = n => str(n, 30).replace(/\s*(?:선생님|선생|교사|님|주무관|실무사)$/, '').trim();

/* 구분(교육청 실적 칸): 교원·직원·공무직. 명단의 부서·직위 글로 짐작(「보건교사·영양교사·사서교사」는 교원, 「교무실무사·돌봄전담사·조리」는 공무직), 모르면 '' */
export const KINDS = ['교원', '직원', '공무직'];
export function guessKind(dept) {
  const d = String(dept || '');
  if (/교사|교감|교장/.test(d)) return '교원';
  if (/공무직|실무사|실무원|조리|돌봄|전담사|배움터|당직|미화|청소|영양사|사서(?!교사)|시설/.test(d)) return '공무직';
  if (/행정|주무관|실장/.test(d)) return '직원';
  if (/담임|학년|교과|전담|부장|수석|보건|상담|교무|연구|특수|기간제|\d\s*-\s*\d|\d\s*반/.test(d)) return '교원';
  // 「생활안전부」「정보과학부」「체육부」 같은 업무 부서
  if (/부$/.test(d) && !/급식|회계|시설|지원/.test(d) && dutyWord(d.replace(/부$/, ''))) return '교원';
  return '';
}
// 저장한 구분(''은 「구분 없음」으로 고른 것)이 있으면 그것, 없으면 짐작
const kindOf = (k, dept) => (KINDS.includes(k) ? k : k === '' ? '' : guessKind(dept));

export function normBoard(v) {
  const o = isObj(v) ? v : {};
  const staff = (Array.isArray(o.staff) ? o.staff : []).filter(isObj).map(s => ({ id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : newId('st'), name: cleanName(s.name), dept: str(s.dept, 30),
    kind: kindOf(s.kind, s.dept) }))
    .filter(s => s.name).slice(0, 300);
  // target: 연수 대상 구분(비면 전 교직원)
  const courses = (Array.isArray(o.courses) ? o.courses : []).filter(isObj).map(c => ({ id: typeof c.id === 'string' && c.id ? c.id.slice(0, 40) : newId('tc'), title: str(c.title, 100),
    due: isDate(c.due) ? c.due : '', from: str(c.from, 60), target: (Array.isArray(c.target) ? c.target : []).filter(k => KINDS.includes(k)),
    // inhouse: 교내 자율연수(직접 여는 연수) — 일시·시각·장소·강사·연수 시간
    inhouse: isObj(c.inhouse) ? { date: isDate(c.inhouse.date) ? c.inhouse.date : '', time: str(c.inhouse.time, 30), place: str(c.inhouse.place, 60), lecturer: str(c.inhouse.lecturer, 60), hours: hoursIn(c.inhouse.hours) } : null
  })).filter(c => c.title).slice(0, 40);
  const sid = new Set(staff.map(s => s.id)), cid = new Set(courses.map(c => c.id)), marks = {};
  for (const [c, row] of Object.entries(isObj(o.marks) ? o.marks : {})) {
    if (!cid.has(c) || !isObj(row)) continue;
    for (const [s, m] of Object.entries(row)) {
      if (!sid.has(s) || !isObj(m) || !MK.includes(m.s)) continue;
      // date·hours: 이수증 글에서 읽은 이수일·시간, code: 이수번호, link: 구글 폼 파일 주소, kept: 이 기기에 파일을 보관함(0.37 앞 — 이제는 보관하지 않음)
      (marks[c] = marks[c] || {})[s] = { s: m.s, file: str(m.file, 120), note: str(m.note, 200), at: Number(m.at) || 0, date: isDate(m.date) ? m.date : '', hours: num(m.hours), code: codeNorm(m.code),
        link: /^https?:\/\//.test(String(m.link || '')) ? String(m.link).slice(0, 300) : '', kept: !!m.kept };
      // fk: 「골라 주세요」에서 이 칸에 골라 넣은 폼 응답의 열쇠 — 파일 주소·이수번호가 없는 응답도 누적 시트를 다시 넣을 때 또 묻지 않게
      const fk = (Array.isArray(m.fk) ? m.fk : []).filter(k => typeof k === 'string' && k).map(k => k.slice(0, 400)).slice(-10);
      if (fk.length) marks[c][s].fk = fk;
    }
  }
  return { staff, courses, marks };
}
/* 그 연수의 대상인지(대상을 고르지 않았으면 모두) */
export const inTarget = (c, s) => !!c && !!s && (!(c.target || []).length || c.target.includes(s.kind));
export const targetStaff = (b, c) => (b.staff || []).filter(s => inTarget(c, s));
export const targetLabel = c => ((c && c.target && c.target.length) ? c.target.join('·') : '전 교직원');
export const getBoard = () => normBoard(get('training:board', null));
export const saveBoard = b => set('training:board', normBoard(b));
export const markOf = (b, cid, sid) => ((b.marks || {})[cid] || {})[sid] || null;
/* 칸 바꾸기(s가 ''면 미제출로) → 새 판 */
export function setMark(b, cid, sid, s, extra = {}) {
  const marks = { ...(b.marks || {}) }, row = { ...(marks[cid] || {}) };
  if (!s) delete row[sid]; else row[sid] = { ...(row[sid] || {}), ...extra, s, at: Date.now() };
  marks[cid] = row;
  return { ...b, marks };
}
/* 구글 폼 응답 한 줄 → 그 칸의 상태·내용: 확인한 칸은 확인 그대로, 이수증에서 읽은 이수일·이수번호·넣어 둔 파일도 그대로(폼 시각은 이수일이 아님). 반려한 칸은 새 응답 날짜로 제출 */
export const formMark = (old, h) => ({ s: old && old.s === 'ok' ? 'ok' : 'sent', file: old && old.kept ? old.file : '구글 폼', link: h.link || '',
  code: h.code || (old && old.code) || '', date: (old && old.s !== 'back' && old.date) || h.date || '', note: '' });
/* 이미 넣은 폼 응답인지(누적 시트를 다시 넣을 때 확인·반려·메모·이수일이 되돌아가지 않게): 같은 파일 주소, 주소가 없으면 같은 이수번호·폼으로 넣은 칸.
   반려한 뒤에 다시 낸 응답(파일 주소 없음)은 새 응답 — 이수번호가 그대로여도. when: 그 응답을 낸 때(formResponses when) */
export function sameForm(old, h, when = 0) {
  if (!old || (old.link || '') !== (h.link || '') || (h.code && old.code !== h.code) || !(h.link || h.code || old.file === '구글 폼')) return false;
  return !(old.s === 'back' && !h.link && when > old.at);
}
/* 연수마다(대상만): 전체·제출·확인·반려·미제출·이수율(제출+확인). only: 이 사람들 가운데서만(구분별) */
export function courseStats(b, cid, only = null) {
  const c = (b.courses || []).find(x => x.id === cid), row = (b.marks || {})[cid] || {};
  const who = targetStaff(b, c || {}).filter(s => !only || only(s)), total = who.length;
  const n = s => who.filter(x => (row[x.id] || {}).s === s).length;
  const sent = n('sent'), ok = n('ok'), back = n('back');
  return { total, sent, ok, back, none: total - sent - ok - back, done: sent + ok, rate: total ? Math.round(((sent + ok) / total) * 100) : 0 };
}
export const missingStaff = (b, cid) => { const c = (b.courses || []).find(x => x.id === cid); return targetStaff(b, c || {}).filter(s => { const m = markOf(b, cid, s.id); return !m || m.s === 'back'; }); };
/* 구분별 실적: [{ kind, total, done, rate }] — 그 연수 대상이 있는 구분만(구분 없는 사람은 「구분 없음」), 끝에 계 */
export function kindRows(b, cid) {
  const c = (b.courses || []).find(x => x.id === cid), who = targetStaff(b, c || {});
  const ks = [...KINDS, ''].filter(k => who.some(s => s.kind === k));
  const rows = ks.map(k => { const st = courseStats(b, cid, s => s.kind === k); return { kind: k || '구분 없음', total: st.total, done: st.done, rate: st.rate }; });
  const all = courseStats(b, cid);
  return [...rows, { kind: '계', total: all.total, done: all.done, rate: all.rate }];
}
/* 교육청 실적 표(한글·엑셀 표에 붙여 넣는 탭 글): 연수 | 구분 | 대상 | 이수 | 미이수 | 이수율 */
export function statsTsv(b, cids = null) {
  const cs = (b.courses || []).filter(c => !cids || cids.includes(c.id));
  const lines = [['연수', '구분', '대상', '이수', '미이수', '이수율'].join('\t')];
  for (const c of cs) for (const r of kindRows(b, c.id)) lines.push([c.title, r.kind, r.total, r.done, r.total - r.done, `${r.rate}%`].join('\t'));
  return lines.join('\n');
}

/* 명단 붙여 넣기: 한 줄에 한 명(「이름 ⇥ 부서」·「이름, 부서」·「이름  부서」), 머리 줄(이름·성명)은 뺌 → [{ name, dept }] */
// 명단 머리 칸(이름·성명·성함·교직원명, 표에서 붙여 넣은 「성 명」「이 름」도) — 붙여넣기·파일·구글 폼 모두 이것 하나로
// 괄호 꼬리(「이름(성명)」「성명(한글)」)와 「교원명·직원명·교직원 이름」도
const STAFF_H = /^(?:이\s*름|성\s*명|성\s*함|(?:교\s*직\s*원|교\s*원|직\s*원)\s*(?:명|이\s*름))(?:\s*[(（][^)）]*[)）])?$/;
// 띄어쓰기로 나눈 줄의 이름 낱말: 성으로 시작하는 2~4자(교감·체육·보건은 아님), 맡은 일·과목 말(전담·국어·연구원…)과 부서·직위 끝말은 아님(김지원·최예원은 이름)
const ROLE_TOK = /^(?:전담|조리|조리원|조리사|도서|정보|진로|국어|연구|연구원|원어민|방과후|수석|교감|담임|유아|기간제|강사|주무|서무|방송|당직|특수|돌봄|보건|영양|상담|사서|행정|교무|교사|교장|부장)$/;
const nameTok = t => looksLikeName(t) && !ROLE_TOK.test(t) && !/(?:부|실|과|반|년|장|사|관|무|교사|선생님?|님|팀|전담|담임)$/.test(t);
// 부서·직위 칸(「교무부」「3학년 1반」「행정실」「교무실무사」「부장」) — 이름 끝 글자로도 흔한 「실」은 학교 방 이름만
const DEPT_CELL = t => { const v = String(t || '').trim(); return ROLE_TOK.test(v) || /^\d+\s*(?:학년|-\s*\d+)/.test(v) || /(?:부|팀|과|센터|학년|반|담임|교사|교감|교장|전담|실무사|실무원|주무관|조리사|조리원|전담사|부장|(?:행정|교무|보건|상담|도서|과학|방송|교장|교감|급식|전산|특수|돌봄)실)$/.test(v); };
// 명단 머리 칸 말(머리 줄 없는 붙여넣기에서 「연번 ⇥ 부서」 줄을 사람으로 넣지 않게)
const DEPT_H = /^(?:부서명?|소속(?:부서|명)?|직위명?|직급명?|직종명?|직책|보직|담당(?:업무|학년|교과)?|교과|업무|학년반?)$/;
const KIND_H = /^(?:구분|직군)$/;
const headKey = c => String(c || '').replace(/\s+/g, '').replace(/[(（][^)）]*[)）]$/, ''); // 「소 속」「담당 업무(2026)」도
const headWord = c => { const k = headKey(c); return DEPT_H.test(k) || KIND_H.test(k) || /^(?:연번|번호|순번?|비고)$/.test(k); };
// 명단 아래 합계 줄(「계 ⇥ 3명」「합계」「총 3명」) — 「계하늘」처럼 성이 계씨인 사람은 아님
const TOTAL = /^(?:계|합\s*계|총\s*계|소\s*계|총\s*원|(?:총\s*)?인원)$/, COUNT = /^(?:(?:계|합\s*계|총\s*계|소\s*계|총\s*원|총|인원)\s*[:：]?\s*)?\d+\s*명$/;
const totalRow = (cells, name) => TOTAL.test(cells.find(x => x && !/^\d+[.)]?$/.test(x)) || '') || TOTAL.test(name) || COUNT.test(name);
/* 줄 앞 번호·글머리표(「1. 」「1) 」「1 김하늘」「- 」) — 「1 학년」의 1은 번호가 아님 */
const noLead = t => String(t == null ? '' : t).trim().replace(/^[-·•*○●▪◦]\s*/, '').replace(/^\d{1,3}(?:\s*[.)]\s*|\s+(?!학년|반(?:\s|$)))/, '');
/* 부서로 쓰는 업무·교과 낱말(「안전」「인성안전」「정보과학」) — 「부」 없이 적은 부서. 「문예」「윤리」 같은 이름도 있어 첫 칸(이름 앞)일 때와 합친 부서 칸을 볼 때만 */
const DUTY = /^(?:안전|생활|인성|인권|윤리|도덕|교육|과정|기획|평가|연구|교무|정보|과학|수학|국어|영어|사회|음악|미술|체육|실과|예술|문예|독서|도서|진로|방송|홍보|장학|복지|환경|생태|보건|급식|건강|상담|특수|돌봄|늘봄|방과후|창체|창의|체험|자치|학생|학부모|학교|학폭|폭력|예방|지도|청소년|유치원|통합|교과|다문화|문화|동아리|스포츠|시설|회계|행정|지원|운영|업무|민주|시민|기초|학력|디지털)+$/;
const dutyWord = t => DUTY.test(String(t || '').replace(/[\s·ㆍ,/&]+/g, ''));
/* 합친(병합된) 부서 칸 채우기: 엑셀·한글에서 합친 칸은 첫 줄에만 글이 오고 아래 줄은 빈칸이라 위 부서를 이어 적음 → 채운 수. idx: 사람이 있는 줄 번호, at: 부서 칸, kind: 구분(교원·직원) 칸, after: 부서 칸이 이름 뒤.
   정말 부서가 없는 사람과 헷갈리지 않게 — 부서 말이 저마다 한 번씩만 나오고(합치지 않은 표는 줄마다 되풀이됨), 빈칸이 부서 수의 절반을 넘고, 맨 끝 부서 뒤에만 몰려 있지 않을 때만(학년마다 한 줄 + 끝에 부서 없는 분). 직위(부장·교사)는 합치지 않음.
   부서 줄이 모두 부장이고 빈 줄이 교사면(직위 칸) 빈칸이 하나뿐이어도 합친 칸. 어느 쪽인지 모르는 빈칸은 비워 두고 ask에 { i(줄), above(위 부서) } — 화면이 물음(training.js staffSheet). 「이름 ⇥ 부서」 끝에 이름만 적은 분은 묻지 않음.
   교장·교감·행정실장 줄은 비워 두고 거기서 끊음. sure: 칸이 빠진 채 붙은 줄(합친 칸이 확실) */
const CHIEF = /(?:교장|교감|원장|원감|실장)$/, POST = /(?:교사|부장|강사|교감|교장|담임|실무사|실무원|주무관|전담사|조리사|조리원|실장|기간제|수석)$/;
function fillMerged(rs, idx, at, { kind = false, after = false, sure = new Set(), ask = [] } = {}) {
  const v = i => String(rs[i][at] || '').trim(), chief = i => !kind && !v(i) && rs[i].some(c => CHIEF.test(String(c || '').trim()));
  const live = idx.filter(i => !chief(i)), vals = live.map(v).filter(Boolean), blank = live.length - vals.length, last = live.reduce((a, i, k) => (v(i) ? k : a), -1);
  const word = t => kind || ((dutyWord(t) || DEPT_CELL(t)) && !POST.test(t) && !/\d\s*-\s*\d|반$/.test(t));
  const once = blank && vals.length && v(live[0]) && new Set(vals).size === vals.length && vals.every(word), mid = live.slice(0, last).some(i => !v(i));
  const post = once && mid && rs[live[0]].some((_, c) => c !== at && live.every(i => (v(i) ? /부장$/ : /^(?:교사|부원|계원)$/).test(String(rs[i][c] || '').trim())));
  const guess = post || (once && blank * 2 >= vals.length && (vals.length === 1 ? !after : mid));
  if (!once && !sure.size) return 0;
  let cur = '', n = 0;
  for (const i of idx) {
    if (v(i)) cur = v(i);
    else if (chief(i)) cur = '';
    else if (cur && (guess || sure.has(i))) { rs[i][at] = cur; n++; }
    else if (cur && once && !kind && vals.length > 1 && (mid || !after)) ask.push({ i, above: cur });
  }
  return n;
}
/* 이름 칸 글의 사람 이름들 */
const namesIn = cell => { const ps = people(cell), p = person(cell); return ps.length ? ps.map(x => x.name) : isName(p.name) ? [p.name] : []; };
/* 물을 줄(fillMerged ask) → note.unsure [{ name, above, dept(직위만 적힌 칸) }]: 다른 칸에 부서가 있는 사람(업무 칸이 빈 것)은 뺌 */
function askDept(note, asks, list) {
  for (const { name, above } of asks) {
    const p = list.find(x => x.name === name && String(x.dept || '').split(' ').every(t => !t || POST.test(t)));
    if (p && !(note.unsure || []).some(u => u.name === name)) (note.unsure = note.unsure || []).push({ name, above, dept: p.dept || '' });
  }
}
/* 부서·직위 말이 아닌 이름 모양(「김진실」처럼 끝 글자가 「실」인 이름도) */
const isName = n => looksLikeName(n) && !ROLE_TOK.test(n) && !DEPT_CELL(n);
/* 이름 칸 하나 → { name, dept }: 「김하늘(교무부)」의 괄호는 부서로(한자 이름은 버림), 같은 이름을 가르는 「(1)」「(A)」「(큰)」은 이름에 그대로 */
function person(cell) {
  const t = noLead(cell), m = /^([가-힣]{2,5})\s*[(（]\s*([^()（）]+?)\s*[)）]$/.exec(t), n = m && cleanName(m[1]);
  if (m && isName(n)) { if (/^[\u4e00-\u9fff\s]+$/.test(m[2])) return { name: n, dept: '' }; if (/[가-힣]{2}|\d\s*-\s*\d/.test(m[2])) return { name: n, dept: str(m[2], 30) }; }
  return { name: cleanName(t), dept: '' };
}
/* 한 칸에 적은 여러 사람(「김하늘, 이바다」·칸 안 줄바꿈·「김하늘 이바다」) → 사람마다, 여럿이 아니면 [] (「김 하늘」「제갈 공명」은 한 사람) */
function people(cell) {
  const t = String(cell == null ? '' : cell).split(/[\n,，·ㆍ、/]+/).map(x => x.trim()).filter(Boolean);
  if (t.length > 1) { const ps = t.map(person); return ps.every(p => isName(p.name)) ? ps : []; }
  const w = noLead(cell).split(/\s+/);
  return w.length > 1 && w.every(x => x.length > 2 && nameTok(x)) ? w.map(name => ({ name, dept: '' })) : [];
}
const withDept = (dept, p) => ({ name: p.name, dept: str([dept, p.dept && !String(dept).includes(p.dept) ? p.dept : ''].filter(Boolean).join(' '), 30) });
// 엑셀에서 칸 안 줄바꿈은 「"김하늘⏎이바다"」로 복사됨 → 한 칸(쉼표)으로
const flatCells = t => String(t || '').replace(/(^|[\t\n])"((?:[^"]|"")*)"(?=\t|\r?\n|$)/g, (_, a, c) => a + c.replace(/""/g, '"').split(/\r?\n/).map(x => x.trim()).filter(Boolean).join(', '));
export function parseStaff(src, note = {}) {
  // 머리 줄(「연번 ⇥ 부서 ⇥ 성명」)이 있는 엑셀 붙여넣기는 칸 이름대로(성명 칸이 첫 칸이 아니어도)
  const text = flatCells(src), rows = text.split(/\r?\n/).filter(l => l.trim()).map(l => l.split('\t'));
  if (rows.some(r => r.length > 1 && r.some(c => STAFF_H.test(c.trim())))) return staffFromRows(rows, note);
  return parseStaffLines(text, note);
}
/* 머리 줄 없이 붙여 넣은 표에서 부서 칸이 합쳐진 줄(「교무부 ⇥ 김하늘 / ⇥ 이바다」) 채우기: 빈칸이 있는 칸마다 봄 */
function fillLines(text, note) {
  const rs = String(text || '').split(/\r?\n/).map(l => l.split('\t'));
  const idx = rs.map((r, i) => (r.length > 1 && r.some(c => isName(person(c).name) || people(c).length) ? i : -1)).filter(i => i >= 0);
  const w = Math.min(...idx.map(i => rs[i].length));
  const ask = [];
  for (let at = 0; idx.length > 1 && at < w; at++) if (idx.some(i => !rs[i][at].trim())) note.filled = (note.filled || 0) + fillMerged(rs, idx, at, { after: idx.some(i => isName(person(rs[i][0]).name)), ask });
  return { text: rs.map(r => r.join('\t')).join('\n'), asks: ask.flatMap(({ i, above }) => rs[i].flatMap(namesIn).map(name => ({ name, above }))) };
}
/* 머리 칸 없는 줄 읽기(staffFromRows가 머리 줄을 못 찾을 때도 — parseStaff를 다시 부르지 않음) */
function parseStaffLines(text, note = {}) {
  const out = [], lines = fillLines(text, note);
  for (const raw of lines.text.split('\n')) {
    let l = noLead(raw); // 「1. 한가람」「1 한가람」의 번호
    if (!l) continue;
    // 「교무부: 김하늘, 이바다」(부서 앞), 「김하늘: 교무부」(이름 앞)
    const cm = /^([^:：\t,]{1,20}?)\s*[:：]\s*(.+)$/.exec(l);
    if (cm) {
      const one = person(cm[2]), ps = people(cm[2]), list = ps.length ? ps : isName(one.name) ? [one] : [];
      if (list.length) { list.forEach(p => out.push(withDept(STAFF_H.test(cm[1]) || headWord(cm[1]) ? '' : cm[1], p))); continue; }
      if (isName(cleanName(cm[1]))) l = `${cm[1]}\t${cm[2]}`;
    }
    let cells = (l.includes('\t') ? l.split('\t') : l.includes(',') ? l.split(',') : l.split(/\s{2,}/)).map(c => c.trim()).filter(Boolean);
    if (!cells.length || cells.some(c => STAFF_H.test(c))) continue;
    // 띄어쓰기 하나로만 나눈 줄(「김하늘 교무부 부장」「김하늘 이바다 한가람」): 모두 이름 모양이면 여러 사람, 아니면 첫 낱말이 이름·나머지는 부서
    if (cells.length === 1 && /\s/.test(cells[0]) && /[가-힣]/.test(cells[0])) {
      const toks = cells[0].split(/\s+/);
      const duty = dutyWord(toks[0]) && toks.slice(1).every(t => nameTok(t) && !dutyWord(t)); // 「안전 김하늘」 — 안전은 부서
      if (toks.length >= 2 && toks.every(nameTok) && !duty) { toks.forEach(n => out.push({ name: cleanName(n), dept: '' })); continue; }
      // 「1학년 1반 이바다」「교무부 부장 김하늘」「행정실장 한가람」: 첫 낱말이 이름이 아니면 이름 모양 낱말이 이름, 나머지는 부서(이름이 여럿이면 줄 끝에 이어질 때만)
      const at = toks.map((t, i) => (nameTok(t) && !DEPT_CELL(t) && !(duty && !i) ? i : -1)).filter(i => i >= 0);
      if ((duty || DEPT_CELL(toks[0]) || !looksLikeName(toks[0])) && at.length && at[0] > 0 && (at.length === 1 || at[0] === toks.length - at.length)) {
        const dept = toks.filter((_, i) => !at.includes(i)).join(' ');
        at.forEach(i => out.push({ name: cleanName(toks[i]), dept: str(dept, 30) })); continue;
      }
      if (/^[가-힣]{2,5}$/.test(toks[0])) cells = [toks[0], toks.slice(1).join(' ')];
    }
    // 번호 칸(「1」「1.」)은 건너뜀
    const c = cells.filter(x => !/^\d+[.)]?$/.test(x));
    // 머리 말뿐인 줄(「연번 ⇥ 부서 ⇥ 직위」「학년 ⇥ 1반 ⇥ 2반」)은 사람이 아님
    if (c.length && c.every(x => headWord(x) || (c.length > 1 && DEPT_CELL(x) && !(x.length === 3 && looksLikeName(x))))) continue;
    // 이름만 늘어놓은 줄(「김하늘, 이바다, 한가람」)·「1학년 ⇥ 김하늘 ⇥ 이바다」(학년 줄 × 반 칸): 사람마다. 두 칸은 「이름, 부서」와 헷갈리지 않게 둘 다 분명한 이름일 때만
    // 첫 칸이 업무·교과 낱말이고 뒤에 이름이 있으면 그 칸은 부서(「안전 ⇥ 김하늘」「유치원 ⇥ 김하늘 ⇥ 이바다」) — 쉼표로 셋 넘게 늘어놓은 이름은 아님
    const duty = c.length > 1 && dutyWord(c[0]) && (c.length === 2 || l.includes('\t')) && c.slice(1).some(x => (isName(person(x).name) && !dutyWord(x)) || people(x).length);
    const row = c.map(person), names = ps => ps.length > 1 && ps.every(p => isName(p.name)) && ps.filter(p => p.name.length > 2).length > 1;
    if (names(row) && !duty && (c.length > 2 || (row.every(p => nameTok(p.name)) && /^..[^원소처계체]$/.test(row[1].name)))) { row.forEach(p => out.push(p)); continue; }
    if (c.length > 2 && (duty || (!isName(row[0].name) && DEPT_CELL(c[0]))) && names(row.slice(1))) { row.slice(1).forEach(p => out.push(withDept(c[0], p))); continue; }
    // 「부서 ⇥ 이름」「연번 ⇥ 부서 ⇥ 직위 ⇥ 성명」 차례(학교 명단 엑셀을 머리 줄 없이 복사): 첫 칸이 부서·직위 말이고 다른 칸이 이름 모양이면 그 칸이 이름
    let ni = 0;
    // (이름 칸은 부서·직위 말이 아닌 이름 모양 — 「김진실」처럼 끝 글자가 「실」인 이름도)
    if (duty || (!nameTok(cleanName(c[0] || '')) && DEPT_CELL(c[0] || ''))) { const j = c.findIndex((x, i) => i > 0 && (isName(person(x).name) || people(x).length)); if (j > 0) ni = j; }
    const p = person(c[ni] || ''), dept = c.filter((_, i) => i !== ni).join(' ');
    if (totalRow(c, p.name)) continue;
    for (const x of (people(c[ni]).length ? people(c[ni]) : [p])) if (x.name && /[가-힣A-Za-z]/.test(x.name)) out.push(withDept(dept, x));
  }
  askDept(note, lines.asks, out);
  return out;
}
/* 머리 줄이 되풀이되는 단(「연번 ⇥ 부서 ⇥ 성명 ⇥ 연번 ⇥ 부서 ⇥ 성명」) → 단마다 칸 번호 [[0,1,2],[3,4,5]]. 단 밖 칸(왼쪽 「부서」 하나에 성명 여럿)은 단마다 함께 봄.
   되풀이가 아니면(「성명(한글) ⇥ 성명(한자)」) 한 단 — 첫 이름 칸만 */
function staffCols(h, ni) {
  const k = h.map(c => c.replace(/\s+/g, '')), all = h.map((_, i) => i), at = i => k[i] || '';
  const w = k.indexOf(k[ni], ni + 1) - ni;
  if (w <= 0) return [all];
  let s = ni;
  while (s > 0 && s - 1 > ni - w && at(s - 1) === at(s - 1 + w)) s--;
  const rest = all.slice(Math.max(0, ni - w + 1), s + w).filter(i => i !== ni && at(i));
  if (rest.length && !rest.some(i => i >= s && at(i) === at(i + w))) return [all];
  let n = 1;
  while (at(ni + n * w) === at(ni)) n++;
  const out = all.filter(i => i < s || i >= s + n * w);
  return Array.from({ length: n }, (_, b) => [...out.filter(i => i < s), ...all.slice(s + b * w, s + (b + 1) * w), ...out.filter(i => i >= s)]);
}
// 여러 사람에 걸쳐 합치는 칸(부서·소속·학년·교과) — 직위·직급은 사람마다 달라 합치지 않음
const MERGE_H = /^(?:부서명?|소속(?:부서|명)?|직종명?|담당(?:학년|교과)|교과|학년)$/;
/* 엑셀에서 실제로 합친 칸(core/sheet.js merges: [첫 줄, 첫 칸, 끝 줄, 끝 칸])을 아래 줄에도 — 이름 칸·머리 글은 그대로 */
export function spreadMerges(rows, merges) {
  const out = (rows || []).map(r => (r || []).slice()), cell = (r, c) => String((out[r] || [])[c] == null ? '' : out[r][c]).trim();
  for (const [r0, c0, r1] of merges || []) {
    const v = cell(r0, c0);
    let h = r0;
    while (h >= 0 && !(out[h] || []).some(c => STAFF_H.test(String(c == null ? '' : c).trim()))) h--;
    if (!v || r1 <= r0 || STAFF_H.test(v) || headWord(v) || (h >= 0 ? STAFF_H.test(cell(h, c0)) : isName(v) && !dutyWord(v))) continue;
    for (let r = r0 + 1; r <= r1 && r < out.length; r++) if (out[r].length && !cell(r, c0)) { while (out[r].length < c0) out[r].push(''); out[r][c0] = v; }
  }
  return out;
}
/* 명단 파일(엑셀·CSV) 표 → [{ name, dept }]: 「이름·성명」 열, 「부서·소속·직위·직급·담당·교과」 열. 머리 줄이 없으면 첫 열.
   머리 줄이 다시 나오면(쪽마다 되풀이·교원 표 아래 직원 표) 그 아래는 그 머리 줄의 자리대로 */
export function staffFromRows(rows, note = {}) {
  const rs = (rows || []).map(r => (r || []).map(c => String(c == null ? '' : c).trim()));
  const hi = rs.findIndex(r => r.some(c => STAFF_H.test(c)));
  if (hi < 0) return parseStaffLines(rs.map(r => r.join('\t')).join('\n'), note);
  const next = rs.findIndex((r, i) => i > hi && r.some(c => STAFF_H.test(c)));
  if (next > 0) return [...staffFromRows(rs.slice(0, next), note), ...staffFromRows(rs.slice(next), note)];
  const h = rs[hi];
  // 구분 칸: 교원·교사 → 교원, 직원·행정직·일반직 → 직원, 공무직·교육공무직 → 공무직
  const kindCell = v => (/공무직/.test(v) ? '공무직' : /교원|교사|교감|교장/.test(v) ? '교원' : /직원|행정|일반직|지방공무원/.test(v) ? '직원' : '');
  return staffCols(h, h.findIndex(c => STAFF_H.test(c))).flatMap(cols => {
    const ni = cols.find(i => STAFF_H.test(h[i])), dis = cols.filter(i => DEPT_H.test(headKey(h[i]))), ki = cols.find(i => KIND_H.test(headKey(h[i])));
    const body = rs.slice(hi + 1), mis = dis.filter(i => MERGE_H.test(headKey(h[i]))), sure = new Set();
    // 합친 칸이 아예 빠져 칸 수가 모자란 줄(「부서 ⇥ 성명 / 교무부 ⇥ 김하늘 / 이바다」): 부서 칸 자리를 비워 맞춤
    if (mis.length && mis[0] < ni) body.forEach((r, i) => {
      if (isName(person(r[ni]).name) || people(r[ni]).length) return;
      for (let lack = 1; lack <= h.length - r.length; lack++) {
        const x = [...r.slice(0, mis[0]), ...Array(lack).fill(''), ...r.slice(mis[0])];
        // (한 칸뿐인 두 글자 줄 「이상」은 사람이 아님)
        if (isName(person(x[ni]).name) && (r.length > 1 || r[0].length > 2)) { r.splice(0, r.length, ...x); sure.add(i); return; }
      }
    });
    const idx = body.map((r, i) => (r[ni] && !totalRow(cols.map(c => r[c]), person(r[ni]).name) ? i : -1)).filter(i => i >= 0);
    const ask = [];
    let filled = 0;
    for (const i of mis) filled = Math.max(filled, fillMerged(body, idx, i, { after: i > ni, sure, ask }));
    if (ki >= 0) fillMerged(body, idx, ki, { kind: true, after: ki > ni, sure });
    note.filled = (note.filled || 0) + filled;
    const list = body.flatMap(r => {
      const dept = str(dis.map(i => r[i] || '').filter(Boolean).join(' '), 30), k = ki >= 0 ? kindCell(r[ki] || '') : '';
      const p = person(r[ni]), ps = people(r[ni]);
      return totalRow(cols.map(i => r[i]), p.name) ? [] : (ps.length ? ps : [p]).map(x => ({ ...withDept(dept, x), ...(k ? { kind: k } : {}) }));
    }).filter(s => s.name && /[가-힣A-Za-z]/.test(s.name));
    askDept(note, ask.flatMap(({ i, above }) => namesIn(body[i][ni]).map(name => ({ name, above }))), list);
    return list;
  });
}
/* 명단 더하기: 같은 이름·부서는 한 번, 있던 명단에 그 이름이 부서 없이 한 명뿐이면 부서를 채움(둘로 늘지 않게) → { staff, added, filled } */
export function mergeStaff(staff, list) {
  const have = new Set((staff || []).map(s => s.name + '|' + s.dept)), out = [...(staff || [])];
  let added = 0, filled = 0;
  for (const s of list || []) {
    const k = s.name + '|' + (s.dept || '');
    if (!s.name || have.has(k)) continue;
    have.add(k);
    const same = (staff || []).filter(x => x.name === s.name), i = s.dept && same.length === 1 && !same[0].dept ? out.indexOf(same[0]) : -1;
    if (i >= 0) { out[i] = { ...same[0], dept: s.dept, kind: same[0].kind || (KINDS.includes(s.kind) ? s.kind : guessKind(s.dept)) }; filled++; continue; }
    out.push({ id: newId('st'), name: s.name, dept: s.dept || '', kind: KINDS.includes(s.kind) ? s.kind : guessKind(s.dept) }); added++;
  }
  return { staff: out, added, filled };
}

/* 명단 한 사람의 부서 고치기: 구분은 부서로 짐작한 그대로였으면 새 부서로 다시 짐작(직접 고른 구분은 그대로) → 새 명단 */
export const setDept = (staff, id, dept) => (staff || []).map(s => { const d = str(dept, 30); return s.id === id && d !== s.dept ? { ...s, dept: d, kind: s.kind === guessKind(s.dept) ? guessKind(d) : s.kind } : s; });

/* 이수증 파일 하나 → 누구(sid)·어느 연수(cid). 이름은 파일 이름에서 먼저, 없으면 글에서(띄어 쓴 「김 하늘」도). 둘 이상이면 못 맞춤(null) */
export function matchFile({ name = '', text = '' } = {}, b) {
  const staff = (b && b.staff) || [];
  const who = src => {
    const k = String(src || '').replace(/\s+/g, '');
    // 더 긴 이름 안에 든 이름(「김하늘」 안의 「하늘」 같은 것)은 빼고
    const hit = staff.filter(s => s.name && k.includes(s.name.replace(/\s+/g, '')));
    const longest = hit.filter(s => !hit.some(o => o !== s && o.name.length > s.name.length && o.name.includes(s.name)));
    const names = [...new Set(longest.map(s => s.name))];
    return names.length === 1 ? longest : names.length ? 'many' : [];
  };
  let w = who(name.replace(/\.[a-z0-9]+$/i, ''));
  if (Array.isArray(w) && !w.length && text) w = who(text);
  // 같은 이름이 둘(부서가 다름)이면 부서 이름이 파일·글에 있는 쪽
  if (Array.isArray(w) && w.length > 1) { const d = w.filter(s => s.dept && `${name} ${text}`.includes(s.dept)); w = d.length === 1 ? d : 'many'; }
  const course = bestCourse((b && b.courses) || [], `${name}\n${text}`, { one: true });
  return { sid: Array.isArray(w) && w.length === 1 ? w[0].id : null, cid: course ? course.id : null, many: w === 'many' };
}

/* 칸 글(명단표·결과 보고 명단): 대상 아님·미제출·반려(사유)·제출/확인(이수일) */
const mdot = d => (isDate(d) ? `${+d.slice(5, 7)}. ${+d.slice(8, 10)}.` : '');
export function cellText(b, c, s, { report = false } = {}) {
  if (!inTarget(c, s)) return report ? '대상 아님' : '—';
  const m = markOf(b, c.id, s.id);
  if (!m) return report ? '미이수' : '';
  if (m.s === 'back') return `반려${m.note ? `(${m.note})` : ''}`;
  const lab = report ? '이수' : markLabel(m.s);
  return `${m.date ? `${lab}(${mdot(m.date)})` : lab}${m.code ? ` ${m.code}` : ''}`;
}
/* 엑셀(CSV): 이름, 구분, 부서, 연수…, 맨 아래 이수율, 그 아래 구분별 실적 */
const csvCell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function boardCsv(b) {
  const head = ['이름', '구분', '부서', ...b.courses.map(c => c.title + (c.due ? `(기한 ${c.due})` : ''))];
  const rows = b.staff.map(s => [s.name, s.kind, s.dept, ...b.courses.map(c => cellText(b, c, s))]);
  const rate = ['이수율', '', '', ...b.courses.map(c => `${courseStats(b, c.id).rate}%`)];
  const kinds = statsTsv(b).split('\n').map(l => l.split('\t'));
  return '\uFEFF' + [head, ...rows, rate, [], ['[구분별 실적]'], ...kinds].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/* ---------- 수합: 구글 폼 응답·묶음·결과 보고 ---------- */
const NAME_H = STAFF_H;
/* 폼 이수번호 칸 → 이수번호. 번호를 못 읽으면 칸 글(숫자가 있을 때만) — 「없음」「모름」「-」 같은 답은 '' (필수 칸이라 번호 없는 분이 적기 쉬움) */
const formCode = v => { const c = certCode(v) || codeNorm(v); return /\d/.test(c) ? c : ''; };
/* 구글 폼 날짜(「2026. 11. 2 오후 3:15:00」「2026/11/02 15:15:00」「2026-11-02」, 영어식 「11/2/2026 14:03:22」 — dmy면 일/월) → ISO, 아니면 '' */
const EN_DATE = /(?<!\d)(\d{1,2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(20\d{2})(?!\d)/;
function formDate(v, dmy = false) {
  const t = String(v || ''), m = /(20\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})/.exec(t), e = m ? null : EN_DATE.exec(t);
  const [y, mo, d] = m ? [m[1], +m[2], +m[3]] : e ? [e[3], +e[dmy ? 2 : 1], +e[dmy ? 1 : 2]] : [];
  return y && mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(mo)}-${pad(d)}` : '';
}
/* 영어식 날짜가 일/월 차례인지 파일 전체로: 13 넘는 수가 있는 자리가 일 → 시각 차례대로인 쪽 → 이번 학년도 안이고 아직 오지 않은 날이 적은 쪽 → 응답이 더 모여 있는 쪽 → 월/일 */
function dayFirst(list) {
  const ms = list.map(v => EN_DATE.exec(String(v || ''))).filter(Boolean);
  if (!ms.length) return false;
  if (ms.some(m => +m[2] > 12)) return false;
  if (ms.some(m => +m[1] > 12)) return true;
  const n = new Date(), now = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`, first = `${schoolYearOf(now)}-03-01`;
  const score = dmy => {
    const ds = ms.map(m => formDate(m[0], dmy)), t = ds.map(d => Date.parse(d));
    return [ds.some((d, i) => i && d < ds[i - 1]) ? 1 : 0, ds.filter(d => d > now || d < first).length, Math.max(...t) - Math.min(...t)];
  };
  const a = score(false), b = score(true), i = a.findIndex((x, k) => x !== b[k]);
  return i >= 0 && b[i] < a[i];
}
/* 폼에 낸 때(ms) — 시각이 없으면 그날 0시, 날짜가 없으면 0. 오전·오후(AM·PM)는 시각 앞에도 뒤에도(「3:15:00 오후 GMT+9」) */
function formWhen(v, dmy = false) {
  const d = formDate(v, dmy), m = /(오전|오후|[AP]\.?M)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(오전|오후|[AP]\.?M)?/i.exec(String(v || ''));
  if (!d) return 0;
  const ap = m ? String(m[1] || m[5] || '').toUpperCase() : '', hh = m ? (ap ? (+m[2] % 12) + (/오후|P/.test(ap) ? 12 : 0) : +m[2]) : 0;
  return new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), hh, m ? +m[3] : 0, m ? +(m[4] || 0) : 0).getTime();
}
/* 연수 칸에서 여러 개 고른 연수(체크박스 「청렴교육, 학교폭력 예방교육」): 이름이 통째로 든 연수 모두 — 긴 이름부터 찾아 지워 그 안에 든 짧은 이름은 세지 않음 */
function coursesIn(courses, text) {
  let k = titleKey(text);
  return [...courses].sort((a, b) => titleKey(b.title).length - titleKey(a.title).length).filter(c => {
    const t = titleKey(c.title), i = t.length > 1 ? k.indexOf(t) : -1;
    if (i >= 0) k = `${k.slice(0, i)}|${k.slice(i + t.length)}`;
    return i >= 0;
  });
}
/* 지난 학년도 응답을 가르는 날: 그해 2월 1일(2월 말 새 학년도 준비 기간에 낸 것은 올해 것으로 봄). 그날이 아직 오지 않았으면(1월에 새 학년도를 먼저 시작함) '' */
export const formSince = (year, today) => (today >= `${year}-02-01` ? `${year}-02-01` : '');
/* 설문 응답 표 → { hits: [{ sid, cid, link, date, code, codeLost(연수가 여럿이라 이수번호를 비움) }], miss: [{ name, course, link, date, sid }], when: 응답 → 낸 때 }. cid: 연수 열이 없을 때의 연수(고른 것) */
/* since(formSince)를 주면 그 앞에 낸 응답은 뺌(old: 뺀 응답 수) — 같은 구글 폼을 해마다 쓰는 학교의 누적 응답 시트에서 작년 응답이 올해 「제출」로 들어가지 않게 */
export function formResponses(rows, b, { cid = '', since = '' } = {}) {
  const rs = (rows || []).map(r => (r || []).map(c => String(c == null ? '' : c).trim()));
  const hi = rs.findIndex(r => r.some(c => NAME_H.test(c)));
  if (hi < 0) return { hits: [], miss: [], noName: true };
  const h = rs[hi], col = re => h.findIndex(c => re.test(c));
  const ni = col(NAME_H), di = col(/^(부서|소속|직위|학년)/), ti = col(/타임스탬프|timestamp|제출\s*(일|시)|날짜/i);
  // 이수번호 칸(「이수번호」「이수증 번호」「증서번호」) — 이수증 파일 대신 받는 칸
  // 이름표가 분명한 칸 먼저 — 앞에 「휴대폰 번호」「나이스 개인번호」「번호(연번)」 칸이 있어도 그 값을 이수번호로 넣지 않게
  let ki = col(/(?:이\s*수|수\s*료|증\s*서|발\s*급|연\s*수)\s*(?:증\s*)?번\s*호/);
  if (ki < 0) ki = h.findIndex(c => /번\s*호/.test(c) && !/전화|휴대|핸드폰|연락|개인|사번|교번|학번|연번|^번\s*호$/.test(c));
  const ci = h.findIndex((c, i) => i !== ni && i !== ki && /연수|교육|과정/.test(c) && !/파일|이수증|업로드|첨부|번\s*호/.test(c));
  let fi = h.findIndex((c, i) => i !== ki && /파일|이수증|업로드|첨부/.test(c));
  if (fi < 0) fi = h.findIndex((_, i) => rs.slice(hi + 1).some(r => /^https?:\/\//.test(r[i] || '')));
  const hits = [], miss = [], when = new Map(), dmy = ti >= 0 && dayFirst(rs.slice(hi + 1).map(r => r[ti]));
  let old = 0;
  for (const r of rs.slice(hi + 1)) {
    const name = cleanName(r[ni] || '');
    if (!name) continue;
    const key = name.replace(/\s+/g, '');
    let who = b.staff.filter(s => s.name.replace(/\s+/g, '') === key);
    if (who.length > 1 && di >= 0) who = who.filter(s => s.dept && (r[di] || '').includes(s.dept));
    const course = ci >= 0 ? bestCourse(b.courses, r[ci] || '', { one: true }) : b.courses.find(c => c.id === cid) || (b.courses.length === 1 ? b.courses[0] : null);
    const link = ((fi >= 0 ? r[fi] : '') || '').split(/[,\s]+/).find(x => /^https?:\/\//.test(x)) || '';
    const date = ti >= 0 ? formDate(r[ti], dmy) : '', code = ki >= 0 && !/^\s*0\d{1,2}\s*-?\s*\d{3,4}\s*-?\s*\d{4}\s*$/.test(r[ki] || '') ? formCode(r[ki] || '') : '';
    if (since && date && date < since) { old++; continue; }
    const hit = h => { hits.push(h); when.set(h, ti >= 0 ? formWhen(r[ti], dmy) : 0); };
    const many = ci >= 0 ? coursesIn(b.courses, r[ci]) : [];
    if (many.length > 1) {
      // 이수번호는 하나뿐이라 어느 연수 것인지 모름 — 같은 번호를 모두에 넣지 않고 비움
      for (const c of many) if (who.length === 1) hit({ sid: who[0].id, cid: c.id, link, date, code: '', codeLost: !!code }); else miss.push({ name, course: c.id, link, date, code: '', codeLost: !!code, sid: '' });
      continue;
    }
    if (who.length === 1 && course) hit({ sid: who[0].id, cid: course.id, link, date, code });
    else miss.push({ name, course: course ? course.id : '', link, date, code, sid: who.length === 1 ? who[0].id : '' });
  }
  return { hits, miss, when, old, courseCol: ci >= 0 };
}
/* 못 맞춘 응답(formResponses miss)을 「골라 주세요」 줄(pend)에 넣기 → 새 pend. 누적 응답 시트를 다시 넣어도 같은 응답이 또 쌓이지 않게:
   이미 줄에 있는 응답은 그대로(고르던 사람·연수도), 전에 골라 넣은 응답(그 연수 칸에 같은 파일 주소, 그 이수번호로 낸 응답 수만큼 칸이 있음, 또는 칸에 적어 둔 그 응답의 열쇠 fk)은 뺌. b: 맞춘 응답을 넣은 뒤의 현황판 */
export function formPend(pend, { hits = [], miss = [] } = {}, b) {
  const cidsOf = m => (m.course ? [m.course] : (b.courses || []).map(c => c.id)), nameOf = sid => ((b.staff || []).find(s => s.id === sid) || {}).name;
  const key = m => [String(m.name || '').replace(/\s+/g, ''), m.course || '', m.link || '', m.code || '', m.date || ''].join('|');
  // 그사이 명단에 넣어 이제 맞춘 응답은 줄에서 뺌
  const now = new Set(hits.map(h => key({ ...h, name: nameOf(h.sid), course: h.cid }))), out = (pend || []).filter(p => !(p.form && now.has(p.key))), used = new Set();
  // 열쇠마다 골라 넣은 수(같은 이름 두 분이 같은 날 낸 응답은 넣은 수만큼만 뺌)
  const put = {};
  for (const row of Object.values(b.marks || {})) for (const x of Object.values(row)) for (const k of x.fk || []) put[k] = (put[k] || 0) + 1;
  for (const m of miss) {
    const cids = cidsOf(m), cells = cids.flatMap(c => Object.values((b.marks || {})[c] || {}));
    const sent = [...hits.map(h => ({ c: h.cid, code: h.code })), ...miss.map(x => ({ c: x.course, code: x.code }))].filter(x => x.code === m.code && (!x.c || cids.includes(x.c))).length;
    if (m.link ? cells.some(x => x.link === m.link) : m.code && cells.filter(x => x.code === m.code).length >= sent) continue;
    if (put[key(m)] > 0) { put[key(m)]--; continue; }
    const at = out.findIndex((p, i) => p.form && p.key === key(m) && !used.has(i));
    if (at >= 0) { used.add(at); continue; }
    used.add(out.push({ name: m.name, sid: m.sid, cid: m.course, link: m.link, date: m.date, code: m.code, form: true, key: key(m) }) - 1);
  }
  return out;
}
/* 파일 이름에 못 쓰는 글자 빼기 */
const safe = t => String(t || '').replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '이름 없음';
/* 이 기기 보관 열쇠(학년도마다) */
export const fileKey = (year, cid, sid) => `${year}|${cid}|${sid}`;
/* 묶음 안 파일 이름: 연수명/연수명_이름(부서).확장자 */
export function bundleName(c, s, file) {
  const ext = (/\.([a-z0-9]{1,5})$/i.exec(String(file || '')) || [, 'pdf'])[1].toLowerCase();
  return `${safe(c.title)}/${safe(c.title)}_${safe(s.name)}${s.dept ? `(${safe(s.dept)})` : ''}.${ext}`;
}
/* 묶음(ZIP) 항목: files Map(fileKey → { name, bytes }) → [{ name, data }] + 「이수 현황.csv」(파일 없는 제출은 「종이·링크」) */
export function bundleEntries(b, files, { year, cids = null } = {}) {
  const out = [], used = new Set();
  const cs = b.courses.filter(c => !cids || cids.includes(c.id));
  const rows = [['연수', '이름', '구분', '부서', '상태', '이수일', '이수번호', '파일']];
  for (const c of cs) for (const s of targetStaff(b, c)) {
    const m = markOf(b, c.id, s.id);
    if (!m || m.s === 'back') { rows.push([c.title, s.name, s.kind, s.dept, m ? '반려' : '미제출', '', '', '']); continue; }
    const f = files && files.get(fileKey(year, c.id, s.id));
    let name = '';
    if (f && f.bytes) {
      name = bundleName(c, s, f.name);
      for (let i = 2; used.has(name); i++) name = name.replace(/(?: \(\d+\))?(\.[a-z0-9]+)$/i, ` (${i})$1`);
      used.add(name); out.push({ name, data: f.bytes });
    }
    rows.push([c.title, s.name, s.kind, s.dept, markLabel(m.s), m.date || '', m.code || '', name ? name.split('/').pop() : m.link ? `링크 ${m.link}` : m.code ? '' : '종이·링크']);
  }
  out.push({ name: '이수 현황.csv', data: '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n' });
  return out;
}
/* 사람별 미제출(개별 안내): 고른 연수 가운데 그 사람이 아직 내지 않은(반려 포함) 연수 → [{ s, courses }] */
export function missingByPerson(b, cids = null) {
  const cs = b.courses.filter(c => !cids || cids.includes(c.id));
  return b.staff.map(s => ({ s, courses: cs.filter(c => inTarget(c, s) && (() => { const m = markOf(b, c.id, s.id); return !m || m.s === 'back'; })()) })).filter(x => x.courses.length);
}
/* 개별 안내 글(이 컴퓨터 안에서 복사만): 「김하늘 선생님: 성희롱·성폭력 예방교육(11. 27.까지), 학교폭력 예방교육(반려 — 흐림)」 */
export function personalText(b, cids = null) {
  return missingByPerson(b, cids).map(({ s, courses }) => `${s.name} 선생님${s.dept ? `(${s.dept})` : ''}: ${courses.map(c => {
    const m = markOf(b, c.id, s.id);
    return `${c.title}${m && m.s === 'back' ? `(반려${m.note ? ` — ${m.note}` : ''})` : c.due ? `(${mdot(c.due)}까지)` : ''}`;
  }).join(', ')}`).join('\n');
}
/* 구글 폼 만들기 안내(현황판 연수 이름 그대로 — 응답을 넣을 때 맞추기 쉽게) */
export function formGuide(b, year) {
  const cs = b.courses.map(c => c.title);
  return [`[이수증 제출 구글 폼 만들기]`, `1. 구글 폼 새로 만들기 — 제목 예) ${year}학년도 법정의무교육 이수증 제출`, '2. 질문',
    '  - 성명 (단답형, 필수) ← 쌤비서가 이 칸으로 명단과 맞춰요',
    '  - 부서 (단답형) ← 같은 이름이 있을 때 가려요',
    ...(cs.length > 1 ? [`  - 연수 (객관식, 필수): ${cs.join(' / ')}`] : []),
    '  - 이수번호 (단답형, 필수) 예) 중앙교육연수원-유초중-직무-2026-… / 충남-특직-2026-… ← 이수증 맨 위·아래의 번호',
    '3. 응답 탭 › 스프레드시트에 연결 › 파일 › 다운로드 › CSV(또는 엑셀) → 연수 현황판 [구글 폼 응답 넣기]',
    '   (이수증 파일은 받지 않아요 — 이수번호만 남겨 백업 파일에 같이 들어가요)'].join('\n');
}
/* ---------- 교내 자율연수(스펙 2026-11-19-yearend-design §2) ---------- */
/* 안내 쪽지(AI 없이): 「[연수 안내] ○○」 일시·장소·대상·강사 */
export function inhouseNotice(c) {
  const h = c.inhouse || {};
  return [`[연수 안내] ${c.title}`, '', '안녕하세요 선생님.', `교내 자율연수 「${c.title}」을 다음과 같이 안내드립니다.`, '',
    ...(h.date ? [`□ 일시: ${dotDate(h.date)}${h.time ? ` ${h.time}` : ''}`] : []), ...(h.place ? [`□ 장소: ${h.place}`] : []),
    `□ 대상: ${targetLabel(c)}`, ...(h.lecturer ? [`□ 강사: ${h.lecturer}`] : []), ...(h.hours ? [`□ 연수 시간: ${h.hours}시간`] : []),
    '', '많은 참석 부탁드립니다.', '', '감사합니다.'].join('\n');
}
/* 출석 서명부(한글·워드·PDF): 연번·부서·이름·서명 — 대상 교직원 */
export function signSheetDoc(b, cid, { school = '' } = {}) {
  const c = b.courses.find(x => x.id === cid), h = (c && c.inhouse) || {};
  const head = [h.date ? `일시: ${dotDate(h.date)}${h.time ? ` ${h.time}` : ''}` : '', h.place ? `장소: ${h.place}` : '', h.lecturer ? `강사: ${h.lecturer}` : ''].filter(Boolean).join('   ');
  return { title: `${c.title} 출석 서명부`, blocks: [...(school ? [{ type: 'c', text: school }] : []), ...(head ? [{ type: 'p', text: head }] : []),
    { type: 'table', head: true, widths: [0.6, 1.6, 1.6, 2.2], rows: [['연번', '부서', '이름', '서명'], ...targetStaff(b, c).map((s, i) => [String(i + 1), s.dept, s.name, ''])] }] };
}
/* [모두 참석으로]: 대상 모두 「확인」(이수일 = 연수 날, 시간 = 연수 시간), 반려·확인은 그대로 → 새 판 */
export function allPresent(b, cid) {
  const c = b.courses.find(x => x.id === cid);
  if (!c) return b;
  let out = b;
  for (const s of targetStaff(b, c)) { const m = markOf(out, cid, s.id); if (!m || m.s === 'sent') out = setMark(out, cid, s.id, 'ok', { date: (c.inhouse && c.inhouse.date) || (m && m.date) || '', hours: (c.inhouse && c.inhouse.hours) || (m && m.hours) || null }); }
  return out;
}
/* 교내 연수 운영 결과 보고(내부결재 본문 + 붙임 출석 표). summary: 선생님이 적은 주요 내용 */
export function inhouseReportDoc(b, cid, { summary = '', year, school = '' } = {}) {
  const c = b.courses.find(x => x.id === cid), h = (c && c.inhouse) || {}, st = courseStats(b, cid);
  const P = text => ({ type: 'p', text }), miss = missingStaff(b, cid).length;
  const lines = String(summary || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  return { title: `${year}학년도 교내 자율연수(${c.title}) 운영 결과 보고`, blocks: [
    P(`1. ${school ? `${school} ` : ''}교내 자율연수 「${c.title}」 운영 결과를 다음과 같이 보고합니다.`),
    P(`  가. 일시: ${h.date ? `${dotDate(h.date)}${h.time ? ` ${h.time}` : ''}` : ''}`), P(`  나. 장소: ${h.place || ''}`), P(`  다. 강사: ${h.lecturer || ''}`),
    P(`  라. 대상·참석: ${targetLabel(c)} ${st.total}명 중 ${st.done}명 참석(${st.rate}%)${h.hours ? ` · 연수 시간 ${h.hours}시간` : ''}`),
    P('  마. 주요 내용'), ...(lines.length ? lines.map(l => P(`    - ${l.replace(/^[-·•]\s*/, '')}`)) : [P('    - ')]),
    P(`  바. 불참: ${miss ? `${miss}명 — 개별 안내 후 이수하도록 함` : '없음'}`),
    P('붙임  출석부 1부.  끝.'),
    { type: 'break' }, { type: 'h', text: '붙임. 출석부' },
    { type: 'table', head: true, rows: [['연번', '부서', '이름', '참석'], ...targetStaff(b, c).map((s, i) => [String(i + 1), s.dept, s.name, cellText(b, c, s, { report: true }).replace(/^이수/, '참석').replace(/^미이수$/, '불참')])] }] };
}

/* AI로 가는 글(쪽지 작성에 넘김)에서 사람 이름 가리기: 넘긴 이름(강사·명단)은 ○○○, 「강사:」 줄, 직함 앞뒤 이름(maskStaff) */
/* 강사 칸(「새싹대학교 교수 탁보결」「탁보결 외 1명」)의 이름 모양 낱말 — 칸 전체와 함께 가림(연수 제목 속 「탁보결 교수 초청」도). 직함·소속 말은 뺌 */
const LECT_TITLE = /^(?:교수|부교수|경위|경감|경사|경장|순경|박사|강사|장학사|장학관|연구사|연구관|변호사|소장|센터장|팀장|원장|관장|대표|회장|이사|위원|위원장|명예교수)$/;
export const lecturerNames = l => { const s = String(l || '').trim(); return s ? [s, ...s.split(/[\s,，·、()（）\[\]［］/]+/).map(t => t.replace(/(?:님|씨|외)$/, '')).filter(t => looksLikeName(t) && !LECT_TITLE.test(t))] : []; };
export function maskForAI(text, names = []) {
  let t = String(text || '');
  for (const n of [...new Set((names || []).map(x => String(x || '').trim()).filter(x => x.length >= 2))].sort((a, b) => b.length - a.length)) t = t.split(n).join('○○○');
  t = t.replace(/^(□\s*강사\s*[:：]).*$/m, '$1 ○○○');
  return maskStaff(t).text;
}
/* ---------- 현황판 공유(내보내기·가져오기 — 이수증 파일은 빼고) ---------- */
export const BOARD_FILE = 'training-board';
export const exportBoard = (b, year) => JSON.stringify({ app: 'ssam', kind: BOARD_FILE, version: 1, year, at: new Date().toISOString(), board: normBoard(b) }, null, 1);
/* 파일 글 → 현황판(아니면 null). 보관 표시(kept)는 그 기기 파일이라 뺌 */
export function parseBoardFile(text) {
  let v;
  try { v = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); } catch (e) { return null; }
  if (!isObj(v) || v.kind !== BOARD_FILE || !isObj(v.board)) return null;
  const b = normBoard(v.board);
  for (const row of Object.values(b.marks)) for (const m of Object.values(row)) m.kept = false;
  return b;
}
/* 파일 글 → 내보낸 학년도(숫자, 없으면 0) — 다른 학년도 현황판을 가져올 때 물으려고 */
export function boardFileYear(text) {
  try { const v = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); const y = isObj(v) ? Number(v.year) : 0; return Number.isInteger(y) && y > 2000 && y < 2100 ? y : 0; } catch (e) { return 0; }
}
const RANK_MARK = { back: 1, sent: 2, ok: 3 };
/* 합치기: 같은 이름·부서는 한 사람(한쪽에만 부서가 있고 그 이름이 양쪽에 한 명씩이면 그 사람 — 부서를 채움, mergeStaff처럼), 같은 연수 이름은 한 연수, 칸은 더 나아간 상태(확인 > 제출 > 반려) */
export function mergeBoards(a, b) {
  const out = normBoard(a), sMap = new Map(), cMap = new Map();
  const one = (list, name) => { const l = list.filter(x => x.name === name); return l.length === 1 ? l[0] : null; }, mine = out.staff.slice();
  for (const s of b.staff) {
    let hit = out.staff.find(x => x.name === s.name && x.dept === s.dept);
    if (!hit && one(b.staff, s.name)) {
      const x = one(mine, s.name);
      if (x && (!x.dept || !s.dept)) { hit = x; if (!x.dept) { x.dept = s.dept; x.kind = x.kind || s.kind; } }
    }
    if (hit) sMap.set(s.id, hit.id); else { const id = out.staff.some(x => x.id === s.id) ? newId('st') : s.id; out.staff.push({ ...s, id }); sMap.set(s.id, id); }
  }
  for (const c of b.courses) {
    const hit = out.courses.find(x => titleKey(x.title) === titleKey(c.title));
    if (hit) { cMap.set(c.id, hit.id); if (!hit.due && c.due) hit.due = c.due; if (!hit.inhouse && c.inhouse) hit.inhouse = c.inhouse; }
    else { const id = out.courses.some(x => x.id === c.id) ? newId('tc') : c.id; out.courses.push({ ...c, id }); cMap.set(c.id, id); }
  }
  for (const [cid, row] of Object.entries(b.marks)) for (const [sid, m] of Object.entries(row)) {
    const c2 = cMap.get(cid), s2 = sMap.get(sid);
    if (!c2 || !s2) continue;
    const old = markOf(out, c2, s2);
    // 반려가 끼면 나중에 바꾼 쪽(at) — 반려하기 전에 내보낸 파일을 합쳐도 반려가 「제출」로 되돌아가지 않게. 그 밖에는 더 나아간 상태로
    const take = !old || (m.s === 'back' || old.s === 'back' ? (m.at || 0) > (old.at || 0) : RANK_MARK[m.s] > RANK_MARK[old.s]);
    // 고른 쪽에 없는 이수번호·이수일·시간은 다른 쪽 것으로 채움(이수증 파일을 보관하지 않으니 번호가 증거) — 반려 칸은 그대로
    const fill = (w, o) => (w.s === 'back' || !o || o.s === 'back' ? w : { ...w, code: w.code || o.code || '', date: w.date || o.date || '', hours: w.hours || o.hours || null });
    const fk = [...((old && old.fk) || []), ...(m.fk || []).filter(k => !((old && old.fk) || []).includes(k))];
    if (take) (out.marks[c2] = out.marks[c2] || {})[s2] = { ...fill(m, old), kept: old ? old.kept : false, fk };
    else out.marks[c2][s2] = { ...fill(old, m), fk };
  }
  return normBoard(out);
}
/* 공문 → 결과 보고 「관련」 줄: 「발신 문서번호(2026. 11. 2.) 「제목」」 */
export function relatedOf(doc) {
  if (!doc) return '';
  const date = isDate(doc.date) ? `${doc.date.slice(0, 4)}. ${+doc.date.slice(5, 7)}. ${+doc.date.slice(8, 10)}.` : '';
  return [doc.from, doc.no ? `${doc.no}${date ? `(${date})` : ''}` : date ? `(${date})` : '', doc.title ? `「${doc.title}」` : ''].filter(Boolean).join(' ');
}
/* 결과 보고 기본 제목 */
export const reportTitle = (b, cids, year) => {
  const cs = b.courses.filter(c => cids.includes(c.id));
  return `${year}학년도 ${cs.length === 1 ? cs[0].title : `${(cs[0] || {}).title || '연수'} 등 법정의무교육`} 이수 결과 보고`;
};
/* 내부결재 결과 보고 문서 { title, blocks }(한글·워드·PDF 내보내기). 사람 이름이 든 문서라 AI로 보내지 않음 */
export function reportDoc(b, { cids, title = '', related = '', year, school = '' } = {}) {
  const cs = b.courses.filter(c => cids.includes(c.id));
  const who = b.staff.filter(s => cs.some(c => inTarget(c, s)));
  // 구분 없는 사람도 셈(구분별 표·실적 표의 「구분 없음」 줄과 같이 — 합이 대상 수와 맞게)
  const count = list => [...KINDS, ''].map(k => [k || '구분 없음', list.filter(s => s.kind === k).length]).filter(([, n]) => n);
  const kinds = count(who), blocks = [], P = text => blocks.push({ type: 'p', text });
  let n = 1;
  if (related) P(`${n++}. 관련: ${related}`);
  P(`${n}. ${related ? '위 호와 관련하여 ' : ''}${school ? `${school} ` : '본교 '}교직원의 ${cs.length === 1 ? cs[0].title : '법정의무교육'} 이수 결과를 다음과 같이 보고합니다.`);
  P(`  가. 연수명: ${cs.map(c => c.title).join(', ')}`);
  P(`  나. 대상: ${cs.length === 1 && cs[0].target.length ? cs[0].target.join('·') : '교직원'} ${who.length}명${kinds.length > 1 ? `(${kinds.map(([k, x]) => `${k} ${x}명`).join(', ')})` : ''}`);
  P('  다. 이수 현황');
  blocks.push({ type: 'table', head: true, rows: [['연수', '대상', '이수', '미이수', '이수율'], ...cs.map(c => { const st = courseStats(b, c.id); return [c.title, `${st.total}명`, `${st.done}명`, `${st.total - st.done}명`, `${st.rate}%`]; })] });
  const multi = cs.some(c => kindRows(b, c.id).length > 2);
  if (multi) {
    P('  라. 구분별 이수 현황');
    blocks.push({ type: 'table', head: true, rows: [['연수', '구분', '대상', '이수', '이수율'], ...cs.flatMap(c => kindRows(b, c.id).map(r => [c.title, r.kind, `${r.total}명`, `${r.done}명`, `${r.rate}%`]))] });
  }
  const left = cs.map(c => [c, missingStaff(b, c.id).length]).filter(([, x]) => x);
  P(`  ${multi ? '마' : '라'}. 미이수: ${left.length ? `${left.map(([c, x]) => (cs.length > 1 ? `${c.title} ${x}명` : `${x}명`)).join(', ')} — 개별 안내 후 이수하도록 함` : '없음'}`);
  // 붙임 2(이수증)는 이 기기에 보관한 이수증이 있을 때만(이제는 이수번호만 받아 명단 표에 적음)
  const certs = cs.reduce((t, c) => t + targetStaff(b, c).filter(s => { const m = markOf(b, c.id, s.id); return m && m.kept && m.s !== 'back'; }).length, 0);
  P(`붙임  1. 연수별 이수 현황 명단 1부.${certs ? '' : '  끝.'}`);
  if (certs) P(`      2. 이수증 ${certs}부.  끝.`);
  blocks.push({ type: 'break' }, { type: 'h', text: '붙임 1. 연수별 이수 현황 명단' },
    { type: 'table', head: true, rows: [['연번', '이름', '구분', '부서', ...cs.map(c => c.title)], ...who.map((s, i) => [String(i + 1), s.name, s.kind, s.dept, ...cs.map(c => cellText(b, c, s, { report: true }))])] });
  return { title: title || reportTitle(b, cids, year), blocks };
}
/* 독려 쪽지 글(이름 없음, AI 없이) */
export function nudgeText(course) {
  const t = course.title;
  return [`[제출 안내] ${t} 이수증 제출 안내`, '', '안녕하세요 선생님.', `${t} 이수증 제출을 다시 한번 안내드립니다.`, '',
    ...(course.due ? [`□ 기한: ${dotDate(course.due)}까지`] : []),
    '□ 제출: 이수 후 이수증(PDF)을 보내 주세요.', '', '아직 이수증을 내지 않으신 선생님께서는 기한 안에 이수해 주시기 바랍니다.', '', '감사합니다.'].join('\n');
}

/* ---------- 다른 메뉴로 ---------- */
/* 「오늘 할 일」 줄(briefing): 미이수 연수 기한이 지났거나 14일 안, 현황판 연수 기한이 7일 안(지난 것은 30일까지)이고 미제출이 있으면 */
export function briefLines({ mine = [], board = null, today } = {}) {
  const out = [];
  for (const x of mine) {
    if (isDone(x.status) || !isDate(x.due)) continue;
    const n = dday(x.due, today);
    if (n == null || n > 14 || n < -60) continue;
    out.push({ n, text: `필수연수 「${x.title}」 ${x.status === 'back' ? '다시 이수(반려)' : '이수'}`, when: ddayText(n), hot: n <= 3, route: { to: 'training', tab: 'mine' } });
  }
  for (const c of (board && board.courses) || []) {
    if (!isDate(c.due) || !board.staff.length) continue;
    const n = dday(c.due, today), st = courseStats(board, c.id), left = st.none + st.back;
    if (n == null || n > 7 || n < -30 || !left) continue;
    out.push({ n, text: `연수 현황 「${c.title}」 미제출 ${left}명`, when: ddayText(n), hot: n <= 1, route: { to: 'training', tab: 'board' } });
  }
  return out.sort((a, b) => a.n - b.n).map(({ n, ...x }) => x);
}
/* 인수인계서 줄: 연수마다 이름·기한·이수율(사람 이름 없음) */
export const handoverRows = b => ((b && b.courses) || []).map(c => { const s = courseStats(b, c.id); return [c.title, c.due || '', `${s.sent + s.ok}/${s.total}명(${s.rate}%)`]; });
/* 「쌤」 채팅 답(AI 없이): 남은 필수연수 */
export function chatAnswer(mine, today) {
  const left = (mine || []).filter(x => !isDone(x.status));
  if (!(mine || []).length) return '연수 › 내 필수연수에 아직 연수가 없어요. [기본 목록 넣기]나 공문 처리의 [내 필수연수에 넣기]로 넣어 보세요.';
  if (!left.length) return `올해 필수연수 ${mine.length}개를 모두 이수했어요.`;
  const near = sortMine(left).find(x => isDate(x.due));
  return `아직 이수하지 않은 필수연수가 ${left.length}개예요${near ? ` — 가장 가까운 기한은 「${near.title}」 ${dotDate(near.due)}(${ddayText(dday(near.due, today))})` : ''}.`;
}
/* 새 학년도로 넘길 것: 내 필수연수·현황판 연수는 이름만(기한·상태는 새로), 현황판 명단은 그대로.
   since(새 학년도 3월 1일)를 주면 아직 이수하지 않은 내 필수연수의 그날부터의 기한은 그대로(2월에 받은 공문의 3월 기한 — 끝내지 않은 공문·회의 할 일처럼) */
export function carry(mineRaw, boardRaw, since = '') {
  const out = {};
  const mine = (Array.isArray(mineRaw) ? mineRaw : []).map(normItem).filter(Boolean);
  const keep = x => !!since && isDate(x.due) && x.due >= since && !isDone(x.status);
  if (mine.length) out['training:mine'] = mine.map(x => ({ id: x.id, title: x.title, where: x.where, status: 'todo', ...(keep(x) ? { due: x.due, hours: x.hours, from: x.from } : {}) }));
  const b = normBoard(boardRaw);
  // 새 학년도에 끝나는 현황판 연수(2월에 벌써 걷기 시작한 3월 기한·3월 교내 연수)는 기한·교내 연수 정보와 받은 것까지 그대로. 보관한 파일은 지난 학년도 것이라 kept는 끔
  const next = c => !!since && (c.due >= since || (c.inhouse && c.inhouse.date >= since));
  const row = c => Object.fromEntries(Object.entries(b.marks[c.id] || {}).map(([k, m]) => [k, { ...m, kept: false }]));
  if (b.staff.length || b.courses.length) out['training:board'] = { staff: b.staff, courses: b.courses.map(c => (next(c) ? c : { id: c.id, title: c.title, target: c.target })),
    marks: Object.fromEntries(b.courses.filter(c => next(c) && b.marks[c.id]).map(c => [c.id, row(c)])) };
  return out;
}
