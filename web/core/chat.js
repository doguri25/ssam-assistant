/* 「쌤」 채팅 창 (스펙 2026-11-06 D·E·F): 오른쪽 아래 「쌤」 버튼을 누르면 열리고(닫기·Esc), Windows 바탕화면 「쌤」 버튼을 눌러도 열림.
   글 → 할 일(chat-route.js routeText) → 분명하면 AI 없이 그 메뉴로 가서 칸을 채우고 바로 시작.
   분명하지 않거나 묻는 글이면 쌤비서 도우미(chat-assist.js): 선생님 AI(notes)에 쌤비서 안내·최근 대화·앱 상태(모두 이름·전화번호 가림)를 주고
   답(reply)을 보이고, 해 달라는 일(actions, 2개까지)은 규칙과 같은 손잡이(run)로 함. 답을 쓰는 동안 「…」와 [멈추기].
   AI가 없거나 답하지 못하면 안내(chat-knowledge.js)에서 찾아 답하고, 애매하면 후보 버튼.
   열면 맨 위 「오늘 할 일」(briefing.js·brief-data.js, AI 없이 — 「오늘」 화면과 같은 줄, 맨 위 [오늘 화면 열기]). 「3번 …」은 평가 › 행동특성 그 번호 메모 끝에 한 줄([되돌리기]).
   파일은 버튼·창에 끌어 놓거나 📎로 — 받는 곳(inbox.js) 흐름 그대로. 기록은 최근 30개(ssam:chat, 학년도와 상관없음, 이름·전화번호는 가려서, 파일 이름은 남기지 않음).
   메뉴에 넘기는 글은 줄바꿈을 살리고 전화번호·전자 우편·사람 이름만 그 자리에서 가림(handoffText, 그 메뉴가 개인정보 규칙으로 다시 거름).
   회의록만 가리기 전 글(회의록 탭이 가려 보내고 돌아온 글에 이름을 되돌림 — 기록에는 가린 글).
   메뉴가 돌려준 상태('started'·'no-ai'·'busy'·'empty' …)대로 말함 — 시작하지 않았으면 「쓰고 있어요」라고 하지 않음.
   저장·결재·상신은 언제나 선생님이 직접 */
import { ico } from './icons.js';
import { get, set, remove } from './store.js';
import { go, MENUS } from './shell.js';
import * as ai from './ai.js';
import { maskContacts } from './privacy.js';
import { weekday } from './calendar.js';
import { routeText, payloadFor, isSure, INTENT_IDS, intentLabel, LANGS, langLabel, parseMemo, memoAsk, memoSplit, maskMemo, memoLine, appendMemo, nosText, safeText, handoffText, policyAsk, TOKTOK_NOTE, WRITE_IDS, MEMO_END, splitJobs } from './chat-route.js';
import { assistPrompt, parseAssist, replyHTML, mentionedNos, planActions, offlineWay } from './chat-assist.js';
import { offlineAnswer } from './chat-knowledge.js';
import { dataQuestion, answerFor, monthShift } from './chat-data.js';
import { screenQuestion, screenAnswer, readScreen } from './chat-screen.js';
import { briefing, EMPTY } from './briefing.js';
import { gather, goRoute } from './brief-data.js';

const KEY = 'chat', FLAG = 'chat:open', MAX = 30;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SS = () => window.SSAM || {};
const pad2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const DAY = '일월화수목금토';
const hasFiles = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
const newId = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

let deps = { receive: () => {}, pickFiles: () => {} };
let panel = null, logEl = null, ta = null, brief = null; // brief: 오늘 할 일 줄(처음 세기 전에는 null)
const mem = new Map(); // 메시지 id → { text(메뉴에 넘길 글, 전화번호·이름만 가림), raw(가리기 전 글 — 회의록에만 넘김), shown(이 창에만 보일 글), undo(관찰 메모 되돌리기) } — 이 창에만(저장하지 않음)
let temp = []; // 저장하지 않는 메시지(기다리는 중·메모 보기)
let pending = null; // 도우미 답을 기다리는 중 { ctl(AbortController), user(멈추기를 누름) }

/* ---------- 기록 ---------- */
const norm = m => m && typeof m === 'object' && typeof m.text === 'string' && (m.who === 'me' || m.who === 'bot');
export const history = () => { const v = get(KEY, []); return (Array.isArray(v) ? v : []).filter(norm).slice(-MAX); };
// 차례: 같은 때에 넣어도(시계가 멈춘 시험 등) 넣은 차례대로
let lastAt = 0;
const stamp = () => (lastAt = Math.max(Date.now(), lastAt + 1, ...[...history(), ...temp].map(m => (Number(m.at) || 0) + 1)));
function push(msg, { keep = true } = {}) {
  const m = { id: newId(), at: stamp(), ...msg };
  // 저장하지 못하면(저장 공간이 꽉 참·저장소가 막힘) 이 창에만 둠 — 보낸 글과 답이 사라지지 않게
  if (!(keep && set(KEY, [...history(), m].slice(-MAX)))) { temp.push(m); if (temp.length > MAX) temp = temp.slice(-MAX); }
  draw();
  return m;
}
const say = (text, extra = {}, opts) => push({ who: 'bot', text, ...extra }, opts);
function drop(m) { temp = temp.filter(x => x !== m); draw(); }
export function clearHistory() { stopAssist(); set(KEY, []); temp = []; mem.clear(); draw(); }
/* 도우미 답 멈추기(user: [멈추기]를 누름 — 「멈췄어요」라고 말함) */
function stopAssist(user = false) {
  if (!pending) return;
  pending.user = user;
  pending.ctl.abort();
}

