/* 계획 › 연간계획: 1 자료 넣기 → 2 작년 평가 → 3 지침 점검 → 4 초안 → 5 일정 (PRD 5.3).
   AI 답은 시작할 때의 계획 id에 저장해서, 그사이 다른 계획·메뉴로 가도 섞이지 않음 */
import { ico } from '../../core/icons.js';
import { onFlush } from '../../core/store.js';
import { onEnter, go as goMenu } from '../../core/shell.js';
import { registerInbox } from '../../core/inbox.js';
import * as ai from '../../core/ai.js';
import { aiRowHTML } from '../../core/ai-roles.js';
import { fileMessage } from '../../core/files.js';
import { capNote } from '../../core/text-limit.js';
import { stripPersonal, readStripped, personalMsg } from '../../core/survey.js';
import { getSchool } from '../../core/settings.js';
import { toast, copyText } from '../../core/ui.js';
import { exportButton, exportDoc } from '../../core/doc-export.js';
import { formSlotHTML, registerFormDoc } from '../../core/school-form.js';
import { listEvents, setEvents, removeEvents, dayIssues, suggestDates, weekday } from '../../core/calendar.js';
import { stepsHTML } from '../../core/steps.js';
import { keepFiles } from '../../core/keep-files.js';
import { introHTML, aiNoteHTML } from '../../core/ui-parts.js';
import { rvBoxHTML, runPlanReview, onRvClick, markDone, dropOpen, hasOpen, clearState } from './plan-review.js';
import { reformHTML, registerReform, keepLastForm, dropReform } from './reform.js';
import { yearOlds, yearHeads, yearAccepts, applyYear, yearRestore } from './reform-model.js';
import { SECTIONS, TEXT_SECTIONS, yearOutline, draftOutline, textKeys, insertKey, isExtra, newPlan, listPlans, getPlan, savePlan, deletePlan, currentId, setCurrent, normReview, normGuide, normDraft, overlap, guideStatus, insertSentence, planDoc, planText, textForAI, sourceForAI, ownerForAI, fitSchedule, num } from './year-model.js';

const STEPS = ['자료 넣기', '작년 평가', '지침 점검', '초안', '일정'];
const SRC = [
  ['lastPlan', '작년(기존) 계획서', '.hwp·.hwpx·PDF 파일을 넣거나 붙여넣어 주세요. 초안이 이 계획서의 목차·짜임을 그대로 따라요. (선택)'],
  ['lastResult', '작년 결과', '만족도 설문, 실적, 반성 메모 — 파일(.hwp·.hwpx·PDF·CSV·엑셀)이나 붙여넣기 (선택)'],
  ['guide', '올해 지침·공문', '교육청 지침·공문을 넣거나 붙여넣어 주세요. (선택)']
];
const won = n => Number(n || 0).toLocaleString('ko-KR');
// AI로 보내는 자료 글: 명단·전화번호 줄과 이름을 거른 뒤, 직함 앞뒤 교직원 이름(「이바다 선생님」「한가람 주무관」)·맡은 일 쌍점 뒤 이름도 ○○○로, 계좌 줄은 뺌
const srcAI = t => sourceForAI(stripPersonal(t).text);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let box = null, curTab = 'year';
let plan = getPlan(currentId()) || newPlan();
let saved = !!getPlan(plan.id);
const busy = {};   // 계획 id → 하는 일 ('review' 등)
const errs = {};   // 계획 id → 오류 문구
const reading = {}; // 계획 id → 파일 읽는 중 안내
const MAX_SRC = 60000; // 자료 칸 하나에 저장하는 글자 수
const AI_SRC = { lastPlan: 12000, lastResult: 20000, guide: 15000 }; // 그중 AI로 보내는 앞부분(넘으면 칸 아래에 알림 — 지침 뒤쪽 항목이 말없이 점검에서 빠지지 않게)
const STEP_OF = { review: 2, guide: 3, draft: 4 }; // AI 일 → 결과를 보이는 단계
let warnedFull = false;
let showPrev = false; // 1단계 「지난 계획에서 불러오기」 목록

/* 이름을 넣었거나 이미 저장된 계획이면 저장하고 목록을 고침 */
/* 글을 칠 때는 잠깐 멈춘 뒤 한 번만 저장 (치는 글자마다 목록 전체를 다시 쓰지 않게). 다른 일을 하기 전에는 flushSave */
let saveT = 0;
function persistSoon() { clearTimeout(saveT); saveT = setTimeout(persist, 400); }
function flushSave() { if (saveT) persist(); }
onFlush(flushSave);
document.addEventListener('menu:go', flushSave); // 다른 메뉴로 갈 때
function persist() {
  clearTimeout(saveT); saveT = 0;
  if (!saved && !plan.name.trim()) return;
  // 화면에서 고치는 값(빈 예산 줄 등)은 그대로 두고 저장 시각만 받음
  const s = savePlan(plan);
  if (!s) { if (!warnedFull) { warnedFull = true; toast('저장 공간이 모자라 저장하지 못했어요. 쓰지 않는 계획을 지우거나 긴 자료를 줄여 주세요.', 8000); } return; }
  warnedFull = false;
  plan.updatedAt = s.updatedAt;
  saved = true;
  setCurrent(plan.id);
  renderList();
}
/* AI 답 등을 그 계획(id)에 반영. 보고 있는 계획이면 화면 값도 바꿈 */
function apply(id, fn) {
  flushSave(); // 친 글을 먼저 저장해야 아래에서 다시 읽어도 남음
  const p = getPlan(id);
  if (!p) return;
  fn(p);
  const s = savePlan(p);
  if (!s) { toast('저장 공간이 모자라 저장하지 못했어요.', 6000); return; }
  if (plan.id === id) plan = s;
  renderList();
}
/* AI 일이 끝나면: 그 결과를 보이는 단계를 보고 있을 때만 다시 그림 (다른 단계에서 치는 글이 끊기지 않게) */
function finish(id, kind) {
  delete busy[id];
  if (!visible() || plan.id !== id) return;
  if (plan.step === STEP_OF[kind]) renderMain();
  else if (errs[id]) toast(errs[id], 6000);
}
const cap = t => String(t).slice(0, MAX_SRC);
const visible = () => curTab === 'year' && box && box.isConnected && !box.closest('[hidden]');
/* 확정한 계획을 고치면 다시 「작성 중」, 학사일정에서도 그 계획의 일정을 뺌(옮기거나 뺀 옛 날짜가 남지 않게 — 다시 확정하면 새로 넣음, 행사계획과 같음) */
function unconfirm(p = plan) {
  if (p.status !== 'final') return;
  p.status = 'draft';
  removeEvents('year:' + p.id);
}

