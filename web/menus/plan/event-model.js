/* 행사계획 자료와 계산 (화면 없음 — Node 시험에서도 씀).
   행사 목록은 ssam:events, 보고 있는 행사는 ssam:event:current. 학사일정 출처는 'event:<id>' */
import { parseOutline, topLines } from './classplan-model.js';
import { get, set } from '../../core/store.js';
import { isDate } from '../../core/calendar.js';
import { personalColumn } from '../../core/survey.js';
import { safeText } from '../../core/chat-route.js';
import { normRv } from './plan-rv.js';
import { isTotalName } from '../../core/sheet.js';
import { toWon } from '../purchase/budget-model.js';

const LIST_KEY = 'events', CUR_KEY = 'event:current';

export const KINDS = [['sports', '운동회'], ['arts', '학예회'], ['field', '현장체험학습'], ['other', '기타']];
// 역할 분담표는 뺐음(참여 교직원 이름을 AI로 보내지 않게 — 선생님 요청 2026-11-10)
export const DOCS = [['plan', '계획서'], ['safety', '안전 점검표'], ['letter', '가정통신문']];
export const REF_KINDS = [['upper', '상위 계획'], ['official', '교육청 공문'], ['other', '기타'], ['last', '작년·기존 계획서']];

const str = v => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const strs = v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.trim()).map(x => x.trim()) : []);
// AI가 「50만원」「5천원」으로 답한 금액도(예전에는 0원)
const num = v => { const n = Number(String(v == null ? '' : v).replace(/[,\s원₩]/g, '')); return Number.isFinite(n) ? Math.round(n) : toWon(v); };
const won = n => Number(n).toLocaleString('ko-KR');
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const step = n => (Number.isInteger(n) && n >= 1 && n <= 4 ? n : 1);

export function newEvent() {
  return {
    id: 'ev' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    kind: 'sports', name: '', purpose: '', grades: '', date: '', place: '', outdoor: false, budget: '',
    lastSurvey: '', options: null, picked: null,
    docs: { plan: '', safety: '', letter: '', rain: '', done: false }, rv: [],
    refs: [], refNotes: { options: [], docs: [] },
    survey: null, status: 'draft', step: 1, maxStep: 1, updatedAt: 0
  };
}

export function normOptions(v) {
  return (Array.isArray(v) ? v : []).filter(isObj).map(o => ({
    label: str(o.label).trim() || '안',
    summary: str(o.summary).trim(),
    timetable: (Array.isArray(o.timetable) ? o.timetable : []).filter(t => isObj(t) && str(t.activity).trim())
      .map(t => ({ time: str(t.time).trim(), activity: str(t.activity).trim(), place: str(t.place).trim() })),
    pros: strs(o.pros),
    staffNeed: str(o.staffNeed).trim(),
    // AI가 넣은 「합계·계」 줄은 뺌(계획서 예산 표에 합계가 두 번, 품의로 넘기면 소요 예산에 한 번 더 들어갔음 — 합계는 앱이 셈)
    budget: (Array.isArray(o.budget) ? o.budget : []).filter(b => isObj(b) && str(b.name).trim() && !isTotalName(str(b.name))).map(b => ({ name: str(b.name).trim(), amount: num(b.amount) }))
  })).filter(o => o.timetable.length).slice(0, 3);
}

export function normItems(v) {
  return (Array.isArray(v) ? v : []).filter(i => isObj(i) && str(i.q).trim())
    .map(i => ({ type: i.type === 'scale' ? 'scale' : 'text', q: str(i.q).trim() }));
}