/* ---------- 창 ---------- */
export const isChatOpen = () => !!(panel && !panel.hidden);
const fab = () => document.getElementById('inboxFab');
function mount() {
  if (panel || !document.body) return;
  panel = Object.assign(document.createElement('section'), { id: 'chatPanel', className: 'chat-panel', hidden: true });
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', '쌤비서 채팅');
  panel.innerHTML = `<header class="chat-head"><b>쌤비서</b><span class="chat-sub">할 일을 말하거나 물어보세요</span>
      <button class="btn text tiny" type="button" data-chat="clear">지우기</button>
      <button class="icon-btn chat-x" type="button" data-chat="close" aria-label="채팅 닫기" title="닫기(Esc)">${ico('x')}</button></header>
    <div class="chat-log" id="chatLog" aria-live="polite"></div>
    <form class="chat-in" id="chatForm" autocomplete="off">
      <button class="icon-btn chat-clip" type="button" data-chat="attach" aria-label="파일 넣기" title="파일 넣기(끌어 놓아도 돼요)">${ico('clip')}</button>
      <textarea class="field" id="chatText" rows="1" placeholder="할 일이나 궁금한 것을 써 주세요" aria-label="쌤비서에게 할 말"></textarea>
      <button class="btn primary" type="submit" id="chatSend">보내기</button></form>
    <div class="chat-drop" aria-hidden="true">여기에 놓으면 쌤비서가 알아서 해요</div>`;
  document.body.append(panel);
  logEl = panel.querySelector('#chatLog');
  ta = panel.querySelector('#chatText');
  panel.querySelector('#chatForm').addEventListener('submit', e => { e.preventDefault(); sendBox(); });
  ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendBox(); } });
  ta.addEventListener('input', grow);
  panel.addEventListener('click', onClick);
  // 창에 끌어 놓은 파일도 받는 곳(inbox.js)으로 — 자기에게 온 끌어 놓기만 받고 더 퍼뜨리지 않음(다른 메뉴의 놓기 칸과 겹치지 않게)
  for (const ev of ['dragenter', 'dragover']) panel.addEventListener(ev, e => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; panel.classList.add('drop'); });
  panel.addEventListener('dragleave', e => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('drop'); });
  panel.addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); e.stopPropagation(); panel.classList.remove('drop');
    takeFiles([...((e.dataTransfer && e.dataTransfer.files) || [])]);
  });
}
function grow() { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; }
export function openChat({ focus = true } = {}) {
  mount();
  if (!panel) return;
  const f = fab();
  panel.classList.toggle('nofab', !f || f.hidden);
  panel.hidden = false;
  if (f) f.setAttribute('aria-expanded', 'true');
  const top = document.getElementById('chatTop'); if (top) top.setAttribute('aria-expanded', 'true');
  refreshBrief();
  draw();
  if (focus) ta.focus();
}
export function closeChat() {
  if (!panel || panel.hidden) return;
  const inside = panel.contains(document.activeElement);
  panel.hidden = true;
  const f = fab();
  if (f) { f.setAttribute('aria-expanded', 'false'); if (inside && !f.hidden) f.focus(); }
  const top = document.getElementById('chatTop'); if (top) top.setAttribute('aria-expanded', 'false');
}
export function toggleChat() { if (isChatOpen()) closeChat(); else openChat(); }