/* ---------- 그리기 ---------- */
function render() {
  if (!box) return;
  const html = `<div class="m-page yp-page">
    <div class="m-head"><h2>연간계획</h2>${introHTML('year', '작년 자료와 올해 지침으로 올해 계획서 초안과 월별 일정을 만들어요.')}</div>
    <div class="yp-grid">
      <aside class="yp-side" aria-labelledby="ypListH">
        <div class="yp-side-h"><b id="ypListH">지난 계획</b><button class="btn text" type="button" data-y="new">+ 새 계획</button></div>
        <ul class="yp-list" id="ypList"></ul>
      </aside>
      <section class="yp-main" id="ypMain"></section>
    </div>
    <input type="file" id="ypFile" accept=".hwp,.hwpx,.pdf,.csv,.xlsx,.txt" multiple hidden>
  </div>`;
  keepFiles(box, () => { box.innerHTML = html; renderList(); renderMain(); }); // 파일 고르기 창이 열린 채 다시 그려도 고른 파일이 들어가게(core/keep-files.js)
}

/* 목록이 그대로면 다시 그리지 않음 (저장할 때마다 단추를 바꾸면 누르는 중인 단추가 사라짐) */
const listShown = new WeakMap();
function renderList() {
  const ul = box && box.querySelector('#ypList');
  if (!ul) return;
  const list = listPlans();
  const html = list.length ? list.map(p => `<li><button type="button" class="yp-item" data-yp="${esc(p.id)}" ${p.id === plan.id ? 'aria-current="true"' : ''}>
      <b>${esc(p.name || '이름 없는 계획')}</b><span class="muted">${p.year}학년도 · ${p.status === 'final' ? '확정' : '작성 중'}</span></button></li>`).join('')
    : '<li class="muted yp-none">아직 없어요.</li>';
  if (listShown.get(ul) !== html) { ul.innerHTML = html; listShown.set(ul, html); }
}

function renderMain() {
  const main = box && box.querySelector('#ypMain');
  if (!main) return;
  const step = plan.step;
  const body = step === 1 ? step1() : step === 2 ? step2() : step === 3 ? step3() : step === 4 ? step4() : step5();
  main.innerHTML = stepsHTML(STEPS, step, plan.maxStep)
    + (step >= 2 && step <= 4 ? '<div class="ai-line">' + aiRowHTML('plan') + aiNoteHTML('넣은 자료와 업무 칸을 보내요. 교직원 이름·전화번호는 ○○○로 가려서 보내요.') + '</div>' : '')
    + (errs[plan.id] ? `<div class="banner err" role="alert"><span class="grow">${esc(errs[plan.id])}</span></div>` : '')
    + body
    + `<div class="row yp-nav">${step > 1 ? '<button class="btn" type="button" data-y="prev">이전</button>' : ''}<span class="grow"></span>${step < 5 ? '<button class="btn primary" type="button" data-y="next">다음</button>' : ''}</div>`
    + (saved ? `<div class="row yp-del"><button class="btn text yp-danger" type="button" data-y="delete">이 계획 지우기</button></div>` : '');
}

function step1() {
  const s = getSchool();
  const f = (k, label, { req, ph, area, type } = {}) => `<label class="yp-f${area ? ' wide' : ''}"><span class="lab">${label}${req ? ' <b class="req" aria-hidden="true">*</b>' : ''}</span>`
    + (area ? `<textarea class="field" id="yp${k[0].toUpperCase() + k.slice(1)}" data-pk="${k}" rows="2" placeholder="${esc(ph || '')}">${esc(plan[k])}</textarea>`
      : `<input class="field" id="yp${k[0].toUpperCase() + k.slice(1)}" data-pk="${k}" ${type ? `type="${type}"` : ''} value="${esc(plan[k])}" placeholder="${esc(ph || '')}" autocomplete="off">`) + '</label>';
  return `<div class="yp-card">
      <h3>업무</h3>
      <div class="yp-fields">
        ${f('name', '업무명', { req: true, ph: '예) 독서교육' })}
        ${f('year', '학년도', { type: 'number' })}
        ${f('goal', '올해 목표', { req: true, ph: '한두 문장. 예) 스스로 책을 고르고 즐기는 독서 습관을 기른다.', area: true })}
        ${f('owner', '담당자', { ph: '예) 독서교육부 ○○○' })}
        ${f('budget', '예산', { ph: '예) 120만 원 (도서 구입비 포함)' })}
      </div>
      <p class="muted yp-school">학교 현황: ${esc(s.name || '학교명 없음')} · 학급 ${s.classes || '-'}개 · 학생 ${s.students || '-'}명
        <button class="btn text" type="button" data-y="school">설정 › 학교 정보에서 바꾸기</button></p>
    </div>
    <div class="yp-card">
      <h3>자료</h3>
      ${reading[plan.id] ? `<p class="muted"><span class="spin"></span> ${esc(reading[plan.id])}</p>` : ''}
      ${SRC.map(([k, label, hint]) => `<div class="yp-src">
        <div class="yp-src-h"><span class="lab">${label}</span><span class="row">${k === 'lastPlan' ? '<button class="btn text" type="button" data-y="importPrev">지난 계획에서 불러오기</button>' : ''}<button class="btn" type="button" data-file="${k}" data-drop-pick>파일 넣기</button></span></div>
        ${k === 'lastPlan' && showPrev ? prevHTML() : ''}
        <p class="muted">${hint}</p>
        <div class="yp-files muted" data-for="${k}">${plan.sourceNames[k].length ? '넣은 파일: ' + plan.sourceNames[k].map(esc).join(', ') : ''}</div>
        <textarea class="field" data-src="${k}" rows="4" placeholder="여기에 붙여넣어도 돼요" aria-label="${label}">${esc(plan.sources[k])}</textarea>
        <p class="muted yp-cap" data-cap="${k}" ${capNote(plan.sources[k].length, AI_SRC[k]) ? '' : 'hidden'}>${capNote(plan.sources[k].length, AI_SRC[k])}</p>
      </div>`).join('')}
    </div>`;
}

function prevHTML() {
  const list = listPlans().filter(p => p.status === 'final' && p.id !== plan.id);
  return `<div class="yp-prev" id="ypPrev">${list.length ? list.map(p => `<button class="btn" type="button" data-prev="${esc(p.id)}">${p.year}학년도 ${esc(p.name)}</button>`).join('')
    : '<span class="muted">확정한 지난 계획이 없어요.</span>'}</div>`;
}

