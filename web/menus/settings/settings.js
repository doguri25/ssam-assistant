/* 설정 메뉴: 학급 명단 · AI · 화면 · 학교 정보 · 학년도 · 품의 기준 */
import { onEnter, go as goMenu } from '../../core/shell.js';
import { introHTML } from '../../core/ui-parts.js';
import { THEMES, getTheme, setTheme } from '../../core/theme.js';
import { SIZES, getSize, setSize } from '../../core/size.js';
import { FONTS, getFont, setFont, previewFonts, themeFamily } from '../../core/font.js';
import { getSchool, setSchool, defaultYear, getPurchaseLimit, setPurchaseLimit, getMeetCap, setMeetCap, getPurchaseFlow, setPurchaseFlow } from '../../core/settings.js';
import * as ai from '../../core/ai.js';
import { readTable } from '../../core/sheet.js';
import { parseRoster } from '../../core/roster.js';
import { saveFile } from '../../core/ui.js';
import { keepFiles } from '../../core/keep-files.js';
import { getYears, snapshot, carryOver, makeBackup, parseBackup, prepYear, demoOf, isDemoYear, DEMO_WAIT } from '../../core/years.js';
import { switchYear, moveYear, switchError, getArchive, safeLS } from '../../core/year-switch.js';
import { FULL_MSG, usage, get as sget, set as sset } from '../../core/store.js';
import { getInboxSettings, setInboxSettings, registerInbox } from '../../core/inbox.js';
import { TASKS, rolesNow, setDefaultReview, resetRoles, rowText, aiOptions, aiValue, aiFromValue, providerEnv } from '../../core/ai-roles.js';
import * as aiLog from '../../core/ai-log.js';
import { makeCtx, slotsOn, fmtShort } from '../class/class-model.js';
import { listCamps, campDates } from '../class/camp-model.js';
import { addDays } from '../../core/calendar.js';

const SSAM = () => window.SSAM || {};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toast = (m, ms) => SSAM().toast && SSAM().toast(m, ms);
const FULL = FULL_MSG;
/* 웹판 주소(*.github.io)는 같은 계정의 다른 GitHub Pages 페이지와 저장소를 함께 씀 (Windows 앱은 따로) */
const sharedHost = () => (!window.__TAURI__ && /\.github\.io$/i.test(location.hostname) ? location.hostname : '');
/* 시험용 업스테이지(Windows 앱): 내 키가 없으면 빌드에 넣은 키로, 기한까지 */
function testKeyNote() {
  const t = SSAM().ai && SSAM().ai.testKey ? SSAM().ai.testKey() : null;
  if (!t || !t.on) return '';
  return `<p class="banner info" style="margin:0 0 8px"><span class="grow">${t.using ? '지금은 <b>시험용 업스테이지 AI</b>를 쓰고 있어요' : '이 앱에는 <b>시험용 업스테이지 AI</b>가 들어 있어요'}(${esc(t.untilText)}까지, 하루 ${Number(t.daily) || 400}번). 써 보시라고 넣어 둔 것이라 기한이 지나면 쓸 수 없어요. 내 AI 키를 넣으면 그 키로 써요.</span></p>`;
}
const sharedNote = () => (sharedHost() ? `<p class="banner info" style="margin:0 0 8px">웹판은 ${esc(sharedHost())} 주소를 같은 계정의 다른 웹페이지와 함께 써요. 그래서 AI 키를 저장하지 않고 이 탭에만 잠깐 둬요(탭을 닫으면 다시 넣어야 해요). 키를 기억해 두려면 Windows 앱을 써요.</p>` : '');
const won = n => Number(n).toLocaleString('ko-KR');

/* 글꼴 고르기(core/font.js): 이름·보기 글은 그 글꼴로 보임(「테마 글꼴」은 지금 테마 글꼴 — 테마를 바꾸면 themeFont로 맞춤) */
const famStyle = fam => (fam ? ` style="font-family:${esc(fam)},'Malgun Gothic',sans-serif"` : '');
function fontCard() {
  const cur = getFont(), th = document.documentElement.dataset.theme;
  const famOf = f => (f.id === 'theme' ? themeFamily(th) : f.family);
  return card('글꼴', `<div class="font-grid" role="radiogroup" aria-label="글꼴">${FONTS.map(f => `<label class="font-card" data-font-pick="${f.id}">
      <span class="tn"><input type="radio" name="font" value="${f.id}" ${f.id === cur ? 'checked' : ''}><span class="fn"${famStyle(famOf(f))}>${esc(f.label)}</span>${f.id === 'pretendard' ? '<span class="muted">· 기본</span>' : ''}</span>
      <span class="fs"${famStyle(famOf(f))}>단원평가 결과를 한눈에 봐요 123</span>
      <span class="muted">${esc(f.desc)}</span></label>`).join('')}</div>
    <p class="muted" style="margin:0">프리텐다드·SUIT는 앱에 들어 있어 인터넷이 없어도 보여요. 본고딕·나눔고딕·고운돋움·고운바탕은 인터넷에서 받아요(안 되면 맑은 고딕으로 보여요). 종이 문서 테마의 명조 제목은 그대로예요.</p>`);
}
function sizeCard() {
  const cur = getSize();
  return card('글자 크기', `<div class="size-grid" role="radiogroup" aria-label="글자 크기">${SIZES.map(s => `<label class="size-card" data-size-pick="${s.id}">
      <span class="sz sz-${s.id}" aria-hidden="true">가</span>
      <span class="sz-t"><span class="tn"><input type="radio" name="size" value="${s.id}" ${s.id === cur ? 'checked' : ''}>${esc(s.label)}</span><span class="muted">${esc(s.desc)}</span></span></label>`).join('')}</div>`);
}
/* 테마를 바꾸면 「테마 글꼴」 칸을 새 테마 글꼴로(그 글꼴도 부름) */
function themeFont(id) {
  previewFonts(id);
  const fam = `${themeFamily(id)},'Malgun Gothic',sans-serif`;
  box.querySelectorAll('[data-font-pick="theme"] .fn, [data-font-pick="theme"] .fs').forEach(el => { el.style.fontFamily = fam; });
}
// 테마 미리보기 색 (core/theme.css와 같은 값): 틀, 바탕, 카드, 포인트
const PREVIEW = {
  'dark-nav': ['#15171c', '#f5f6f8', '#ffffff', '#4f46e5', '#e4e6eb'],
  mono: ['#ffffff', '#fafafa', '#ffffff', '#111111', '#ebebeb'],
  soft: ['#ffffff', '#f2f4f6', '#ffffff', '#2563eb', '#eceef1'],
  paper: ['#efebe2', '#f7f5f0', '#fffefb', '#1f3a5f', '#ddd7ca'],
  rail: ['#eef3f2', '#ffffff', '#ffffff', '#0f766e', '#dde5e3']
};

