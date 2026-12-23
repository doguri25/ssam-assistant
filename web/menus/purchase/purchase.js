/* 품의 메뉴 › 새 품의: 왼쪽 「메모」(입력) → 오른쪽 「에듀파인에 붙여넣을 초안」.
   AI는 제목과 사유 첫 문장만 쓰고, 가~라 줄·금액·합계는 앱이 만든다 (PRD 5.2) */
import { ask } from '../../core/ask.js';
import { ico } from '../../core/icons.js';
import { onEnter, go } from '../../core/shell.js';
import { introHTML, aiNoteHTML } from '../../core/ui-parts.js';
import { get, set, onFlush } from '../../core/store.js';
import * as ai from '../../core/ai.js';
import { copyText, toast } from '../../core/ui.js';
import { keepFiles } from '../../core/keep-files.js';
import { getPurchaseLimit, getMeetCap, getPurchaseFlow, getSchool } from '../../core/settings.js';
import { exportButton, exportDoc } from '../../core/doc-export.js';
import { TYPES, emptyForm, emptyItem, itemAmount, cleanItems, sumItems, checkPurchase, itemsTSV, purchaseQueueItems, oldTails, composeReason, reasonTail, shortIntro, purchaseDoc, toNumber, findPersonal,
  introOf, withIntro, relatedLine, relatedLineV1, relatedFill, freshRelated, relatedOf, withRelated, ownHead,
  defaultUnit, quoteNote, withholding, INCOME, meetingItem, budgetHints, ATTACH, basisLine, draftMemo } from './rules.js';
import { aiRowHTML, pick } from '../../core/ai-roles.js';
import { reviewJSON, purchaseReviewPrompt, normPurchaseReview, opinionHTML, REVIEW_FAIL } from '../../core/ai-review.js';
import { readIntake, fillEmpty, fieldsToAdd, replaceForm, mergeItems, vendorsOf, splitByVendor, parseLines, maskNames, maskForAI } from './intake.js';
import { oneshotPrompt, normOneshot, confirmChips, askNeeds, GUESS_KEYS } from './oneshot.js';
import { pushRecent, newId, listRecent, deleteRecent, listTemplates, saveTemplate, renameTemplate, deleteTemplate, templateForm } from './library.js';
import { renderBudget, projectSheet, today as dayToday } from './budget.js';
import * as BM from './budget-model.js';
import { fileMessage, isFileCode } from '../../core/files.js';
import { registerInbox } from '../../core/inbox.js';
import { currentYear } from '../../core/years.js';
import { canQueue, openQueue, QUEUE_MAX } from '../../core/queue-paste.js';

const CUR_KEY = 'purchase:current';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = n => Number(n).toLocaleString('ko-KR');
const SS = () => window.SSAM;
const typeOf = id => TYPES.find(t => t.id === id) || TYPES[0];
const LABEL = { related: '관련', project: '사업명', purpose: '목적', date: '일시', target: '대상', place: '장소', budget: '예산 과목', memo: '메모', items: '품목', attach: '붙임' };
const VERB = { goods: '구입', lecturer: '지급', event: '운영', meeting: '운영' };

/* 저장된 값이 망가져 있어도 쓸 수 있는 모양으로 */
function normForm(v) {
  const base = emptyForm(v && TYPES.some(t => t.id === v.type) ? v.type : 'goods');
  const f = { ...base };
  if (v && typeof v === 'object') for (const k of Object.keys(base)) {
    if (k === 'items' || v[k] == null) continue;
    if (k === 'budgetUnknown' || k === 'vat') f[k] = !!v[k];
    else if (k === 'attach' || k === 'attachMore') f[k] = Array.isArray(v[k]) ? v[k].map(String) : base[k];
    else f[k] = String(v[k]);
  }
  const items = v && Array.isArray(v.items) ? v.items.filter(i => i && typeof i === 'object').map(i => ({ ...emptyItem(), ...Object.fromEntries(Object.keys(emptyItem()).map(k => [k, i[k] == null ? '' : String(i[k])])) })) : [];
  f.items = items.length ? items : [emptyItem()];
  // typeSet: 선생님이 종류를 골랐음(AI가 종류를 바꾸지 않음), guessed: AI가 채운 칸(「AI가 짐작함」)
  // 예전에 저장한 품의(typeSet 없음)는 물품이 아닌 종류면 선생님이 고른 것으로 봄
  f.typeSet = v && typeof v === 'object' && 'typeSet' in v ? !!v.typeSet : !!(v && v.type && v.type !== 'goods');
  f.typeGuessed = !!(v && v.typeGuessed);
  f.guessed = v && Array.isArray(v.guessed) ? v.guessed.filter(k => GUESS_KEYS.includes(k)) : [];
  // 예산 집행(스펙 2026-11-18-budget-design): 고른 사업(''=사업 없음), projectSet: 선생님이 골랐음(미리 골라 두기가 덮지 않음)
  f.projectId = v && typeof v.projectId === 'string' ? v.projectId : '';
  f.projectSet = !!(v && v.projectSet);
  return f;
}
/* 초안: 제목, AI가 쓴 첫 문장(intro), 사유 전체, 선생님이 사유를 손으로 고쳤는지(edited), 검토 의견(rv) */
/* 사유의 첫 문장(새 꼴은 「2.」 줄, 예전 꼴은 첫 문단) */
const firstPara = introOf;
/* 지금 자료의 학년도(3분 둘러보기 중이면 오늘이 든 학년도) — 0.34 까지의 관련 기본값(「2026학년도 학교 교육과정 운영 계획」)과 견줄 때만 */
const curYear = () => currentYear();
/* 「1. 관련:」 기본값(2026-11-17 선생님): 설정 › 학교 정보의 학교 이름과 올해 → 「새싹초등학교-xxxxx(2026. xx. xx.)」 */
const relCtx = () => ({ school: getSchool().name, year: new Date().getFullYear() });
const relNow = f => { const c = relCtx(); return relatedLine(f, c.year, c.school); };
const compose = (intro, form, head = null) => { const c = relCtx(); return composeReason({ intro, form, year: c.year, school: c.school, head }); };
/* 앱이 넣었던 관련이 지금 관련과 같은지: 0.34 까지 맞춘 초안의 예전 기본값도 같은 것으로 봄(열기만 해도 손으로 고친 사유의 첫 줄이 바뀌지 않게) */
const sameRel = (rel, f) => rel === relNow(f) || rel === relatedLineV1(f, curYear());
/* 계획서·AI가 채운 관련: 문서 번호가 없으면 「학교-xxxxx(올해. xx. xx.) 「제목」」 */
const relFields = fields => (fields && String(fields.related || '').trim() ? { ...fields, related: relatedFill(fields.related, relCtx()) } : fields);
const normRv = v => (Array.isArray(v) ? v.filter(x => x && (x.field === 'title' || x.field === 'intro') && typeof x.fix === 'string' && x.fix.trim())
  .map(x => ({ field: x.field, problem: String(x.problem || ''), fix: x.fix, ...(x.done === 'review' || x.done === 'main' ? { done: x.done } : {}) })) : []);
/* tail: 사유를 앱이 마지막으로 맞췄을 때의 가~붙임(예전 초안은 연 때의 것) — 그 뒤 품목·붙임이 바뀌었는지 보려고.
   rel: 그때 사유 첫 줄에 넣은 관련 — 그 뒤 관련 칸·사업명이 바뀌면 손으로 고친 사유도 첫 줄만 맞춤 */
function normDraft(d, form) {
  if (!(d && typeof d === 'object' && typeof d.title === 'string')) return null;
  const reason = String(d.reason == null ? '' : d.reason), f = form || emptyForm('goods');
  // rel이 없는 초안: 관련 칸이 차 있으면 사유 첫 줄의 것(칸이 따라 들어가게), 아니면 지금 관련(예전 꼴은 첫 줄이 없음)
  const rel = typeof d.rel === 'string' ? d.rel : (String(f.related || '').trim() && relatedOf(reason)) || relNow(f);
  return { title: d.title, reason, intro: typeof d.intro === 'string' ? d.intro : firstPara(reason), edited: d.intro == null ? true : !!d.edited,
    tail: typeof d.tail === 'string' ? d.tail : reasonTail(f), rel, ...(d.hand ? { hand: true } : {}), ...(normRv(d.rv).length ? { rv: normRv(d.rv) } : {}) };
}
function load() {
  const v = get(CUR_KEY, null), form = normForm(v && v.form);
  return { id: v && typeof v.id === 'string' ? v.id : newId(), form, draft: normDraft(v && v.draft, form),
    ...(v && Array.isArray(v.vendorsOk) ? { vendorsOk: v.vendorsOk.map(String) } : {}),
    ...(v && v.regAsk && typeof v.regAsk.name === 'string' ? { regAsk: { name: v.regAsk.name, amount: Number(v.regAsk.amount) || 0, key: String(v.regAsk.key || '') } } : {}) };
}

