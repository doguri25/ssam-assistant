/* 평가 › 활동지 3단계(학생 활동지 올리기)·4단계(채점·확인) (스펙 4.3·4.4).
   스캔 쪽은 이 화면에만 두고 저장하지 않음. 채점은 시작한 활동지 id를 붙들고, 결과는 그 활동지를 다시 읽어 넣음. 학생은 번호만 */
import * as ai from '../../../core/ai.js';
import * as store from '../../../core/store.js';
import { toast } from '../../../core/ui.js';
import { aiRowHTML, pick } from '../../../core/ai-roles.js';
import { reviewJSON, opinionHTML, REVIEW_FAIL } from '../../../core/ai-review.js';
import { runPool } from '../../../core/ai-pool.js';
import { newMeter, useText } from '../../../core/ai-wire.js';
import { readBundle, openBundleCard, needsCard, bundleBoxHTML, onBundle, bundleMsg } from '../../../core/bundle.js';
import { readNos, openNoCheck, openNoWait, rosterAllowed, byNoOrder } from '../../../core/student-no.js';
import { numbersFor, parseNos, renumber, reattachByNo, spreadSkipNos } from '../unit/unit-model.js';
import { arrangePages } from '../unit/unit-pages.js';
import { go } from '../../../core/shell.js';
import { getActivity, getSet, saveSet, listActivities } from './activity-model.js';
import { gradeParts, validGrade, normGrade, mergeMarks, reviewParts, normReview, MARK, LEVEL } from './activity-ai.js';
import { A, registerStep, curAct, commitAct, refresh, render, goStep, esc, SS, getBox, visible, openActivity } from './activity.js';
import { reviewQueue } from './activity-board.js';
import { acceptActivity } from '../eval-stage.js';
import { activityAccuracy, accuracyText } from '../grade-accuracy.js';
import { aiNoteHTML, foldHTML } from '../../../core/ui-parts.js';
import { ask } from '../../../core/ask.js';

/* 세션 상태: 올린 학생 쪽은 한 활동지에만 붙음. idx[i] = i번째 학생의 쪽 번호들. 채점은 한 번에 한 활동지만 */
/* raw: 올린 학생 쪽(정리 전), pages: 모아찍기·뒷면을 정리한 쪽 */
// usedNow: 이 화면을 켠 뒤 채점한 활동지(사용량 줄 앞에 「지난 채점」을 붙이지 않음)
const G = { id: null, raw: [], pages: [], idx: [], run: null, running: new Map(), nosOk: false, usedNow: new Set() };
const MARKS = Object.keys(MARK);
const rosterExcept = () => (store.get('class', null) || {}).except || [];
const fresh = no => ({ no, skip: false, status: 'idle', marks: {}, good: '', next: '', level: '', levelWhy: '' });
const busy = id => !!G.run && G.run.id === id;
const busyOther = id => !!G.run && G.run.id !== id;
// 채점하는 동안 스캔을 바꾸면 채점 중인 학생에게 다른 쪽이 붙거나(같은 활동지) 남은 학생의 쪽이 사라짐(다른 활동지): 끝나거나 멈춘 뒤에
const upBusy = id => (busyOther(id) ? '다른 활동지를 채점하는 중이에요. 그 채점이 끝나거나 멈춘 뒤에 올려 주세요.' : busy(id) ? '채점하는 중이에요. 끝나거나 멈춘 뒤에 다시 올려 주세요.' : '');
/* 이름 칸은 활동지마다 자리가 달라 활동지마다 따로 둠(단원평가와 같게). 채점·번호 읽기는 이 활동지에서 정한 칸만 씀.
   lastMask: 정하지 않은 활동지는 지난 활동지에서 정한 칸을 먼저 보여 줌(편집기 처음 값·쪽 나누기 그림) */
const ownMask = a => !!(a && a.mask && a.mask.length);
const maskOf = a => ({ on: getSet().maskOn !== false, mask: ownMask(a) ? a.mask : [], all: ownMask(a) && !!a.maskAll });
const lastMask = a => { const set = getSet(); return ownMask(a) ? { mask: a.mask, all: !!a.maskAll } : { mask: set.mask || [], all: !!set.maskAll }; };
const hasResult = s => s.status === 'done' || Object.keys(s.marks || {}).length > 0;
const pagesFor = (a, i) => (G.id === a.id && G.idx[i]) || [];

