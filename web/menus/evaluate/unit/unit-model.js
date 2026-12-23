/* 단원평가 저장·통계 (스펙 2.3·4). 학년도마다 따로인 ssam:unit:* 키에 둠 */
import * as store from '../../../core/store.js';
import { getSchool } from '../../../core/settings.js';
import { termOf as dayTerm } from '../activity/activity-read.js';
import { keyTotal } from './unit-key.js';
import { studentTotal } from './unit-grade.js';
import { unitAccuracy } from '../grade-accuracy.js';

const LIST = 'unit:list', T = id => 'unit:t:' + id, SET = 'unit:set', PY = s => 'unit:pyeongeo:' + s;
export const LEVEL_NAME = { top: '최상', high: '상', mid: '중', low: '하' };
const CUTS = { top: 95, high: 80, mid: 60 };
const r1 = x => Math.round(x * 10) / 10;
const mean = a => (a.length ? r1(a.reduce((s, x) => s + x, 0) / a.length) : null);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const graded = test => ((test && test.students) || []).filter(s => !s.skip && s.status === 'done');
const domainsOf = it => String(it.domain || '').split('·').filter(Boolean);
/* 평가 내용이 없는 문항(정답을 한 줄로 늘어놓은 정답·해설지 등)의 이름: 한 평가 안에서는 「3번 문항」,
   여러 평가를 모을 때(contentKey)는 평가 이름을 붙여 다른 평가의 문항과 뭉치지 않게 */
export const itemName = it => String((it && it.content) || '').trim() || `${it.no}번 문항`;
export const contentKey = (t, it) => String((it && it.content) || '').trim() || `${makeTitle(t.meta)} ${it.no}번`;

export function makeTitle(m = {}) {
  const parts = [m.grade ? `${m.grade}학년` : '', m.subject || '', m.unitNo ? `${m.unitNo}단원` : '', m.unitName || '', m.round ? `(${m.round}회)` : ''].filter(Boolean);
  return (parts.join(' ') || '단원평가') + (m.sample ? ' (예시)' : '');
}

export function newTest({ meta = {}, key = {}, paper = {} } = {}) {
  return {
    id: newId(),
    meta: { subject: '', grade: null, term: null, unitNo: null, unitName: '', round: null, date: today(), ...meta },
    key: { domains: [], items: [], ...key }, paper: { text: '', ...paper },
    students: [], done: false, createdAt: Date.now()
  };
}

function summary(t) {
  const g = graded(t);
  return {
    id: t.id, title: makeTitle(t.meta), subject: t.meta.subject || '', grade: t.meta.grade, term: t.meta.term, unitNo: t.meta.unitNo, round: t.meta.round,
    date: t.meta.date || '', total: keyTotal(t.key.items), n: g.length, avg: mean(g.map(s => studentTotal(t, s).pct)), done: !!t.done, at: t.createdAt || 0, sample: !!t.meta.sample,
    acc: unitAccuracy(t), savedAt: Date.now() + Math.random() // acc: AI 채점 정확도(목록·누적에 씀, 이 기능 전 요약엔 없음)
  };
}
/* 저장할 때 긴 글을 자름 (한 평가 약 50KB) */
function trimmed(t) {
  return {
    ...t, paper: { ...t.paper, text: String(t.paper.text || '').slice(0, 12000) },
    students: t.students.map(s => ({
      ...s, items: Object.fromEntries(Object.entries(s.items || {}).map(([k, c]) => [k, { ...c, read: String(c.read || '').slice(0, 120), why: String(c.why || '').slice(0, 80) }]))
    }))
  };
}

export function listTests() {
  const l = store.get(LIST, []);
  return (Array.isArray(l) ? l : []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || (b.at - a.at));
}
export const getTest = id => store.get(T(id), null);
/* 여러 평가를 읽어 통계에 씀: 저장 뒤 바뀌지 않은 평가는 다시 풀지 않음 (읽기 전용으로만 쓸 것) */
const parsed = new Map();
export function loadTests(summaries) {
  return summaries.map(s => {
    const c = parsed.get(s.id);
    if (c && c.savedAt === s.savedAt && s.savedAt) return c.test;
    const test = getTest(s.id);
    if (test) parsed.set(s.id, { savedAt: s.savedAt, test }); else parsed.delete(s.id);
    return test;
  }).filter(Boolean);
}
export function saveTest(test) {
  if (!store.set(T(test.id), trimmed(test))) return false;
  const l = store.get(LIST, []).filter(x => x.id !== test.id);
  return store.set(LIST, [...l, summary(test)]);
}
export function removeTest(id) {
  store.remove(T(id));
  store.set(LIST, store.get(LIST, []).filter(x => x.id !== id));
}

