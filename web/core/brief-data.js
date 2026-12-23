/* 「오늘 할 일」 자료 모으기와 줄을 누르면 갈 곳 — 「쌤」 채팅 맨 위 목록(chat.js)과 「오늘」 화면(menus/home/home.js)이 같이 씀.
   gather(): 저장소에서 briefing.js에 넘길 것을 모음(AI 없이). goRoute(route): 줄의 route({ to, id?, step?, no? })대로 그 화면으로 */
import { get } from './store.js';
import { go } from './shell.js';
import { listEvents, addDays } from './calendar.js';

const SS = () => window.SSAM || {};
const pad2 = n => String(n).padStart(2, '0');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

export async function gather(t = today()) {
  const mods = await Promise.all(['../menus/etc/gongmun-model.js', '../menus/plan/event-model.js', '../menus/evaluate/unit/unit-model.js', '../menus/evaluate/activity/activity-model.js', '../menus/etc/minutes-model.js', '../menus/purchase/budget-model.js', './years.js', '../menus/training/training-model.js', '../menus/etc/message-model.js', '../menus/evaluate/eval-stage.js', '../menus/class/class-model.js']
    .map(p => import(p).catch(() => null)));
  const [gm, evm, um, am, mm, bm, ym, tm, msg, es, cm] = mods;
  // 보낸 쪽지의 신청·회신 기한(스펙 2026-11-19-yearend-design §3)
  let messages = [];
  try { messages = msg ? msg.deadlineLines(msg.listMessages(), t) : []; } catch (e) { messages = []; }
  // 필수연수 기한·연수 현황판 미제출(스펙 2026-11-18-training-design)
  let trainings = [];
  try { trainings = tm ? tm.briefLines({ mine: tm.listMine(), board: tm.getBoard(), today: t }) : []; } catch (e) { trainings = []; }
  // 예산 집행 마감 알림(스펙 2026-11-18-budget-design): 이 학년도 사업 + 학년도를 바꾼 뒤의 지난 학년도 사업(budget:alerts)
  let budgets = [];
  try { const year = ym.currentYear(t); bm.refreshAlerts(year, t); budgets = bm.briefLines({ projects: bm.listProjects(), ledger: bm.listLedger(), year, today: t, others: bm.otherAlerts(year) }); } catch (e) { budgets = []; }
  const units = um ? um.listTests().slice(0, 15).map(s => { const x = um.getTest(s.id); return x && { id: x.id, title: s.title, date: (x.meta && x.meta.date) || s.date, done: !!x.done, sample: !!(x.meta && x.meta.sample), students: x.students || [] }; }).filter(Boolean) : [];
  const activities = am ? am.listActivities().slice(0, 15).map(s => { const x = am.getActivity(s.id); return x && { id: x.id, title: s.title || (x.meta && x.meta.title), date: (x.meta && x.meta.date) || s.date, done: !!x.done, sample: !!(x.meta && x.meta.sample), students: x.students || [] }; }).filter(Boolean) : [];
  const ids = get('grs', []);
  // 전담 모드의 반 기록은 한 묶음을 한 줄로(누르면 평어가 남은 반으로)
  const noText = s => s && !s.skip && !String(s.text || '').trim();
  const recs = (Array.isArray(ids) ? ids : []).slice(0, es ? 60 : 3).map(id => { const b = get('gr:' + id, null); return b && typeof b === 'object' ? { id, title: b.title, jd: b.jd, students: Array.isArray(b.students) ? b.students : [] } : null; }).filter(Boolean);
  const grs = (es ? es.mergeSets(recs) : recs).slice(0, 3).map(b => ({ id: ((b.parts || []).find(p => p.students.some(noText)) || b).id, title: b.title, students: b.students }));
  // 금요일: 다음 주 주간학습안내를 이미 쓰기 시작했는지(글이 있는 칸)
  const w = get('class:weekly:' + addDays(t, 3), null), filled = v => (typeof v === 'string' ? !!v.trim() : v && typeof v === 'object' ? Object.values(v).some(filled) : false);
  // 다음 주가 모두 방학·쉬는 날이면(겨울방학 금요일마다) 주간학습안내 줄을 내지 않음
  let off = false;
  try { off = !!cm && cm.weekOff(cm.makeCtx(t), addDays(t, 3)); } catch (e) { off = false; }
  return { today: t, budgets, trainings, messages, docs: gm ? gm.listDocs() : [], meetings: mm ? mm.listMinutes() : [], events: listEvents(), plans: evm ? evm.listEventPlans() : [], units, activities, grs, weekly: { started: !!(w && (filled(w.notes) || filled(w.cells))), off } };
}

