/* 학급 › 기초학력 캠프 (스펙 2026-11-11): 캠프 목록·정보·학생 → 수업 일정([+ 줄]·[한 날 여러 교시 더하기]·[차시 수로 날짜 만들기]·[AI로 만들기]·계획서 표 그대로) → 출석 체크 →
   관찰 기록([AI로 쓰기]) → 결과 보고서([AI로 쓰기]) → 문서 4가지 내보내기(문서마다 [양식 넣기]).
   위에는 6단계 진행 표시(camp-steps.js), 출석 체크 옆에는 문서 준비 상자(스펙 2026-11-11-ui-refresh §3).
   결과 보고서 단계 위에는 「사전·사후 점수」 카드(camp-growth.js, 스펙 2026-11-13-gap-evidence §2-2 — 단원평가 「도달하지 못한 학생」에서 넣은 사전 점수, 뒤 단원평가로 사후 자동).
   자료는 학년도 키 camp(camp-model.js), 넣은 양식은 IndexedDB forms('camp')(다른 메뉴 양식과 따로).
   AI 일(일정·관찰·보고서·양식 읽기)은 다른 메뉴·캠프로 가도 이어지고, 끝나면 시작한 캠프에 넣음. AI에는 학생 이름 대신 학생A·학생B */
import { ico } from '../../core/icons.js';
import { onEnter, go } from '../../core/shell.js';
import * as ai from '../../core/ai.js';
import { aiRowHTML } from '../../core/ai-roles.js';
import { toast, saveFile } from '../../core/ui.js';
import { FULL_MSG, get as sget, set as sset } from '../../core/store.js';
import { exportButton, exportDoc, docHtml, getFormat, fileName } from '../../core/doc-export.js';
import { keepFiles } from '../../core/keep-files.js';
import { forms, newFormId, MAX_FORM } from '../../core/form-store.js';
import { readText, fileMessage, isFileCode } from '../../core/files.js';
import { maskContacts } from '../../core/privacy.js';
import { currentYear } from '../../core/years.js';
import * as M from './camp-model.js';
import { campDoc, docTitle, docLabel } from './camp-docs.js';
import { schedulePrompt, normSchedule, buildSessions, obsPrompt, normObs, reportHeads, reportPrompt, normCampReport, layoutPrompt, normLayout } from './camp-ai.js';
import { fillCampForm, REPORT_DEFAULT_MSG, NO_MATCH_MSG } from './camp-form.js';
import { readPlan, planSchedule, planPrompt, planDraft, fillCampInfo, planTable, tableSessions, applyDayTimes } from './camp-plan.js';
import { sessionsByCount, applyDates } from './camp-sched.js';
import { weekday } from '../../core/calendar.js';
import { STEPS, campSteps, docReadiness } from './camp-steps.js';
import { applyAutoPost, setGrowth, growthChange, changeText } from './camp-growth.js';
import { listTests, loadTests } from '../evaluate/unit/unit-model.js';
import { getInfo } from './class-model.js';
import { introHTML, aiNoteHTML, foldHTML } from '../../core/ui-parts.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const SS = () => window.SSAM || {};
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const NS = 'camp';
const SECS = STEPS;
const SEC_LABEL = Object.fromEntries(SECS);
const BLANK_FORM = '학생 이름이 적힌 양식은 빈 양식으로 넣어 주세요(사진·스캔은 이름을 가리지 못하고 AI로 가요).';
const MARK_TEXT = { O: '○', X: '/' }, MARK_WORD = { O: '출석', X: '결석' };

let box = null, curTab = null, sec = 'info', attDate = '', attFor = '';
let wantDate = ''; // 다른 곳(한 달 달력)에서 고른 출석 날짜 — 들어올 때 한 번만
let stale = false; // 칸에 치는 동안 다시 그릴 일이 생김 → 칸을 벗어나면 다시 그림
const busy = {}; // `${캠프 id}:sched|obs|report` → true
const drafts = {}; // 캠프 id → [AI로 만들기] 칸 글(화면에만)
const planInfo = {}; // 캠프 id → 마지막에 넣은 계획서의 기간·요일·요일별 시간([차시 수로 날짜 만들기] 처음 값, 화면에만)
const countForm = {}; // 캠프 id → [차시 수로 날짜 만들기]에 넣은 값(화면에만)
/* 출석 보기: day(하루씩 — 날짜 칩) · all(한눈에 — 학생 × 수업 날 표). 이 기기에 기억(공통 키 camp:attView) */
const VIEW_KEY = 'camp:attView';
let attView = null;
const viewOf = () => attView || (attView = sget(VIEW_KEY, 'day') === 'all' ? 'all' : 'day');
const openPrev = new Set(); // 펼친 미리 보기
const F = { store: null, list: [], adding: {} };

const visible = () => curTab === 'camp' && box && box.isConnected && !box.closest('[hidden]');
function cur() {
  const id = M.currentCampId();
  return (id && M.getCamp(id)) || M.listCamps()[0] || null;
}
const save = c => { const r = M.saveCamp(c); if (!r) toast(FULL_MSG, 7000); return r; };
const errText = e => (e && e.code === 'bad_json' ? 'AI 답을 읽지 못했어요. 다시 눌러 주세요.' : ai.errorMessage(e && e.code, e));
const typing = () => { const a = document.activeElement; return a && box && box.contains(a) && a.matches('input:not([type="file"]), textarea') ? a : null; };
/* AI 일이 끝났을 때 등: 칸에 치는 중이면 벗어날 때 다시 그림(포커스·한글 조합이 끊기지 않게) */
function redraw() { if (!visible()) return; if (typing()) { stale = true; paintBusy(); } else render(); }
/* 칸에 치는 중이라 다시 그리지 못할 때(새로 만들면 이름 칸에 커서가 있음 — 그대로 파일을 끌어다 놓기 등):
   일하는 중 표시가 바뀌는 단추만 새로 그린 것에서 가져와 그 자리에서 바꿈(「계획서 읽는 중」이 멈추지 않던 것). 커서·치던 글은 그대로 */
const BUSY_BTNS = ['[data-cp="planFile"]', '[data-cp="schedAi"]', '[data-cp="obsAi"]', '[data-cp="reportAi"]', '[data-cp="pickForm"]'];
function paintBusy() {
  if (!box) return;
  const tpl = document.createElement('template');
  tpl.innerHTML = pageHTML(M.listCamps(), cur());
  for (const sel of BUSY_BTNS) {
    const next = [...tpl.content.querySelectorAll(sel)];
    box.querySelectorAll(sel).forEach((b, i) => { const n = next[i]; if (n && (b.innerHTML !== n.innerHTML || b.disabled !== n.disabled)) { b.disabled = n.disabled; b.innerHTML = n.innerHTML; } });
  }
}

/* ---------- 그리기 ---------- */
const btnBusy = (k, idle, doing) => (busy[k] ? `<span class="spin"></span>${doing}` : idle);
const PLAN_ACCEPT = '.hwp,.hwpx,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp,.heic';
// 사진·스캔 계획서는 그림 그대로 AI에 가서 이름을 가리지 못함(양식 넣기 안내와 같은 뜻) — 보내기 전에 물음
const PLAN_IMG_NOTE = '사진·스캔 계획서는 이름을 가리지 못하고 그림 그대로 AI로 가요(보내기 전에 물어요).';
/* 계획 파일 넣기 줄(캠프 정보·수업 일정에 하나씩) */
const planRow = (c, where) => `<div class="row cp-plan"><button class="btn tonal" type="button" data-cp="planFile" data-drop-pick data-where="${where}"${busy[`${c.id}:plan`] ? ' disabled' : ''}>${btnBusy(`${c.id}:plan`, '계획 파일 넣기', '계획서 읽는 중…')}</button>
  <span class="muted">운영 계획서(한글·PDF·워드)로 빈 칸과 수업 일정을 채워요. ${PLAN_IMG_NOTE}</span>
  <input type="file" id="cpPlanFile-${where}" hidden accept="${PLAN_ACCEPT}"></div>`;