/* ---------- 3단계: 올리기 ---------- */
function split(a, n, per) {
  G.idx = Array.from({ length: n }, (_, i) => Array.from({ length: Math.min(per, G.pages.length - i * per) }, (_, j) => i * per + j));
  if (a.students.length === n) return; // 이미 나눈 학생에 차례대로 다시 붙임 (번호로 맞춘 활동지는 번호를 다시 읽을 때 번호로 붙임)
  delete a.noOrdered;
  a.students = numbersFor(n, [...rosterExcept(), ...(a.absent || [])]).map(fresh);
}
/* onCancel: 학생 수가 달라 묻는 창을 닫으면(새로 나누지 않음) 부름 */
export function loadPages(id, pages, raw = pages, onCancel = null) {
  const a = id === (curAct() && curAct().id) ? curAct() : getActivity(id);
  if (!a || !pages.length) return;
  const why = upBusy(id);
  if (why) { SS().files.freePages([...pages, ...raw].filter(p => !G.pages.includes(p) && !G.raw.includes(p))); toast(why, 5000); return; }
  const per = Math.max(1, getSet().pagesPer | 0), n = Math.ceil(pages.length / per);
  const apply = () => {
    // 정리 전 쪽과 정리한 쪽은 같은 것을 함께 쓸 수 있어, 새로 쓰는 쪽은 남기고 버림
    const keep = new Set([...pages, ...raw]);
    if (G.id && G.pages !== pages) SS().files.freePages([...G.pages, ...G.raw].filter(p => !keep.has(p)));
    G.id = id; G.pages = pages; G.raw = raw; G.nosOk = false;
    split(a, n, per);
    commitAct(a); refresh(id);
  };
  if (a.students.length && a.students.length !== n && a.students.some(s => s.status === 'done')) {
    let ok = false;
    SS().openSheet(`<h3>학생 수가 달라요</h3><p class="muted" style="margin:0">채점한 학생은 ${a.students.length}명인데 새 스캔은 ${n}명이에요. 새로 나누면 채점한 결과가 지워져요.</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="acRedoOk">새로 나누기</button></div>`,
    sh => sh.querySelector('#acRedoOk').addEventListener('click', () => { ok = true; a.students = []; SS().closeSheet(); apply(); }));
    const root = document.getElementById('sheetRoot');
    if (onCancel && root) { const obs = new MutationObserver(() => { if (!root.querySelector('#acRedoOk')) { obs.disconnect(); if (!ok) onCancel(); } }); obs.observe(root, { childList: true, subtree: true }); }
    return;
  }
  apply();
}
/* 모아찍기(한 면에 2쪽)는 왼쪽·오른쪽으로 자르고, 양면 스캔의 거꾸로 나온 뒷면은 돌림(단원평가와 같은 정리) */
const arrange = raw => { const s = getSet(); return arrangePages(raw, { twoUp: !!s.twoUp, flipBack: !!s.flipBack }); };
async function placeScans(id, raw) {
  let pages;
  try { pages = await arrange(raw); } catch (e) { toast('스캔을 나누지 못했어요. 다시 올려 주세요.', 5000); return; }
  loadPages(id, pages, raw);
}
async function putScans(files) {
  const a0 = curAct();
  if (!a0) return;
  const id = a0.id;
  if (upBusy(id)) { toast(upBusy(id), 5000); return; }
  bundleMsg('act3', '읽는 중…');
  let b;
  try { b = await readBundle(files, { say: m => bundleMsg('act3', m), mask: lastMask(a0).mask, expect: 'student' }); }
  catch (e) { bundleMsg('act3', ''); toast(e && e.message === 'PDFJS' ? 'PDF를 읽는 도구를 불러오지 못했어요. 인터넷 연결을 확인하거나 사진으로 올려 주세요.' : '파일을 읽지 못했어요.', 6000); return; }
  bundleMsg('act3', '');
  if (needsCard(b)) { const r = await openBundleCard(b, { what: '학생 활동지' }); if (!r) { SS().files.freePages(b.pages); return; } b = r; }
  const crit = [], stu = [];
  b.pages.forEach((p, i) => (b.roles[i] === 'student' ? stu : crit).push(p));
  if (crit.length) { if (A.critFor !== id) { SS().files.freePages(A.critPages); A.critPages = []; } A.critFor = id; A.critPages = [...A.critPages, ...crit]; }
  if (!stu.length) { toast('학생 쪽이 없어요. 정답·교사용 쪽은 기준 그림으로 넣었어요.', 6000); return; }
  await placeScans(id, stu);
}
onBundle('act3', files => { if (A.view === 'act' && A.step === 3) putScans(files); });
/* 떠 있는 버튼의 학생 답안 스캔 → 「활동지 채점」(단원평가 받는 곳이 SSAM.activityInbox로 부름): 기준을 확정하고 아직 확정(마침)하지 않은 활동지,
   늦은 것 먼저. 예시 활동지는 그것만 있을 때만. 고르면 그 활동지 3단계에 스캔을 넣음(이름 칸·학생 나눔을 보고 채점) */
function gradable() {
  const l = listActivities().filter(s => !s.done).map(s => getActivity(s.id)).filter(a => a && a.confirmed && a.items.length), real = l.filter(a => !a.meta.sample);
  return real.length ? real : l;
}
SS().activityInbox = {
  list: () => gradable().map(a => [a.id, [a.meta.title || '활동지', a.meta.subject, a.meta.date, a.students.some(s => s.status === 'done') ? `${a.students.filter(s => s.status === 'done').length}명 채점함` : '채점 전'].filter(Boolean).join(' · ')]),
  async put(id, files) {
    if (!getActivity(id)) return '그 활동지를 찾지 못했어요.';
    if (busy(id)) return '그 활동지를 채점하는 중이에요. 끝난 뒤에 다시 넣어 주세요.';
    if (busyOther(id)) return '다른 활동지를 채점하는 중이에요. 그 채점이 끝나거나 멈춘 뒤에 다시 넣어 주세요.';
    go('evaluate', 'activity');
    openActivity(id, 3);
    await putScans(files);
    return '';
  }
};

