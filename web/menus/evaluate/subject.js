/* 평가지 채점 전담 모드의 화면 조각과 시트: 묶음 칸(반 단추·진행), 반 넣기, 수준 붙여 넣기, 번호마다 고르기, 모든 반 엑셀.
   evaluate.js가 window.SSAM.jd로 씀(그 파일은 모듈보다 먼저 돎). 규칙은 subject-model.js, 스펙 2026-12-22-subject-teacher-design.md */
import * as J from './subject-model.js';
import { readTable, readSheets } from '../../core/sheet.js';
import { saveFile, toast } from '../../core/ui.js';

const SS = () => window.SSAM || {};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LV = [['top', '최상'], ['high', '상'], ['mid', '중'], ['low', '하']];
const nm = n => n.toLocaleString();
const CHECK = '<svg class="jd-ok" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

/* ---------- 묶음 칸 ---------- */
function boxHTML({ on, set, P, locked, run, pend, grade, off, close, bare }) {
  const seg = `<div class="seg jd-mode" role="group" aria-label="누구를 채점하나요"><button type="button" data-jd="one" aria-pressed="${!on}" ${locked ? 'disabled' : ''}>우리 반</button><button type="button" data-jd="many" aria-pressed="${!!on}" ${locked ? 'disabled' : ''}>전담 · 여러 반</button></div>`;
  if (!on) return seg;
  if (!set || !set.classes.length) return `${seg}<section class="jd-box jd-none"><b>가르치는 반을 넣어 주세요</b><p class="muted">한 과목의 평어를 여러 반에 이어서 써요. 반마다 학생 수만 있으면 되고, 이름은 넣지 않아요.</p>
    <div class="row"><button class="btn primary" type="button" data-jd="edit">반 넣기</button></div></section>`;
  const pct = P.pct, blank = P.classes.filter((c, i) => !c.ready && !grade[i] && c.total).length;
  const bans = P.classes.map((c, i) => {
    const wait = grade[i], cur = i === set.cur, lab = J.banLabel(c.ban);
    const st = c.written && !c.todo && !wait ? 'done' : c.ready || wait ? 'part' : 'none';
    const sub = off[i] ? `평가지 ${off[i].paper}/${off[i].want}` : wait ? `평가지 ${wait}명` : c.ready ? `${c.written}/${c.ready}` : `${c.total}명`;
    return `<button type="button" class="jd-ban ${st}${off[i] ? ' off' : ''}" data-jd="ban" data-i="${i}" aria-pressed="${cur}" aria-label="${esc(lab)} · 학생 ${c.total}명 · 평어 ${c.written}명${off[i] ? ' · 명단과 평가지 수가 달라요' : ''}" ${locked && !cur ? 'disabled' : ''}><b>${esc(lab)}</b><small class="num">${st === 'done' ? CHECK : ''}${sub}</small></button>`;
  }).join('');
  return `${seg}<section class="jd-box" aria-label="전담 반 묶음">
    <div class="jd-top"><p><b class="num">${P.bans}개 반 · ${nm(P.total)}명</b> <span class="muted num">${[`평어 ${nm(P.written)}명`, P.ready > P.written && `쓸 차례 ${nm(P.todo)}명`, P.absent && `결석 ${P.absent}명`, P.ready && blank && `자료 없는 반 ${blank}개`].filter(Boolean).map(x => `<span>${x}</span>`).join(' · ')}</span></p><button class="btn text tiny" type="button" data-jd="edit" ${locked ? 'disabled' : ''}>반 고치기</button></div>
    <div class="meter big" role="progressbar" aria-label="평어를 쓴 학생" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
    <div class="jd-bans" role="group" aria-label="반 고르기">${bans}</div>
    ${run ? '' : `<button class="btn${P.ready || pend.n ? '' : ' primary'}" type="button" data-jd="paste" ${locked ? 'disabled' : ''}>엑셀에서 수준 붙여 넣기</button>`}
    ${run ? `<div class="jd-run" role="status"><span class="spin"></span><span><b>${esc(J.banLabel(set.classes[set.cur].ban))}</b>을 하고 있어요 <span class="muted num">${run.at}/${run.n}</span></span><button class="btn" type="button" data-jd="stop">멈추기</button></div>`
      : pend.n ? `<button class="btn primary" type="button" data-jd="runAll" ${locked ? 'disabled' : ''}>모든 반 평어 쓰기 (${pend.list.length}개 반 · ${nm(pend.n)}명)</button>` : ''}
    ${bare && pend.n && !run ? '<p class="muted jd-hint">아래 1에서 평가요소를 고르거나 「채점 기준·정답」에 무엇을 배우고 평가했는지 적으면, 평어가 수업 내용에 맞게 나와요.</p>' : ''}
    ${close && !run ? `<p class="jd-close"><span>서로 비슷한 평어 <b class="num">${close}개</b></span><button class="btn" type="button" data-jd="close" ${locked ? 'disabled' : ''}>비슷한 것만 다시 쓰기</button></p>` : ''}
    ${P.written ? `<div class="row jd-foot"><button class="btn text tiny" type="button" data-jd="csv">모든 반 엑셀로 받기</button><button class="btn text tiny" type="button" data-jd="newSet" ${locked ? 'disabled' : ''}>같은 반으로 새 평가</button></div>` : ''}
  </section>`;
}
/* 지난 전담 채점(묶음 목록) */
function setsHTML({ sets, cur, title }) {
  if (!sets.length) return '';
  return `<div class="gr-step"><div class="gr-h"><b>지난 전담 채점</b></div><ul class="gr-hist">${sets.slice(0, 20).map(x => `<li><button type="button" data-jd="open" data-id="${esc(x.id)}" ${x.id === cur ? 'aria-current="true"' : ''}><span>${esc(title(x))}</span><small class="num">${x.createdAt ? new Date(x.createdAt).toLocaleDateString('ko-KR') : ''} · ${x.classes.length}개 반 ${nm(J.studentCount(x.classes))}명</small></button><button class="icon-btn tiny" type="button" data-jd="setdel" data-id="${esc(x.id)}" aria-label="「${esc(title(x))}」 지우기" title="지우기">${CLOSE}</button></li>`).join('')}</ul></div>`;
}