export const getSet = () => ({ pagesPer: 2, mask: [], maskAll: false, maskOn: true, ...(store.get(SET, {}) || {}) });
export const saveSet = s => store.set(SET, s);
export function getPyeongeo(subject) {
  const v = store.get(PY(subject), null) || {};
  // off: 뺀 평가 id (나중에 마친 같은 교과 평가는 들어감)
  return { students: {}, ...v, off: Array.isArray(v.off) ? v.off : [], cuts: { ...CUTS, ...(v.cuts || {}) } };
}
export const savePyeongeo = (subject, v) => store.set(PY(subject), v);

/* 마친 평가의 학생 번호가 바뀌면(결석 번호를 뒤늦게 적음·번호를 고침) 번호로 저장한 그 교과 평어도 답안을 따라 옮김 —
   글이 예전 번호에 남아 뒤 학생들의 평어가 한 칸씩 밀리던 것. pairs: [[앞 번호, 새 번호]].
   → 'moved' 옮김 | 'check' 다른 평가와 함께 쓴 글이거나 옮길 자리에 글이 있어 그대로 둠(선생님이 확인) | '' 옮길 글 없음 */
export function movePyeongeo(test, pairs) {
  const sub = test && test.done && test.meta ? test.meta.subject : '', moved = pairs.filter(([a, b]) => a !== b);
  if (!sub || !moved.length) return '';
  const py = getPyeongeo(sub), has = no => { const v = py.students[no]; return !!v && (!!String(v.text || '').trim() || !!v.manual); };
  if (py.off.includes(test.id) || !moved.some(([a]) => has(a))) return '';
  const from = new Set(moved.map(([a]) => a));
  if (listTests().some(s => s.done && s.id !== test.id && s.subject === sub && !py.off.includes(s.id) && (!s.sample || test.meta.sample)) || moved.some(([a, b]) => has(a) && has(b) && !from.has(b))) return 'check';
  const students = { ...py.students };
  for (const a of from) delete students[a];
  for (const [a, b] of moved) if (py.students[a]) students[b] = py.students[a];
  return savePyeongeo(sub, { ...py, students }) ? 'moved' : 'check';
}

/* 1번부터(또는 start부터) 예외 번호를 건너뛰며 n개 */
export function numbersFor(n, except = [], start = 1) {
  const ex = new Set(except.map(Number)), out = [];
  for (let no = Math.max(1, start | 0); out.length < n; no++) if (!ex.has(no)) out.push(no);
  return out;
}
/* 결석 번호 글(「5, 12」)에서 1~99 번호 */
export const parseNos = text => [...new Set((String(text || '').match(/\d+/g) || []).map(Number).filter(n => n >= 1 && n <= 99))].sort((a, b) => a - b);
/* 답안 차례는 그대로 두고 번호만 다시: 명단 예외와 이 평가의 결석 번호를 건너뜀 */
export function renumber(test, except = []) {
  const nos = numbersFor(test.students.length, [...except, ...(test.absent || [])]);
  test.students.forEach((s, i) => { s.no = nos[i]; });
  return test;
}
/* 적힌 번호로 다시 맞추기(번호로 맞춘 적이 있는 평가·활동지에 다시 올린 스캔은 걷은 차례): 확인한 번호(nos)의 차례(order)마다 이어 붙일 학생.
   같은 번호면 「채점 안 함」이 아닌 학생을 앞세움. 맞는 학생이 없는 줄(비운 줄·처음 보는 번호)은 아직 채점하지 않은 「채점 안 함」 자리(빈 답안지 등)에 붙여
   묻지 않고 채점하지 않게 함. 그런 자리가 없으면 새 학생(비운 줄은 「채점 안 함」) */
export function reattachByNo(students, nos, order, fresh, hasResult) {
  const byNum = new Map([...students.filter(s => s.skip), ...students.filter(s => !s.skip)].map(s => [s.no, s]));
  const named = new Set(nos.map(n => (n == null ? null : byNum.get(n))).filter(Boolean));
  const spare = students.filter(s => s.skip && !named.has(s) && !hasResult(s));
  return order.map(k => (nos[k] != null && byNum.get(nos[k])) || spare.shift() || (nos[k] == null ? { ...fresh(0), skip: true } : fresh(nos[k])));
}
/* 「채점 안 함」 학생 번호가 다른 학생과 겹치면(번호를 읽지 않은 자리는 스캔 차례 번호) 명단·지금 번호 뒤 번호로 바꿈 — 번호로 찾을 때 그 학생이 잡히지 않게 */
export function spreadSkipNos(students, count = 0) {
  const taken = new Set(students.filter(s => !s.skip).map(s => s.no));
  let next = Math.max(Number(count) | 0, ...students.map(s => Number(s.no) || 0)) + 1;
  for (const s of students) if (s.skip) { if (!(s.no >= 1) || taken.has(s.no)) s.no = next++; taken.add(s.no); }
  return students;
}
/* 1단계 정답표에서 문항 하나 빼기: 그 번호의 학생 채점 칸(같은 번호로 다시 더하면 지난 점수가 새 배점을 넘지 않게)과
   [문항 만들기]로 만든 물음·보기(t.made — 같은 번호로 다시 더한 문항에 뺀 물음이 붙어 문제지로 나가지 않게)도 지움 */