function step2() {
  if (!plan.sources.lastResult.trim()) return `<div class="yp-card"><p class="banner info" id="ypNote"><span class="grow">작년 결과 없이 목표와 지침으로 만들어요.</span></p></div>`;
  if (busy[plan.id] === 'review') return `<div class="yp-card" id="ypReview"><p class="muted"><span class="spin"></span> 작년 결과를 살펴보고 있어요…</p></div>`;
  const r = plan.review;
  if (!r) return `<div class="yp-card" id="ypReview"><p class="muted">작년 결과를 아직 평가하지 않았어요.</p><div class="row"><button class="btn primary" type="button" data-y="review">작년 결과 평가하기</button></div></div>`;
  const list = (items, empty) => items.length ? `<ul class="yp-ul">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p class="muted">${empty}</p>`;
  return `<div class="yp-card" id="ypReview">
      <div class="yp-review">
        <section><h3>잘된 점</h3>${list(r.good, '없어요.')}</section>
        <section><h3>아쉬운 점</h3>${r.bad.length ? r.bad.map(b => `<div class="yp-weak"><p class="yp-weak-t">${esc(b.text)}</p>
          <p class="muted">올해 개선 방향 — 반영할 것을 고르세요</p>
          ${b.ideas.map(i => `<label class="yp-idea"><input type="checkbox" data-idea="${esc(i)}" ${r.picked.includes(i) ? 'checked' : ''}>${esc(i)}</label>`).join('')}</div>`).join('') : '<p class="muted">없어요.</p>'}</section>
        <section><h3>수치 변화</h3>${list(r.numbers, '결과에 수치가 없어요.')}</section>
      </div>
      <div class="row"><button class="btn text" type="button" data-y="review">다시 평가</button></div>
    </div>`;
}

function step3() {
  if (!plan.sources.guide.trim()) return `<div class="yp-card"><p class="banner info" id="ypGuideNone"><span class="grow">올해 지침 자료가 없어요. 이 단계는 건너뛰어도 돼요. 1단계에서 지침·공문을 넣으면 꼭 들어가야 할 항목을 점검해 줘요.</span></p></div>`;
  if (busy[plan.id] === 'guide') return `<div class="yp-card"><p class="muted"><span class="spin"></span> 지침에서 꼭 들어가야 할 항목을 찾고 있어요…</p></div>`;
  if (!plan.guide) return `<div class="yp-card"><p class="muted">지침을 아직 살펴보지 않았어요.</p><div class="row"><button class="btn primary" type="button" data-y="guide">지침 항목 뽑기</button></div></div>`;
  const st = guideStatus(plan.guide, plan.draft);
  return `<div class="yp-card">
      <h3>지침 점검표</h3>
      ${plan.draft ? `<p class="muted">빠진 항목은 [넣기]로 초안에 더할 수 있어요.</p>` : '<p class="banner info"><span class="grow">초안을 만든 뒤 반영 여부를 보여 줘요. 이 항목들은 초안을 쓸 때 함께 넣어요.</span></p>'}
      <ul class="yp-guide" id="ypGuide">${st.map((g, i) => `<li data-g="${i}" class="${!plan.draft ? '' : g.included ? 'in' : 'out'}">
        <div class="yp-guide-h"><b>${esc(g.item)}</b>${plan.draft ? `<span class="yp-tag ${g.included ? 'ok' : 'no'}">${g.included ? '반영됨' : '빠짐'}</span>` : ''}</div>
        ${plan.draft && !g.included && g.sentence ? `<div class="yp-guide-s"><span class="muted">${esc(labelOf(plan.draft, insertKey(plan.draft, g.section)))}에 넣을 문장: </span>${esc(g.sentence)}
          <button class="btn tonal" type="button" data-insert="${i}">넣기</button></div>` : ''}</li>`).join('')}</ul>
      <div class="row"><button class="btn text" type="button" data-y="guide">다시 뽑기</button></div>
    </div>`;
}

function overlapHTML() {
  const r = plan.draft ? overlap(plan.sources.lastPlan, plan.draft) : null;
  if (!r) return '';
  const hi = r.percent >= 60;
  return `<div class="banner ${hi ? 'warn' : 'info'}" id="ypOverlap"><span class="grow"><b>작년 계획과 ${r.percent}% 같아요.</b>${hi ? ' 아래 문장을 올해 목표·지침에 맞게 새로 써 주세요.' : ''}
    ${hi ? `<ul class="yp-same-list">${r.same.map(x => `<li class="yp-same">${esc(x)}</li>`).join('')}</ul>` : ''}</span></div>`;
}

function step4() {
  if (busy[plan.id] === 'draft') return `<div class="yp-card"><p class="muted"><span class="spin"></span> 초안을 쓰고 있어요. 다른 메뉴로 가도 계속 써요…</p></div>`;
  const d = plan.draft;
  const O = yearOutline(plan.sources.lastPlan);
  if (!d) return `<div class="yp-card"><h3>초안</h3><p class="muted">작년 문장은 옮기지 않고 올해 목표·지침에 맞게 새로 써요(법령·근거는 그대로).</p>
    ${O.items.length ? `<p class="banner info" id="ypOutlineNote"><span class="grow">작년(기존) 계획서 목차 그대로 써요(${O.items.length}칸): ${esc(O.items.map(o => o.title).join(' · '))}</span></p>` : ''}
    <div class="row"><button class="btn primary" type="button" data-y="draft">초안 만들기</button></div></div>`;
  const copy = k => `<button class="btn text" type="button" data-copy="${k}">복사</button>`;
  const sum = d.budget.reduce((s, b) => s + b.amount, 0);
  const ROMAN = 'ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩⅪⅫ';
  const sec = ([k, label], i) => {
    const h = `<div class="yp-sec-h"><h3>${d.roman ? (ROMAN[i] || i + 1) : i + 1}. ${esc(label)}</h3>${copy(k)}</div>`;
    if (k === 'schedule') return `<section class="yp-sec">${h}<div class="yp-tbl-wrap"><table class="yp-tbl" id="ypSched"><thead><tr><th>날짜</th><th>내용</th></tr></thead><tbody>${d.schedule.map(x => `<tr><td class="num">${esc(x.date || (x.month ? x.month + '월' : '날짜 미정'))}</td><td>${esc(x.title)}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">없어요</td></tr>'}</tbody></table></div><p class="muted">날짜는 5단계 「일정」에서 정하고 겹치는 날을 확인해요.</p></section>`;
    if (k === 'budget') return `<section class="yp-sec">${h}<div class="yp-tbl-wrap"><table class="yp-tbl" id="ypBudget"><thead><tr><th>항목</th><th>금액(원)</th><th>비고</th><th></th></tr></thead><tbody>${d.budget.map((b, j) => `<tr>
        <td><input class="field" data-bud="${j}" data-f="name" value="${esc(b.name)}" aria-label="항목"></td>
        <td><input class="field num" data-bud="${j}" data-f="amount" value="${b.amount}" inputmode="numeric" aria-label="금액"></td>
        <td><input class="field" data-bud="${j}" data-f="note" value="${esc(b.note)}" aria-label="비고"></td>
        <td><button class="icon-btn" type="button" data-budel="${j}" aria-label="이 항목 빼기">${ico('x')}</button></td></tr>`).join('')}</tbody>
        <tfoot><tr><td>합계</td><td class="num" id="ypBudSum">${won(sum)}</td><td colspan="2"></td></tr></tfoot></table></div>
        <div class="row"><button class="btn text" type="button" data-y="budAdd">+ 항목 더하기</button></div></section>`;
    return `<section class="yp-sec">${h}<textarea class="field${hasOpen(plan, k) ? ' rv-mark' : ''}" data-sec="${k}" rows="${k === 'details' ? 8 : 4}" aria-label="${esc(label)}">${esc(d[k] || '')}</textarea></section>`;
  };
  // 작년(기존) 계획서 목차로 쓴 초안은 그 차례·제목 그대로
  const order = d.outline && d.outline.length ? d.outline.map(o => [o.key, o.title]) : SECTIONS;
  return `<div id="ypOverlapBox">${overlapHTML()}</div><div id="ypRvBox">${rvBox()}</div>
    ${d.outline && d.outline.length ? `<p class="muted" id="ypOutlineUsed">${d.fromForm ? '학교 새 서식 차례 그대로예요(5단계 [새 서식으로 바꾸기]).' : '작년(기존) 계획서 목차 그대로예요.'} 한글 파일도 이 차례로 나가요.</p>` : ''}
    <div class="yp-card" id="ypDraft">${order.map(sec).join('')}
      <div class="row"><button class="btn text" type="button" data-y="draft">다시 만들기 (고친 내용은 사라져요)</button></div></div>`;
}