/* ---------- 반 넣기·고치기 ---------- */
function openBans({ classes, recs = [], onSave }) {
  const info = (() => { try { return JSON.parse(localStorage.getItem('ssam:class:info') || 'null') || {}; } catch (e) { return {}; } })();
  let armed = '';
  SS().openSheet(`<h3>${classes.length ? '반 고치기' : '가르치는 반 넣기'}</h3>
    <div class="jd-maker"><label>학년 <select class="field" id="jdG">${[1, 2, 3, 4, 5, 6].map(g => `<option value="${g}"${g === (info.grade || 3) ? ' selected' : ''}>${g}학년</option>`).join('')}</select></label>
      <label>반 <input class="field num" id="jdB" type="number" min="1" max="${J.MAX_BANS}" value="4">개</label><label>한 반에 <input class="field num" id="jdN" type="number" min="1" max="${J.MAX_COUNT}" value="25">명</label>
      <button class="btn" type="button" id="jdAdd">줄 넣기</button></div>
    <label class="lab" for="jdLines">한 줄에 한 반 <span class="muted">(반, 학생 수, 결번 — 학생 수는 마지막 번호예요)</span></label>
    <textarea class="field jd-lines" id="jdLines" rows="9" placeholder="3-1 25&#10;3-2 26 결번 7, 15&#10;4-1 24" spellcheck="false">${esc(J.classLines(classes))}</textarea>
    <p class="muted" id="jdSum" role="status"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="jdSave">저장</button></div>`, sh => {
    const ta = sh.querySelector('#jdLines'), sum = sh.querySelector('#jdSum'), save = sh.querySelector('#jdSave');
    const read = () => J.parseClasses(ta.value);
    // 뺀 반에 수준·평어가 있으면 한 번 더 확인
    const lost = r => classes.filter((c, i) => !r.classes.some(x => x.ban === c.ban) && ((recs[i] && recs[i].students) || []).some(s => s && !s.skip && (s.level || s.text)));
    const draw = () => {
      const r = read(), gone = lost(r), key = gone.map(c => c.ban).join();
      if (armed !== key) armed = '';
      sum.innerHTML = [r.classes.length ? `<b class="num">${r.classes.length}개 반 · ${nm(J.studentCount(r.classes))}명</b>` : '아직 넣은 반이 없어요',
        r.bad.length ? `<span class="warn">읽지 못한 줄: ${esc(r.bad.slice(0, 3).join(' / '))}${r.bad.length > 3 ? ` 외 ${r.bad.length - 3}줄` : ''} (「3-1 25」처럼, 학생 수는 1~${J.MAX_COUNT}, 같은 반은 한 번만)</span>` : '',
        gone.length ? `<span class="warn">${esc(gone.map(c => J.banLabel(c.ban)).join(', '))}은 수준·평어까지 지워져요</span>` : ''].filter(Boolean).join('<br>');
      save.disabled = !r.classes.length || r.bad.length > 0;
      save.textContent = armed && gone.length ? '지우고 저장' : '저장';
    };
    sh.querySelector('#jdAdd').addEventListener('click', () => {
      const n = v => Math.round(+sh.querySelector(v).value) || 0, have = new Set(read().classes.map(c => c.ban));
      const lines = J.makeLines(n('#jdG'), n('#jdB'), Math.max(1, Math.min(J.MAX_COUNT, n('#jdN')))).split('\n').filter(l => l && !have.has(l.split(' ')[0]));
      if (!lines.length) { toast('그 반은 이미 들어 있어요'); return; }
      ta.value = [ta.value.trim(), ...lines].filter(Boolean).join('\n'); draw();
    });
    ta.addEventListener('input', draw);
    save.addEventListener('click', () => {
      const r = read(), gone = lost(r).map(c => c.ban).join();
      if (!r.classes.length || r.bad.length) return;
      if (gone && armed !== gone) { armed = gone; draw(); return; }
      SS().closeSheet(); onSave(r.classes);
    });
    draw();
  });
}

