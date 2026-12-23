/* 평가 › 활동지 (스펙 4장): 목록과 1단계(활동지 넣기)·2단계(기준 확인). 3·4단계는 activity-grading.js, 5단계(한눈에 카드·표)·모아 보기는 activity-results.js,
   채점 확인(판단을 미룬 칸만 하나씩, 스펙 2026-11-14-eval-redesign §4)은 activity-review.js가 registerStep·registerView로 붙임. 학생 이름은 저장·전송하지 않음(번호만) */
import { ico } from '../../../core/icons.js';
import { onEnter, go } from '../../../core/shell.js';
import { registerInbox } from '../../../core/inbox.js';
import { stepsHTML } from '../../../core/steps.js';
import * as ai from '../../../core/ai.js';
import { toast } from '../../../core/ui.js';
import { keepFiles } from '../../../core/keep-files.js';
import { getSchool } from '../../../core/settings.js';
import { aiRowHTML } from '../../../core/ai-roles.js';
import { readBundle, openBundleCard, needsCard, bundleBoxHTML, onBundle, bundleMsg } from '../../../core/bundle.js';
import { newActivity, listActivities, getActivity, saveActivity, removeActivity, dropItems, addItem, getSet } from './activity-model.js';
import { readMeta, termOf, SUBJECTS, cleanSheet } from './activity-read.js';
import { TYPES, criteriaFor, normCriteria, applyKey, itemsFromSheets } from './activity-ai.js';
import { sampleActivity } from './activity-sample.js';
import { accuracyText, yearAccuracy, yearText } from '../grade-accuracy.js';
import { introHTML, aiNoteHTML } from '../../../core/ui-parts.js';
import { ask } from '../../../core/ask.js';

export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const SS = () => window.SSAM || {};
const STEPS = ['활동지 넣기', '기준 확인', '학생 활동지', '채점·확인', '결과'];
const SRC = { teacher: '교사용에서', answer: '정답에서', ai: 'AI가 만듦', edit: '선생님이 고침' };
/* 화면 상태. critPages: 기준을 만들 빈 활동지·교사용 쪽 그림(이 화면에만), pending: 1단계에 같이 넣은 학생 쪽(3단계가 받음) */
/* focusNo: 5단계 카드에서 고른 학생(4단계 표에서 그 줄을 보임, 한 번만) */
export const A = { view: 'list', id: null, draft: null, step: 1, msg: '', note: '', busy: '', critFor: null, critPages: [], pending: null, focusNo: null };
let box = null, curTab = '';
const stepViews = {}, views = {};
export const registerStep = (n, v) => { stepViews[n] = v; };
export const registerView = (name, v) => { views[name] = v; };
export const getBox = () => box;
export const visible = () => curTab === 'activity' && !!box && box.isConnected && !box.hidden && !box.closest('[hidden]');
export const curAct = () => (A.id ? getActivity(A.id) : A.draft);
const hasContent = a => !!(a.sheet.student || a.sheet.teacher || a.items.length || (A.critFor === a.id && A.critPages.length));
export function commitAct(a) {
  // 저장 전 새 활동지는 화면에 둠 — 지금 보는 활동지일 때만(다른 활동지로 간 뒤 끝난 읽기가 화면을 처음 활동지로 바꾸지 않게, 단원평가와 같게)
  if (!getActivity(a.id) && !hasContent(a)) { if (curAct() && curAct().id === a.id) A.draft = a; return true; }
  const ok = saveActivity(a);
  if (!ok) toast('저장 공간이 모자라 저장하지 못했어요. 설정 › 학년도에서 백업하고 지난 자료를 정리해 주세요.', 7000);
  if (ok && curAct() && curAct().id === a.id) { A.id = a.id; A.draft = null; }
  return ok;
}
export const reach = a => (!a ? 1 : !hasContent(a) ? 1 : !a.confirmed ? 2 : !a.students.length && !(A.pending && A.pending.id === a.id) ? 3 : !a.students.some(s => s.status === 'done') ? 4 : 5);
export function openActivity(id, step) {
  const a = getActivity(id);
  if (!a) return;
  A.view = 'act'; A.id = id; A.draft = null; A.msg = ''; A.note = '';
  A.step = step || (a.done ? 5 : reach(a));
  render();
}
/* 채점 확인 화면(판단을 미룬 칸만 하나씩): 평가 한눈에의 [선생님 차례]·5단계·4단계의 [확인할 것만 보기]. 화면은 activity-review.js */
export function openReview(id) {
  const a = getActivity(id);
  if (!a) return;
  A.view = 'act'; A.id = id; A.draft = null; A.msg = ''; A.note = '';
  A.step = a.done ? 5 : reach(a);
  if (views.review && views.review.open) views.review.open(a);
  render();
}
export const goStep = n => { A.step = n; render(); };
export function startNew(meta = {}) {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const a = newActivity({ date: today, term: termOf(today, getSchool().breaks), ...meta });
  A.view = 'act'; A.id = null; A.draft = a; A.step = 1; A.msg = ''; A.note = ''; A.critFor = a.id; A.critPages = []; A.pending = null;
  render();
  return a;
}

