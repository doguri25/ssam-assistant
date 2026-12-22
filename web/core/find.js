/* 빠른 찾기(스펙 2026-12-23-ux-upgrade-design §1): 머리 줄 [찾기]·Ctrl+K로 열어 화면·바로 하기·저장한 것·학생 번호를 찾아 감.
   규칙은 find-model.js. AI를 부르지 않고(이 컴퓨터 안에서만), 친 글은 저장하지 않음. 못 찾으면 [쌤에게 물어보기]로 채팅에 넘김.
   키보드: ↑↓로 고르고 Enter로 감, Esc로 닫음. 시트(확인 창)가 떠 있을 때는 열지 않음 */
import { MENUS, go } from './shell.js';
import { get } from './store.js';
import { goRoute } from './brief-data.js';
import { RECENT_KEY, screenItems, actionItems, search, idleGroups, plain } from './find-model.js';
import { ico } from './icons.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SS = () => window.SSAM || {};
const FIXED = [...screenItems(MENUS, { rec: '생활기록부' }), ...actionItems()];
let root = null, inp = null, list = null, saved = [], rows = [], at = 0, back = null, tok = 0;

const mod = async p => { try { return await import(p); } catch (e) { return null; } };
const md = d => { const m = /^\d{4}-(\d\d)-(\d\d)/.exec(d || ''); return m ? `${+m[1]}월 ${+m[2]}일` : ''; };
const line = (...xs) => xs.filter(Boolean).join(' · ');
/* 그 화면으로 간 뒤 목록의 그 단추를 누름(목록이 늦게 그려져도 잠깐 기다림). 못 찾으면 화면만 */
async function goClick(menu, tab, sel) {
  go(menu, tab);
  for (let i = 0; i < 12; i++) {
    const b = document.querySelector(`section[data-menu="${menu}"] ${sel}`);
    if (b) { b.click(); return b; }
    await new Promise(r => setTimeout(r, 60));
  }
  return null;
}
const at_ = (a, v) => `[${a}="${CSS.escape(v)}"]`;

/* 저장한 것: 메뉴마다 목록을 읽어 한데 모음(열 때마다 새로). open: 여는 일 */
async function gatherSaved() {
  const [gm, msg, lt, mn, um, am, pu, ev, yr, rp, cp, bg, tr, es] = await Promise.all(['../menus/etc/gongmun-model.js', '../menus/etc/message-model.js', '../menus/etc/letter-model.js', '../menus/etc/minutes-model.js', '../menus/evaluate/unit/unit-model.js',
    '../menus/evaluate/activity/activity-model.js', '../menus/purchase/library.js', '../menus/plan/event-model.js', '../menus/plan/year-model.js', '../menus/plan/report-model.js', '../menus/class/camp-model.js', '../menus/purchase/budget-model.js', '../menus/training/training-model.js', '../menus/evaluate/eval-stage.js'].map(mod));
  const out = [];
  const add = (m, kind, icon, words, fn) => { if (!m) return; try { for (const x of fn(m) || []) if (x && String(x.title || '').trim()) out.push({ group: 'saved', icon, words: `${kind} ${words}`, ...x, sub: line(kind, x.sub), id: `s:${kind}:${x.id}` }); } catch (e) {} };
  add(gm, '공문', 'etc', '제출 기한', m => m.listDocs().map(d => ({ id: d.id, title: d.title || d.name, sub: d.done ? '다 했어요' : d.due ? `기한 ${md(d.due)}` : '', at: d.at, open: () => goRoute({ to: 'gongmun', id: d.id }) })));
  add(msg, '쪽지', 'etc', '메신저', m => m.listMessages().map(x => ({ id: x.id, title: x.title, at: x.at, open: () => goClick('etc', 'message', at_('data-msg-open', x.id)) })));
  add(lt, '가정통신문', 'etc', '학부모 안내장', m => m.listLetters().map(x => ({ id: x.id, title: (x.out && x.out.title) || '', at: x.at, open: () => goClick('etc', 'letter', at_('data-lf-open', x.id)) })));
  add(mn, '회의록', 'etc', '협의록', m => m.listMinutes().map(x => ({ id: x.id, title: x.title, sub: md(x.date), at: x.at, open: () => goRoute({ to: 'minutes', id: x.id }) })));
  add(um, '단원평가', 'evaluate', '시험 채점', m => m.listTests().map(x => ({ id: x.id, title: x.title, sub: line(md(x.date), x.sample ? '예시' : ''), at: x.at, open: () => goRoute({ to: 'unit', id: x.id }) })));
  add(am, '활동지', 'evaluate', '학습지', m => m.listActivities().map(x => ({ id: x.id, title: x.title || (x.meta && x.meta.title), sub: line(x.subject, md(x.date)), at: x.at, open: () => goRoute({ to: 'activity', id: x.id }) })));
  add(es, '평가지 채점', 'evaluate', '수행평가', m => (SS().storeMode && SS().storeMode() === 'db' ? [] : m.mergeSets((get('grs', []) || []).map(id => { const b = get('gr:' + id, null); return b && { ...b, id }; }).filter(Boolean)).map(b => ({ id: b.id, title: b.title, at: b.createdAt, open: () => goRoute({ to: 'gr', id: ((b.parts || [])[0] || b).id }) }))));
  add(pu, '품의', 'purchase', '구입 에듀파인', m => m.listRecent().map(r => ({ id: r.id, title: (r.draft && r.draft.title) || (r.form && r.form.project), sub: r.draft ? '초안 있음' : '', at: r.at, open: () => goClick('purchase', 'recent', at_('data-recent-open', r.id)) })));
  add(pu, '품의 템플릿', 'purchase', '자주 쓰는', m => m.listTemplates().map(t => ({ id: t.id, title: t.name, open: () => go('purchase', 'templates') })));
  add(bg, '예산 사업', 'purchase', '집행 남은 돈', m => m.listProjects().map(p => ({ id: p.id, title: p.name, open: () => go('purchase', 'budget') })));
  add(yr, '연간계획', 'plan', '업무 계획', m => m.listPlans().map(p => ({ id: p.id, title: p.name, sub: `${p.year}학년도`, at: p.updatedAt, open: () => goClick('plan', 'year', at_('data-yp', p.id)) })));
  add(ev, '행사계획', 'plan', '행사', m => m.listEventPlans().map(e => ({ id: e.id, title: e.name, sub: md(e.date), at: e.updatedAt, open: () => goRoute({ to: 'event', id: e.id }) })));
  add(rp, '결과 보고', 'plan', '보고서', m => m.listReports().map(r => ({ id: r.id, title: r.title, at: r.at, open: () => goClick('plan', 'report', at_('data-rp-open', r.id)) })));
  add(cp, '기초학력', 'class', '보충 교실', m => m.listCamps().map(c => ({ id: c.id, title: c.name, open: () => goRoute({ to: 'camp', id: c.id }) })));
  add(tr, '필수연수', 'training', '의무연수 이수증', m => m.listMine().map(x => ({ id: x.id, title: x.name || x.title, open: () => go('training', 'mine') })));
  return out;
}