/* ---------- 수준 붙여 넣기 ---------- */
function openPaste({ classes, cur, onPut }) {
  let rows = null, ban = '', items = [], pick = 0; // ban: 파일의 시트·파일 이름에 적힌 반, pick: 점수·수준이 여러 벌일 때 읽을 벌
  SS().openSheet(`<h3>엑셀에서 수준 붙여 넣기</h3>
    <p class="muted" style="margin:0">엑셀에서 <b>반 · 번호 · 수준</b> 칸을 끌어 복사한 뒤 아래에 붙여 넣어요. 점수·메모 칸이 있으면 함께 읽어요. 이름 칸은 저장하지 않고, 메모 속 이름을 지우는 데만 써요. 번호 × 반 표도 돼요.</p>
    <textarea class="field jd-lines" id="jdPaste" rows="9" spellcheck="false" aria-label="붙여 넣기" placeholder="반&#9;번호&#9;수준&#9;메모&#10;3-1&#9;1&#9;상&#9;발음이 또렷함&#10;3-1&#9;2&#9;중&#10;3-2&#9;1&#9;결석"></textarea>
    <div class="row"><button class="btn" type="button" id="jdFile">엑셀 파일 고르기</button><input type="file" id="jdFileIn" accept=".xlsx,.csv" hidden><span class="muted">최상·상·중·하, 매우 잘함·잘함·보통·노력 요함, A~D, ◎○△, 점수, 결석</span></div>
    <div id="jdPreview" class="jd-pre" role="status"></div>
    <div class="row" style="justify-content:flex-end"><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="jdPut" disabled>넣기</button></div>`, sh => {
    const ta = sh.querySelector('#jdPaste'), pre = sh.querySelector('#jdPreview'), put = sh.querySelector('#jdPut');
    const draw = () => {
      const src = rows || (ta.value.trim() ? J.toRows(ta.value) : []), r = J.parseLevels(src, { classes, cur: (rows && ban) || cur, pick });
      items = r.items;
      const sums = J.levelSummary(items);
      pre.innerHTML = !src.length ? '' : `${r.sets ? `<div class="jd-sets"><p class="warn" id="jdSetsT">이 표에는 점수·수준이 ${r.sets.length}가지 있어요. 지금은 「${esc(r.sets[pick])}」만 읽었어요. 넣을 것을 골라 주세요.</p><div class="seg" role="group" aria-labelledby="jdSetsT">${r.sets.map((n, i) => `<button type="button" data-jdset="${i}" aria-pressed="${i === pick}">${esc(n)}</button>`).join('')}</div></div>` : ''}${sums.length ? `<table class="jd-tb"><thead><tr><th scope="col">반</th><th scope="col">학생</th>${LV.map(([, n]) => `<th scope="col">${n}</th>`).join('')}<th scope="col">결석</th></tr></thead><tbody>${sums.map(x => `<tr><th scope="row">${esc(J.banLabel(x.ban))}</th><td class="num">${x.n}</td>${LV.map(([k]) => `<td class="num">${x[k] || ''}</td>`).join('')}<td class="num">${x.absent || ''}</td></tr>`).join('')}</tbody></table>` : '<p class="warn">번호와 수준을 찾지 못했어요. 반·번호·수준 칸을 함께 복사했는지 봐 주세요.</p>'}
        ${r.skipped.length ? `<p class="warn">넣지 않는 줄 ${r.skipped.length}개: ${esc(r.skipped.slice(0, 4).map(x => `${x.line}째 줄 ${x.why}`).join(' · '))}${r.skipped.length > 4 ? ' …' : ''}</p>` : ''}`;
      if (r.scored) pre.innerHTML += r.top <= 50
        ? `<p class="warn">점수가 가장 높아도 ${r.top}점이에요. 100점 만점(90점부터 최상, 70점부터 상, 40점부터 중)으로 나누니, ${r.top <= 10 ? '10점' : `${r.top <= 20 ? 20 : r.top <= 30 ? 30 : 50}점`} 만점이면 100점 만점으로 바꾸거나 수준 칸을 넣어 주세요.</p>`
        : `<p class="muted">수준이 없는 ${r.scored}명은 점수로 나눴어요(100점 만점: 90점부터 최상, 70점부터 상, 40점부터 중, 그 아래 하).</p>`;
      put.disabled = !items.length;
      put.textContent = items.length ? `${sums.length > 1 ? `${sums.length}개 반 ` : ''}${nm(items.length)}명 넣기` : '넣기';
    };
    pre.addEventListener('click', e => { const b = e.target.closest('[data-jdset]'); if (!b) return; pick = +b.dataset.jdset; draw(); pre.querySelector(`[data-jdset="${pick}"]`).focus(); });
    ta.addEventListener('input', () => { rows = null; pick = 0; draw(); });
    const fi = sh.querySelector('#jdFileIn');
    sh.querySelector('#jdFile').addEventListener('click', () => fi.click());
    fi.addEventListener('change', async () => {
      const f = fi.files[0]; fi.value = ''; if (!f) return;
      try { const u8 = new Uint8Array(await f.arrayBuffer()); ({ rows, ban } = J.sheetLines(/\.xlsx$/i.test(f.name) ? await readSheets(u8) : [{ name: '', rows: await readTable(f.name, u8) }], classes, f.name)); ta.value = ''; pick = 0; draw(); }
      catch (e) { toast('파일을 읽지 못했어요. 엑셀에서 칸을 복사해 붙여 넣어 주세요', 4500); }
    });
    put.addEventListener('click', () => { if (!items.length) return; const x = items; SS().closeSheet(); onPut(x); });
    ta.focus();
  });
}