/* ---------- 그리기 ---------- */
let pendingRefresh = false;
const editing = () => { const e = document.activeElement; return !!(e && box && box.contains(e) && (e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || (e.tagName === 'INPUT' && !/^(file|checkbox|radio|button)$/.test(e.type)))); };
/* 수업 아이디어 화면(목록의 [수업 아이디어], 빠른 찾기) */
export function openIdea() {
  if (!views.idea) return;
  A.view = 'idea'; if (views.idea.open) views.idea.open();
  render(); box.scrollIntoView({ block: 'start' });
}
export function refresh(id) {
  if (!visible() || (id && (!curAct() || curAct().id !== id))) return;
  if (editing()) { pendingRefresh = true; return; }
  pendingRefresh = false; render();
}
const termName = t => (t === 1 ? '1학기' : t === 2 ? '2학기' : '');
/* AI 채점 정확도 글 (이 기능 전에 저장한 요약엔 acc가 없어 「기록 없음」) */
const accOf = s => accuracyText(s.acc || null, { finished: s.done, graded: s.n > 0 });
function listHTML() {
  const list = listActivities(), year = yearText(yearAccuracy(list));
  const cards = list.map(s => `<li class="yp-card act-card" data-ac-open="${esc(s.id)}">
    <b class="act-c-t">${esc(s.title || '이름 없는 활동지')}</b>
    <span class="muted">${esc([s.subject, s.date, termName(s.term)].filter(Boolean).join(' · '))} · 학생 ${s.n}명</span>${accOf(s) ? `<span class="muted act-c-acc">${esc(accOf(s))}</span>` : ''}
    <span class="chip${s.done ? ' ok' : ''}">${s.done ? '확정' : s.n ? '채점 중' : '준비 중'}</span>
    <span class="grow"></span><button class="btn text" type="button" data-ac="del" data-id="${esc(s.id)}">지우기</button></li>`).join('');
  return `<div class="m-head"><h2>활동지</h2>${introHTML('activity', '활동지를 넣으면 문항마다 ○·△·×로 보고, 학생마다 잘한 점·더 해 볼 점을 써요.')}</div>
    <div class="row"><button class="btn primary" type="button" data-ac="new">새 활동지</button>${views.make ? '<button class="btn" type="button" data-ac="make">활동지 만들기</button>' : ''}${views.idea ? '<button class="btn" type="button" data-ac="idea">수업 아이디어</button>' : ''}<button class="btn" type="button" data-ac="sample">예시로 채우기</button>${views.records ? '<button class="btn" type="button" data-ac="records">학생별 모아 보기</button>' : ''}</div>
    ${year ? `<p class="act-year" id="acYear">${esc(year)}</p>` : ''}
    ${list.length ? `<ul class="act-list">${cards}</ul>` : '<div class="yp-card"><p class="muted" style="margin:0">아직 활동지가 없어요. [새 활동지]로 활동지 파일을 넣어 주세요. 바로 보려면 [예시로 채우기].</p></div>'}`;
}
function metaHTML(m) {
  const f = (id, label, v, attrs = '') => `<label class="yp-f"><span class="lab">${label}</span><input class="field" id="${id}" data-meta="${id.slice(3).toLowerCase()}" value="${esc(v == null ? '' : v)}" ${attrs} autocomplete="off"></label>`;
  return `<div class="act-meta">
    <label class="yp-f"><span class="lab">교과</span><select class="field" id="actSubject" data-meta="subject"><option value="">고르기</option>${SUBJECTS.map(s => `<option${s === m.subject ? ' selected' : ''}>${s}</option>`).join('')}</select></label>
    ${f('actUnit', '단원', m.unit)}${f('actLesson', '차시', m.lesson)}${f('actTitle', '활동 이름', m.title)}${f('actPages', '교과서 쪽', m.pages)}${f('actDate', '날짜', m.date, 'type="date" data-late')}
    <label class="yp-f"><span class="lab">학기</span><select class="field" id="actTerm" data-meta="term"><option value="1"${m.term === 1 ? ' selected' : ''}>1학기</option><option value="2"${m.term === 2 ? ' selected' : ''}>2학기</option></select></label>
  </div>`;
}
const lines = s => (String(s || '').trim() ? String(s).trim().split('\n').length : 0);
function step1HTML(a) {
  const crit = A.critFor === a.id ? A.critPages.length : 0, pend = A.pending && A.pending.id === a.id ? A.pending.pages.length : 0;
  const have = [a.sheet.student && `학생용 글 ${lines(a.sheet.student)}줄`, a.sheet.teacher && `교사용·예시·정답 글 ${lines(a.sheet.teacher)}줄`, crit && `활동지 그림 ${crit}장`, pend && `학생 쪽 ${pend}장(3단계로)`].filter(Boolean);
  return `${views.make && views.make.paperRow ? views.make.paperRow(a) : ''}<div class="yp-card"><h3>활동지</h3>
      ${bundleBoxHTML('act', '활동지 한글·PDF·사진, 교사용·(예시)·[정답]이 붙은 파일, 학생 스캔까지 한꺼번에 넣으면 알아서 나눠요')}
      <p class="muted" id="actHave">${have.length ? esc(have.join(' · ')) : '아직 넣은 것이 없어요.'}</p>
      ${a.sheet.student || a.sheet.teacher ? `<details class="act-text"><summary>읽은 글 보기</summary><pre>${esc(a.sheet.student)}${a.sheet.teacher ? `\n\n— 교사용·예시·정답 —\n${esc(a.sheet.teacher)}` : ''}</pre></details>` : ''}
    </div>
    <div class="yp-card"><h3>활동지 정보</h3>${metaHTML(a.meta)}</div>
    <div class="row act-next"><button class="btn primary" type="button" data-ac="next"${hasContent(a) ? '' : ' disabled'}>다음: 기준 확인</button></div>`;
}
function itemsHTML(a) {
  const typeSel = it => `<select class="field" data-it="${it.no}" data-f="type" aria-label="${it.no}번 종류">${TYPES.map(([k, l]) => `<option value="${k}"${k === it.type ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const inp = (it, f, ph) => `<textarea class="field" rows="2" data-it="${it.no}" data-f="${f}" aria-label="${it.no}번 ${ph}" placeholder="${ph}">${esc(it[f])}</textarea>`;
  const rows = a.items.map(it => `<tr><td class="no">${it.no}</td><td>${typeSel(it)}</td><td>${inp(it, 'ask', '묻는 말')}</td><td>${inp(it, 'answer', ['choice', 'match', 'short'].includes(it.type) ? '정답' : '예시 답안')}</td>
    <td>${inp(it, 'ok', '○ 기준')}</td><td>${inp(it, 'part', '△ 기준')}</td><td><span class="chip src-${it.src}">${SRC[it.src] || ''}</span></td>
    <td><button class="icon-btn" type="button" data-ac="delItem" data-no="${it.no}" aria-label="${it.no}번 빼기">${ico('x')}</button></td></tr>`).join('');
  return a.items.length ? `<div class="act-items-wrap"><table class="act-items" id="actItems"><thead><tr><th>번호</th><th>종류</th><th>묻는 말</th><th>정답·예시 답안</th><th>○ 기준</th><th>△ 기준</th><th>출처</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '';
}
function step2HTML(a) {
  const busy = A.busy === 'criteria:' + a.id, other = !!A.busy && !busy;
  return `<div class="yp-card"><h3>채점 기준</h3>${aiRowHTML('grade')}
      <p class="muted" style="margin:0">${a.sheet.teacher ? '교사용·예시·정답에서 가져오고 모자란 기준만 AI가 만들어요.' : '정답·예시 답안이 없어 AI가 빈 활동지로 기준을 만들어요. [기준 확정]하면 모든 학생에게 같은 기준을 써요.'}</p>
      ${aiNoteHTML('AI에는 활동지 글(이름·전화번호가 적힌 줄은 빼요)과 활동지 그림만 보내요. 그림의 이름 칸은 가려요(3단계 「이름 칸 가리기」).')}
      ${busy ? '<p class="muted"><span class="spin"></span> AI가 기준을 만들고 있어요…</p>' : ''}
      ${other ? `<p class="muted" id="actOtherBusy"><span class="spin"></span> 다른 활동지의 기준을 AI가 만들고 있어요. ${a.items.length ? '끝난 뒤에 눌러 주세요.' : '끝나면 이 활동지 기준도 이어서 만들어요.'}</p>` : ''}
      ${A.msg ? `<div class="banner err" role="alert"><span class="grow">${esc(A.msg)}</span></div>` : ''}
      ${A.note ? `<div class="banner" id="actNote"><span class="grow">${esc(A.note)}</span></div>` : ''}
      ${itemsHTML(a)}
      <div class="row"><button class="btn" type="button" data-ac="criteria"${busy ? ' disabled' : ''}>${a.items.length ? 'AI로 기준 다시 만들기' : 'AI로 기준 만들기'}</button><button class="btn text" type="button" data-ac="addItem">+ 문항</button>
        <span class="grow"></span>${a.confirmed ? '<span class="chip ok">확정함</span>' : ''}</div>
      ${a.students.some(s => s.stale) ? '<p class="act-warn">기준이 바뀌었어요 · 채점한 학생은 4단계에서 다시 채점해 주세요.</p>' : ''}
    </div>
    <div class="row act-next"><button class="btn primary" type="button" data-ac="confirm"${a.items.length && !busy ? '' : ' disabled'}>${a.confirmed ? '다음: 학생 활동지' : '기준 확정'}</button></div>`;
}
function actHTML(a) {
  const body = A.step === 1 ? step1HTML(a) : A.step === 2 ? step2HTML(a) : stepViews[A.step] ? stepViews[A.step].html(a) : '<div class="yp-card"><p class="muted" style="margin:0">준비 중이에요.</p></div>';
  return `<div class="un-top"><button class="btn text" type="button" data-ac="back">${ico('left')}목록</button><b class="un-title">${esc(a.meta.title || '새 활동지')}</b>${a.meta.subject ? `<span class="muted">${esc(a.meta.subject)}</span>` : ''}</div>
    ${stepsHTML(STEPS, A.step, reach(a))}<div class="un-body">${body}</div>`;
}
/* 휴대폰에서 한 줄로 밀어 넘기는 단계 탭: 지금 단계가 보이게 탭 줄만 옆으로 밂(화면은 위아래로 움직이지 않음) */
function stepsInView(root) {
  const ol = root.querySelector('.steps'), li = ol && ol.querySelector('li.cur');
  if (!li || ol.scrollWidth <= ol.clientWidth) return;
  const d = li.getBoundingClientRect().right - ol.getBoundingClientRect().right;
  if (d > 0) ol.scrollLeft += d + 12;
}
let rendering = false, again = false;
export function render() {
  if (!box) return;
  if (rendering) { again = true; return; }
  rendering = true;
  try {
    const one = A.view === 'act' || A.view === 'review'; // 활동지 하나를 보는 화면
    const a = one ? curAct() : null;
    if (one && !a) A.view = 'list';
    const inner = A.view === 'act' ? actHTML(a) : A.view !== 'list' && views[A.view] ? views[A.view].html() : listHTML();
    keepFiles(box, () => { box.innerHTML = `<div class="m-page act-page">${inner}</div>`; }); // 파일 고르기 창이 열린 채 다시 그려도 고른 파일이 들어가게(core/keep-files.js, 한꺼번에 넣기 칸)
    stepsInView(box);
    if (A.view === 'act' && stepViews[A.step] && stepViews[A.step].bind) stepViews[A.step].bind(box, a);
    if (A.view === 'act' && A.step === 2) autoCriteria(a);
    if (A.view !== 'act' && views[A.view] && views[A.view].bind) views[A.view].bind(box);
  } finally { rendering = false; }
  if (again) { again = false; render(); }
}

/* ---------- 1단계: 넣기 ---------- */
const clean = t => cleanSheet(t, { staff: false });
function freePages(pages) { if (pages && pages.length && SS().files) SS().files.freePages(pages); }
/* 넣은 쪽 나누기: 정답·교사용·빈 쪽은 기준 그림, 학생 쪽은 3단계로. 문서 없이 1~2쪽만 넣으면 그 쪽이 활동지(빈 활동지) */
export function sortPages(b) {
  const docless = !b.doc.student && !b.doc.teacher && b.pages.length <= 2 && b.roles.every(r => r === 'student');
  const crit = [], stu = [];
  b.pages.forEach((p, i) => ((docless || b.roles[i] !== 'student') ? crit : stu).push(p));
  return { crit, stu };
}
async function putFiles(files) {
  const a0 = curAct();
  if (!a0) return;
  const id = a0.id;
  bundleMsg('act', '읽는 중…');
  let b;
  try { b = await readBundle(files, { say: m => bundleMsg('act', m), mask: (a0.mask && a0.mask.length ? a0.mask : getSet().mask) || [] }); }
  catch (e) { bundleMsg('act', ''); toast(e && e.message === 'PDFJS' ? 'PDF를 읽는 도구를 불러오지 못했어요. 인터넷 연결을 확인하거나 사진으로 넣어 주세요.' : '파일을 읽지 못했어요.', 6000); return; }
  bundleMsg('act', '');
  if (!b.doc.student && !b.doc.teacher && !b.pages.length) { toast(b.skipped.length ? `읽지 못한 파일: ${b.skipped.join(', ')}` : '넣을 것이 없어요.', 6000); return; }
  if (needsCard(b)) { const r = await openBundleCard(b, { what: '활동지' }); if (!r) { freePages(b.pages); return; } b = r; }
  const a = (curAct() && curAct().id === id) ? curAct() : getActivity(id) || a0;
  const s = clean(b.doc.student), t = clean(b.doc.teacher);
  if (s.text) a.sheet.student = s.text;
  if (t.text) a.sheet.teacher = t.text;
  const m = readMeta(s.text || t.text);
  for (const k of ['subject', 'unit', 'lesson', 'pages', 'title']) if (!a.meta[k] && m[k]) a.meta[k] = m[k];
  const { crit, stu } = sortPages(b);
  if (A.critFor !== id) { freePages(A.critPages); A.critPages = []; }
  A.critFor = id; A.critPages = [...A.critPages, ...crit];
  if (stu.length) { if (A.pending && A.pending.id !== id) freePages(A.pending.pages); A.pending = { id, pages: [...((A.pending && A.pending.id === id && A.pending.pages) || []), ...stu] }; }
  // 기준이 있으면 지우기 전에 물어봄(선생님이 고친 기준까지 지워지지 않게)
  if ((s.text || t.text) && a.items.length && await askRedo()) {
    a.items = []; a.confirmed = false; autoFor = null;
    a.students.forEach(x => { if (x.status === 'done') x.stale = true; });
  }
  commitAct(a);
  const cut = s.cut + t.cut;
  toast([`넣었어요${b.skipped.length ? ` · 읽지 못한 파일 ${b.skipped.length}개` : ''}`, cut ? `이름·전화번호·주민번호가 적힌 줄 ${cut}곳은 빼고 넣었어요` : ''].filter(Boolean).join(' · '), 6000);
  if (visible() && curAct() && curAct().id === id) render();
}
function askRedo() {
  return new Promise(res => {
    let v = false;
    SS().openSheet(`<div id="actRedoSheet"><h3>이미 만든 기준이 있어요</h3><p class="muted" style="margin:0">새로 넣은 활동지로 기준을 다시 만들까요? 다시 만들면 고친 기준도 지워지고, 채점한 학생은 다시 채점해야 해요.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" id="actKeepCrit">기준 그대로</button><button class="btn primary" type="button" id="actRedoCrit">기준 다시 만들기</button></div></div>`, sh => {
      sh.querySelector('#actKeepCrit').addEventListener('click', () => { v = false; SS().closeSheet(); });
      sh.querySelector('#actRedoCrit').addEventListener('click', () => { v = true; SS().closeSheet(); });
    });
    const root = document.getElementById('sheetRoot');
    if (!root) { res(false); return; }
    const obs = new MutationObserver(() => { if (!root.querySelector('#actRedoSheet')) { obs.disconnect(); res(v); } });
    obs.observe(root, { childList: true, subtree: true });
  });
}
onBundle('act', files => { if (A.view === 'act' && A.step === 1) putFiles(files); else if (views.bundle) views.bundle(files); });