let box = null, school = null, msg = '', capMsg = '', aiMsg = null; // aiMsg: { ok, text } | { busy }
let yrList = null; // 보관한 학년도 [{ year, savedAt, size }] (null = 불러오는 중)
const kb = n => `${Math.max(1, Math.round(n / 1024)).toLocaleString('ko-KR')}KB`;
const ymd = t => { const d = new Date(t); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}.`; };
const curYear = () => getYears(safeLS()).current;
/* 3분 둘러보기 중(core/tour.js): 백업 만들기·불러오기, 새 학년도 시작, 학년도 옮기기·지우기는 막음(선생님 자료는 보관함에 있음) */
const inDemo = () => !!demoOf(safeLS()) || isDemoYear(curYear());
const blocked = () => { if (!inDemo()) return false; toast(DEMO_WAIT, 5000); return true; };
const snapSize = snap => Object.entries(snap).reduce((n, [k, v]) => n + k.length + String(v).length, 0);

/* 화면 설명은 처음 3번만 펼쳐 보임(core/ui-parts.js introHTML — 이름은 「set-학급 명단」처럼 제목으로) */
function page(title, desc, body) {
  return `<div class="m-page set-page"><div class="m-head"><h2>${title}</h2>${introHTML('set-' + title, desc)}</div>${body}</div>`;
}
const card = (title, body) => `<section class="set-card"><h3>${title}</h3>${body}</section>`;
/* 기본 검토 AI와 업무별 설정 한눈에 (업무마다 정하는 곳은 각 메뉴의 AI 줄) */
function rolesCards() {
  const env = providerEnv();
  if (env.engine === 'account') return card('업무별 AI', '<p class="muted" style="margin:0">Claude 계정을 쓰는 동안에는 AI 하나로 모든 업무를 해요. 업무별 AI와 검토 AI는 API 키를 넣으면 쓸 수 있어요.</p>');
  const r = rolesNow(env), cur = r.review && env.keys[r.review.engine] ? aiValue(r.review) : '';
  const opts = aiOptions(env).map(o => `<option value="${esc(o.value)}"${o.value === cur ? ' selected' : ''}>${esc(o.label)}</option>`).join('');
  return card('기본 검토 AI', `<p class="muted" style="margin-top:0">「검토 AI로 한 번 더 보기」를 켠 업무 가운데 따로 고르지 않은 것은 이 AI가 검토해요. 키를 넣은 회사만 골라요.</p>
      <label class="set-f"><span class="lab">기본 검토 AI</span><select class="field" id="setReviewAi"><option value="">검토 안 함</option>${opts}</select></label>`)
    + card('업무별 설정 한눈에', `<ul class="set-roles" id="setRoleList">${TASKS.map(([t, name]) => `<li><b>${esc(name)}</b><span class="muted">${esc(rowText(t, env))}</span></li>`).join('')}</ul>
      <p class="muted">업무마다 바꾸는 곳은 각 메뉴 위쪽의 AI 줄 [바꾸기]예요.</p>
      <div class="row"><button class="btn" type="button" data-set="resetRoles">기본으로 되돌리기</button></div>`);
}
/* ---------- AI로 보낸 글 (스펙 2026-11-13 §2, core/ai-log.js) ----------
   줄: 「11:02 · 채점 · Gemini 3.8 Flash · 글 1,240자 · 그림 2장」, 누르면 보낸 글 전체(줄바꿈 그대로, 칸 안에서 스크롤)와 작은 그림.
   이 화면을 연 채 새 요청이 가면 그 줄만 앞에 더함(펼친 줄·스크롤은 그대로) */
const logOpen = new Set(); // 펼친 줄 id
const LOG_NOTE = '이 창을 켠 뒤 보낸 것만 이 기기에 잠깐 둬요. 이름 칸을 정한 문제지는 가려서, 글 속 이름은 ○○○로 바꿔 보내요(가리지 않고 보내기로 고른 것은 그대로 가요).';
function logThumbs(e) {
  if (!e.images) return '';
  const imgs = e.thumbs.map((src, i) => `<img src="${esc(src)}" alt="보낸 그림 ${i + 1}">`).join('');
  const more = e.images > e.thumbs.length ? `<p class="muted ai-log-imgs">${e.thumbs.length ? `그림 ${e.images}장 중 ${e.thumbs.length}장만 작게 보여요.` : `그림 ${e.images}장을 보냈어요.`}</p>` : '';
  return imgs + more;
}
// <pre> 바로 뒤 줄바꿈 하나는 HTML이 버리므로 하나 더 둠(보낸 글이 줄바꿈으로 시작해도 그대로)
const logRow = e => `<li class="ai-log-row" data-log-id="${e.id}" data-thumbs="${e.thumbs.length}"><details data-log="${e.id}"${logOpen.has(e.id) ? ' open' : ''}>
    <summary class="ai-log-sum"><span class="ai-log-mark" aria-hidden="true"></span><span class="ai-log-line">${esc(aiLog.rowText(e))}</span></summary>
    <div class="ai-log-body"><p class="muted ai-log-to">보낸 곳: ${esc([e.provider, e.model].filter(Boolean).join(' · ') || 'AI')}</p>
      <pre class="ai-log-text" tabindex="0" aria-label="보낸 글">\n${esc(e.text)}</pre>
      <div class="ai-log-thumbs">${logThumbs(e)}</div></div></details></li>`;
function logInner() {
  const l = aiLog.list();
  if (!l.length) return '<p class="muted ai-log-empty">아직 보낸 글이 없어요</p>';
  return `<div class="row ai-log-head"><span class="muted" id="aiLogCount">최근 ${l.length}개</span><span class="grow"></span><button class="btn" type="button" data-set="aiLogClear">비우기</button></div>
    <ul class="ai-log" aria-label="AI로 보낸 글">${l.map(logRow).join('')}</ul>`;
}
const logCard = () => `<section class="set-card" id="setAiLog" tabindex="-1" aria-labelledby="setAiLogH"><h3 id="setAiLogH">AI로 보낸 글</h3>
  <p class="muted" style="margin:0">${LOG_NOTE}</p><div id="aiLogBox">${logInner()}</div></section>`;
function patchLog() {
  const lb = box && box.querySelector('#aiLogBox');
  if (!lb) return;
  const l = aiLog.list(), ids = new Set(l.map(e => e.id));
  for (const id of [...logOpen]) if (!ids.has(id)) logOpen.delete(id);
  const ul = lb.querySelector('ul.ai-log');
  if (!l.length || !ul) { lb.innerHTML = logInner(); return; }
  const have = new Map([...ul.children].map(li => [+li.dataset.logId, li]));
  for (const [id, li] of have) if (!ids.has(id)) li.remove();
  let at = ul.firstElementChild;
  for (const e of l) {
    const li = have.get(e.id);
    if (li && li.isConnected) {
      if (+li.dataset.thumbs !== e.thumbs.length) { li.dataset.thumbs = e.thumbs.length; li.querySelector('.ai-log-thumbs').innerHTML = logThumbs(e); }
      at = li.nextElementSibling;
      continue;
    }
    const t = document.createElement('template'); t.innerHTML = logRow(e).trim();
    ul.insertBefore(t.content.firstElementChild, at);
  }
  const c = lb.querySelector('#aiLogCount'); if (c) c.textContent = `최근 ${l.length}개`;
}
// 몰려 오면 한 번에(요청 쪽은 기다리지 않음)
let logT = 0;
aiLog.onChange(() => { if (!logT) logT = setTimeout(() => { logT = 0; patchLog(); }, 60); });
// 펼침은 다시 그려도 그대로(toggle은 거품이 없어 잡는 단계에서)
document.addEventListener('toggle', e => {
  const d = e.target, id = d && d.dataset && +d.dataset.log;
  if (!id || !box || !box.contains(d)) return;
  if (d.open) logOpen.add(id); else logOpen.delete(id);
}, true);

/* 떠 있는 버튼: 아무 파일이나 넣으면 쌤비서가 알아서 */
function inboxCard() {
  const s = getInboxSettings();
  const radio = (name, id, value, label, desc) => `<label class="set-radio"><input type="radio" name="${name}" id="${id}" value="${value}" data-ib-set="${name}"${s[name] === value ? ' checked' : ''}> <b>${label}</b> <span class="muted">${desc}</span></label>`;
  return card('떠 있는 버튼', `<p class="muted" style="margin-top:0">오른쪽 아래 「쌤」 버튼에 아무 파일이나 넣으면, 평가지인지 계획인지 알아보고 그 메뉴에서 해 줘요.</p>
    <label class="set-radio"><input type="checkbox" id="ibSetOn" data-ib-set="on"${s.on ? ' checked' : ''}> <b>버튼 보이기</b></label>
    <fieldset class="set-fs"><legend class="lab">알아본 뒤</legend>${radio('mode', 'ibSetModeConfirm', 'confirm', '확인 카드', '무엇으로 보이는지 보여 주고 [실행]을 누르면 해요')}${radio('mode', 'ibSetModeDirect', 'direct', '바로 실행', '모자란 값이 없으면 카드 없이 바로 해요')}</fieldset>
    <fieldset class="set-fs"><legend class="lab">계획 파일</legend>${radio('plan', 'ibSetPlanDraft', 'draft', '초안까지', '새 계획을 만들고 AI 초안까지 써요')}${radio('plan', 'ibSetPlanOpen', 'open', '자료로만', '새 계획에 자료로만 넣고 열어요')}</fieldset>
    ${window.__TAURI__ ? `<p class="muted">Windows 앱에서는 버튼이 바탕화면 위에 떠 있어요. 끌어서 옮기고, 오른쪽 클릭으로 메뉴를 열어요.</p>
    <label class="set-radio"><input type="checkbox" id="ibSetKeep" data-ib-set="keepOnClose"${s.keepOnClose ? ' checked' : ''}> <b>쌤비서 창을 닫아도 버튼은 남기기</b> <span class="muted">끄면 창을 닫을 때 버튼도 같이 닫혀요</span></label>
    <label class="set-radio"><input type="checkbox" id="ibSetAuto" data-ib-set="autostart"${s.autostart ? ' checked' : ''}> <b>컴퓨터를 켜면 버튼 띄우기</b> <span class="muted">쌤비서 창은 열지 않고 버튼만 떠요</span></label>` : ''}`);
}

const VIEWS = {
  roster: () => page('학급 명단', '창의적 체험활동·행동특성·평가지 채점이 같은 명단을 써요.',
    card('학생 수와 예외 번호', prepNote() + (SSAM().rosterHTML ? SSAM().rosterHTML() : '')
      + `<div class="row"><button class="btn" type="button" data-set="rosterFile" data-drop-pick>엑셀·CSV에서 가져오기</button>
        <span class="muted">나이스 학생 명렬표처럼 「번호」 칸이 있는 파일. 번호만 읽고 이름은 저장하지 않아요.</span></div>
        <input type="file" id="rosterFile" accept=".xlsx,.csv,.xls" hidden>`)),
  ai: () => {
    const ready = SSAM().ai && SSAM().ai.engineReady();
    return page('AI', 'Claude·Gemini·GPT·업스테이지 중 하나의 키를 넣어 써요. 키는 이 컴퓨터에만 둬요.',
      card('지금 쓰는 AI', `${sharedNote()}${testKeyNote()}<p class="set-big">${esc(ready ? SSAM().ai.engineName() : '아직 정하지 않았어요')}</p>
        <div class="row"><button class="btn primary" type="button" data-set="openAi">AI 바꾸기</button>
          <button class="btn" type="button" data-set="testAi" ${ready && !(aiMsg && aiMsg.busy) ? '' : 'disabled'}>연결 확인</button></div>
        ${aiMsg ? `<p class="set-msg ${aiMsg.busy ? '' : aiMsg.ok ? 'ok' : 'err'}" role="status">${aiMsg.busy ? '확인하는 중…' : esc(aiMsg.text)}</p>` : ''}`) + rolesCards() + logCard());
  },
  screen: () => {
    previewFonts(document.documentElement.dataset.theme);
    const cur = getTheme();
    return page('화면', '고른 크기·테마·글꼴은 이 컴퓨터에 저장되고 바로 바뀌어요.',
      sizeCard() + card('테마', `<div class="theme-grid" role="radiogroup" aria-label="테마">${THEMES.map(t => {
        const [f, p, c, a, l] = PREVIEW[t.id];
        const narrow = t.id === 'rail' ? ' narrow' : '';
        return `<label class="theme-card" data-theme-pick="${t.id}">
          <span class="tp${narrow}" aria-hidden="true" style="--tf:${f};--tp:${p};--tc:${c};--ta:${a};--tl:${l}"><i class="tp-side"></i><i class="tp-top"></i><i class="tp-body"><b></b><b class="acc"></b></i></span>
          <span class="tn"><input type="radio" name="theme" value="${t.id}" ${t.id === cur ? 'checked' : ''}>${esc(t.label)}${t.id === 'dark-nav' ? ' · 기본' : ''}</span>
          <span class="muted">${esc(t.desc)}</span></label>`;
      }).join('')}</div>`) + fontCard() + inboxCard());
  },
  school: () => {
    const s = school || (school = getSchool());
    return page('학교 정보', '연간계획·행사계획이 학교 현황과 방학·재량휴업일을 여기서 가져가요.',
      card('학교', `<div class="set-fields">
          <label class="set-f"><span class="lab">학교명</span><input class="field" id="schName" value="${esc(s.name)}" autocomplete="off"></label>
          <label class="set-f"><span class="lab">계획 학년도</span><input class="field" id="schYear" type="number" min="2020" max="2100" value="${s.year}" aria-describedby="schYearNote"></label>
          <label class="set-f"><span class="lab">학급 수</span><input class="field" id="schClasses" type="number" min="0" value="${s.classes || ''}"></label>
          <label class="set-f"><span class="lab">학생 수</span><input class="field" id="schStudents" type="number" min="0" value="${s.students || ''}"></label>
        </div>
        <p class="muted" id="schYearNote" style="margin:0">연간계획을 세울 학년도예요(1월부터는 3월에 시작할 다음 학년도). 자료를 나누는 학년도는 설정 › 학년도에서 바꿔요.</p>`) +
      card('방학·재량휴업일', `<div class="break-list">${s.breaks.map((b, i) => `<div class="break-row">
          <input class="field" data-break="${i}" data-f="label" value="${esc(b.label)}" placeholder="예) 여름방학" aria-label="이름">
          <input class="field" type="date" data-break="${i}" data-f="from" value="${esc(b.from)}" aria-label="시작일">
          <span aria-hidden="true">~</span>
          <input class="field" type="date" data-break="${i}" data-f="to" value="${esc(b.to)}" aria-label="끝일">
          <button class="btn text" type="button" data-set="delBreak" data-i="${i}">빼기</button></div>`).join('') || '<p class="muted">아직 없어요.</p>'}</div>
        <div class="row"><button class="btn text" type="button" data-set="addBreak">+ 더하기</button></div>`) +
      `${msg ? `<p class="set-msg err" role="alert">${esc(msg)}</p>` : ''}<div class="row"><button class="btn primary" type="button" data-set="saveSchool">저장</button><span class="muted" data-unsaved="school" role="status"${typed.school == null ? ' hidden' : ''}>아직 저장하지 않았어요</span></div>`);
  },
  years: () => {
    const cur = curYear(), demo = inDemo(), from = (demoOf(safeLS()) || {}).from;
    // 체험용 학년도(3분 둘러보기)는 목록에 넣지 않음. 체험 중에는 선생님 자료(원래 학년도)가 보관함에 있음
    const rows = yrList === null ? '<li class="muted">보관한 학년도를 불러오는 중…</li>'
      : yrList.filter(x => x.year !== cur && !isDemoYear(x.year)).map(x => `<li class="yr-row" data-yr="${x.year}"><b>${x.year}학년도</b><span class="muted">보관됨${demo && x.year === from ? ' · 선생님 자료' : ''} · ${ymd(x.savedAt)} · ${kb(x.size)}</span><span class="grow"></span>
          <button class="btn" type="button" data-set="goYear" data-y="${x.year}">이 학년도로 가기</button><button class="btn text" type="button" data-set="delYear" data-y="${x.year}">지우기</button></li>`).join('');
    const curName = demo ? '체험용 자료' : `${cur}학년도`;
    return page('학년도', '학년도마다 자료를 따로 두고 오가요. AI 키·화면 테마는 모든 학년도가 같이 써요.',
      (demo ? `<p class="banner warn yr-demo" style="margin:0 0 8px"><span class="grow">3분 둘러보기 중이에요. 선생님 자료${Number.isInteger(from) ? `(${from}학년도)` : ''}는 보관함에 그대로 있어요. 백업·불러오기·새 학년도·학년도 옮기기는 체험을 끝낸 뒤에 해 주세요.</span>
        <button class="btn primary" type="button" data-tour="exit">체험 끝내기</button></p>` : '') +
      card('지금 학년도', `<p class="set-big">${curName}</p><p class="muted" style="margin:0">자료 ${kb(snapSize(snapshot(safeLS())))} · ${usageLine()}</p>${usageWarn()}`) +
      card('학년말 마감', `<p class="muted" style="margin:0">생활기록부 글·기재 점검·평가·진도·기초학력 문서·연수·예산·공문·인수인계서·백업·새 학년도를 한 점검표로 챙겨요(12~2월에는 오늘 화면에도 떠요).</p>
        <div class="row"><button class="btn" type="button" data-ye-open>학년말 마감 도우미</button></div>`) +
      card('백업 파일', `<p class="muted" style="margin:0">지금 학년도와 보관한 학년도 자료를 파일 하나로 저장해요(AI 키는 넣지 않아요). 앱 안의 보관함은 이 컴퓨터에만 있어서, 컴퓨터를 바꾸거나 프로그램을 지우면 사라져요. 백업 파일을 만들어 두세요.</p>
        <p class="muted" style="margin:0">${backupLine()}</p>
        <div class="row"><button class="btn primary" type="button" data-set="backup">백업 파일 만들기</button><button class="btn" type="button" data-set="restore" data-drop-pick>백업 파일 불러오기</button></div>
        <input type="file" id="backupFile" accept=".json,application/json" hidden>`) +
      card('학년도 목록', `<ul class="yr-list"><li class="yr-row" data-yr="${cur}"><b>${curName}</b><span class="muted">지금</span></li>${rows}</ul>`) +
      card('업무 인수인계서', `<p class="muted" style="margin:0">올해 연간계획·행사·품의·공문을 모아 다음 담당자에게 넘길 문서를 문서·소통 › 인수인계서에서 만들어요. 학생 자료·이름·전화번호는 넣지 않아요.</p>
        <div class="row"><button class="btn" type="button" data-set="handover">업무 인수인계서 만들기</button></div>`) +
      card('새 학년도', `<p class="muted" style="margin:0">학년도가 끝나면 새 학년도를 시작해요. 지금 자료는 보관함에 남고, 연간계획·행사계획은 새 학년도로 가져가요.</p>
        <div class="row"><button class="btn" type="button" data-set="newYear">${demo ? '새 학년도 시작하기' : (yrList || []).some(x => x.year === cur + 1) ? `${cur + 1}학년도 자료가 이미 있어요 · 그 학년도로 가기` : `${cur + 1}학년도 시작하기`}</button></div>`));
  },
  purchase: () => page('품의 기준', '',
    card('넣는 방식', `<div class="set-radios" role="radiogroup" aria-label="품의 넣는 방식">
        <label class="switch"><input type="radio" name="pcFlow" value="oneshot"${getPurchaseFlow() === 'oneshot' ? ' checked' : ''}>바로 초안 (기본) <span class="muted">넣기 칸에 넣고 [초안 만들기]를 누르면 빈 칸은 AI가 채워 바로 초안을 써요</span></label>
        <label class="switch"><input type="radio" name="pcFlow" value="ask"${getPurchaseFlow() === 'ask' ? ' checked' : ''}>빠진 것만 물어보기 <span class="muted">목적·품목이 없으면 초안 전에 그것만 물어봐요</span></label></div>`)
    + card('계약 기준 금액', `<label class="set-f"><span class="lab">원 (합계가 이 금액을 넘으면 「별도 계약 절차 확인 필요」라고 알려요)</span>
        <input class="field" id="limitWon" type="number" min="1" step="10000" value="${esc(typed.limit == null ? getPurchaseLimit() : typed.limit)}"></label>
      <p class="muted">지금: ${won(getPurchaseLimit())}원 · 학교마다 다를 수 있어요. 행정실에 확인해 주세요.</p>
      ${msg ? `<p class="set-msg err" role="alert">${esc(msg)}</p>` : ''}
      <div class="row"><button class="btn primary" type="button" data-set="saveLimit">저장</button><span class="muted" data-unsaved="limit" role="status"${typed.limit == null ? ' hidden' : ''}>아직 저장하지 않았어요</span></div>`)
    + card('협의회 1인 상한', `<label class="set-f"><span class="lab">원 (협의회 품의에서 1인 단가가 이보다 크면 확인 목록에 알려요)</span>
        <input class="field" id="meetCap" type="number" min="1" step="1000" value="${esc(typed.cap == null ? getMeetCap() : typed.cap)}"></label>
      <p class="muted">지금: ${won(getMeetCap())}원 · 교육청·학교마다 달라요(대체로 3만~4만 원). 행정실에 확인해 주세요.</p>
      ${capMsg ? `<p class="set-msg err" role="alert">${esc(capMsg)}</p>` : ''}
      <div class="row"><button class="btn primary" type="button" data-set="saveMeetCap">저장</button><span class="muted" data-unsaved="cap" role="status"${typed.cap == null ? ' hidden' : ''}>아직 저장하지 않았어요</span></div>`)),
  about: () => {
    if (!appVer && window.__TAURI__ && window.__TAURI__.core) window.__TAURI__.core.invoke('app_version').then(v => { appVer = String(v || ''); if (curTab === 'about') again(); }).catch(() => {});
    return page('정보', '쌤비서의 버전과 라이선스, 함께 쓴 공개 소프트웨어예요.',
      card('쌤비서', `<p class="set-big">${appVer ? `버전 ${esc(appVer)}` : '웹판'}</p>
        <p class="muted">교사용 학교 업무 AI 비서 · © 2026 한국형-AI 기반 교사개발자 연수 3기 4조 · <a href="${REPO_URL}" target="_blank" rel="noopener">소스 코드(GitHub)</a></p>`)
      + card('라이선스', `<p style="margin:0">쌤비서는 <b>MIT 라이선스</b>로 공개해요. 저작권 표시와 라이선스 글을 함께 남기면 누구나 고쳐 쓰고 나눌 수 있어요.</p>
        <div class="row">${licBtn('license', '라이선스 전문')}</div>${licBox('license', '라이선스 전문')}`)
      + card('출처 표시', `<p style="margin:0">${esc(HANCOM_NOTE)}</p>`)
      + card('함께 쓴 공개 소프트웨어', `<ul class="lic-list">${OSS.map(([n, l, w]) => `<li><b>${esc(n)}</b> — ${esc(l)} <span class="muted">· ${esc(w)}</span></li>`).join('')}</ul>
        <div class="row">${licBtn('notices', '고지 전체')}</div>${licBox('notices', '공개 소프트웨어 고지')}`));
  }
};
/* 정보 탭: 라이선스 전문·고지는 누를 때 불러옴(web/licenses — scripts/third-party-notices.mjs가 만듦, 저장소 LICENSE 사본 포함) */
export const HANCOM_NOTE = '본 제품은 한글과컴퓨터의 한/글 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다.';
const REPO_URL = 'https://github.com/doguri25/ssam-assistant';
const OSS = [['pdf.js 3.11.174', 'Apache-2.0', 'PDF 읽기'], ['Pretendard 1.3.9', 'SIL OFL 1.1', '앱에 넣은 글꼴'], ['SUIT 2.0.5', 'SIL OFL 1.1', '앱에 넣은 글꼴'],
  ['Google Fonts 글꼴', 'SIL OFL 1.1 · Roboto Mono는 Apache-2.0', '본고딕·나눔고딕·고운돋움·고운바탕 등, 인터넷에서 불러 씀'], ['Tauri 2와 Rust 라이브러리', 'MIT·Apache-2.0 등', 'Windows 앱']];
const LIC_FILE = { license: 'licenses/LICENSE.txt', notices: 'licenses/THIRD-PARTY-NOTICES.txt' };
let appVer = '';
const licOpen = {}; // { license|notices: 글 } — 펼친 것만
const licBtn = (k, what) => `<button class="btn" type="button" data-set="lic" data-k="${k}" aria-expanded="${licOpen[k] != null}">${what} ${licOpen[k] != null ? '접기' : '보기'}</button>`;
const licBox = (k, what) => (licOpen[k] == null ? '' : `<pre class="ai-log-text lic-text" tabindex="0" aria-label="${what}">${esc(licOpen[k])}</pre>`);
async function toggleLic(k) {
  if (!LIC_FILE[k]) return;
  if (licOpen[k] != null) { delete licOpen[k]; again(); return; }
  licOpen[k] = '불러오는 중…'; again();
  let t;
  try { const r = await fetch(LIC_FILE[k]); if (!r.ok) throw new Error(String(r.status)); t = await r.text(); }
  catch (e) { t = `파일을 불러오지 못했어요. 저장소의 LICENSE와 web/licenses 폴더에서 볼 수 있어요(${REPO_URL}).`; }
  if (licOpen[k] == null) return; // 그사이 접음
  licOpen[k] = t;
  if (curTab === 'about') again();
}

/* 저장하지 않은 값: 다른 칸을 저장하거나 다른 탭에 다녀와도 치던 값이 그대로(저장하면 지움). school은 학교 정보 칸 전체(위 school에 담음) */
const typed = { limit: null, cap: null, school: null };
let curTab = 'roster';
function render(tab, section) {
  if (tab !== curTab) { msg = ''; capMsg = ''; if (!typed.school) school = null; aiMsg = null; }
  const entering = tab === 'years' && (curTab !== 'years' || yrList === null);
  curTab = tab;
  if (entering) loadYears();
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'set-box'; section.prepend(box); }
  keepFiles(box, () => { box.innerHTML = (VIEWS[tab] || VIEWS.roster)(); }); // 파일 고르기 창이 열린 채 다시 그려도 고른 파일이 들어가게(core/keep-files.js, 명단·백업 파일)
}
const again = () => box && render(curTab, box.parentElement);

/* 짧은 요청으로 키·모델이 맞는지 확인 (PRD S-2) */
async function testAi() {
  aiMsg = { busy: true }; again();
  try {
    await ai.generate('연결 확인입니다. "확인"이라고만 답하세요.', { logAs: 'test' });
    aiMsg = { ok: true, text: `연결됐어요 · ${ai.providerName()}` };
  } catch (e) {
    aiMsg = { ok: false, text: ai.errorMessage(e && e.code, e) };
  }
  if (curTab === 'ai') again();
}

/* ---------- 학년도 ---------- */
/* 1·2월에(3월이 지났는데도) 지난 학년도에서 명단을 넣으면 새 학년도를 먼저 시작하라고 알림 */
function prepNote() {
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const cur = curYear(), next = prepYear(today, cur);
  return next ? `<p class="banner warn" style="margin:0 0 8px">${next}학년도 명단이라면 설정 › 학년도에서 새 학년도를 먼저 시작해 주세요. 지금 넣으면 ${cur}학년도 자료에 들어가요. (새 학년도를 시작할 때 「학급 준비도 가져가기」로 옮길 수도 있어요)</p>` : '';
}
/* 이 컴퓨터 저장 공간(사이트마다 약 5MB) 사용량, 70%가 넘으면 경고 */
const usagePct = () => Math.round(usage(safeLS()).ratio * 100);
/* 같은 주소의 다른 페이지가 쓴 몫 (ssam: 로 시작하지 않는 키) */
function otherUse() {
  const ls = safeLS(); let n = 0;
  try { if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (!k.startsWith('ssam:')) n += k.length + String(ls.getItem(k) || '').length; } } catch (e) {}
  return n;
}
const usageLine = () => { const o = otherUse(); return `이 컴퓨터 저장 공간 ${usagePct()}% 사용 (약 5MB 중${o >= 1024 ? ` · 같은 주소의 다른 페이지 ${kb(o)}` : ''})`; };
const usageWarn = () => (usagePct() >= 70 ? '<p class="banner warn" style="margin:8px 0 0">저장 공간이 70% 넘게 찼어요. 백업 파일을 만든 뒤 지난 학년도·단원평가·평가지 채점 기록처럼 쓰지 않는 자료를 지워 주세요.</p>' : '');
function backupLine() {
  const at = sget('backupAt', 0);
  if (!at) return '아직 백업 파일을 만들지 않았어요.';
  const days = Math.floor((Date.now() - at) / 864e5);
  return `마지막 백업: ${days < 1 ? '오늘' : `${days}일 전`}${days > 30 ? ' · 한 달이 넘었어요. 새로 만들어 두세요.' : ''}`;
}
let persistAsked = false;
function loadYears() {
  // 브라우저가 공간이 모자랄 때 보관함(이 사이트 자료)을 먼저 지우지 않게 요청 (학년도 화면을 처음 열 때 한 번)
  if (!persistAsked) { persistAsked = true; try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {} }
  yrList = null;
  getArchive().list().then(l => { yrList = l; }, () => { yrList = []; toast('보관함을 열지 못했어요', 5000); })
    .then(() => { if (curTab === 'years') again(); });
}
/* AI 키를 「기억하기」 없이 넣었으면 학년도를 옮겨 앱을 다시 열 때 키를 다시 넣어야 함 */
const keyNote = () => { if (!window.__TAURI__) return ''; /* 웹판은 키가 이 탭에 남아 학년도를 옮겨도 그대로 */ try { const e = JSON.parse(localStorage.getItem('ssam:engine') || 'null'); return e && e.remember === false ? '<p class="banner warn" style="margin:0">AI 키를 기억하지 않게 해 두셨어요. 학년도를 옮기면 앱을 다시 여니 키를 다시 넣어야 해요.</p>' : ''; } catch (e) { return ''; } };
const sheetBtns = (okId, okLabel, extra = '') => `<div class="row" style="justify-content:flex-end">${extra}<span class="grow"></span><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="${okId}">${okLabel}</button></div>`;
const onOk = (id, fn) => sh => {
  sh.querySelector('#' + id).addEventListener('click', fn);
  const b = sh.querySelector('[data-sheet="backup"]'); if (b) b.addEventListener('click', makeBackupFile);
};
async function makeBackupFile() {
  if (blocked()) return;
  try {
    const cur = curYear(), archives = {};
    // 보관함을 못 열어도(시크릿 창 등) 지금 학년도는 백업함
    let partial = false;
    try { for (const x of await getArchive().list()) if (x.year !== cur && !isDemoYear(x.year)) archives[x.year] = await getArchive().get(x.year); } // 지우지 못한 체험용 자료는 빼고
    catch (e) { partial = true; }
    const b = makeBackup({ current: cur, snap: snapshot(safeLS()), archives });
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const name = `쌤비서 백업 ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
    const where = await saveFile(name, new TextEncoder().encode(JSON.stringify(b)), 'application/json');
    sset('backupAt', Date.now());
    if (curTab === 'years') again();
    // Windows 앱이 다운로드 폴더를 못 찾아 임시 폴더에 썼으면 지워질 수 있으니 전체 경로로 알림
    const temp = window.__TAURI__ && /[\\/](AppData[\\/]Local[\\/]Temp|Windows[\\/](System)?Temp)[\\/][^\\/]*$/i.test(String(where));
    toast(partial ? '보관함을 열지 못해 지금 학년도만 백업했어요'
      : temp ? `다운로드 폴더를 찾지 못해 임시 폴더에 저장했어요. 지워질 수 있으니 다른 곳으로 옮겨 두세요: ${where}`
      : window.__TAURI__ ? `다운로드 폴더에 저장했어요: ${String(where).split(/[\\/]/).pop()}` : '백업 파일을 내려받았어요', partial ? 6000 : temp ? 12000 : undefined);
  } catch (e) { toast('백업 파일을 만들지 못했어요', 5000); }
}
async function go(target, data) {
  if (blocked()) return;
  toast('학년도를 옮기는 중이에요…', 8000);
  const r = await switchYear(target, data);
  if (!r.ok) toast(switchError(r.code), 7000);
}
/* 1·2월에 새 학년도를 먼저 시작하면 남은 수업·겨울방학 기초학력이 「오늘」에서 사라짐: 남은 날과 마지막 날을 알림 */
export function leftDays(next, ctx = makeCtx()) {
  const until = `${next}-03-01`, days = [], camps = [...new Set(listCamps().flatMap(campDates))].filter(d => d >= ctx.today && d < until).sort();
  for (let d = ctx.today, i = 0; d < until && i < 370; d = addDays(d, 1), i++) if (slotsOn(ctx, d).length) days.push(d);
  return { days, camps };
}
function leftNote(cur, next) {
  const l = leftDays(next), say = (n, list) => (list.length ? `${n} ${list.length}일(마지막 ${fmtShort(list[list.length - 1])})` : ''), t = [say('수업', l.days), say('기초학력', l.camps)].filter(Boolean).join('과 ');
  return t ? `<p class="banner warn" style="margin:0"><span class="grow">${cur}학년도에 남은 ${t}이 「오늘」·오늘 수업에 더 나오지 않아요. 마친 뒤에 시작하는 것이 좋아요.</span></p>` : '';
}
async function askNewYear() {
  if (blocked()) return;
  const cur = curYear(), next = cur + 1;
  // 목록을 아직 못 불러왔어도 보관함을 직접 봄 (보관한 그 학년도를 새로 시작해 덮어쓰지 않게)
  let exists = (yrList || []).some(x => x.year === next);
  if (!exists) { try { exists = !!(await getArchive().get(next)); } catch (e) {} }
  if (exists) {
    SSAM().openSheet(`<h3>${next}학년도 자료가 이미 있어요</h3><p class="muted" style="margin:0">보관함에 있는 ${next}학년도로 가요. 지금(${cur}학년도) 자료는 보관함에 남아요.</p>${keyNote()}${sheetBtns('yrGoOk', '그 학년도로 가기')}`,
      onOk('yrGoOk', () => { SSAM().closeSheet(); go(next); }));
    return;
  }
  SSAM().openSheet(`<h3>${next}학년도를 시작할까요?</h3>
    <p class="muted" style="margin:0">${cur}학년도 자료는 보관함에 그대로 남고, 언제든 돌아올 수 있어요. 백업 파일도 만들어 두면 좋아요.</p>
    ${leftNote(cur, next)}
    <ul class="yr-sum"><li><b>가져가는 것</b> 연간계획·행사계획(내년 계획의 작년 자료로), 학사일정·방학·재량휴업일 중 ${next}학년도(3월 1일부터) 날짜, 학교명·학급 수·학생 수, 평어·행특·채점·나이스 입력 설정, 품의 기준 금액, 끝나지 않은 공문·회의 할 일, 필수연수·연수 현황판의 연수 이름과 교직원 명단</li>
      <li><b>비우는 것</b> 학급 명단, 평가 자료(평가계획·평어·창체·행특·채점 결과), 학급 메뉴(시간표·진도표·체크·주간학습안내·기초학력), 작성 중인 품의</li></ul>
    <label class="switch"><input type="checkbox" id="yrClassToo">학급 준비도 가져가기: 학급 명단·학년 반·시간표·진도표 (2월에 ${next}학년도 준비를 미리 넣었을 때. 진도는 처음부터, 체크는 비워요)</label>
    ${keyNote()}${sheetBtns('yrNewOk', `${next}학년도 시작하기`, '<button class="btn" type="button" data-sheet="backup">백업 파일 만들기</button>')}`,
  // onOk로 묶어야 [백업 파일 만들기]도 동작함
  sh => onOk('yrNewOk', () => {
    const classSetup = sh.querySelector('#yrClassToo').checked;
    SSAM().closeSheet(); go(next, carryOver(snapshot(safeLS()), next, { classSetup }));
  })(sh));
}
function askGo(y) {
  if (blocked()) return;
  SSAM().openSheet(`<h3>${y}학년도로 갈까요?</h3><p class="muted" style="margin:0">지금(${curYear()}학년도) 자료는 보관함에 남아요. 앱을 다시 열어요.</p>${keyNote()}${sheetBtns('yrGoOk', `${y}학년도로 가기`)}`,
    onOk('yrGoOk', () => { SSAM().closeSheet(); go(y); }));
}
function askDel(y) {
  if (blocked()) return;
  SSAM().openSheet(`<h3>${y}학년도 보관 자료를 지울까요?</h3><p class="muted" style="margin:0">지우면 되돌릴 수 없어요. 먼저 백업 파일을 만들어 두세요.</p>
    ${sheetBtns('yrDelOk', '지우기', '<button class="btn" type="button" data-sheet="backup">백업 파일 만들기</button>')}`,
  onOk('yrDelOk', async () => {
    SSAM().closeSheet();
    try { await getArchive().del(y); toast(`${y}학년도 보관 자료를 지웠어요`); } catch (e) { toast('지우지 못했어요', 5000); }
    loadYears();
  }));
}
async function restoreFile(file) {
  if (blocked()) return;
  let r;
  try { r = parseBackup(await file.text()); } catch (e) { toast('쌤비서 백업 파일이 아니에요', 6000); return; }
  const cur = curYear(), years = Object.keys(r.years).map(Number).filter(y => !isDemoYear(y)).sort((a, b) => b - a);
  // 지금 학년도에 자료가 있으면 미리 체크하지 않음 (더 새로운 지금 자료를 실수로 덮어쓰지 않게)
  const liveEmpty = !Object.keys(snapshot(safeLS())).length;
  if (!years.length) { toast('백업 파일에 학년도 자료가 없어요', 5000); return; }
  // 보관함 자료가 이 백업보다 뒤에 보관된 학년도는 미리 체크하지 않음(백업 뒤에 고친 자료를 예전 백업으로 덮지 않게)
  let arch = yrList;
  if (!arch) { try { arch = await getArchive().list(); } catch (e) { arch = []; } }
  const kept = y => (arch || []).find(x => x.year === y), newer = y => { const a = kept(y); return !!(a && r.createdAt && a.savedAt > r.createdAt); };
  SSAM().openSheet(`<h3>백업 파일에서 불러올 학년도</h3>
    <p class="muted" style="margin:0">「${esc(file.name)}」</p>
    <ul class="yr-pick">${years.map(y => `<li><label><input type="checkbox" data-ry="${y}"${(y !== cur && !newer(y)) || (y === cur && liveEmpty) ? ' checked' : ''}> <b>${y}학년도</b>
      <span class="muted">${y === cur ? '지금 자료를 파일 내용으로 바꿔요 — 파일보다 새로 쓴 자료는 사라져요' : newer(y) ? '보관함 자료가 이 백업보다 새로워요 — 바꾸면 백업 뒤에 고친 자료가 사라져요' : kept(y) ? '보관함의 자료를 바꿔요' : '보관함에 넣어요'}</span></label></li>`).join('')}</ul>
    ${sheetBtns('yrRestoreOk', '불러오기')}`,
  onOk('yrRestoreOk', async () => {
    const pick = [...document.querySelectorAll('#sheetRoot [data-ry]')].filter(c => c.checked).map(c => +c.dataset.ry);
    if (!pick.length) { toast('학년도를 하나 이상 골라 주세요'); return; }
    SSAM().closeSheet();
    try { for (const y of pick) if (y !== cur) await getArchive().put(y, r.years[y]); }
    catch (e) { toast('보관함에 넣지 못했어요', 6000); return; }
    // 백업 파일의 지금 학년도가 이 앱과 다르고 그것도 골랐으면(새 컴퓨터로 옮길 때 등) 지금 학년도를 바꾸기 전에 어느 학년도로 열지 물음
    if (pick.includes(cur) && r.current && r.current !== cur && pick.includes(r.current)) {
      SSAM().openSheet(`<h3>${r.current}학년도로 열까요?</h3><p class="muted" style="margin:0">백업 파일의 지금 학년도는 ${r.current}학년도예요. 이 앱은 ${cur}학년도예요. ${cur}학년도 자료도 파일 내용으로 바꾸고 보관함에 남겨요.</p>${keyNote()}
        <div class="row" style="justify-content:flex-end"><button class="btn" type="button" id="yrStayCur">${cur}학년도로 열기</button><button class="btn primary" type="button" id="yrGoOk">${r.current}학년도로 열기</button></div>`, sh => {
        sh.querySelector('#yrStayCur').addEventListener('click', () => { SSAM().closeSheet(); go(cur, r.years[cur]); });
        sh.querySelector('#yrGoOk').addEventListener('click', async () => {
          SSAM().closeSheet();
          if (blocked()) return;
          // 지금 학년도를 파일 내용으로 바꾼 뒤(다시 열지 않음) 그 학년도를 보관함에 넣고 백업의 지금 학년도로
          const a = await moveYear(cur, r.years[cur]);
          if (!a.ok) { toast(switchError(a.code), 7000); return; }
          go(r.current);
        });
      });
      return;
    }
    if (pick.includes(cur)) { go(cur, r.years[cur]); return; }
    toast(`${pick.join(', ')}학년도를 보관함에 넣었어요`);
    loadYears();
    // 백업 파일의 지금 학년도가 이 앱과 다르면(새 컴퓨터로 옮길 때 등) 그 학년도로 갈지 물어봄
    if (r.current && r.current !== cur && pick.includes(r.current)) {
      SSAM().openSheet(`<h3>${r.current}학년도로 갈까요?</h3><p class="muted" style="margin:0">백업 파일의 지금 학년도는 ${r.current}학년도예요. 이 앱은 ${cur}학년도예요. 가면 ${cur}학년도 자료는 보관함에 남아요.</p>${keyNote()}${sheetBtns('yrGoOk', `${r.current}학년도로 가기`)}`,
        onOk('yrGoOk', () => { SSAM().closeSheet(); go(r.current); }));
    }
  }));
}