/* 프로그램 고르기 줄. 프로그램이 없으면 그리지 않음(빈 화면 카드의 [새 프로그램] 하나만) */
function pickHTML(camps, c) {
  if (!camps.length) return '';
  return `<div class="row cp-bar">
    ${camps.length ? `<label class="cp-pick"><span class="lab">프로그램</span><select class="field" id="cpPick" aria-label="프로그램 고르기">${camps.map(x => `<option value="${esc(x.id)}"${c && x.id === c.id ? ' selected' : ''}>${esc(x.name || '이름 없는 프로그램')}</option>`).join('')}</select></label>` : ''}
    <button class="btn" type="button" data-cp="new">새 프로그램</button>
    ${c ? '<button class="btn text" type="button" data-cp="del">프로그램 지우기</button>' : ''}</div>`;
}
function infoHTML(c) {
  const f = (k, label, ph, cls = '') => `<label class="yp-f ${cls}"><span class="lab">${label}</span><input class="field" data-cf="${k}" value="${esc(k === 'subjects' ? c.subjects.join(', ') : k === 'approval' ? c.approval.join(', ') : c[k])}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  const al = M.aliasMap(c);
  const rows = c.students.map((s, i) => `<tr><td class="muted">${al[s.id]}</td>
    ${['grade', 'cls', 'no'].map(k => `<td><input class="field num" data-st="${esc(s.id)}" data-k="${k}" value="${s[k] == null ? '' : s[k]}" inputmode="numeric" aria-label="${i + 1}번째 학생 ${{ grade: '학년', cls: '반', no: '번호' }[k]}"></td>`).join('')}
    <td><input class="field" data-st="${esc(s.id)}" data-k="name" value="${esc(s.name)}" aria-label="${i + 1}번째 학생 이름" autocomplete="off"></td>
    <td><button class="icon-btn" type="button" data-cp="delStudent" data-id="${esc(s.id)}" aria-label="${i + 1}번째 학생 빼기">${ico('x')}</button></td></tr>`).join('');
  return `<section class="yp-card">
      ${planRow(c, 'info')}
      <div class="cp-grid">${f('name', '프로그램 이름', '예) 3-2 기초학력 중점학급, 겨울방학 교과 교실', 'wide')}${f('teacher', '지도교사', '선생님 이름(AI로 보내지 않아요)')}${f('target', '대상', '예) 3학년')}
        ${f('subjects', '교과', '예) 국어, 수학')}</div>
      ${foldHTML({ key: 'camp-info', summary: `결재란 ${c.approval.join('·') || '없음'} · 출석 ${(M.UNITS.find(([k]) => k === c.unit) || M.UNITS[0])[1]}`,
        body: `<div class="cp-grid">${f('approval', '결재란 칸', '예) 계(담당자), 교감, 교장', 'wide')}</div>
      <div class="yp-f"><span class="lab">출석 단위</span><div class="seg" role="group" aria-label="출석 단위">${M.UNITS.map(([k, l]) => `<button type="button" data-unit="${k}" aria-pressed="${c.unit === k}">${l}</button>`).join('')}</div>
        <p class="muted" style="margin:0">${c.unit === 'day' ? '날짜마다 한 번 체크하고 「학생 출석부」(학생 × 날짜)를 만들어요.' : '수업 줄(교시)마다 체크하고 「학생 출석 및 관찰 기록부」(교시 × 학생)를 만들어요.'}</p></div>` })}
    </section>
    <section class="yp-card">
      <div class="cls-card-h"><h3>학생 ${c.students.length}명</h3><button class="btn" type="button" data-cp="addStudent">+ 학생</button></div>
      ${aiNoteHTML('이름 대신 학생A·학생B(표의 「AI에는」 칸)로 보내요. 이름은 이 컴퓨터에만 저장해요(백업 파일에는 들어가요).')}
      ${c.students.length ? `<div class="cp-tbl-wrap"><table class="cp-tbl cp-students"><thead><tr><th scope="col">AI에는</th><th scope="col">학년</th><th scope="col">반</th><th scope="col">번호</th><th scope="col">이름</th><th scope="col"><span class="sr">빼기</span></th></tr></thead><tbody>${rows}</tbody></table></div>`
    : '<p class="muted" style="margin:0">[+ 학생]으로 학생을 넣어 주세요.</p>'}
    </section>`;
}
/* 「교시」 칸: 날마다(한 줄에 하루 여러 교시)이거나 교시 수를 적은 줄이 있을 때. 비우면 시각으로 셈(칸에 흐리게) */
const showPeriods = c => c.unit === 'day' || c.sessions.some(s => s.periods > 1);
const countText = c => `${c.sessions.length}줄 · 총 ${M.hoursTotal(c)}시간`;
function schedHTML(c) {
  const k = `${c.id}:sched`, per = showPeriods(c), same = c.unit === 'day' ? M.sameDateCount(c) : 0;
  const rows = c.sessions.map((s, i) => `<tr><td class="muted num">${i + 1}</td>
    <td><input class="field" type="date" data-late data-ss="${esc(s.id)}" data-k="date" value="${esc(s.date)}" aria-label="${i + 1}번째 줄 날짜"></td>
    <td><input class="field" type="time" data-ss="${esc(s.id)}" data-k="start" value="${esc(s.start)}" aria-label="${i + 1}번째 줄 시작"></td>
    <td><input class="field" type="time" data-ss="${esc(s.id)}" data-k="end" value="${esc(s.end)}" aria-label="${i + 1}번째 줄 끝"></td>
    ${per ? `<td><input class="field num cp-per" data-ss="${esc(s.id)}" data-k="periods" value="${s.periods || ''}" placeholder="${M.rowHours(c, { ...s, periods: null })}" inputmode="numeric" aria-label="${i + 1}번째 줄 교시 수" autocomplete="off"></td>` : ''}
    <td><input class="field" data-ss="${esc(s.id)}" data-k="subject" value="${esc(s.subject)}" list="cpSubs" aria-label="${i + 1}번째 줄 교과" autocomplete="off"></td>
    <td><input class="field wide" data-ss="${esc(s.id)}" data-k="content" value="${esc(s.content)}" aria-label="${i + 1}번째 줄 지도 내용" autocomplete="off"></td>
    <td><button class="icon-btn" type="button" data-cp="delRow" data-id="${esc(s.id)}" aria-label="${i + 1}번째 줄 지우기">${ico('x')}</button></td></tr>`).join('');
  return `<section class="yp-card cp-ai">
      ${planRow(c, 'sched')}
      <label class="yp-f"><span class="lab">AI로 만들기</span><textarea class="field" id="cpSchedPrompt" rows="3" placeholder="예) 1/8~1/23 평일, 9:00~12:40 하루 5교시(40분·쉬는 5분), 국어·수학, 3학년 2명, 아이스크림 홈런">${esc(drafts[c.id] || '')}</textarea></label>
      <div class="row"><button class="btn tonal" type="button" data-cp="schedAi"${busy[k] ? ' disabled' : ''}>${btnBusy(k, 'AI로 만들기', 'AI가 만드는 중…')}</button>
        <span class="muted">날짜는 앱이 세고 주말·공휴일은 빼요.</span></div>
      <div class="ai-line">${aiRowHTML('plan')}${aiNoteHTML('적은 글(또는 운영 계획서)과 대상·교과만 보내요. 이름은 학생A·지도교사처럼 바꿔 보내요. 사진·스캔 계획서는 그림이라 이름을 가리지 못해 보내기 전에 물어요.')}</div>
    </section>
    <section class="yp-card">
      <div class="cls-card-h"><h3>수업 일정 <span class="muted cp-count">${countText(c)}</span></h3>
        <div class="row"><button class="btn" type="button" data-cp="addRow">+ 줄</button><button class="btn" type="button" data-cp="bulk">한 날 여러 교시 더하기</button><button class="btn" type="button" data-cp="byCount">차시 수로 날짜 만들기</button>${c.sessions.length > 1 ? '<button class="btn text" type="button" data-cp="sortRows">날짜 차례로</button>' : ''}</div></div>
      ${c.unit === 'day' ? '<p class="muted" style="margin:0">날마다 출석이에요. 날짜마다 한 줄(그날 첫 교시 시작~끝 교시 끝)로 넣고, 「교시」에 그날 교시 수를 적어 주세요(비우면 시각으로 셈 — 지도 시간에 들어가요).</p>' : ''}
      ${same ? `<p class="banner warn cp-same"><span class="grow">같은 날 줄이 여러 개인 날이 ${same}일 있어요. 날마다 출석은 하루 한 칸으로 체크해요.</span><button class="btn tonal" type="button" data-cp="mergeDays">같은 날 줄 합치기</button></p>` : ''}
      ${c.sessions.length ? `<div class="cp-tbl-wrap"><table class="cp-tbl cp-sched"><thead><tr><th scope="col">#</th><th scope="col">날짜</th><th scope="col">시작</th><th scope="col">끝</th>${per ? '<th scope="col">교시</th>' : ''}<th scope="col">교과</th><th scope="col">지도 내용</th><th scope="col"><span class="sr">지우기</span></th></tr></thead><tbody>${rows}</tbody></table></div>`
    : '<p class="muted" style="margin:0">아직 수업이 없어요. [+ 줄]·[한 날 여러 교시 더하기]·[차시 수로 날짜 만들기]·[AI로 만들기]로 넣거나, 지도 계획 표가 있는 계획 파일을 넣어 주세요.</p>'}
      <datalist id="cpSubs">${c.subjects.map(s => `<option value="${esc(s)}">`).join('')}</datalist>
    </section>`;
}
function pickAttDate(c) {
  const ds = M.campDates(c);
  if (!ds.length) return '';
  if (attFor === c.id && ds.includes(attDate)) return attDate;
  const t = today();
  return ds.includes(t) ? t : ds.find(d => d > t) || ds[ds.length - 1];
}
/* 출석 칸 줄: 교시마다는 수업 줄마다, 날마다는 그날 한 줄(같은 날 줄이 여럿이어도 — 칸을 누르면 그날 줄 모두에 같은 표시, 칸 키 「@날짜|학생」) */
const dayRow = (c, d) => { const l = M.sessionsOn(c, d), st = l.map(s => s.start).filter(Boolean).sort()[0] || '', en = l.map(s => s.end).filter(Boolean).sort().at(-1) || '';
  return { key: `@${d}`, date: d, time: M.fmtTime({ start: st, end: en }), subject: [...new Set(l.flatMap(s => s.subject.split('·')).filter(Boolean))].join('·') }; };
const attRows = (c, d) => (c.unit === 'day' ? [dayRow(c, d)] : M.sessionsOn(c, d).map(s => ({ key: s.id, date: d, time: M.fmtTime(s), subject: s.subject })));
const markIn = (c, r, sid) => (r.key[0] === '@' ? M.dayMarkOf(c, r.date, sid) : (c.att[r.key] || {})[sid] || '');
/* 날짜 없는 줄 안내(출석 화면에 보이지 않음 — 수업 일정에서 날짜를 넣음) */
const undatedHTML = n => (n ? `<p class="banner warn cp-undated"><span class="grow">날짜가 없는 수업 ${n}줄은 출석 화면에 보이지 않아요. 수업 일정에서 날짜를 넣어 주세요.</span><button class="btn tonal" type="button" data-sec="sched">수업 일정으로</button></p>` : '');
function attHTML(c) {
  if (!c.students.length || !c.sessions.length) {
    return `<section class="yp-card"><p style="margin:0">${!c.students.length ? '먼저 기본 정보에서 학생을 넣어 주세요.' : '먼저 수업 일정을 넣어 주세요.'}</p>
      <div class="row"><button class="btn primary" type="button" data-sec="${!c.students.length ? 'info' : 'sched'}">${!c.students.length ? '기본 정보로' : '수업 일정으로'}</button></div></section>`;
  }
  const undated = c.sessions.filter(s => !s.date).length;
  if (!M.campDates(c).length) {
    return `<section class="yp-card"><p style="margin:0">수업 일정 ${c.sessions.length}줄에 날짜가 없어요. 날짜가 있어야 출석을 체크할 수 있어요.</p>
      <div class="row"><button class="btn primary" type="button" data-sec="sched">수업 일정으로</button></div></section>`;
  }
  attDate = pickAttDate(c); attFor = c.id;
  const ds = M.campDates(c), i = ds.indexOf(attDate), list = attRows(c, attDate), rest = M.remainingOn(c, attDate);
  const all = viewOf() === 'all';
  const toggle = `<div class="cp-view" role="group" aria-label="출석 보기">${[['day', '하루씩'], ['all', '한눈에']].map(([k, l]) => `<button type="button" class="cp-view-b" data-att-view="${k}" aria-pressed="${viewOf() === k}">${l}</button>`).join('')}</div>`;
  // 칸: ○ 출석(진한 채움) · / 결석(주황) · — 체크 안 함(점선, 「—」는 CSS로 그려 글은 빈칸)
  const cell = (r, st) => { const m = markIn(c, r, st.id); return `<td><button type="button" class="cp-mark m-${m || 'none'}" data-att="${esc(r.key)}|${esc(st.id)}" aria-label="${esc(M.shownName(st))} ${esc(r.time || '수업')} ${MARK_WORD[m] || '체크 안 함'}">${MARK_TEXT[m] || ''}</button></td>`; };
  const chip = d => { const ok = M.dayDone(c, d); return `<button type="button" class="cp-day${ok ? ' done' : ''}" data-att-date="${d}" aria-pressed="${d === attDate}">${esc(chipDate(d))}${ok ? '<span aria-hidden="true"> ✓</span><span class="sr"> 다 체크함</span>' : ''}</button>`; };
  const stats = c.students.map(st => { const a = M.attStats(c, st.id); return `<tr><th scope="row">${esc(M.shownName(st))}</th><td class="num">${a.present}/${a.total}</td><td class="num">${a.absent}</td><td class="num">${a.rate == null ? '—' : a.rate + '%'}</td></tr>`; }).join('');
  return `<div class="cp-att-wrap"><div class="cp-att-main">
    <section class="yp-card">
      ${toggle}
      ${all ? allHTML(c) : `<div class="cp-day-nav"><button class="icon-btn cp-day-arrow" type="button" data-cp="attPrev" aria-label="앞 수업 날"${i > 0 ? '' : ' disabled'}>${ico('left')}</button>
        <div class="cp-days" role="group" aria-label="수업 날 고르기">${ds.map(chip).join('')}</div>
        <button class="icon-btn cp-day-arrow" type="button" data-cp="attNext" aria-label="다음 수업 날"${i < ds.length - 1 ? '' : ' disabled'}>${ico('right')}</button></div>
      <div class="row cp-att-bar"><b class="cp-att-day">${esc(M.fmtDate(attDate))}</b><span class="muted cp-att-rest">${rest ? `남은 칸 ${rest}개` : '다 체크했어요 ✓'}</span><span class="grow"></span>
        <button class="btn text" type="button" data-cp="attToday">오늘</button>
        <button class="btn tonal" type="button" data-cp="attAll"${rest ? '' : ' disabled'}>남은 칸 모두 출석</button></div>
      <p class="muted cp-legend"><span class="cp-key-i"><span class="cp-key m-O" aria-hidden="true">○</span>출석</span><span class="cp-key-i"><span class="cp-key m-X" aria-hidden="true">/</span>결석</span><span class="cp-key-i"><span class="cp-key m-none" aria-hidden="true"></span>체크 안 함</span><span>칸을 누를 때마다 차례로 바뀌어요.</span></p>
      <div class="cp-tbl-wrap"><table class="cp-tbl cp-att"><thead><tr><th scope="col">시간</th><th scope="col">교과</th>${c.students.map(st => `<th scope="col">${esc(M.shownName(st))}</th>`).join('')}</tr></thead>
        <tbody>${list.map(r => `<tr><th scope="row">${esc(r.time || '—')}</th><td>${esc(r.subject)}</td>${c.students.map(st => cell(r, st)).join('')}</tr>`).join('')}</tbody></table></div>
      ${c.unit === 'day' && M.sessionsOn(c, attDate).length > 1 ? `<p class="muted" style="margin:0">이날 수업 줄 ${M.sessionsOn(c, attDate).length}개를 한 칸으로 체크해요(날마다 출석).</p>` : ''}
      ${undatedHTML(undated)}`}
    </section>
    <section class="yp-card"><h3>학생별 출석</h3>
      <div class="cp-tbl-wrap"><table class="cp-tbl cp-stats"><thead><tr><th scope="col">학생</th><th scope="col">출석</th><th scope="col">결석</th><th scope="col">출석률</th></tr></thead><tbody>${stats}</tbody></table></div>
      <p class="muted" style="margin:0">${c.unit === 'day' ? `출석은 수업 날 ${M.attStats(c, '').total}일 가운데, 출석률은 ○·/를 표시한 날로 셈해요.` : `출석은 전체 수업 ${c.sessions.length}번 가운데, 출석률은 ○·/를 표시한 수업으로 셈해요.`}</p></section>
    </div>${readyHTML(c)}</div>`;
}
/* 출석 「한눈에」: 학생 × 수업 날 한 표(하루 여러 교시면 날짜 머리 아래 교시 줄). 칸은 하루씩과 같이 ○ → / → 빈칸,
   이름 칸은 왼쪽에 붙고, 오늘 열은 표시하고 처음 열 때 오늘(없으면 다음 수업 날)이 보이게 넘김(render). 끝 열은 학생별 출석 계 */
function allHTML(c) {
  const t = today(), by = M.campDates(c).map(d => [d, attRows(c, d)]); // 날마다는 날짜마다 한 칸
  const multi = by.some(([, ss]) => ss.length > 1);
  const left = by.reduce((n, [d]) => n + M.remainingOn(c, d), 0), undated = c.sessions.filter(s => !s.date).length;
  const legend = `<p class="muted cp-legend"><span class="cp-key-i"><span class="cp-key m-O" aria-hidden="true">○</span>출석</span><span class="cp-key-i"><span class="cp-key m-X" aria-hidden="true">/</span>결석</span><span class="cp-key-i"><span class="cp-key m-none" aria-hidden="true"></span>체크 안 함</span><span>칸을 누를 때마다 차례로 바뀌어요.</span></p>`;
  const head = by.map(([d, ss]) => {
    const ok = M.dayDone(c, d), one = !multi && ss[0];
    return `<th scope="${multi ? 'colgroup' : 'col'}"${ss.length > 1 ? ` colspan="${ss.length}"` : ''} class="cp-all-d${d === t ? ' today' : ''}${ok ? ' done' : ''}" data-col-date="${d}">${esc(chipDate(d))}${ok ? '<span aria-hidden="true"> ✓</span><span class="sr"> 다 체크함</span>' : ''}${d === t ? '<span class="sr"> 오늘</span>' : ''}${one && one.subject ? `<small>${esc(one.subject)}</small>` : ''}</th>`;
  }).join('');
  const sub = multi ? `<tr>${by.map(([d, ss]) => ss.map((s, i) => `<th scope="col" class="cp-all-t${d === t ? ' today' : ''}">${esc((s.time || '').split('~')[0] || `${i + 1}교시`)}${s.subject ? `<small>${esc(s.subject)}</small>` : ''}</th>`).join('')).join('')}</tr>` : '';
  const rs = multi ? ' rowspan="2"' : '';
  const cell = (r, st, d) => { const m = markIn(c, r, st.id); return `<td${d === t ? ' class="today"' : ''}><button type="button" class="cp-mark sm m-${m || 'none'}" data-att="${esc(r.key)}|${esc(st.id)}" aria-label="${esc(M.shownName(st))} ${esc(M.fmtDate(d))} ${esc(r.time || '수업')} ${MARK_WORD[m] || '체크 안 함'}">${MARK_TEXT[m] || ''}</button></td>`; };
  const rows = c.students.map(st => { const a = M.attStats(c, st.id); return `<tr><th scope="row" class="cp-all-name">${esc(M.shownName(st))}</th>${by.map(([d, ss]) => ss.map(r => cell(r, st, d)).join('')).join('')}<td class="num cp-all-sum">${a.present}/${a.total}</td></tr>`; }).join('');
  return `<div class="row cp-att-bar"><b class="cp-att-day">수업 ${by.length}일${multi ? ` · ${c.sessions.length - undated}교시` : ''}</b><span class="muted cp-all-left">${left ? `남은 칸 ${left}개` : '다 체크했어요 ✓'}</span></div>
      ${legend}
      <div class="cp-tbl-wrap cp-all-wrap"><table class="cp-tbl cp-all"><thead><tr><th scope="col" class="cp-all-name"${rs}>학생</th>${head}<th scope="col" class="cp-all-sum"${rs}>출석</th></tr>${sub}</thead>
        <tbody>${rows}</tbody></table></div>
      ${undatedHTML(undated)}`;
}
/* 문서 준비 상자(출석 체크 옆, 좁으면 아래): 준비됨(✓ 초록 점)·할 일 남음(주황 점)·아직(빈 원) + 그 단계로 */
const READY_SR = { ready: '', todo: '할 일 남음: ', none: '아직: ' };
function readyHTML(c) {
  const list = docReadiness(c), n = list.filter(d => d.state === 'ready').length;
  return `<aside class="yp-card cp-ready" aria-labelledby="cpReadyH">
    <div class="cls-card-h"><h3 id="cpReadyH">문서 준비</h3><span class="muted">${n} / ${list.length} 준비됨</span></div>
    <ul class="cp-rd-list">${list.map(d => { const to = d.state === 'ready' ? 'docs' : d.sec; return `<li class="cp-rd ${d.state}" data-ready="${d.id}"><span class="cp-dot" aria-hidden="true">${d.state === 'ready' ? '✓' : ''}</span>
      <span class="cp-rd-t"><b>${esc(d.label)}</b><span class="cp-rd-s"><span class="sr">${READY_SR[d.state]}</span>${esc(d.note)}</span></span>
      ${to !== sec ? `<button class="btn text cp-rd-go" type="button" data-sec="${to}" aria-label="${esc(SEC_LABEL[to])} 단계로 가기">${esc(SEC_LABEL[to])}${ico('right')}</button>` : ''}</li>`; }).join('')}</ul>
  </aside>`;
}
const chipDate = d => `${M.fmtShort(d)}${(/\(.\)$/.exec(M.fmtDate(d)) || [''])[0]}`;
function obsHTML(c) {
  const k = `${c.id}:obs`;
  if (!c.students.length) return '<section class="yp-card"><p style="margin:0">먼저 기본 정보에서 학생을 넣어 주세요.</p><div class="row"><button class="btn primary" type="button" data-sec="info">기본 정보로</button></div></section>';
  return `<section class="yp-card">
      <div class="cls-card-h"><h3>관찰 기록</h3><button class="btn tonal" type="button" data-cp="obsAi"${busy[k] ? ' disabled' : ''}>${btnBusy(k, 'AI로 쓰기', 'AI가 쓰는 중…')}</button></div>
      ${aiRowHTML('writing')}
      ${aiNoteHTML('이름 대신 학생A·학생B와 출석 수·지도 내용·메모만 보내요.')}
      <p class="muted" style="margin:0">메모를 짧게 적으면 「관찰 및 지도 결과」를 2~4문장으로 써요. 고친 칸은 다시 쓰기 전에 물어요.</p>
      <ol class="cp-obs">${c.students.map(st => { const a = M.attStats(c, st.id), lab = st.name.trim() ? M.studentLabel({ ...st, name: '' }) : ''; return `<li class="cp-ob">
        <div class="cp-ob-h"><b>${esc(M.shownName(st))}</b><span class="muted">${esc(lab)}${lab ? ' · ' : ''}출석 ${a.present}/${a.total}</span>${c.obsEdited[st.id] ? '<span class="cls-tag">고친 칸</span>' : ''}</div>
        <label class="yp-f"><span class="lab">메모</span><textarea class="field" data-memo="${esc(st.id)}" rows="2" placeholder="예) 받침 있는 낱말 받아쓰기를 어려워함 → 3주 차에 80점">${esc(c.memo[st.id] || '')}</textarea></label>
        <label class="yp-f"><span class="lab">관찰 및 지도 결과</span><textarea class="field" data-obs="${esc(st.id)}" rows="3">${esc(c.obs[st.id] || '')}</textarea></label></li>`; }).join('')}</ol>
    </section>`;
}
/* ---------- 사전·사후 점수 (스펙 2026-11-13-gap-evidence §2-2, 결과 보고서 단계 위 · 선택) ----------
   사전: 단원평가 결과 모아 보기 「도달하지 못한 학생」에서 넣을 때 적힘. 사후: 첫 수업 날(없으면 넣은 날) 뒤 같은 교과 단원평가에서 자동(camp-growth.js).
   칸을 고치면 직접 쓴 값이 앞섬(사후 칸을 비우면 다시 자동). 단계 상태·문서 준비와는 따로 */
const doneUnits = () => { try { return loadTests(listTests().filter(s => s.done)); } catch (e) { return []; } };
/* 사후 자동을 지금 단원평가에 맞춤(바뀌면 저장) — 결과 보고서·문서 내보내기를 그릴 때, 보고서 AI·내려받기 전에 */
function withGrowth(c) {
  if (!c || !Object.keys(c.growth || {}).length) return c;
  const r = applyAutoPost(c, doneUnits(), { info: getInfo() });
  return r.changed ? (M.saveCamp(r.camp) || r.camp) : c;
}
const preNote = e => (!e || e.pre.pct == null ? '' : e.pre.source === 'auto' ? `단원평가 ${e.pre.tests.length || 1}개` : '직접 씀');
const postNote = e => (!e ? '' : e.post ? (e.post.source === 'manual' ? '직접 씀' : `자동 · ${(e.post.tests[0] && e.post.tests[0].title) || '단원평가'}`) : e.pre.pct != null ? '아직 없어요' : '');
const chgClass = d => (d > 0 ? ' up' : d < 0 ? ' down' : '');
function growthHTML(c) {
  if (!c.students.length) return '';
  const any = c.students.some(st => c.growth[st.id]);
  const rows = c.students.map(st => {
    const e = c.growth[st.id] || null, sid = esc(st.id), who = M.shownName(st), lab = st.name.trim() ? M.studentLabel({ ...st, name: '' }) : '', d = growthChange(e);
    const inp = (k, v, label, cls, extra = '') => `<input class="field ${cls}" data-gr="${sid}" data-k="${k}" value="${esc(v == null ? '' : v)}" aria-label="${esc(who)} ${label}" autocomplete="off"${extra}>`;
    return `<tr><th scope="row"><span class="cp-gr-who">${esc(who)}</span>${lab ? `<span class="muted cp-gr-lab">${esc(lab)}</span>` : ''}</th>
      <td data-lab="교과·영역"><div class="cp-gr-what">${inp('subject', e && e.subject, '교과', 'cp-gr-sub', ' placeholder="교과"')}${inp('area', e && e.area, '영역', 'cp-gr-area', ' placeholder="영역"')}</div></td>
      <td data-lab="사전(%)">${inp('pre', e && e.pre.pct, '사전 점수(%)', 'num', ' inputmode="decimal"')}<span class="cp-gr-note" data-gr-note="pre">${esc(preNote(e))}</span></td>
      <td data-lab="사후(%)">${inp('post', e && e.post && e.post.pct, '사후 점수(%)', 'num', ' inputmode="decimal"')}<span class="cp-gr-note" data-gr-note="post">${esc(postNote(e))}</span></td>
      <td data-lab="변화" class="cp-gr-chg${chgClass(d)}" data-gr-chg="${sid}">${esc(changeText(d) || '—')}</td></tr>`;
  }).join('');
  return `<section class="yp-card cp-growth" aria-labelledby="cpGrowthH">
      <div class="cls-card-h"><h3 id="cpGrowthH">사전·사후 점수</h3><span class="muted">선택</span></div>
      <p class="muted" style="margin:0">${any ? '' : '단원평가 결과의 「도달하지 못한 학생」에서 넣으면 사전 점수가 들어와요(직접 써도 돼요). '}사후 점수는 첫 수업 뒤 같은 교과 단원평가로 채워요(고치면 직접 쓴 점수가 앞서고, 비우면 다시 자동).</p>
      <div class="cp-tbl-wrap"><table class="cp-tbl cp-growth-t"><thead><tr><th scope="col">학생</th><th scope="col">교과·영역</th><th scope="col">사전(%)</th><th scope="col">사후(%)</th><th scope="col">변화</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted" style="margin:0">결과 보고서 끝에 「사전·사후 성취」 표로 넣고, [AI로 쓰기]의 운영 성과에도 써요.</p>
    </section>`;
}
/* 칸에 치는 동안: 그 학생 줄의 변화·안내 글만 바꿈 */
function paintGrowth(c, sid) {
  const cell = box && box.querySelector(`[data-gr-chg="${CSS.escape(sid)}"]`);
  if (!cell) return;
  const e = c.growth[sid] || null, d = growthChange(e), tr = cell.closest('tr');
  cell.textContent = changeText(d) || '—';
  cell.className = `cp-gr-chg${chgClass(d)}`;
  tr.querySelector('[data-gr-note="pre"]').textContent = preNote(e);
  tr.querySelector('[data-gr-note="post"]').textContent = postNote(e);
}

const formOf = id => F.list.find(f => f.id === id) || null;
const reportLayout = c => { const f = formOf(c.forms.report); return (f && f.layout) || null; };
function reportHTML(c) {
  const k = `${c.id}:report`, r = c.report, heads = reportHeads(c, reportLayout(c));
  const note = r.kind === 'select' ? '사업선택제 [서식 2] · 2쪽 이내' : r.kind === 'lead' ? '이끎교사 [서식 1] · 5쪽 이상' : reportLayout(c) && reportLayout(c).heads.length ? '넣은 결과 보고서 양식의 글 머리를 따라요' : '결과 보고서 양식을 [문서 내보내기]에서 넣으면 그 글 머리를 따라요. 지금은 사업선택제 글 머리로 써요';
  return `${growthHTML(c)}<section class="yp-card">
      <div class="yp-f"><span class="lab">보고서 꼴</span><div class="seg" role="group" aria-label="보고서 꼴">${M.REPORT_KINDS.map(([id, l]) => `<button type="button" data-rkind="${id}" aria-pressed="${r.kind === id}">${l}</button>`).join('')}</div>
        <p class="muted" style="margin:0">${esc(note)} · 글 머리: ${heads.map(h => `「${esc(h)}」`).join(' ')}</p></div>
      <label class="yp-f"><span class="lab">목적·성과 메모</span><textarea class="field" id="cpRPrompt" rows="4" placeholder="예) 받아쓰기 평균 60점 → 85점, 수학 연산 속도가 빨라짐, 학생 스스로 학습 습관">${esc(r.prompt)}</textarea></label>
      <div class="row"><button class="btn tonal" type="button" data-cp="reportAi"${busy[k] ? ' disabled' : ''}>${btnBusy(k, 'AI로 쓰기', 'AI가 쓰는 중…')}</button></div>
      <div class="ai-line">${aiRowHTML('plan')}${aiNoteHTML('수업 일정·출석·관찰 기록·사전·사후 점수와 이 메모를 학생A·학생B로 보내요.')}</div>
    </section>
    <section class="yp-card">
      <label class="yp-f"><span class="lab">제목</span><input class="field" id="cpRTitle" value="${esc(r.title)}" placeholder="${esc(docTitle('report', c))}" autocomplete="off"></label>
      ${r.sections.length ? r.sections.map((s, i) => `<div class="cp-rsec"><div class="row"><input class="field" data-rh="${i}" data-rid="${esc(s.id)}" value="${esc(s.head)}" placeholder="글 머리" aria-label="${i + 1}번째 글 머리" autocomplete="off"><button class="icon-btn" type="button" data-cp="delRSec" data-id="${esc(s.id)}" aria-label="${i + 1}번째 칸 지우기">${ico('x')}</button></div>
        <textarea class="field" data-rt="${i}" data-rid="${esc(s.id)}" rows="6" aria-label="${esc(s.head || `${i + 1}번째 칸`)} 글">${esc(s.text)}</textarea></div>`).join('')
    : `<p class="muted" style="margin:0">[AI로 쓰기]를 누르면 제목과 칸이 채워져요. [+ 칸]을 누르면 ${heads.map(h => `「${esc(h)}」`).join(' ')} 칸이 생겨 직접 쓸 수 있어요(AI 키가 없어도 돼요).</p>`}
      <div class="row"><button class="btn" type="button" data-cp="addRSec"${r.sections.length >= M.MAX_SECTIONS ? ' disabled' : ''}>+ 칸</button>${r.sections.length >= M.MAX_SECTIONS ? `<span class="muted">칸은 ${M.MAX_SECTIONS}개까지예요.</span>` : ''}</div>
    </section>`;
}
const docSummary = (d, c) => (d === 'confirm' ? `수업 ${c.sessions.length}줄 · 총 ${M.hoursTotal(c)}시간` : d === 'attend' ? (c.unit === 'day' ? `학생 ${c.students.length}명 × 수업 날 ${M.campDates(c).length}일` : `수업 ${c.sessions.length}줄 × 학생 ${c.students.length}명`)
  : d === 'observe' ? `학생 ${c.students.length}명 · 한 쪽에 5명` : `${M.reportSections(c).length}칸`);
/* 「수업 일정으로」「결과 보고서로」: 받침(ㄹ 빼고)이 있으면 으로 */
const ro = w => { const k = String(w).charCodeAt(String(w).length - 1) - 0xac00; return w + (k >= 0 && k < 11172 && k % 28 && k % 28 !== 8 ? '으로' : '로'); };
/* 문서 카드의 준비 줄: 준비됨 ✓ · 할 일 남음(까닭) · 아직 + 그 단계로 가는 단추(출석 옆 「문서 준비」와 같은 셈) */
function docStateHTML(r) {
  return `<div class="cp-rd cp-doc-state ${r.state}" data-doc-state="${r.id}"><span class="cp-dot" aria-hidden="true">${r.state === 'ready' ? '✓' : ''}</span>
      <span class="cp-rd-t"><span class="cp-rd-s"><span class="sr">${READY_SR[r.state]}</span>${esc(r.state === 'ready' ? '준비됨' : r.note)}</span></span>
      ${r.state === 'ready' ? '' : `<button class="btn text cp-rd-go" type="button" data-sec="${r.sec}" aria-label="${esc(SEC_LABEL[r.sec])} 단계로 가기">${esc(SEC_LABEL[r.sec])}${ico('right')}</button>`}</div>`;
}
/* 내려받기 전: 아직 빈 문서(학생·수업이 없음·아무것도 안 씀)면 알리고 그 단계로 가거나 그래도 내려받기 */
function exportCheck(doc) {
  const c = cur();
  if (!c) return;
  const r = docReadiness(c).find(x => x.id === doc);
  if (!r || r.state !== 'none') { exportCampDoc(doc); return; }
  ask(`「${r.label}」가 아직 비어 있어요`, `${r.note}. 지금 내려받으면 빈 문서예요.`,
    [['dl', '그래도 내려받기'], ['go', `${ro(SEC_LABEL[r.sec])} 가기`, true]], m => { if (m === 'dl') exportCampDoc(doc); else { sec = r.sec; render(); } });
}
function formNote(d, f) {
  if (!f) return '';
  if (f.kind === 'hwpx') return d === 'report' ? `「${f.name}」 양식(.hwpx)의 글 머리를 따라요. 결과 보고서는 쓴 글을 기본 양식으로 내려받아요.`
    : `「${f.name}」 양식(.hwpx)의 표에 채워요(한글로 내려받을 때). 결재란·확인(서명) 칸은 그대로 둬요.`;
  const l = f.layout || {};
  return `「${f.name}」 양식의 모양을 따라요${l.title ? `: 제목 「${l.title}」` : ''}${l.columns && l.columns.length ? ` · 칸 ${l.columns.join(', ')}` : ''}${d === 'report' && l.heads && l.heads.length ? ` · 글 머리 ${l.heads.join(', ')}` : ''}`;
}
function docsHTML(c) {
  const ready = Object.fromEntries(docReadiness(c).map(r => [r.id, r]));
  return `<p class="banner info cp-form-tip"><span class="grow">문서마다 학교 양식을 넣으면 그 양식에 맞춰요. 한글(.hwpx)은 양식의 표에 채우고, PDF·사진·.hwp는 AI가 제목·칸 이름·안내 글을 읽어 그 모양으로 만들어요. ${BLANK_FORM}</span></p>
    ${M.DOC_IDS.map(d => { const f = formOf(c.forms[d]), list = F.list.filter(x => x.doc === d), n = F.adding[d] || 0, lay = f && f.kind === 'layout' ? f.layout : null;
    return `<section class="yp-card cp-doc" data-doc="${d}">
      <div class="cls-card-h"><h3>${esc(docLabel(d, c))}</h3><span class="muted">${esc(docSummary(d, c))}</span></div>
      ${docStateHTML(ready[d])}
      <div class="row cp-doc-row">
        <select class="field" data-form-pick="${d}" aria-label="${esc(docLabel(d, c))} 양식"><option value="">기본 양식(쌤비서)</option>${list.map(x => `<option value="${esc(x.id)}"${f && x.id === f.id ? ' selected' : ''}>${esc(x.name)}${x.kind === 'hwpx' ? ' (.hwpx)' : ' (모양만)'}</option>`).join('')}</select>
        <button class="btn" type="button" data-cp="pickForm" data-drop-pick data-doc="${d}"${n ? ' disabled' : ''}>${n ? '<span class="spin"></span>읽는 중…' : '양식 넣기'}</button>
        ${f ? `<button class="btn text" type="button" data-cp="delForm" data-doc="${d}">양식 지우기</button>` : ''}
        <input type="file" id="cpFile-${d}" hidden accept=".hwpx,.hwp,.pdf,.png,.jpg,.jpeg,.webp,.heic">
        <span class="grow"></span>${exportButton(`data-cp="export" data-doc="${d}"`, { cls: 'primary' })}</div>
      ${f ? `<p class="muted cp-form-note" style="margin:0">${esc(formNote(d, f))}</p>` : ''}
      <details class="cp-prev" data-prev="${d}"${openPrev.has(d) ? ' open' : ''}><summary>미리 보기</summary><div class="cp-prev-doc">${docHtml(campDoc(d, c, lay))}</div></details>
    </section>`; }).join('')}`;
}
const SEC_HTML = { info: infoHTML, sched: schedHTML, att: attHTML, obs: obsHTML, report: reportHTML, docs: docsHTML };
/* 단계 진행 표시 6칸: 번호·이름·상태 한 줄, 다 된 단계 ✓, 지금 단계는 진한 칸(aria-current="step"). 좁으면 가로 스크롤 */
function stepsHTML(c) {
  return `<nav class="cp-steps" aria-label="진행 단계"><ol>${campSteps(c).map((s, i) => `<li><button type="button" class="cp-step${s.done ? ' done' : ''}" data-sec="${s.id}"${sec === s.id ? ' aria-current="step"' : ''}>
      <span class="cp-step-n" aria-hidden="true">${s.done ? '✓' : i + 1}</span>
      <span class="cp-step-t"><span class="sr">${i + 1}단계 </span><b class="cp-step-name">${esc(s.label)}</b><span class="cp-step-line">${esc(s.line)}</span><span class="sr cp-step-sr"${s.done ? '' : ' hidden'}> · 다 됨</span></span></button></li>`).join('')}</ol></nav>`;
}
/* 칸에 치는 동안(다시 그리지 않을 때) 단계 상태 줄만 고침 */
function paintSteps(c) {
  if (!box || !c) return;
  campSteps(c).forEach((s, i) => {
    const b = box.querySelector(`.cp-step[data-sec="${s.id}"]`);
    if (!b) return;
    b.classList.toggle('done', s.done);
    b.querySelector('.cp-step-n').textContent = s.done ? '✓' : String(i + 1);
    b.querySelector('.cp-step-line').textContent = s.line;
    b.querySelector('.cp-step-sr').hidden = !s.done;
  });
}
/* 가로로 넘치는 줄(단계·날짜 칩)에서 고른 칸이 보이게 */
function centerIn(row, el) {
  if (!row || !el || row.scrollWidth <= row.clientWidth) return;
  row.scrollLeft = Math.max(0, el.offsetLeft - (row.clientWidth - el.offsetWidth) / 2);
}
function pageHTML(camps, c) {
  return `<div class="m-page cls-page cp-page">
    <div class="m-head"><h2>기초학력</h2>${introHTML('camp', '수업 일정·출석·관찰 기록으로 확인서·출석부·결과 보고서를 만들어요.')}</div>
    ${pickHTML(camps, c)}
    ${c ? `${stepsHTML(c)}
      <div id="cpSec" class="cp-sec">${SEC_HTML[sec](c)}</div>`
    : '<section class="yp-card"><p style="margin:0">이 학년도에 만든 프로그램이 없어요. 캠프·교실·수업 무엇이든 [새 프로그램]으로 만들고 학생·수업 일정을 넣으면 출석 체크와 문서 만들기를 할 수 있어요.</p><div class="row"><button class="btn primary" type="button" data-cp="new">새 프로그램</button></div></section>'}
  </div>`;
}
/* 다시 그린 뒤 초점을 돌려 둘 곳: 누르던 단추·칸(id나 data- 속성으로 다시 찾음) */
function focusSel(a) {
  if (!a || !box.contains(a)) return '';
  if (a.id && !/^cpFile-/.test(a.id)) return `#${CSS.escape(a.id)}`;
  const at = [...a.attributes].filter(x => x.name.startsWith('data-') && !x.name.startsWith('data-exp') && !x.name.startsWith('data-ai')).map(x => `[${x.name}="${CSS.escape(x.value)}"]`).join('');
  return at ? a.tagName.toLowerCase() + at : '';
}
export function render() {
  if (!visible()) return;
  stale = false;
  const sel = focusSel(document.activeElement);
  const c = sec === 'report' || sec === 'docs' ? withGrowth(cur()) : cur(), camps = M.listCamps(); // 사후 점수 자동(보고서·문서에 씀)
  const aw = box.querySelector('.cp-all-wrap'), keepX = aw ? aw.scrollLeft : null; // 한눈에 표: 칸을 눌러 다시 그려도 보던 자리 그대로
  keepFiles(box, () => { box.innerHTML = pageHTML(camps, c); });
  const aw2 = box.querySelector('.cp-all-wrap');
  if (aw2) {
    if (keepX != null) aw2.scrollLeft = keepX;
    else { // 처음 열면 오늘(없으면 다음 수업 날, 다 지났으면 끝) 열이 보이게
      const cols = [...aw2.querySelectorAll('th[data-col-date]')], t = today();
      const col = cols.find(x => x.dataset.colDate >= t) || cols[cols.length - 1], name = aw2.querySelector('thead .cp-all-name');
      // 오늘 열을 보이는 칸의 3분의 1쯤에 둬서 앞의 며칠도 보이게(앞에 날이 더 있다는 것을 알 수 있게)
      const nw = name ? name.offsetWidth : 0;
      if (col) aw2.scrollLeft = Math.max(0, col.offsetLeft - nw - Math.round((aw2.clientWidth - nw) / 3));
    }
  }
  const st = box.querySelector('.cp-steps ol'), dy = box.querySelector('.cp-days');
  centerIn(st, st && st.querySelector('[aria-current="step"]') && st.querySelector('[aria-current="step"]').parentElement);
  centerIn(dy, dy && dy.querySelector('[aria-pressed="true"]'));
  if (sel) { const n = box.querySelector(sel); if (n && !n.disabled) n.focus({ preventScroll: true }); }
}

