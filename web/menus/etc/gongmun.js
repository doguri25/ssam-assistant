/* 문서·소통 › 공문 처리 (스펙 2026-11-04 5장): 공문(파일·글)을 넣으면 AI가 제출 기한·할 일을 뽑고, 기한 차례 목록에서 할 일을 체크.
   [쪽지][가정통신문][품의][결과 보고]로 그 공문을 들고 넘어감. 기한은 학사일정(달력)·오늘 수업 띠에도.
   원본 파일은 저장하지 않음(명단·전화번호 줄을 뺀 글만, gongmun-model.js) */
import { ask } from '../../core/ask.js';
import { ico } from '../../core/icons.js';
import { onEnter } from '../../core/shell.js';
import { introHTML, aiNoteHTML } from '../../core/ui-parts.js';
import * as ai from '../../core/ai.js';
import { toast } from '../../core/ui.js';
import { longNote } from '../../core/text-limit.js';
import { readText, fileMessage } from '../../core/files.js';
import { aiRowHTML } from '../../core/ai-roles.js';
import { keepFiles } from '../../core/keep-files.js';
import { schoolYearOf } from '../../core/calendar.js';
import { registerInbox } from '../../core/inbox.js';
import { cleanSheet } from '../evaluate/activity/activity-read.js';
import { KINDS, MAX_TEXT, gongmunPrompt, normGongmun, dday, ddayText, validDue, firstTitle } from './gongmun-ai.js';
import { listDocs, putDoc, removeDoc, getDoc, newDocId, MAX_DOCS, MAX_TASKS } from './gongmun-model.js';
import { putMessageFiles } from './message.js';
import { putLetterSources } from './letter.js';
import { putReportSources } from '../plan/report.js';
import { putPurchaseText } from '../purchase/purchase.js';
import { trainingLike, listMine, getBoard } from '../training/training-model.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
const dot = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${+m[1]}. ${+m[2]}. ${+m[3]}.` : ''; };
/* 화면에만: reading(AI로 읽는 문서 id), adding, showDone, paste(붙여 넣기 칸 글), tadd(공문마다 쓰던 할 일 칸 글) */
const S = { reading: new Set(), adding: 0, showDone: false, files: new Map(), paste: '', tadd: {} }; // files: 이번에 넣은 원본 파일(쪽지 붙임용, 저장 안 함)
let box = null;

/* ---------- 넣기 → AI ---------- */
async function readDoc(id) {
  const d0 = getDoc(id);
  if (!d0 || !d0.text.trim() || S.reading.has(id)) return; // 읽는 중이면 AI를 또 부르지 않음
  if (!ai.ready()) { toast('AI 키가 없어 제목·글만 넣었어요. 기한·할 일은 직접 적어 주세요(설정 › AI).', 6000); return; }
  S.reading.add(id); refresh();
  try {
    const v = await ai.generateJSON(gongmunPrompt({ name: d0.name, text: d0.text, today: today(), year: schoolYearOf(today()) }),
      { task: 'gongmun', valid: o => !!o && typeof o === 'object' && !Array.isArray(o) });
    const n = normGongmun(v, { year: schoolYearOf(today()), today: today() }), d = getDoc(id);
    // 읽는 동안 선생님이 고친 기한·할 일은 그대로
    if (d) putDoc({ ...d, ...n, title: n.title || d.title, due: d.touched && d.due ? d.due : n.due || d.due,
      tasks: d.touched && d.tasks.length ? d.tasks : n.tasks.length ? n.tasks : d.tasks, read: true });
  } catch (e) {
    toast(e && e.code === 'bad_json' ? 'AI 답을 읽지 못했어요. [AI로 읽기]를 눌러 주세요.' : ai.errorMessage(e && e.code, e), 6000);
  }
  S.reading.delete(id); refresh();
}
/* name이 없으면(붙여 넣은 글) 명단·전화번호 줄을 뺀 글의 첫 줄(제목은 firstTitle — 글 줄은 확장자를 빼지 않음) */
function addText(name, text) {
  const cl = cleanSheet(text);
  const nm = name || (cl.text.split('\n').map(s => s.trim()).find(Boolean) || '붙여 넣은 공문').slice(0, 60);
  if (listDocs().length >= MAX_DOCS) toast(`공문이 ${MAX_DOCS}개를 넘어 가장 오래된 것이 목록에서 빠져요. 다 한 공문은 지워 주세요.`, 7000);
  const d = { id: newDocId(), name: nm, title: firstTitle(name, nm), text: cl.text, tasks: [], kinds: [], at: Date.now() };
  putDoc(d);
  return { id: d.id, cut: cl.cut || 0, long: longNote(cl.text, MAX_TEXT, { what: name ? `「${nm}」 글이` : '글이', did: '넣었어요. 뒤쪽에 적힌 기한·할 일은 직접 확인해 주세요' }) };
}
/* 넣은 뒤 알림: 뺀 줄 · 길어서 잘린 글(앞 MAX_TEXT자만 저장하고 AI로 읽음) */
function tellAdded({ cut, long }) {
  const say = `${cut ? ` · 명단·전화번호가 적힌 줄 ${cut}곳은 빼고 넣었어요(AI로 보내지 않아요)` : ''}${long}`.replace(/^ · /, '');
  if (say) toast(say, long ? 8000 : 5000);
}
export async function addFiles(files) {
  S.adding++; refresh();
  const ids = [], fails = [];
  let cut = 0;
  let scans = 0, long = '';
  for (const f of files) {
    try { const r = addText(f.name, await readText(f)); ids.push(r.id); cut += r.cut; long = long || r.long; S.files.set(r.id, f); }
    catch (e) {
      // 글을 읽지 못한 스캔·사진 공문도 넣음(기한·할 일은 직접, [쪽지]는 이 파일을 붙임으로)
      if (!(e && e.code === 'PDF_PASSWORD') && (/\.(pdf|png|jpe?g|webp|bmp|gif|heic)$/i.test(f.name || '') || /^image\//.test(f.type || ''))) { const r = addText(f.name, ''); S.files.set(r.id, f); scans++; }
      else fails.push(`${f.name}(${fileMessage(e && e.code)})`);
    }
  }
  S.adding--; refresh();
  if (fails.length) toast(`읽지 못한 파일: ${fails.join(', ')}${long}`, long ? 9000 : 7000);
  else if (scans) toast(`글을 읽지 못한 스캔·사진 공문 ${scans}개를 넣었어요. 기한·할 일은 직접 적어 주세요. [쪽지]는 이 파일을 붙임으로 넣고, 그림 그대로 AI로 읽어 쪽지를 써요(이름·전화번호를 가리지 못해요).${long}`, 9000);
  else tellAdded({ cut, long });
  for (const id of ids) await readDoc(id);
}
/* 떠 있는 버튼: 안내·공문 파일 → 문서·소통 › 공문 처리 */
export async function putGongmunFiles(files) {
  const { go } = await import('../../core/shell.js');
  go('etc', 'gongmun');
  await addFiles(files || []);
}

/* 「쌤」 채팅: 공문 글 → 문서·소통 › 공문 처리에 넣고 AI로 기한·할 일 뽑기(붙여 넣기 [넣기]와 같게). 뽑기는 기다리지 않고 상태를 돌려줌
   → 'started' | 'no-ai'(글만 넣음) | 'empty'(명단·전화번호 줄을 빼니 남은 글이 없어 넣지 않음) */
export async function putGongmunText(text) {
  const { go } = await import('../../core/shell.js');
  go('etc', 'gongmun');
  if (!/[가-힣a-zA-Z0-9]/.test(cleanSheet(String(text || '')).text.replace(/○○○/g, ''))) { render(); return 'empty'; }
  const r = addText(null, text);
  tellAdded(r);
  render();
  const ready = ai.ready();
  readDoc(r.id);
  return ready ? 'started' : 'no-ai';
}

/* ---------- 넘기기 ---------- */
const docTitle = d => d.title || d.name || '공문';
function handOff(d, k) {
  const text = d.text, f = S.files.get(d.id);
  if (k === 'message' && f) { putMessageFiles([f]); return; } // 원본 파일이 있으면 붙임으로
  if (!text.trim()) { toast('글을 읽지 못한 공문이라 넘길 글이 없어요. 공문 글을 붙여 넣어 다시 넣어 주세요.', 6000); return; }
  if (k === 'message') putMessageFiles([], { text });
  else if (k === 'letter') putLetterSources({ sources: [{ name: docTitle(d), text }] });
  else if (k === 'report') putReportSources({ sources: [{ kind: 'official', name: docTitle(d), text }] });
  else if (k === 'purchase') putPurchaseText([docTitle(d), d.summary, '', text.slice(0, 8000)].filter((x, i) => x || i === 2).join('\n'));
}

/* ---------- 그리기 ---------- */
const badge = n => (n == null ? '<span class="gm-dd none">기한 없음</span>' : `<span class="gm-dd ${n < 0 ? 'over' : n <= 1 ? 'hot' : n <= 3 ? 'warm' : ''}">${ddayText(n)}</span>`);
function docHTML(d, t) {
  const reading = S.reading.has(d.id), n = dday(d.due, t);
  const meta = [d.from, d.no, d.date ? dot(d.date) : ''].filter(Boolean).map(esc).join(' · ');
  return `<li class="gm-doc${d.done ? ' done' : ''}" data-gm-id="${esc(d.id)}">
    <div class="gm-top">${d.done ? '<span class="gm-dd none">다 했어요</span>' : badge(n)}<b class="gm-title">${esc(docTitle(d))}</b>
      ${reading ? '<span class="muted"><span class="spin"></span>AI가 읽는 중…</span>' : ''}</div>
    ${meta ? `<p class="muted gm-meta">${meta}</p>` : ''}
    ${d.summary ? `<p class="gm-sum">${esc(d.summary)}</p>` : ''}
    <div class="row gm-due"><label class="yp-f"><span class="lab">제출 기한${d.dueNote ? ` <span class="muted">(${esc(d.dueNote)})</span>` : ''}</span><input class="field" type="date" data-gm-due value="${esc(d.due)}"></label></div>
    <ul class="gm-tasks">${d.tasks.map((x, i) => `<li class="${x.done ? 'done' : ''}"><label><input type="checkbox" data-gm-task="${i}"${x.done ? ' checked' : ''}><span>${esc(x.text)}</span></label>
      ${x.due ? `<span class="muted">${esc(ddayText(dday(x.due, t)))}</span>` : ''}<button class="icon-btn tiny" type="button" data-gm-tdel="${i}" aria-label="할 일 빼기">${ico('x')}</button></li>`).join('')}</ul>
    <div class="row gm-add"><input class="field" data-gm-tadd value="${esc(S.tadd[d.id] || '')}" placeholder="할 일 더하기(Enter)" aria-label="할 일 더하기" autocomplete="off"></div>
    ${d.done ? '' : trainHTML(d)}<div class="row gm-go">${KINDS.map(([k, l]) => `<button class="btn${d.kinds.includes(k) ? ' primary' : ''}" type="button" data-gm-go="${k}">${l}</button>`).join('')}
      <span class="grow"></span>${d.read || reading || !d.text.trim() ? '' : '<button class="btn text" type="button" data-gm-read>AI로 읽기</button>'}
      <button class="btn text" type="button" data-gm-done>${d.done ? '다시 열기' : '다 했어요'}</button><button class="btn text" type="button" data-gm-del>지우기</button></div></li>`;
}
/* 연수 공문(이수·수료 말이 있는 연수·교육 공문) → 연수 메뉴로 넣기(스펙 2026-11-18-training-design §3) */
function trainHTML(d) {
  if (!trainingLike(d)) return '';
  const k = `gongmun:${d.id}`, inMine = listMine().some(x => x.from === k), inBoard = getBoard().courses.some(c => c.from === k);
  return `<div class="row gm-train"><span class="muted">연수 공문이에요</span>
    <button class="btn tonal tiny" type="button" data-gm-train="mine">${inMine ? '내 필수연수에서 보기' : '내 필수연수에 넣기'}</button>
    <button class="btn text tiny" type="button" data-gm-train="board">${inBoard ? '연수 현황판에서 보기' : '연수 현황판에 넣기'}</button></div>`;
}
const pickHTML = () => (S.adding ? '<span class="spin"></span>읽는 중…' : '파일 고르기');
function listHTML() {
  const all = listDocs(), open = all.filter(d => !d.done), done = all.filter(d => d.done), t = today();
  return `<h3>할 공문 <span class="muted">${open.length}개</span></h3>
      ${open.length ? `<ul class="gm-list">${open.map(d => docHTML(d, t)).join('')}</ul>` : '<p class="muted" style="margin:0">넣은 공문이 없어요.</p>'}
      ${done.length ? `<details class="gm-done-box"${S.showDone ? ' open' : ''}><summary>다 한 공문 ${done.length}개</summary><ul class="gm-list">${done.map(d => docHTML(d, t)).join('')}</ul></details>` : ''}`;
}
export function render() {
  if (!box || box.hidden) return;
  const html = `<div class="m-page gm-page">
    <div class="m-head m-head-row"><div><h2>공문 처리</h2>${introHTML('gongmun', '공문을 넣으면 제출 기한과 할 일을 뽑아 기한 차례로 보여 줘요.')}</div>
      <div class="m-head-act">${aiRowHTML('gongmun')}</div></div>
    <section class="pc-card"><div class="msg-drop" data-gm-drop><p class="muted" style="margin:0">공문 파일(한글·PDF·워드·글)을 끌어 놓아도 돼요. 파일마다 하나씩 넣어요.</p>
        <div class="row"><button class="btn" type="button" data-gm="pick">${pickHTML()}</button><input type="file" id="gmFile" multiple hidden accept=".hwp,.hwpx,.pdf,.docx,.txt"></div></div>
      <label class="yp-f"><span class="lab">또는 공문 글 붙여 넣기</span><textarea class="field" id="gmPaste" rows="3" placeholder="공문 본문을 붙여 넣고 [넣기]">${esc(S.paste)}</textarea></label>
      <div class="row"><button class="btn primary" type="button" data-gm="paste">넣기</button></div>
      ${aiNoteHTML('공문 글을 보내요. 명단·전화번호가 적힌 줄은 빼고 보내요. 원본 파일은 저장하지 않아요.')}</section>
    <section class="pc-card" id="gmLists">${listHTML()}</section></div>`;
  keepFiles(box, () => { box.innerHTML = html; }); // 파일 고르기 창이 열린 채 다시 그려도 고른 파일이 들어가게(core/keep-files.js)
}
/* AI 읽기·파일 넣기 앞뒤·칸을 떠날 때: 넣기 칸은 두고 단추와 목록만 고침. 공문의 글 칸(할 일·기한)에 초점이 있으면 그 공문은 두고 다른 공문만 고치고,
   그 칸을 떠날 때 차례를 맞춤(쓰던 글·한글 조합이 끊기지 않게). 단추·체크에 든 초점은 다시 그림([AI로 읽기]를 누르면 읽는 중 표시)
   — 누르는 중이면 뗀 뒤(click·change 뒤)에, 그 단추·체크에 초점을 다시 둠 */
function refresh() {
  if (!box || box.hidden) return;
  if (pressing()) { later(); return; }
  S.pending = false;
  const pk = box.querySelector('[data-gm="pick"]'), el = box.querySelector('#gmLists');
  if (!pk || !el) { render(); return; }
  pk.innerHTML = pickHTML();
  const a = document.activeElement, li = a && el.contains(a) && a.matches('input:not([type=checkbox]), textarea, select') ? a.closest('[data-gm-id]') : null;
  if (!li) {
    // 같은 공문의 같은 단추·체크로 초점을 돌림(Tab으로 옮겨 다니던 자리), 막 연 「다 한 공문」은 연 채(toggle 알림보다 먼저 그릴 때)
    const c = a && el.contains(a) && a.closest('[data-gm-id]'), k = c && [...a.attributes].find(x => x.name.startsWith('data-gm-'));
    const db = el.querySelector('.gm-done-box');
    if (db) S.showDone = db.open;
    S.listDirty = false; el.innerHTML = listHTML();
    const b = k && el.querySelector(`[data-gm-id="${CSS.escape(c.dataset.gmId)}"] [${k.name}="${CSS.escape(k.value)}"]`);
    // 초점만 돌리고 화면은 옮기지 않음(다른 공문을 보는 동안 AI 읽기·파일 넣기가 끝나도 예전에 누른 체크로 튀지 않게)
    if (b) b.focus({ preventScroll: true });
    return;
  }
  const t = today(), shown = new Set();
  el.querySelectorAll('[data-gm-id]').forEach(x => {
    shown.add(x.dataset.gmId);
    if (x === li) return;
    const d = getDoc(x.dataset.gmId);
    if (d) x.outerHTML = docHTML(d, t); else x.remove();
  });
  // 새로 넣은 공문은 할 공문 목록 끝에(차례는 칸을 떠날 때)
  const ul = el.querySelector(':scope > .gm-list'), n = box.querySelector('#gmLists > h3 .muted'), open = listDocs().filter(d => !d.done);
  if (ul) for (const d of open) if (!shown.has(d.id)) ul.insertAdjacentHTML('beforeend', docHTML(d, t));
  if (n) n.textContent = `${open.length}개`;
  S.listDirty = true;
}

/* ---------- 누르기·입력 ---------- */
const mine = e => box && !box.hidden && box.contains(e.target);
/* 누르는 동안(누름부터 뗀 뒤 click·change까지)은 다시 그리지 않고 뗀 뒤에 그림: 누른 단추·체크·할 일 글·「다 한 공문」이 click 전에 사라지지 않게.
   글 칸을 누를 때는 미루지 않음. 떼기를 놓쳐도 2초 뒤에는 그림(단원평가 unit.js와 같은 방식) */
const TYPING = 'textarea, select, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=file])';
let pressAt = 0;
const pressing = () => Date.now() - pressAt < 2000;
function later() { S.pending = true; clearTimeout(S.pendT); S.pendT = setTimeout(() => { if (S.pending) refresh(); }, 2100); }
document.addEventListener('pointerdown', e => { if (mine(e) && !(e.target.closest && e.target.closest(TYPING))) pressAt = Date.now(); }, true);
const release = () => {
  const at = pressAt;
  if (!at) return;
  setTimeout(() => { if (pressAt === at) pressAt = 0; if (S.pending) refresh(); }, 0);
};
document.addEventListener('pointerup', release, true);
document.addEventListener('pointercancel', release, true);
const docOf = el => { const li = el.closest('[data-gm-id]'); return li ? getDoc(li.dataset.gmId) : null; };
document.addEventListener('click', e => {
  if (!mine(e)) return;
  const d = docOf(e.target);
  const g = e.target.closest('[data-gm-go]');
  if (g && d) { handOff(d, g.dataset.gmGo); return; }
  const tr = e.target.closest('[data-gm-train]');
  if (tr && d) { import('../training/training.js').then(m => m.addFromGongmun(d, tr.dataset.gmTrain)); return; }
  if (e.target.closest('[data-gm-read]') && d) { readDoc(d.id); return; }
  if (e.target.closest('[data-gm-done]') && d) { putDoc({ ...d, done: !d.done }); render(); return; }
  if (e.target.closest('[data-gm-del]') && d) { ask({ title: `「${docTitle(d)}」 공문을 지울까요?`, text: '기한과 할 일도 「오늘」 화면·달력에서 빠져요.', ok: '지우기' }).then(y => { if (y) { removeDoc(d.id); S.files.delete(d.id); render(); } }); return; }
  const td = e.target.closest('[data-gm-tdel]');
  if (td && d) { d.tasks.splice(+td.dataset.gmTdel, 1); d.touched = true; putDoc(d); render(); return; }
  const b = e.target.closest('[data-gm]');
  if (!b) return;
  if (b.dataset.gm === 'pick') box.querySelector('#gmFile').click();
  else if (b.dataset.gm === 'paste') {
    const ta = box.querySelector('#gmPaste'), t = ta.value;
    if (!t.trim()) { toast('공문 글을 붙여 넣어 주세요.'); return; }
    const r = addText(null, t); ta.value = ''; S.paste = '';
    tellAdded(r);
    render(); readDoc(r.id);
  }
});
document.addEventListener('change', e => {
  if (!mine(e)) return;
  const el = e.target, d = docOf(el);
  if (el.id === 'gmFile') { const fs = [...el.files]; el.value = ''; if (fs.length) addFiles(fs); return; }
  if (el.dataset.gmTask != null && d) { const x = d.tasks[+el.dataset.gmTask]; if (x) { x.done = el.checked; d.touched = true; putDoc(d); el.closest('li').classList.toggle('done', el.checked); } return; }
  // 기한: 맞는 날(2000~2100년)이거나 비웠을 때만 저장. 키보드로 고치는 중에는 다시 그리지 않고 칸을 떠날 때 차례를 맞춤
  if (el.dataset.gmDue != null && d) {
    if (el.value && !validDue(el.value)) return;
    putDoc({ ...d, due: el.value, touched: true });
    if (document.activeElement === el) S.dueDirty = true; else render();
  }
});
document.addEventListener('focusout', e => {
  if (!mine(e)) return;
  const due = e.target.dataset && e.target.dataset.gmDue != null && S.dueDirty;
  if (!due && !S.listDirty) return;
  S.dueDirty = false;
  setTimeout(refresh, 0);
});
// 붙여 넣기 칸·할 일 칸 글은 다시 그려도 남게
document.addEventListener('input', e => {
  if (!mine(e)) return;
  const el = e.target;
  if (el.id === 'gmPaste') S.paste = el.value;
  else if (el.dataset.gmTadd != null) { const li = el.closest('[data-gm-id]'); if (li) S.tadd[li.dataset.gmId] = el.value; }
});
document.addEventListener('keydown', e => {
  if (!mine(e) || e.key !== 'Enter' || e.isComposing) return;
  const el = e.target, d = docOf(el);
  if (el.dataset.gmTadd == null || !d || !el.value.trim()) return;
  e.preventDefault();
  // 넘치면 저장할 때 빠지므로 더하지 않고 친 글은 칸에 둠
  if (d.tasks.length >= MAX_TASKS) { toast(`할 일은 ${MAX_TASKS}개까지 넣을 수 있어요. 다 한 할 일을 빼고 더해 주세요.`, 6000); return; }
  d.tasks.push({ text: el.value.trim().slice(0, 120), due: '', done: false }); d.touched = true; putDoc(d); delete S.tadd[d.id]; render();
});
document.addEventListener('toggle', e => { if (box && e.target.classList && e.target.classList.contains('gm-done-box')) S.showDone = e.target.open; }, true);
document.addEventListener('dragover', e => { const z = box && e.target.closest && e.target.closest('[data-gm-drop]'); if (z && box.contains(z)) { e.preventDefault(); z.classList.add('over'); } });
document.addEventListener('dragleave', e => { const z = e.target.closest && e.target.closest('[data-gm-drop]'); if (z) z.classList.remove('over'); });
document.addEventListener('drop', e => {
  const z = box && e.target.closest && e.target.closest('[data-gm-drop]');
  if (!z || !box.contains(z)) return;
  e.preventDefault(); z.classList.remove('over');
  const fs = [...((e.dataTransfer && e.dataTransfer.files) || [])];
  if (fs.length) addFiles(fs);
});

/* 떠 있는 버튼: 연수·회의·행사 안내 공문·계획 → 문서·소통 › 공문 처리(쪽지 등은 그 뒤 버튼으로) */
registerInbox('notice', {
  act: files => `문서·소통 › 공문 처리에 넣고 기한·할 일 뽑기${files.length > 1 ? `(파일 ${files.length}개)` : ''}`,
  async run(files) { await putGongmunFiles(files); return ''; }
});

onEnter('etc', (tab, section) => {
  if (!box || !section.contains(box)) { box = document.createElement('div'); box.className = 'gm-box'; section.append(box); }
  box.hidden = tab !== 'gongmun';
  if (!box.hidden) render();
});