const fmtDay = d => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일(${'일월화수목금토'[weekday(d)]})`;
function step5() {
  const d = plan.draft;
  if (!d) return `<div class="yp-card"><p class="muted">초안을 먼저 만들어 주세요.</p><div class="row"><button class="btn primary" type="button" data-step="4">4단계 초안으로</button></div></div>`;
  const ctx = { breaks: getSchool().breaks, events: listEvents(), source: 'year:' + plan.id };
  const bad = d.schedule.filter(x => x.date && dayIssues(x.date, ctx).length).length;
  const rows = d.schedule.map((x, i) => {
    const c = dayCheck(x, i, ctx);
    return `<tr data-i="${i}" class="${c.bad ? 'yp-bad' : ''}">
      <td><input class="field" type="date" data-date="${i}" value="${esc(x.date)}" aria-label="${i + 1}번째 일정 날짜"></td>
      <td><input class="field" data-title="${i}" value="${esc(x.title)}" aria-label="${i + 1}번째 일정 내용"></td>
      <td class="yp-check">${c.html}</td>
      <td><button class="icon-btn" type="button" data-schdel="${i}" aria-label="이 일정 빼기">${ico('x')}</button></td></tr>`;
  }).join('');
  const fin = plan.status === 'final';
  return `<div class="yp-card">
      <h3>월별 추진 일정</h3>
      <p class="muted">주말·공휴일·방학·다른 일정과 겹치면 알려 주고 가까운 날짜 2개를 추천해요.</p>
      <div id="ypDaysSum">${daysSumHTML(bad, d.schedule.length)}</div>
      <div class="yp-tbl-wrap"><table class="yp-tbl yp-days" id="ypDays"><thead><tr><th>날짜</th><th>내용</th><th>확인</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">일정이 없어요.</td></tr>'}</tbody></table></div>
      <div class="row"><button class="btn text" type="button" data-y="schedAdd">+ 일정 더하기</button></div>
    </div>
    <div class="yp-card">
      <h3>내보내기와 확정</h3>
      <p class="muted">확정하면 일정이 학사일정에 들어가고, 다음 해 「작년 계획서」로 불러올 수 있어요.</p>
      ${fin ? '<p class="banner ok"><span class="grow">확정한 계획이에요. 고치면 다시 「작성 중」이 돼요.</span></p>' : ''}
      <div class="row yp-out">${formSlotHTML('year', exportButton('data-y="hwpx"'))}${reformHTML('year')}<button class="btn" type="button" data-copy="schedule">일정 복사</button><span class="grow"></span>
        <button class="btn primary" type="button" data-y="final">${fin ? '다시 확정' : '확정'}</button></div>
    </div>`;
}

function dayCheck(x, i, ctx) {
  const issues = x.date ? dayIssues(x.date, ctx) : [];
  const sug = issues.length ? suggestDates(x.date, ctx) : [];
  return { bad: issues.length > 0, html: `<span class="yp-why">${x.date ? esc(issues.join(' · ')) : '<span class="muted">날짜를 정해 주세요</span>'}</span>`
    + (sug.length ? `<div class="yp-sug">${sug.map(s => `<button class="btn tonal" type="button" data-suggest="${s}" data-i="${i}">${fmtDay(s)}</button>`).join('')}</div>` : '') };
}
const daysSumHTML = (bad, n) => (n ? `<p class="banner ${bad ? 'warn' : 'ok'}"><span class="grow">${bad ? `겹치는 일정이 ${bad}개 있어요.` : '겹치는 일정이 없어요.'}</span></p>` : '');
/* 날짜를 바꾸면 그 줄의 확인 칸과 위 요약만 고침 (날짜 칸은 다시 그리지 않음 — 키보드로 치는 중이어도 끊기지 않게) */
function refreshDays(i) {
  const d = plan.draft, tr = box && box.querySelector(`#ypDays tr[data-i="${i}"]`);
  if (!d || !tr || !d.schedule[i]) return;
  const ctx = { breaks: getSchool().breaks, events: listEvents(), source: 'year:' + plan.id };
  const c = dayCheck(d.schedule[i], i, ctx);
  tr.classList.toggle('yp-bad', c.bad);
  tr.querySelector('.yp-check').innerHTML = c.html;
  const sum = box.querySelector('#ypDaysSum');
  if (sum) sum.innerHTML = daysSumHTML(d.schedule.filter(x => x.date && dayIssues(x.date, ctx).length).length, d.schedule.length);
}

function setSchedule(i, patch) {
  const x = plan.draft && plan.draft.schedule[i];
  if (!x) return;
  Object.assign(x, patch);
  if (patch.date !== undefined) x.month = x.date ? +x.date.slice(5, 7) : x.month;
  unconfirm();
  persist();
}

function confirmPlan() {
  if (!plan.draft) return;
  plan.status = 'final';
  persist();
  const items = plan.draft.schedule.filter(x => x.date).map(x => ({ date: x.date, title: `${plan.name}: ${x.title}` }));
  setEvents('year:' + plan.id, items);
  renderList(); renderMain();
  toast(`확정했어요. 학사일정에 ${items.length}개를 넣었어요`);
}