/* ---------- 캠프 ---------- */
function newCampAct() {
  const p = cur();
  // 같은 선생님이 다음 캠프를 만들면 지도교사·결재란·교과·출석 단위·고른 양식은 이어서
  const c = M.newCamp(p ? { teacher: p.teacher, approval: p.approval, subjects: p.subjects, unit: p.unit, forms: p.forms } : {});
  if (!save(c)) return;
  M.setCurrentCamp(c.id); sec = 'info';
  render();
  const n = box.querySelector('[data-cf="name"]'); if (n) n.focus();
  toast('새 프로그램을 만들었어요. 이름과 학생을 넣어 주세요.');
}
function askDelete() {
  const c = cur();
  if (!c || !SS().openSheet) return;
  SS().openSheet(`<h3>「${esc(c.name || '이름 없는 프로그램')}」 지우기</h3>
    <p class="muted" style="margin:0">학생·수업 일정·출석·관찰 기록·결과 보고서가 모두 지워져요. 되돌릴 수 없어요. 넣어 둔 양식은 남아요.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>그만두기</button><button class="btn primary" type="button" id="cpDelOk">지우기</button></div>`,
  sh => sh.querySelector('#cpDelOk').addEventListener('click', () => {
    SS().closeSheet();
    if (!M.deleteCamp(c.id)) { toast(FULL_MSG, 7000); return; }
    const next = M.listCamps()[0];
    M.setCurrentCamp(next ? next.id : '');
    render(); toast('프로그램을 지웠어요');
  }));
}
/* 고를 것 묻기: buttons [[값, 글, 주된 단추?]] */
function ask(title, body, buttons, onPick) {
  if (!SS().openSheet) return;
  SS().openSheet(`<h3>${esc(title)}</h3><p class="muted" style="margin:0">${esc(body)}</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>그만두기</button>${buttons.map(([k, l, p]) => `<button class="btn${p ? ' primary' : ''}" type="button" data-ask="${k}">${esc(l)}</button>`).join('')}</div>`,
  sh => sh.addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) { SS().closeSheet(); onPick(b.dataset.ask); } }));
}