function openMask(a) {
  const shots = a.students.map((s, i) => ({ s, pg: pagesFor(a, i) })).filter(x => !x.s.skip && x.pg.length).map(x => ({ url: G.pages[x.pg[0]].url, label: `${x.s.no}번 첫 쪽` }));
  if (!shots.length || !SS().openMaskEditor) { toast('학생 활동지를 먼저 올려 주세요.'); return; }
  const m = lastMask(a);
  SS().openMaskEditor({ shots, mask: m.mask, all: m.all, what: '활동지', save: (mask, all) => {
    const a2 = getActivity(a.id) || a;
    a2.mask = mask; a2.maskAll = all; commitAct(a2);
    saveSet({ ...getSet(), mask, maskAll: all });
    render();
  } });
}
function openNoBox(a, then) {
  const shots = a.students.map((s, i) => ({ s, pg: pagesFor(a, i) })).filter(x => x.pg.length).map(x => ({ url: G.pages[x.pg[0]].url, label: `${x.s.no}번 첫 쪽` }));
  if (!shots.length || !SS().openMaskEditor) return;
  SS().openMaskEditor({ kind: 'no', shots, mask: a.noBox ? [a.noBox] : [], all: false, what: '활동지', save: mask => {
    const a2 = getActivity(a.id) || a;
    if (mask.length) a2.noBox = mask[mask.length - 1]; else delete a2.noBox;
    commitAct(a2); render();
    if (then && a2.noBox) then();
  } });
}
/* 적힌 번호로 학생 맞추기: 번호 칸만 읽어 확인 표 → 번호 차례로 학생·쪽을 늘어놓음 */
async function matchNos(a, then) {
  if (!a.noBox) { toast('학생이 번호를 쓰는 칸을 먼저 정해 주세요.', 5000); openNoBox(a, () => matchNos(getActivity(a.id), then)); return; }
  // 「채점 안 함」 학생은 번호를 묻지 않음. 단 번호로 맞춘 적이 있는 활동지에 다시 올린 스캔은 걷은 순서라
  // 자리와 학생이 따로 놀아(「채점 안 함」 학생 자리에 다른 학생 쪽이 옴) 쪽이 있는 자리는 모두 읽음
  const list = a.students.map((s, i) => ({ i, pg: pagesFor(a, i) })).filter(x => x.pg.length && (a.noOrdered || !a.students[x.i].skip));
  if (!list.length) return;
  const pages0 = G.pages, wait = openNoWait();
  let r;
  try { r = await readNos(list.map(x => G.pages[x.pg[0]]), { box: a.noBox, mask: maskOf(a).on ? maskOf(a).mask : [], signal: wait.signal }); }
  catch (e) { if (wait.gone()) return; wait.close(); toast(e && e.code === 'NO_AI' ? '설정 › AI에서 키를 넣어 주세요' : ai.errorMessage(e && e.code, e), 6000); return; }
  if (wait.gone() || G.pages !== pages0) return;
  // 다시 올린 스캔(걷은 차례)은 「채점 안 함」 자리를 몰라 모두 읽음: 번호가 없는 빈 답안지 줄은 비워 두면 「채점 안 함」으로
  openNoCheck({ rows: list.map((x, k) => ({ crop: r.crops[k], ...r.nos[k] })), allowed: rosterAllowed(), blank: a.noOrdered ? '번호 없음 · 채점 안 함으로 둬요' : '', onOk: nos => {
    if (G.id !== a.id || G.pages !== pages0 || busy(a.id)) { toast('번호를 읽는 동안 학생 스캔이 바뀌었어요. [채점 시작]을 다시 눌러 주세요.', 6000); return; }
    const a2 = getActivity(a.id) || a, order = byNoOrder(nos), inList = new Set(list.map(x => x.i));
    let head, tail, tailIdx;
    if (a2.noOrdered) {
      // 번호로 맞춘 적이 있는 활동지에 다시 올린 스캔은 걷은 순서: 결과는 자리가 아니라 번호로 이어 붙임(단원평가와 같게)
      head = reattachByNo(a2.students, nos, order, fresh, hasResult);
      const used = new Set(head);
      // 이번에 읽히지 않은 학생 중 결과가 있거나(결석 등) 「채점 안 함」인 학생은 뒤에 남김
      const rest = a2.students.map((s, i) => ({ s, i })).filter(x => !used.has(x.s) && (x.s.skip || hasResult(x.s)));
      tail = rest.map(x => x.s); tailIdx = rest.map(x => (x.s.skip && !inList.has(x.i) && G.idx[x.i]) || []);
    } else {
      head = order.map(k => a2.students[list[k].i]);
      const rest = a2.students.map((s, i) => ({ s, i })).filter(x => !inList.has(x.i));
      tail = rest.map(x => x.s); tailIdx = rest.map(x => G.idx[x.i] || []);
    }
    a2.students = [...order.map((k, j) => ({ ...head[j], no: nos[k] ?? head[j].no })), ...tail];
    // 「채점 안 함」 자리가 스캔 차례 번호를 그대로 가져 읽은 번호와 겹치지 않게
    spreadSkipNos(a2.students, (store.get('class', null) || {}).count);
    G.idx = [...order.map(k => G.idx[list[k].i]), ...tailIdx];
    a2.noOrdered = true;
    G.nosOk = true; commitAct(a2); refresh(a.id); then();
  } });
}