/* ---------- 그리기 ---------- */
const dayText = d => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일(${DAY[weekday(d)]})`;
function briefHTML() {
  const t = today();
  return `<section class="chat-brief" aria-label="오늘 할 일"><div class="cb-head"><h4>오늘 할 일 <small>${esc(dayText(t))}</small></h4><button type="button" class="btn text tiny cb-home" data-chat="home">오늘 화면 열기</button></div>
    ${!brief ? '<p class="muted cb-none"><span class="spin"></span>세는 중…</p>' : brief.length ? `<ul>${brief.map((l, i) => `<li><button type="button" class="cb-line" data-brief="${i}">${l.when ? `<span class="cb-when${l.hot ? ' hot' : ''}">${esc(l.when)}</span>` : ''}<span class="cb-t">${esc(l.text)}</span></button></li>`).join('')}</ul>`
    : `<p class="muted cb-none">${EMPTY}</p>`}</section>`;
}
const HELLO = '무엇을 도와드릴까요? 예) 「알코올램프 10개 5,000원 품의」 「3번 토론에서 근거 들어 반론 잘함」 「가정통신문 베트남어로」 「주간학습안내」 — 「단원평가 결과지 어떻게 뽑아?」처럼 물어봐도 돼요.';
function msgHTML(m) {
  const extra = mem.get(m.id) || {};
  // 도우미가 답을 쓰는 중: 「…」와 [멈추기]
  if (m.typing) return `<div class="chat-msg bot wait typing" data-id="${esc(m.id)}"><div class="chat-bub" role="status"><span class="chat-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="chat-typing-t">${esc(m.text)}</span></div>
    <div class="chat-acts"><button type="button" class="btn text tiny" data-chat="stop">멈추기</button></div></div>`;
  const chips = (m.chips || []).map((c, i) => `<button type="button" class="chip chat-chip" data-chip="${i}" data-msg="${esc(m.id)}">${esc(c.label)}</button>`).join('');
  const links = (m.links || []).map((l, i) => `<button type="button" class="btn text tiny" data-link="${i}" data-msg="${esc(m.id)}">${esc(l.label)}</button>`).join('');
  const undo = extra.undo ? `<button type="button" class="btn text tiny" data-undo="${esc(m.id)}">되돌리기</button>` : '';
  // 도우미 답(md): 글자를 바꾼 뒤 줄·목록·굵게만 살림(HTML을 넣지 않음)
  const body = m.md && !extra.shown ? replyHTML(m.text) : esc(extra.shown || m.text).replace(/\n/g, '<br>');
  return `<div class="chat-msg ${m.who}${m.wait ? ' wait' : ''}" data-id="${esc(m.id)}"><div class="chat-bub${m.md ? ' md' : ''}">${m.wait ? '<span class="spin"></span>' : ''}${body}</div>
    ${chips || links || undo ? `<div class="chat-acts">${chips}${links}${undo}</div>` : ''}</div>`;
}
function draw() {
  if (!logEl || !panel || panel.hidden) return;
  const all = [...history(), ...temp].sort((a, b) => a.at - b.at);
  logEl.innerHTML = briefHTML() + (all.length ? '' : `<div class="chat-msg bot"><div class="chat-bub">${esc(HELLO)}</div></div>`) + all.map(msgHTML).join('');
  logEl.scrollTop = logEl.scrollHeight;
}
const findMsg = id => [...history(), ...temp].find(m => m.id === id);

/* ---------- 오늘 할 일 ---------- */
let briefTok = 0;
async function refreshBrief() {
  const tok = ++briefTok;
  let lines = [];
  try { lines = briefing(await gather()); } catch (e) { lines = []; }
  if (tok !== briefTok) return;
  brief = lines;
  draw();
}

/* ---------- 누르기 ---------- */
async function onClick(e) {
  const b = e.target.closest('button');
  if (!b || !panel.contains(b)) return;
  if (b.dataset.chat === 'close') { closeChat(); return; }
  if (b.dataset.chat === 'clear') { clearHistory(); ta.focus(); return; }
  if (b.dataset.chat === 'attach') { deps.pickFiles(); return; }
  if (b.dataset.chat === 'home') { go('home'); afterGo(); return; }
  if (b.dataset.chat === 'stop') { stopAssist(true); ta.focus(); return; }
  if (b.dataset.brief != null) { const l = (brief || [])[+b.dataset.brief]; if (l) { await goRoute(l.route); afterGo(); } return; }
  if (b.dataset.chip != null) {
    const m = findMsg(b.dataset.msg), c = m && (m.chips || [])[+b.dataset.chip];
    if (!c) return;
    const src = (mem.get(m.src) || {}).text || ((findMsg(m.src) || {}).text) || '';
    // 「잘 모르겠어요」 후보는 그 메뉴로만. 회의록은 가리기 전 글만(이 창에 남은 것 — 가린 ○○○를 회의록에 넣지 않게, 없으면 그 탭만 엶)
    const p = c.nav ? (c.intent === 'month' ? payloadFor('month', src) : {}) : c.intent === 'minutes' ? payloadFor('minutes', (mem.get(m.src) || {}).raw || '') : payloadFor(c.intent, src);
    if (c.lang) p.lang = c.lang;
    push({ who: 'me', text: c.label });
    await run(c.intent, p);
    return;
  }
  if (b.dataset.link != null) { const m = findMsg(b.dataset.msg), l = m && (m.links || [])[+b.dataset.link]; if (l) { await goRoute(l.route); afterGo(); } return; }
  if (b.dataset.undo) {
    const x = mem.get(b.dataset.undo), hk = SS().hk;
    if (!x || !x.undo || !hk) return;
    const list = x.undo; delete x.undo;
    const back = await hk.undoMemo(list);
    const kept = list.map(d => d.no).filter(n => !back.includes(n));
    say([back.length ? `${nosText(back)} 메모를 되돌렸어요.` : '', kept.length ? `${nosText(kept)} 메모는 그새 고쳐서 그대로 두었어요.` : ''].filter(Boolean).join(' '));
  }
}
/* 좁은 화면에서는 메뉴로 간 뒤 채팅을 닫아 그 화면이 보이게 */
function afterGo() { if (window.innerWidth < 720) closeChat(); }

/* ---------- 보내기 ---------- */
function sendBox() {
  const text = ta.value.trim();
  if (!text) return;
  ta.value = ''; grow();
  send(text);
}
function takeFiles(files) {
  if (!files.length) return;
  // 파일 이름(「김민수_상담일지.hwp」처럼 학생 이름이 들 수 있음)은 기록에 남기지 않고 이 창에서만 보임
  const m = say(`파일 ${files.length}개를 받았어요. 확인 카드를 봐 주세요.`);
  mem.set(m.id, { shown: `파일 ${files.length}개를 받았어요(${files.slice(0, 3).map(f => `「${f.name}」`).join(', ')}${files.length > 3 ? ' …' : ''}). 확인 카드를 봐 주세요.` });
  draw();
  deps.receive(files);
}
/* 다른 화면·시험이 부름: 글 하나 보내기 */
export async function send(text) {
  const raw = String(text || '').trim();
  if (!raw) return;
  mount();
  stopAssist(); // 앞 글의 답을 기다리는 중이면 멈추고 새 글에 답함
  // 메뉴에 넘길 글: 전화번호·전자 우편·사람 이름만 그 자리에서 가림(줄을 통째로 빼면 같은 줄의 내용까지 없어짐), 줄바꿈은 그대로
  const said = handoffText(raw);
  // 기록에 남길 「3번 …」 글도 전자 우편·주민등록번호·전화번호를 먼저 그 자리만 가림(maskMemo는 이름만 가림)
  const pm = parseMemo(maskContacts(raw)), many = pm && memoSplit(maskContacts(raw)); // many: 여러 학생을 한 번에 쓴 메모
  // 기록에는 이름을 가린 글: 「3번 …」(학생 이야기)은 관찰 메모에 저장하는 모양, 그 밖은 AI로 보내는 글과 같게(명단 줄 빼기·전화번호·이름 가리기). 너무 긴 글은 줄여서
  const one = m => `${nosText(m.nos)} ${maskMemo(m.body).text}`;
  const shown = (many && many.list ? many.list.map(one).join('\n') : pm ? one(pm) : safeText(raw)) || '(이름·전화번호만 있는 글)';
  const me = push({ who: 'me', text: shown.length > 1000 ? shown.slice(0, 1000) + '…' : shown });
  mem.set(me.id, { text: said, raw });
  // 한 줄에 두 가지 일(「3번 발표 잘함 메모하고 오늘 시간표 알려줘」): 둘 다 저마다 분명하면 차례로 — 하나만 하고 나머지를 말없이 버리지 않게
  const jobs = splitJobs(raw);
  if (jobs && jobs.every(sureJob)) { for (const j of jobs) await doJob(j, me); return; }
  await doJob(raw, me);
}
const ask4 = said => dataQuestion(said, { today: today(), subjects: subjectNames() });
const sureJob = raw => { const said = handoffText(raw); return isSure(routeText(said)) || !!ask4(said); };
/* 글 하나 → 앱 자료 답·할 일·도우미 (me: 기록에 넣은 선생님 글) */
async function doJob(raw, me) {
  const said = handoffText(raw), r = routeText(said), many = parseMemo(maskContacts(raw)) && memoSplit(maskContacts(raw));
  // 「이 화면에서 뭐 해?」: 채팅 창 뒤 화면(메뉴 › 탭·단계·화면 설명·다음 할 일)으로 AI 없이(스펙 2026-11-14 §3)
  // 「3번 … 알려 줌」「… 발표함」처럼 관찰 메모 끝말로 끝나는 「n번 …」은 메모(화면 질문·앱 자료 답보다 먼저 — 「12번 성적 알려줘」는 그대로 자료 답)
  const memoNow = isSure(r) && r.intent === 'memo' && MEMO_END.test(String((r.payload || {}).body || ''));
  if (!memoNow && screenQuestion(said)) { say(screenAnswer(readScreen({ nav: get('nav', null), menus: MENUS })), { md: true, src: me.id }); return; }
  // 앱 자료로 답할 수 있는 묻는 글(단원평가 평균·학생 점수·도달·진도·시간표·출석률·공문 기한)은 AI 없이 바로(스펙 2026-11-14 §1)
  const dq = ask4(said);
  // 다만 쓰는 일이 분명하면(「남은 예산으로 색종이 구입 품의 부탁해」) 그 일로 — 넘길 글을 잃지 않게.
  // 교체·보강·수업 메모를 넣는 말(「3교시 보강 넣기」「5교시 수업 메모」 — 규칙이 오늘 수업으로 고름)도 시간표 답이 아니라 학급 › 오늘 수업으로
  const lessonEdit = isSure(r) && r.intent === 'today' && /교체|보강|메모|기록|넣기|완료/.test(said);
  if (dq && !memoNow && !lessonEdit && !(isSure(r) && WRITE_IDS.includes(r.intent))) { await answerData(dq, me); return; }
  if (isSure(r)) {
    // 관찰 메모는 이름을 가리기 전 글로 넘김(메모에 넣을 때 가리고 가린 수를 알림 — 전화번호만 먼저 가림)
    // 「… 메모해 줘」「메모에 … 넣어 줘」는 넣어 달라는 꼬리를 뺀 글(routeText와 같은 규칙 — memoAsk)
    const memo = r.intent === 'memo' && parseMemo(maskContacts(raw)), mb = memo && memoAsk(memo.body);
    await run(r.intent, memo && many ? many : memo ? { nos: memo.nos, body: mb && mb.body != null ? mb.body : memo.body } : r.intent === 'minutes' ? payloadFor('minutes', raw) : r.payload);
    return;
  }
  await assist({ raw, said, r, me });
}

/* ---------- 앱 자료로 답하기 (AI 없이, 학생은 번호로만) ---------- */
const subjectNames = () => { const v = get('class:subjects', []); return (Array.isArray(v) ? v : []).map(x => x && String(x.name || '').trim()).filter(Boolean); };
/* 답은 이 창 기록에만(local) — 다음 AI 질문의 「최근 대화」에 넣지 않아 점수가 AI로 가지 않게 */
async function answerData(q, me) {
  let a = null;
  try { a = await answerFor(q, { today: today() }); } catch (e) { a = null; }
  if (!a) { say('자료를 읽지 못했어요. 그 화면에서 확인해 주세요.', { src: me.id }); return; }
  say(a.text, { md: true, local: true, src: me.id, chips: a.go ? [{ intent: a.go, label: `${intentLabel(a.go)} 열기`, nav: true }] : [] });
}

/* ---------- 쌤비서 도우미 (분명하지 않거나 묻는 글) ---------- */
// 후보 버튼: 아는 할 일만(메모는 번호가 있어야 해서 뺌), 3개까지. nav면 그 메뉴로만(묻는 글을 칸에 넣지 않음)
const chipList = (ids, nav) => [...new Set(ids)].filter(c => INTENT_IDS.includes(c) && !['memo', 'memoView'].includes(c)).slice(0, 3)
  .map(c => ({ intent: c, label: intentLabel(c), ...(nav ? { nav: true } : {}) }));
/* 지금 앱 상태(이름 없이): 보고 있는 화면, 오늘 할 일, AI, 쓰던 가정통신문·품의, 학급 명단 수, 웹판·Windows 앱 */
async function appState() {
  await refreshBrief();
  const nav = get('nav', null);
  let sc = { place: '' };
  try { sc = readScreen({ nav, menus: MENUS }); } catch (e) {}
  const A = SS().ai, tk = A && typeof A.testKey === 'function' ? A.testKey() : null;
  const lc = get('letter:cur', null), pc = get('purchase:current', null);
  const items = pc && pc.form && Array.isArray(pc.form.items) ? pc.form.items.filter(i => i && String(i.name || '').trim()).length : 0;
  return {
    place: sc.place ? `${sc.place}${sc.step ? ` · ${sc.step.n}단계 「${sc.step.label}」` : ''}` : '',
    brief: (brief || []).map(l => ({ text: l.text, when: l.when })),
    ai: { ready: ai.ready(), name: A && typeof A.engineName === 'function' ? A.engineName() : ai.providerName(), trial: !!(tk && tk.using) },
    letter: { title: (lc && lc.out && lc.out.title) || '', memo: !!(lc && String(lc.memo || '').trim()) },
    purchase: { title: (pc && pc.draft && pc.draft.title) || '', items },
    classCount: Number((get('class', null) || {}).count) || 0,
    app: window.__TAURI__ ? 'windows' : 'web'
  };
}
const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
async function assist({ raw, said, r, me }) {
  // 규정 질문(복무·수당·여비·민원 …): 답보다 먼저 마주온 톡톡 안내(AI가 없어도 — 스펙 2026-11-18-toktok-design)
  if (policyAsk(said)) say(TOKTOK_NOTE, { md: true, src: me.id });
  if (!ai.ready()) { await offline({ raw, r, me }); return; }
  const job = { ctl: new AbortController(), user: false };
  pending = job;
  const wait = say('답을 쓰고 있어요', { wait: true, typing: true }, { keep: false });
  let out = null, err = null;
  try {
    const p = assistPrompt({ text: raw, history: history().filter(m => m.id !== me.id && !m.local), state: await appState(), hints: r.candidates, today: today() });
    if (job.ctl.signal.aborted) throw { name: 'AbortError' };
    // 채팅은 메뉴 일이 아니어서 세로 메뉴에 「AI가 일하는 중」 점을 띄우지 않음(검토 M4)
    out = parseAssist(await ai.generateJSON(p.own, { task: 'notes', work: 'none', shared: { text: p.shared }, signal: job.ctl.signal, valid: isObj }), { nos: mentionedNos(raw) });
  } catch (e) { err = e; }
  drop(wait);
  if (pending === job) pending = null;
  if (job.ctl.signal.aborted) { if (job.user) say('답을 멈췄어요. 다시 물어보거나 다른 일을 말해 주세요.'); return; }
  if (!out || (!out.reply && !out.actions.length)) { await offline({ raw, r, me, failed: failText(err) }); return; }
  // 묻기만 한 글이면 AI가 고른 일도 저절로 하지 않고 그 화면으로만 가는 후보 버튼(메모는 버림), 메모는 선생님 글이 「3번 …」일 때만 선생님 말로(검토 I2)
  const plan = planActions(out.actions, { raw, said, question: r.question });
  // 할 일을 하면 그 결과를 run이 따로 말함 — 후보 버튼은 할 일이 없을 때만
  const chips = plan.run.length ? [] : chipList([...plan.nav, ...out.choices, ...r.candidates], r.question || plan.nav.length > 0);
  if (out.reply) say(handoffText(out.reply), { md: true, chips, src: me.id });
  else if (!plan.run.length) say('아래 화면에서 할 수 있어요. 누르면 그 화면으로 가요(저절로 시작하지 않아요).', { chips, src: me.id });
  // 회의록은 규칙 길·후보 버튼처럼 가리기 전 글(회의록 탭이 가려 보내고 이름을 되돌림 — AI가 옮긴 글은 ○○○가 든 글이라 넣지 않음, 내용이 없으면 그 탭만 엶)
  for (const a of plan.run) await run(a.intent, a.intent === 'minutes' ? payloadFor('minutes', raw) : a.payload);
}
const failText = e => (e && e.code === 'bad_json' ? '답을 읽지 못했어요' : e && e.code ? ai.errorMessage(e.code, e) : '답이 비었어요').replace(/[.。]\s*$/, '');
/* AI 없이 답하기(offlineWay): 애매한 명령은 후보 버튼, 할 일·일정을 물으면 오늘 할 일, 묻는 글(하는 법)은 안내에서 찾아 답함 */
async function offline({ raw, r, me, failed = '' }) {
  const pre = failed ? `AI가 답하지 못했어요(${failed}). ` : '';
  const tip = ai.ready() ? '' : '\n\nAI를 켜면(설정 › AI, 키가 없으면 시험용 AI) 더 자세히 답해요.';
  const how = offlineWay(raw, { question: r.question, candidates: r.candidates, failed: !!failed });
  if (how === 'pick') { say(pre + '어느 것을 할까요?', { chips: chipList(r.candidates, false), src: me.id }); return; }
  if (how === 'greet') { say(`안녕하세요! ${HELLO}`, { src: me.id }); return; }
  if (how === 'briefing') { if (pre) say(pre.trim()); await run('briefing'); return; }
  const hit = offlineAnswer(raw);
  if (hit) { say(`${pre ? pre + '안내에서 찾았어요.\n\n' : ''}${hit.text}${tip}`, { md: true, chips: chipList([...hit.go, ...r.candidates], true), src: me.id }); return; }
  if (r.candidates.length) { say(pre + '어느 것을 할까요?', { chips: chipList(r.candidates, true), src: me.id }); return; }
  say(`${pre}잘 모르겠어요. 아래에서 골라 주세요.${ai.ready() ? '' : ' AI 키를 넣거나 시험용 AI를 쓰면 더 잘 알아들어요.'}`,
    { chips: ['briefing', 'purchase', 'message', 'letter'].map(c => ({ intent: c, label: intentLabel(c), nav: true })), src: me.id });
}

/* 다른 영역이 주는 들어가는 곳(있을 때만) */
async function optional(path, name) {
  try { const m = await import(path); return typeof m[name] === 'function' ? m[name] : null; } catch (e) { return null; }
}
const NAV = {
  year: ['plan', 'year', '계획 › 연간계획으로 왔어요.'], event: ['plan', 'event', '계획 › 행사계획으로 왔어요.'], classplan: ['plan', 'class', '계획 › 학급운영계획으로 왔어요.'],
  unit: ['evaluate', 'unit', '평가 › 단원평가로 왔어요. 채점할 평가를 골라 주세요.'], activity: ['evaluate', 'activity', '평가 › 활동지로 왔어요.'],
  gr: ['evaluate', 'gr', '평가 › 생활기록부 › 평가지 채점으로 왔어요. 수행평가 평가지를 넣어 주세요.'], pyeongeo: ['evaluate', 'pyeongeo', '평가 › 교과 평어로 왔어요.'],
  hk: ['evaluate', 'hk', '평가 › 행동특성으로 왔어요. 「3번 …」처럼 쓰면 메모에 바로 넣어요.'], cc: ['evaluate', 'cc', '평가 › 창의적 체험활동으로 왔어요.'],
  check: ['evaluate', 'check', '평가 › 기재 점검으로 왔어요. 고칠 곳을 확인해 주세요.'],
  weekly: ['class', 'weekly', '학급 › 주간학습안내로 왔어요.'], today: ['class', 'today', '학급 › 오늘 수업으로 왔어요.'], progress: ['class', 'progress', '학급 › 진도표·시수로 왔어요.'],
  camp: ['class', 'camp', '학급 › 기초학력으로 왔어요. 출석 체크·관찰 기록·문서 내보내기를 여기서 해요.'],
  budget: ['purchase', 'budget', '품의 › 예산으로 왔어요. 사업마다 예산·집행·예정·남은 돈을 봐요.'],
  training: ['training', 'mine', '연수 › 내 필수연수로 왔어요. 연수 담당이면 위의 「연수 현황판」 탭에서 교직원 이수증을 체크해요.'],
  aikey: ['settings', 'ai', '설정 › AI로 왔어요. 키를 넣어 주세요.']
};
const NO_AI = 'AI가 준비되지 않아 시작하지 못했어요. 설정 › AI에서 키를 넣거나 시험용 AI를 써 주세요.';
const ASK_FIRST = '이미 써 둔 것이 있어 화면에 창을 띄워 여쭤봤어요. 어떻게 할지 골라 주세요.';
/* 쓰던 글을 고쳐 달라는 말(「아까 그 쪽지에 준비물 추가해 줘」): 새 글로 쓰지 않고 그 화면만 엶 */
const EDIT_HERE = (tab, recent) => `문서·소통 › ${tab}으로 왔어요. 쓰던 글은 그대로 두었어요. 「쌤」은 쓰던 글을 고치지 못해서, 고칠 곳은 이 화면에서 직접 고쳐 주세요(지난 글은 「${recent}」에 있어요).`;
/* 메뉴가 돌려준 상태 → 할 말(started: 시작함, ask: 되묻는 창을 띄움, no-ai, busy: 이미 하는 중, empty: 넣을 것이 없음). 모르는 상태는 error */
const tell = (st, words) => say(words[st] || (st === 'ask' ? ASK_FIRST : words.error) || '하지 못했어요. 그 화면에서 다시 해 주세요.');
/* 할 일 하기: 분명하면 그 메뉴로 가서 칸을 채우고 바로 시작(저장·결재·상신은 선생님이 직접) */
async function run(intent, p = {}) {
  if (NAV[intent]) { const [m, t, msg] = NAV[intent]; go(m, t); say(msg); afterGo(); return; }
  if (intent === 'month') {
    // 「다음 달 일정」이면 다음 달로
    const raw = String((p && p.text) || ''), m = await import('../menus/home/month-model.js'), now = m.monthOf(today());
    // 「12월 일정」: 그 학년도의 그 달(3~12월은 학년도 해, 1·2월은 다음 해)
    let ym = m.shiftMonth(now, monthShift(raw) || 0); // 「다다음 달」 2 · 「지지난달」 -2
    if (p && p.mon >= 1 && p.mon <= 12) { const mm = String(p.mon).padStart(2, '0'), cal = +today().slice(0, 4);
      // 「2027년 3월」「내년 3월」은 그 해, 해를 말하지 않으면 학년도의 그 달
      if (p.year) ym = `${p.year}-${mm}`; else if (typeof p.rel === 'number') ym = `${cal + p.rel}-${mm}`;
      // 1·2월에 묻는 1·2월은 올해 그 달(2월에 새 학년도를 먼저 시작해도 「2월 일정」이 다음 해 2월로 가지 않게)
      else { const y = (await import('./years.js')).currentYear(today()), tm = +today().slice(5, 7); ym = `${p.mon <= 2 ? (tm <= 2 ? cal : y + 1) : y}-${mm}`; } }
    (await import('../menus/home/month.js')).openMonth(ym);
    say('한 달 달력을 열었어요. 날짜를 누르면 그날 일정·기한을, 줄을 누르면 그 메뉴로 가요.');
    afterGo(); return;
  }
  if (intent === 'yearend') {
    (await import('../menus/home/yearend.js')).openYearend();
    say('학년말 마감 점검표를 열었어요. 위에서부터 차례로 [가기]로 챙기면 돼요.');
    afterGo(); return;
  }
  if (intent === 'idea') {
    // 평가 › 활동지의 [수업 아이디어](activity.js data-ac="idea")까지
    go('evaluate', 'activity');
    const b = document.querySelector('section[data-menu="evaluate"] [data-ac="idea"]');
    if (b) b.click();
    say('평가 › 활동지 › 수업 아이디어로 왔어요. 진도표 다음 차시를 고르고 [아이디어 받기]를 눌러 주세요.');
    afterGo(); return;
  }
  if (intent === 'aiLog') {
    // 설정 › AI의 「AI로 보낸 글」 카드(menus/settings/settings.js)까지 내려 줌
    go('settings', 'ai');
    const card = document.getElementById('setAiLog');
    if (card) card.scrollIntoView({ block: 'start' });
    say('설정 › AI의 「AI로 보낸 글」로 왔어요. 이 창을 켠 뒤 AI에 보낸 글을 최근 20개까지 보여 줘요.');
    afterGo(); return;
  }
  if (intent === 'purchase') {
    // 「저장한 품의 템플릿」「최근 품의 보여 줘」는 그 탭(payloadFor view), 「쓰던 품의 이어서」는 새 품의 탭(쓰던 품의 그대로)
    if (p.edit) { go('purchase', 'new'); say('품의 › 새 품의로 왔어요. 쓰던 품의는 그대로 두었어요. 「쌤」은 쓰던 품의를 고치지 못해서, 수량·품목은 이 화면에서 직접 고쳐 주세요(지난 품의는 「최근 작성」에 있어요).'); afterGo(); return; }
    if (!p.text && p.view === 'templates') { go('purchase', 'templates'); say('품의 › 저장한 템플릿으로 왔어요.'); afterGo(); return; }
    if (!p.text && p.view === 'recent') { go('purchase', 'recent'); say('품의 › 최근 작성으로 왔어요. [열기]로 그 품의를 다시 열어요.'); afterGo(); return; }
    if (!p.text) { go('purchase', 'new'); say('품의 › 새 품의로 왔어요. 사려는 것을 적어 주세요. 예) 알코올램프 10개 5,000원'); afterGo(); return; }
    (await import('../menus/purchase/purchase.js')).putPurchaseText(p.text);
    say(`품의 넣기 칸에 넣고 초안을 만들어요.${ai.ready() ? '' : ' AI 키가 없으면 품목만 넣어요.'} 에듀파인에는 확인한 뒤 직접 올려 주세요.`);
    afterGo(); return;
  }
  if (intent === 'message') {
    if (p.edit) { go('etc', 'message'); say(EDIT_HERE('쪽지 작성', '최근 쪽지')); afterGo(); return; }
    if (!p.text) { go('etc', 'message'); say('문서·소통 › 쪽지 작성으로 왔어요. 공문·계획 파일을 넣거나 내용을 붙여 넣어 주세요.'); afterGo(); return; }
    const st = await (await import('../menus/etc/message.js')).putMessageFiles([], { text: p.text }).catch(() => 'error');
    tell(st, { started: '쪽지 작성에 넣고 쪽지를 쓰고 있어요. 다 되면 칸과 본문을 확인해 주세요. 보내기는 직접 해 주세요.',
      'no-ai': `쪽지 작성에 글을 넣었어요. ${NO_AI}`, busy: '이미 쪽지를 쓰는 중이에요. 다 되면 다시 말해 주세요.',
      empty: '쪽지에 넣을 내용이 없어요(명단·전화번호 줄을 빼니 남은 글이 없어요). 문서·소통 › 쪽지 작성에 안내할 내용을 붙여 넣어 주세요.' });
    afterGo(); return;
  }
  if (intent === 'letter') {
    if (p.edit) { go('etc', 'letter'); say(EDIT_HERE('가정통신문', '최근 가정통신문')); afterGo(); return; }
    if (!p.text) { go('etc', 'letter'); say('문서·소통 › 가정통신문으로 왔어요. 넣을 내용을 적어 주세요.'); afterGo(); return; }
    const m = await import('../menus/etc/letter.js');
    // 쓰던 가정통신문(넣을 내용·공문)이 있으면 바꾸지 않고 끝에 덧붙임 — 두 내용이 섞여 써지지 않게 바로 쓰지 않음
    if (m.putLetterSources({ memo: p.text }) === 'added') {
      say('쓰던 가정통신문(넣을 내용·공문)이 있어서 바꾸지 않고 넣을 내용 끝에 덧붙였어요. 두 내용이 섞이지 않게 확인한 뒤 [가정통신문 쓰기]를 눌러 주세요.');
      afterGo(); return;
    }
    let st;
    try { st = m.write(); } catch (e) { st = 'error'; }
    tell(st, { started: '가정통신문 넣을 내용에 넣고 글을 쓰고 있어요. 날짜·장소·금액은 꼭 확인해 주세요.',
      'no-ai': `가정통신문 넣을 내용에 넣었어요. ${NO_AI}`,
      busy: '다른 가정통신문을 쓰는 중이에요. 이 글은 새 가정통신문의 넣을 내용에 넣어 두었으니, 다 쓴 뒤 [가정통신문 쓰기]를 눌러 주세요.',
      empty: '가정통신문에 넣을 내용이 없어요(명단·전화번호 줄을 빼니 남은 글이 없어요). 넣을 내용을 적어 주세요.' });
    afterGo(); return;
  }
  if (intent === 'translate') {
    // 붙여 넣은 가정통신문 + 번역 말: 가정통신문 탭에 있던 다른 글을 번역하지 않고, 붙여 넣은 글로 먼저 가정통신문을 씀(번역은 다 쓴 가정통신문만)
    if (p.text) {
      const m = await import('../menus/etc/letter.js'), L = langLabel(p.lang);
      const next = L ? `다 쓰면 「가정통신문 ${L}로」라고 다시 말해 주세요.` : '다 쓰면 「가정통신문 베트남어로」처럼 번역할 말과 함께 다시 말해 주세요.';
      if (m.putLetterSources({ memo: p.text }) === 'added') {
        say(`쓰던 가정통신문(넣을 내용·공문)이 있어서 바꾸지 않고 넣을 내용 끝에 덧붙였어요. 확인한 뒤 [가정통신문 쓰기]를 누르고, ${next}`);
        afterGo(); return;
      }
      let st;
      try { st = m.write(); } catch (e) { st = 'error'; }
      tell(st, { started: `번역은 다 쓴 가정통신문으로 해요. 붙여 넣은 글을 가정통신문 넣을 내용에 넣고 먼저 가정통신문을 쓰고 있어요. ${next}`,
        'no-ai': `가정통신문 넣을 내용에 넣었어요. ${NO_AI}`,
        busy: `다른 가정통신문을 쓰는 중이에요. 붙여 넣은 글은 새 가정통신문의 넣을 내용에 넣어 두었으니, 다 쓴 뒤 [가정통신문 쓰기]를 누르고, ${next}`,
        empty: '번역할 가정통신문 내용이 없어요(명단·전화번호 줄을 빼니 남은 글이 없어요). 넣을 내용을 적어 주세요.' });
      afterGo(); return;
    }
    if (!p.lang) { say('어느 말로 번역할까요?', { chips: LANGS.map(([id, l]) => ({ intent: 'translate', label: l, lang: id })) }); return; }
    const fn = await optional('../menus/etc/letter.js', 'openLetterTranslate');
    if (fn) {
      // 번역이 시작되면 끝까지 기다리지 않음(openLetterTranslate는 곧바로 상태를 돌려줌)
      const st = await Promise.resolve().then(() => fn(p.lang)).catch(() => 'error'), L = langLabel(p.lang);
      tell(st, { started: `가정통신문을 ${L}로 번역하고 있어요. AI 번역이라 보내기 전에 꼭 확인해 주세요.`,
        saved: `저장해 둔 ${L} 번역본을 열었어요. AI 번역이라 보내기 전에 꼭 확인해 주세요.`,
        empty: `먼저 가정통신문을 써 주세요. 문서·소통 › 가정통신문으로 왔어요. 다 쓰면 「가정통신문 ${L}로」라고 다시 말해 주세요.`,
        writing: `가정통신문을 쓰는 중이에요. 다 쓰면 「가정통신문 ${L}로」라고 다시 말해 주세요.`,
        busy: `이미 번역하는 중이에요. 다 되면 「가정통신문 ${L}로」라고 다시 말해 주세요.`,
        'no-ai': `${L} 번역본 칸을 열었어요. ${NO_AI}`, 'no-lang': '어느 말로 번역할지 번역본 칸에서 골라 주세요.' });
    }
    else { go('etc', 'letter'); say('가정통신문 번역은 아직 준비 중이에요. 문서·소통 › 가정통신문으로 왔어요.'); }
    afterGo(); return;
  }
  if (intent === 'gongmun') {
    if (!p.text) { go('etc', 'gongmun'); say('문서·소통 › 공문 처리로 왔어요. 공문 파일을 끌어 놓거나 글을 붙여 넣어 주세요.'); afterGo(); return; }
    const st = await (await import('../menus/etc/gongmun.js')).putGongmunText(p.text).catch(() => 'error');
    tell(st, { started: '공문 처리에 넣고 기한·할 일을 뽑고 있어요.', 'no-ai': '공문 처리에 글만 넣었어요. AI가 준비되지 않아 기한·할 일은 뽑지 못했어요. 설정 › AI에서 키를 넣거나 시험용 AI를 써 주세요.',
      empty: '문서·소통 › 공문 처리로 왔어요. 명단·전화번호 줄을 빼니 넣을 공문 글이 없어요. 공문 파일을 끌어 놓거나 글을 붙여 넣어 주세요.' });
    afterGo(); return;
  }
  // 회의록: 가리기 전 글을 넘김(회의록 탭이 AI로 보내기 전에 가리고 돌아온 글에 이름을 되돌림 — 가린 ○○○를 넘기면 이름이 영영 ○○○, 메모는 저장하지 않음)
  if (intent === 'minutes') {
    if (!p.text) { go('etc', 'minutes'); say('문서·소통 › 회의록으로 왔어요. 회의 메모를 붙여 넣거나 파일을 넣어 주세요.'); afterGo(); return; }
    const st = await (await import('../menus/etc/minutes.js')).putMinutesText(p.text).catch(() => 'error');
    tell(st, { started: '회의록에 넣고 안건·협의 내용·결정 사항·할 일로 정리하고 있어요. 다 되면 확인해 주세요.', 'no-ai': `회의록에 메모를 넣었어요. ${NO_AI}`,
      busy: '다른 회의록을 정리하는 중이에요. 다 되면 다시 말해 주세요.', empty: '문서·소통 › 회의록으로 왔어요. 정리할 회의 메모를 붙여 넣어 주세요.' });
    afterGo(); return;
  }
  if (intent === 'docedit') { go('etc', 'docedit'); say('문서·소통 › 문서 다듬기로 왔어요. 한글(.hwpx) 파일을 넣고 「공문체로 다듬어 줘」처럼 고칠 내용을 적어 주세요. 모양(글꼴·문단·결재란)은 그대로 둬요.'); afterGo(); return; }
  if (intent === 'report') {
    if (p.edit) { go('plan', 'report'); say('계획 › 결과 보고로 왔어요. 쓰던 글은 그대로 두었어요. 「쌤」은 쓰던 글을 고치지 못해서, 고칠 곳은 이 화면에서 직접 고쳐 주세요.'); afterGo(); return; }
    if (!p.text) { go('plan', 'report'); say('계획 › 결과 보고로 왔어요. 계획서·공문이나 한 일을 넣어 주세요.'); afterGo(); return; }
    const m = await import('../menus/plan/report.js');
    // 아직 쓰지 않은 결과 보고(한 일 메모·자료·사진)가 있으면 바꾸지 않고 끝에 덧붙임 — 두 내용이 섞여 써지지 않게 바로 쓰지 않음(가정통신문과 같음)
    if (m.putReportSources({ memo: p.text }) === 'added') {
      say('쓰던 결과 보고(한 일 메모·자료)가 있어서 바꾸지 않고 한 일 메모 끝에 덧붙였어요. 두 내용이 섞이지 않게 확인한 뒤 [결과 보고 쓰기]를 눌러 주세요.');
      afterGo(); return;
    }
    let st;
    try { st = m.write(); } catch (e) { st = 'error'; }
    tell(st, { started: '결과 보고에 넣고 보고서를 쓰고 있어요. 다 되면 확인해 주세요.', 'no-ai': `결과 보고 한 일 메모에 넣었어요. ${NO_AI}`,
      busy: '다른 결과 보고를 쓰는 중이에요. 이 글은 새 결과 보고에 넣어 두었으니, 다 쓴 뒤 [결과 보고 쓰기]를 눌러 주세요.',
      empty: '결과 보고에 넣을 내용이 없어요(명단·전화번호 줄을 빼니 남은 글이 없어요). 한 일을 적어 주세요.' });
    afterGo(); return;
  }
  if (intent === 'handover') {
    const fn = await optional('../menus/etc/handover.js', 'openHandover');
    if (fn) { Promise.resolve().then(() => fn()).catch(() => {}); say('문서·소통 › 인수인계서를 열었어요. 넣을 것과 몇 쪽으로 할지 골라 주세요.'); }
    else { go('etc', 'handover'); say('문서·소통 › 인수인계서로 왔어요.'); }
    afterGo(); return;
  }
  if (intent === 'multi') {
    const fn = await optional('../menus/etc/multi.js', 'openMulti');
    if (fn) Promise.resolve().then(() => fn(p.view)).catch(() => {}); else go('etc', 'multi');
    say(p.view === 'qual' ? '문서·소통 › 다면평가(정성평가)로 왔어요. 올해 한 일을 줄글로 적어 주세요.'
      : p.view === 'quant' ? '문서·소통 › 다면평가(정량평가)로 왔어요. 항목마다 숫자를 넣으면 점수가 계산돼요.' : '문서·소통 › 다면평가로 왔어요. 정량평가·정성평가 가운데 골라 주세요.');
    afterGo(); return;
  }
  if (intent === 'tour') {
    // 3분 둘러보기(core/tour.js): 체험 중이 아니면 묻는 창을 띄우고, 체험 중이면 안내를 처음부터
    const fn = await optional('./tour.js', 'startTour');
    if (!fn) { say('둘러보기를 열지 못했어요. 「오늘」 화면의 [3분 둘러보기]를 눌러 주세요.'); return; }
    afterGo();
    const st = await Promise.resolve().then(() => fn()).catch(() => 'error');
    say(st === 'steps' ? '체험 중이에요. 안내를 처음부터 다시 보여 드려요.' : st === 'asked' ? '3분 둘러보기를 열었어요. 묻는 창에서 [둘러보기 시작]을 눌러 주세요.' : '둘러보기를 열지 못했어요. 「오늘」 화면의 [3분 둘러보기]를 눌러 주세요.');
    return;
  }
  if (intent === 'briefing') { await refreshBrief(); say(brief && brief.length ? `오늘 할 일 ${brief.length}개를 맨 위에 모았어요. 누르면 그 화면으로 가요.` : EMPTY); if (logEl) logEl.scrollTop = 0; return; }
  if (intent === 'memo') { await addMemo(p); return; }
  if (intent === 'memoView') { await viewMemo(p); return; }
  say('그 일은 아직 못 해요.');
}

/* ---------- 한 줄 관찰 메모 (F) ---------- */
/* list: 여러 학생을 한 번에 쓴 메모(학생마다 따로 — memoSplit), ask: 다른 학생이 섞였는데 나눌 수 없음(넣지 않고 되물음) */
async function addMemo({ nos = [], body = '', list = null, ask = false }) {
  const hk = SS().hk;
  if (ask) { say('여러 학생 이야기가 섞여 있는 것 같아 메모에 넣지 않았어요. 한 줄에 한 학생씩 줄을 바꿔 다시 써 주세요. 예)\n5번 청소 열심히 함\n8번 발표 잘함'); return; }
  if (!list && !nos.length) { say('몇 번 학생인지 「3번 …」처럼 앞에 번호를 써 주세요.'); return; }
  const items = (list || [{ nos, body }]).map(x => ({ nos: x.nos, m: maskMemo(x.body) }));
  const full = items.filter(x => x.m.text.replace(/[^가-힣a-zA-Z0-9]/g, '').length >= 2), bare = items.filter(x => !full.includes(x)).flatMap(x => x.nos);
  if (!full.length) { say('이름·전화번호로 보이는 말을 빼니 남은 글이 없어 넣지 않았어요.'); return; }
  if (!hk) { say('행동특성 메모를 열지 못했어요. 평가 › 행동특성에서 넣어 주세요.'); return; }
  const put = [], out = [], lines = [];
  for (const x of full) {
    const line = memoLine(x.m.text, today()), done = await hk.addMemo(x.nos, prev => appendMemo(prev, line));
    // 학급 명단에 없는 번호(학생 수 밖·예외 번호)는 행동특성이 만들지 않음(목록에 보이지 않는 메모가 생기지 않게)
    const ok = done.filter(d => !d.skipped);
    put.push(...ok); out.push(...done.filter(d => d.skipped).map(d => d.no));
    if (ok.length) lines.push(`${list ? `${nosText(ok.map(d => d.no))} ` : ''}「${line}」`);
  }
  if (!put.length) { say(`${nosText(out)}은(는) 학급 명단에 없는 번호라 메모를 넣지 않았어요. 번호를 확인해 주세요.`); return; }
  const msg = say([`${nosText(put.map(d => d.no))} 행동특성 메모에 ${list ? '따로 ' : ''}넣었어요.`, ...lines, full.some(x => x.m.masked) ? '이름처럼 보이는 말은 ○○○로 가렸어요.' : '',
    bare.length ? `${nosText(bare)}은(는) 이름·전화번호로 보이는 말을 빼니 남은 글이 없어 넣지 않았어요.` : '',
    out.length ? `${nosText(out)}은(는) 학급 명단에 없는 번호라 넣지 않았어요.` : ''].filter(Boolean).join('\n'),
  { links: [{ label: '행동특성 보기', route: { to: 'hk', no: put[0].no } }] });
  mem.set(msg.id, { undo: put.reverse() }); // 되돌리기는 나중에 넣은 것부터(같은 번호를 두 줄 썼을 때)
  draw();
}
async function viewMemo({ nos = [] }) {
  const hk = SS().hk;
  if (!hk) { say('행동특성 메모를 열지 못했어요.'); return; }
  const out = [];
  for (const no of nos.slice(0, 5)) { const v = await hk.memoOf(no); out.push(`${no}번 메모\n${v && v.trim() ? v.trim() : '(아직 없어요)'}`); }
  // 메모 내용은 채팅 기록에 남기지 않음(이 창에서만 보임)
  say(out.join('\n\n') + (nos.length > 5 ? `\n…5명까지만 보여요.` : ''), { links: [{ label: '행동특성 보기', route: { to: 'hk', no: nos[0] } }] }, { keep: false });
}

/* ---------- Windows 바탕화면 「쌤」 버튼: 누르면 쌤비서 창과 채팅을 엶 ---------- */
// 버튼 창(bubble.js)이 ssam:chat:open에 누른 때를 적고 창을 열면, 이 창은 저장소 알림(또는 창이 앞에 올 때)으로 채팅을 엶
let lastFlag = 0;
function fromBubble() {
  const v = Number(get(FLAG, 0)) || 0;
  if (!v || v === lastFlag || Math.abs(Date.now() - v) > 15000) return;
  lastFlag = v;
  remove(FLAG);
  openChat();
}

/* inbox.js가 부름: receive(파일 받기), pickFiles(파일 고르기 창) */
export function initChat(d = {}) {
  deps = { ...deps, ...d };
  window.addEventListener('storage', e => { if (e.key === 'ssam:' + FLAG && e.newValue) fromBubble(); });
  window.addEventListener('focus', fromBubble);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') fromBubble(); });
  // Esc: 확인 카드(시트)가 떠 있으면 시트만 닫히게(먼저 봄), 3분 둘러보기 말풍선(core/tour.js)에 초점이 있으면 말풍선만.
  // 채팅을 닫으면 그 Esc로 말풍선까지 닫히지 않게 표시함(defaultPrevented — 한 번에 하나씩)
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !isChatOpen()) return;
    const root = document.getElementById('sheetRoot'), pop = document.getElementById('tourPop');
    if (root && root.childElementCount) return;
    if (pop && pop.contains(document.activeElement)) return;
    e.preventDefault();
    closeChat();
  }, true);
  fromBubble();
}