/* ---------- 수업 일정 ---------- */
/* 마지막 수업 날 다음 평일(공휴일 빼고), 수업 날이 없으면 오늘 */
const nextDay = last => (last ? M.expandDates(last, `${+last.slice(0, 4) + 1}${last.slice(4)}`).find(d => d > last) || last : today());
/* [+ 줄]: 교시마다는 마지막 줄 날짜(그날 교시를 더함), 날마다는 다음 수업 날·같은 시간·같은 교시 수(같은 날 줄이 겹치지 않게) */
function addRow() {
  const c = cur(), last = M.sortSessions(c.sessions).at(-1), lastDay = M.campDates(c).at(-1);
  const add = c.unit === 'day'
    ? { date: lastDay ? nextDay(lastDay) : '', start: last ? last.start : '', end: last ? last.end : '', periods: last ? last.periods : null }
    : { date: last ? last.date : '' };
  c.sessions.push(M.newSession({ ...add, subject: c.subjects[0] || '' }));
  if (save(c)) { render(); const r = box.querySelectorAll('[data-k="date"]'); if (r.length) r[r.length - 1].focus(); }
}
/* 줄 지우기: 그 줄에 출석 체크가 있으면 물음(학생 빼기처럼) */
function delRow(c, id) {
  const i = c.sessions.findIndex(x => x.id === id);
  if (i < 0) return;
  const s = c.sessions[i], n = Object.keys(c.att[id] || {}).length;
  const drop = () => { const x = cur(); x.sessions = x.sessions.filter(y => y.id !== id); delete x.att[id]; if (save(x)) render(); };
  if (!n) { drop(); return; }
  const when = [M.fmtDate(s.date), M.fmtTime(s), s.subject].filter(Boolean).join(' ') || `${i + 1}번째 줄`;
  ask(`${i + 1}번째 줄 지우기`, `${when} 수업의 출석 체크 ${n}칸도 지워져요. 되돌릴 수 없어요.`, [['go', '지우기', true]], drop);
}
/* 같은 날 줄 합치기(날마다): 교과·지도 내용·교시 수는 한 줄로, 출석은 그날 ○가 하나라도 있으면 ○ */
const MERGE_NOTE = '합치면 그날 교과·지도 내용·교시 수를 한 줄에 모으고, 출석은 그날 ○가 하나라도 있으면 ○, /만 있으면 /로 둬요.';
function doMerge(id) {
  const x = M.getCamp(id);
  if (!x) return;
  const long = M.longMergeDates(x).length, n = M.sameDateCount(x) - long, y = M.mergeSameDate(x);
  if (save(y)) { render(); toast(`${n ? `같은 날 줄을 합쳐 ${n}일을 하루 한 줄로 만들었어요. 지도 내용을 확인해 주세요.` : ''}${longNote(long)}`, 8000); }
}
// 합치면 지도 내용이 1000자를 넘는 날은 잘리지 않게 그대로 둠
const longNote = k => (k ? ` 지도 내용이 길어(1000자 넘음) 합치지 않은 날이 ${k}일 있어요 — 그날은 줄을 그대로 뒀어요.` : '');
function askMerge(c) {
  const n = M.sameDateCount(c);
  if (!n) return;
  ask('같은 날 줄을 합칠까요?', `같은 날 수업 줄이 여러 개인 날이 ${n}일 있어요. ${MERGE_NOTE}`, [['go', '합치기', true]], () => doMerge(c.id));
}
/* 출석 단위 바꾸기: 날마다로 바꿀 때 같은 날 줄이 여럿이면 합칠지 물음(합치지 않아도 출석 화면·출석부는 날짜마다 한 칸) */
function setUnit(c, unit) {
  if (!c || c.unit === unit || !M.UNITS.some(([k]) => k === unit)) return;
  const n = unit === 'day' ? M.sameDateCount(c) : 0;
  // 합치기는 바꾸기 전 단위로 셈(교시마다 줄 하나 = 한 교시), 지도 시간은 단위를 바꿔도 그대로(withUnit)
  const apply = merge => { const x = M.getCamp(c.id); if (!x) return; const long = merge ? M.longMergeDates(x).length : 0; if (save(M.withUnit(merge ? M.mergeSameDate(x) : x, unit))) { render(); if (merge) toast(`날마다 출석으로 ${n - long ? `바꾸고 같은 날 줄 ${n - long}일을 하루 한 줄로 합쳤어요.` : '바꿨어요.'}${longNote(long)}`, 8000); } };
  if (!n) { apply(false); return; }
  ask('같은 날 줄을 합칠까요?', `날마다 출석은 하루 한 줄이에요. 같은 날 수업 줄이 여러 개인 날이 ${n}일 있어요. ${MERGE_NOTE} 합치지 않아도 출석은 날짜마다 한 칸으로 체크해요.`,
    [['keep', '합치지 않고 바꾸기'], ['merge', '합쳐서 바꾸기', true]], m => apply(m === 'merge'));
}
function openBulk() {
  const c = cur();
  if (!SS().openSheet) return;
  const ds = M.campDates(c), last = ds[ds.length - 1];
  const next = nextDay(last);
  const day = c.unit === 'day';
  SS().openSheet(`<h3>한 날 여러 교시 더하기</h3>
    <div class="cp-grid cp-bulk">
      <label class="yp-f"><span class="lab">날짜</span><input class="field" type="date" id="cpBDate" value="${next}"></label>
      <label class="yp-f"><span class="lab">첫 교시 시작</span><input class="field" type="time" id="cpBStart" value="${esc((M.sessionsOn(c, last || '')[0] || {}).start || '09:00')}"></label>
      <label class="yp-f"><span class="lab">교시 수</span><input class="field" type="number" id="cpBN" value="5" min="1" max="10"></label>
      <label class="yp-f"><span class="lab">한 교시(분)</span><input class="field" type="number" id="cpBMin" value="40" min="10" max="180"></label>
      <label class="yp-f"><span class="lab">쉬는 시간(분)</span><input class="field" type="number" id="cpBRest" value="10" min="0" max="60"></label>
      <label class="yp-f wide"><span class="lab">교과 차례(교시 수보다 적으면 되풀이)</span><input class="field" id="cpBSubs" value="${esc(c.subjects.join(', '))}" placeholder="예) 국어, 수학" autocomplete="off"></label>
    </div>
    <p class="muted" id="cpBPrev" style="margin:0"></p>
    ${day ? '<p class="muted" style="margin:0">날마다 출석이라 그날 한 줄(첫 교시 시작~끝 교시 끝)로 더해요.</p>' : ''}
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>그만두기</button><button class="btn primary" type="button" id="cpBOk">더하기</button></div>`, sh => {
    const q = id => sh.querySelector('#' + id);
    const plan = () => {
      const slots = M.periodSlots(q('cpBStart').value, +q('cpBN').value, +q('cpBMin').value, +q('cpBRest').value);
      const subs = q('cpBSubs').value.split(/[,·、/]+/).map(s => s.trim()).filter(Boolean);
      return { date: q('cpBDate').value, slots, subs };
    };
    const prev = () => { const p = plan(); q('cpBPrev').textContent = p.slots.length ? p.slots.map((s, i) => `${s.start}~${s.end} ${p.subs.length ? p.subs[i % p.subs.length] : ''}`.trim()).join(' · ') : '시각·교시 수를 확인해 주세요.'; };
    sh.addEventListener('input', prev); prev();
    q('cpBOk').addEventListener('click', () => {
      const p = plan();
      if (!M.expandDates(p.date, p.date, { weekdays: [0, 1, 2, 3, 4, 5, 6], skipHolidays: false }).length) { q('cpBPrev').textContent = '날짜를 골라 주세요.'; return; }
      if (!p.slots.length) { q('cpBPrev').textContent = '시각·교시 수를 확인해 주세요.'; return; }
      const x = cur();
      const add = day ? [M.newSession({ date: p.date, start: p.slots[0].start, end: p.slots[p.slots.length - 1].end, subject: [...new Set(p.subs)].join('·'), periods: p.slots.length })]
        : p.slots.map((s, i) => M.newSession({ date: p.date, start: s.start, end: s.end, subject: p.subs.length ? p.subs[i % p.subs.length] : '' }));
      x.sessions = M.sortSessions([...x.sessions, ...add]);
      SS().closeSheet();
      if (save(x)) { render(); toast(`${M.fmtDate(p.date)} 수업 ${add.length}줄을 더했어요. 지도 내용을 채워 주세요.`); }
    });
  });
}
function schedAi() {
  const c = cur(), text = drafts[c.id] || '';
  if (!text.trim()) { toast('만들 일정을 적어 주세요. 예) 1/8~1/23 평일, 9:00~12:40 하루 5교시, 국어·수학', 6000); const t = box.querySelector('#cpSchedPrompt'); if (t) t.focus(); return; }
  if (!ai.ready()) { toast('설정 › AI에서 키를 넣어 주세요', 5000); return; }
  if (!c.sessions.length) { runSched(c.id, text, 'replace'); return; }
  const marked = Object.keys(c.att).length;
  ask('수업 일정에 어떻게 넣을까요?', `지금 수업 줄이 ${c.sessions.length}개 있어요.${marked ? ' 바꾸면 그 줄의 출석 체크도 지워져요.' : ''}`,
    [['add', '뒤에 더하기'], ['replace', '바꾸기', true]], mode => runSched(c.id, text, mode));
}
/* ---------- 계획 파일 넣기 ---------- */
/* 운영 계획서 → 캠프 정보(빈 칸만) + 수업 일정. AI가 있으면 계획서 글(가림)을 일정 AI에, 없으면 규칙으로 날짜 × 교시(지도 내용 빈칸) */
/* 사진·스캔 계획서(글이 없음)는 그림 그대로 AI로 가서 이름을 가리지 못함 → 보내기 전에 물음 */
const askPlanImages = file => ask('사진·스캔 계획서를 AI에 보낼까요?', '이 계획서는 글이 아니라 그림이라 이름을 가리지 못하고 그대로 AI로 가요. 학생·선생님 이름이 보이면 이름을 지운 계획서나 한글·PDF·워드 파일을 넣어 주세요.',
  [['go', '그대로 보내기', true]], () => addPlan(file, { imagesOk: true }));