/* 참고 자료(상위 계획·교육청 공문 등): 10개까지, 글은 앞에서부터 합쳐 6만 자까지 (원본 파일은 저장하지 않음) */
const REF_MAX = 10, REF_TOTAL = 60000;
export function normRefs(v) {
  let left = REF_TOTAL;
  return (Array.isArray(v) ? v : []).filter(isObj)
    .map((r, i) => ({ id: str(r.id) || 'ref' + i, kind: REF_KINDS.some(k => k[0] === r.kind) ? r.kind : 'other', name: str(r.name).trim().slice(0, 100) || '참고 자료', text: str(r.text) }))
    .filter(r => r.text.trim()).slice(0, REF_MAX)
    .map(r => { const text = r.text.slice(0, Math.max(0, left)); left -= text.length; return { ...r, text }; })
    .filter(r => r.text.trim());
}
export const guessKind = name => (/작년|전년|지난\s*해|기존/.test(name) ? 'last' : /공문|교육청|교육지원청|교육부/.test(name) ? 'official' : /계획/.test(name) ? 'upper' : 'other');
/* 참고 자료 「작년·기존 계획서」가 있으면 계획서(plan)가 그 목차(큰 제목의 차례·이름·번호 꼴)와 짜임·문체를 그대로 따르게 하는 규칙 줄. 없으면 '' (기본 차례) */
const ROMAN = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ';
export function planOutlineRule(refs) {
  const last = (refs || []).find(r => r && r.kind === 'last' && String(r.text || '').trim());
  if (!last) return '';
  const top = parseOutline(last.text).filter(x => x.level === 1).slice(0, 12);
  if (top.length < 3) return '- plan: 「작년·기존 계획서」의 짜임·문체(「가.」「1)」 목록)를 따라 올해 행사 내용으로 씀\n';
  const roman = /^\s*[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]\.\s*\S/m.test(last.text);
  return `- plan: 「작년·기존 계획서」의 목차를 그대로 따름(이 제목·차례·번호 꼴): ${top.map((x, i) => `${roman ? (ROMAN[i] || i + 1) : i + 1}. ${x.title}`).join(' / ')}. 각 제목 아래는 그 계획서 글의 짜임(「가.」「1)」 목록)과 문체로 올해 행사 내용을 씀\n`;
}
const refKindName = k => (REF_KINDS.find(x => x[0] === k) || REF_KINDS[2])[1];
/* AI에 보낼 참고 자료 글: 합쳐 budget자 안에서, 짧은 자료는 다 넣고 긴 자료는 남은 몫까지 */
export const AI_REFS = 24000; // 참고 자료를 모두 합쳐 AI로 보내는 글자 수(넘으면 event.js가 알림)
export function refsBlock(refs, budget = AI_REFS) {
  if (!refs || !refs.length) return '';
  const alloc = new Map();
  let left = budget;
  [...refs].sort((a, b) => a.text.length - b.text.length).forEach((r, i, arr) => {
    const n = Math.min(r.text.length, Math.floor(left / (arr.length - i)));
    alloc.set(r, n); left -= n;
  });
  return refs.map(r => {
    const t = r.text.slice(0, alloc.get(r));
    return `[${refKindName(r.kind)}] ${r.name}\n"""\n${t}${t.length < r.text.length ? '\n…(뒷부분 줄임)' : ''}\n"""`;
  }).join('\n\n');
}
/* AI가 「참고 자료에서 반영한 것」으로 돌려준 짧은 글들 */
export const normRefNotes = v => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string' && x.trim()).map(x => x.trim().slice(0, 200)).slice(0, 8);

/* 설문 CSV를 읽은 결과(core/survey.js summarize)의 서술형 답: 답 속 학생·보호자 이름, 전화번호·전자 우편은 ○○○로
   (이름·연락처 열은 summarize가 이미 뺌). 저장·화면·결과 보고서 AI 모두 이 글을 씀. 이름만 있던 답은 빠지고 개수 count는 그대로 */
export function maskResult(r) {
  if (!isObj(r) || !Array.isArray(r.questions)) return r;
  return { ...r, questions: r.questions.map(q => (isObj(q) && q.type === 'text' && Array.isArray(q.answers)
    ? { ...q, answers: q.answers.map(a => safeText(String(a == null ? '' : a))).filter(Boolean), count: Number.isInteger(q.count) ? q.count : q.answers.length } : q)) };
}