function askDelete() {
  const id = plan.id, S = window.SSAM;
  if (!S || !S.openSheet) return;
  S.openSheet(`<h3>「${esc(plan.name || '이름 없는 계획')}」 지우기</h3>
    <p class="muted" style="margin:0">계획서·일정·넣은 자료가 모두 지워지고, 확정해서 학사일정에 넣은 일정도 빠져요. 되돌릴 수 없어요.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>그만두기</button><button class="btn primary" type="button" data-y="deleteYes">지우기</button></div>`,
  sh => sh.querySelector('[data-y="deleteYes"]').addEventListener('click', () => {
    deletePlan(id); removeEvents('year:' + id); dropReform('year', id);
    S.closeSheet();
    plan = listPlans()[0] || newPlan(); saved = !!getPlan(plan.id);
    if (saved) setCurrent(plan.id);
    render(); toast('지웠어요');
  }));
}

async function downloadHwpx() {
  if (!plan.draft) return;
  try { toast(await exportDoc(planDoc(plan), `${plan.year}학년도 ${plan.name || '업무'} 운영 계획`), 6000); }
  catch (e) { toast('파일을 저장하지 못했어요'); }
}

/* ---------- AI: 작년 평가 ---------- */
function reviewPrompt(p) {
  return `[작년 평가]\n학교 업무 연간계획을 돕는 도우미예요. 아래 작년 운영 결과(설문·실적·반성)를 보고 평가해 주세요.\n`
    + `업무: ${p.name}\n올해 목표: ${textForAI(p.goal)}\n\n작년 결과:\n"""\n${srcAI(p.sources.lastResult).slice(0, AI_SRC.lastResult)}\n"""\n\n`
    + '규칙:\n- good: 잘된 점 2~4개(짧은 문장)\n- bad: 아쉬운 점 1~4개, 각각 ideas에 올해 개선 방향 2~3개(실행할 수 있는 짧은 문장)\n'
    + '- numbers: 결과에 나온 수치 변화(없으면 빈 배열). 결과에 없는 숫자는 지어내지 않음\n\n'
    + '답은 JSON 하나만: {"good":["…"],"bad":[{"text":"…","ideas":["…","…"]}],"numbers":["…"]}';
}
async function runReview() {
  const id = plan.id;
  if (busy[id] || !plan.sources.lastResult.trim()) return;
  if (!ai.ready()) { errs[id] = '작년 결과를 살펴볼 AI를 먼저 정해 주세요. 왼쪽 아래 AI에서 정할 수 있어요.'; renderMain(); return; }
  busy[id] = 'review'; delete errs[id];
  renderMain();
  try {
    const v = await ai.generateJSON(reviewPrompt(plan), { task: 'plan', valid: x => x && !Array.isArray(x) && (Array.isArray(x.good) || Array.isArray(x.bad)) });
    const r = normReview(v);
    apply(id, p => { p.review = { ...r, picked: [] }; });
  } catch (e) {
    errs[id] = ai.errorMessage(e && e.code, e);
  }
  finish(id, 'review');
}

/* ---------- AI: 지침 점검 ---------- */
function guidePrompt(p) {
  return `[지침 점검]\n학교 업무 연간계획을 돕는 도우미예요. 아래 올해 지침·공문에서 「${p.name}」 계획서에 꼭 들어가야 할 항목을 3~8개 뽑아 주세요.\n\n`
    + `지침:\n"""\n${srcAI(p.sources.guide).slice(0, AI_SRC.guide)}\n"""\n\n`
    + '규칙:\n- item: 항목 이름(짧게)\n- keywords: 계획서에 그대로 나올 만한 핵심어 2~3개\n- sentence: 계획서에 넣을 한 문장\n'
    + '- section: purpose(목적)·policy(방침)·details(세부 추진 계획)·evaluation(평가 계획) 중 그 문장이 들어갈 곳\n'
    + '- 지침에 없는 항목은 지어내지 않음\n\n답은 JSON 배열 하나만: [{"item":"…","keywords":["…","…"],"sentence":"…","section":"details"}]';
}
async function runGuide() {
  const id = plan.id;
  if (busy[id] || !plan.sources.guide.trim()) return;
  if (!ai.ready()) { errs[id] = '지침을 살펴볼 AI를 먼저 정해 주세요. 왼쪽 아래 AI에서 정할 수 있어요.'; renderMain(); return; }
  busy[id] = 'guide'; delete errs[id];
  renderMain();
  try {
    const v = await ai.generateJSON(guidePrompt(plan), { task: 'plan', valid: x => Array.isArray(x) && normGuide(x).length > 0 });
    apply(id, p => { p.guide = normGuide(v); });
  } catch (e) { errs[id] = ai.errorMessage(e && e.code, e); }
  finish(id, 'guide');
}

/* 학교 계획서 양식(.hwpx)으로 내려받기: 지금 계획 */
registerFormDoc('year', () => (plan && plan.draft ? { doc: planDoc(plan), name: `${plan.year}학년도 ${plan.name || '업무'} 운영 계획` } : null));
/* 5단계 [새 서식으로 바꾸기](reform.js): 초안 칸(목차 차례) → 새 서식의 큰 제목 차례로 outline·글을 바꿈(지침 점검·작년 비교는 새 textKeys로) */
registerReform('year', {
  kind: '연간계획',
  id: () => plan && plan.id,
  ready: () => !!(plan && plan.draft),
  busy: () => !!busy[plan.id],
  title: () => `${plan.year}학년도 ${plan.name || '업무'} 운영 계획`,
  context: () => [`업무: ${plan.name}`, plan.goal.trim() && `올해 목표: ${textForAI(plan.goal)}`].filter(Boolean).join('\n'),
  heads: yearHeads,
  accepts: yearAccepts,
  read: () => {
    flushSave();
    const id = plan.id, d = plan.draft, olds = yearOlds(d);
    return { olds, apply: (f, H) => apply(id, p => { p.draft = applyYear(d, f, H, olds); p.rv = []; unconfirm(p); }) };
  },
  snapshot: () => ({ draft: JSON.parse(JSON.stringify(plan.draft)), rv: plan.rv }),
  // 일정·예산 표는 바꾸기와 상관없으므로 지금 그대로(바꾼 뒤 고친 날짜·예산이 남게)
  restore: s => apply(plan.id, p => { p.draft = yearRestore(p.draft, s.draft); p.rv = s.rv; unconfirm(p); }),
  rerender: () => { if (visible()) renderMain(); },
  done: '4단계 「초안」에서 칸 글을 확인해 주세요.'
});