export function dropItem(test, no) {
  test.key.items = test.key.items.filter(i => i.no !== no);
  for (const st of test.students || []) if (st.items) delete st.items[no];
  if (test.made && Array.isArray(test.made.items)) test.made.items = test.made.items.filter(m => m.no !== no);
  return test;
}
/* 이 평가의 이름 칸 가림 (정하지 않았으면 null) */
export const maskOf = t => (t && Array.isArray(t.mask) ? { mask: t.mask, all: !!t.maskAll } : null);
/* 날짜의 학기: 학교 여름방학 끝 다음 날부터 2학기(활동지와 같게). 방학을 모르면 3~8월 1학기, 날짜가 없으면 2학기 */
export const termOf = (date, breaks = []) => (/^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? dayTerm(date, breaks) : 2);
/* 학기 거르기: 정답지에서 읽은 학기(요약의 term)가 앞섬 */
export const filterTests = (list, { subject = '', term = 0, breaks = getSchool().breaks } = {}) =>
  list.filter(s => (!subject || s.subject === subject) && (!term || ([1, 2].includes(Number(s.term)) ? Number(s.term) : termOf(s.date, breaks)) === Number(term)));

const order = (a, b) => String(a.meta.subject).localeCompare(String(b.meta.subject), 'ko') || ((a.meta.unitNo || 0) - (b.meta.unitNo || 0)) || ((a.meta.round || 0) - (b.meta.round || 0)) || String(a.meta.date).localeCompare(String(b.meta.date));

export function summaryTable(tests) {
  const ts = tests.slice().sort(order);
  const nos = [...new Set(ts.flatMap(t => graded(t).map(s => s.no)))].sort((a, b) => a - b);
  const pctOf = (t, no) => { const s = graded(t).find(x => x.no === no); return s ? studentTotal(t, s).pct : null; };
  const rows = nos.map(no => {
    const cells = Object.fromEntries(ts.map(t => [t.id, pctOf(t, no)]));
    return { no, cells, avg: mean(Object.values(cells).filter(v => v != null)) };
  });
  const colAvg = Object.fromEntries(ts.map(t => [t.id, mean(graded(t).map(s => studentTotal(t, s).pct))]));
  return { cols: ts.map(t => ({ id: t.id, title: makeTitle(t.meta), subject: t.meta.subject })), rows, colAvg };
}

export function studentHistory(tests, no) {
  const ts = tests.slice().sort((a, b) => String(a.meta.date).localeCompare(String(b.meta.date)));
  const rows = [], dom = new Map(), weak = new Map();
  for (const t of ts) {
    const s = graded(t).find(x => x.no === no);
    if (!s) continue;
    const tot = studentTotal(t, s);
    rows.push({ id: t.id, title: makeTitle(t.meta), date: t.meta.date, score: tot.score, total: tot.total, pct: tot.pct, classAvg: mean(graded(t).map(x => studentTotal(t, x).pct)) });
    for (const d of t.key.domains || []) if (!dom.has(d)) dom.set(d, [0, 0]);
    for (const it of t.key.items) {
      const got = Number(s.items[it.no] && s.items[it.no].pts) || 0, full = Number(it.points) || 0;
      for (const d of domainsOf(it)) { const v = dom.get(d) || [0, 0]; v[0] += got; v[1] += full; dom.set(d, v); }
      const key = contentKey(t, it), w = weak.get(key) || { content: key, lost: 0, pages: it.pages };
      w.lost += full - got; weak.set(key, w);
    }
  }
  return {
    rows,
    domains: [...dom].filter(([, v]) => v[1]).map(([name, v]) => ({ name, rate: v[0] / v[1] })),
    weak: [...weak.values()].filter(w => w.lost > 0).sort((a, b) => b.lost - a.lost).slice(0, 5)
  };
}