/* 바로 하기 */
const ACT = {
  month: async () => { const m = await mod('../menus/home/month.js'); if (m) m.openMonth(); },
  yearend: async () => { const m = await mod('../menus/home/yearend.js'); if (m) m.openYearend(); },
  newUnit: async () => { go('evaluate', 'unit'); const m = await mod('../menus/evaluate/unit/unit.js'); if (m) m.startNew(); },
  idea: async () => { go('evaluate', 'activity'); const m = await mod('../menus/evaluate/activity/activity.js'); if (m) m.openIdea(); },
  subject: async () => { const b = await goClick('evaluate', 'gr', '[data-jd="many"][aria-pressed="false"]:not(:disabled)'); if (!b) go('evaluate', 'gr'); },
  backup: () => goSee('settings', 'years', '[data-set="backup"]'),
  size: () => goSee('settings', 'screen', '[data-size-pick]'),
  tour: async () => { const m = await mod('./tour.js'); if (m) m.startTour(); }
};
/* 그 화면으로 가서 그 단추를 누르지는 않고 보이게·초점만 */
async function goSee(menu, tab, sel) {
  go(menu, tab);
  await new Promise(r => setTimeout(r, 60));
  const b = document.querySelector(`section[data-menu="${menu}"] ${sel}`);
  if (b) { b.scrollIntoView({ block: 'center' }); (b.matches('input,button') ? b : b.querySelector('input,button') || b).focus({ preventScroll: true }); }
}
function openStudent(it) {
  if (it.act === 'hk') return goRoute({ to: 'hk', no: it.no });
  if (SS().evalCheck) SS().evalCheck.pyStudents();
  go('evaluate', 'pyeongeo');
  setTimeout(() => { const b = document.querySelector(`#pyRecView [data-pystu="${it.no}"]`); if (b) b.click(); }, 80);
}