/* ---------- AI: 초안 ---------- */
function draftPrompt(p) {
  const s = getSchool();
  const picked = p.review ? p.review.picked : [];
  const lines = [
    `업무: ${p.name}`, `학년도: ${p.year}학년도 (${p.year}-03-01 ~ ${p.year + 1}-02-28)`, `올해 목표: ${textForAI(p.goal)}`,
    `학교 현황: ${s.name || '(학교명 없음)'}, 학급 ${s.classes || '-'}개, 학생 ${s.students || '-'}명`,
    // 담당자 칸은 부서만(교직원 이름·전화번호는 AI로 보내지 않음)
    p.owner.trim() && `담당자: ${ownerForAI(p.owner)}`, p.budget.trim() && `예산: ${textForAI(p.budget)}`,
    p.review && p.review.good.length && `작년에 잘된 점: ${p.review.good.join(' / ')}`,
    p.review && p.review.bad.length && `작년에 아쉬운 점: ${p.review.bad.map(b => b.text).join(' / ')}`,
    picked.length && `올해 반영할 개선 방향: ${picked.join(' / ')}`,
    p.guide && p.guide.length && `지침에서 꼭 넣을 항목:\n${p.guide.map(g => `- ${g.item}: ${g.sentence}`).join('\n')}`
  ].filter(Boolean).join('\n');
  // 학교 새 서식으로 바꾼 초안이면 그 목차, 아니면 작년(기존) 계획서 목차(year-model draftOutline)
  const O = draftOutline(p), formed = !!(p.draft && p.draft.fromForm);
  // 작년(기존) 계획서 목차로 쓰면 그 목차에 있는 글 칸만 씀(없는 칸 글은 화면·한글 파일에 나오지 않음)
  const keys = O.items.length ? textKeys({ outline: O.items }) : TEXT_SECTIONS;
  const KO = { purpose: '목적', policy: '방침', details: '세부 추진 계획', evaluation: '평가 계획' };
  return `[연간계획 초안]\n학교 업무 연간계획서 초안을 써 주세요.\n\n${lines}\n\n`
    + (p.sources.lastPlan.trim() ? `작년(기존) 계획서${formed ? '(짜임·문체만 참고 — 목차는 아래 학교 새 서식 목차)' : O.items.length ? ' — 이 계획서의 목차·짜임·문체를 그대로 따름' : '(참고만)'}:\n"""\n${srcAI(p.sources.lastPlan).slice(0, AI_SRC.lastPlan)}\n"""\n\n` : '')
    + (O.items.length ? `${formed ? '학교 새 서식' : '작년(기존) 계획서'} 목차(이 차례·제목 그대로 씀. 제목은 앱이 붙이니 칸에는 그 제목 아래 내용만):\n${O.items.map((o, i) => `${i + 1}. ${o.title} → ${o.key}`).join('\n')}\n\n` : '')
    + '규칙:\n- ' + keys.map(k => `${k}(${KO[k] || (O.items.find(o => o.key === k) || {}).title || k})`).join('·')
    + (O.items.length && !formed ? '은 작년(기존) 계획서의 그 제목 아래 글과 같은 짜임(「가.」「1)」 목록 차례·줄 수)과 문체(「~한다」)로 씀\n' : '은 학교 계획서 문체(「~한다」, 「가.」「1)」 목록)로 씀\n')
    + '- 작년 계획서 문장을 그대로 옮기지 말고 올해 목표·지침 표현으로 새로 씀. 단, 법령·근거 문장(「~법 제○조」 등)은 그대로 둠\n'
    + `- schedule: 6~12개, 각 일정의 date는 ${p.year}-03-01 ~ ${p.year + 1}-02-28 사이 평일 'YYYY-MM-DD'\n`
    + '- budget: 항목·금액(원, 숫자)·비고. 예산이 주어지면 합계를 그 안으로\n- 메모에 없는 숫자·사실은 지어내지 않음\n\n'
    + `답은 JSON 하나만: {${keys.filter(k => k !== 'evaluation' && !isExtra(k)).map(k => `"${k}":"…",`).join('')}"schedule":[{"title":"…","date":"YYYY-MM-DD"}],"budget":[{"name":"…","amount":0,"note":"…"}]${keys.filter(k => k === 'evaluation' || isExtra(k)).map(k => `,"${k}":"…"`).join('')}}`;
}
async function runDraft() {
  const id = plan.id;
  if (busy[id]) return;
  if (!ai.ready()) { errs[id] = '초안을 쓸 AI를 먼저 정해 주세요. 왼쪽 아래 AI에서 정할 수 있어요.'; renderMain(); return; }
  busy[id] = 'draft'; delete errs[id];
  renderMain();
  try {
    // 섹션이 몇 개 빠져도 받음 (빠진 섹션은 빈 글)
    const ok = x => { const d = normDraft(x); return !!d && (TEXT_SECTIONS.some(k => d[k].trim()) || d.schedule.length > 0); };
    const v = await ai.generateJSON(draftPrompt(plan), { task: 'plan', valid: ok });
    let moved = 0, year = 0;
    apply(id, p => {
      // 작년 계획서 날짜를 그대로 옮긴 일정은 이 계획 학년도의 같은 달·날로
      // 작년(기존) 계획서 목차 그대로(없으면 기본 차례)
      const O = draftOutline(p);
      const d = normDraft({ ...v, outline: O.items, roman: O.roman, fromForm: !!(p.draft && p.draft.fromForm) }), f = fitSchedule(d.schedule, p.year);
      moved = f.moved; year = p.year;
      p.draft = { ...d, schedule: f.schedule }; p.rv = []; unconfirm(p);
    });
    if (moved) toast(`일정 날짜 ${moved}개가 ${year}학년도가 아니어서 ${year}학년도의 같은 날로 옮겼어요. 5단계 「일정」에서 확인해 주세요.`, 7000);
    clearState(id);
    finish(id, 'draft');
    reviewDraft(id);
    return;
  } catch (e) { errs[id] = ai.errorMessage(e && e.code, e); }
  finish(id, 'draft');
}
/* 검토 AI: 초안 칸(목적·방침·세부 추진 계획·평가 계획)을 한 번 봄 */
const SEC_LABEL = Object.fromEntries(SECTIONS);
/* 칸 이름: 작년(기존) 계획서 목차로 쓴 초안은 그 제목 */
const labelOf = (d, k) => (((d && d.outline) || []).find(o => o.key === k) || {}).title || SEC_LABEL[k] || k;
function reviewDraft(id) {
  const p = getPlan(id);
  if (!p || !p.draft) return;
  runPlanReview(id, {
    title: `${p.year}학년도 ${p.name || '업무'} 연간계획`,
    sections: textKeys(p.draft).map(k => ({ key: k, label: labelOf(p.draft, k), text: p.draft[k] })),
    guide: (p.guide || []).map(g => `- ${g.item}: ${g.sentence}`).join('\n'),
    current: () => { flushSave(); const q = getPlan(id); return q && q.draft; },
    save: items => apply(id, q => { q.rv = items; }),
    update: () => updateRv(id)
  });
}
const rvBox = () => rvBoxHTML(plan, { text: k => (plan.draft && plan.draft[k]) || '', label: k => labelOf(plan.draft, k) });
function updateRv(id) {
  if (!visible() || plan.id !== id || plan.step !== 4) return;
  const b = box.querySelector('#ypRvBox');
  if (b) b.innerHTML = rvBox();
  box.querySelectorAll('textarea[data-sec]').forEach(t => t.classList.toggle('rv-mark', hasOpen(plan, t.dataset.sec)));
}

