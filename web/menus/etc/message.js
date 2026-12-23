/* 문서·소통 › 쪽지 작성 (스펙 2026-11-02 4장): 공문·연수 계획·행사 계획 파일이나 글 → 선생님들께 보낼 안내 쪽지.
   AI는 칸만 뽑고(message-ai.js), 쪽지 글은 앱이 맞춤. 넣은 파일은 이 화면에만 두고(붙임 후보) 이름만 저장.
   AI로 보내기 전 명단 줄·전화번호 줄·주민번호 줄은 빼고 「이름: ○○○」은 이름을 지움(글만 — 스캔·사진은 가릴 수 없어 그림 그대로 가고, 넣기 칸·알림에 그렇게 알림).
   보내는 사람은 AI로 보내지 않음 */
import { onEnter, go } from '../../core/shell.js';
import { introHTML, aiNoteHTML } from '../../core/ui-parts.js';
import * as ai from '../../core/ai.js';
import { toast, copyText } from '../../core/ui.js';
import { readText, fileMessage } from '../../core/files.js';
import { aiRowHTML } from '../../core/ai-roles.js';
import { keepFiles } from '../../core/keep-files.js';
import { schoolYearOf } from '../../core/calendar.js';
import { cleanSheet } from '../evaluate/activity/activity-read.js';
import { KINDS, MAX_TEXT, messagePrompt, normMessage, composeMessage, keepFields, moveStart } from './message-ai.js';
import { sameText, askReread, leaveText } from './reread.js';
import { pagesNote } from '../../core/text-limit.js';
import { ask } from '../../core/ask.js';
import { getSender, setSender, getDraft, saveDraft, clearDraft, listMessages, pushMessage, removeMessage, newMessageId, MAX_MESSAGES, placeFiles, readsAfterAdd, aiFilled } from './message-model.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SS = () => window.SSAM || {};
const IMAGE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const baseName = n => String(n || '').replace(/\.[^.]+$/, '').trim() || '붙임';
const LENS = [['short', '짧게'], ['base', '기본'], ['long', '자세히']];
/* 화면 상태: files(넣은 파일, 붙임 후보 — 저장 안 함, attach와 같은 차례), busy, msg */
export const M = { files: [], busy: false, msg: '', paste: '' }; // paste: 붙여 넣은 글([새 쪽지]까지 남음)
let box = null, d = null;
const gone = new Set(); // 최근 쪽지에서 [삭제]한 쪽지 id(읽던 AI가 끝나도 다시 넣지 않게)

const blankDraft = () => ({ id: newMessageId(), m: normMessage(null), len: 'base', attach: [], edited: false, body: '', title: '', again: false, touched: [] });
const cur = () => (d || (d = opened(getDraft() || blankDraft())));
// 쪽지마다 읽은 글·파일(이 화면에만): 다른 글로 덮는지 볼 때 씀. 앱을 다시 켜거나 최근 쪽지를 열면 붙임 이름만 앎(names)
const src = new Map();
const fileKey = f => `${f.name}|${f.size}|${f.lastModified}`;
function opened(x) { if (!src.has(x.id)) src.set(x.id, { text: '', files: [], names: x.attach.map(a => a.name) }); return x; }
const hasContent = x => !!(x.m.title || (x.m.when || []).length || x.m.place || x.m.target);
/* 칸·길이·붙임·보내는 사람이 바뀌면 다시 맞춤(본문을 손으로 고쳤으면 그대로 두고 [다시 맞추기]). x: 맞출 쪽지(읽는 동안 다른 쪽지로 옮겼으면 읽던 쪽지) */
function compose(force = false, x = cur()) {
  if (x.edited && !force) return;
  const r = composeMessage(x.m, { len: x.len, attach: x.attach.filter(a => a.on).map(a => a.name), sender: getSender(), again: !!x.again });
  x.title = r.title; x.body = r.body; x.edited = false;
}
function persist(x = cur()) {
  if (x === cur()) saveDraft(x);
  if (hasContent(x) && !gone.has(x.id)) pushMessage({ id: x.id, title: x.title, kind: x.m.kind, m: x.m, len: x.len, attach: x.attach.map(a => ({ name: a.name, on: a.on })), body: x.body, edited: x.edited, again: !!x.again, touched: x.touched || [] });
}

/* ---------- 붙임 파일 (Windows 앱): 다운로드 폴더에 모아 클립보드 파일 복사·끌어 놓기·경로 복사·폴더 열기
   (스펙 2026-11-02 4.5, 2026-11-03 4장 — 이음 쪽지 창이 무엇을 받는지 몰라 탐색기와 같은 길을 셋 둠) ---------- */