/* ---------- 2단계: 기준 ---------- */
let autoFor = null;
function autoCriteria(a) {
  if (a.items.length || A.busy || autoFor === a.id || !hasContent(a)) return;
  if (ai.ready()) { autoFor = a.id; makeCriteria(a.id); return; }
  // AI 키가 없으면 교사용 글에서 문항·예시 답안만(스펙 4.2 「글이면 AI 없이 표 줄을 맞추고」)
  const items = a.sheet.teacher ? applyKey(itemsFromSheets(a.sheet.student, a.sheet.teacher), a.sheet.teacher) : [];
  autoFor = a.id;
  if (!items.length) return;
  a.items = items; a.confirmed = false; commitAct(a);
  A.note = 'AI 키가 없어 교사용에서 문항·예시 답안만 가져왔어요. ○·△ 기준은 직접 적거나, 설정 › AI에서 키를 넣고 [AI로 기준 다시 만들기]를 눌러 주세요.';
  render();
}
/* 기준 그림·쪽 나누기 그림에 쓰는 이름 칸: 정한 칸(이 활동지·기본), 없으면 맨 위 띠(이름 칸이 흔히 있는 곳). 「이름 칸 가리기」를 끄면 안 가림
   — 빈 활동지 대신 학생이 쓴 활동지를 기준 사진으로 넣어도 이름이 AI로 가지 않게 */
