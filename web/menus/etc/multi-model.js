/* 기타 › 다면평가 저장 (화면 없음 — Node 시험에서도 씀). 학년도 키 multi(core/years.js 규칙 — 공통 키가 아니어서 학년도·백업을 따라감).
   multi = { view: 'quant'|'qual',
     info: { school, position, name, gradeClass, subject, homeroom, duty, head, from, to, short },   // short: 근무 6개월 이하. 학교·성명은 문서에만(AI로 보내지 않음)
     quant: { criteria, formId, formName, values: { [항목 id]: { v, count, deduct } }, evidence: { [항목 id]: [{ id, fileId, name, label, edited }] }, notes, notesEdited },
     qual: { criteria(null이면 예시 서식), formId, formName, draft, report, filled: { [칸 길]: true } } }
   넣은 기준 양식 원본·근거자료 파일은 IndexedDB forms('multi')(백업 파일에 들어가지 않음) */
import { get, set } from '../../core/store.js';
import { normCriteria, defaultQuant, allItems, toNum } from './multi-quant.js';
import { normQualCriteria, defaultQual, normReport } from './multi-qual.js';
import { notesText } from './multi-evidence.js';

export const KEY = 'multi';
export const VIEWS = ['quant', 'qual'];
export const HOMEROOM = ['담임', '비담임'];
export const HEAD = ['보직교사', '비보직'];
const str = v => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const arr = v => (Array.isArray(v) ? v : []);
const clip = (v, n) => str(v).slice(0, n);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(str(s)) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
const rid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const objOf = (v, fn) => Object.fromEntries(Object.entries(isObj(v) ? v : {}).map(([k, x]) => [k, fn(x)]).filter(([k, x]) => x !== undefined && /^[\w-]{1,40}$/.test(k)));

export function normInfo(v) {
  const o = isObj(v) ? v : {};
  return {
    school: clip(o.school, 60), position: o.position == null ? '교사' : clip(o.position, 30), name: clip(o.name, 30),
    gradeClass: clip(o.gradeClass, 30), subject: clip(o.subject, 60), homeroom: clip(o.homeroom, 20), duty: clip(o.duty, 80), head: clip(o.head, 20),
    from: isDate(o.from) ? o.from : '', to: isDate(o.to) ? o.to : '', short: !!o.short,
    ...(typeof o.schoolAuto === 'string' && o.schoolAuto ? { schoolAuto: clip(o.schoolAuto, 60) } : {})
  };
}
/* 학교 이름은 설정 › 학교 정보를 따름. schoolAuto: 앱이 채운 값 — 지금 값과 같으면 선생님이 고친 적이 없는 것이라 설정이 바뀌면 같이 바뀜.
   예전에는 처음 채운 이름 그대로라 설정에서 학교를 바꿔도 자료에는 옛 학교가 들어갔음. 선생님이 고친 이름은 지키고, 비우면 다시 설정 값 */
export function followSchool(info, name) {
  const n = clip(name, 60);
  if (!n || (info.school && info.school !== info.schoolAuto && info.school !== n)) return info;
  info.school = info.schoolAuto = n;
  return info;
}
const normEntry = e => (isObj(e) ? { v: clip(e.v, 20).trim(), count: clip(e.count, 20).trim(), deduct: clip(e.deduct, 20).trim() } : undefined);
const normEvidence = list => {
  const out = arr(list).filter(e => isObj(e) && typeof e.fileId === 'string' && e.fileId)
    .map(e => ({ id: typeof e.id === 'string' && e.id ? e.id : rid('ev'), fileId: e.fileId, name: clip(e.name, 120), label: clip(e.label, 200), edited: !!e.edited })).slice(0, 30);
  return out.length ? out : undefined;
};
/* 저장한 기준에서 빠지는 지표(기준 고치기에서 글을 비운 채 둔 것 등)가 있으면 고르기 항목의 고른 차례를 맞춤 — 다른 지표로 넘어가지 않게, 고른 지표가 빠지면 비움 */
function keepPicks(raw, criteria, values) {
  const news = new Map(allItems(criteria).map(i => [i.id, i]));
  for (const g of arr(isObj(raw) ? raw.groups : null)) for (const it of arr(isObj(g) ? g.items : null)) {
    const e = isObj(it) && values[it.id], n = e && news.get(it.id);
    if (!n || n.kind !== 'choice' || it.kind !== 'choice' || !/^\d+$/.test(str(e.v))) continue;
    const at = [];
    let k = 0;
    for (const t of arr(it.tiers)) at.push(isObj(t) && str(t.label).trim() && toNum(t.points) != null && k < 20 ? k++ : -1);
    const j = at[+e.v];
    if (j === -1) delete e.v; else if (j != null) e.v = String(j);
  }
  return values;
}
export function normMulti(v) {
  const o = isObj(v) ? v : {}, q = isObj(o.quant) ? o.quant : {}, l = isObj(o.qual) ? o.qual : {};
  const qualCriteria = normQualCriteria(l.criteria), criteria = normCriteria(q.criteria);
  return {
    view: VIEWS.includes(o.view) ? o.view : 'quant',
    info: normInfo(o.info),
    quant: {
      criteria: criteria || defaultQuant(), formId: clip(q.formId, 60), formName: clip(q.formName, 120),
      values: criteria ? keepPicks(q.criteria, criteria, objOf(q.values, normEntry)) : objOf(q.values, normEntry), evidence: objOf(q.evidence, normEvidence),
      notes: objOf(q.notes, x => (typeof x === 'string' ? x.slice(0, 2000) : undefined)), notesEdited: objOf(q.notesEdited, x => (x === true ? true : undefined))
    },
    qual: {
      criteria: qualCriteria, formId: clip(l.formId, 60), formName: clip(l.formName, 120), draft: clip(l.draft, 20000),
      report: isObj(l.report) ? normReport(l.report, qualCriteria || defaultQual()) : null, filled: normFilled(l.filled)
    }
  };
}
/* 선생님이 고친 칸 길(basics.담당 과목 · sections.learn.추진 목표 · self.노력도) */
const normFilled = v => Object.fromEntries(Object.entries(isObj(v) ? v : {}).filter(([k, x]) => x === true && /^(?:basics|sections|self)\./.test(k) && k.length <= 80).slice(0, 200));
export const getMulti = () => normMulti(get(KEY, null));
/* 저장하지 못하면(저장 공간이 꽉 참) null */
export const saveMulti = m => (set(KEY, m) ? m : null);
export const qualParsed = m => (m && m.qual && m.qual.criteria) || defaultQual();

