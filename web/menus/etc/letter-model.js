/* 가정통신문 저장 (학년도 자료): 지금 쓰는 것·최근 20개(글만, 번역본 포함), 마지막에 고른 양식 id */
import { get, set } from '../../core/store.js';
import { LANG_IDS } from './letter-translate.js';

const CUR = 'letter:cur', LIST = 'letter:list', FORM = 'letter:form';
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const strs = (v, k, n) => (Array.isArray(v) ? v : []).slice(0, k).map(x => str(x, n));
export const newLetterId = () => 'lt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const getFormId = () => str(get(FORM, ''), 40);
export const setFormId = id => set(FORM, str(id, 40));

/* 회신서 모으기: 가린 칸(0~1 비율 사각형)과 줄(번호·고른 선택지·못 읽은 칸)만 — 이름·그림은 저장하지 않음 */
const num01 = v => Math.min(1, Math.max(0, Number(v) || 0));
function normCollect(c) {
  const o = isObj(c) ? c : {};
  return { mask: (Array.isArray(o.mask) ? o.mask : []).filter(isObj).slice(0, 8).map(r => ({ x: num01(r.x), y: num01(r.y), w: num01(r.w), h: num01(r.h) })),
    rows: (Array.isArray(o.rows) ? o.rows : []).filter(isObj).slice(0, 500).map(r => { // 한 학년치(예전에는 80줄 뒤가 다시 열 때 사라짐)
      const n = Number(r.no), a = isObj(r.answers) ? r.answers : {};
      const pg = Number(r.pg);
      return { no: Number.isInteger(n) && n >= 1 && n <= 99 ? n : null, answers: Object.fromEntries(Object.entries(a).slice(0, 40).map(([k, v]) => [str(k, 300), str(v, 300)])), unsure: strs(r.unsure, 40, 300),
        b: str(r.b, 16), pg: Number.isInteger(pg) && pg >= 0 ? pg : -1 }; // b: 어느 스캔 묶음, pg: 그 묶음의 몇째 장
    }) };
}
/* 번역본(스펙 2026-11-06 K): 언어마다 { units: { 원문 글: 번역 }, at } — 원문 글이 열쇠라 원문을 고친 줄만 번역이 없어짐 */
function normTr(t) {
  const o = isObj(t) ? t : {}, out = {};
  for (const k of LANG_IDS) {
    const e = o[k];
    if (!isObj(e) || !isObj(e.units)) continue;
    const units = {};
    for (const [ko, tr] of Object.entries(e.units).slice(0, 1000)) if (typeof tr === 'string' && ko.trim()) units[str(ko, 10000)] = str(tr, 20000);
    out[k] = { units, at: Number(e.at) || 0 };
  }
  return out;
}
/* 글자·줄 수 한도는 넉넉히(쓴 글이 다시 열 때 말없이 잘리지 않게 — 알림 글 1,200자·회신서 칸 8개를 넘으면 뒤가 사라졌음).
   { id, sources: [{ name, text }], memo, related, target, out: { title, date, body: [줄], replyOn, reply: { title, fields, due }, short }, send: { title, body }, sendEdited, outEdited(제목·본문·회신서·알림 글을 손으로 고침), tr } */
function norm(d) {
  if (!isObj(d) || typeof d.id !== 'string') return null;
  const o = isObj(d.out) ? d.out : {}, rp = isObj(o.reply) ? o.reply : {}, sd = isObj(d.send) ? d.send : {};
  return { id: d.id,
    sources: (Array.isArray(d.sources) ? d.sources : []).filter(isObj).slice(0, 10).map(s => ({ name: str(s.name, 100), text: str(s.text, 20000) })),
    memo: str(d.memo, 20000), target: str(d.target, 60),
    related: (Array.isArray(d.related) ? d.related : []).filter(isObj).slice(0, 3).map(r => ({ no: str(r.no, 40), date: str(r.date, 10), title: str(r.title, 100) })),
    out: o.title || (o.body || []).length ? { title: str(o.title, 100), date: str(o.date, 10), body: strs(o.body, 800, 2000), replyOn: !!o.replyOn,
      reply: { title: str(rp.title, 60), fields: strs(rp.fields, 40, 300), due: str(rp.due, 300) }, short: str(o.short, 10000) } : null,
    send: { title: str(sd.title, 200), body: str(sd.body, 20000) }, sendEdited: !!d.sendEdited, outEdited: !!d.outEdited, collect: normCollect(d.collect), tr: normTr(d.tr) };
}
export const getCurrent = () => norm(get(CUR, null));
export const saveCurrent = d => { const n = norm(d); return n ? set(CUR, n) : false; };
export const clearCurrent = () => set(CUR, null);
/* 최근: 글이 있는 것만, 원문 공문은 넣지 않음(이름만) */
const item = x => { const n = norm(x); return n && n.out ? { ...n, sources: n.sources.map(s => ({ name: s.name, text: '' })), at: Number(x.at) || 0 } : null; };
export const listLetters = () => { const v = get(LIST, []); return (Array.isArray(v) ? v : []).map(item).filter(Boolean).sort((a, b) => b.at - a.at); };
let lastAt = 0;
export function pushLetter(x) {
  lastAt = Math.max(Date.now(), lastAt + 1);
  const e = item({ ...x, at: lastAt });
  if (!e) return false;
  return set(LIST, [e, ...listLetters().filter(y => y.id !== e.id)].slice(0, 20));
}