async function addPlan(file, { imagesOk = false } = {}) {
  const c0 = cur();
  if (!c0) return;
  const id = c0.id, k = `${id}:plan`;
  if (busy[k]) return;
  const isImg = IMAGE.test(file.name || '') || /^image\//.test(file.type || '');
  if (isImg && !ai.ready()) { toast('사진·스캔 계획서는 AI가 읽어요. 설정 › AI에서 키를 넣거나 한글·PDF·워드 계획서를 넣어 주세요.', 7000); return; }
  if (isImg && !imagesOk) { askPlanImages(file); return; }
  busy[k] = true; redraw();
  let askImg = false;
  try {
    let text = '';
    if (!isImg) { try { text = await readText(file); } catch (e) { if (!e || e.code !== 'PDF_NO_TEXT') throw e; } }
    if (!text.trim() && !ai.ready()) { toast(fileMessage('PDF_NO_TEXT'), 7000); return; }
    if (!text.trim() && !imagesOk) { askImg = true; return; } // 스캔 PDF: 그림으로 보내기 전에 물음
    const ctx = { year: currentYear(), today: today() };
    const p = readPlan(text, ctx);
    planInfo[id] = { range: p.range, weekdays: p.weekdays, dayTimes: p.dayTimes, start: p.start, end: p.end };
    // 계획서에 지도 계획 표(차시·날짜·과목·학습 내용)가 있으면 그 표 그대로(AI를 부르지 않음)
    const tbl = text.trim() ? planTable(text, { ...ctx, range: p.range }) : null;
    if (tbl && tbl.kind === 'rows') { await planFromTable(id, p, tbl); return; }
    const lessons = tbl && tbl.kind === 'lessons' ? tbl.lessons : {};
    let spec, byAI = false, scan = '';
    if (ai.ready()) {
      const all = text.trim() ? [] : (SS().files && SS().files.toImages ? await SS().files.toImages(file) : []), images = all.slice(0, 3);
      if (all.length > 3) scan = '스캔한 계획서는 앞 3쪽까지만 읽었어요. ';
      const c1 = M.getCamp(id);
      if (!c1) return;
      const { prompt, range, weekdays } = planPrompt(text, { ...c1, subjects: c1.subjects.length ? c1.subjects : p.subjects, target: c1.target || p.target }, ctx, p);
      const v = await ai.generateJSON(images.length ? `${prompt}\n\n(계획서는 그림 ${images.length}장으로 보내요. 그림에서 기간·시간·교과·지도 내용을 읽어 주세요.)` : prompt, { images, task: 'plan', valid: o => isObj(o) });
      spec = normSchedule(v, { range, weekdays }); byAI = true;
    }
    const c = M.getCamp(id);
    if (!c) return; // 그사이 지운 캠프
    const got = fillCampInfo(c, p);
    if (!spec) spec = planSchedule(p, c, lessons);
    const built = buildSessions(spec, c);
    // 하루 한 차시이고 계획서가 요일마다 시간이 다르면(수 13:40·목 14:30) 그 요일 시간으로
    const sessions = spec.slots.length === 1 && c.unit !== 'day' ? applyDayTimes(built.sessions, p) : built.sessions, empty = built.empty;
    if (!drafts[id] && planDraft(p)) drafts[id] = planDraft(p);
    const last = got.length ? got[got.length - 1].charCodeAt(got[got.length - 1].length - 1) - 0xac00 : 0;
    const info = got.length ? `계획서에서 ${got.join('·')}${last >= 0 && last % 28 ? '을' : '를'} 채웠어요. ${scan}` : scan;
    if (!sessions.length) {
      if (save(c)) render();
      toast(`${info}계획서에서 수업 기간·시간을 찾지 못해 수업 일정은 만들지 못했어요. 수업 일정의 [AI로 만들기] 칸에 읽은 내용을 적어 두었으니 고쳐서 눌러 주세요.`, 9000);
      return;
    }
    const apply = mode => {
      const x = M.getCamp(id);
      if (!x) return;
      Object.assign(x, { name: c.name, target: c.target, subjects: c.subjects, teacher: c.teacher });
      if (mode === 'add') x.sessions = M.sortSessions([...x.sessions, ...sessions]);
      else { x.sessions = sessions; x.att = {}; }
      if (!x.subjects.length) x.subjects = [...new Set(sessions.flatMap(s => s.subject.split('·')).filter(Boolean))].slice(0, 12);
      if (!save(x)) return;
      render();
      toast(`${info}수업 ${sessions.length}줄을 ${mode === 'add' ? '더했어요' : '만들었어요'}${spec.dropped ? ` · 주말·공휴일·재량휴업일 ${spec.dropped}일은 뺐어요` : ''}`
        + (empty ? (byAI ? ` · 지도 내용이 빈 ${empty}줄은 채워 주세요` : ' · 지도 내용은 비어 있어요(AI 키가 있으면 계획서의 지도 내용까지 넣어요)') : '') + '. 날짜·시간을 확인해 주세요.', 9000);
    };
    if (!c.sessions.length) { apply('replace'); return; }
    save(c);
    const marked = Object.keys(c.att).length;
    ask('계획서 수업 일정을 어떻게 넣을까요?', `지금 수업 줄이 ${c.sessions.length}개 있어요.${marked ? ' 바꾸면 그 줄의 출석 체크도 지워져요.' : ''}`,
      [['add', '뒤에 더하기'], ['replace', '바꾸기', true]], apply);
  } catch (e) { toast(e && e.code && isFileCode(e.code) ? fileMessage(e.code) : errText(e), 7000); }
  finally { delete busy[k]; redraw(); if (askImg) askPlanImages(file); }
}
/* 계획서 지도 계획 표 → 수업 줄(표의 날짜·교과·지도 내용 그대로, 시간은 그 요일 지도시간). 캠프 정보 빈 칸도 채움 */
async function planFromTable(id, p, tbl) {
  const c = M.getCamp(id);
  if (!c) return;
  const got = fillCampInfo(c, p);
  const { sessions, undated } = tableSessions(tbl, p, c);
  const last = got.length ? got[got.length - 1].charCodeAt(got[got.length - 1].length - 1) - 0xac00 : 0;
  const info = got.length ? `계획서에서 ${got.join('·')}${last >= 0 && last % 28 ? '을' : '를'} 채웠어요. ` : '';
  const dt = p.dayTimes || {}, WEEK = '일월화수목금토';
  const times = Object.keys(dt).length ? ` 시간은 지도시간(${Object.entries(dt).map(([d, t]) => `${WEEK[d]} ${t.start}~${t.end}`).join(' · ')})대로예요.` : '';
  const how = tbl.dated ? '날짜·교과·지도 내용을 표 그대로 넣었어요.' : undated ? '' : `날짜는 계획서 기간·요일에서 차례대로 셌어요.`;
  const apply = mode => {
    const x = M.getCamp(id);
    if (!x) return;
    Object.assign(x, { name: c.name, target: c.target, subjects: c.subjects, teacher: c.teacher });
    if (mode === 'add') x.sessions = [...x.sessions, ...sessions];
    else { x.sessions = sessions; x.att = {}; }
    if (!x.subjects.length) x.subjects = [...new Set(sessions.flatMap(s => s.subject.split('·')).filter(Boolean))].slice(0, 12);
    if (!save(x)) return;
    render();
    toast(`${info}계획서 지도 계획 표에서 ${sessions.length}차시를 ${mode === 'add' ? '더했어요' : '만들었어요'}. ${how}${times}`
      + (undated ? ` 날짜가 없는 ${undated}줄은 [차시 수로 날짜 만들기]로 날짜를 넣어 주세요.` : ' 날짜·시간을 확인해 주세요.'), 10000);
  };
  if (!c.sessions.length) { apply('replace'); return; }
  save(c);
  const marked = Object.keys(c.att).length;
  ask('계획서 수업 일정을 어떻게 넣을까요?', `계획서 표에 ${sessions.length}차시가 있어요. 지금 수업 줄은 ${c.sessions.length}개예요.${marked ? ' 바꾸면 그 줄의 출석 체크도 지워져요.' : ''}`,
    [['add', '뒤에 더하기'], ['replace', '바꾸기', true]], apply);
}