/* 스캔 설정(자주 안 바꿈) 요약 한 줄 */
const scanSum = set => `스캔: 학생당 ${Math.max(1, set.pagesPer | 0)}쪽 · 한 면에 ${set.twoUp ? '2쪽(모아찍기)' : '1쪽'} · 뒷면 ${set.flipBack ? '거꾸로' : '그대로'}`;
function step3HTML(a) {
  const set = getSet(), m = maskOf(a), mine = G.id === a.id && G.pages.length;
  const n = a.students.filter(s => !s.skip).length;
  return `<div class="yp-card"><h3>학생 활동지</h3>
      ${bundleBoxHTML('act3', '반 전체 스캔 PDF·사진을 넣어요. 정답·교사용·빈 활동지 쪽이 섞여 있으면 알아서 나눠요')}
      ${foldHTML({ key: 'act-scan', summary: scanSum(set), body: `<div class="act-set">
        <label class="yp-f"><span class="lab">학생당 쪽 수</span><input class="field" type="number" id="acPer" min="1" max="6" value="${Math.max(1, set.pagesPer | 0)}"></label>
        <label class="switch"><input type="checkbox" id="acTwoUp"${set.twoUp ? ' checked' : ''}>모아찍기(한 면에 2쪽)</label>
        <label class="switch"><input type="checkbox" id="acFlipBack"${set.flipBack ? ' checked' : ''}>양면 스캔 뒷면이 거꾸로</label></div>` })}
      <div class="act-set">
        <label class="switch"><input type="checkbox" id="acMaskOn"${m.on ? ' checked' : ''}>이름 칸 가리기</label>
        <button class="btn text" type="button" data-ac="mask">이름 칸 정하기</button><span class="muted">${m.mask.length ? '정해 둠' : (set.mask || []).length ? '아직 정하지 않음(지난 칸을 먼저 보여 드려요)' : '아직 정하지 않음'}</span>
        <label class="switch"><input type="checkbox" id="acByNo"${a.byNo ? ' checked' : ''}>적힌 번호로 학생 맞추기</label>
        ${a.byNo ? `<button class="btn text" type="button" data-ac="noBox">번호 칸 정하기</button>` : ''}
      </div>
      ${a.byNo ? '' : `<div class="row"><label class="cls-inline">결석 번호 <input class="field" id="acAbsent" value="${esc((a.absent || []).join(', '))}" placeholder="예: 5, 12" aria-describedby="acAbsentNote"></label>
        <span class="muted" id="acAbsentNote">활동지를 내지 않은 학생 번호를 적으면 그 번호를 건너뛰고 뒤 번호가 한 칸씩 밀려요.</span></div>`}
      <p class="muted" id="acStus">${mine ? `쪽 ${G.pages.length}장 · 학생 ${n}명` : a.students.length ? `학생 ${n}명 · 스캔은 이 화면에만 있어서, 채점하려면 다시 올려 주세요` : '아직 올린 학생 활동지가 없어요.'}</p>
      ${a.students.length ? `<ul class="ac-stus">${a.students.map((s, i) => `<li><label><input type="checkbox" data-skip="${i}"${s.skip ? '' : ' checked'}> ${s.no}번</label></li>`).join('')}</ul>` : ''}
    </div>
    <div class="row act-next"><button class="btn primary" type="button" data-ac="toGrade"${a.students.length ? '' : ' disabled'}>다음: 채점</button></div>`;
}
registerStep(3, {
  html: step3HTML,
  bind: (box, a) => { if (A.pending && A.pending.id === a.id) { const p = A.pending.pages; A.pending = null; setTimeout(() => placeScans(a.id, p), 0); } }
});