/* ---------- 그리기 ---------- */
const recentKeys = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)); } catch (e) { return []; } };
const hereKey = () => { const c = SS().here && SS().here(); return c ? (c.tab ? `${c.menu}/${c.tab}` : c.menu) : ''; };
function draw() {
  const q = inp.value, typed = !!plain(q), cls = get('class', null) || {};
  const groups = typed ? search(q, [...FIXED, ...saved], { student: { count: Number(cls.count) || 0, except: cls.except } }) : idleGroups(FIXED, recentKeys(), hereKey());
  rows = groups.flatMap(g => g.items);
  if (typed) rows.push({ id: 'ask', act: 'ask' });
  at = Math.min(at, Math.max(0, rows.length - 1));
  let i = -1;
  const row = it => { i++; return `<li class="fi-row" role="option" id="fi-${i}" data-fi="${i}" aria-selected="${i === at}"><span class="fi-ic">${ico(it.icon || 'go')}</span><span class="fi-t"><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span></li>`; };
  const none = typed && !groups.length ? '<li class="fi-none" role="presentation">꼭 맞는 것이 없어요. 다른 말로 찾거나 쌤에게 물어보세요.</li>' : '';
  list.innerHTML = groups.map(g => `<li role="presentation"><p class="fi-g" id="fi-g-${g.group}">${esc(g.label)}</p><ul role="group" aria-labelledby="fi-g-${g.group}">${g.items.map(row).join('')}</ul></li>`).join('') + none
    + (typed ? (i++, `<li class="fi-row fi-ask" role="option" id="fi-${i}" data-fi="${i}" aria-selected="${i === at}"><span class="fi-ic">${ico('chat')}</span><span class="fi-t"><b>「${esc(q.trim().slice(0, 40))}」 쌤에게 물어보기</b></span></li>`) : '');
  mark();
}
function mark() {
  for (const el of list.querySelectorAll('[data-fi]')) el.setAttribute('aria-selected', String(+el.dataset.fi === at));
  const cur = list.querySelector(`#fi-${at}`);
  if (cur) { inp.setAttribute('aria-activedescendant', cur.id); cur.scrollIntoView({ block: 'nearest' }); } else inp.removeAttribute('aria-activedescendant');
}
async function run(i) {
  const it = rows[i];
  if (!it) return;
  const q = inp.value.trim();
  close(false);
  if (it.act === 'ask') { const c = await mod('./chat.js'); if (c) { c.openChat(); c.send(q); } return; }
  if (it.group === 'student') return openStudent(it);
  if (it.open) return it.open();
  if (it.route) return go(it.route.menu, it.route.tab);
  if (ACT[it.act]) return ACT[it.act]();
}

export const isFindOpen = () => !!(root && !root.hidden);
export function openFind(text = '') {
  const sheet = document.getElementById('sheetRoot');
  if (isFindOpen() || (sheet && sheet.childElementCount)) return;
  if (!root) mount();
  back = document.activeElement;
  root.hidden = false; at = 0; inp.value = text;
  draw(); inp.focus(); inp.select();
  const my = ++tok;
  gatherSaved().then(l => { if (my === tok) { saved = l; if (isFindOpen() && plain(inp.value)) draw(); } });
}
function close(restore = true) {
  if (!isFindOpen()) return;
  root.hidden = true; tok++; saved = [];
  if (restore && back && back.isConnected) back.focus({ preventScroll: true });
  back = null;
}
function mount() {
  root = document.createElement('div');
  root.id = 'findRoot'; root.className = 'fi-bg'; root.hidden = true;
  root.innerHTML = `<div class="fi" role="dialog" aria-modal="true" aria-label="빠른 찾기">
    <div class="fi-in">${ico('search')}<input id="findInput" type="text" role="combobox" aria-expanded="true" aria-controls="findList" aria-autocomplete="list" aria-label="찾을 말" placeholder="화면·공문·평가·학생 번호 찾기 (예: 주간, 5번, ㅍㅇ)" autocomplete="off" spellcheck="false"><button type="button" class="icon-btn fi-x" aria-label="닫기">${ico('x')}</button></div>
    <ul class="fi-list" id="findList" role="listbox" aria-label="찾은 것"></ul>
    <p class="fi-foot" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> 고르기</span><span><kbd>Enter</kbd> 열기</span><span><kbd>Esc</kbd> 닫기</span></p></div>`;
  document.body.append(root);
  inp = root.querySelector('input'); list = root.querySelector('.fi-list');
  inp.addEventListener('input', () => { at = 0; draw(); });
  root.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (rows.length) { at = (at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length; mark(); } }
    else if (e.key === 'Enter' && e.target === inp) { e.preventDefault(); run(at); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === inp ? root.querySelector('.fi-x') : inp).focus(); }
  });
  root.addEventListener('mousemove', e => { const r = e.target.closest('[data-fi]'); if (r && +r.dataset.fi !== at) { at = +r.dataset.fi; mark(); } });
  root.addEventListener('click', e => {
    if (e.target === root || e.target.closest('.fi-x')) { close(); return; }
    const r = e.target.closest('[data-fi]');
    if (r) run(+r.dataset.fi);
  });
}
document.addEventListener('click', e => { if (e.target.closest('[data-find-open]')) openFind(); });
window.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.code === 'KeyK' || String(e.key).toLowerCase() === 'k')) { e.preventDefault(); if (isFindOpen()) close(); else openFind(); }
}, true);