/* ---------- 차시 수로 날짜 만들기 ---------- */
/* 시작 날·(끝 날)·요일마다 시간·차시 수(·하루 차시·쉬는 시간)·교과 차례 → 수업 날을 셈(주말·공휴일 빼고).
   지금 줄이 있으면: 지금 줄에 날짜·시간만 넣기(지도 내용 그대로) · 뒤에 더하기 · 바꾸기 */
const CW = [[1, '월'], [2, '화'], [3, '수'], [4, '목'], [5, '금'], [6, '토']];
function countDefaults(c) {
  if (countForm[c.id]) return countForm[c.id];
  const pi = planInfo[c.id] || {}, ss = M.sortSessions(c.sessions.filter(s => s.date));
  const days = {};
  for (const [d] of CW) {
    const s = ss.find(x => weekday(x.date) === d && x.start);
    const t = (pi.dayTimes || {})[d] || (s ? { start: s.start, end: s.end || s.start } : pi.start ? { start: pi.start, end: pi.end || pi.start } : { start: '09:00', end: '09:40' });
    const on = pi.weekdays ? pi.weekdays.includes(d) : !!s;
    days[d] = { on, start: t.start, end: t.end };
  }
  return { from: (pi.range && pi.range.from) || (ss[0] && ss[0].date) || today(), to: (pi.range && pi.range.to) || '', n: c.sessions.length || '', perDay: 1, rest: 10, subs: c.subjects.join(', '), days };
}
function openByCount() {
  const c = cur();
  if (!c || !SS().openSheet) return;
  const f = countDefaults(c), day = c.unit === 'day';
  SS().openSheet(`<h3>차시 수로 날짜 만들기</h3>
    <p class="muted" style="margin:0">시작 날부터 고른 요일에 차시 수만큼 수업 날을 세요. 주말·공휴일은 빼요. 요일마다 시간이 다르면 요일 옆에 적어 주세요.</p>
    <div class="cp-grid cp-bulk cp-cgrid">
      <label class="yp-f"><span class="lab">시작 날</span><input class="field" type="date" id="cpCFrom" value="${esc(f.from)}"></label>
      <label class="yp-f"><span class="lab">끝 날(없어도 돼요)</span><input class="field" type="date" id="cpCTo" value="${esc(f.to)}"></label>
      <label class="yp-f"><span class="lab">차시 수</span><input class="field" type="number" id="cpCN" value="${esc(f.n)}" min="1" max="300" placeholder="예) 20"></label>
      <label class="yp-f"><span class="lab">하루 차시</span><input class="field" type="number" id="cpCPer" value="${esc(f.perDay)}" min="1" max="10"></label>
      <label class="yp-f"><span class="lab">쉬는 시간(분, 하루 여러 차시일 때)</span><input class="field" type="number" id="cpCRest" value="${esc(f.rest)}" min="0" max="60"></label>
      <label class="yp-f wide"><span class="lab">교과 차례(차시마다 돌림)</span><input class="field" id="cpCSubs" value="${esc(f.subs)}" placeholder="예) 국어, 수학" autocomplete="off"></label>
    </div>
    <fieldset class="cp-cdays"><legend class="lab">요일과 한 차시 시간</legend>
      ${CW.map(([d, w]) => `<div class="row cp-cday"><label class="cls-inline"><input type="checkbox" data-cd="${d}"${f.days[d].on ? ' checked' : ''}> ${w}</label>
        <input class="field" type="time" data-cds="${d}" value="${esc(f.days[d].start)}" aria-label="${w}요일 시작"><span aria-hidden="true">~</span>
        <input class="field" type="time" data-cde="${d}" value="${esc(f.days[d].end)}" aria-label="${w}요일 끝"></div>`).join('')}
    </fieldset>
    <p class="muted" id="cpCPrev" role="status" style="margin:0"></p>
    ${day ? '<p class="muted" style="margin:0">날마다 출석이라 하루에 한 줄(그날 첫 차시 시작~끝 차시 끝)로 넣어요.</p>' : ''}
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>그만두기</button><button class="btn primary" type="button" id="cpCOk">만들기</button></div>`, sh => {
    const q = id => sh.querySelector('#' + id);
    const read = () => {
      const days = {};
      for (const [d] of CW) days[d] = { on: sh.querySelector(`[data-cd="${d}"]`).checked, start: sh.querySelector(`[data-cds="${d}"]`).value, end: sh.querySelector(`[data-cde="${d}"]`).value };
      return { from: q('cpCFrom').value, to: q('cpCTo').value, n: q('cpCN').value, perDay: q('cpCPer').value, rest: q('cpCRest').value, subs: q('cpCSubs').value, days };
    };
    const make = v => {
      const on = CW.filter(([d]) => v.days[d].on);
      if (!v.from) return { err: '시작 날을 골라 주세요.' };
      if (!on.length) return { err: '수업하는 요일을 하나 이상 골라 주세요.' };
      const bad = on.find(([d]) => !v.days[d].start || !v.days[d].end || v.days[d].end <= v.days[d].start);
      if (bad) return { err: `${bad[1]}요일 끝 시각이 시작보다 뒤여야 해요.` };
      const n = Math.floor(+v.n);
      if (!(n >= 1 && n <= 300)) return { err: '차시 수를 1~300 사이로 넣어 주세요.' };
      const subjects = v.subs.split(/[,·、/]+/).map(s => s.trim()).filter(Boolean);
      const r = sessionsByCount({ from: v.from, to: v.to, days: Object.fromEntries(on.map(([d]) => [d, v.days[d]])), n, perDay: +v.perDay || 1, rest: +v.rest || 0, subjects });
      if (!r.specs.length) return { err: '이 기간에는 수업 날이 없어요. 시작 날·요일을 확인해 주세요.' };
      return { ...r, n };
    };
    const prev = () => {
      const v = read(), r = make(v), out = q('cpCPrev');
      countForm[c.id] = v;
      if (r.err) { out.textContent = r.err; return; }
      const a = r.specs[0], z = r.specs[r.specs.length - 1];
      out.textContent = `${M.fmtDate(a.date)}부터 ${M.fmtDate(z.date)}까지 ${r.specs.length}차시` + (r.short ? ` — 끝 날까지 ${r.specs.length}차시만 들어가요(${r.short}차시 모자라요). 끝 날을 늦추거나 비워 주세요.` : '');
    };
    sh.addEventListener('input', prev); sh.addEventListener('change', prev); prev();
    q('cpCOk').addEventListener('click', () => {
      const r = make(read());
      if (r.err) { q('cpCPrev').textContent = r.err; return; }
      SS().closeSheet();
      applyByCount(c.id, r);
    });
  });
}
/* 차시 수로 만든 줄 넣기: dates(지금 줄에 날짜·시간만 — 지도 내용 그대로) · add · replace */
function applyByCount(id, r) {
  const x0 = M.getCamp(id);
  if (!x0) return;
  const day = x0.unit === 'day';
  // 날마다 캠프: 같은 날 차시는 한 줄로
  let specs = r.specs;
  if (day) {
    const by = new Map();
    // 한 날 차시가 하나면 교시 수는 비움(시각으로 셈 — 09:00~12:40은 5), 둘 넘게 합치면 그 수
    for (const s of specs) { const g = by.get(s.date); if (g) { g.end = s.end; g.periods = (g.periods || 1) + 1; if (s.subject && !g.subject.split('·').includes(s.subject)) g.subject += `·${s.subject}`; } else by.set(s.date, { ...s, periods: null }); }
    specs = [...by.values()];
  }
  const fresh = list => list.map(s => M.newSession(s));
  // clear: 「지금 줄에 날짜 넣기」에서 날짜가 바뀌는 줄의 출석 체크를 지울지(체크가 있는 줄이 있을 때 물은 답)
  const go = (mode, clear = false) => {
    const x = M.getCamp(id);
    if (!x) return;
    let note = '', y = x;
    if (mode === 'dates') {
      const d = applyDates(x, specs);
      y = clear ? M.clearMarks(d.camp, d.moved) : d.camp;
      note = (d.kept ? ` 뒤의 ${d.kept}줄은 그대로 두었어요.` : '') + (d.moved.length ? (clear ? ` 날짜가 바뀐 ${d.moved.length}줄의 출석 체크는 지웠어요.` : ` 날짜가 바뀐 ${d.moved.length}줄의 출석 체크는 바뀐 날짜로 옮겼어요.`) : '');
    } else if (mode === 'add') y.sessions = M.sortSessions([...x.sessions, ...fresh(specs)]);
    else { y.sessions = fresh(specs); y.att = {}; }
    if (!y.subjects.length) y.subjects = [...new Set(specs.flatMap(s => s.subject.split('·')).filter(Boolean))].slice(0, 12);
    if (!save(y)) return;
    render();
    const a = specs[0], z = specs[specs.length - 1];
    toast(`${M.fmtDate(a.date)}~${M.fmtDate(z.date)} ${r.specs.length}차시 날짜를 ${mode === 'dates' ? '지금 줄에 넣었어요(지도 내용은 그대로)' : mode === 'add' ? '더했어요' : '만들었어요'}.${note}${r.short ? ` 끝 날까지 들어가지 않은 ${r.short}차시는 빼고 넣었어요.` : ''}`, 8000);
  };
  // 지금 줄에 날짜 넣기: 체크가 있는 줄의 날짜가 바뀌면 그 체크를 어떻게 할지 물음(그대로 두면 바뀐 날짜의 출석이 됨)
  const dates = () => {
    const x = M.getCamp(id);
    if (!x) return;
    const { moved } = applyDates(x, specs);
    if (!moved.length) { go('dates'); return; }
    const by = new Map(x.sessions.map(s => [s.id, s]));
    const list = moved.slice(0, 3).map(i => M.fmtShort(by.get(i).date) || '날짜 없음').join('·') + (moved.length > 3 ? ` 외 ${moved.length - 3}줄` : '');
    ask('출석 체크가 있는 줄의 날짜가 바뀌어요', `${list} 수업에 출석 체크가 있어요(${moved.length}줄). 그대로 두면 그 체크가 바뀐 날짜의 출석이 돼요. 날짜를 잘못 넣었던 것이면 그대로 두고, 다른 날 수업이면 체크를 지워 주세요.`,
      [['keep', '체크 그대로 두기'], ['clear', '체크 지우기', true]], m => go('dates', m === 'clear'));
  };
  if (!x0.sessions.length) { go('replace'); return; }
  const marked = Object.keys(x0.att).length;
  ask('만든 날짜를 어떻게 넣을까요?', `지금 수업 줄이 ${x0.sessions.length}개 있어요. 「지금 줄에 날짜 넣기」는 지도 내용은 그대로 두고 위에서부터 차례대로 날짜·시간만 바꿔요.${marked ? ' 출석 체크가 있는 줄의 날짜가 바뀌면 한 번 더 물어요. 바꾸기는 출석 체크도 지워요.' : ''}`,
    [['add', '뒤에 더하기'], ['replace', '바꾸기'], ['dates', '지금 줄에 날짜 넣기', true]], m => (m === 'dates' ? dates() : go(m)));
}