let st = load();
let box = null, curTab = 'new', busy = false, msg = '', tried = false;
let rvBusy = null, rvFail = null; // 지금 검토 중인·검토하지 못한 초안
const save = () => { syncProject(); set(CUR_KEY, st); syncLedger(); };
/* ---------- 예산 집행(스펙 2026-11-18-budget-design) ---------- */
// 사업: 선생님이 고르지 않았으면 관련 칸 「계획서 제목」·사업명으로 미리 골라 둠(지운 사업이면 비움)
function syncProject() {
  const ps = BM.listProjects();
  if (!st.form.projectSet) st.form.projectId = BM.matchProject(st.form, ps);
  else if (st.form.projectId && !ps.some(p => p.id === st.form.projectId)) { st.form.projectId = ''; st.form.projectSet = false; }
}
// 예산 탭에서 지금 쓰는 품의 줄의 사업을 바꾸면(budget.js) 이 품의도 그 사업으로(선생님이 고른 것) — 그대로 두면 다음 save()가 장부를 예전 사업으로 되돌렸음
document.addEventListener('ssam:budget-move', e => {
  const d = (e && e.detail) || {};
  if (!d.id || d.id !== st.id) return;
  st.form.projectId = String(d.project || ''); st.form.projectSet = true; set(CUR_KEY, st);
});
// 초안이 있는 품의는 장부에 한 줄(같은 품의 id로 덮어씀 — 올린 줄은 금액을 굳혀 둠)
function syncLedger(q = st, back = false) {
  if (q.draft) BM.upsertDraft({ id: q.id, project: q.form.projectId || '', title: q.draft.title, kind: q.form.type, amount: sumItems(q.form.items), date: dayToday(), back });
}
const mdDay = d => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${+d.slice(5, 7)}. ${+d.slice(8, 10)}.` : '');
/* 고른 사업의 남은 예산(이 품의 줄은 빼고 셈)과 이 품의 뒤 남는 돈 */
function leftInfo() {
  const p = BM.listProjects().find(x => x.id === st.form.projectId);
  if (!p) return null;
  const all = BM.listLedger(), mine = all.find(l => l.id === st.id);
  const before = BM.totals(p, all.filter(l => l.id !== st.id)).left;
  return { p, before, after: before - (mine && mine.posted ? mine.amount : sumItems(st.form.items)) };
}
const leftHTML = () => {
  const x = leftInfo();
  if (!x) return '';
  return x.after < 0 ? `<p class="pc-left over">남은 예산 ${won(x.before)}원 → 예산보다 ${won(-x.after)}원 많아요</p>` : `<p class="pc-left muted">남은 예산 ${won(x.before)}원 → 이 품의 뒤 ${won(x.after)}원</p>`;
};
function projectHTML() {
  const opts = [['', '사업 없음'], ...BM.listProjects().map(p => [p.id, p.name]), ['__new', '+ 새 사업 더하기…']];
  return `<div class="pc-f wide pc-project"><label class="lab" for="pcProjectSel">사업 <span class="muted">(예산 집행 현황 — 품의 › 예산)</span></label>
    <select class="field" id="pcProjectSel" data-pj="sel">${opts.map(([v, n]) => `<option value="${esc(v)}"${v === (st.form.projectId || '') ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>
    <div id="pcLeftBox">${leftHTML()}</div></div>`;
}
/* 초안 카드: [에듀파인에 올렸어요] — 누르면 예산 탭에서 집행 */
function postHTML() {
  if (!st.draft) return '';
  const l = BM.listLedger().find(x => x.id === st.id), p = BM.listProjects().find(x => x.id === st.form.projectId);
  const pj = p ? `<span class="muted">사업 「${esc(p.name)}」</span>` : '';
  if (l && l.posted) return `<p class="pc-posted" id="pcPosted"><b>✓ 에듀파인에 올림</b> · ${esc(mdDay(l.postedAt))} · ${won(l.amount)}원 ${pj}<button class="btn text tiny" type="button" data-pc="unpost">풀기</button></p>`
    + (l.now != null ? `<p class="pc-posted muted" id="pcPostedNow">올린 뒤 금액이 바뀌었어요(${won(l.amount)} → ${won(l.now)}) <button class="btn text tiny" type="button" data-pc="repost">다시 올림 표시</button></p>` : '') + leftHTML();
  return `<p class="pc-posted"><button class="btn" type="button" data-pc="post">에듀파인에 올렸어요</button>${pj}<span class="muted">누르면 품의 › 예산에서 집행으로 셈해요</span></p>${leftHTML()}`;
}
/* 계획서·행사계획에서 온 사업을 예산 사업으로 등록할지 묻는 카드 */
const regHTML = () => (st.regAsk ? `<div class="banner info pc-regcard" id="pcReg"><span class="grow">이 계획서를 예산 사업으로 등록할까요? 「${esc(st.regAsk.name)}」${st.regAsk.amount ? ` 예산 ${won(st.regAsk.amount)}원` : ''}</span>
  <button class="btn primary tiny" type="button" data-pc="regYes">등록</button><button class="btn text tiny" type="button" data-pc="regNo">아니요</button></div>` : '');
const planTitleOf = rel => { const q = /「([^」]+)」/.exec(String(rel || '')); return q ? q[1].trim() : ''; };
/* 읽은 관련(계획서 제목)·사업명에 맞는 사업이 없으면 등록 카드 */
function askRegister(name, amount) {
  const n = String(name || '').trim(), key = BM.planKey(n);
  if (!n || key.length < 2 || BM.listProjects().some(p => p.planKey === key || BM.planKey(p.name) === key)) return;
  st.regAsk = { name: n, amount: Math.max(0, Math.round(amount || 0)), key };
}
function newProject(pre = {}) {
  projectSheet({ name: pre.name || planTitleOf(st.form.related) || st.form.project || '', amount: pre.amount != null ? pre.amount : sumItems(st.form.items), ...(pre.key ? { planKey: pre.key } : {}) }, p => {
    st.regAsk = null; st.form.projectId = p.id; st.form.projectSet = true; save(); syncLedger(st, true);
    if (curTab === 'new' && box && box.isConnected) render();
  });
}
/* [자세히 고치기] 열림(학년도와 상관없이 기억) */
const VIEW_KEY = 'purchase:view';
let moreOnce = false; // 템플릿·최근 작성(초안 없음)을 불러올 때 그 그리기에서만 펼침(기억하지 않음)
const viewFull = () => get(VIEW_KEY, 'simple') === 'full' || moreOnce;
const localDay = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
// AI가 되면 빈 목적은 빠진 칸이 아님(초안 때 AI가 짐작, 위 칩과 같게)
const checks = () => checkPurchase(st.form, { limit: getPurchaseLimit(), meetCap: getMeetCap(), guessPurpose: ai.ready() });

/* 다른 화면(견적서·템플릿·최근 작성·행사계획)이 쓰는 입구 */
export const getForm = () => JSON.parse(JSON.stringify(st.form));
export const getDraft = () => (st.draft ? { ...st.draft } : null);
export function setForm(form) { st.form = normForm(form); save(); if (curTab === 'new' && box && box.isConnected) render(); }
/* 행사계획에서 [품의로 이어 가기] (P-10): 종류 「행사 운영」으로 칸을 채우고 품의 › 새 품의로 감.
   초안 없이 쓰던 품의가 있으면 [새로 쓰기]처럼 먼저 물어봄(초안이 있으면 최근 작성에 남기고 바로) */
export function openPurchase(prefill) {
  const pre = prefill || {}, form = normForm({ ...emptyForm('event'), ...pre, type: 'event', typeSet: true });
  swapTo({ id: newId(), form, draft: null }, { onlyIfLost: true, done: () => {
    // 행사계획에서 넘어오면: 맞는 예산 사업이 없을 때 등록할지 물음(예산 = 고른 안 합계, 없으면 행사 예산 칸의 숫자)
    if (st.form === form && pre.project) { askRegister(pre.project, sumItems(form.items) || BM.firstWon(pre.budgetText)); save(); if (curTab === 'new' && box && box.isConnected) put(box.querySelector('#pcRegBox'), regHTML()); }
  } });
}
export function setDraft(draft) { st.draft = normDraft(draft, st.form); save(); if (curTab === 'new' && box && box.isConnected) renderDraft(); }

/* ---------- 그리기 ---------- */
function field(key, label, { req, ph, wide, area } = {}) {
  const id = 'pc' + key[0].toUpperCase() + key.slice(1);
  const attrs = `class="field" id="${id}" data-k="${key}" placeholder="${esc(ph || '')}" autocomplete="off"`;
  return `<label class="pc-f${wide ? ' wide' : ''}"><span class="lab">${label}${req ? ' <b class="req" aria-hidden="true">*</b>' : ''}</span>`
    + (area ? `<textarea ${attrs} rows="2">${esc(st.form[key])}</textarea>` : `<input ${attrs} value="${esc(st.form[key])}">`) + '</label>';
}
const LEC = () => st.form.type === 'lecturer';
const COLS = () => (LEC() ? { name: '강사(역할)', unit: '단위', qty: '시간', price: '시간당 단가' } : { name: '품명', unit: '단위', qty: '수량', price: '단가(원)' });
function itemRow(it, i) {
  const c = COLS();
  const inp = (f, ph, mode) => `<input class="field" data-item="${i}" data-f="${f}" value="${esc(it[f])}" placeholder="${ph}" aria-label="${i + 1}번째 품목 ${ph}" autocomplete="off"${mode ? ` inputmode="${mode}"` : ''}>`;
  const amt = cleanItems([it]).length ? won(itemAmount(cleanItems([it])[0])) : '';
  return `<div class="pc-irow${fresh.has(it) ? ' new' : ''}" data-row="${i}">${inp('name', LEC() ? '강사(역할) 예) 외부 강사 1' : '품명')}${inp('spec', '규격')}${inp('unit', defaultUnit(st.form.type))}${inp('qty', c.qty, 'decimal')}${inp('price', c.price, 'numeric')}`
    + (showVendor() ? inp('vendor', '구입처') : '')
    + `<span class="pc-amt num" data-amt="${i}">${amt}</span>`
    + `<button class="icon-btn pc-del" type="button" data-pc="delItem" data-i="${i}" aria-label="${i + 1}번째 품목 빼기" title="빼기">${ico('x')}</button></div>`;
}
const showVendor = () => st.form.items.some(it => String(it.vendor || '').trim());
const itemsHTML = () => `<div class="pc-irow pc-ihead" aria-hidden="true"><span data-h="name">${COLS().name}</span><span data-h="spec">규격</span><span data-h="unit">단위</span><span data-h="qty">${COLS().qty}</span><span data-h="price">${COLS().price}</span>${showVendor() ? '<span data-h="vendor">구입처</span>' : ''}<span data-h="amt">금액</span></div>`
  + st.form.items.map(itemRow).join('');
let fresh = new Set(); // 방금 넣은 품목 줄 (잠깐 노랗게)

/* 종류별 계산 도우미 (스펙 4.2) */
function whHTML() {
  return cleanItems(st.form.items).map((it, i) => {
    const w = withholding(itemAmount(it), st.form.income);
    return `<li data-wh="${i}">${esc(it.name)} ${won(itemAmount(it))}원 → ${w.tax == null ? esc(w.note) : `원천징수(참고) ${won(w.tax)}원 · 실지급 ${won(w.net)}원 <span class="muted">(${esc(w.note)})</span>`}</li>`;
  }).join('');
}
function helperHTML() {
  const t = st.form.type;
  if (t === 'lecturer') return `<div class="pc-helper"><label class="pc-f"><span class="lab">소득 구분</span><select class="field" id="pcIncome" data-k="income">${INCOME.map(([v, l]) => `<option value="${v}"${st.form.income === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <ul class="pc-wh" id="pcWh">${whHTML()}</ul>
      <p class="muted" style="margin:0">원천징수는 참고용이에요(행정실 확인). 강의 확인서·지급 내역서는 강의 뒤 지출 때 붙여요. 주민번호·계좌는 행정실에 따로 내요.</p></div>`;
  if (t === 'meeting') return `<div class="pc-helper"><div class="row pc-meet"><label class="cls-inline">인원 <input class="field num" id="pcMeetPeople" type="number" min="1" inputmode="numeric"></label>×
      <label class="cls-inline">1인 단가 <input class="field num" id="pcMeetPrice" type="number" min="0" inputmode="numeric"></label>×
      <label class="cls-inline">횟수 <input class="field num" id="pcMeetTimes" type="number" min="1" value="1" inputmode="numeric"></label>
      <button class="btn text" type="button" data-pc="meetAdd">품목에 넣기</button></div>
      <p class="muted" style="margin:0">1인 상한 ${won(getMeetCap())}원(설정 › 품의 기준) · 교육청·학교마다 달라요. 행정실 확인</p></div>`;
  return `<div class="pc-helper"><label class="switch"><input type="checkbox" id="pcVat" data-k="vat"${st.form.vat ? ' checked' : ''}>단가는 부가세 포함이에요</label>
      <p class="muted pc-qnote" id="pcQuoteNote">${esc(quoteNote(sumItems(st.form.items), st.form.vat).text)}</p></div>`;
}
const hintsHTML = () => `<span class="muted">추천</span>${budgetHints(st.form).map(h => `<button class="chip pc-hint-chip" type="button" data-budget-hint="${esc(h)}">${esc(h)}</button>`).join('')}<span class="muted">참고용 · 행정실 확인</span>`;
/* 붙임 체크리스트: 지출품의서 1부는 늘 1번 */
function attachHTML() {
  const list = ATTACH[st.form.type] || ATTACH.goods;
  return `<div class="pc-attach" id="pcAttach"><span class="lab">붙임</span>
    <label class="pc-chk"><input type="checkbox" checked disabled> 지출품의서 1부 <span class="muted">(늘 1번)</span></label>
    ${list.map(a => `<label class="pc-chk"><input type="checkbox" data-attach="${a.id}"${st.form.attach.includes(a.id) ? ' checked' : ''}> ${esc(a.label)}</label>`).join('')}
    ${st.form.attachMore.map((x, i) => `<span class="pc-chk">${esc(x)} <button class="icon-btn tiny" type="button" data-attach-del="${i}" aria-label="${esc(x)} 빼기">${ico('x')}</button></span>`).join('')}
    <div class="row pc-attach-add"><input class="field" id="pcAttachMore" placeholder="다른 붙임 서류 (예: 참고 자료)" autocomplete="off"><button class="btn text" type="button" data-pc="attachAdd">+ 붙임 더하기</button></div></div>`;
}

/* 쓰던 칸(초점·커서): 다시 그린 뒤 같은 칸에 돌려줌. own: 저장하지 않는 칸(넣기 칸·붙임 더하기 등)이라 글도 돌려줌 */
function focusOf() {
  const el = document.activeElement;
  if (!box || !el || !box.contains(el) || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return null;
  const d = el.dataset;
  const sel = el.id ? `#${el.id}` : d.item != null && d.f ? `[data-item="${d.item}"][data-f="${d.f}"]` : d.attach ? `[data-attach="${d.attach}"]` : '';
  if (!sel) return null;
  let a = null, b = null;
  try { a = el.selectionStart; b = el.selectionEnd; } catch (e) { /* 커서가 없는 칸 */ }
  return { sel, a, b, value: el.value, own: !(d.k || d.d || d.item != null) };
}
function refocus(f) {
  const el = f && box && box.querySelector(f.sel);
  if (!el || el === document.activeElement) return;
  if (f.own && el.type !== 'checkbox') el.value = f.value;
  el.focus({ preventScroll: true });
  try { if (f.a != null) el.setSelectionRange(f.a, f.b); } catch (e) { /* 커서가 없는 칸 */ }
}

/* 관련 칸 안내(비우면 「…」): 칸을 비웠을 때 들어갈 기본값(사업명·종류를 따름). 칸에 친 글을 따라가지 않음 —
   예전에는 관련 칸에 치는 동안 그 칸의 안내 글이 글자마다 바뀌었음(한글 조합 중에 치는 칸의 속성이 바뀜) */
const relatedPh = () => `비우면 「${relNow({ ...st.form, related: '' })}」`;
/* 칸 둘레 글·HTML은 바뀔 때만 다시 씀(글자마다 산출 내역·확인 목록·칩을 통째로 다시 그리지 않게, 누르는 칩이 바뀌어 첫 누름이 먹히지 않게) */
const drawn = new WeakMap();
function put(el, html) { if (el && drawn.get(el) !== html) { el.innerHTML = html; drawn.set(el, html); } }
function putText(el, t) { if (el && el.textContent !== t) el.textContent = t; }

function render() {
  if (!box) return;
  // 넣기 칸에 쓰던 글, 쓰던 칸의 초점·커서는 다시 그려도 그대로(AI가 초안을 쓰거나 캡처를 읽는 동안 친 글)
  const ta0 = box.querySelector('#pcIntake'), intake = ta0 ? ta0.value : '', typing = focusOf();
  const t = typeOf(st.form.type), ex = t.example;
  const html = `<div class="m-page pc-page">
    <div class="m-head m-head-row"><div><h2>새 품의</h2>${introHTML('purchase', '사려는 것·견적서를 넣으면 에듀파인에 붙여넣을 초안을 써요.')}</div>
      <div class="m-head-act">${aiRowHTML('purchase')}</div></div>
    <div class="pc-type-row"><div class="seg pc-types" role="radiogroup" aria-label="품의 종류">${TYPES.map(x => `<button type="button" role="radio" data-pctype="${x.id}" aria-pressed="${x.id === t.id}" aria-checked="${x.id === t.id}">${x.label}</button>`).join('')}</div>
      <div class="row pc-head-act"><button class="btn" type="button" data-pc="saveTpl">템플릿으로 저장</button><button class="btn text" type="button" data-pc="fresh">새로 쓰기</button></div></div>
    <p class="muted pc-hint" id="pcHint">${esc(t.hint)}</p>
    <div id="pcRegBox">${regHTML()}</div>
    <div class="pc-grid">
      <section class="pc-card" aria-labelledby="pcMemoH">
        <h3 id="pcMemoH">메모</h3>
        <div class="pc-intake" id="pcIntakeBox">
          <label class="lab" for="pcIntake">사려는 것·견적서를 넣으세요</label>
          <textarea class="field" id="pcIntake" rows="4" placeholder="예) 3학년 과학 실험 알코올램프 10개 5,000원, 다음 주 화요일 과학실&#10;엑셀·견적서 파일, 장바구니 캡처도 붙여넣거나 끌어 놓으면 돼요"></textarea>
          <div class="row"><button class="btn primary" type="button" data-pc="go" ${busy ? 'disabled' : ''}>${busy ? '<span class="spin"></span>쓰는 중…' : '초안 만들기'}</button>
            <button class="btn text" type="button" data-pc="intake">칸에만 넣기</button><button class="btn text" type="button" data-pc="intakeFile">파일 고르기</button>
            <input type="file" id="pcIntakeFile" accept=".xlsx,.csv,.hwp,.hwpx,.docx,.txt,.pdf,.png,.jpg,.jpeg,.webp" hidden><span class="muted" id="pcIntakeMsg" role="status">${intakeBusy ? INTAKE_BUSY : ''}</span></div>
          <p class="muted pc-intake-note">${st.form.type === 'lecturer' ? '강사 수당은 강사 이름이 AI로 가지 않게 앱이 글만 읽어요(캡처·사진은 읽지 않아요).' : '목적·일시·장소도 글에 있으면 채워요.'} 이미 쓴 칸은 덮지 않아요.</p>
          ${aiNoteHTML(st.form.type === 'lecturer' ? '품의 칸의 글만 보내요. 강사 이름·전화번호는 가려서 보내요.' : '넣은 글·견적서·캡처와 품의 칸을 보내요. 글 속 사람 이름·전화번호는 가려서 보내요(캡처는 그대로 가요).')}
        </div>
        <details class="pc-more" id="pcMore"${viewFull() ? ' open' : ''}><summary>자세히 고치기 <span class="muted">관련·사업명·목적·일시·대상·장소·예산 과목·품목·붙임</span></summary>
        <div class="pc-fields">
          ${projectHTML()}
          ${field('related', '관련 (계획·공문)', { ph: relatedPh(), wide: true })}
          ${field('project', '사업명', { ph: '예) ' + ex.project, wide: true })}
          ${field('purpose', '목적', { req: true, ph: '예) ' + ex.purpose, wide: true })}
          ${field('date', '일시', { ph: '예) ' + ex.date })}
          ${field('target', '대상', { ph: '예) ' + ex.target })}
          ${field('place', '장소', { ph: '예) ' + ex.place })}
          ${field('total', '총액 (선택)', { ph: '맞춰 볼 금액이 있으면' })}
          <div class="pc-f wide"><label class="lab" for="pcBudget">예산 과목</label>
            <div class="pc-budget"><input class="field" id="pcBudget" data-k="budget" value="${esc(st.form.budget)}" placeholder="예) 교육과정 운영 > 교과 운영비" autocomplete="off">
            <label class="switch pc-unknown"><input type="checkbox" id="pcBudgetUnknown" data-k="budgetUnknown" ${st.form.budgetUnknown ? 'checked' : ''}>모르겠어요 · 행정실 확인</label></div>
            <div class="pc-hints" id="pcBudgetHints">${hintsHTML()}</div></div>
        </div>
        <div class="pc-sub"><span class="lab">품목 <b class="req" aria-hidden="true">*</b></span></div>
        ${helperHTML()}
        <div class="pc-items${showVendor() ? ' has-vendor' : ''}" id="pcItems">${itemsHTML()}</div>
        <div class="row pc-iact"><button class="btn text" type="button" data-pc="addItem">+ 품목 더하기</button><span class="grow"></span><b class="pc-sum num" id="pcSum">합계 ${won(sumItems(st.form.items))}원</b></div>
        ${attachHTML()}
        ${field('memo', '메모 (선택)', { ph: '그 밖에 초안에 넣을 내용', wide: true, area: true })}
        <div class="row pc-go"><button class="btn primary" type="button" data-pc="draft" ${busy ? 'disabled' : ''}>${busy ? '<span class="spin"></span>쓰는 중…' : '초안 만들기'}</button></div>
        </details>
      </section>
      <section class="pc-card pc-draft" id="pcDraftCard" aria-labelledby="pcDraftH"></section>
    </div>
  </div>`;
  keepFiles(box, () => { box.innerHTML = html; }); // 파일 고르기 창이 열린 채 다시 그려도 고른 파일이 들어가게(core/keep-files.js)
  renderDraft();
  syncReason();
  if (tried) markBad(checks());
  const ta = box.querySelector('#pcIntake');
  if (ta && intake) ta.value = intake;
  refocus(typing);
}

function calcHTML() {
  const items = cleanItems(st.form.items);
  const unit = it => String(it.unit || '').trim() || defaultUnit(st.form.type), v = showVendor();
  return `<table class="pc-calc" id="pcCalc"><thead><tr><th>품명</th><th>규격</th><th>단위</th><th>수량</th><th>단가</th><th>금액</th>${v ? '<th>구입처</th>' : ''}</tr></thead><tbody>`
    + items.map(it => `<tr><td>${esc(it.name)}</td><td>${esc(it.spec)}</td><td>${esc(unit(it))}</td><td class="n">${won(toNumber(it.qty))}</td><td class="n">${won(toNumber(it.price))}</td><td class="n">${won(itemAmount(it))}</td>${v ? `<td>${esc(it.vendor)}</td>` : ''}</tr>`).join('')
    + `</tbody><tfoot><tr><td colspan="5">합계</td><td class="n">${won(sumItems(st.form.items))}</td>${v ? '<td></td>' : ''}</tr></tfoot></table>`
    + `<p class="muted pc-basis">산출 근거: ${items.map(it => esc(basisLine(it, st.form.type))).join(' / ')}</p>`;
}

function checksHTML() {
  if (!tried && !st.draft) return '';
  const r = checks();
  const li = (cls, text) => `<li class="${cls}">${esc(text)}</li>`;
  const out = [];
  if (r.missing.length) out.push(li('err', `${viewFull() ? '빨간색 칸을' : '[자세히 고치기]에서'} 채워 주세요: ${r.missing.map(k => LABEL[k]).join('·')}`));
  if (r.personal.length) out.push(li('err', `개인정보는 넣지 말아 주세요 (${r.personal.map(k => LABEL[k]).join('·')})`));
  r.warnings.forEach(w => out.push(li('warn', w)));
  const lf = leftInfo();
  if (lf && lf.after < 0) out.push(li('warn', `사업 「${lf.p.name}」 남은 예산보다 ${won(-lf.after)}원 많아요`));
  r.oks.forEach(o => out.push(li('ok', o)));
  return `<h4 class="pc-checks-h">확인 목록</h4><ul class="pc-checks" id="pcChecks">${out.join('')}</ul>`;
}

/* 초안 위 「확인할 것」: 누르면 [자세히 고치기]의 그 칸으로 */
// 사유의 관련을 일부러 비웠으면 「관련 · 기본값으로 넣음」은 맞지 않으니 보이지 않음
const chipsHTML = () => [...confirmChips(st.form, checks(), st.form.guessed),
  // 예산 사업이 있는데 이 품의의 사업을 고르지 않았음
  ...(!st.form.projectId && !st.form.projectSet && BM.listProjects().length ? [{ key: 'budgetProject', text: '사업 · 골라 주세요', level: 'info' }] : [])]
  .filter(c => !(c.key === 'related' && st.draft && relatedOf(st.draft.reason) === ''))
  .map(c => `<button type="button" class="chip pc-chip ${c.level}" data-chip="${c.key}">${esc(c.text)}</button>`).join('');
function openMore() {
  const d = box && box.querySelector('#pcMore');
  if (d && !d.open) d.open = true;
  set(VIEW_KEY, 'full');
}
function goChip(key) {
  openMore();
  let el = null;
  if (key === 'items') {
    const i = st.form.items.findIndex(it => String(it.name || '').trim() && !(toNumber(it.qty) > 0 && toNumber(it.price) > 0));
    el = box.querySelector(`[data-item="${Math.max(0, i)}"][data-f="${i >= 0 && !(toNumber(st.form.items[i].qty) > 0) ? 'qty' : 'price'}"]`);
  } else if (key === 'budgetProject') el = box.querySelector('#pcProjectSel');
  else if (key) el = box.querySelector(`[data-k="${key}"]`);
  if (el) { el.scrollIntoView({ block: 'center' }); el.focus(); }
}
/* 에듀파인에 차례로 붙여넣기 (Windows 앱, 스펙 2026-11-03 3장): 산출 내역은 칸마다(기본) 또는 표 한 번에 */
const queueCalc = () => (get('queueCalc', 'cells') === 'table' ? 'table' : 'cells');
const queueHTML = () => (canQueue() ? `<div class="pc-queue row"><button class="btn primary" type="button" data-pc="queue">에듀파인에 차례로 붙여넣기</button>
    <span class="seg" role="radiogroup" aria-label="산출 내역 넣는 방식">${[['cells', '산출 내역 칸마다'], ['table', '표 한 번에']].map(([k, l]) => `<button type="button" role="radio" data-qcalc="${k}" aria-pressed="${queueCalc() === k}" aria-checked="${queueCalc() === k}">${l}</button>`).join('')}</span></div>
  <p class="muted" style="margin:0">에듀파인(브라우저)에서 칸을 누르고 Ctrl+V 할 때마다 제목 → 품의 사유 → 산출 내역이 차례로 들어가요. 저장은 선생님이 눌러 주세요.</p>` : '');
function renderDraft() {
  const card = box && box.querySelector('#pcDraftCard');
  if (!card) return;
  const d = st.draft;
  const copyBtn = (k, label) => `<button class="btn text pc-copy" type="button" data-copy="${k}">${label}</button>`;
  const mark = f => (openRv(f) ? ' rv-mark' : '');
  card.innerHTML = `<h3 id="pcDraftH">에듀파인에 붙여넣을 초안</h3>
    ${msg ? `<div class="banner err" id="pcMsg" role="alert"><span class="grow">${esc(msg)}</span></div>` : ''}
    ${d ? `<div class="pc-chips" id="pcChips">${chipsHTML()}</div><div id="pcRvState">${rvStateHTML()}</div>
      <div class="pc-out"><div class="pc-out-h"><label class="lab" for="pcTitle">제목</label>${copyBtn('title', '복사')}</div>
        <input class="field${mark('title')}" id="pcTitle" data-d="title" value="${esc(d.title)}" autocomplete="off">
        <div id="pcRvTitle">${rvHTML('title')}</div></div>
      <div class="pc-out"><div class="pc-out-h"><label class="lab" for="pcReason">품의 사유</label>${copyBtn('reason', '복사')}</div>
        <textarea class="field${mark('intro')}" id="pcReason" data-d="reason" rows="12">${esc(d.reason)}</textarea>
        <div id="pcRvIntro">${rvHTML('intro')}</div>
        <div id="pcResyncBox">${resyncHTML()}</div></div>
      <div class="pc-out"><div class="pc-out-h"><span class="lab">산출 내역</span>${copyBtn('calc', '표 복사')}</div>
        <div class="pc-calc-wrap" id="pcCalcWrap">${calcHTML()}</div></div>
      <div class="row">${exportButton('data-pc="export"')}</div><div id="pcPostBox">${postHTML()}</div>${queueHTML()}`
    : `<p class="muted pc-empty">${busy ? '<span class="spin"></span> AI가 제목과 품의 사유를 쓰고 있어요…' : '사려는 것·견적서를 넣고 [초안 만들기]를 누르면 제목·품의 사유·산출 내역을 써요. 금액과 합계는 앱이 계산해요.'}</p>`}
    <div id="pcChecksBox">${checksHTML()}</div>`;
}

/* ---------- 검토 AI (업무별 AI › 품의에서 켰을 때) ---------- */
const RV_LABEL = { title: '제목', intro: '품의 사유 첫 문장' };
const openRv = f => (st.draft && st.draft.rv ? st.draft.rv.find(x => x.field === f && !x.done) : null);
function rvHTML(f) {
  const r = openRv(f);
  if (!r) return '';
  return opinionHTML({ title: RV_LABEL[f], main: f === 'title' ? st.draft.title : firstPara(st.draft.reason), alt: r.fix, why: r.problem, use: f, keep: f });
}
const rvStateHTML = () => (st.draft && rvBusy === st.draft ? '<p class="muted rv-busy"><span class="spin"></span> 검토 AI가 제목과 첫 문장을 살펴보고 있어요. 초안은 그대로 고칠 수 있어요…</p>' : '')
  + (st.draft && rvFail === st.draft ? `<p class="rv-fail" role="status">${REVIEW_FAIL} 초안은 그대로 쓸 수 있어요.</p>` : '');
function updateRv() {
  if (!box) return;
  const s = box.querySelector('#pcRvState');
  if (s) s.innerHTML = rvStateHTML();
  for (const [f, at, inp] of [['title', '#pcRvTitle', '#pcTitle'], ['intro', '#pcRvIntro', '#pcReason']]) {
    const el = box.querySelector(at); if (el) el.innerHTML = rvHTML(f);
    const i = box.querySelector(inp); if (i) i.classList.toggle('rv-mark', !!openRv(f));
  }
}
/* 손으로 고친 칸의 아직 고르지 않은 의견은 지움(화면은 paintDraft에서) */
let rvDirty = false;
function dropRv(f) {
  if (!openRv(f)) return;
  st.draft.rv = st.draft.rv.filter(x => x.field !== f || x.done);
  rvDirty = true;
}
/* 초안 뒤 한 번: 메인에 보낸 메모와 제목·첫 문장을 검토 AI가 봄. 검토 중에 고친 칸·바뀐 초안의 의견은 버림 */
async function runReview(memo) {
  const d = st.draft;
  if (!d || !pick('purchase', 'review')) return;
  const sent = { title: d.title, intro: d.intro };
  rvBusy = d; rvFail = null; updateRv();
  const v = await reviewJSON('purchase', purchaseReviewPrompt(memo, sent), { valid: x => Array.isArray(x) || !!(x && Array.isArray(x.items)) });
  if (rvBusy === d) rvBusy = null;
  if (v && v.error) rvFail = d;
  else if (v && st.draft === d) {
    const now = { title: d.title, intro: firstPara(d.reason) };
    // 첫 문장 고침도 한 문장·「다음과 같이」 없이(초안 첫 문장과 같은 다듬기)
    d.rv = normPurchaseReview(v).map(x => (x.field === 'intro' ? { ...x, fix: shortIntro(x.fix) } : x)).filter(x => x.fix && now[x.field] === sent[x.field] && x.fix !== sent[x.field]);
    save();
  }
  if (curTab === 'new' && box && box.isConnected) updateRv();
}
/* 사유의 첫 문단만 바꿈 (가~붙임은 그대로) */
const replaceFirst = withIntro;

/* 입력이 바뀌면 금액·합계·확인 목록·산출 내역만 고쳐 그림 (입력 칸은 다시 그리지 않음 — 한글 입력이 끊기지 않게) */
function live() {
  if (!box) return;
  putText(box.querySelector('#pcSum'), `합계 ${won(sumItems(st.form.items))}원`);
  st.form.items.forEach((it, i) => putText(box.querySelector(`[data-amt="${i}"]`), cleanItems([it]).length ? won(itemAmount(cleanItems([it])[0])) : ''));
  put(box.querySelector('#pcCalcWrap'), calcHTML());
  put(box.querySelector('#pcChecksBox'), checksHTML());
  putText(box.querySelector('#pcQuoteNote'), quoteNote(sumItems(st.form.items), st.form.vat).text);
  put(box.querySelector('#pcWh'), whHTML());
  put(box.querySelector('#pcBudgetHints'), hintsHTML());
  put(box.querySelector('#pcChips'), chipsHTML());
  put(box.querySelector('#pcLeftBox'), leftHTML());
  put(box.querySelector('#pcPostBox'), postHTML());
  put(box.querySelector('#pcRegBox'), regHTML());
  const ps = box.querySelector('#pcProjectSel');
  if (ps && document.activeElement !== ps && ps.value !== (st.form.projectId || '')) ps.value = st.form.projectId || '';
  // 관련 칸 안내(비우면 「…」)도 사업명·종류를 따라
  const rf = box.querySelector('#pcRelated'), ph = relatedPh();
  if (rf && rf.placeholder !== ph) rf.placeholder = ph;
  syncReason();
  if (tried) markBad(checks());
}
/* 초안 뒤 입력이 바뀌면: 손대지 않은 사유는 가~붙임을 다시 맞추고, 손으로 고친 사유는 [사유 다시 맞추기]만 보임 */
// 손대지 않은 사유는 관련 줄까지 통째로 맞는지 봄(관련 칸을 고치면 첫 줄도 다시 맞춤)
const tailOk = () => !st.draft || st.draft.reason === compose(st.draft.intro, st.form);
// 줄 앞 공백은 보지 않음(예전 꼴의 들여쓰기 없는 「가.」도 같은 것으로)
const flat = s => String(s || '').replace(/^[ \t]+/gm, '');
/* [사유 다시 맞추기]에서 그대로 살릴 손으로 쓴 머리(「1. 근거:」·여러 줄 관련·지운 관련 줄 — ownHead).
   그 뒤 관련 칸에 새 관련을 쓰면 칸의 관련으로(null) */
function keptHead() {
  const d = st.draft, h = d ? ownHead(d.reason) : null;
  return h != null && !(String(st.form.related || '').trim() && !sameRel(d.rel, st.form)) ? h : null;
}
/* [사유 다시 맞추기] 줄은 바뀔 때만 다시 씀(누르는 중인 단추가 바뀌어 첫 누름이 먹히지 않게) */
function putResync() { const rb = box && box.querySelector('#pcResyncBox'), h = resyncHTML(); if (rb && rb.innerHTML !== h) rb.innerHTML = h; }
function resyncHTML() {
  const d = st.draft;
  if (!d || !d.edited) return '';
  // 예전(0.33·0.34)에 맞춘 초안은 그때 꼴(oldTails)과도 견줌 — 꼴만 바뀐 것을 「품목·붙임이 바뀌었어요」로 보지 않게
  const tail = ![reasonTail(st.form), ...oldTails(st.form)].some(t => flat(d.tail) === flat(t)), rel = !sameRel(d.rel, st.form) && keptHead() == null;
  return tail || rel ? `<p class="muted pc-resync">${tail ? '품목·붙임' : '관련'}이 바뀌었어요 <button class="btn text tiny" type="button" data-pc="resync">사유 다시 맞추기</button></p>` : '';
}
/* 앱이 다시 맞춘 사유를 칸에: 커서가 사유 칸에 있어도 바꿈(화면과 저장이 같게). 커서는 같은 글자 뒤에.
   사유 칸에서 한글을 조합하는 중(imeEl)이면 조합이 끊기지 않게 칸은 조합을 마친 뒤 바꿈(lagEl, 그때 칸 글 lagBase) */
let imeEl = null, lagEl = null, lagBase = '';
function putReason(ta, v) {
  if (!ta || ta.value === v) return;
  if (document.activeElement !== ta) { ta.value = v; return; }
  if (imeEl === ta) { if (lagEl !== ta) lagBase = ta.value; lagEl = ta; return; }
  const old = ta.value, a = ta.selectionStart, b = ta.selectionEnd, top = ta.scrollTop;
  let p = 0; while (p < old.length && p < v.length && old[p] === v[p]) p++;
  let s = 0; while (s < old.length - p && s < v.length - p && old[old.length - 1 - s] === v[v.length - 1 - s]) s++;
  const at = i => {
    if (i <= p) return i;
    if (i >= old.length - s) return v.length - (old.length - i);
    // 바뀐 곳 사이(관련 줄과 가~ 줄이 함께 바뀜): 커서가 있던 줄을 새 글에서 찾아 그 줄의 같은 자리
    const ls = old.lastIndexOf('\n', i - 1) + 1, le = old.indexOf('\n', i), line = old.slice(ls, le < 0 ? old.length : le), j = line.trim() ? v.indexOf(line) : -1;
    return j >= 0 ? j + i - ls : Math.min(v.length, Math.max(p, v.length - (old.length - i)));
  };
  ta.value = v;
  try { ta.setSelectionRange(at(a), at(b)); } catch (e) { /* 커서가 없는 칸 */ }
  ta.scrollTop = top;
}
/* 조합을 마치면: 손대지 않은 사유는 앱이 맞춘 사유에 그동안 고친 첫 문장·관련만, 손으로 고친 사유는 칸 글에 앱이 맞춘 관련만 얹어 보이고 친 것처럼 처리 */
function catchUp(ta) {
  // 조합은 끝났으니 imeEl도 비움(putReason이 다시 기다리지 않아 아래 input이 이리 되돌아오지 않음)
  const base = lagBase; lagEl = null; lagBase = ''; if (imeEl === ta) imeEl = null;
  if (!st.draft || !box || !box.contains(ta)) return;
  const v = ta.value, d = st.draft;
  let next = d.edited ? withRelated(v, d.rel) : d.reason;
  if (!d.edited) {
    if (introOf(v) !== introOf(base)) next = withIntro(next, introOf(v));
    const r = relatedOf(v);
    if (r != null && r !== relatedOf(base)) next = withRelated(next, r);
  }
  putReason(ta, next);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}
document.addEventListener('compositionstart', e => { if (e.target && e.target.id === 'pcReason') imeEl = e.target; });
document.addEventListener('compositionend', e => { if (e.target !== imeEl) return; imeEl = null; if (lagEl === e.target) catchUp(e.target); });

/* 한글 조합 중(입력기가 자모로 글자를 만드는 중)에는 칸 값만 st에 받아 두고, 저장과 화면 고치기(합계·산출 내역·확인 목록·칩·사유 맞추기)는 미룸.
   예전에는 자모마다(조합 중 input마다) 이것을 다 해서 Windows 앱(WebView2)에서 입력기 창이 왼쪽 위에 뜨고 글자가 한 박자 늦게 들어갔음
   (선생님 알림 2026-11-17). 미룬 일(held)은 조합을 마친 뒤 다음 음절 조합이 바로 이어지지 않으면, 치다 멈추면(HOLD_MS),
   칸을 떠나면, 창을 닫거나 학년도를 옮기기 전(onFlush)에 한 번 함. 단추를 누르는 중이면 뗀 뒤에(누르는 칩이 바뀌어 첫 누름이 먹히지 않게) */
const HOLD_MS = 600;
let held = null, heldT = 0, imeOn = null, pressing = false, afterPress = false;
function hold(el) { held = el; clearTimeout(heldT); heldT = setTimeout(() => settle(true), HOLD_MS); }
function unhold(el) { if (held === el) { held = null; clearTimeout(heldT); } }
const composing = () => !!(imeOn && imeOn.isConnected && document.activeElement === imeOn);
function settle(force = false) {
  if (!held || (!force && composing())) return;
  if (pressing) {
    // 뗀 것을 못 받으면(고르기 상자 목록이 열림 등) 1.5초 뒤에
    if (!afterPress) setTimeout(() => { if (afterPress) unpress(); }, 1500);
    afterPress = true; return;
  }
  const el = held; held = null; clearTimeout(heldT);
  save();
  if (!(curTab === 'new' && box && box.isConnected)) return;
  if (el.dataset.d && st.draft) paintDraft(el); else live();
}
document.addEventListener('compositionstart', e => { if (box && box.contains(e.target)) imeOn = e.target; });
document.addEventListener('compositionend', e => { if (imeOn === e.target) imeOn = null; if (held) setTimeout(() => settle(), 0); });
document.addEventListener('focusout', e => { if (imeOn === e.target) imeOn = null; if (held && held === e.target) settle(true); });
document.addEventListener('pointerdown', () => { pressing = true; }, true);
const unpress = () => { pressing = false; if (afterPress) { afterPress = false; setTimeout(() => settle(true), 0); } };
document.addEventListener('pointerup', unpress, true);
document.addEventListener('pointercancel', unpress, true);
onFlush(() => { if (held) { held = null; clearTimeout(heldT); save(); } });

/* 제목·사유 칸에 친 글 → st(화면은 건드리지 않음 — 조합 중에도 부름) */
function takeDraft(el) {
  st.draft[el.dataset.d] = el.value; st.draft.hand = true; // 손댄 초안은 다시 쓰기 전에 물음(askRedraft)
  if (el.dataset.d === 'reason') {
    const intro = firstPara(el.value), rel = relatedOf(el.value);
    // 「1. 관련:」 줄을 고쳤으면(다른 줄과 함께 고쳐도) 관련 칸으로 옮김 — 칸·칩·[사유 다시 맞추기]가 같은 관련을 봄.
    // 관련 글을 다 지웠으면 칸도 비움(기본값). 「1. 근거:」·여러 줄 관련처럼 손으로 쓴 머리(rel null)는 옮기지 않음
    if (rel != null && !sameRel(rel, st.form)) { st.form.related = rel; st.form.guessed = st.form.guessed.filter(k => k !== 'related'); }
    if (rel != null) st.draft.rel = rel;
    // 첫 문장(과 관련)만 고쳤으면(가~붙임은 앱이 만든 그대로) 계속 맞춤, 그 밖을 고쳤으면 손으로 고친 사유
    if (intro && el.value.trim() === compose(intro, st.form).trim()) { st.draft.intro = intro; st.draft.edited = false; st.draft.tail = reasonTail(st.form); }
    else st.draft.edited = true;
  }
  dropRv(el.dataset.d === 'title' ? 'title' : 'intro');
}
/* 제목·사유를 고친 뒤 둘레 화면: 관련 칸(사유에서 옮긴 관련)·칩·[사유 다시 맞추기]·검토 의견 */
function paintDraft(el) {
  if (!box) return;
  const rf = box.querySelector('#pcRelated'), rel = String(st.form.related || '');
  if (rf && document.activeElement !== rf && rf.value !== rel) rf.value = rel;
  put(box.querySelector('#pcChips'), chipsHTML());
  if (el.dataset.d === 'reason') putResync();
  if (rvDirty) { rvDirty = false; updateRv(); }
}
function syncReason() {
  if (!st.draft || !box) return;
  const ta = box.querySelector('#pcReason'), rel = relNow(st.form);
  if (!st.draft.edited && !tailOk()) {
    st.draft.reason = compose(st.draft.intro, st.form); st.draft.tail = reasonTail(st.form); st.draft.rel = rel;
    save();
    putReason(ta, st.draft.reason);
  } else if (st.draft.edited && !sameRel(st.draft.rel, st.form) && keptHead() == null) {
    // 손으로 고친 사유: 관련 칸(사업명)이 바뀌면 첫 줄만 따라 바꿈(가~ 손으로 고친 것은 그대로). 「1. 관련:」 줄이 없으면 [사유 다시 맞추기]
    const w = withRelated(st.draft.reason, rel);
    if (relatedOf(w) === rel) {
      st.draft.reason = w; st.draft.rel = rel;
      save();
      putReason(ta, w);
    }
  }
  putResync();
}

/* 빨간 칸: 바뀐 칸만 고침(치는 칸의 class를 글자마다 뺐다 넣지 않게) */
function markBad(r) {
  const want = new Set();
  for (const k of [...r.missing, ...r.personal]) {
    if (k === 'items') {
      // 개인정보가 든 칸만(품명·규격·단위·구입처), 품목이 없으면 첫 줄 품명
      const bad = r.personal.includes('items') ? st.form.items.flatMap((it, i) => ['name', 'spec', 'unit', 'vendor'].filter(f => findPersonal(it[f])).map(f => [i, f])) : [];
      (bad.length ? bad : [[0, 'name']]).forEach(([i, f]) => want.add(box.querySelector(`[data-item="${i}"][data-f="${f}"]`)));
    } else want.add(box.querySelector(`[data-k="${k}"]`));
  }
  want.delete(null);
  box.querySelectorAll('.field.bad').forEach(el => { if (!want.has(el)) el.classList.remove('bad'); });
  want.forEach(el => { if (!el.classList.contains('bad')) el.classList.add('bad'); });
}

function rerenderAttach() { const el = box && box.querySelector('#pcAttach'); if (el) el.outerHTML = attachHTML(); live(); }
function renderItems(focusRow) {
  const el = box.querySelector('#pcItems');
  if (el) { el.innerHTML = itemsHTML(); el.classList.toggle('has-vendor', showVendor()); }
  live();
  if (focusRow != null) { const f = box.querySelector(`[data-item="${focusRow}"][data-f="name"]`); if (f) f.focus(); }
}

/* ---------- 초안 만들기 (한 칸 → 바로 초안, 스펙 2026-11-02 3.2) ---------- */
/* text: 넣기 칸에 넣은 글(빈 칸·목적 짐작에 씀, 강사 수당은 보내지 않음) */
async function makeDraft({ text = '' } = {}) {
  if (busy) return;
  tried = true;
  const can = ai.ready();
  // 목적은 비어도 AI가 짐작해 씀(AI가 될 때)
  const r = checkPurchase(st.form, { limit: getPurchaseLimit(), meetCap: getMeetCap(), guessPurpose: can });
  markBad(r);
  msg = '';
  if (!r.canDraft) {
    renderDraft();
    if (r.missing.length || r.personal.length) openMore();
    const first = box.querySelector('.field.bad');
    if (first) first.focus();
    return;
  }
  if (!can) { renderDraft(); toast('초안을 쓸 AI를 먼저 정해 주세요'); if (window.SSAM && window.SSAM.ai) window.SSAM.ai.openSettings(); return; }
  // 제목·사유를 손으로 고쳤으면 먼저 물음(예전에는 [초안 만들기]를 다시 누르면 묻지 않고 바뀌고, 최근 작성도 같은 자리라 덮였음)
  if (st.draft && (st.draft.hand || st.draft.edited) && !(await askRedraft())) return;
  busy = true;
  setBusyUI();
  const mine = st; // 쓰는 중에 [새로 쓰기]·불러오기로 바뀌면 초안은 쓰던 품의에 붙여 최근 작성으로
  const filled = []; let retype = false; // AI가 채운 칸, 종류가 바뀜(다시 그려야 함)
  try {
    const form = getForm();
    const askType = !form.typeSet && form.type !== 'lecturer';
    const v = await ai.generateJSON(oneshotPrompt(form, text, { askType, today: localDay() }), {
      task: 'purchase',
      valid: x => x && typeof x.title === 'string' && x.title.trim() && typeof x.intro === 'string' && x.intro.trim()
    });
    const n = normOneshot(v, mine.form);
    // 빈 칸만 채우고 AI가 채운 칸은 표시, 선생님이 종류를 고르지 않았으면 AI가 본 종류로
    for (const [k, val] of Object.entries(relFields(n.fields))) if (!String(mine.form[k] || '').trim()) { mine.form[k] = val; filled.push(k); if (!mine.form.guessed.includes(k)) mine.form.guessed.push(k); }
    if (askType && !mine.form.typeSet && n.type && n.type !== mine.form.type && cleanItems(mine.form.items).length) { mine.form.type = n.type; mine.form.typeGuessed = true; mine.form.attach = (ATTACH[n.type] || []).filter(a => a.on).map(a => a.id); retype = true; }
    mine.draft = { title: n.title, intro: n.intro, reason: compose(n.intro, mine.form), edited: false, tail: reasonTail(mine.form), rel: relNow(mine.form) };
    if (st === mine) {
      save(); syncLedger(st, true);
      keepRecent();
      document.dispatchEvent(new CustomEvent('ssam:purchase-draft', { detail: { form: getForm(), draft: getDraft() } }));
      runReview(maskForAI(draftMemo(mine.form)));
      if (!String(mine.form.purpose || '').trim()) { msg = '무엇에 쓰는지 목적을 적어 주세요(자세히 고치기 › 목적).'; }
    } else {
      pushRecent({ id: mine.id, at: Date.now(), form: JSON.parse(JSON.stringify(mine.form)), draft: { ...mine.draft } });
      // 장부에도 예정으로(예전에는 「최근 작성」에만 들어가 그 품의를 열기 전까지 남은 예산에서 빠지지 않았음)
      syncLedger(mine, true);
      toast('쓰던 품의의 초안은 「최근 작성」에 넣었어요', 5000);
    }
  } catch (e) {
    if (st === mine) msg = ai.errorMessage(e && e.code, e);
  }
  busy = false;
  if (curTab === 'new' && box && box.isConnected) {
    // 다른 칸에 치고 있으면 다시 그리지 않고 초안과 AI가 채운 칸만 고침(한글 조합이 끊기지 않게). 종류가 바뀌었으면 다시 그림.
    // 다른 품의([새로 쓰기]·불러오기)면 지금 품의는 그대로라 단추·「쓰는 중」만 되돌림
    const typing = focusOf();
    if (st !== mine) { setBusyUI(); if (!st.draft) renderDraft(); }
    else if (typing && !retype) {
      for (const k of filled) { const el = box.querySelector(`[data-k="${k}"]`); if (el && el !== document.activeElement) el.value = st.form[k]; }
      setBusyUI(); renderDraft(); live(); refocus(typing);
    } else render();
    // 목적 칸으로 보내는 것은 치는 칸이 없을 때만(치던 글자가 목적 칸에 들어가지 않게)
    if (msg && !String(st.form.purpose || '').trim() && !typing) goChip('purpose');
  }
}
/* [초안 만들기](넣기 칸 옆): 넣기 칸 글을 먼저 넣고 바로 초안 */
async function oneshot() {
  if (busy || intakeBusy) return;
  const ta = box && box.querySelector('#pcIntake'), text = ta ? ta.value : '';
  if (text.trim()) {
    const n = await runIntake({ text });
    if (n < 0) return; // 더하기·바꾸기를 그만둠
  } else if (!cleanItems(st.form.items).length && getPurchaseFlow() !== 'ask') {
    toast('넣기 칸에 사려는 것·견적서를 넣어 주세요. 예) 알코올램프 10개 5,000원', 6000);
    if (ta) ta.focus();
    return;
  }
  // 「빠진 것만 물어보기」: 목적·품목이 비면 그것만 물어보고, 창을 닫으면 초안을 쓰지 않음
  if (getPurchaseFlow() === 'ask') { const need = askNeeds(st.form); if (need.length && !(await askMissing(need))) return; }
  await makeDraft({ text });
}
/* 가운데 창이 닫힐 때까지 기다림(다른 창으로 바뀌어도 닫힌 것) */
function sheetGone(id, done) {
  const root = document.getElementById('sheetRoot');
  const obs = new MutationObserver(() => { if (!root.querySelector('#' + id)) { obs.disconnect(); done(); } });
  obs.observe(root, { childList: true, subtree: true });
}
const askRedraft = () => ask({ title: '고친 초안을 새로 쓸까요?', text: 'AI가 제목과 사유를 새로 써요. 손으로 고친 제목·사유는 사라져요. 품목만 바뀌었으면 그대로 두고 [사유 다시 맞추기]를 눌러도 돼요.', ok: '새로 쓰기', keep: '고친 초안 두기' });
function askMissing(need) {
  return new Promise(res => {
    let ok = false;
    SS().openSheet(`<div id="pcAsk"><h3>초안 전에 이것만 알려 주세요</h3>
      ${need.includes('purpose') ? '<label class="yp-f"><span class="lab">무엇에 쓰나요?</span><input class="field" id="pcAskPurpose" placeholder="예) 3학년 미술 수업" autocomplete="off"></label>' : ''}
      ${need.includes('items') ? '<label class="yp-f"><span class="lab">무엇을 얼마나 사나요?</span><textarea class="field" id="pcAskItems" rows="3" placeholder="예) 색종이 10묶음 3,000원"></textarea></label>' : ''}
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>그만두기</button><button class="btn primary" type="button" id="pcAskOk">초안 만들기</button></div></div>`, sh => {
      sh.querySelector('#pcAskOk').addEventListener('click', () => {
        const pu = sh.querySelector('#pcAskPurpose'), itx = sh.querySelector('#pcAskItems');
        if (pu && pu.value.trim()) { st.form.purpose = pu.value.trim(); st.form.guessed = st.form.guessed.filter(k => k !== 'purpose'); }
        if (itx && itx.value.trim()) {
          const r = parseLines(itx.value);
          if (!r.items.length) { toast('「품명 수량 금액」처럼 써 주세요. 예) 색종이 10묶음 3,000원', 5000); return; }
          st.form.items = mergeItems(st.form.items, r.items, 'add');
          if (r.missed.length) toast(`못 읽은 줄 ${r.missed.length}개는 넣지 않았어요: ${r.missed[0].slice(0, 40)}`, 6000);
        }
        ok = true; save(); SS().closeSheet(); render();
      });
    });
    sheetGone('pcAsk', () => res(ok));
  });
}
function setBusyUI() {
  for (const b of (box ? box.querySelectorAll('[data-pc="draft"],[data-pc="go"]') : [])) { b.disabled = busy; b.innerHTML = busy ? '<span class="spin"></span>쓰는 중…' : '초안 만들기'; }
  if (busy) renderDraft();
}

async function downloadDoc() {
  if (!st.draft) return;
  const name = (st.draft.title || '품의').trim().slice(0, 60) || '품의';
  try { toast(await exportDoc(purchaseDoc(st.form, st.draft), name), 6000); }
  catch (e) { toast('파일을 저장하지 못했어요'); }
}

/* ---------- 입력·누르기 ---------- */
document.addEventListener('input', e => {
  if (!box || !box.contains(e.target) || curTab !== 'new') return;
  const el = e.target;
  // 다른 칸에서 미룬 일이 있으면 먼저(조합을 마치지 않고 다른 칸으로 옮겨 친 때)
  if (held && held !== el) settle(true);
  if (el.dataset.k) { st.form[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value; st.form.guessed = st.form.guessed.filter(k => k !== el.dataset.k); }
  else if (el.dataset.item != null && el.dataset.f) { const it = st.form.items[+el.dataset.item]; if (it) it[el.dataset.f] = el.value; }
  else if (el.dataset.d && st.draft) {
    // compositionend 없이 조합 중이 아닌 입력이 오면 조합은 끝난 것
    if (el === imeEl && !e.isComposing) imeEl = null;
    // 앱이 맞춘 사유를 조합을 마친 뒤 보일 참이면(칸에는 옛 가~붙임) 조합 중의 글은 저장하지 않음
    if (el === lagEl) { if (!e.isComposing) catchUp(el); return; }
    takeDraft(el);
    if (e.isComposing) { hold(el); return; }
    unhold(el);
    paintDraft(el); save(); return;
  }
  else if (el.dataset.attach) {
    const set = new Set(st.form.attach);
    if (el.checked) set.add(el.dataset.attach); else set.delete(el.dataset.attach);
    st.form.attach = (ATTACH[st.form.type] || ATTACH.goods).map(a => a.id).filter(id => set.has(id));
  }
  else return;
  // 한글 조합 중: 값만 받아 두고 저장·합계·사유 맞추기는 조합을 마친 뒤(hold)
  if (e.isComposing) { hold(el); return; }
  unhold(el);
  save();
  live();
});
document.addEventListener('click', e => {
  if (!box || !box.contains(e.target) || curTab !== 'new') return;
  const ty = e.target.closest('[data-pctype]');
  if (ty) {
    if (st.form.type !== ty.dataset.pctype) { st.form.type = ty.dataset.pctype; st.form.attach = (ATTACH[st.form.type] || []).filter(a => a.on).map(a => a.id); }
    st.form.typeSet = true; st.form.typeGuessed = false;
    save(); render(); return;
  }
  const chip = e.target.closest('[data-chip]');
  if (chip) { goChip(chip.dataset.chip); return; }
  const bh = e.target.closest('[data-budget-hint]');
  if (bh) { st.form.budget = bh.dataset.budgetHint; st.form.budgetUnknown = false; save(); const el = box.querySelector('#pcBudget'); if (el) el.value = st.form.budget; const u = box.querySelector('#pcBudgetUnknown'); if (u) u.checked = false; live(); return; }
  const ad = e.target.closest('[data-attach-del]');
  if (ad) { st.form.attachMore.splice(+ad.dataset.attachDel, 1); save(); rerenderAttach(); return; }
  const ru = e.target.closest('[data-rv-use]'), rk = e.target.closest('[data-rv-keep]');
  if ((ru || rk) && st.draft) {
    const f = ru ? ru.dataset.rvUse : rk.dataset.rvKeep, r = openRv(f);
    if (!r) return;
    if (ru && f === 'title') st.draft.title = r.fix;
    else if (ru) { st.draft.intro = r.fix; if (st.draft.edited) st.draft.reason = replaceFirst(st.draft.reason, r.fix); else { st.draft.reason = compose(r.fix, st.form); st.draft.tail = reasonTail(st.form); st.draft.rel = relNow(st.form); } }
    st.draft.rv = st.draft.rv.map(x => (x === r ? { ...x, done: ru ? 'review' : 'main' } : x));
    save(); renderDraft(); return;
  }
  const cp = e.target.closest('[data-copy]');
  if (cp && st.draft) {
    const k = cp.dataset.copy;
    const text = k === 'calc' ? itemsTSV(st.form.items, st.form.type) : st.draft[k] || '';
    copyText(text).then(ok => toast(ok ? (k === 'calc' ? '표를 복사했어요. 에듀파인·엑셀에 붙여넣으세요' : '복사했어요') : '복사하지 못했어요'));
    return;
  }
  const qc = e.target.closest('[data-qcalc]');
  if (qc) { set('queueCalc', qc.dataset.qcalc); renderDraft(); return; }
  const b = e.target.closest('[data-pc]');
  if (!b) return;
  const a = b.dataset.pc;
  if (a === 'queue' && st.draft) {
    // 「산출 내역 칸마다」는 조각이 2 + 품목마다 5개: 앱 한도를 넘으면 이번만 「표 한 번에」(고른 방식은 그대로)
    let items = purchaseQueueItems(st.draft, st.form, queueCalc());
    if (items.length > QUEUE_MAX) {
      items = purchaseQueueItems(st.draft, st.form, 'table');
      toast(`품목이 ${cleanItems(st.form.items).length}개라 산출 내역은 「표 한 번에」로 넣어요. 「산출 내역 칸마다」는 품목 ${Math.floor((QUEUE_MAX - 2) / 5)}개까지예요.`, 8000);
    }
    openQueue({ title: st.draft.title, items }); return;
  }
  if (a === 'addItem') { st.form.items.push(emptyItem()); save(); renderItems(st.form.items.length - 1); }
  else if (a === 'delItem') {
    st.form.items.splice(+b.dataset.i, 1);
    if (!st.form.items.length) st.form.items.push(emptyItem());
    save(); renderItems();
  } else if (a === 'draft') makeDraft();
  else if (a === 'go') oneshot();
  else if (a === 'saveTpl') askSaveTemplate();
  else if (a === 'fresh') swapTo({ id: newId(), form: normForm({ ...emptyForm(st.form.type), typeSet: st.form.typeSet }), draft: null }, { onlyIfLost: true, done: had => toast(had ? '새 품의를 시작해요. 쓰던 품의는 최근 작성에 남아요' : '새 품의를 시작해요') });
  else if (a === 'export') downloadDoc();
  else if (a === 'attachAdd') {
    const inp = box.querySelector('#pcAttachMore'), v = inp.value.trim();
    if (!v) return;
    if (findPersonal(v)) { toast('개인정보는 넣지 말아 주세요'); return; }
    st.form.attachMore.push(v.slice(0, 60)); save(); rerenderAttach();
  } else if (a === 'meetAdd') {
    const people = toNumber(box.querySelector('#pcMeetPeople').value), price = toNumber(box.querySelector('#pcMeetPrice').value), times = toNumber(box.querySelector('#pcMeetTimes').value) || 1;
    if (!(people > 0) || !(price > 0)) { toast('인원과 1인 단가를 넣어 주세요'); return; }
    st.form.items = mergeItems(st.form.items, [meetingItem({ people, price, times })], 'add');
    save(); renderItems();
  } else if ((a === 'post' || a === 'repost' || a === 'unpost') && st.draft) {
    syncLedger(st, a !== 'unpost'); BM.setPosted(st.id, a !== 'unpost', dayToday()); BM.refreshAlerts(curYear(), dayToday());
    put(box.querySelector('#pcPostBox'), postHTML()); live();
    if (a !== 'unpost') toast('에듀파인에 올린 것으로 표시했어요. 품의 › 예산에서 집행으로 셈해요', 5000);
  } else if (a === 'regYes' && st.regAsk) newProject(st.regAsk);
  else if (a === 'regNo') { st.regAsk = null; save(); put(box.querySelector('#pcRegBox'), ''); live();
  } else if (a === 'resync' && st.draft) {
    // 첫 문장과 손으로 쓴 관련 줄은 살림(관련은 칸으로 옮김)
    const rel = relatedOf(st.draft.reason);
    if (rel && rel !== st.draft.rel && !sameRel(rel, st.form)) { st.form.related = rel; const rf = box.querySelector('#pcRelated'); if (rf) rf.value = rel; }
    st.draft.intro = firstPara(st.draft.reason) || st.draft.intro;
    // 「1. 근거:」·여러 줄 관련·지운 관련 줄은 그대로 두고 2.~붙임만 맞춤(손으로 쓴 사유로 남음)
    const head = keptHead();
    st.draft.reason = compose(st.draft.intro, st.form, head); st.draft.edited = head != null; st.draft.tail = reasonTail(st.form); st.draft.rel = relNow(st.form);
    save(); renderDraft();
  }
  else if (a === 'intake') { const t = box.querySelector('#pcIntake').value; if (!t.trim()) { toast('넣을 글을 쓰거나 붙여넣어 주세요. 파일·캡처는 끌어 놓거나 붙여넣으면 바로 읽어요.'); return; } runIntake({ text: t }); }
  else if (a === 'intakeFile') box.querySelector('#pcIntakeFile').click();
});
/* 사업 칸: 고르면 선생님이 고른 것(미리 골라 두기가 덮지 않음), 「+ 새 사업 더하기…」는 등록 시트 */
document.addEventListener('change', e => {
  const sel = e.target && e.target.closest && e.target.closest('#pcProjectSel');
  if (!sel || !box || !box.contains(sel)) return;
  if (sel.value === '__new') { sel.value = st.form.projectId || ''; newProject(); return; }
  st.form.projectId = sel.value; st.form.projectSet = true; save(); syncLedger(st, true); live();
});
document.addEventListener('change', e => {
  if (!box || e.target.id !== 'pcIntakeFile' || !box.contains(e.target)) return;
  const fs = [...e.target.files]; e.target.value = '';
  intakeFiles(fs);
});
/* 펼침 기억은 선생님이 [자세히 고치기]를 누를 때만(그리면서 열린 것은 기억하지 않음). 누른 뒤에 열림이 바뀜 */
document.addEventListener('click', e => {
  const sm = box && e.target.closest && e.target.closest('#pcMore > summary');
  if (!sm || !box.contains(sm) || e.defaultPrevented) return;
  set(VIEW_KEY, sm.parentElement.open ? 'simple' : 'full');
});
/* 넣기 칸: 그림·파일을 붙여넣거나 끌어 놓으면 바로 읽음 (글 붙여넣기는 칸에 들어가고 [넣기]로) */
document.addEventListener('paste', e => {
  if (!box || curTab !== 'new' || !e.target.closest || !e.target.closest('#pcIntakeBox')) return;
  const files = [...((e.clipboardData && e.clipboardData.files) || [])];
  if (!files.length) return;
  e.preventDefault();
  // 엑셀에서 칸을 복사하면 그림도 같이 와요: 탭으로 나뉜 글이 있으면 글로 읽음
  const text = e.clipboardData.getData('text/plain') || '';
  if (text.includes('\t')) { runIntake({ text, keepBox: true }); return; }
  intakeFiles(files);
});
document.addEventListener('dragover', e => { if (box && curTab === 'new' && e.target.closest && e.target.closest('#pcIntakeBox')) { e.preventDefault(); e.target.closest('#pcIntakeBox').classList.add('over'); } });
document.addEventListener('dragleave', e => { const b = e.target.closest && e.target.closest('#pcIntakeBox'); if (b) b.classList.remove('over'); });
document.addEventListener('drop', e => {
  const b = box && curTab === 'new' && e.target.closest && e.target.closest('#pcIntakeBox');
  if (!b) return;
  e.preventDefault(); b.classList.remove('over');
  const files = [...((e.dataTransfer && e.dataTransfer.files) || [])];
  if (files.length) intakeFiles(files);
  else { const t = e.dataTransfer && e.dataTransfer.getData('text/plain'); if (t) runIntake({ text: t }); }
});

/* 견적서를 못 읽은 까닭: 키 없음 · 파일(형식·암호·손상) · PDF 도구 · 그 밖은 AI 오류(키·한도·연결) */
function quoteError(e) {
  const code = e && e.code;
  if (code === 'NO_AI_LECTURER') return '강사 수당 품의는 넣기 칸의 캡처·사진을 AI로 보내지 않아요(강사 이름이 들어 있을 수 있어요). 「강사 2시간 10만원」처럼 글로 쓰거나 직접 입력해 주세요.';
  if (code === 'NO_AI') return '캡처·사진·PDF 견적서는 AI가 읽어요. 설정 › AI에서 키를 넣어 주세요. 글로 쓰면 AI 없이도 읽어요.';
  if (isFileCode(code)) return `${fileMessage(code)} 엑셀·CSV로 저장해 넣거나 직접 입력해도 돼요.`;
  if (e && e.message === 'PDFJS') return 'PDF를 읽는 도구를 불러오지 못했어요. 인터넷 연결을 확인하거나 사진·엑셀로 넣어 주세요.';
  return code ? ai.errorMessage(code, e) : '견적서를 읽지 못했어요. 엑셀·CSV로 저장해 넣거나 직접 입력해 주세요.';
}
/* ---------- 아무거나 넣기 (스펙 4.0) ---------- */
// 읽는 중(견적서·캡처를 AI가 읽을 때 등): 다른 메뉴에 갔다 와서 다시 그려도 「읽는 중」이 보이게 그리기에서도 씀
let intakeBusy = false;
const INTAKE_BUSY = '<span class="spin"></span> 읽는 중…';
const hasItems = () => st.form.items.some(it => String(it.name || '').trim());
const setIntakeMsg = m => { const el = box && box.querySelector('#pcIntakeMsg'); if (el) el.innerHTML = m; };
// 에듀파인에 올린 품의인지(예산 장부의 집행 줄)
const isPosted = () => BM.listLedger().some(l => l.id === st.id && l.posted);
/* 품목이 있으면 더할지 바꿀지 물어봄 → 'add' | 'replace' | null */
function askMerge(n) {
  return new Promise(res => {
    SS().openSheet(`<h3>품목 ${n}개가 있어요</h3><p class="muted" style="margin:0">읽은 품목을 지금 품목 아래에 더할까요, 넣은 것으로 바꿀까요? ${isPosted() ? '바꾸면 에듀파인에 올린 지금 품의는 최근 작성에 남기고 새 품의로 시작해요.' : '바꾸면 지금 품목과 사업명·목적 같은 칸, 쓴 초안은 지워요.'}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" id="pcMergeCancel">그만두기</button><button class="btn" type="button" id="pcMergeReplace">바꾸기</button><button class="btn primary" type="button" id="pcMergeAdd">더하기</button></div>`, sh => {
      const done = v => { SS().closeSheet(); res(v); };
      sh.querySelector('#pcMergeAdd').addEventListener('click', () => done('add'));
      sh.querySelector('#pcMergeReplace').addEventListener('click', () => done('replace'));
      sh.querySelector('#pcMergeCancel').addEventListener('click', () => done(null));
    });
  });
}
/* 구입처가 둘 이상이면 나눌지 물어봄. 나누면 첫 구입처만 남기고 나머지는 최근 작성에 새 품의로 */
function askVendors(vs) {
  SS().openSheet(`<h3>구입처가 ${vs.length}곳이에요</h3><p class="muted" style="margin:0">${vs.map(esc).join('·')} · 구입처별로 품의를 나눌까요? 나누면 지금 품의에는 「${esc(vs[0])}」 품목만 남고, 나머지는 「최근 작성」에 새 품의로 들어가요.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" id="pcVendorOne">한 품의로</button><button class="btn primary" type="button" id="pcVendorSplit">구입처별로 나누기</button></div>`, sh => {
    sh.querySelector('#pcVendorOne').addEventListener('click', () => { SS().closeSheet(); st.vendorsOk = vs.slice(); save(); toast('한 품의로 두었어요. 품목마다 구입처를 적어 두었어요.'); });
    sh.querySelector('#pcVendorSplit').addEventListener('click', () => {
      SS().closeSheet();
      const parts = splitByVendor(st.form);
      parts.slice(1).forEach((p, i) => pushRecent({ id: newId(), at: Date.now() + i, form: { ...p, project: `${String(p.project || '물품 구입').trim()} (${vs[i + 1]})` }, draft: null }));
      st.form = normForm(parts[0]); save(); render(); // 초안은 남기고 사유는 render에서 다시 맞춤
      // 초안이 있어 최근 작성에 든 품의면 그것도 남은 품목으로(나눈 품목이 최근 작성·인수인계서 예산에서 두 번 세어지지 않게)
      if (listRecent().some(r => r.id === st.id)) keepRecent();
      toast(`나머지 ${parts.length - 1}곳은 「최근 작성」에 새 품의로 넣었어요`, 6000);
    });
  });
}
/* 읽은 품목·칸을 화면에: 다른 칸에 치고 있으면 다시 그리지 않고 채운 칸·품목 표·계산만 고침(한글 조합이 끊기지 않게).
   품목 칸에서 치고 있거나 치는 칸이 없으면 다시 그림 */
function showRead() {
  if (!(curTab === 'new' && box && box.isConnected)) return;
  const typing = focusOf(), el = document.activeElement;
  if (!typing || el.closest('#pcItems')) { render(); return; }
  box.querySelectorAll('input[data-k]:not([type="checkbox"]),textarea[data-k]').forEach(f => {
    const v = String(st.form[f.dataset.k] == null ? '' : st.form[f.dataset.k]);
    if (f.value !== v && (f !== el || !f.value)) f.value = v;
  });
  const vat = box.querySelector('#pcVat');
  if (vat) vat.checked = st.form.vat;
  renderItems();
}
/* 읽는 동안 다른 품의를 열었는지(같은 품의를 최근 작성에서 다시 열었으면 같은 품의) */
const away = mine => st !== mine && st.id !== mine.id;
/* 읽는 동안 다른 품의를 열었으면: 읽은 것은 쓰던 품의(mine)에 넣어 최근 작성에 남김(지금 품의는 그대로) */
function keepAside(mine, r) {
  mine.form = fillEmpty(mine.form, fieldsToAdd(mine.form, r.fields));
  mine.form.items = mergeItems(mine.form.items, r.items, 'add');
  if (r.vatOut) mine.form.vat = false;
  pushRecent({ id: mine.id, at: Date.now(), form: JSON.parse(JSON.stringify(mine.form)), draft: mine.draft ? { ...mine.draft } : null });
  toast(`읽는 동안 다른 품의를 열어서, 읽은 품목 ${r.items.length}개는 쓰던 품의에 넣어 「최근 작성」에 남겼어요`, 6000);
}
/* 글·표에 적힌 합계가 읽은 품목의 합과 다르면(부가세 별도·할인·배송비) 넣자마자 알림(총액 칸에도 들어가 확인 목록이 알려 줌) */
const saidNote = r => { const t = toNumber(r.fields && r.fields.total), sum = sumItems(r.items); return t > 0 && t !== sum ? ` · 적힌 합계는 ${won(t)}원인데 품목 합은 ${won(sum)}원이에요. 부가세·할인을 확인해 주세요` : ''; };
/* 「부가세 별도」라고 적힌 견적서: 「단가는 부가세 포함이에요」를 끄고 알림(확인 목록도 부가세를 더한 금액을 알려 줌) */
const vatNote = r => (r.vatOut ? ' · 부가세 별도라고 적힌 견적이에요. 단가에 부가세(10%)를 더해 주세요' : '');
/* mine: 넣을 품의(읽는 동안 다른 품의를 열어도 그 품의에 넣음). 다른 품의를 열었으면 -1 */
async function runIntake(input, mine = st) {
  if (intakeBusy) return 0;
  intakeBusy = true; setIntakeMsg(INTAKE_BUSY);
  let r;
  // 강사 수당 품의는 넣기 칸 글·그림을 AI로 보내지 않음(앱 규칙으로만)
  try { r = await readIntake({ ...input, noAI: mine.form.type === 'lecturer' }); r = { ...r, fields: relFields(r.fields) || {} }; }
  catch (e) { intakeBusy = false; setIntakeMsg(''); toast(quoteError(e), 6000); return 0; }
  intakeBusy = false; setIntakeMsg('');
  const note = (r.personal ? ` · 개인정보가 있는 줄 ${r.personal}개는 읽지 않았어요` : '') + (r.dropped ? ` · 전화번호·이메일 ${r.dropped}곳은 넣지 않았어요` : '');
  if (!r.items.length && !Object.keys(r.fields).length) {
    toast((r.missed && r.missed.length ? `품목을 읽지 못했어요(못 읽은 줄 ${r.missed.length}개). 「품명 수량 금액」처럼 써 주세요. 예) A4 용지 5박스 2만원` : '품목을 찾지 못했어요. 직접 입력해 주세요.') + note, 6000);
    return 0;
  }
  if (away(mine)) { if (input.text != null && !input.keepBox) { const ta = box && box.querySelector('#pcIntake'); if (ta && ta.value === input.text) ta.value = ''; } keepAside(mine, r); return -1; }
  let how = 'add';
  if (r.items.length && hasItems()) { how = await askMerge(cleanItems(st.form.items).length); if (!how) return -1; }
  // [바꾸기]: 예전 품의(칸·초안·구입처 고른 것)는 지우고 넣은 것만 — [더하기]는 빈 칸만 채움.
  // 에듀파인에 올린 품의면 그것은 최근 작성·장부에 그대로 두고 새 품의로 시작(같은 id를 쓰면 집행한 줄이 새 품의로 덮였음). 사업도 새로 고름
  if (how === 'replace' && isPosted()) {
    keepRecent();
    st.id = mine.id = newId(); st.form.projectId = ''; st.form.projectSet = false;
  }
  if (how === 'replace') { st.form = replaceForm(st.form, r.fields); st.draft = null; st.vendorsOk = []; }
  else st.form = fillEmpty(st.form, fieldsToAdd(st.form, r.fields));
  st.form.items = mergeItems(st.form.items, r.items, how);
  if (r.vatOut) st.form.vat = false;
  // 계획서를 읽어 관련에 계획서 제목이 들어오면, 맞는 예산 사업이 없을 때 등록할지 물음(예산은 읽은 품목 합계)
  if (planTitleOf(r.fields.related)) askRegister(planTitleOf(r.fields.related), sumItems(r.items));
  fresh = new Set(r.items);
  // 읽은 글만 넣기 칸에서 뗌(읽는 동안 더 친 줄은 남김)
  if (input.text != null && !input.keepBox) {
    const ta = box && box.querySelector('#pcIntake');
    if (ta && ta.value.startsWith(input.text)) { const rest = ta.value.slice(input.text.length), cut = input.text.length + (rest.length - rest.replace(/^\s+/, '').length); ta.setRangeText('', 0, cut); }
  }
  save();
  // 바꾸기는 초안·칸이 모두 바뀌어 화면을 다시 그림(치던 칸에 예전 글이 남지 않게)
  if (how === 'replace') { if (curTab === 'new' && box && box.isConnected) render(); }
  else showRead();
  // 노란 표시는 3초 뒤 뺌(한글을 조합하는 중이면 마친 뒤 — 조합 중에는 칸 둘레를 고치지 않음)
  const unfresh = () => { if (composing()) { setTimeout(unfresh, 500); return; } fresh = new Set(); if (box) box.querySelectorAll('.pc-irow.new').forEach(el => el.classList.remove('new')); };
  setTimeout(unfresh, 3000);
  const ship = r.items.filter(it => it.name === '배송비').length;
  toast(`품목 ${r.items.length}개${ship ? '(배송비 포함)' : ''}를 넣었어요${r.missed && r.missed.length ? ` · 못 읽은 줄 ${r.missed.length}개` : ''}${r.by === 'ai' ? ' · AI가 읽었어요. 금액을 확인해 주세요' : ''}${saidNote(r)}${vatNote(r)}${note}`, 6000);
  const vs = vendorsOf(st.form.items);
  // [한 품의로] 고른 구입처만 있으면 다시 묻지 않음
  if (vs.length >= 2 && vs.some(v => !(st.vendorsOk || []).includes(v))) askVendors(vs);
  return r.items.length;
}
async function intakeFiles(files) { const mine = st; for (const f of files) await runIntake({ file: f }, mine); }
/* 떠 있는 버튼으로 넣은 견적서·캡처: 같은 넣기(품목은 더함, 묻지 않음). mine: 넣을 품의(읽는 동안 다른 품의를 열어도 그 품의에) */
export async function addQuote(file, mine = st) {
  let r;
  try { r = await readIntake({ file, noAI: mine.form.type === 'lecturer' }); r = { ...r, fields: relFields(r.fields) || {} }; }
  catch (e) { toast(quoteError(e), 6000); return 0; }
  if (!r.items.length) { toast('견적서에서 품목을 찾지 못했어요. 직접 입력해 주세요.', 6000); return 0; }
  if (away(mine)) { keepAside(mine, r); return r.items.length; }
  st.form = fillEmpty(st.form, fieldsToAdd(st.form, r.fields));
  st.form.items = mergeItems(st.form.items, r.items, 'add');
  if (r.vatOut) st.form.vat = false;
  save();
  showRead();
  toast(`견적서에서 품목 ${r.items.length}개를 넣었어요${r.by === 'ai' ? '(AI가 읽었어요. 금액을 확인해 주세요)' : ''}${r.missed && r.missed.length ? ` · 못 읽은 줄 ${r.missed.length}개(할인·반품 등)` : ''}${saidNote(r)}${vatNote(r)}.`, 6000);
  return r.items.length;
}

/* 떠 있는 버튼: 견적서 → 품의 › 새 품의 품목. 쓰던 품의가 있으면 더할지 새로 할지 고름 */
const FORM_TEXT = ['related', 'project', 'purpose', 'date', 'target', 'place', 'budget', 'total', 'memo'];
const busyForm = () => FORM_TEXT.some(k => String(st.form[k] || '').trim())
  || st.form.items.some(i => ['name', 'spec', 'qty', 'price'].some(k => String(i[k] || '').trim())) || st.form.attachMore.length > 0;
/* 공문 처리 등: 새 품의 넣기 칸에 글을 넣고 바로 [초안 만들기](쓰던 품의는 최근 품의에 남김) */
export function putPurchaseText(text) {
  // 초안 없이 쓰던 품의가 있으면 바꿀지 물음(초안이 있으면 최근 작성에 남기고 바로)
  swapTo({ id: newId(), form: normForm(emptyForm('goods')), draft: null }, { onlyIfLost: true, done: () => {
    const ta = box && box.querySelector('#pcIntake');
    if (ta) ta.value = String(text || '');
    oneshot();
  } });
}
registerInbox('quote', {
  act: () => '품의 › 새 품의의 품목으로 넣기',
  fields: () => (busyForm() ? [{ key: 'where', label: '어디에 넣을까요', type: 'select', options: [['add', '지금 쓰는 품의에 더하기'], ['new', '새 품의로 (지금 쓰던 품의는 지워져요)']], value: 'add', required: true }] : []),
  async run(files, v) {
    const fresh = v.where === 'new' || !busyForm();
    if (fresh) { keepRecent(); st = { id: newId(), form: normForm(emptyForm('goods')), draft: null }; msg = ''; tried = false; save(); }
    go('purchase', 'new');
    const mine = st;
    let n = 0;
    for (const f of files) n += await addQuote(f, mine);
    // 읽는 동안 다른 품의를 열었으면 초안은 쓰지 않음(품목은 최근 작성의 쓰던 품의에)
    if (away(mine)) return '';
    // AI가 되면 초안까지(빈 칸은 AI가 채움). 쓰던 초안이 있는 품의에 더했으면 초안은 그대로(사유는 다시 맞추거나 [사유 다시 맞추기])
    if (n > 0 && ai.ready() && (fresh || !st.draft)) {
      // 「빠진 것만 물어보기」면 목적이 없을 때 먼저 물어봄(창을 닫으면 초안을 쓰지 않음)
      if (getPurchaseFlow() === 'ask') { const need = askNeeds(st.form); if (need.length && !(await askMissing(need))) return ''; }
      await makeDraft();
    }
    return '';
  }
});

/* ---------- 저장한 템플릿 · 최근 작성 (스펙 5장) ---------- */
/* 초안이 있는 품의는 최근 작성에 남김(같은 품의는 그 자리) */
function keepRecent() { if (st.draft) pushRecent({ id: st.id, at: Date.now(), form: getForm(), draft: getDraft() }); }
const sumOf = f => won(sumItems((f && f.items) || []));
const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}.`; };
function askSaveTemplate() {
  SS().openSheet(`<h3>템플릿으로 저장</h3><p class="muted" style="margin:0">종류·사업명·목적·대상·장소·예산 과목·품목(수량 포함)·붙임을 저장해요. 불러오면 일시만 비어 있어요.</p>
    <label class="yp-f"><span class="lab">이름</span><input class="field" id="pcTplName" value="${esc(st.form.project || '')}" autocomplete="off"></label>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="pcTplOk">저장</button></div>`, sh => {
    const ok = () => {
      const name = sh.querySelector('#pcTplName').value.trim();
      if (findPersonal(name)) { toast('개인정보는 넣지 말아 주세요'); return; }
      const t = saveTemplate(name, { ...getForm(), projectId: '', projectSet: false });
      SS().closeSheet();
      toast(t ? `「${t.name}」 템플릿을 저장했어요` : '저장 공간이 모자라 저장하지 못했어요', 5000);
    };
    sh.querySelector('#pcTplOk').addEventListener('click', ok);
    sh.querySelector('#pcTplName').addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
  });
}
/* 쓰던 품의가 있으면 먼저 물어보고 바꿈. onlyIfLost: 초안이 있어 최근 작성에 남으면 묻지 않음([새로 쓰기]) */
function swapTo(next, { onlyIfLost = false, more = false, done } = {}) {
  const doIt = () => { const had = !!st.draft; keepRecent(); st = next; msg = ''; tried = false; save(); moreOnce = more; go('purchase', 'new'); if (curTab === 'new' && box && box.isConnected) render(); moreOnce = false; if (done) done(had); };
  if (!busyForm() || next.id === st.id || (onlyIfLost && st.draft)) { doIt(); return; }
  SS().openSheet(`<h3>지금 쓰던 품의를 바꿀까요?</h3><p class="muted" style="margin:0">${st.draft ? '쓰던 품의는 초안이 있어서 「최근 작성」에 남아요.' : '쓰던 품의는 초안이 없어서 남지 않아요. 필요하면 [템플릿으로 저장]을 먼저 눌러 주세요.'}</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="pcSwapOk">바꾸기</button></div>`,
  sh => sh.querySelector('#pcSwapOk').addEventListener('click', () => { SS().closeSheet(); doIt(); }));
}
function renderOther(tab) {
  const tpl = tab === 'templates';
  const typeName = f => typeOf(f && f.type).label;
  const rows = tpl
    ? listTemplates().map(t => `<li class="pc-lib-row"><div class="grow"><b>${esc(t.name)}</b><span class="muted">${esc(typeName(t.form))} · 품목 ${cleanItems(t.form.items || []).length}개 · ${sumOf(t.form)}원 · 저장 ${dayOf(t.savedAt)}</span></div>
        <span class="row"><button class="btn primary" type="button" data-tpl-load="${esc(t.id)}">불러오기</button><button class="btn text" type="button" data-tpl-rename="${esc(t.id)}">이름 바꾸기</button><button class="btn text" type="button" data-tpl-del="${esc(t.id)}">지우기</button></span></li>`)
    : listRecent().map(r => `<li class="pc-lib-row"><div class="grow"><b>${esc((r.draft && r.draft.title) || r.form.project || '제목 없는 품의')}</b><span class="muted">${esc(typeName(r.form))} · ${sumOf(r.form)}원 · ${r.draft ? '초안 있음' : '초안 없음'} · ${dayOf(r.at)}</span></div>
        <span class="row"><button class="btn primary" type="button" data-recent-open="${esc(r.id)}">열기</button><button class="btn text" type="button" data-recent-del="${esc(r.id)}">지우기</button></span></li>`);
  box.innerHTML = `<div class="m-page pc-lib"><div class="m-head"><h2>${tpl ? '저장한 템플릿' : '최근 작성'}</h2>
      ${tpl ? introHTML('pc-templates', '자주 쓰는 품의를 저장해 두고 불러와요. 새 학년도에도 가져가요.') : introHTML('pc-recent', '초안을 만든 품의가 최근 20개까지 남아요(구입처별로 나눈 것도).')}</div>
    ${rows.length ? `<ul class="pc-lib-list">${rows.join('')}</ul>` : `<div class="empty"><h3>${tpl ? '저장한 템플릿이 없어요' : '아직 만든 품의가 없어요'}</h3><p>${tpl ? '새 품의에서 <span class="nb">[템플릿으로 저장]</span>을 누르면 여기에 남아요.' : '새 품의에서 <span class="nb">[초안 만들기]</span>를 누르면 여기에 남아요.'}</p></div>`}</div>`;
}
document.addEventListener('click', e => {
  if (!box || !box.contains(e.target) || curTab === 'new') return;
  const b = e.target.closest('[data-tpl-load],[data-tpl-rename],[data-tpl-del],[data-recent-open],[data-recent-del]');
  if (!b) return;
  const d = b.dataset;
  if (d.tplLoad) { const t = listTemplates().find(x => x.id === d.tplLoad); if (t) { const f = normForm({ ...templateForm(t), typeSet: true }); f.related = freshRelated(f.related, relCtx()); swapTo({ id: newId(), form: f, draft: null }, { more: true }); } }
  else if (d.tplRename) {
    const t = listTemplates().find(x => x.id === d.tplRename); if (!t) return;
    SS().openSheet(`<h3>이름 바꾸기</h3><label class="yp-f"><span class="lab">이름</span><input class="field" id="pcTplRename" value="${esc(t.name)}" autocomplete="off"></label>
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="pcTplRenameOk">바꾸기</button></div>`,
    sh => sh.querySelector('#pcTplRenameOk').addEventListener('click', () => {
      const v = sh.querySelector('#pcTplRename').value;
      if (findPersonal(v)) { toast('개인정보는 넣지 말아 주세요'); return; }
      if (!renameTemplate(t.id, v)) { toast('이름을 넣어 주세요'); return; }
      SS().closeSheet(); renderOther(curTab);
    }));
  } else if (d.tplDel) {
    const t = listTemplates().find(x => x.id === d.tplDel); if (!t) return;
    SS().openSheet(`<h3>「${esc(t.name)}」 템플릿을 지울까요?</h3><div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="pcTplDelOk">지우기</button></div>`,
      sh => sh.querySelector('#pcTplDelOk').addEventListener('click', () => { deleteTemplate(t.id); SS().closeSheet(); renderOther(curTab); toast('템플릿을 지웠어요'); }));
  } else if (d.recentOpen) { const r = listRecent().find(x => x.id === d.recentOpen); if (!r) return;
    // 지금 쓰고 있는 품의면 고치던 것 그대로 새 품의 탭으로(저장해 둔 옛 모습으로 바꾸지 않음)
    if (r.id === st.id) { go('purchase', 'new'); toast('지금 쓰고 있는 품의예요'); return; }
    const f = normForm({ ...r.form, typeSet: true }); swapTo({ id: r.id, form: f, draft: normDraft(r.draft, f) }, { more: !r.draft }); }
  else if (d.recentDel) { deleteRecent(d.recentDel); BM.onRecentDeleted(d.recentDel); renderOther(curTab); toast('최근 작성에서 지웠어요'); }
});

onEnter('purchase', (tab, section) => {
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'pc-box'; section.prepend(box); }
  curTab = tab;
  // 학교 이름을 저장하기 전에 채운 「xx초등학교-xxxxx(…)」는 이름을 저장하면 따라감(초안을 쓴 뒤에는 그대로)
  if (tab === 'new' && !st.draft && /^\s*xx초등학교-/.test(st.form.related)) st.form.related = freshRelated(st.form.related, relCtx());
  if (tab === 'new') render(); else if (tab === 'budget') renderBudget(box); else renderOther(tab);
});