/* 저장된 설문 결과: 읽을 수 있는 문항만, 서술형 답은 300개까지 저장(개수 count는 그대로) */
const MAX_ANSWERS = 300;
function normResult(v) {
  if (!isObj(v) || !Number.isInteger(v.n) || !Array.isArray(v.questions)) return null;
  // 예전 판에서 저장한 개인정보 열은 읽을 때 뺌
  const excluded = (Array.isArray(v.excluded) ? v.excluded : []).filter(x => typeof x === 'string');
  const personal = q => personalColumn(q.q, Array.isArray(q.answers) ? q.answers : []);
  for (const q of v.questions) if (isObj(q) && personal(q)) excluded.push(str(q.q));
  const questions = v.questions.filter(q => isObj(q) && str(q.q).trim() && !personal(q)).map(q => {
    if (q.type === 'scale') {
      const ok = Array.isArray(q.counts) && q.counts.length === 5 && q.counts.every(c => Number.isInteger(c) && c >= 0) && Number.isFinite(q.mean);
      return ok ? { q: str(q.q), type: 'scale', counts: q.counts.slice(), mean: q.mean } : null;
    }
    if (q.type === 'text' && Array.isArray(q.answers)) {
      const answers = q.answers.filter(a => typeof a === 'string');
      return { q: str(q.q), type: 'text', answers: answers.slice(0, MAX_ANSWERS), count: Number.isInteger(q.count) ? q.count : answers.length };
    }
    return null;
  }).filter(Boolean);
  return { n: v.n, questions, few: v.n < 10, excluded };
}

function normSurvey(v) {
  if (!isObj(v)) return null;
  return {
    target: ['student', 'parent', 'staff'].includes(v.target) ? v.target : 'student',
    items: normItems(v.items), formUrl: str(v.formUrl).trim(),
    result: normResult(v.result),
    textSummary: str(v.textSummary), report: str(v.report), nextMemo: str(v.nextMemo),
    // 결과 보고서·내년 메모를 손으로 고쳤는지(표시가 없던 때 저장한 글은 고쳤을 수 있어 고친 것으로 봄)
    edited: v.edited == null ? !!(str(v.report).trim() || str(v.nextMemo).trim()) : !!v.edited
  };
}

function normEvent(v) {
  if (!isObj(v) || typeof v.id !== 'string' || !v.id) return null;
  const e = newEvent();
  e.id = v.id;
  e.kind = KINDS.some(k => k[0] === v.kind) ? v.kind : 'other';
  for (const k of ['name', 'purpose', 'grades', 'place', 'budget', 'lastSurvey']) e[k] = str(v[k]);
  e.date = isDate(v.date) ? v.date : '';
  e.outdoor = v.outdoor === true;
  // 예전에 넣은 참여 교직원(staff)·역할 분담표(docs.roles)는 읽을 때 버림(다시 저장하면 지워짐)
  e.options = v.options == null ? null : normOptions(v.options);
  e.picked = Number.isInteger(v.picked) && e.options && v.picked >= 0 && v.picked < e.options.length ? v.picked : null;
  const d = isObj(v.docs) ? v.docs : {};
  // form: 계획서를 학교 새 서식으로 바꾼 뒤의 큰 제목 줄(「새 서식으로 바꾸기」 — 그 차례로 한글 파일·다시 만들기)
  e.docs = { plan: str(d.plan), safety: str(d.safety), letter: str(d.letter), rain: str(d.rain), done: d.done === true, form: strs(d.form).slice(0, 12) };
  e.rv = normRv(v.rv).filter(x => ['plan', 'safety', 'letter', 'rain'].includes(x.section));
  e.refs = normRefs(v.refs);
  const rn = isObj(v.refNotes) ? v.refNotes : {};
  // stale: 반영한 것을 쓴 뒤에 참고 자료를 바꿈 (다시 만들어야 새 자료가 반영됨)
  e.refNotes = { options: normRefNotes(rn.options), docs: normRefNotes(rn.docs), stale: !!rn.stale };
  e.survey = normSurvey(v.survey);
  e.status = v.status === 'final' ? 'final' : 'draft';
  e.step = step(v.step);
  e.maxStep = Math.max(e.step, step(v.maxStep));
  e.updatedAt = Number.isFinite(v.updatedAt) ? v.updatedAt : 0;
  return e;
}