async function runSched(id, text, mode) {
  const k = `${id}:sched`;
  if (busy[k]) return;
  busy[k] = true; redraw();
  try {
    const c0 = M.getCamp(id);
    if (!c0) return;
    const { prompt, range, weekdays } = schedulePrompt(text, c0, { year: currentYear(), today: today() });
    const v = await ai.generateJSON(prompt, { task: 'plan', valid: o => isObj(o) });
    const c = M.getCamp(id);
    if (!c) return; // 그사이 지운 캠프
    const spec = normSchedule(v, { range, weekdays });
    const { sessions, empty } = buildSessions(spec, c);
    if (!sessions.length) { toast('수업 날을 찾지 못했어요. 기간(예: 1/8~1/23)과 요일을 적어 다시 눌러 주세요.', 7000); return; }
    if (mode === 'add') c.sessions = M.sortSessions([...c.sessions, ...sessions]);
    else { c.sessions = sessions; c.att = {}; }
    if (!c.subjects.length) c.subjects = [...new Set(sessions.flatMap(s => s.subject.split('·')).filter(Boolean))].slice(0, 12);
    if (!save(c)) return;
    const here = visible() && cur() && cur().id === id;
    toast(`${here ? '' : `기초학력 「${c.name || '이름 없는 프로그램'}」에 `}수업 ${sessions.length}줄을 ${mode === 'add' ? '더했어요' : '만들었어요'}`
      + (spec.dropped ? ` · 주말·공휴일·재량휴업일 ${spec.dropped}일은 뺐어요` : '') + (empty ? ` · 지도 내용이 빈 ${empty}줄은 채워 주세요` : '') + '. 날짜·시간을 확인해 주세요.', 7000);
  } catch (e) { toast(errText(e), 6000); }
  finally { delete busy[k]; redraw(); }
}

/* ---------- 출석 ---------- */
function setAttDate(d) { const c = cur(); if (!c || !M.campDates(c).includes(d)) return; attDate = d; attFor = c.id; render(); }
function tapMark(key) {
  const [sid, st] = key.split('|'), c = cur();
  if (!c) return;
  // 날마다 칸(「@날짜|학생」): 그날 줄 모두에 같은 표시
  if (sid[0] === '@') { const d = sid.slice(1); if (!c.sessions.some(s => s.date === d)) return; if (save(M.setDayMark(c, d, st, M.nextMark(M.dayMarkOf(c, d, st))))) render(); return; }
  if (!c.sessions.some(s => s.id === sid)) return;
  const next = M.nextMark((c.att[sid] || {})[st] || '');
  if (save(M.setMark(c, sid, st, next))) render();
}

/* ---------- 관찰 기록 ---------- */
function obsAi() {
  const c = cur();
  if (!c.students.length) { toast('먼저 학생을 넣어 주세요.'); return; }
  if (!ai.ready()) { toast('설정 › AI에서 키를 넣어 주세요', 5000); return; }
  const all = c.students.map(s => s.id), edited = all.filter(id => c.obsEdited[id] && String(c.obs[id] || '').trim());
  if (!edited.length) { runObs(c.id, all); return; }
  ask('고친 칸도 다시 쓸까요?', `선생님이 고친 「관찰 및 지도 결과」가 ${edited.length}칸 있어요.`,
    [['all', '고친 칸도 다시 쓰기'], ['keep', '고친 칸은 두고 쓰기', true]], m => {
      const ids = m === 'all' ? all : all.filter(id => !edited.includes(id));
      if (!ids.length) { toast('다시 쓸 칸이 없어요. 고친 칸은 그대로 두었어요.'); return; }
      runObs(c.id, ids);
    });
}
async function runObs(id, ids) {
  const k = `${id}:obs`;
  if (busy[k]) return;
  const c0 = M.getCamp(id);
  if (!c0) return;
  busy[k] = true; redraw();
  const before = Object.fromEntries(ids.map(s => [s, c0.obs[s] || '']));
  try {
    const v = await ai.generateJSON(obsPrompt(c0, ids), { task: 'writing', valid: o => Object.keys(normObs(o, c0)).length > 0 });
    const got = normObs(v, c0), c = M.getCamp(id);
    if (!c) return;
    let n = 0, kept = 0;
    for (const s of ids) {
      if (!got[s] || !c.students.some(x => x.id === s)) continue;
      if ((c.obs[s] || '') !== before[s]) { kept++; continue; } // 쓰는 동안 선생님이 고친 칸
      c.obs[s] = got[s]; delete c.obsEdited[s]; n++;
    }
    if (!save(c)) return;
    if (visible() && cur() && cur().id === id) {
      for (const s of ids) { const t = box.querySelector(`[data-obs="${CSS.escape(s)}"]`); if (t && t !== document.activeElement) t.value = c.obs[s] || ''; }
    }
    toast(`관찰 및 지도 결과 ${n}칸을 썼어요${kept ? ` · 쓰는 동안 고친 ${kept}칸은 그대로 두었어요` : ''}. 내용을 확인해 주세요.`, 6000);
  } catch (e) { toast(errText(e), 6000); }
  finally { delete busy[k]; redraw(); }
}

/* ---------- 결과 보고서 ---------- */
/* [+ 칸]: 칸이 없으면 고른 꼴의 글 머리로 채우고(AI 키 없이도 직접 씀) 첫 칸 글에, 있으면 빈 칸 하나를 더해 그 글 머리에 초점 */
function addRSec(c) {
  const r = c.report;
  if (r.sections.length >= M.MAX_SECTIONS) { toast(`칸은 ${M.MAX_SECTIONS}개까지예요.`); return; }
  const first = !r.sections.length;
  const add = first ? reportHeads(c, reportLayout(c)).map(h => M.newSection(h)) : [M.newSection('')];
  r.sections.push(...add.slice(0, M.MAX_SECTIONS - r.sections.length));
  if (!save(c)) return;
  render();
  const el = box.querySelector(`${first ? '[data-rt]' : '[data-rh]'}[data-rid="${CSS.escape(add[0].id)}"]`);
  if (el) el.focus();
}
function delRSec(c, id) {
  const s = c.report.sections.find(x => x.id === id);
  if (!s) return;
  const drop = () => { const x = cur(); x.report.sections = x.report.sections.filter(y => y.id !== id); if (save(x)) render(); };
  if (s.text.trim()) ask(`「${s.head || '이름 없는 칸'}」 칸 지우기`, '이 칸에 쓴 글도 지워져요.', [['go', '지우기', true]], drop); else drop();
}
/* 보고서 꼴 바꾸기: 글을 아직 안 쓴 채 [+ 칸]으로 채운 글 머리 그대로면 새 꼴의 글 머리로 */
function setReportKind(c, kind) {
  if (c.report.kind === kind) return;
  const r = c.report, before = reportHeads(c, reportLayout(c));
  const untouched = r.sections.length && r.sections.every(s => !s.text.trim()) && r.sections.map(s => s.head).join('|') === before.join('|');
  r.kind = kind;
  if (untouched) r.sections = reportHeads(c, reportLayout(c)).map(h => M.newSection(h));
  if (save(c)) render();
}
function reportAi() {
  const c = cur();
  if (!ai.ready()) { toast('설정 › AI에서 키를 넣어 주세요', 5000); return; }
  if (!c.report.sections.some(s => s.text.trim())) { runReport(c.id); return; }
  ask('써 둔 보고서를 바꿀까요?', '지금 보고서 칸의 글을 AI가 새로 쓴 글로 바꿔요.', [['go', '바꾸기', true]], () => runReport(c.id));
}
async function runReport(id) {
  const k = `${id}:report`;
  if (busy[k]) return;
  const c0 = withGrowth(M.getCamp(id)); // 사전·사후 점수는 지금 단원평가로 맞춘 뒤 보냄
  if (!c0) return;
  busy[k] = true; redraw();
  const layout = reportLayout(c0), heads = reportHeads(c0, layout), was = JSON.stringify(c0.report.sections);
  try {
    const v = await ai.generateJSON(reportPrompt(c0, layout), { task: 'plan', valid: o => normCampReport(o, heads).sections.length > 0 });
    const r = normCampReport(v, heads), c = M.getCamp(id);
    if (!c) return;
    if (JSON.stringify(c.report.sections) !== was) { toast('쓰는 동안 보고서를 고치셔서 AI 글은 넣지 않았어요. 다시 눌러 주세요.', 6000); return; }
    c.report.title = r.title || c.report.title; c.report.sections = r.sections;
    if (!save(c)) return;
    toast(`결과 보고서를 썼어요${visible() && cur() && cur().id === id ? '' : `(기초학력 「${c.name || '이름 없는 프로그램'}」)`}. 숫자·성과는 꼭 확인해 주세요.`, 6000);
  } catch (e) { toast(errText(e), 6000); }
  finally { delete busy[k]; redraw(); }
}

/* ---------- 양식 ---------- */
const sigOf = () => JSON.stringify(F.list.map(f => [f.id, f.name, !!f.layout]));
async function loadForms() {
  if (!F.store) F.store = await forms(NS);
  try { F.list = await F.store.list(); } catch (e) {}
}
const baseName = n => String(n || '').replace(/\.[^.]+$/, '').trim() || '양식';
const IMAGE = /\.(png|jpe?g|webp|heic|heif|gif|bmp)$/i;
/* PDF·사진·.hwp(·결과 보고서 .hwpx) 양식 → AI가 읽은 모양. 글이 있으면 이름·전화번호를 가린 글을, 없으면(사진·스캔) 그림을 보냄 */
async function readLayout(doc, file, camp) {
  let text = '', images = [];
  if (!IMAGE.test(file.name || '') && !/^image\//.test(file.type || '')) {
    try { text = await readText(file); } catch (e) { if (!e || e.code !== 'PDF_NO_TEXT') throw e; }
  }
  if (!String(text).trim()) {
    if (!SS().files || !SS().files.toImages) throw { code: 'READ_FAILED' };
    images = (await SS().files.toImages(file)).slice(0, 3);
  }
  const masked = text ? maskContacts(M.toAlias(text, camp)) : '';
  const v = await ai.generateJSON(layoutPrompt(doc, { text: masked, nImages: images.length }), { images, task: 'plan', valid: o => !!normLayout(o) });
  return normLayout(v);
}
async function addForm(doc, file) {
  const c0 = cur();
  if (!c0) return;
  const hwpx = /\.hwpx$/i.test(file.name || '');
  if (!hwpx && !ai.ready()) { toast('PDF·사진·.hwp 양식은 AI가 모양을 읽어요. 설정 › AI에서 키를 넣거나, 한글(.hwpx) 양식을 넣어 주세요.', 7000); return; }
  F.adding[doc] = (F.adding[doc] || 0) + 1; redraw();
  try {
    if (!F.store) F.store = await forms(NS);
    let bytes = null, isHwpx = hwpx;
    if (hwpx) {
      bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) { isHwpx = false; bytes = null; } // 이름만 .hwpx인 .hwp
      else if (bytes.length > MAX_FORM) { toast('양식 파일이 5MB보다 커서 넣지 못했어요.', 6000); return; }
    }
    if (!isHwpx && !ai.ready()) { toast('이 파일은 .hwp라 AI가 모양을 읽어야 해요. 설정 › AI에서 키를 넣어 주세요.', 7000); return; }
    const rec = { id: newFormId(), name: baseName(file.name), doc, kind: isHwpx ? 'hwpx' : 'layout', layout: null, savedAt: Date.now(), ...(bytes ? { bytes } : {}) };
    // 결과 보고서 .hwpx는 글 머리를 따르려고 모양도 읽음(AI가 있을 때만)
    if (!isHwpx || (doc === 'report' && ai.ready())) {
      try { rec.layout = await readLayout(doc, file, c0); } catch (e) { if (!isHwpx) throw e; }
      if (!isHwpx && !rec.layout) { toast('양식 모양을 읽지 못했어요. 빈 양식 PDF·사진을 다시 넣어 주세요.', 6000); return; }
    }
    try { await F.store.put(rec); F.list = await F.store.list(); } catch (e) { toast('양식을 저장하지 못했어요(저장 공간이 꽉 찼을 수 있어요).', 6000); return; }
    if (!F.store.persistent) toast('이 브라우저는 양식을 저장할 수 없어 이번에만 써요.', 6000);
    const c = M.getCamp(c0.id);
    if (c) { c.forms[doc] = rec.id; save(c); }
    toast(isHwpx ? `「${rec.name}」 양식을 넣었어요. ${doc === 'report' ? '결과 보고서는 글 머리만 따라요.' : '한글로 내려받으면 이 양식의 표에 채워요.'}`
      : `「${rec.name}」 양식의 모양을 읽었어요${rec.layout.title ? `: 「${rec.layout.title}」` : ''}. 미리 보기로 확인해 주세요.`, 7000);
  } catch (e) {
    const code = e && e.code;
    toast(code === 'bad_json' ? 'AI가 양식 모양을 읽지 못했어요. 다시 넣어 주세요.' : isFileCode(code) ? fileMessage(code) : code ? errText(e) : '양식을 읽지 못했어요. 다시 넣어 주세요.', 7000);
  } finally { F.adding[doc] = Math.max(0, (F.adding[doc] || 1) - 1); redraw(); }
}
async function delForm(doc) {
  const c = cur(), id = c && c.forms[doc];
  if (!id) return;
  try { if (!F.store) F.store = await forms(NS); await F.store.del(id); F.list = await F.store.list(); } catch (e) { toast(e && e.code === 'DEMO' ? e.message : '양식을 지우지 못했어요. 다시 눌러 주세요.', 5000); return; }
  // 이 양식을 고른 다른 캠프도 기본 양식으로
  for (const x of M.listCamps()) if (Object.values(x.forms).includes(id)) { for (const d of M.DOC_IDS) if (x.forms[d] === id) x.forms[d] = ''; M.saveCamp(x); }
  render(); toast('양식을 지웠어요. 기본 양식으로 만들어요.');
}