const T = () => (globalThis.window && window.__TAURI__ && window.__TAURI__.core ? window.__TAURI__.core : null);
const filesHTML = () => `<div id="msgFiles">${T()
  ? `<div class="row"><button class="btn" type="button" data-msg="copyFiles">붙임 파일 복사</button><span class="msg-drag" data-msg-drag="all" role="button" tabindex="0" title="눌러 끌어서 이음 쪽지 창에 놓으세요">⠿ 붙임 끌어 놓기</span>
      <button class="btn text" type="button" data-msg="copyPath">폴더 경로 복사</button><button class="btn text" type="button" data-msg="openDir">폴더 열기</button></div>
    <p class="muted" style="margin:0">이음 쪽지 창에 Ctrl+V가 안 되면 「⠿」를 눌러 쪽지 창으로 끌어 놓거나, 이음의 [파일 첨부] 창 「파일 이름」 칸에 [폴더 경로 복사]한 것을 붙여 넣고 Enter 하세요.</p>`
  : '<span class="muted">Windows 앱에서는 붙임 파일 복사(쪽지 창에 Ctrl+V)·끌어 놓기·폴더 열기가 돼요. 웹판에서는 파일을 쪽지 창에 직접 넣어 주세요.</span>'}</div>`;
const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const extOf = n => (/(\.[^.]+)$/.exec(String(n || '')) || ['', ''])[1];
/* 체크한 붙임 중 파일이 있는 것을 「날짜 제목」 폴더에 저장 → { dir, paths, idx(붙임 번호마다 경로) } | null.
   같은 붙임이면 다시 저장하지 않음(끌기는 마우스를 누른 채 시작해야 해서 빨라야 함). quiet: 알림 없이 */
let savedKey = '', saved = null, saving = null;
const pickedFiles = () => { const x = cur(); return x.attach.map((a, i) => ({ a, i, f: M.files[i] })).filter(p => p.a.on && p.f); };
const folderName = () => `${today()} ${String(cur().m.title || '쪽지').trim()}`.slice(0, 80);
const keyOf = picked => JSON.stringify([folderName(), picked.map(p => [p.i, p.a.name, p.f.name, p.f.size, p.f.lastModified])]);
async function saveAttachments({ quiet = false } = {}) {
  const x = cur(), core = T(), picked = pickedFiles();
  if (!picked.length) { if (!quiet) toast(x.attach.some(a => a.on) ? '붙임 파일이 이 화면에 없어요. 파일을 다시 넣어 주세요(최근 쪽지는 이름만 남아요).' : '체크한 붙임이 없어요.', 6000); return null; }
  const key = keyOf(picked);
  if (saved && savedKey === key) return saved;
  if (saving && saving.key === key) return saving.p;
  const p = (async () => {
    const files = [];
    for (const { a, f } of picked) files.push({ name: `${a.name}${extOf(f.name)}`, bytes: Array.from(new Uint8Array(await f.arrayBuffer())) });
    try {
      const r = await core.invoke('note_save_attachments', { folder: folderName(), files });
      const idx = {}; picked.forEach((pk, k) => { idx[pk.i] = r.paths[k]; });
      saved = { ...r, idx }; savedKey = key;
      return saved;
    } catch (e) { if (!quiet) toast(String(e || '붙임 파일을 저장하지 못했어요'), 6000); return null; }
    finally { if (saving && saving.key === key) saving = null; }
  })();
  saving = { key, p };
  return p;
}
/* 끌기: 「⠿」를 누르면(마우스를 누른 채) 저장해 둔 파일을 탐색기처럼 끎. 저장이 늦어 그새 마우스를 뗐으면 다시 끌어 달라고 함 */
let held = false;
async function dragOut(which) {
  held = true;
  const sv = await saveAttachments();
  if (!sv) return;
  const paths = which === 'all' ? sv.paths : [sv.idx[+which]].filter(Boolean);
  if (!paths.length) return;
  if (!held) { toast('붙임을 준비했어요. 「⠿」를 다시 눌러 끌어 주세요.', 4000); return; }
  M.dragOut = Date.now();
  try { await T().invoke('note_drag_files', { paths }); } catch (e) { toast(String(e || '끌기를 시작하지 못했어요'), 6000); }
}
async function copyPath() {
  const sv = await saveAttachments();
  if (!sv) return;
  const one = sv.paths.length === 1, path = one ? sv.paths[0] : sv.dir;
  const ok = await copyText(path);
  toast(ok ? (one ? '파일 경로를 복사했어요. 이음 [파일 첨부] 창 「파일 이름」 칸에 Ctrl+V → Enter 하세요.' : '폴더 경로를 복사했어요. 이음 [파일 첨부] 창 「파일 이름」 칸에 Ctrl+V → Enter 하면 폴더가 열려요. 파일을 골라 [열기]를 누르세요.') : '복사하지 못했어요', 8000);
}
async function copyFiles() {
  const sv = await saveAttachments();
  if (!sv) return;
  try { await T().invoke('note_copy_files', { paths: sv.paths }); toast(`붙임 파일 ${sv.paths.length}개를 복사했어요(탐색기에서 복사한 것과 같아요). 이음 쪽지 창에서 Ctrl+V 해 보세요. 안 되면 「⠿」를 눌러 끌어 놓으세요.`, 8000); }
  catch (e) { toast(String(e || '파일을 클립보드에 넣지 못했어요. 「⠿」를 눌러 끌어 놓아 주세요.'), 7000); }
}
async function openDir() {
  const sv = await saveAttachments();
  if (!sv) return;
  try { await T().invoke('note_open_dir', { dir: sv.dir }); } catch (e) { toast(String(e || '폴더를 열지 못했어요'), 6000); }
}