/* 초안을 고칠 때 작년 비교만 다시 그림 */
let ovT = null;
function refreshOverlap() {
  clearTimeout(ovT);
  ovT = setTimeout(() => { const b = box && box.querySelector('#ypOverlapBox'); if (b) b.innerHTML = overlapHTML(); }, 250);
}
function sectionText(k) {
  const d = plan.draft;
  if (!d) return '';
  if (k === 'schedule') return d.schedule.map(x => `${x.date || (x.month ? x.month + '월' : '')}\t${x.title}`).join('\n');
  if (k === 'budget') return ['항목\t금액\t비고', ...d.budget.map(b => `${b.name}\t${b.amount}\t${b.note}`), `합계\t${d.budget.reduce((a, b) => a + b.amount, 0)}\t`].join('\n');
  return d[k] || '';
}

/* ---------- 단계 이동 ---------- */
function goStep(n) {
  plan.step = n;
  plan.maxStep = Math.max(plan.maxStep, n);
  persist();
  renderMain();
  if (n === 2 && plan.sources.lastResult.trim() && !plan.review) runReview();
  if (n === 3 && plan.sources.guide.trim() && !plan.guide) runGuide();
}
function next() {
  if (plan.step === 1) {
    const bad = ['name', 'goal'].filter(k => !String(plan[k]).trim());
    box.querySelectorAll('.field.bad').forEach(el => el.classList.remove('bad'));
    bad.forEach(k => { const el = box.querySelector(`[data-pk="${k}"]`); if (el) el.classList.add('bad'); });
    if (bad.length) { box.querySelector('.field.bad').focus(); return; }
  }
  goStep(Math.min(5, plan.step + 1));
}

/* 파일은 넣기 시작한 계획(id)에 넣음 — 읽는 동안 다른 계획으로 가도 섞이지 않게 */
async function addFiles(target, files) {
  const id = plan.id;
  if (!saved) persist();
  const here = () => visible() && plan.id === id && plan.step === 1;
  for (const f of files) {
    reading[id] = `「${f.name}」 읽는 중…`;
    if (here()) renderMain();
    try {
      // 작년 계획서·결과(만족도 설문 CSV 등)·지침: 학생 이름·연락처 열과 명단·전화번호 줄은 빼고 이름은 가려 넣음(저장하지도 AI로 보내지도 않음)
      const r = await readStripped(f), text = r.text;
      const add = p => {
        const prev = p.sources[target].trim();
        p.sources[target] = cap((prev ? prev + '\n\n' : '') + `(파일 「${f.name}」)\n${text}`);
        p.sourceNames[target] = [...p.sourceNames[target], f.name];
        if (target === 'guide') p.guide = null; // 지침이 늘면 3단계에서 지침 항목을 다시 뽑음(학급운영계획과 같음)
      };
      if (plan.id === id) { add(plan); persist(); } else apply(id, add);
      // 작년 계획서가 .hwpx면 그 서식도 학교 양식으로(.hwp·PDF면 .hwpx 안내) — 알림은 한 번에
      const fm = target === 'lastPlan' ? await keepLastForm('year', f) : '';
      const pm = r.cols.length || r.dropped || r.masked ? personalMsg(r) : '';
      if (pm || fm) toast([pm, fm].filter(Boolean).join(' '), 7000);
    } catch (e) { toast(fileMessage(e && e.code), 5000); }
  }
  delete reading[id];
  if (here()) renderMain();
}