/* 넣은 명단이 저장되었는지: 저장된 명단이 다르면 한 번 더 써 보고, 그래도 안 되면 false */
function rosterSaved(r) {
  const c = sget('class', null);
  return (!!c && c.count === r.count && (c.except || []).join() === r.except.join()) || sset('class', { count: r.count, except: r.except, at: Date.now() });
}
/* 명렬표 엑셀·CSV → 미리 보기 → 넣기 (번호만) */
async function importRoster(file) {
  if (/\.xls$/i.test(file.name)) { toast('엑셀에서 .xlsx로 다시 저장해 주세요', 5000); return; }
  let r = null;
  try { r = parseRoster(await readTable(file.name, new Uint8Array(await file.arrayBuffer()))); }
  catch (e) { toast('파일을 읽지 못했어요. 엑셀(.xlsx)이나 CSV 파일인지 확인해 주세요', 5000); return; }
  if (!r) { toast('번호 칸을 찾지 못했어요. 첫 줄에 「번호」가 있는 명렬표인지 확인해 주세요', 6000); return; }
  SSAM().openSheet(`<h3>이 명단으로 바꿀까요?</h3>
    <p class="set-big">학생 ${r.count}명${r.except.length ? ` · 예외 번호 ${r.except.join(', ')}` : ''}</p>
    <p class="muted" style="margin:0">「${esc(file.name)}」에서 번호만 읽었어요. 예외 번호는 전출 등으로 나이스에 칸이 없는 번호예요. 창체·행특·평가지 채점이 같은 명단을 써요.</p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="rosterOk">넣기</button></div>`,
  sh => sh.querySelector('#rosterOk').addEventListener('click', () => {
    SSAM().closeSheet();
    if (SSAM().setClass) SSAM().setClass(r.count, r.except);
    if (curTab === 'roster') again();
    // 저장 공간이 꽉 차 저장하지 못했으면 「정했어요」로 그 알림을 덮지 않음
    if (!rosterSaved(r)) { toast(FULL_MSG, 8000); return; }
    toast(`학생 ${r.count}명으로 정했어요${r.except.length ? ` · ${r.except.join(', ')}번 제외` : ''}`);
  }));
}