export function critMask(a) {
  const set = getSet();
  if (set.maskOn === false) return null;
  const m = (a && a.mask && a.mask.length ? a.mask : set.mask) || [];
  return m.length ? m : [{ x: 0, y: 0, w: 1, h: 0.18 }];
}
async function critImages(id) {
  const out = [], a = curAct();
  if (A.critFor === id) for (const p of A.critPages.slice(0, 4)) out.push(await SS().files.pageImage(p, critMask(a)));
  return out;
}
async function makeCriteria(id) {
  const a0 = curAct();
  if (!a0 || a0.id !== id) return;
  // 한 번에 한 활동지만: 만드는 중이면 말없이 끝내지 않고 알림
  if (A.busy) { toast(A.busy === 'criteria:' + id ? 'AI가 기준을 만드는 중이에요.' : '다른 활동지의 기준을 만드는 중이에요. 끝난 뒤에 눌러 주세요.', 5000); return; }
  if (!ai.ready()) { toast('설정 › AI에서 키를 넣어 주세요', 5000); return; }
  A.busy = 'criteria:' + id; A.msg = ''; A.note = ''; render();
  try {
    const images = await critImages(id);
    const v = await ai.generateJSON(criteriaFor(a0, images.length), { images, task: 'grade', valid: x => normCriteria(x).length > 0 });
    const a = (curAct() && curAct().id === id) ? curAct() : getActivity(id);
    if (a) {
      a.items = a.sheet.teacher ? applyKey(normCriteria(v), a.sheet.teacher) : normCriteria(v);
      // AI가 비운 예시 답안은 교사용 글에서 맞춘 줄로 채움
      const app = a.sheet.teacher ? itemsFromSheets(a.sheet.student, a.sheet.teacher) : [];
      for (const it of a.items) { const x = app.find(y => y.no === it.no); if (x && x.answer && !String(it.answer || '').trim()) { it.answer = x.answer; it.src = 'teacher'; } }
      a.confirmed = false;
      // 새 기준은 문항이 달라질 수 있어 번호로 남은 선생님 고친 칸은 다시 채점할 때 새로 매김
      a.students.forEach(s => { if (s.status === 'done') s.stale = true; for (const c of Object.values(s.marks || {})) if (c) delete c.manual; });
      commitAct(a);
    }
  } catch (e) { A.msg = e && e.code === 'bad_json' ? 'AI 답을 읽지 못했어요. 다시 눌러 주세요.' : ai.errorMessage(e && e.code, e); }
  A.busy = '';
  refresh(id);
  // 다른 활동지 2단계에서 기다리던 기준: 비었으면 이어서 만들고, 아니면 「다른 활동지…」 줄만 지움(다시 그리지 않아 고치던 칸·첫 누름이 그대로)
  const now = curAct();
  if (!now || now.id === id || !visible() || A.view !== 'act' || A.step !== 2) return;
  const note = box.querySelector('#actOtherBusy');
  if (note) note.remove();
  if (!now.items.length && !editing()) autoCriteria(now);
}
/* 기준을 고치면 확정이 풀리고, 채점한 학생은 「다시 채점」 */
function editItem(a, el) {
  const it = a.items.find(x => x.no === +el.dataset.it);
  if (!it) return;
  it[el.dataset.f] = el.value;
  it.src = 'edit';
  if (a.confirmed) a.confirmed = false;
  a.students.forEach(s => { if (s.status === 'done') s.stale = true; });
  commitAct(a);
  const chip = el.closest('tr') && el.closest('tr').querySelector('.chip');
  if (chip) { chip.textContent = SRC.edit; chip.className = 'chip src-edit'; }
}