async function optional(path, name) {
  try { const m = await import(path); return typeof m[name] === 'function' ? m[name] : null; } catch (e) { return null; }
}
/* 그 줄·카드를 보이게 하고 잠깐 표시함(접힌 묶음 안이면 펼침) */
export function spot(el) {
  if (!el) return;
  for (let d = el.closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true;
  el.scrollIntoView({ block: 'center' });
  el.classList.remove('spot'); void el.offsetWidth; el.classList.add('spot');
  setTimeout(() => el.classList.remove('spot'), 1800);
}
export async function goRoute(r) {
  if (!r) return;
  if (r.to === 'gongmun') { go('etc', 'gongmun'); if (r.id) spot(document.querySelector(`section[data-menu="etc"] [data-gm-id="${CSS.escape(r.id)}"]`)); }
  else if (r.to === 'minutes') { const fn = await optional('../menus/etc/minutes.js', 'openMinutes'); if (fn) fn(r.id); else go('etc', 'minutes'); }
  else if (r.to === 'event') {
    go('plan', 'event');
    const b = r.id && document.querySelector(`section[data-menu="plan"] [data-ev="${CSS.escape(r.id)}"]`);
    if (b) b.click();
  }
  else if (r.to === 'year') go('plan', 'year');
  else if (r.to === 'today') go('class', 'today');
  else if (r.to === 'progress') go('class', 'progress');
  else if (r.to === 'weekly') go('class', 'weekly');
  else if (r.to === 'gr') {
    go('evaluate', 'gr');
    // 그 채점 기록으로(전담 모드면 그 묶음의 그 반) — 이미 열려 있으면 다시 열지 않고 결과만 보임(올려 둔 평가지가 비워지지 않게)
    if (r.id && SS().evalCheck) await SS().evalCheck.show(`gr:${encodeURIComponent(r.id)}:`);
  }
  else if (r.to === 'hk') { go('evaluate', 'hk'); if (r.no && SS().hk) SS().hk.select(r.no); }
  else if (r.to === 'unit') { go('evaluate', 'unit'); if (r.id) { try { (await import('../menus/evaluate/unit/unit.js')).openTest(r.id, r.step); } catch (e) {} } }
  else if (r.to === 'activity') { go('evaluate', 'activity'); if (r.id) { try { (await import('../menus/evaluate/activity/activity.js')).openActivity(r.id); } catch (e) {} } }
  else if (r.to === 'purchase') go('purchase', 'recent');
  else if (r.to === 'budget') go('purchase', 'budget');
  else if (r.to === 'training') go('training', r.tab === 'board' ? 'board' : 'mine');
  else if (r.to === 'check') go('evaluate', 'check');
  else if (r.to === 'board') go('evaluate', 'board');
  else if (r.to === 'handover') go('etc', 'handover');
  else if (r.to === 'message') go('etc', 'message');
  else if (r.to === 'multi') { const fn = await optional('../menus/etc/multi.js', 'openMulti'); if (fn) fn(r.view); else go('etc', 'multi'); }
  else if (r.to === 'camp') {
    // id: 그 프로그램을 골라 둠(한 달 달력·학년말 마감 — 지금 고른 다른 프로그램이 열리지 않게)
    if (r.id) { try { const m = await import('../menus/class/camp-model.js'); if (m.getCamp(r.id) && m.currentCampId() !== r.id) m.setCurrentCamp(r.id); } catch (e) {} }
    // date: 그날 출석 칸(한 달 달력의 지난·다가올 수업 줄 — 오늘 출석이 아니라)
    const fn = await optional('../menus/class/camp.js', 'openCamp'); if (fn) fn(r.section, r.date); else go('class', 'camp');
  }
  else if (r.to === 'settings') go('settings', r.tab);
  else if (r.to === 'home') go('home');
}