/* 화면의 방학 칸을 school.breaks로 읽어 옴 (저장 전 편집 상태 유지) */
function readBreaks() {
  const rows = [];
  box.querySelectorAll('[data-break]').forEach(el => { const i = +el.dataset.break; (rows[i] || (rows[i] = {}))[el.dataset.f] = el.value; });
  return rows.filter(Boolean).map(r => ({ label: r.label || '', from: r.from || '', to: r.to || '' }));
}
function readSchool() {
  return { name: box.querySelector('#schName').value, year: +box.querySelector('#schYear').value, classes: box.querySelector('#schClasses').value, students: box.querySelector('#schStudents').value, breaks: readBreaks() };
}
/* 계획 학년도는 선생님이 칸을 바꿨을 때만 저장: 보이던 값 그대로면 건드리지 않고(undefined), 자동값으로 바꿨으면 지움(null) */
const pickYear = y => (y === getSchool().year ? undefined : y === defaultYear() ? null : y);

document.addEventListener('click', e => {
  if (!box || !box.contains(e.target)) return;
  const b = e.target.closest('[data-set]');
  if (b) {
    const a = b.dataset.set;
    if (a === 'lic') toggleLic(b.dataset.k);
    else if (a === 'openAi') { aiMsg = null; SSAM().ai.openSettings(); }
    else if (a === 'testAi') testAi();
    else if (a === 'aiLogClear') { aiLog.clear(); logOpen.clear(); patchLog(); const c = box.querySelector('#setAiLog'); if (c) c.focus(); toast('AI로 보낸 글을 비웠어요'); }
    else if (a === 'resetRoles') { const ok = resetRoles(); again(); toast(ok ? '업무별 AI를 기본으로 되돌렸어요' : FULL_MSG, ok ? undefined : 8000); }
    else if (a === 'rosterFile') box.querySelector('#rosterFile').click();
    else if (a === 'backup') makeBackupFile();
    else if (a === 'restore') { if (!blocked()) box.querySelector('#backupFile').click(); }
    else if (a === 'newYear') askNewYear();
    else if (a === 'goYear') askGo(+b.dataset.y);
    else if (a === 'delYear') askDel(+b.dataset.y);
    else if (a === 'handover') goMenu('etc', 'handover'); // 문서·소통 › 인수인계서
    else if (a === 'addBreak') { school = { ...readSchool(), breaks: [...readBreaks(), { label: '', from: '', to: '' }] }; typed.school = 1; again(); }
    else if (a === 'delBreak') { const br = readBreaks(); br.splice(+b.dataset.i, 1); school = { ...readSchool(), breaks: br }; typed.school = 1; again(); }
    else if (a === 'saveSchool') {
      const s = readSchool();
      const bad = s.breaks.find(x => x.from && x.to && x.from > x.to);
      const empty = s.breaks.find(x => !x.from || !x.to);
      if (bad) { msg = `「${bad.label || '이름 없는 기간'}」의 시작일이 끝일보다 늦어요.`; school = s; again(); return; }
      if (empty) { msg = `「${empty.label || '이름 없는 기간'}」의 시작일과 끝일을 모두 넣어 주세요.`; school = s; again(); return; }
      const saved = setSchool({ ...s, year: pickYear(s.year) });
      if (!saved) { msg = FULL; school = s; again(); return; }
      msg = ''; school = saved; typed.school = null; again(); toast('학교 정보를 저장했어요');
    } else if (a === 'saveMeetCap') {
      const r = setMeetCap(box.querySelector('#meetCap').value);
      if (r === 'full') { capMsg = FULL; again(); return; }
      if (!r) { capMsg = '1인 상한은 1원 이상으로 넣어 주세요.'; again(); return; }
      capMsg = ''; typed.cap = null; again(); toast(`협의회 1인 상한을 ${won(getMeetCap())}원으로 정했어요`);
    } else if (a === 'saveLimit') {
      const v = box.querySelector('#limitWon').value;
      const r = setPurchaseLimit(v);
      if (r === 'full') { msg = FULL; again(); return; }
      if (!r) { msg = '기준 금액은 1원 이상으로 넣어 주세요.'; again(); return; }
      msg = ''; typed.limit = null; again(); toast(`계약 기준 금액을 ${won(getPurchaseLimit())}원으로 정했어요`);
    }
    return;
  }
  const sp = e.target.closest('[data-size-pick]');
  if (sp) {
    setSize(sp.dataset.sizePick);
    box.querySelectorAll('[data-size-pick] input').forEach(i => { i.checked = i.value === sp.dataset.sizePick; });
    return;
  }
  const fp = e.target.closest('[data-font-pick]');
  if (fp) {
    setFont(fp.dataset.fontPick);
    box.querySelectorAll('[data-font-pick] input').forEach(i => { i.checked = i.value === fp.dataset.fontPick; });
    return;
  }
  const pick = e.target.closest('[data-theme-pick]');
  if (pick) {
    const id = setTheme(pick.dataset.themePick);
    box.querySelectorAll('[data-theme-pick] input').forEach(i => { i.checked = i.value === pick.dataset.themePick; });
    themeFont(id);
  }
});