/* ---------- 번호마다 고르기 (한 반) ---------- */
function openPick({ c, students, absent, onPut }) {
  const by = new Map(students.map(s => [s.no, s])), ab = new Set(absent), pick = new Map();
  const nos = J.rosterNos(c), of = no => (pick.has(no) ? pick.get(no) : ab.has(no) ? 'absent' : ((by.get(no) || {}).skip ? '' : (by.get(no) || {}).level) || '');
  const OPT = [...LV, ['absent', '결석']];
  SS().openSheet(`<h3>${esc(J.banLabel(c.ban))} 번호마다 수준 고르기</h3>
    <p class="muted jd-pickhelp">숫자 키 <kbd>1</kbd> 최상, <kbd>2</kbd> 상, <kbd>3</kbd> 중, <kbd>4</kbd> 하, <kbd>0</kbd> 결석을 누르면 고르고 다음 번호로 넘어가요. 메모는 안 써도 돼요.</p>
    <ol class="jd-pick" id="jdPick">${nos.map(no => { const s = by.get(no); return `<li data-no="${no}"><b class="num">${no}</b><div class="seg" role="group" aria-label="${no}번 수준">${OPT.map(([k, n]) => `<button type="button" data-lv="${k}" aria-pressed="${of(no) === k}">${n}</button>`).join('')}</div><input class="field" maxlength="${J.MEMO_MAX}" value="${esc(s && (s.given || s.memo) ? s.summary : '')}" placeholder="메모 (예: 발음이 또렷함)" aria-label="${no}번 메모"></li>`; }).join('')}</ol>
    <div class="row" style="justify-content:flex-end"><span class="muted num" id="jdPickN" role="status"></span><button class="btn" type="button" data-close>취소</button><button class="btn primary" type="button" id="jdPickOk">저장</button></div>`, sh => {
    sh.classList.add('wide');
    const count = () => { const n = nos.filter(x => of(x) && of(x) !== 'absent').length; sh.querySelector('#jdPickN').textContent = `${n}/${nos.length}명 골랐어요`; };
    const set = (li, k) => { pick.set(+li.dataset.no, k); li.querySelectorAll('[data-lv]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lv === k))); count(); };
    const list = sh.querySelector('#jdPick');
    list.addEventListener('click', e => {
      const b = e.target.closest('[data-lv]'); if (!b) return;
      const li = b.closest('li'), no = +li.dataset.no;
      // 방금 고른 것을 한 번 더 누르면 열기 전으로(잘못 누른 번호를 되돌림)
      if (pick.has(no) && pick.get(no) === b.dataset.lv) { pick.delete(no); set(li, of(no)); pick.delete(no); count(); } else set(li, b.dataset.lv);
    });
    list.addEventListener('keydown', e => {
      const b = e.target.closest('[data-lv]'); if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = { 1: 'top', 2: 'high', 3: 'mid', 4: 'low', 0: 'absent' }[e.key]; if (!k) return;
      e.preventDefault(); const li = b.closest('li'); set(li, k);
      const nx = li.nextElementSibling; if (nx) nx.querySelector('[data-lv]').focus();
    });
    sh.querySelector('#jdPickOk').addEventListener('click', () => {
      const only = [...list.children].find(li => !of(+li.dataset.no) && li.querySelector('input').value.trim());
      if (only) { toast(`${only.dataset.no}번은 메모만 있어요. 수준도 골라 주세요`, 4500); only.scrollIntoView({ block: 'center' }); only.querySelector('[data-lv]').focus(); return; }
      const items = [...list.children].map(li => { const no = +li.dataset.no, k = of(no); return k ? { ban: c.ban, no, level: k === 'absent' ? null : k, score: null, memo: k === 'absent' ? '' : li.querySelector('input').value.trim(), memoSet: true, absent: k === 'absent' } : null; }).filter(Boolean);
      if (!items.length) { toast('수준을 하나 이상 골라 주세요'); return; }
      SS().closeSheet(); onPut(items);
    });
    count(); const f = list.querySelector('[data-lv]'); if (f) f.focus();
  });
}

/* ---------- 모든 반 엑셀(CSV) ---------- */
async function saveAll({ title, subject, classes, recs }) {
  const name = `${[subject, title].filter(Boolean).join('_').replace(/[\\/:*?"<>|\r\n]+/g, ' ').trim().slice(0, 60) || '수행평가'}_모든 반 평어.csv`;
  try { const p = await saveFile(name, new TextEncoder().encode(J.allCsv(classes, recs)), 'text/csv'); toast(`모든 반 평어를 받았어요 · ${p || name}`, 5000); }
  catch (e) { toast('파일을 저장하지 못했어요'); }
}

SS().jd = { ...J, boxHTML, setsHTML, openBans, openPaste, openPick, saveAll };
// 지난번에 전담으로 쓰고 있었으면 그 묶음을 다시 엶
if (SS().gr && SS().gr.jdInit) SS().gr.jdInit();