/* ---------- 그리기 ---------- */
const field = (k, label, v, type = 'text', ph = '') => `<label class="yp-f"><span class="lab">${label}</span><input class="field" data-mf="${k}" type="${type}" value="${esc(v)}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
/* 칸 값(data-mf 이름마다) */
const fieldVals = m => { const w = (m.when || [])[0] || {}, ap = m.apply || {}; return { title: m.title, date: w.date, end: w.end, time: w.time, place: m.place, target: m.target, due: ap.due, how: ap.how, bring: m.bring, notes: m.notes }; };
function fieldsHTML(m) {
  const w = (m.when || [])[0] || { date: '', time: '' }, ap = m.apply || {};
  // 며칠짜리 일정이면 끝 날짜 칸도
  return `<div class="msg-fields" id="msgFields">
    ${field('title', '제목', m.title, 'text', '예) 2026 AI 활용 수업 연수')}
    <div class="row msg-two">${field('date', '날짜', w.date, 'date')}${w.end ? field('end', '끝 날짜', w.end, 'date') : ''}${field('time', '시간', w.time, 'text', '예) 15:00~16:30')}</div>
    ${(m.when || []).length > 1 ? `<p class="muted" style="margin:0">일시 ${m.when.length}개 중 첫째만 여기서 고쳐요. 나머지는 본문에서 고쳐 주세요.</p>` : ''}
    ${field('place', '장소', m.place)}${field('target', '대상', m.target)}
    <div class="row msg-two">${field('due', '신청 기한', ap.due, 'date')}${field('how', '신청 방법', ap.how, 'text', '예) 이음 쪽지로 회신')}</div>
    ${field('bring', '준비물', m.bring)}${field('notes', '유의 사항', m.notes)}</div>`;
}
const attachHTML = x => (x.attach.length ? `<ul class="msg-attach" id="msgAttach">${x.attach.map((a, i) => `<li><label class="switch"><input type="checkbox" data-att="${i}"${a.on ? ' checked' : ''}></label>
    <input class="field" data-att-name="${i}" value="${esc(a.name)}" aria-label="${i + 1}번째 붙임 이름" autocomplete="off">${M.files[i] ? (T() && a.on ? `<span class="msg-drag" data-msg-drag="${i}" role="button" tabindex="0" title="눌러 끌어서 이음 쪽지 창에 놓으세요" aria-label="${esc(a.name)} 끌기">⠿</span>` : '') : '<span class="muted">파일 없음(이름만)</span>'}</li>`).join('')}</ul>` : '<p class="muted" id="msgAttach" style="margin:0">넣은 파일이 붙임 목록이 돼요.</p>');
const recentHTML = () => {
  const l = listMessages();
  return l.length ? `<ul class="pc-lib-list" id="msgRecent">${l.map(r => `<li class="pc-lib-row"><div class="grow"><b>${esc(r.title || '제목 없는 쪽지')}</b><span class="muted">${new Date(r.at).toLocaleDateString('ko-KR')} · 붙임 ${r.attach.filter(a => a.on).length}개</span></div>
    <span class="row"><button class="btn text" type="button" data-msg-open="${esc(r.id)}">열기</button><button class="btn text" type="button" data-msg-again="${esc(r.id)}">다시 안내</button><button class="btn text" type="button" data-msg-del="${esc(r.id)}">삭제</button></span></li>`).join('')}</ul>`
    : `<p class="muted" id="msgRecent" style="margin:0">쓴 쪽지가 최근 ${MAX_MESSAGES}개까지 남아요.</p>`;
};
export function render() {
  if (!box || box.hidden) return;
  const x = cur();
  const html = `<div class="m-page msg-page">
    <div class="m-head m-head-row"><div><h2>쪽지 작성</h2>${introHTML('message', '공문·연수 계획·행사 계획을 넣으면 선생님들께 보낼 안내 쪽지를 써요.')}</div>
      <div class="m-head-act">${aiRowHTML('message')}<button class="btn text" type="button" data-msg="new">새 쪽지</button></div></div>
    <div class="msg-grid">
      <section class="pc-card"><h3>넣기</h3>
        <div class="msg-drop" data-msg-drop>
          <textarea class="field" id="msgPaste" rows="4" placeholder="공문·계획 글을 붙여 넣거나, 파일(한글·PDF·사진)을 여기에 끌어 놓으세요">${esc(M.paste)}</textarea>
          <div class="row"><button class="btn primary" type="button" data-msg="read"${M.busy ? ' disabled' : ''}>${M.busy ? '<span class="spin"></span>읽는 중…' : '쪽지 쓰기'}</button>
            <button class="btn text" type="button" data-msg="pick">파일 고르기</button>
            <input type="file" id="msgFile" multiple hidden accept=".hwp,.hwpx,.pdf,.docx,.txt,.png,.jpg,.jpeg,.webp"><span class="muted" id="msgState" role="status">${esc(M.msg)}</span></div>
          ${aiNoteHTML('글은 명단·전화번호가 적힌 줄을 빼고 보내요. 스캔·사진은 가릴 수 없어 그림 그대로 AI로 가요. 보내는 사람은 보내지 않아요.')}</div>
        <h3>붙임</h3>${attachHTML(x)}${filesHTML()}
        <h3>칸</h3>${fieldsHTML(x.m)}
      </section>
      <section class="pc-card"><h3>쪽지</h3>
        <div class="seg" role="radiogroup" aria-label="쪽지 길이">${LENS.map(([k, l]) => `<button type="button" data-len="${k}" aria-pressed="${x.len === k}">${l}</button>`).join('')}</div>
        <div class="pc-out"><div class="pc-out-h"><label class="lab" for="msgBody">본문 <span class="muted">(첫 줄이 제목 · 이음 쪽지 창에 그대로 붙여 넣어요)</span></label></div>
          <textarea class="field" id="msgBody" rows="18">${esc(x.body)}</textarea></div>
        <div id="msgResync">${x.edited ? '<p class="muted pc-resync">본문을 고쳤어요 <button class="btn text tiny" type="button" data-msg="resync">칸으로 다시 맞추기</button></p>' : ''}</div>
        <div class="row"><button class="btn primary" type="button" data-msg="copyAll">복사</button></div>
        <div id="msgTrain">${trainHTML(x)}</div>
        <label class="yp-f"><span class="lab">보내는 사람(문의)</span><input class="field" id="msgSender" value="${esc(getSender())}" placeholder="예) 교무부 ○○○(내선 123)" autocomplete="off"></label>
        <p class="muted" style="margin:0">한 번 적어 두면 늘 끝에 붙어요.</p>
      </section>
    </div>
    <section class="pc-card"><h3>최근 쪽지</h3>${recentHTML()}</section></div>`;
  keepFiles(box, () => { box.innerHTML = html; }); // 파일 고르기 창이 열린 채 다시 그려도 고른 파일이 들어가게(core/keep-files.js)
  document.dispatchEvent(new CustomEvent('ssam:message-render', { detail: { box } }));
}
/* 연수 안내 쪽지 → 연수 현황판에 그 연수 넣기(연수 담당이 안내하고 이수증을 모을 때 — 스펙 2026-11-18-training-design §3) */
const trainHTML = x => (x.m && x.m.kind === 'training' && String(x.m.title || '').trim()
  ? `<p class="muted msg-train">연수 안내 쪽지예요. 이수증을 모으려면 <button class="btn text tiny" type="button" data-msg="train">연수 현황판에 넣기</button></p>` : '');
/* 본문·제목만 다시 넣기(본문 칸에 초점이 있어도 손으로 고치기 전이면 덮음 — 눌러 두기만 한 칸이 빈 채로 남지 않게) */
function refreshOut() {
  if (!box) return;
  const x = cur(), b = box.querySelector('#msgBody'), rs = box.querySelector('#msgResync'), at = box.querySelector('#msgAttach');
  if (b && (document.activeElement !== b || !x.edited)) b.value = x.body;
  if (rs) rs.innerHTML = x.edited ? '<p class="muted pc-resync">본문을 고쳤어요 <button class="btn text tiny" type="button" data-msg="resync">칸으로 다시 맞추기</button></p>' : '';
  if (at && !at.contains(document.activeElement)) at.outerHTML = attachHTML(x);
  const tr = box.querySelector('#msgTrain'); if (tr) tr.innerHTML = trainHTML(x);
}

/* AI 읽기 앞뒤(값이 바뀜): 쓰는 칸이 있으면 다시 그리지 않고 단추·칸 값·본문·최근 쪽지만 고침. 초점이 든 칸은 선생님이 고친 칸이면 덮지 않음(한글 입력이 끊기지 않게),
   눌러 두기만 한 칸은 AI 값으로 */
function live() {
  if (!box || box.hidden) return;
  const a = document.activeElement, rb = box.querySelector('[data-msg="read"]');
  if (!rb || !(a && box.contains(a) && a.matches('input, textarea, select'))) { render(); return; }
  const x = cur();
  rb.disabled = M.busy; rb.innerHTML = M.busy ? '<span class="spin"></span>읽는 중…' : '쪽지 쓰기';
  const st = box.querySelector('#msgState'); if (st) st.textContent = M.msg;
  const fs = box.querySelector('#msgFields');
  if (fs && !fs.contains(a)) fs.outerHTML = fieldsHTML(x.m);
  else if (fs) { const v = fieldVals(x.m), t = x.touched || []; fs.querySelectorAll('[data-mf]').forEach(el => { if (el !== a || !t.includes(el.dataset.mf === 'end' ? 'date' : el.dataset.mf)) el.value = v[el.dataset.mf] || ''; }); }
  box.querySelectorAll('[data-len]').forEach(b => b.setAttribute('aria-pressed', String(x.len === b.dataset.len)));
  const pa = box.querySelector('#msgPaste'); if (pa && pa !== a) pa.value = M.paste;
  const se = box.querySelector('#msgSender'); if (se && se !== a) se.value = getSender();
  const rc = box.querySelector('#msgRecent'); if (rc) rc.outerHTML = recentHTML();
  refreshOut();
}

/* ---------- 넣기·읽기 ---------- */
const setState = m => { M.msg = m; const el = box && box.querySelector('#msgState'); if (el) el.textContent = m; };
/* M.files[i]는 붙임 x.attach[i]의 파일. 파일이 없는(다시 연·새로 고친) 붙임과 이름이 같으면 그 자리에 넣고, 아니면 붙임을 더함 → { filled, added } */
function addFiles(files) {
  const r = placeFiles(cur().attach, k => !!M.files[k], files, baseName);
  for (const [i, f] of r.slots) M.files[i] = f;
  return r;
}
/* 파일 고르기·끌어 놓기: 붙임에 넣고 읽기. 쪽지를 쓴 파일·글이 화면에 없으면(새로 고친 뒤·[열기] 뒤) 읽지 않음 — 넣은 파일만 읽어 써 둔 쪽지를 덮지 않게(readsAfterAdd) */
function putFiles(fs) {
  const x = cur(), held = x.attach.every((a, k) => !!M.files[k]) && (x.attach.length > 0 || !!M.paste.trim());
  const r = addFiles(fs);
  render();
  if (readsAfterAdd(r, { filled: aiFilled(x.m, x.touched || []), held })) { readAll(); return; }
  toast(`붙임 파일 ${r.filled + r.added}개를 넣었어요. 이 파일로 칸을 다시 채우려면 [쪽지 쓰기]를 눌러 주세요.`, 6000);
}
/* 쓰던 쪽지를 바꿈([새 쪽지]·[열기]·[다시 안내]·공문 처리 [쪽지]): 읽던 쪽지는 다 읽으면 최근 쪽지에만 넣고, 새 쪽지는 바로 읽을 수 있게 */
let readTok = 0;
function switchDraft(next) { d = next; readTok++; M.busy = false; M.msg = ''; }
/* 넣은 파일·붙여 넣은 글을 읽어 AI 한 번 → 칸 → 쪽지. 바로 상태를 돌려주고(쌤 채팅이 맞는 말을 하게) 읽기는 이어서
   이미 쓴 쪽지에 다른 글·파일을 넣었으면 새 쪽지로 할지 먼저 물음(sure: 물었음, [다시 안내]는 사본이라 묻지 않음)
   → 'started' | 'busy'(읽는 중) | 'empty'(넣은 것이 없거나 명단·전화번호 줄을 빼니 남은 글이 없음) | 'no-ai' | 'ask' */
export function readAll({ sure = false } = {}) {
  if (M.busy) return 'busy';
  const x = cur(), paste = M.paste, files = M.files.filter(Boolean);
  if (!files.length && !paste.trim()) { toast('공문·계획 파일을 넣거나 글을 붙여 넣어 주세요.', 5000); return 'empty'; }
  if (!files.length && !cleanSheet(paste).text.trim()) { toast('명단·전화번호가 적힌 줄을 빼니 남은 글이 없어요. 안내할 내용을 붙여 넣어 주세요.', 6000); return 'empty'; }
  if (!ai.ready()) { toast('설정 › AI에서 키를 넣어 주세요', 5000); return 'no-ai'; }
  const s = src.get(x.id) || { text: '', files: [], names: [] };
  if (!sure && !x.again && aiFilled(x.m, x.touched || []) && !sameText(s.text, paste) && !files.some(f => s.files.includes(fileKey(f)) || s.names.includes(baseName(f.name)))) {
    askReread({ title: '다른 안내인가요?', note: `지금 열린 「${x.m.title || '제목 없는 쪽지'}」 쪽지는 이미 썼어요. 다른 안내이면 새 쪽지로 써 주세요(이 쪽지는 최근 쪽지에 그대로 있어요). 이 쪽지를 다시 쓰면 고치신 칸만 남고 나머지가 새 글로 바뀌어요.`,
      againLabel: '이 쪽지를 다시 쓰기', freshLabel: '새 쪽지로 쓰기',
      again: () => { if (cur() === x) readAll({ sure: true }); },
      fresh: () => {
        if (cur() !== x) return;
        // 이번에 넣은 파일만 새 쪽지의 붙임으로
        const n = blankDraft(), at = x.attach.map((a, i) => [a, M.files[i]]).filter(p => p[1]);
        n.attach = at.map(p => ({ ...p[0] })); switchDraft(n); M.files = at.map(p => p[1]); saveDraft(d); render(); readAll();
      } });
    return 'ask';
  }
  const tok = ++readTok;
  M.busy = true; M.msg = '읽는 중…'; live();
  readJob(x, tok, paste, files);
  return 'started';
}
let reading = null, readingTok = 0; // AI가 읽는 중인 쪽지와 그 읽기 번호(최근에서 그 쪽지를 다시 열면 이 쪽지를 「읽는 중」 그대로 엶 — 옛 사본을 열면 다 읽은 글이 화면에 오지 않고, 고치면 최근 쪽지가 옛 글로 덮임)
async function readJob(x, tok, paste, files) {
  const here = () => tok === readTok && cur() === x; // 읽는 동안 다른 쪽지로 옮기지 않았나
  reading = x; readingTok = tok;
  try {
    const texts = paste.trim() ? [paste] : [], images = [], bad = []; // bad: 읽지 못한 파일(말없이 빠지지 않게)
    let pages = 0; // 넣은 스캔·사진 쪽 수(넉 쪽까지만 보냄)
    for (const f of files) {
      let t = '', why = '', had = pages;
      if (!IMAGE.test(f.name || '')) { try { t = await readText(f); } catch (e) { why = (e && e.code) || 'READ_FAILED'; } }
      if (String(t).trim()) texts.push(t);
      else if (images.length >= 4) pages++;
      else if (SS().files && SS().files.toImages) { try { const p = await SS().files.toImages(f); pages += p.length; images.push(...p.slice(0, 4 - images.length)); } catch (e) {} }
      if (!String(t).trim() && pages === had) bad.push([`${f.name}(${why ? fileMessage(why) : '글이 없어요'})`, why]);
    }
    const c = cleanSheet(texts.join('\n\n'));
    if (!c.text && !images.length) throw { code: 'empty', bad: bad.map(b => b[0]) };
    if (here()) setState('AI가 쪽지 칸을 찾는 중…');
    const v = await ai.generateJSON(messagePrompt(c.text, { nImages: images.length }), { images, task: 'message', valid: o => !!o && typeof o === 'object' && !Array.isArray(o) });
    // 선생님이 고친 칸은 그대로, 본문을 손으로 고쳤으면 본문도 그대로([칸으로 다시 맞추기])
    const touched = x.touched || [];
    // 연도 없는 날: 오늘이 든 학년도(1·2월은 다음 해, 공문 처리와 같은 규칙). 설정의 계획 학년도는 1월부터 다음 해라 쓰지 않음
    x.m = keepFields(normMessage(v, { year: schoolYearOf(today()), today: today() }), x.m, touched);
    x.again = false; src.set(x.id, { text: paste, files: files.map(fileKey), names: [] });
    compose(false, x); persist(x);
    // 기다리는 동안 다른 쪽지로 옮겼으면 그 쪽지는 건드리지 않고, 쓴 쪽지는 최근 쪽지에 넣음(가정통신문과 같게)
    if (!here()) { if (hasContent(x) && !gone.has(x.id)) toast(`「${x.title}」 쪽지를 다 써서 최근 쪽지에 넣었어요.`, 5000); live(); return; }
    M.busy = false; M.msg = '';
    const kept = touched.length || x.edited ? ` · 고치신 ${[touched.length ? '칸' : '', x.edited ? '본문' : ''].filter(Boolean).join('·')}은 그대로 두었어요` : '';
    const cut = [c.lines ? `명단·전화번호가 적힌 줄 ${c.lines}곳은 뺐어요` : '', c.names ? `이름 ${c.names}개는 가렸어요` : ''].filter(Boolean).join(' · ');
    // 스캔·사진은 가릴 수 없어 그림 그대로 보냄(넣기 칸에도 알림)
    const img = images.length ? ` · 스캔·사진 ${images.length}쪽은 그림 그대로 AI로 보냈어요${pagesNote(pages, 4)}` : '';
    // 여러 파일을 넣어 글이 길면 뒤쪽은 읽지 않음 — 말없이 빠지지 않게
    const long = c.text.length > MAX_TEXT ? ` · 글이 길어 앞 ${MAX_TEXT.toLocaleString('ko-KR')}자까지만 읽었어요` : '';
    // 압축 파일·발표 자료처럼 붙임으로만 넣은 것(읽지 못하는 형식)은 알리지 않음
    const miss = bad.filter(b => b[1] !== 'UNSUPPORTED').map(b => b[0]), no = miss.length ? ` · 읽지 못한 파일: ${miss.join(', ')}` : '';
    if (no) toast(`쪽지를 썼어요${no}${cut ? ` · ${cut}(AI로 보내지 않았어요)` : ''}${img}${long}${kept}`, 9000);
    else if (cut) toast(`쪽지를 썼어요 · ${cut}(AI로 보내지 않았어요)${img}${long}${kept}`, 6000);
    else toast(`쪽지를 썼어요. 칸과 본문을 확인해 주세요${img}${long}${kept}`, img || long ? 6000 : 4000);
  } catch (e) {
    if (!here()) return;
    M.busy = false; M.msg = '';
    toast(e && e.code === 'empty' ? (e.bad && e.bad.length ? `읽지 못한 파일: ${e.bad.join(', ')}` : '글을 읽지 못했어요. 글을 붙여 넣어 주세요.') : e && e.code === 'bad_json' ? 'AI 답을 읽지 못했어요. 다시 눌러 주세요.' : ai.errorMessage(e && e.code, e), 6000);
  } finally { if (reading === x) reading = null; }
  live();
}
/* 떠 있는 버튼 등: 문서·소통 › 쪽지 작성으로 가서 새 쪽지로 넣고 바로 읽기(읽던 쪽지가 있어도 — 그 쪽지는 다 읽으면 최근 쪽지에) → readAll 상태 */
export async function putMessageFiles(files, { text = '' } = {}) {
  go('etc', 'message');
  const start = () => {
    switchDraft(blankDraft()); M.files = []; M.paste = String(text || ''); saveDraft(d);
    addFiles(files || []);
    render();
    return readAll();
  };
  // 넣기 칸에 아직 읽지 않은 글이 있으면(저장되지 않음) 비울지 먼저 물음
  if (!unread()) return start();
  render();
  leaveText(true, start);
  return 'ask';
}

/* ---------- 누르기·입력 ---------- */
// 넣기 칸에 아직 읽지 않은 글이 있나(읽는 중인 글은 아님)
const unread = () => { const x = cur(), s = src.get(x.id); return !!M.paste.trim() && reading !== x && !(s && sameText(s.text, M.paste)); };
const mine = e => box && box.contains(e.target) && !box.closest('[hidden]');
document.addEventListener('click', e => {
  if (!mine(e)) return;
  const x = cur();
  const ln = e.target.closest('[data-len]');
  if (ln) {
    if (ln.dataset.len === x.len) return;
    // 손으로 고친 본문은 묻고 다시 맞춤(취소하면 고친 본문·길이 그대로)
    const len = ln.dataset.len, relen = () => { x.len = len; compose(true); persist(); render(); };
    if (x.edited) ask({ title: `「${ln.textContent}」 쪽지로 다시 맞출까요?`, text: '손으로 고친 본문이 없어져요.', ok: '다시 맞추기', keep: '고친 본문 두기' }).then(y => { if (y && cur() === x) relen(); });
    else relen();
    return;
  }
  // [삭제]: 묻고 최근 쪽지에서 지움. 지금 쓰는 쪽지면 [새 쪽지]처럼 비움(남겨 두면 고칠 때 다시 목록에 들어가서). 붙임 파일은 그대로
  const del = e.target.closest('[data-msg-del]');
  if (del) {
    const r = listMessages().find(y => y.id === del.dataset.msgDel);
    if (r) ask({ title: `「${r.title || '제목 없는 쪽지'}」 쪽지를 지울까요?`, text: '지운 쪽지는 되돌릴 수 없어요.', ok: '지우기' }).then(y => {
      if (!y) return;
      gone.add(r.id); removeMessage(r.id);
      if (r.id === cur().id) { switchDraft(blankDraft()); M.files = []; M.paste = ''; clearDraft(); render(); return; }
      const rc = box.querySelector('#msgRecent'); if (rc) rc.outerHTML = recentHTML();
    });
    return;
  }
  const op = e.target.closest('[data-msg-open],[data-msg-again]');
  if (op) {
    const id = op.dataset.msgOpen || op.dataset.msgAgain, r = listMessages().find(y => y.id === id);
    if (!r) return;
    const again = !!op.dataset.msgAgain;
    // AI가 읽는 중인 쪽지를 다시 열면 그 쪽지를 「읽는 중」 그대로(읽기가 이 화면에 이어짐 — 두 번 읽지 않게, 다 읽으면 이 화면에)
    if (!again && reading && reading.id === r.id) { if (reading !== x) { d = reading; readTok = readingTok; M.busy = true; M.msg = '읽는 중…'; M.files = []; saveDraft(d); } render(); return; }
    leaveText(unread(), () => {
    M.files = []; M.paste = ''; // 넣기 칸의 글은 앞 쪽지 것(다시 읽을 때 연 쪽지를 그 글로 덮지 않게)
    switchDraft({ id: again ? newMessageId() : r.id, m: r.m, len: r.len, attach: r.attach.map(a => ({ ...a })), edited: false, body: '', title: '', again: again || r.again, touched: [...(r.touched || [])] });
    if (!again && r.edited && r.body) { d.body = r.body; d.title = r.title; d.edited = true; } else compose(true);
    opened(d); persist(); render();
    });
    return;
  }
  const b = e.target.closest('[data-msg]');
  if (!b) return;
  const a = b.dataset.msg;
  if (a === 'pick') box.querySelector('#msgFile').click();
  else if (a === 'read') readAll();
  else if (a === 'new') { switchDraft(blankDraft()); M.files = []; M.paste = ''; clearDraft(); render(); }
  else if (a === 'resync') { compose(true); persist(); render(); }
  else if (a === 'train') { const x = cur(); import('../training/training.js').then(t => t.addCourseFrom({ title: x.m.title, due: (x.m.apply || {}).due || '', from: `message:${x.id}` })); }
  else if (a === 'copyFiles' && T()) copyFiles();
  else if (a === 'copyPath' && T()) copyPath();
  else if (a === 'openDir' && T()) openDir();
  else if (a === 'copyAll') copyText(x.body).then(ok => toast(ok ? '복사했어요. 이음 쪽지 창에 붙여 넣으세요' : '복사하지 못했어요'));
});
document.addEventListener('change', e => {
  if (!mine(e)) return;
  const el = e.target, x = cur();
  if (el.id === 'msgFile') { const fs = [...el.files]; el.value = ''; if (fs.length) putFiles(fs); return; }
  if (el.dataset.att != null) {
    const i = +el.dataset.att, at = x.attach[i];
    if (!at) return;
    at.on = el.checked; compose(); persist(); refreshOut();
    // 체크를 바꾸면 끌기 「⠿」도 바뀌게 목록을 다시 그리고 그 체크 칸에 초점을 돌려 둠
    const list = box.querySelector('#msgAttach');
    if (list && list.contains(document.activeElement)) { list.outerHTML = attachHTML(x); const c = box.querySelector(`[data-att="${i}"]`); if (c) c.focus(); }
  }
});
document.addEventListener('input', e => {
  if (!mine(e)) return;
  const el = e.target, x = cur();
  if (el.dataset.mf) {
    const k = el.dataset.mf, v = el.value, m = x.m;
    if (k === 'date' || k === 'end' || k === 'time') {
      m.when = m.when && m.when.length ? m.when : [{ date: '', end: '', time: '', note: '' }];
      // 시작 날짜를 옮기면 며칠짜리 일정의 끝도 같은 날 수만큼(끝 날짜 칸도 맞춤)
      m.when[0] = k === 'date' ? moveStart(m.when[0], v) : { ...m.when[0], [k]: v };
      const en = box.querySelector('[data-mf="end"]');
      if (k === 'date' && en) en.value = m.when[0].end || '';
    }
    else if (k === 'due' || k === 'how') m.apply = { ...(m.apply || {}), [k]: v, ...(k === 'due' ? { dueNote: '' } : {}) };
    else m[k] = v;
    x.touched = [...new Set([...(x.touched || []), k === 'end' ? 'date' : k])]; // 끝 날짜는 날짜와 같이 남김
    compose(); persist(); refreshOut(); return;
  }
  if (el.dataset.attName != null) { const at = x.attach[+el.dataset.attName]; if (at) { at.name = el.value; compose(); persist(); refreshOut(); } return; }
  if (el.id === 'msgSender') { setSender(el.value); compose(); persist(); refreshOut(); return; }
  if (el.id === 'msgPaste') { M.paste = el.value; return; }
  if (el.id === 'msgBody') { x.body = el.value; x.edited = true; persist(); refreshOut(); }
});
/* 「⠿」: 마우스를 누르는 순간 끌기 시작(앱이 탐색기처럼 끎). 「⠿」에 마우스를 올리면 미리 저장해 둠(누를 때 바로 끌게) */
document.addEventListener('mousedown', e => {
  const h = mine(e) && T() && e.button === 0 && e.target.closest('[data-msg-drag]');
  if (!h) return;
  e.preventDefault();
  dragOut(h.dataset.msgDrag);
});
document.addEventListener('mouseup', () => { held = false; });
// 스치기만 하면 저장하지 않음: 「⠿」 위에 0.3초 머물 때만 미리 저장(다운로드 폴더에 쓸데없는 폴더가 생기지 않게)
let hoverT = null;
document.addEventListener('mouseover', e => {
  if (!(mine(e) && T() && e.target.closest('[data-msg-drag]')) || hoverT) return;
  hoverT = setTimeout(() => { hoverT = null; saveAttachments({ quiet: true }); }, 300);
});
document.addEventListener('mouseout', e => {
  const h = e.target.closest && e.target.closest('[data-msg-drag]');
  if (h && hoverT && !(e.relatedTarget && h.contains(e.relatedTarget))) { clearTimeout(hoverT); hoverT = null; }
});
// 넣기 칸 안에서 글을 끌어 옮기거나 칸 위에 글을 놓는 것은 브라우저가 하던 대로(놓은 자리에 들어감)
const textDrop = e => e.target.id === 'msgPaste' && !(e.dataTransfer && [...e.dataTransfer.types].includes('Files'));
document.addEventListener('dragover', e => { const z = box && e.target.closest && e.target.closest('[data-msg-drop]'); if (z && box.contains(z) && !textDrop(e)) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-msg-drop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => {
  const z = box && e.target.closest && e.target.closest('[data-msg-drop]');
  if (!z || !box.contains(z) || textDrop(e)) return;
  e.preventDefault(); z.classList.remove('over');
  const fs = [...((e.dataTransfer && e.dataTransfer.files) || [])];
  // 방금 이 화면에서 끌어 낸 붙임을 도로 놓았으면 넣지 않음(한 번만 거름 — 다시 놓으면 넣음)
  if (M.dragOut && Date.now() - M.dragOut < 60000 && fs.length && saved && fs.every(f => saved.paths.some(p => p.split(/[\\/]/).pop() === f.name))) { M.dragOut = 0; return; }
  if (fs.length) putFiles(fs);
  // 써 둔 글은 두고 끝에 더함(회의록과 같게)
  else { const t = e.dataTransfer && e.dataTransfer.getData('text/plain'); if (t) { M.paste = [M.paste.trim(), t.trim()].filter(Boolean).join('\n\n'); const p = box.querySelector('#msgPaste'); if (p) p.value = M.paste; } }
});

onEnter('etc', (tab, section) => {
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'msg-box'; section.prepend(box); }
  // 기타의 다른 탭(가정통신문·공문 처리)이면 숨김
  box.hidden = tab !== 'message';
  if (!box.hidden) render();
});
export const kindLabel = k => KINDS[k] || KINDS.etc;