document.addEventListener('input', e => {
  if (!box || !box.contains(e.target)) return;
  const t = e.target, k = t.id === 'limitWon' ? 'limit' : t.id === 'meetCap' ? 'cap' : curTab === 'school' && (/^sch/.test(t.id) || t.dataset.break) ? 'school' : '';
  if (!k) return;
  if (k === 'school') { school = readSchool(); typed.school = 1; } else typed[k] = t.value;
  const n = box.querySelector(`[data-unsaved="${k}"]`); if (n) n.hidden = false;
});

document.addEventListener('change', e => {
  const ib = e.target.dataset && e.target.dataset.ibSet;
  if (ib && box && box.contains(e.target)) { const ok = setInboxSettings({ [ib]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); toast(ok ? '떠 있는 버튼 설정을 바꿨어요' : FULL_MSG, ok ? undefined : 8000); return; }
  // 저장하지 못하면(저장 공간이 꽉 참) 「바꿨어요」라고 하지 않고, 고른 칸은 저장된 방식으로 되돌림
  if (box && e.target.name === 'pcFlow' && box.contains(e.target)) { const ok = setPurchaseFlow(e.target.value); if (!ok) again(); toast(ok ? '품의 넣는 방식을 바꿨어요' : FULL_MSG, ok ? undefined : 8000); return; }
  if (box && e.target.id === 'setReviewAi' && box.contains(e.target)) { const ok = setDefaultReview(aiFromValue(e.target.value)); again(); toast(ok ? '기본 검토 AI를 저장했어요' : FULL_MSG, ok ? undefined : 8000); return; }
  if (!box || !box.contains(e.target) || !['rosterFile', 'backupFile'].includes(e.target.id)) return;
  const f = e.target.files[0], id = e.target.id; e.target.value = '';
  if (f) (id === 'rosterFile' ? importRoster : restoreFile)(f);
});

// 바탕화면 버튼 메뉴의 「버튼 숨기기」처럼 다른 곳에서 바꾼 떠 있는 버튼 설정을 열린 칸에 맞춤(다시 그리지 않고 체크만)
document.addEventListener('inbox:settings', e => {
  if (!box || !e.detail) return;
  box.querySelectorAll('[data-ib-set]').forEach(i => { const v = e.detail[i.dataset.ibSet]; i.checked = i.type === 'checkbox' ? !!v : i.value === v; });
});
// AI 창(평어 쓰는 방식)을 닫으면 설정 › AI의 요약을 다시 그림
const sheetRoot = document.getElementById('sheetRoot');
const aiShown = () => curTab === 'ai' && box && box.isConnected && !box.parentElement.hidden;
if (sheetRoot) new MutationObserver(() => {
  if (!sheetRoot.childElementCount && aiShown()) again();
}).observe(sheetRoot, { childList: true });
// 시험용 업스테이지를 늦게 알게 됐을 때 등(왼쪽 아래 AI 이름과 같이)
document.addEventListener('ssam:ai-changed', () => { if (aiShown()) again(); });

onEnter('settings', render);

/* 떠 있는 버튼: 학급 명단(명렬표 엑셀·CSV) → 설정 › 학급 명단 확인 창 */
registerInbox('roster', {
  one: true,
  act: () => '설정 › 학급 명단으로 넣기 (번호만 읽어요)',
  async run(files) {
    goMenu('settings', 'roster');
    await importRoster(files[0]);
    return '';
  }
});