export function itemStats(test) {
  const g = graded(test);
  return test.key.items.map(it => {
    const full = Number(it.points) || 0;
    const got = g.reduce((s, st) => s + (Number(st.items[it.no] && st.items[it.no].pts) || 0), 0);
    const wrong = [];
    if (it.type === 'choice' || it.type === 'symbol') {
      const m = new Map();
      for (const st of g) {
        const c = st.items[it.no];
        if (!c || !c.read || (Number(c.pts) || 0) >= full) continue;
        const k = c.read.replace(/\s+/g, '');
        m.set(k, { answer: (m.get(k) || {}).answer || c.read, count: ((m.get(k) || {}).count || 0) + 1 });
      }
      wrong.push(...[...m.values()].sort((a, b) => b.count - a.count).slice(0, 3));
    }
    return { no: it.no, content: it.content, domain: it.domain, type: it.type, rate: full && g.length ? got / (full * g.length) : 0, wrong, pages: it.pages };
  });
}
export const reteach = test => itemStats(test).filter(x => x.rate < 0.6).sort((a, b) => a.rate - b.rate);

export function domainStats(tests) {
  const dom = new Map();
  for (const t of tests) {
    for (const d of t.key.domains || []) if (!dom.has(d)) dom.set(d, [0, 0]);
    for (const st of graded(t)) for (const it of t.key.items) {
      const got = Number(st.items[it.no] && st.items[it.no].pts) || 0;
      for (const d of domainsOf(it)) { const v = dom.get(d) || [0, 0]; v[0] += got; v[1] += Number(it.points) || 0; dom.set(d, v); }
    }
  }
  return [...dom].filter(([, v]) => v[1]).map(([name, v]) => ({ name, rate: v[0] / v[1] }));
}

export function levelOf(pct, cuts = CUTS) {
  const c = { ...CUTS, ...cuts };
  return pct >= c.top ? 'top' : pct >= c.high ? 'high' : pct >= c.mid ? 'mid' : 'low';
}

export function feedbackOf(test, st) {
  const { score, total } = studentTotal(test, st);
  const wrong = [], partial = [];
  for (const it of test.key.items) {
    const c = st.items[it.no] || {}, pts = Number(c.pts) || 0, full = Number(it.points) || 0;
    if (pts <= 0) wrong.push({ no: it.no, content: it.content, read: c.read || '', answer: it.answer, pages: it.pages });
    else if (pts < full) partial.push({ no: it.no, content: it.content, pts, points: full });
  }
  return { score, total, wrong, partial };
}

/* 결과지 표 줄 [문항, 평가 내용, 내 답, 정답, 다시 볼 곳]: 틀린 문항·부분 점수 문항을 번호 차례로 (결과지 문서와 남는 자리 셈이 같이 씀) */
export function feedbackRows(test, st) {
  const f = feedbackOf(test, st);
  return [
    ...f.wrong.map(w => ({ no: w.no, r: [`${w.no}번`, w.content, w.read || '(빈칸)', w.answer, w.pages] })),
    ...f.partial.map(p => { const it = test.key.items.find(x => x.no === p.no) || {}; return { no: p.no, r: [`${p.no}번`, p.content, `부분 점수 ${p.pts}/${p.points}`, it.answer || '', it.pages || ''] }; })
  ].sort((a, b) => a.no - b.no).map(x => x.r);
}

/* extra: 끝에 붙일 줄(복습 문제 등) */
export function feedbackText(test, st, extra = []) {
  const f = feedbackOf(test, st);
  const out = [`[${makeTitle(test.meta)}] ${st.no}번 · 점수 ${f.score}/${f.total}`];
  const items = [
    ...f.wrong.map(w => ({ no: w.no, line: `- ${w.no}번 ${w.content}${w.pages ? ` (${w.pages})` : ''}` })),
    ...f.partial.map(p => { const it = test.key.items.find(i => i.no === p.no) || {}; return { no: p.no, line: `- ${p.no}번 ${p.content} (부분 점수 ${p.pts}/${p.points}${it.pages ? `, ${it.pages}` : ''})` }; })
  ].sort((a, b) => a.no - b.no);
  if (items.length) out.push('다시 볼 문항', ...items.map(x => x.line));
  else out.push('다시 볼 문항: 없어요. 모두 맞혔어요!');
  if (st.good) out.push(`잘한 점: ${st.good}`);
  if (st.cheer) out.push(`한마디: ${st.cheer}`);
  out.push(...extra);
  return out.join('\n');
}

/* 평가 영역에 이어 둔 단원평가(활동지 스펙 4.8): unitId가 같거나, 교과·영역 이름이 같은 것. 날짜 늦은 것 먼저 */
export function unitLinkedTo({ unitId = '', subject = '', label = '', known = [] } = {}) {
  return listTests().map(s => getTest(s.id)).filter(t => t && t.link && ((unitId && t.link.unitId === unitId) || (label && !known.includes(t.link.unitId) && t.link.subject === subject && t.link.label === label)))
    .map(t => ({ kind: 'unit', id: t.id, title: makeTitle(t.meta), date: t.meta.date || '' }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}