/* ---------- 4단계: 채점 ---------- */
async function imagesFor(a, i) {
  const m = maskOf(a), pg = pagesFor(a, i), out = [];
  for (let j = 0; j < pg.length; j++) out.push(await SS().files.pageImage(G.pages[pg[j]], m.on && m.mask.length && (m.all || j === 0) ? m.mask : null));
  return out;
}
const STOP = ['auth', 'quota'];
/* 채점에 쓰는 문항·기준. 채점하는 동안 2단계에서 바뀌면(문항 빼기·정답 고치기) 옛 번호·옛 기준의 답이라 쓰지 않음 */
const itemsSig = a => JSON.stringify(a.items.map(it => [it.no, it.type, it.ask, it.answer, it.ok, it.part].map(v => v || '')));
async function gradeOne(id, i, meter) {
  const a0 = getActivity(id), no = a0 && a0.students[i] && a0.students[i].no;
  if (no == null) return;
  const ctrl = new AbortController();
  G.running.set(i, ctrl); refresh(id);
  try {
    const images = await imagesFor(a0, i);
    if (!images.length) throw { code: 'no_scan' };
    // 공통(지시·문항과 기준)을 앞에 두어 학생마다 캐시 → 학생 그림 → 학생 글
    const parts = gradeParts(a0, images.length);
    const v = await ai.generateJSON(parts.own, { shared: { text: parts.shared }, images, signal: ctrl.signal, valid: validGrade, task: 'grade', meter });
    const r = normGrade(v, a0.items);
    const a = getActivity(id), s = a && a.students[i];
    if (!s || s.no !== no) return;
    if (itemsSig(a) !== itemsSig(a0)) { // 지난 결과가 있으면 「다시 채점」, 없으면 대기 그대로
      if (s.status === 'done') { s.stale = true; commitAct(a); }
      if (G.run && G.run.id === id) G.run.changed = true;
      return;
    }
    // 선생님이 고친 칸은 그대로, AI가 새로 매긴 칸은 처음 값(ai0)도 기억
    s.marks = mergeMarks(a.items, s.marks, r.marks);
    // 선생님이 고친 잘한 점·더 해 볼 점도 그대로(비운 칸은 AI 글로 채움)
    for (const f of ['good', 'next']) if (!(s[f + 'Manual'] && s[f])) { s[f] = r[f]; delete s[f + 'Manual']; }
    if (!s.levelManual) { s.level = r.level; s.levelWhy = r.levelWhy; }
    s.status = 'done'; s.stale = false; s.err = ''; delete s.rvErr;
    // 저장 공간이 꽉 차면 남은 학생은 부르지 않음(AI를 불러도 결과를 버리게 되므로 — 단원평가와 같게)
    if (!commitAct(a) && G.run && G.run.id === id) { G.run.stop = true; G.run.queue = []; return; }
    refresh(id);
    await reviewOne(id, i, no, images, ctrl.signal, meter);
  } catch (e) {
    if (ctrl.signal.aborted) return;
    // AI 한도: 실패로 두지 않고 풀이 다시 줄에 넣고 쉬었다가 이어 감
    if (e && e.code === 'rate_limited' && G.run && G.run.id === id && !G.run.stop) return e.retryAfter > 0 ? { rate: e.retryAfter * 1000 } : 'rate'; // AI가 알려 준 기다릴 시간(초)
    const a = getActivity(id), s = a && a.students[i];
    const why = e && e.code === 'no_scan' ? '스캔이 없어요. 3단계에서 다시 올려 주세요' : e && e.code === 'bad_json' ? 'AI 답을 읽지 못했어요' : ai.errorMessage(e && e.code, e);
    // 이미 채점한 학생을 다시 채점하다 실패하면 지난 표시는 그대로 두고 「다시 채점」과 까닭만(표시가 모두 사라지던 것)
    if (s && s.no === no) { if (s.status === 'done') s.stale = true; else s.status = 'error'; s.err = why; commitAct(a); }
    if (e && STOP.includes(e.code) && G.run && G.run.id === id && !G.run.stop) {
      G.run.stop = true; G.run.queue = [];
      toast(`채점을 멈췄어요. ${why} 남은 학생은 [채점 시작]으로 이어서 해요.`, 9000);
    }
  } finally { if (G.running.get(i) === ctrl) G.running.delete(i); refresh(id); }
}
/* 검토 AI(업무별 AI 「채점」 검토): 노란 칸만 같은 그림으로 다시 봄. 다르면 칸에 rv(두 의견) */
async function reviewOne(id, i, no, images, signal, meter) {
  if (!pick('grade', 'review')) return;
  const a = getActivity(id), s = a && a.students[i];
  if (!s) return;
  const cells = a.items.filter(it => s.marks[it.no] && s.marks[it.no].chk && !s.marks[it.no].manual).map(it => ({ no: it.no, ...s.marks[it.no] }));
  if (!cells.length) return;
  const parts = reviewParts(a, cells);
  const v = await reviewJSON('grade', parts.own, { shared: { text: parts.shared }, images, signal, valid: x => Array.isArray(x) || !!(x && Array.isArray(x.items)), meter });
  if (!v || signal.aborted || v.error === 'cancelled') return; // 멈추기는 검토 실패가 아님
  const a2 = getActivity(id), s2 = a2 && a2.students[i];
  if (!s2 || s2.no !== no || itemsSig(a2) !== itemsSig(a)) return;
  if (v.error) { s2.rvErr = 1; commitAct(a2); refresh(id); return; }
  for (const r of normReview(v, cells.map(c => c.no))) { const c = s2.marks[r.no]; if (c && r.mark !== c.mark) c.rv = { mark: r.mark, why: r.why }; }
  commitAct(a2); refresh(id);
}
async function gradeAll(id) {
  const a = getActivity(id);
  if (!a || busy(id)) return;
  if (busyOther(id)) { toast('다른 활동지를 채점하는 중이에요. 끝나거나 멈춘 뒤에 채점해 주세요.', 5000); return; }
  if (G.id !== id || !G.pages.length) { toast('스캔이 없어요. 3단계에서 학생 활동지를 올려 주세요.', 5000); return; }
  if (!ai.ready()) { toast('설정 › AI에서 키를 넣어 주세요', 5000); return; }
  const m = maskOf(a);
  // 지난 활동지에서 정한 칸은 양식이 다르면 이름을 가리지 못해, 이 활동지에서 확인받음(편집기에 먼저 보여 줌)
  if (m.on && !m.mask.length) { toast(lastMask(a).mask.length ? '이 활동지의 이름 칸을 먼저 정해 주세요. 지난 활동지에서 정한 칸을 먼저 보여 드려요. 이 활동지에서도 이름이 가려지는지 확인해 주세요.' : '이름 칸을 먼저 정해 주세요(가리지 않으려면 3단계에서 「이름 칸 가리기」를 꺼요).', 7000); openMask(a); return; }
  if (a.byNo && !G.nosOk) { matchNos(a, () => gradeAll(id)); return; }
  // 이번 스캔에 쪽이 없는 학생(번호로 맞출 때 읽히지 않은 학생)은 지난 결과를 「스캔이 없어요」로 덮지 않게 뺌
  const queue = a.students.map((s, i) => ({ s, i })).filter(x => !x.s.skip && (x.s.status !== 'done' || x.s.stale) && (pagesFor(a, x.i).length || !hasResult(x.s))).map(x => x.i);
  if (!queue.length) { againAll(a); return; }
  // 이 채점만의 표: 멈춘 앞 채점의 일꾼이 늦게 돌아와도 새 채점의 학생을 가져가거나 새 채점을 끝내지 않게
  const run = G.run = { id, queue, stop: false, wait: false }, meter = newMeter(), acc = ai.isAccount();
  refresh(id);
  // 처음 3명(Claude 계정은 2명), 잘되면 4명까지, 한도면 줄이고 20초 쉬었다가 이어 감(스펙 2026-11-03 4장)
  const r = await runPool(run, i => (G.run === run ? gradeOne(id, i, meter) : null), { start: acc ? 2 : 3, max: acc ? 2 : 4, warm: true, onWait: on => { run.wait = on; refresh(id); } });
  if (r.gaveUp && G.run === run) toast(`채점을 멈췄어요. ${ai.errorMessage('rate_limited')} 남은 학생은 [채점 시작]으로 이어서 해요.`, 9000);
  if (run.changed && G.run === run && !r.gaveUp) toast('채점하는 동안 문항이나 기준이 바뀌었어요. 그때 채점하던 학생은 다시 채점해 주세요.', 9000);
  const tot = meter.total(), a2 = getActivity(id);
  if (a2 && (tot.sent || tot.out)) { a2.aiUse = { at: Date.now(), ...tot }; G.usedNow.add(id); commitAct(a2); }
  if (G.run === run) G.run = null;
  refresh(id);
}
/* 모두 채점한 활동지에서 [남은 학생·다시 채점]: 스캔을 잘못 넣어 같은 학생 수로 다시 올렸을 때도 점수가 앞 스캔 것으로 남지 않게,
   물은 뒤 스캔이 있는 학생을 「다시 채점」으로 두고 채점(단원평가의 [모두 다시 채점]과 같게 — 멈추면 남은 학생만 이어서) */