/* ---------- 누르기·입력 ---------- */
document.addEventListener('click', e => {
  if (!box || !box.contains(e.target) || !visible()) return;
  const open = e.target.closest('[data-ac-open]');
  // 목록 아래쪽 활동지를 열어도 맨 위(이름·단계 탭)부터 보이게
  if (open && !e.target.closest('[data-ac]')) { openActivity(open.dataset.acOpen); box.scrollIntoView({ block: 'start' }); return; }
  const st = e.target.closest('[data-step]');
  if (st && A.view === 'act') { goStep(+st.dataset.step); return; }
  const b = e.target.closest('[data-ac]');
  if (!b) return;
  const act = b.dataset.ac, a = curAct();
  if (act === 'new') startNew();
  else if (act === 'back') { A.view = 'list'; A.draft = null; render(); }
  else if (act === 'sample') { const s = sampleActivity(); if (saveActivity(s)) { render(); toast('예시 활동지를 넣었어요'); } }
  else if (act === 'records' && views.records) { A.view = 'records'; render(); }
  // 활동지 만들기(스펙 2026-11-15-docedit-minutes-quiz §3): activity-maker.js가 registerView('make')로 붙임
  else if (act === 'make' && views.make) { A.view = 'make'; if (views.make.open) views.make.open(); render(); box.scrollIntoView({ block: 'start' }); }
  // 수업 아이디어(스펙 2026-11-18-lesson-idea-design): idea.js가 registerView('idea')로 붙임
  else if (act === 'idea') openIdea();
  else if (act === 'del') {
    const id = b.dataset.id, s = listActivities().find(x => x.id === id);
    SS().openSheet(`<h3>「${esc((s && s.title) || '활동지')}」를 지울까요?</h3><p class="muted" style="margin:0">채점 결과와 학생별 기록도 함께 지워져요.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="actDelOk">지우기</button></div>`,
    sh => sh.querySelector('#actDelOk').addEventListener('click', () => { removeActivity(id); SS().closeSheet(); render(); }));
  } else if (!a) return;
  else if (act === 'next') goStep(2);
  else if (act === 'review') openReview(a.id);
  else if (act === 'criteria') {
    // 선생님이 고친 기준은 물은 뒤에만 다시 만듦(새 활동지를 넣을 때와 같게)
    if (!A.busy && ai.ready() && a.items.some(it => it.src === 'edit')) {
      ask({ title: '고친 기준이 있어요', text: 'AI로 다시 만들면 직접 고친 기준도 모두 바뀌고, 채점한 학생은 다시 채점해야 해요.', ok: '다시 만들기' }).then(ok => { if (ok && curAct() && curAct().id === a.id) makeCriteria(a.id); });
    } else makeCriteria(a.id);
  }
  else if (act === 'addItem') { addItem(a); a.confirmed = false; commitAct(a); render(); }
  else if (act === 'delItem') { dropItems(a, x => x.no !== +b.dataset.no); a.confirmed = false; commitAct(a); render(); }
  else if (act === 'confirm') {
    if (!a.confirmed) { dropItems(a, x => String(x.ask || '').trim() || String(x.answer || '').trim()); a.confirmed = a.items.length > 0; commitAct(a); }
    if (a.confirmed) goStep(3); else render();
  }
});
document.addEventListener('input', e => {
  if (!box || !box.contains(e.target) || !visible()) return;
  const a = curAct(), el = e.target;
  if (!a) return;
  if (el.dataset.it && el.dataset.f && el.dataset.f !== 'type') editItem(a, el);
  else if (el.dataset.meta && el.tagName === 'INPUT') { a.meta[el.dataset.meta] = el.value; commitAct(a); }
});
document.addEventListener('change', e => {
  if (!box || !box.contains(e.target) || !visible()) return;
  const a = curAct(), el = e.target;
  if (!a) return;
  if (el.dataset.it && el.dataset.f === 'type') { editItem(a, el); render(); }
  else if (el.dataset.meta === 'subject') { a.meta.subject = el.value; commitAct(a); }
  else if (el.dataset.meta === 'term') { a.meta.term = Number(el.value) || null; commitAct(a); }
  else if (el.dataset.meta === 'date') { a.meta.date = el.value; a.meta.term = termOf(el.value, getSchool().breaks); commitAct(a); render(); }
});
document.addEventListener('focusout', () => setTimeout(() => { if (pendingRefresh && !editing() && visible()) { pendingRefresh = false; render(); } }, 0));