const raw = () => { const v = get(LIST_KEY, []); return Array.isArray(v) ? v : []; };
export const listEventPlans = () => raw().map(normEvent).filter(Boolean).sort((a, b) => b.updatedAt - a.updatedAt);
export const getEvent = id => listEventPlans().find(e => e.id === id) || null;
export function saveEvent(ev) {
  const e = normEvent(ev);
  if (!e) return null;
  const list = listEventPlans();
  e.updatedAt = Math.max(Date.now(), ...list.map(x => x.updatedAt + 1));
  // 저장 공간이 모자라면 null (화면이 알림)
  if (!set(LIST_KEY, [e, ...list.filter(x => x.id !== e.id)])) return null;
  return e;
}
export function deleteEvent(id) { set(LIST_KEY, listEventPlans().filter(e => e.id !== id)); }
export const currentEventId = () => { const v = get(CUR_KEY, null); return typeof v === 'string' ? v : null; };
export const setCurrentEvent = id => set(CUR_KEY, id);

/* 가정통신문 필수 항목 (같은 뜻의 말도 인정) */
const NEED = [['날짜', /날짜|일시|일정/], ['준비물', /준비물|챙길\s*것|가져올\s*것/], ['복장', /복장|옷차림/], ['문의처', /문의|연락처/]];
export const letterMissing = text => NEED.filter(([, re]) => !re.test(String(text || ''))).map(([k]) => k);

export function confirmBlockers(e) {
  const out = [];
  const d = e.docs || {};
  if (e.outdoor && !String(d.safety || '').trim()) out.push('야외 행사는 안전 점검표가 있어야 해요');
  if (e.outdoor && !String(d.rain || '').trim()) out.push('야외 행사는 우천 시 대체 일정이 있어야 해요');
  const miss = letterMissing(d.letter);
  if (miss.length) out.push(`가정통신문에 빠진 항목: ${miss.join('·')}`);
  return out;
}

const pickedOption = e => (e.options && e.picked != null ? e.options[e.picked] : null);

/* 계획서 글이 작년·기존 계획서 목차(큰 제목 셋 이상)로 쓰였으면 그 글 그대로: 큰 제목 줄은 소제목, 나머지는 문단.
   큰 제목은 목차 읽기와 같은 줄(차례·「1.」 작은 줄은 큰 제목이 아님). 글에 시간표·예산이 없으면 붙임 표로 더함.
   작년·기존 계획서가 없거나 글에 큰 제목이 없으면 null(앱의 개요 표·시간표·세부 계획 차례). 학교 새 서식으로 바꾼 계획서는 작년 계획서 없이도 그 서식 차례 */
const squash = s => String(s || '').replace(/[\s\p{P}\p{S}]/gu, '');
/* 계획서 글의 큰 제목 줄 번호: 학교 새 서식으로 바꾼 계획서는 그 서식 제목 줄(차례대로, 띄어쓰기·문장부호 무시 — 본문의 「1. 경기 종목」이 큰 제목이 되지 않게),
   셋 넘게 찾지 못하면(다시 만든 글이 제목 줄을 바꿈 등) 목차 읽기와 같은 큰 제목 줄.
   로마 숫자 서식(Ⅰ.·Ⅱ.)이면 서식에 없는 「Ⅳ. 평가 및 환류」「Ⅴ. 홍보 계획」 줄(선생님이 고치거나 더한 큰 제목)도 큰 제목 — 본문 번호(1.·가.)와 헷갈리지 않으므로 */