async function againAll(a) {
  const has = b => b.students.filter((s, i) => !s.skip && pagesFor(b, i).length), n = has(a).length;
  if (!n) { toast('채점할 학생이 없어요. 고칠 칸을 눌러 바꿀 수 있어요.', 5000); return; }
  if (!(await ask({ title: '모두 다시 채점할까요?', text: `지금 올린 스캔으로 학생 ${n}명을 다시 채점해요. 선생님이 고친 칸·글·수준은 그대로 둬요.`, ok: '다시 채점', danger: false }))) return;
  const b = getActivity(a.id);
  if (!b || G.id !== a.id || G.run) return;
  has(b).forEach(s => { if (s.status === 'done') s.stale = true; });
  if (commitAct(b)) gradeAll(a.id);
}
function stopGrading() {
  if (!G.run) return;
  G.run.stop = true; G.run.queue = [];
  for (const c of G.running.values()) c.abort();
  G.running.clear(); G.run = null; render();
}

const cellBtn = (s, it) => {
  if (s.status !== 'done') return '<td class="ac-c">-</td>';
  const c = (s.marks && s.marks[it.no]) || {};
  return `<td class="ac-c"><button type="button" class="ac-cell mark-${c.mark || 'none'}${c.chk ? ' chk' : ''}${c.rv ? ' rv' : ''}${c.manual ? ' manual' : ''}" data-cell="${s.no}|${it.no}" title="${esc([c.read, c.why].filter(Boolean).join(' · '))}" aria-label="${s.no}번 ${it.no}번 ${MARK[c.mark] || '표시 없음'}">${MARK[c.mark] || '?'}</button></td>`;
};
function step4HTML(a) {
  const running = busy(a.id), ready = G.id === a.id && G.pages.length > 0;
  const done = a.students.filter(s => s.status === 'done').length, todo = a.students.filter(s => !s.skip && (s.status !== 'done' || s.stale)).length;
  const chk = a.students.reduce((n, s) => n + Object.values(s.marks || {}).filter(c => c.chk).length, 0);
  const rows = a.students.filter(s => !s.skip).map(s => {
    const i = a.students.indexOf(s), st = G.running.has(i) && busy(a.id) ? '<span class="spin"></span>' : s.err ? `<span class="act-warn">${esc(s.err)}</span>` : '';
    return `<tr data-row="${s.no}"${A.focusNo === s.no ? ' class="ac-row-on"' : ''}><td class="ac-no">${s.no}번${s.stale ? ' <span class="chip ac-stale">다시 채점</span>' : ''}${st}${s.rvErr ? `<span class="rv-fail">${REVIEW_FAIL}</span>` : ''}</td>${a.items.map(it => cellBtn(s, it)).join('')}
      <td><select class="field" data-level="${s.no}" aria-label="${s.no}번 수준"><option value="">-</option>${Object.entries(LEVEL).map(([k, l]) => `<option value="${k}"${s.level === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><input class="field" data-good="${s.no}" value="${esc(s.good)}" aria-label="${s.no}번 잘한 점"></td><td><input class="field" data-next="${s.no}" value="${esc(s.next)}" aria-label="${s.no}번 더 해 볼 점"></td></tr>`;
  }).join('');
  return `<div class="yp-card"><h3>채점·확인</h3>${aiRowHTML('grade')}
      <div class="row"><button class="btn primary" type="button" data-ac="grade"${running || !ready ? ' disabled' : ''}>${done ? `남은 학생·다시 채점 (${todo}명)` : '채점 시작'}</button>${running ? `<button class="btn" type="button" data-ac="stop">멈추기</button><span class="muted"><span class="spin"></span> 채점하는 중…</span>${G.run && G.run.id === a.id && G.run.wait ? '<b class="warn">AI 한도에 걸려 잠깐 쉬어요</b>' : ''}` : ''}</div>
      ${a.aiUse && useText(a.aiUse) ? `<p class="muted" id="acAiUse">${G.usedNow.has(a.id) ? '' : '지난 채점 '}${esc(useText(a.aiUse))}</p>` : ''}
      ${!ready ? '<p class="muted">스캔이 이 화면에 없어요. 3단계에서 학생 활동지를 올리면 채점할 수 있어요. 채점한 결과는 그대로 고칠 수 있어요.</p>' : ''}
      ${aiNoteHTML('채점 AI에는 학생 활동지 그림(정한 이름 칸은 가려요)과 문항·기준만 보내요. 학생 번호·이름은 보내지 않아요.')}
      ${chk ? `<div class="row ac-chk-row"><p class="muted" style="margin:0">노란 칸 ${chk}개는 AI가 확신하지 못했거나 앱 판정과 달라요. 눌러서 확인해 주세요.</p>${reviewQueue(a).length ? `<button class="btn" type="button" data-ac="review">확인할 것만 보기</button>` : ''}${running ? '' : '<button class="btn" type="button" data-ac="quickFinish" title="확인할 칸은 쌤비서가 매긴 대로 두고 확정해요">바로 마치기</button>'}</div>` : ''}
      ${done ? `<p class="muted act-acc" id="acAcc">${esc(accuracyText(activityAccuracy(a), { finished: a.done, graded: true }))}</p>` : ''}
      <div class="ac-grid-wrap"><table class="ac-grid" id="acGrid"><thead><tr><th>번호</th>${a.items.map(it => `<th title="${esc(it.ask)}">${it.no}</th>`).join('')}<th>수준</th><th>잘한 점</th><th>더 해 볼 점</th></tr></thead><tbody>${rows}</tbody></table></div>
    </div>
    <div class="row act-next"><button class="btn primary" type="button" data-ac="toResults"${done ? '' : ' disabled'}>다음: 결과</button></div>`;
}
/* 한눈에 카드에서 온 학생(A.focusNo): 그 줄을 보이게 하고 첫 칸에 초점(한 번만) */
function focusRow(box) {
  const no = A.focusNo;
  if (no == null) return;
  A.focusNo = null;
  const row = box.querySelector(`#acGrid tr[data-row="${no}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'center' });
  const first = row.querySelector('.ac-cell, select, input');
  if (first) first.focus({ preventScroll: true });
}
registerStep(4, { html: step4HTML, bind: focusRow });

/* 칸 고치기: ○·△·×·안 함, 읽은 답. 검토 의견이 있으면 두 의견 */
function openCell(no, itemNo) {
  const a = curAct(), s = a && a.students.find(x => x.no === no), it = a && a.items.find(x => x.no === itemNo);
  if (!s || !it) return;
  const c = (s.marks && s.marks[itemNo]) || {};
  let sel = c.mark || '', rv = c.rv || null;
  SS().openSheet(`<div id="acCellSheet" class="ac-cell-sheet"><h3>${no}번 · ${itemNo}번 문항</h3>
      <p class="muted" style="margin:0">${esc(it.ask)} · ${['choice', 'match', 'short'].includes(it.type) ? '정답' : '예시'}: ${esc(it.answer || '-')}${it.ok ? ` · ○ 기준: ${esc(it.ok)}` : ''}</p>
      <label class="yp-f"><span class="lab">읽은 답</span><input class="field" id="acCellRead" value="${esc(c.read)}" autocomplete="off"></label>
      ${c.why ? `<p class="muted" style="margin:0">AI 까닭: ${esc(c.why)}</p>` : ''}
      <div id="acCellRv">${rv ? opinionHTML({ title: '검토 AI', main: MARK[c.mark] || '-', alt: MARK[rv.mark], why: rv.why, use: 'rv', keep: 'rv' }) : ''}</div>
      <div class="seg ac-marks" role="group" aria-label="표시">${MARKS.map(m => `<button type="button" data-set-mark="${m}" aria-pressed="${m === sel}">${MARK[m]}</button>`).join('')}</div>
      <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="acCellOk">저장</button></div></div>`, sh => {
    const press = () => sh.querySelectorAll('[data-set-mark]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.setMark === sel)));
    sh.addEventListener('click', e => {
      const b = e.target.closest('[data-set-mark]');
      if (b) { sel = b.dataset.setMark; press(); return; }
      if (e.target.closest('[data-rv-use]') && rv) { sel = rv.mark; rv = null; press(); sh.querySelector('#acCellRv').innerHTML = ''; return; }
      if (e.target.closest('[data-rv-keep]')) { rv = null; sh.querySelector('#acCellRv').innerHTML = ''; }
    });
    sh.querySelector('#acCellOk').addEventListener('click', () => {
      if (!saveCell(no, itemNo, { mark: sel, read: sh.querySelector('#acCellRead').value }, c)) return;
      SS().closeSheet(); render();
    });
  });
}
/* [바로 마치기](4단계·채점 확인 화면): 선생님이 확인하지 않은 칸은 쌤비서가 매긴 대로 두고 [확정] → 결과(5단계). 마쳤으면 true */
export function quickFinish() {
  const a = curAct();
  if (!a) return false;
  if (busy(a.id)) { toast('채점하는 중에는 마칠 수 없어요. 채점이 끝난 뒤에 눌러 주세요'); return false; }
  const n = acceptActivity(a);
  a.done = true;
  if (!commitAct(a)) return false;
  A.view = 'act'; A.step = 5; render();
  toast(n ? `확인할 칸 ${n}개는 쌤비서가 매긴 대로 두고 확정했어요. 칸을 눌러 언제든 고칠 수 있어요` : '확정했어요. 학생별 모아 보기에 남아요', 6000);
  return true;
}
/* 칸 정하기(4단계 칸 고치기 창·채점 확인 화면이 같이 씀): 선생님이 정한 칸(manual), 노란 칸·검토 의견은 지움.
   base: 고치기 시작할 때의 칸(없으면 지금 칸) */
export function saveCell(no, itemNo, { mark, read }, base) {
  const a = curAct(), s = a && a.students.find(x => x.no === no);
  if (!s) return false;
  const c = base || (s.marks && s.marks[itemNo]) || {};
  const nc = { ...c, read: String(read == null ? c.read || '' : read).trim().slice(0, 120), mark, manual: true, chk: false };
  delete nc.rv;
  s.marks = { ...s.marks, [itemNo]: nc };
  commitAct(a);
  return true;
}
/* 잘한 점·더 해 볼 점 고치기(4단계 표·채점 확인 화면): 선생님이 고친 글은 다시 채점해도 그대로 */
export function saveNote(no, field, value) {
  const a = curAct(), s = a && a.students.find(x => x.no === no);
  if (!s || !['good', 'next'].includes(field)) return false;
  s[field] = value; s[field + 'Manual'] = true;
  commitAct(a);
  return true;
}

/* ---------- 누르기·입력 ---------- */
const mine = e => { const box = getBox(); return box && box.contains(e.target) && visible() && A.view === 'act' && (A.step === 3 || A.step === 4); };
document.addEventListener('click', e => {
  if (!mine(e)) return;
  const a = curAct();
  if (!a) return;
  const cell = e.target.closest('[data-cell]');
  if (cell) { const [no, it] = cell.dataset.cell.split('|').map(Number); openCell(no, it); return; }
  const b = e.target.closest('[data-ac]');
  if (!b) return;
  const act = b.dataset.ac;
  if (act === 'toGrade') goStep(4);
  else if (act === 'toResults') goStep(5);
  else if (act === 'quickFinish') quickFinish();
  else if (act === 'mask') openMask(a);
  else if (act === 'noBox') openNoBox(a);
  else if (act === 'grade') gradeAll(a.id);
  else if (act === 'stop') stopGrading();
});
document.addEventListener('change', e => {
  if (!mine(e)) return;
  const a = curAct(), el = e.target;
  if (!a) return;
  if (el.id === 'acPer') {
    const prev = getSet().pagesPer;
    saveSet({ ...getSet(), pagesPer: Math.max(1, Math.min(6, Number(el.value) || 1)) });
    const sm = getBox().querySelector('[data-fold="act-scan"] .fold-text'); if (sm) sm.textContent = scanSum(getSet()); // 다시 그리지 않을 때도 요약 줄은 맞게
    // 학생 수가 달라져 묻는 창을 닫으면 쪽 수도 그대로
    if (G.id === a.id && G.pages.length) loadPages(a.id, G.pages, G.raw, () => { saveSet({ ...getSet(), pagesPer: prev }); render(); });
  }
  else if (el.id === 'acTwoUp' || el.id === 'acFlipBack') {
    if (busy(a.id)) { toast('채점하는 중에는 바꿀 수 없어요.', 4000); render(); return; }
    // 쪽 모양·방향이 바뀌면 정해 둔 이름 칸 자리가 맞지 않아 이름이 AI로 갈 수 있음: 정한 칸(이 활동지·기본)은 지우고 다시 정하게
    const had = lastMask(a).mask.length;
    saveSet({ ...getSet(), [el.id === 'acTwoUp' ? 'twoUp' : 'flipBack']: el.checked, mask: [], maskAll: false });
    delete a.mask; delete a.maskAll;
    if (had) toast('쪽 모양이 바뀌어 이름 칸을 지웠어요. [이름 칸 정하기]로 다시 정해 주세요.', 6000);
    if (a.noBox) delete a.noBox;
    commitAct(a);
    if (G.id === a.id && G.raw.length) placeScans(a.id, G.raw); else render();
  }
  else if (el.id === 'acMaskOn') { saveSet({ ...getSet(), maskOn: el.checked }); render(); }
  else if (el.id === 'acByNo') { a.byNo = el.checked; G.nosOk = false; commitAct(a); render(); }
  else if (el.id === 'acAbsent') {
    // 쪽 차례(채점 결과)는 그대로 두고 번호만 다시 매김
    if (busy(a.id)) { toast('채점하는 중에는 바꿀 수 없어요.', 4000); render(); return; }
    a.absent = parseNos(el.value);
    if (a.students.length) renumber(a, rosterExcept());
    commitAct(a); render();
  }
  else if (el.dataset.skip != null) { const s = a.students[+el.dataset.skip]; if (s) { s.skip = !el.checked; commitAct(a); render(); } }
  else if (el.dataset.level) { const s = a.students.find(x => x.no === +el.dataset.level); if (s) { s.level = el.value; s.levelManual = true; commitAct(a); } }
});
document.addEventListener('input', e => {
  if (!mine(e)) return;
  const a = curAct(), el = e.target;
  if (!a) return;
  const no = +(el.dataset.good || el.dataset.next || 0);
  if (!no) return;
  saveNote(no, el.dataset.good ? 'good' : 'next', el.value);
});