/* 떠 있는 버튼: 수업 활동지 글 → 새 활동지 1단계. 머리(교과·차시·제목)가 같은 파일(학생용·교사용)은 활동지 하나로, 다른 활동지는 따로 */
const sameSheet = (f, texts) => { const m = readMeta((texts && texts.get(f)) || ''); return [m.subject, m.lesson, m.title].some(Boolean) ? [m.subject, m.lesson, m.title].join('|') : f.name; };
function sheetGroups(files, texts) {
  const g = new Map();
  for (const f of files) { const k = sameSheet(f, texts); if (!g.has(k)) g.set(k, []); g.get(k).push(f); }
  return [...g.values()];
}
registerInbox('activity', {
  act: (files, ctx) => { const n = sheetGroups(files, ctx && ctx.texts).length; return n > 1 ? `새 활동지 ${n}개로 넣기(학생용·교사용 나누기)` : '새 활동지로 넣기(학생용·교사용 나누기)'; },
  async run(files, v, opts) {
    go('evaluate', 'activity');
    for (const group of sheetGroups(files, opts && opts.texts)) { startNew(); await putFiles(group); }
    return '';
  }
});

onEnter('evaluate', (tab, section) => {
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'act-box'; section.append(box); }
  curTab = tab;
  box.hidden = tab !== 'activity';
  if (tab === 'activity') render();
});