/* ---------- 입력·누르기 ---------- */
document.addEventListener('input', e => {
  if (!box || !box.contains(e.target) || curTab !== 'year') return;
  const el = e.target;
  if (el.dataset.pk) {
    plan[el.dataset.pk] = el.dataset.pk === 'year' ? (parseInt(el.value, 10) || plan.year) : el.value;
    if (String(el.value).trim()) el.classList.remove('bad');
    // 학사일정에는 「업무명: 일정」으로 들어가 있음 — 확정한 계획의 이름·학년도를 바꾸면 옛 이름 일정이 남지 않게
    if (el.dataset.pk === 'name' || el.dataset.pk === 'year') unconfirm();
  } else if (el.dataset.src) {
    if (el.value.length > MAX_SRC) { el.value = cap(el.value); toast('앞 6만 자만 저장해요', 4000); }
    plan.sources[el.dataset.src] = el.value;
    const n = box.querySelector(`[data-cap="${el.dataset.src}"]`); if (n) { n.textContent = capNote(el.value.length, AI_SRC[el.dataset.src]); n.hidden = !n.textContent; }
    if (el.dataset.src === 'guide') plan.guide = null; // 지침을 고치면 지침 항목을 다시 뽑음
  }
  else if (el.dataset.sec && plan.draft) {
    plan.draft = { ...plan.draft, [el.dataset.sec]: el.value }; refreshOverlap();
    // 손으로 고친 칸의 검토 의견은 사라짐
    if (hasOpen(plan, el.dataset.sec)) { plan.rv = dropOpen(plan.rv, el.dataset.sec); updateRv(plan.id); }
  }
  else if (el.dataset.title != null) { setSchedule(+el.dataset.title, { title: el.value }); return; }
  else if (el.dataset.bud != null && plan.draft) {
    const b = plan.draft.budget[+el.dataset.bud];
    if (!b) return;
    if (el.dataset.f === 'amount') b.amount = num(el.value); else b[el.dataset.f] = el.value;
    const sum = box.querySelector('#ypBudSum');
    if (sum) sum.textContent = won(plan.draft.budget.reduce((s, x) => s + x.amount, 0));
  } else return;
  if (el.dataset.sec || el.dataset.bud != null) unconfirm();
  persistSoon();
});
document.addEventListener('change', e => {
  if (!box || !box.contains(e.target) || curTab !== 'year') return;
  const el = e.target;
  if (el.dataset.date != null) { setSchedule(+el.dataset.date, { date: el.value }); refreshDays(+el.dataset.date); return; }
  if (el.id === 'ypFile') { const t = el.dataset.target; const files = [...el.files]; el.value = ''; if (t && files.length) addFiles(t, files); return; }
  // 붙여 넣은 작년 계획서·결과·지침: 칸을 벗어나면 개인정보 열·명단·전화번호 줄은 빼고 이름은 가림
  if (el.dataset.src) {
    const r = stripPersonal(el.value);
    if (r.cols.length || r.dropped || r.masked) { el.value = r.text; plan.sources[el.dataset.src] = r.text; persist(); toast(personalMsg(r), 7000); }
    return;
  }
  if (el.dataset.idea != null && plan.review) {
    const set = new Set(plan.review.picked);
    if (el.checked) set.add(el.dataset.idea); else set.delete(el.dataset.idea);
    plan.review = { ...plan.review, picked: [...set] };
    persist();
  }
});
document.addEventListener('click', e => {
  if (!box || !box.contains(e.target) || curTab !== 'year') return;
  flushSave();
  if (onRvClick(e, box, {
    use: sec => {
      const r = (plan.rv || []).find(x => x.section === sec && !x.done);
      if (!r || !plan.draft) return;
      plan.draft = { ...plan.draft, [sec]: r.fix }; plan.rv = markDone(plan.rv, sec, 'review');
      unconfirm();
      persist(); renderMain();
    },
    keep: sec => { plan.rv = markDone(plan.rv, sec, 'main'); persist(); renderMain(); }
  })) return;
  const item = e.target.closest('[data-yp]');
  if (item) { const p = getPlan(item.dataset.yp); if (p) { plan = p; saved = true; setCurrent(p.id); render(); } return; }
  const st = e.target.closest('[data-step]');
  if (st) { const n = +st.dataset.step; if (n <= plan.maxStep) goStep(n); return; }
  const ins = e.target.closest('[data-insert]');
  if (ins && plan.guide && plan.draft) {
    const g = plan.guide[+ins.dataset.insert];
    // 넣은 칸의 아직 고르지 않은 검토 의견은 지움(손으로 고친 것과 같음 — [검토 안 쓰기]가 넣은 문장을 덮지 않게)
    if (g) { const k = insertKey(plan.draft, g.section); plan.draft = insertSentence(plan.draft, k, g.sentence); plan.rv = dropOpen(plan.rv, k); unconfirm(); persist(); renderMain(); toast('초안에 넣었어요'); }
    return;
  }
  const cp = e.target.closest('[data-copy]');
  if (cp) { copyText(sectionText(cp.dataset.copy)).then(ok => toast(ok ? '복사했어요' : '복사하지 못했어요')); return; }
  const sg = e.target.closest('[data-suggest]');
  if (sg) { setSchedule(+sg.dataset.i, { date: sg.dataset.suggest }); renderMain(); return; }
  const sd = e.target.closest('[data-schdel]');
  if (sd && plan.draft) { plan.draft.schedule.splice(+sd.dataset.schdel, 1); unconfirm(); persist(); renderMain(); return; }
  const pv = e.target.closest('[data-prev]');
  if (pv) {
    const p = getPlan(pv.dataset.prev);
    if (p) {
      const prev = plan.sources.lastPlan.trim();
      plan.sources.lastPlan = (prev ? prev + '\n\n' : '') + planText(p);
      plan.sourceNames.lastPlan = [...plan.sourceNames.lastPlan, `지난 계획: ${p.year}학년도 ${p.name}`];
      showPrev = false; persist(); renderMain();
    }
    return;
  }
  const bd = e.target.closest('[data-budel]');
  if (bd && plan.draft) { plan.draft.budget.splice(+bd.dataset.budel, 1); unconfirm(); persist(); renderMain(); return; }
  const fb = e.target.closest('[data-file]');
  if (fb) { const inp = box.querySelector('#ypFile'); inp.dataset.target = fb.dataset.file; inp.click(); return; }
  const b = e.target.closest('[data-y]');
  if (!b) return;
  const a = b.dataset.y;
  if (a === 'new') { plan = newPlan(); saved = false; showPrev = false; render(); box.querySelector('#ypName').focus(); }
  else if (a === 'next') next();
  else if (a === 'prev') goStep(Math.max(1, plan.step - 1));
  // 새 답을 받았을 때만 바꿈(AI가 실패하면 쓰던 평가·지침 항목이 남음)
  else if (a === 'review') runReview();
  else if (a === 'guide') runGuide();
  else if (a === 'draft') runDraft();
  else if (a === 'budAdd' && plan.draft) { plan.draft.budget.push({ name: '', amount: 0, note: '' }); persist(); renderMain(); }
  else if (a === 'schedAdd' && plan.draft) { plan.draft.schedule.push({ title: '', date: '', month: null }); persist(); renderMain(); }
  else if (a === 'importPrev') { showPrev = !showPrev; renderMain(); }
  else if (a === 'hwpx') downloadHwpx();
  else if (a === 'final') confirmPlan();
  else if (a === 'delete') askDelete();
  else if (a === 'school') goMenu('settings', 'school');
});

onEnter('plan', (tab, section) => {
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'yp-box'; section.prepend(box); }
  curTab = tab;
  // 행사계획 탭은 event.js가 그림
  box.hidden = tab !== 'year';
  flushSave();
  if (tab === 'year') { const p = getPlan(plan.id); if (p) plan = p; render(); }
});

/* 떠 있는 버튼: 작년 업무 계획 → 새 연간계획(업무명은 제목에서, 목표는 입력 칸) → 4단계 초안까지(설정에 따라 자료로만) */
const titleName = t => {
  const l = String(t || '').split('\n').map(x => x.trim()).find(Boolean) || '';
  const m = /^(?:\d{4}\s*(?:학년도)?\s*)?(.+?)\s*(?:운영|추진|연간|사업|세부)?\s*계획/.exec(l);
  return m ? m[1].trim().slice(0, 40) : '';
};
registerInbox('year-plan', {
  act: () => '새 연간계획을 만들어 작년 계획서로 넣기',
  fields: (files, ctx) => [
    { key: 'name', label: '업무명', type: 'text', required: true, value: titleName(ctx.texts.get(files[0])) },
    { key: 'goal', label: '올해 목표', type: 'text', required: true }],
  async run(files, v, opts) {
    goMenu('plan', 'year');
    flushSave();
    plan = newPlan(); saved = false; showPrev = false;
    plan.name = String(v.name || '').trim(); plan.goal = String(v.goal || '').trim();
    persist(); render();
    await addFiles('lastPlan', files);
    if (opts.plan !== 'draft') return '새 연간계획에 작년 계획서를 넣었어요.';
    if (!ai.ready()) return '새 연간계획에 작년 계획서를 넣었어요. AI를 정하면 초안을 써요(왼쪽 아래 AI).';
    goStep(4);
    await runDraft();
    return '';
  }
});
/* 떠 있는 버튼 › 지침: 지금 연간계획의 「올해 지침·공문」으로 (초안까지면 지침 점검까지) */
export const yearGuide = {
  key: 'year', label: '연간계획',
  current: () => { const p = getPlan(currentId()) || listPlans()[0]; return p ? { id: p.id, title: p.name || '이름 없는 계획' } : null; },
  async add(id, files, opts) {
    goMenu('plan', 'year');
    flushSave();
    const p = getPlan(id);
    if (!p) return '그 연간계획을 찾지 못했어요.';
    plan = p; saved = true; setCurrent(p.id);
    plan.step = 1; render();
    await addFiles('guide', files);
    if (opts.plan === 'draft' && ai.ready()) { apply(id, x => { x.guide = null; }); goStep(3); }
    return '연간계획의 올해 지침·공문으로 넣었어요.';
  }
};