/* 기준을 바꿈: 같은 이름 항목(빈칸 무시, 그다음 괄호 글 「[통합학급 유무]」「(25점)」도 무시)의 값·근거자료·비고는 새 항목으로 옮기고,
   고른 지표(choice의 지표 차례)는 지표 글로 찾아 옮김(같은 글이 없으면 비움). 옮길 곳이 없는 근거자료는 dropped(파일을 지울 수 있게) */
const nameKey = n => str(n).replace(/\s/g, '');
const looseKey = n => str(n).replace(/\[[^\]]*\]|\([^)]*\)|【[^】]*】/g, '').replace(/[\s·.,]/g, '');
const tierKey = l => str(l).replace(/\([^)]*\)/g, '').replace(/[\s•·,]/g, '');
function movePick(entry, from, to) {
  const e = { ...entry };
  if (e.v === undefined || e.v === '') return e;
  if (from.kind !== 'choice' && to.kind !== 'choice') return e;
  if (from.kind !== to.kind) { delete e.v; return e; }
  const t = from.tiers[+e.v];
  const k = t ? tierKey(t.label) : '';
  let i = k ? to.tiers.findIndex(x => tierKey(x.label) === k) : -1;
  if (i < 0 && k.length >= 2) i = to.tiers.findIndex(x => { const y = tierKey(x.label); return y.length >= 2 && (y.includes(k) || k.includes(y)); });
  if (i < 0) delete e.v; else e.v = String(i);
  return e;
}
export function remapQuant(quant, criteria) {
  const olds = allItems(quant.criteria), out = { ...quant, criteria, values: {}, evidence: {}, notes: {}, notesEdited: {} };
  const moved = new Set(), pairs = [];
  const news = allItems(criteria);
  for (const key of [nameKey, looseKey]) for (const it of news) {
    if (pairs.some(([, n]) => n === it)) continue;
    const o = olds.find(x => !moved.has(x.id) && key(x.name) && key(x.name) === key(it.name));
    if (o) { moved.add(o.id); pairs.push([o, it]); }
  }
  for (const [o, it] of pairs) {
    for (const k of ['evidence', 'notes', 'notesEdited']) if (quant[k] && quant[k][o.id] !== undefined) out[k][it.id] = quant[k][o.id];
    if (quant.values && quant.values[o.id] !== undefined) out.values[it.id] = movePick(quant.values[o.id], o, it);
  }
  const dropped = Object.entries(quant.evidence || {}).filter(([id]) => !moved.has(id)).flatMap(([, list]) => arr(list));
  return { quant: out, dropped };
}
/* 기준 고치기에서 지표를 지움: 고른 지표 차례를 당기고, 지운 지표를 골랐으면 비움.
   kind(지우기 전 항목 꼴)가 고르기가 아니면 v는 넣은 수(22시간)라 그대로 둠 */
export function shiftPick(values, itemId, delIndex, kind = 'choice') {
  const e = values && values[itemId];
  if (kind !== 'choice' || !e || e.v === undefined || !/^\d+$/.test(str(e.v))) return values;
  const v = +e.v;
  if (v === delIndex) delete e.v; else if (v > delIndex) e.v = String(v - 1);
  return values;
}
/* 근거자료가 바뀌면 비고 칸을 라벨 줄로(선생님이 고친 비고는 그대로) */
export function syncNotes(quant, itemId) {
  if (quant.notesEdited[itemId]) return quant;
  const t = notesText(quant.evidence[itemId]);
  if (t) quant.notes[itemId] = t; else delete quant.notes[itemId];
  return quant;
}

/* ---------- 평가 기간 ---------- */
const parts = d => [+d.slice(0, 4), +d.slice(5, 7), +d.slice(8, 10)];
const febEnd = y => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 29 : 28);
const range = (info, year) => {
  const i = info || {};
  if (isDate(i.from) && isDate(i.to)) return [parts(i.from), parts(i.to)];
  const y = +year || new Date().getFullYear();
  return [[y, 3, 1], [y + 1, 2, febEnd(y + 1)]];
};
/* 「2025. 3. 1. ~ 2026. 2. 28.」: 내 정보의 평가 기간 → 기준 양식의 글 → 학년도 */
export function periodText(info, criteria, year) {
  const i = info || {};
  if (!(isDate(i.from) && isDate(i.to)) && criteria && str(criteria.period).trim()) return str(criteria.period).trim();
  return range(i, year).map(([y, m, d]) => `${y}. ${m}. ${d}.`).join(' ~ ');
}
/* 「2025년 3월 1일부터 2026년 2월 28일까지」(자기실적평가서) */
export const periodLong = (info, year) => { const [[a, b, c], [d, e, f]] = range(info, year); return `${a}년 ${b}월 ${c}일부터 ${d}년 ${e}월 ${f}일까지`; };