const ROMAN_LINE = /^\s*[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ]\.\s*\S/;
export function planHeadLines(e, text) {
  const form = (e && e.docs && e.docs.form) || [];
  if (form.length) {
    const at = [], lines = String(text || '').split('\n');
    let j = 0;
    lines.forEach((l, i) => {
      const q = squash(l);
      if (!q) return;
      const k = form.findIndex((f, n) => n >= j && squash(f) === q);
      if (k >= 0) { at.push(i); j = k + 1; }
    });
    if (at.length >= Math.min(3, form.length)) {
      if (!form.every(f => ROMAN_LINE.test(f))) return at;
      // 표 줄(|)·41자 넘는 줄은 큰 제목이 아님(목차 읽기와 같이)
      lines.forEach((l, i) => { if (ROMAN_LINE.test(l) && !/[|\t]/.test(l) && l.trim().length <= 41 && !at.includes(i)) at.push(i); });
      return at.sort((a, b) => a - b);
    }
  }
  return topLines(text);
}
/* 학교 새 서식으로 바꾼 계획서를 다시 만들 때 따를 목차 규칙 줄(없으면 '') */
export function planFormRule(e) {
  const f = (e && e.docs && e.docs.form) || [];
  return f.length ? `- plan: 학교 새 서식의 목차를 그대로 따름(이 제목 줄을 그대로 씀): ${f.join(' / ')}. 각 제목 아래는 학교 계획서 문체(「가.」「1)」 목록)로 올해 행사 내용을 씀\n` : '';
}
function ownOutlineBlocks(e, text, opt) {
  const formed = !!(e.docs && e.docs.form && e.docs.form.length);
  if (!formed && !(e.refs || []).some(r => r && r.kind === 'last' && String(r.text || '').trim())) return null;
  const at = new Set(planHeadLines(e, text));
  if (at.size < 3) return null;
  const blocks = [];
  let buf = [];
  const flush = () => { if (buf.some(l => l.trim())) blocks.push({ type: 'p', text: buf.join('\n').trim() }); buf = []; };
  String(text).split('\n').forEach((raw, i) => {
    if (at.has(i)) { flush(); blocks.push({ type: 'h', text: raw.trim() }); } else buf.push(raw);
  });
  flush();
  if (opt) {
    const has = s => squash(text).includes(squash(s));
    const tt = (opt.timetable || []).filter(t => t && t.activity);
    let n = 0;
    if (tt.length && tt.filter(t => has(t.activity)).length * 2 < tt.length) {
      blocks.push({ type: 'h', text: `붙임 ${++n}. 시간표` }, { type: 'table', head: true, rows: [['시간', '활동', '장소'], ...tt.map(t => [t.time, t.activity, t.place])] });
    }
    const bd = (opt.budget || []).filter(b => b && b.name);
    if (bd.length && !bd.some(b => has(b.name))) {
      const sum = bd.reduce((s, b) => s + (+b.amount || 0), 0);
      blocks.push({ type: 'h', text: `붙임 ${++n}. 예산 내역` }, { type: 'table', head: true, rows: [['항목', '금액'], ...bd.map(b => [b.name, won(b.amount)]), ['합계', won(sum)]] });
    }
  }
  return blocks;
}

/* 문서마다 한글 파일(.hwpx)로 내보낼 모양 */
export function docDoc(e, docId) {
  const d = e.docs || {};
  const opt = pickedOption(e);
  if (!DOCS.some(x => x[0] === docId)) return null;
  if (docId === 'safety') {
    const blocks = [{ type: 'p', text: d.safety || '' }];
    if (e.outdoor || String(d.rain || '').trim()) blocks.push({ type: 'h', text: '우천 시 대체 일정' }, { type: 'p', text: d.rain || '' });
    return { title: `${e.name} 안전 점검표`, blocks };
  }
  if (docId === 'letter') return { title: `${e.name} 안내`, blocks: [{ type: 'p', text: d.letter || '' }] };
  // 작년·기존 계획서 목차로 쓴 계획서는 그 목차 그대로(「1. 개요」·「Ⅰ. 개요」가 겹치지 않게)
  const own = ownOutlineBlocks(e, d.plan || '', opt);
  if (own) return { title: `${e.name} 운영 계획`, blocks: own };
  const blocks = [
    { type: 'h', text: '1. 개요' },
    { type: 'table', head: true, rows: [['항목', '내용'], ['목적', e.purpose], ['일시', e.date], ['대상', e.grades], ['장소', `${e.place} (${e.outdoor ? '야외' : '실내'})`], ['예산', e.budget]] }
  ];
  if (opt) blocks.push({ type: 'h', text: '2. 시간표' }, { type: 'table', head: true, rows: [['시간', '활동', '장소'], ...opt.timetable.map(t => [t.time, t.activity, t.place])] });
  blocks.push({ type: 'h', text: `${opt ? 3 : 2}. 세부 계획` }, { type: 'p', text: d.plan || '' });
  if (opt && opt.budget.length) {
    const sum = opt.budget.reduce((s, b) => s + b.amount, 0);
    blocks.push({ type: 'h', text: '4. 예산 내역' }, { type: 'table', head: true, rows: [['항목', '금액'], ...opt.budget.map(b => [b.name, won(b.amount)]), ['합계', won(sum)]] });
  }
  return { title: `${e.name} 운영 계획`, blocks };
}