/* ---------- 내려받기 ---------- */
async function exportCampDoc(doc) {
  const c = doc === 'report' ? withGrowth(cur()) : cur();
  if (!c) return;
  if (!F.store) await loadForms();
  const f = formOf(c.forms[doc]), name = docTitle(doc, c);
  let fall = '';
  if (f && f.kind === 'hwpx' && getFormat() === 'hwpx') {
    let rec = null;
    try { rec = await F.store.get(f.id); } catch (e) {}
    if (rec && rec.bytes) {
      try {
        const out = await fillCampForm(doc, c, rec.bytes);
        const bytes = out instanceof Uint8Array ? out : out && out.bytes;
        if (!(bytes instanceof Uint8Array)) throw { code: 'BAD_FILL' };
        const warn = (out && Array.isArray(out.warn) ? out.warn : []).join(' ');
        const where = await saveFile(fileName(name, 'hwpx'), bytes, 'application/hwp+zip');
        const done = window.__TAURI__ ? `다운로드 폴더에 저장했어요: ${String(where).split(/[\\/]/).pop()}` : `「${f.name}」 양식에 채워 내려받았어요. 확인(서명) 칸은 직접 날인해 주세요.`;
        toast(warn ? `${done} ${warn}` : done, warn ? 12000 : 7000);
        return;
      } catch (e) {
        const code = e && e.code;
        fall = code === 'REPORT_DEFAULT' ? REPORT_DEFAULT_MSG : code === 'NO_MATCH' ? NO_MATCH_MSG : code === 'NOT_HWPX' ? '양식 파일을 읽지 못해 기본 양식으로 내려받았어요. 한글에서 .hwpx로 다시 저장해 넣어 주세요.' : '학교 양식에 채우지 못해 기본 양식으로 내려받았어요.';
      }
    } else fall = '양식 파일을 읽지 못해 기본 양식으로 내려받았어요.';
  }
  const d = campDoc(doc, c, (f && f.layout) || null);
  try { const msg = await exportDoc(d, name); toast(fall || msg, fall ? 8000 : 6000); }
  catch (e) { toast('파일을 만들지 못했어요. 다시 눌러 주세요.', 5000); }
}

/* ---------- 입력 ---------- */
const splitList = (v, re) => String(v || '').split(re).map(s => s.trim()).filter(Boolean);
function onInput(el) {
  const c = cur();
  if (el.id === 'cpSchedPrompt') { if (c) drafts[c.id] = el.value; return; }
  if (!c) return;
  if (el.dataset.cf) {
    const k = el.dataset.cf;
    if (k === 'subjects') c.subjects = splitList(el.value, /[,·、/]+/);
    else if (k === 'approval') c.approval = splitList(el.value, /[,·、/]+/);
    else c[k] = el.value;
    if (k === 'name') { const o = box.querySelector(`#cpPick option[value="${CSS.escape(c.id)}"]`); if (o) o.textContent = el.value.trim() || '이름 없는 프로그램'; }
  } else if (el.dataset.st) {
    const s = c.students.find(x => x.id === el.dataset.st);
    if (!s) return;
    s[el.dataset.k] = el.dataset.k === 'name' ? el.value : el.value.trim();
  } else if (el.dataset.ss) {
    const s = c.sessions.find(x => x.id === el.dataset.ss);
    if (!s) return;
    s[el.dataset.k] = el.value;
  } else if (el.dataset.memo) c.memo[el.dataset.memo] = el.value;
  else if (el.dataset.obs) { c.obs[el.dataset.obs] = el.value; c.obsEdited[el.dataset.obs] = true; }
  else if (el.id === 'cpRPrompt') c.report.prompt = el.value;
  else if (el.id === 'cpRTitle') c.report.title = el.value;
  // 보고서 칸은 id로 찾음(앞 칸을 비우거나 지워도 다른 칸에 들어가지 않게)
  else if (el.dataset.rh != null) { const s = c.report.sections.find(x => x.id === el.dataset.rid); if (!s) return; s.head = el.value; }
  else if (el.dataset.rt != null) { const s = c.report.sections.find(x => x.id === el.dataset.rid); if (!s) return; s.text = el.value; }
  else if (el.dataset.gr) { const n = setGrowth(c, el.dataset.gr, el.dataset.k, el.value, { date: today() }); if (n === c) return; c.growth = n.growth; } // 숫자가 아니면 저장하지 않음(칸을 벗어나면 저장한 값으로)
  else return;
  const saved = save(c);
  if (saved) paintSteps(saved);
  if (saved && el.dataset.gr) paintGrowth(saved, el.dataset.gr);
  if (saved && el.dataset.ss) { const n = box.querySelector('.cp-count'); if (n) n.textContent = countText(saved); } // 교시·시각을 고치면 총 시간도 바로
}
function onClick(e) {
  const t = e.target;
  const s = t.closest('[data-sec]');
  if (s) { sec = s.dataset.sec; render(); return; }
  const at = t.closest('[data-att]');
  if (at) { tapMark(at.dataset.att); return; }
  const dd = t.closest('[data-att-date]');
  if (dd) { setAttDate(dd.dataset.attDate); return; }
  const av = t.closest('[data-att-view]');
  if (av) { attView = av.dataset.attView === 'all' ? 'all' : 'day'; sset(VIEW_KEY, attView); render(); return; }
  const u = t.closest('[data-unit]');
  if (u) { setUnit(cur(), u.dataset.unit); return; }
  const rk = t.closest('[data-rkind]');
  if (rk) { setReportKind(cur(), rk.dataset.rkind); return; }
  const b = t.closest('[data-cp]');
  if (!b) return;
  const a = b.dataset.cp, c = cur();
  if (a === 'new') newCampAct();
  else if (!c) return;
  else if (a === 'del') askDelete();
  else if (a === 'addStudent') { c.students.push(M.newStudent({ grade: (c.students.at(-1) || {}).grade, cls: (c.students.at(-1) || {}).cls })); if (save(c)) { render(); const n = box.querySelectorAll('[data-k="name"]'); if (n.length) n[n.length - 1].focus(); } }
  else if (a === 'delStudent') {
    const id = b.dataset.id, st = c.students.find(x => x.id === id);
    if (!st) return;
    const drop = () => {
      const x = cur();
      x.students = x.students.filter(y => y.id !== id);
      for (const r of Object.values(x.att)) delete r[id];
      delete x.memo[id]; delete x.obs[id]; delete x.obsEdited[id]; delete x.growth[id];
      if (save(x)) render();
    };
    const has = Object.values(c.att).some(r => r[id]) || (c.memo[id] || '').trim() || (c.obs[id] || '').trim() || c.growth[id];
    if (has) ask(`「${M.shownName(st, '이름 없는 학생')}」 빼기`, '이 학생의 출석 체크·메모·관찰 기록·사전·사후 점수도 지워져요.', [['go', '빼기', true]], drop); else drop();
  }
  else if (a === 'addRow') addRow();
  else if (a === 'delRow') delRow(c, b.dataset.id);
  else if (a === 'mergeDays') askMerge(c);
  else if (a === 'sortRows') { c.sessions = M.sortSessions(c.sessions); if (save(c)) render(); }
  else if (a === 'bulk') openBulk();
  else if (a === 'byCount') openByCount();
  else if (a === 'schedAi') schedAi();
  else if (a === 'planFile') { const f = box.querySelector(`#cpPlanFile-${b.dataset.where}`); if (f) f.click(); }
  else if (a === 'attPrev' || a === 'attNext') { const ds = M.campDates(c), i = ds.indexOf(attDate); setAttDate(ds[Math.max(0, Math.min(ds.length - 1, i + (a === 'attPrev' ? -1 : 1)))]); }
  else if (a === 'attToday') { const ds = M.campDates(c), t = today(); if (ds.includes(t)) setAttDate(t); else toast('오늘은 수업이 없어요. 가까운 수업 날을 골라 주세요.'); }
  else if (a === 'attAll') {
    const n = M.remainingOn(c, attDate);
    if (!n) { toast('이날은 남은 칸이 없어요'); return; }
    if (save(M.markRest(c, attDate))) {
      render();
      // 다 채우면 단추가 꺼져 초점이 사라지므로, 고른 날짜 칩에 초점을 둠(키보드로 누른 선생님이 자리를 잃지 않게)
      const f = box.querySelector('[data-cp="attAll"]:not([disabled])') || box.querySelector('.cp-day[aria-pressed="true"]');
      if (f) f.focus();
      toast(`${M.fmtDate(attDate)} 남은 ${n}칸을 출석으로 표시했어요`);
    }
  }
  else if (a === 'obsAi') obsAi();
  else if (a === 'reportAi') reportAi();
  else if (a === 'addRSec') addRSec(c);
  else if (a === 'delRSec') delRSec(c, b.dataset.id);
  else if (a === 'pickForm') { const f = box.querySelector(`#cpFile-${b.dataset.doc}`); if (f) f.click(); }
  else if (a === 'delForm') delForm(b.dataset.doc);
  else if (a === 'export') exportCheck(b.dataset.doc);
}

const mine = e => box && box.contains(e.target) && visible();
document.addEventListener('input', e => { if (mine(e)) onInput(e.target); });
document.addEventListener('click', e => { if (mine(e)) onClick(e); });
document.addEventListener('change', e => {
  if (!mine(e)) return;
  const el = e.target;
  if (el.id === 'cpPick') { M.setCurrentCamp(el.value); render(); return; }
  if (el.dataset.formPick) { const c = cur(); c.forms[el.dataset.formPick] = el.value; if (save(c)) render(); return; }
  if (/^cpPlanFile-/.test(el.id || '')) { const f = el.files[0]; el.value = ''; if (f) addPlan(f); return; }
  const m = /^cpFile-(\w+)$/.exec(el.id || '');
  if (m) { const f = el.files[0]; el.value = ''; if (f) addForm(m[1], f); return; }
  // 학생 칸(학년·반·번호)은 칸을 벗어나면 정리한 값으로
  if (el.dataset.st && el.dataset.k !== 'name') { const c = cur(), s = c && c.students.find(x => x.id === el.dataset.st); if (s) el.value = s[el.dataset.k] == null ? '' : s[el.dataset.k]; }
  // 교시 칸도(1~12가 아니면 비움 — 시각으로 셈)
  if (el.dataset.ss && el.dataset.k === 'periods') { const c = cur(), s = c && c.sessions.find(x => x.id === el.dataset.ss); if (s) el.value = s.periods || ''; }
  // 날마다: 날짜를 고쳐 같은 날 줄이 생기면 칸을 벗어날 때 다시 그려 합치기 안내를 보여 줌
  if (el.dataset.ss && el.dataset.k === 'date') { const c = cur(); if (c && c.unit === 'day' && !box.querySelector('.cp-same') !== !M.sameDateCount(c)) redraw(); }
  // 사전·사후 점수 칸도 저장한 값으로(「78%」→ 78), 사후 칸을 비웠으면 칸을 벗어난 뒤 다시 그려 자동 점수를 보여 줌
  if (el.dataset.gr && (el.dataset.k === 'pre' || el.dataset.k === 'post')) {
    const c = cur(), e = c && c.growth[el.dataset.gr], v = e ? (el.dataset.k === 'pre' ? e.pre.pct : e.post && e.post.pct) : null;
    el.value = v == null ? '' : v;
    if (el.dataset.k === 'post' && v == null) redraw();
  }
});
document.addEventListener('toggle', e => {
  const d = e.target;
  if (!box || !box.contains(d) || !d.dataset || !d.dataset.prev) return;
  if (d.open) openPrev.add(d.dataset.prev); else openPrev.delete(d.dataset.prev);
}, true);
document.addEventListener('focusout', e => {
  if (!stale || !box || !box.contains(e.target)) return;
  setTimeout(() => { if (stale && visible() && !typing()) render(); }, 0);
});

/* 다른 곳(채팅 「캠프 출석」 등)에서 이 탭으로 */
export function openCamp(section, date = '') {
  if (section && SECS.some(s => s[0] === section)) sec = section;
  wantDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date) : '';
  go('class', 'camp');
}

onEnter('class', (tab, section) => {
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'cls-camp'; section.append(box); }
  curTab = tab;
  const want = wantDate; wantDate = ''; // 한 번만(다른 탭으로 들어와도 남지 않게)
  box.hidden = tab !== 'camp';
  if (box.hidden) return;
  attFor = ''; // 탭에 들어올 때마다 출석 날짜는 오늘(없으면 가까운 수업 날)부터 — 학급 › 오늘 수업과 같이
  // 한 달 달력에서 그날 수업 줄을 누르고 왔으면 그날(그 프로그램에 그 수업 날이 있을 때만)
  if (want) { const c = cur(); if (c && M.campDates(c).includes(want)) { attDate = want; attFor = c.id; } }
  render();
  const sig = sigOf();
  loadForms().then(() => { if (sigOf() !== sig) redraw(); }).catch(() => {});
});
