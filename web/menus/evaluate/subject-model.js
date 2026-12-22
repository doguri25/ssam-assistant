/* 평가지 채점 전담 모드의 규칙(화면 없음 — Node 시험에서도 씀). 스펙: docs/superpowers/specs/2026-12-22-subject-teacher-design.md
   한 과목·한 수행평가를 여러 반으로 묶음: 반 = { gid(그 반 채점 기록), ban('3-1' · '1' · '가람'), count(학생 수), except(결번) }.
   학생 이름은 어디에도 두지 않음(붙여 넣은 표의 이름 칸은 메모 속 이름을 ○○○로 지우는 데만 쓰고 버림) */
import { WORDLIKE } from '../../core/chat-names.js';
import { SURNAME, MASK } from '../../core/privacy.js';
export const MAX_COUNT = 60, MAX_BANS = 30, MEMO_MAX = 200;
export const LEVELS = ['top', 'high', 'mid', 'low'];
const LV_KO = { top: '최상', high: '상', mid: '중', low: '하' };
const s1 = v => String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
const nos = t => [...new Set((String(t || '').match(/\d+/g) || []).map(Number))].filter(n => n >= 1 && n <= 99).sort((a, b) => a - b);

/* ---------- 반 이름 ---------- */
/* 「3-1」「3학년 1반」「3-01반」 → '3-1', 「1반」「1」 → '1', 「가람반」 → '가람', 「4학년 가람반」 → '4-가람'.
   엑셀이 「3-1」을 날짜로 바꾼 칸(「03월 01일」·「2026-03-01」)도 3-1로 */
export function normBan(v) {
  const t = s1(v);
  if (!t) return '';
  let m = /^(?:\d{4}\s*[-./년]\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일$/.exec(t) || /^\d{4}[-./]\s*(\d{1,2})[-./]\s*(\d{1,2})\.?(?:[ T].*)?$/.exec(t);
  if (m && +m[1] >= 1 && +m[1] <= 6) return `${+m[1]}-${+m[2]}`;
  m = /^([1-6])\s*(?:학년도?|[-–—_.\/])\s*(\d{1,2})\s*반?$/.exec(t);
  if (m) return `${+m[1]}-${+m[2]}`;
  m = /^(\d{1,2})\s*반?$/.exec(t);
  if (m) return String(+m[1]);
  m = /^(?:([1-6])\s*(?:학년|[-–—_])\s*)?([가-힣A-Za-z]{1,8}?)\s*반?$/.exec(t);
  return m ? (m[1] ? `${m[1]}-${m[2]}` : m[2]) : '';
}
export const banLabel = ban => (ban ? `${ban}반` : '');
export const banGrade = ban => { const m = /^([1-6])-/.exec(String(ban || '')); return m ? +m[1] : 0; };

/* ---------- 반 넣기 (한 줄에 한 반: 「3-1 25」 「3학년 2반 26명 결번 7, 15」) ---------- */
export function parseClasses(text) {
  const classes = [], bad = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = s1(raw);
    if (!line) continue;
    const m = /^(.+?반|[1-6]\s*[-–—_.]\s*\d{1,2}|\d{1,2}|[가-힣A-Za-z]{1,8})[\s,:]+(\d{1,3})\s*명?(?:[\s,:(]+(.*))?$/.exec(line);
    const ban = m ? normBan(m[1]) : '', count = m ? +m[2] : 0;
    if (!ban || count < 1 || count > MAX_COUNT || classes.length >= MAX_BANS || classes.some(c => c.ban === ban)) { bad.push(line); continue; }
    classes.push({ ban, count, except: nos(m[3]).filter(n => n <= count) });
  }
  return { classes, bad };
}
export const classLines = classes => (classes || []).map(c => `${c.ban} ${c.count}${c.except && c.except.length ? ` 결번 ${c.except.join(', ')}` : ''}`).join('\n');
export const makeLines = (grade, bans, count) => Array.from({ length: Math.max(0, Math.min(MAX_BANS, bans | 0)) }, (_, i) => `${grade}-${i + 1} ${count}`).join('\n');
/* 그 반의 번호(결번 뺌) */
export function rosterNos(c) {
  const ex = new Set((c && c.except) || []);
  return Array.from({ length: Math.max(0, (c && c.count) | 0) }, (_, i) => i + 1).filter(n => !ex.has(n));
}
export const studentCount = classes => (classes || []).reduce((n, c) => n + rosterNos(c).length, 0);

/* ---------- 수준 표 읽기 ---------- */
const WORD = [
  ['absent', /^(결석|미응시|미제출|결)$/],
  ['top', /^(최상|매우잘함|매우우수|탁월)$/], ['high', /^(상|잘함|우수|◎)$/], ['mid', /^(중|보통|○|〇|O)$/], ['low', /^(하|노력요함|노력|미흡|부족|△|▲)$/]];
const isLetter = t => /^[A-E]$/i.test(t);
const wordOf = v => { const t = s1(v).replace(/\s+/g, ''); const w = WORD.find(([, re]) => re.test(t)); return w ? w[0] : isLetter(t) ? t.toUpperCase() : ''; };
/* AI 채점과 같은 구간: 90·70·40 */
export const scoreLevel = n => (n >= 90 ? 'top' : n >= 70 ? 'high' : n >= 40 ? 'mid' : 'low');
const scoreOf = v => { const m = /^(\d{1,3}(?:\.\d+)?)\s*점?$/.exec(s1(v)); return m && +m[1] <= 100 ? Math.round(+m[1]) : null; };
const HEAD = {
  no: /^(출석)?번호$|^번$/, grade: /^학년$/, ban: /^(학급|반|학반|학년반|학년\/반)$/,
  level: /수준|등급|평가결과|평정|성취도|^결과$|^평가$/, score: /점수|득점|총점/, memo: /메모|비고|특징|특이|관찰|근거|모습/, name: /이름|성명/
};
const squash = v => s1(v).replace(/\s+/g, '');
/* 표의 이름 칸에서 배운 이름을 메모에서 ○○○로: 성명은 어디서나, 성 없이 부른 이름(「하늘이와」「솔빛에게」)은 조사가 붙거나 홀로 쓴 것만.
   낱말과 같은 이름(바다·정수 — WORDLIKE)은 「이」가 붙은 꼴(「하늘이와」)만. 이 이름들은 여기서만 쓰고 버림 */
const CALL = '(?:와|랑|가|는|를|에게|한테|의|네|하고|도)(?![가-힣])';
const reEsc = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function nameMasker(names) {
  const all = [...new Set(names)], full = all.filter(n => /^[가-힣]{2,5}$/.test(n)).sort((a, b) => b.length - a.length);
  // 띄어 쓴 이름·영문 이름(「응우옌 티 마이」「Anna」): 이름 그대로와, 띄어 쓴 조각(두 글자부터)
  const odd = all.filter(n => !full.includes(n)), parts = [...new Set(odd.flatMap(n => [n.replace(/\s+/g, ''), ...n.split(/\s+/)]).filter(w => w.length >= 2))];
  if (odd.length) {
    const rest = nameMasker(full), any = l => [...l].sort((a, b) => b.length - a.length).map(reEsc).join('|');
    const A = new RegExp(any(odd), 'gi'), B = parts.length ? new RegExp(`(?<![가-힣A-Za-z])(?:${any(parts)})(?=이?${CALL}|[은을과이](?![가-힣])|(?![가-힣A-Za-z]))`, 'gi') : null;
    return t => { const x = String(t || '').replace(A, MASK); return rest(B ? x.replace(B, MASK) : x); };
  }
  if (!full.length) return t => t;
  const given = [...new Set(full.map(n => n.slice(n.length === 4 ? 2 : 1)).filter(g => g.length === 2))];
  const plain = given.filter(g => !WORDLIKE.has(g)), alt = [plain.length && `(?:${plain.join('|')})(?=이?${CALL}|[은을과이](?![가-힣])|(?![가-힣]))`, given.length && `(?:${given.join('|')})(?=이${CALL})`].filter(Boolean).join('|');
  const f = new RegExp(full.join('|'), 'g'), g = alt ? new RegExp(`(?<![가-힣○])(?:${alt})`, 'g') : null;
  return t => { const x = String(t || '').replace(f, MASK); return g ? x.replace(g, MASK) : x; };
}
const nameLike = v => /^[가-힣]{2,4}$/.test(v) && (SURNAME.has(v[0]) || v.length === 4);
/* 붙여 넣은 글 → 칸 줄. 탭이 있으면 탭으로. 없으면(메신저·한글) 빈칸·쉼표로 나누되 「매우 잘함」「노력 요함」은 한 칸, 머리 줄보다 칸이 많으면 나머지는 마지막 칸(메모) */
export function toRows(text) {
  let n = 0;
  return String(text || '').replace(/\r/g, '').split('\n').map(l => {
    if (l.includes('\t')) return l.split('\t');
    const r = l.trim().replace(/(매우)\s+(잘\s*함|우수)/g, '$1$2').replace(/노력\s+(요\s*함|필요)/g, '노력요함').replace(/(\d)\s+(번|점|반)(?=\s|,|$)/g, '$1$2').split(/\s*[,|]\s*|\s+/);
    if (r.some(c => HEAD.no.test(c))) n = r.length;
    return n && r.length > n ? [...r.slice(0, n - 1), r.slice(n - 1).join(' ')] : r;
  });
}
/* rows: 칸 줄(엑셀에서 붙여 넣은 글을 탭으로 나눔, 또는 파일). classes: 명단의 반, cur: 반 칸이 없을 때 쓸 반
   → { items: [{ ban, no, level, score, memo, absent }], skipped: [{ line, why }], scored: 점수로 수준을 나눈 학생 수, top: 그 가운데 가장 높은 점수 } — 줄 번호는 1부터. 같은 반·번호가 두 번이면 뒤 줄 */
export function parseLevels(rows, { classes = [], cur = '' } = {}) {
  const R = (Array.isArray(rows) ? rows : []).map(r => (Array.isArray(r) ? r.map(s1) : []));
  const byBan = new Map(classes.map(c => [c.ban, c])), got = new Map(), skipped = [], byScore = new Map();
  const names = []; // 이름 칸의 이름은 메모를 가리는 데만 쓰고 돌려주지 않음
  const clean = list => { const hide = nameMasker(names); list.forEach(x => { x.memo = hide(x.memo).slice(0, MEMO_MAX); }); return list; };
  const letters = R.some(r => r.some(c => /^[DE]$/i.test(c)));
  const lvOf = w => (isLetter(w) ? (letters ? { A: 'top', B: 'high', C: 'mid', D: 'low', E: 'low' } : { A: 'high', B: 'mid', C: 'low' })[w] || '' : w);
  // 명단이 3-1·3-2인데 표에는 「1」「2반」(한 학년만 가르침), 또는 그 반대: 끝 이름이 같은 반이 하나뿐이면 그 반
  const lost = b => { const t = b.replace(/^[1-6]-/, ''), hit = classes.filter(c => (b.includes('-') ? c.ban === t : c.ban.replace(/^[1-6]-/, '') === b)); return hit.length === 1 ? hit[0].ban : b; };
  const real = b => (!b || byBan.has(b) ? b : lost(b));
  const put = (line, ban0, no, w, score, memo) => {
    const ban = real(ban0), c = byBan.get(ban);
    if (!c) { skipped.push({ line, why: ban ? `명단에 없는 반(${banLabel(ban)})` : '어느 반인지 모름' }); return; }
    if (!(no >= 1 && no <= c.count) || (c.except || []).includes(no)) { skipped.push({ line, why: `${banLabel(ban)} 명단에 없는 번호(${no}번)` }); return; }
    const lv = lvOf(w), absent = lv === 'absent', level = absent ? null : lv || (score != null ? scoreLevel(score) : null);
    if (!absent && !level) return; // 아직 적지 않은 칸
    const key = `${ban}|${no}`;
    got.delete(key);
    if (!absent && !lv) byScore.set(key, score); else byScore.delete(key);
    got.set(key, { ban, no, level, score: absent ? null : score, memo: absent ? '' : s1(memo), absent });
  };
  const done = hide => { const v = [...byScore.values()]; return { items: hide ? clean([...got.values()]) : [...got.values()], skipped, scored: v.length, top: v.length ? Math.max(...v) : 0 }; };
  // 머리 줄(위 15줄 안): 「번호」가 있는 줄
  const h = R.slice(0, 15).findIndex(r => r.some(c => HEAD.no.test(squash(c))));
  if (h >= 0) {
    const head = R[h].map(squash), at = k => head.findIndex(c => HEAD[k].test(c));
    const ni = at('no'), li = at('level'), si = at('score');
    // 번호 × 반 표: 수준·점수 칸이 없고 반 이름이 머리에 있음
    let cols = head.map((c, i) => [i, i === ni ? '' : real(normBan(c))]).filter(([, b]) => byBan.has(b));
    // 두 줄 머리: 위 줄에 반(셀 병합이면 첫 칸에만), 아래 줄은 「번호 | 수준 | 수준」
    const many = head.map((c, i) => i).filter(i => i !== ni && (HEAD.level.test(head[i]) || HEAD.score.test(head[i])));
    let two = false;
    if (many.length > 1 && h > 0) {
      let b = '';
      const up = head.map((c, i) => (b = real(normBan((R[h - 1] || [])[i])) || b)), hit = many.filter(i => byBan.has(up[i]));
      if (new Set(hit.map(i => up[i])).size > 1) { cols = hit.map(i => [i, up[i]]); two = true; }
    }
    if ((two || (li < 0 && si < 0)) && cols.length) {
      R.slice(h + 1).forEach((r, k) => {
        const no = +(/^\d{1,2}$/.exec(r[ni] || '') || [0])[0];
        if (!no) return;
        for (const b of new Set(cols.map(x => x[1]))) {
          const cs = cols.filter(x => x[1] === b).map(x => r[x[0]]), w = cs.map(wordOf).find(Boolean) || '', sc = cs.map(scoreOf).find(v => v != null);
          if (w || sc != null) put(h + k + 2, b, no, w, sc ?? null, '');
        }
      });
      return done(false);
    }
    if (li >= 0 || si >= 0) {
      const gi = at('grade'), bi = at('ban'), nm = at('name'), mi = head.findIndex((c, i) => i !== li && i !== si && HEAD.memo.test(c));
      let g = '', b = '';
      R.slice(h + 1).forEach((r, k) => {
        // 셀 병합으로 빈 학년·반 칸은 위 줄 것
        if (gi >= 0 && r[gi]) { const n = (/[1-6]/.exec(r[gi]) || [''])[0]; if (n !== g) { g = n; if (!(bi >= 0 && r[bi])) b = ''; } }
        if (bi >= 0 && r[bi]) b = normBan(r[bi]);
        const no = +(/^(\d{1,3})\s*번?$/.exec(r[ni] || '') || [0, 0])[1];
        if (!no) return;
        if (nm >= 0 && squash(r[nm]).length >= 2) names.push(/^[가-힣]{2,5}$/.test(squash(r[nm])) ? squash(r[nm]) : r[nm]);
        const w = li >= 0 ? wordOf(r[li]) : '', sc = si >= 0 ? scoreOf(r[si]) : li >= 0 && !w ? scoreOf(r[li]) : null;
        if (!w && sc == null) { if (li >= 0 && r[li]) skipped.push({ line: h + k + 2, why: `수준을 알아보지 못함(${r[li].slice(0, 10)})` }); return; }
        const ban = bi < 0 ? cur : g && /^(\d+|[^-\d][^-]*)$/.test(b) ? `${g}-${b}` : b;
        put(h + k + 2, byBan.has(real(ban)) ? ban : byBan.has(b) ? b : ban, no, w, sc, mi >= 0 ? r[mi] : '');
      });
      return done(true);
    }
  }
  // 머리가 없는 줄: [학년] [반] 번호 [이름] 수준 [메모] — 수준 낱말 앞의 숫자·반 이름으로
  R.forEach((r, k) => {
    if (!r.some(Boolean)) return;
    const li = r.findIndex((c, i) => i > 0 && wordOf(c));
    if (li < 0) { skipped.push({ line: k + 1, why: '번호와 수준을 찾지 못함' }); return; }
    const before = r.slice(0, li).filter(Boolean);
    const ns = before.filter(c => /^\d{1,2}\s*번?$/.test(c)).map(c => parseInt(c, 10));
    const bc = before.find(c => !/^\d{1,2}\s*번?$/.test(c) && byBan.has(real(normBan(c))));
    names.push(...before.filter(c => c !== bc && nameLike(c)));
    const no = ns[ns.length - 1];
    if (!no) { skipped.push({ line: k + 1, why: '번호를 찾지 못함' }); return; }
    const ban = bc ? normBan(bc) : ns.length >= 3 ? `${ns[0]}-${ns[1]}` : ns.length === 2 ? String(ns[0]) : cur;
    put(k + 1, ban, no, wordOf(r[li]), null, r.slice(li + 1).filter(Boolean).join(' '));
  });
  return done(true);
}
/* 넣기 전 확인: 반마다 몇 명 */
export function levelSummary(items) {
  const m = new Map();
  for (const x of items || []) {
    if (!m.has(x.ban)) m.set(x.ban, { ban: x.ban, n: 0, absent: 0, top: 0, high: 0, mid: 0, low: 0 });
    const o = m.get(x.ban);
    if (x.absent) o.absent++; else { o.n++; o[x.level]++; }
  }
  return [...m.values()];
}

/* ---------- 넣은 수준 → 그 반 학생 칸 ----------
   students: 그 반의 지금 학생(채점 기록 꼴), slot(no): 빈 자리 학생, id(): 새 학생 id, absent: 지금 결석 번호.
   명단 번호를 모두 채움(수준이 없는 학생은 빈 자리 — 나이스 칸을 비움). 수준·메모가 바뀐 학생은 평어를 다시 쓰게(stale) → { students, absent, changed } */
export function applyLevels(students, items, c, { slot, id, absent = [] }) {
  const list = (students || []).slice(), ab = new Set(absent), want = new Set(rosterNos(c));
  let changed = 0;
  for (const x of items || []) {
    if (!want.has(x.no)) continue;
    const i = list.findIndex(s => s.no === x.no), old = i >= 0 ? list[i] : null;
    if (x.absent) { ab.add(x.no); if (old && !old.skip) changed++; if (i >= 0) list[i] = slot(x.no); else list.push(slot(x.no)); continue; }
    ab.delete(x.no);
    if (old && !old.skip && old.level) {
      // memoSet: 메모 칸을 보여 주고 받은 것(번호마다 고르기) — 비우면 지움. AI가 채점한 학생의 요약은 메모를 적었을 때만 바꿈
      const was = old.summary || '', mine = old.given || old.memo, memo = x.memoSet && mine ? x.memo : x.memo || was;
      if (old.level === x.level && memo === was && (x.score == null || x.score === old.score)) continue;
      Object.assign(old, { level: x.level, manual: true, stale: !!old.text, summary: memo, ...(!old.given && (x.memo || old.memo) ? { memo: 1 } : {}), ...(x.score != null ? { score: x.score, score0: x.score } : {}) });
      changed++; continue;
    }
    const st = { ...slot(x.no), id: id(), skip: false, status: 'done', given: 1, level: x.level, manual: true, score: x.score, score0: x.score, summary: x.memo || '', evidence: [], strengths: '', improve: '' };
    // 평가지는 올렸지만 아직 채점하지 않은 학생이면 그 쪽은 그대로
    if (old) { st.id = old.id; st.pages = old.pages || []; list[i] = st; } else list.push(st);
    changed++;
  }
  const have = new Set(list.map(s => s.no));
  for (const n of want) if (!have.has(n)) list.push(slot(n));
  list.sort((a, b) => (!(a.no > 0) - !(b.no > 0)) || a.no - b.no);
  return { students: list, absent: [...ab].sort((a, b) => a - b), changed };
}

/* ---------- 파일 이름의 반: 「영어_3학년 2반.pdf」 「4_1 스캔.pdf」 「가람반.pdf」 ----------
   뒤에 붙은 차례(「3-1_1」「3-1 (2)」「3-2_0007」 — 스캐너가 붙임)는 봐줌. 날짜 꼴(「2026-3-1」「2026_3_1」「3-1-2026」)과 「3-11」「13-1」은 그 반이 아님.
   학년 없이 「2반」이면 그런 반이 하나뿐일 때만 */
export function banOfFile(name, classes) {
  const t = String(name || '').normalize('NFC').replace(/\.[^.]*$/, ''), hit = new Set();
  for (const c of classes || []) {
    const [a, b] = c.ban.includes('-') ? c.ban.split('-') : ['', c.ban];
    const one = /^\d+$/.test(b), tail = one ? `0?${b}(?!\\d)(?!\\s*[-_.]\\s*20\\d\\d)` : `${b}(?![가-힣A-Za-z])|${b}반`;
    if (a && new RegExp(`(?<!\\d)(?:${a}\\s*학년\\s*|(?<!\\d\\s*[-.]\\s*)${a}\\s*-\\s*|(?<!\\d\\s*[-_.]\\s*)${a}\\s*[_.]\\s*)(?:${tail})`).test(t)) hit.add(c.ban);
    if (!a && new RegExp(one ? `(?<!\\d)(?<![-_.]\\s*)0?${b}\\s*반` : `(?<![가-힣A-Za-z])${b}(?:반|(?![가-힣A-Za-z]))`).test(t)) hit.add(c.ban);
  }
  if (!hit.size) {
    const m = /(?<![\d])(?<!학년\s*)(?<![-_.]\s*)0?(\d{1,2})\s*반/.exec(t);
    if (m) for (const c of classes || []) if (c.ban.endsWith(`-${+m[1]}`)) hit.add(c.ban);
  }
  return hit.size === 1 ? [...hit][0] : null;
}

/* ---------- 겹침: 첫 18자가 같거나, 두 글자 묶음이 85% 넘게 같으면 같은 글로 봄 ---------- */
const normText = t => String(t || '').replace(/[\s.,·ㆍ'"‘’“”~()!?;:\-]/g, '');
const CACHE = new Map();
function grams(t) {
  let g = CACHE.get(t);
  if (!g) {
    const n = normText(t), m = new Map();
    for (let i = 0; i < n.length - 1; i++) { const k = n.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); }
    g = { head: n.slice(0, 18), n: Math.max(0, n.length - 1), m };
    if (CACHE.size > 3000) CACHE.clear();
    CACHE.set(t, g);
  }
  return g;
}
export function likeness(a, b) {
  const x = grams(a), y = grams(b);
  if (!x.n || !y.n) return 0;
  let hit = 0;
  for (const [k, v] of x.m) hit += Math.min(v, y.m.get(k) || 0);
  return (2 * hit) / (x.n + y.n);
}
export const tooClose = (a, b) => { const x = grams(a), y = grams(b); return (x.head.length >= 10 && x.head === y.head) || likeness(a, b) >= 0.85; };
/* list: [{ t, … }] 가운데 t와 겹치는 첫 글(없으면 null) */
export const findClose = (t, list) => (list || []).find(o => o && o.t && tooClose(t, o.t)) || null;

/* 묶음 전체에서 서로 비슷한 평어: 반·번호 차례로 보아 앞 글과 겹치는 뒤 글(사용함으로 표시한 글은 두고 나머지 쪽을) → [{ i: 반 차례, id }] */
export function closeTexts(recs) {
  const kept = [], bad = [];
  const all = (recs || []).flatMap((r, i) => ((r && r.students) || []).filter(s => s && !s.skip && s.text && !s.stale).map(s => ({ i, id: s.id, t: s.text, d: !!s.d })));
  for (const x of [...all.filter(x => x.d), ...all.filter(x => !x.d)]) { if (!x.d && findClose(x.t, kept)) bad.push({ i: x.i, id: x.id }); else kept.push(x); }
  return bad;
}

/* ---------- 진행 셈: recs[i] = 그 반 채점 기록(없으면 null) ----------
   total 명단 학생(결번 뺌) · absent 결석 · ready 수준이 정해진 학생 · written 평어를 쓴 학생 · todo 평어를 쓸 학생 */
export function progress(classes, recs) {
  const out = (classes || []).map((c, i) => {
    const st = ((recs && recs[i] && recs[i].students) || []).filter(s => s && !s.skip && s.no > 0);
    const ready = st.filter(s => s.level).length, written = st.filter(s => s.text && !s.stale).length, todo = st.filter(s => s.level && (!s.text || s.stale)).length;
    const ab = new Set((recs && recs[i] && recs[i].settings && recs[i].settings.absent) || []), roster = rosterNos(c);
    return { ban: c.ban, total: roster.length, absent: roster.filter(n => ab.has(n)).length, ready, written, todo, state: !ready ? 'none' : todo ? 'part' : 'done' };
  });
  const sum = k => out.reduce((n, c) => n + c[k], 0);
  const total = sum('total'), absent = sum('absent'), need = total - absent;
  return { classes: out, bans: out.length, total, absent, pct: need > 0 ? Math.min(100, Math.round(sum('written') / need * 100)) : 0, ready: sum('ready'), written: sum('written'), todo: sum('todo') };
}

/* ---------- 모든 반 엑셀(CSV) ----------
   반은 「3-1반」으로(「3-1」은 엑셀이 날짜로 바꿈), =·+·-·@로 시작하는 글은 수식으로 읽히지 않게 */
const cell = v => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t)) t = `'${t}`; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function allCsv(classes, recs) {
  const lines = [['반', '번호', '수준', '점수', '평어']];
  (classes || []).forEach((c, i) => {
    const b = recs && recs[i], ab = new Set((b && b.settings && b.settings.absent) || []), by = new Map(((b && b.students) || []).map(s => [s.no, s]));
    for (const no of rosterNos(c)) {
      const s = by.get(no), on = s && !s.skip;
      lines.push([banLabel(c.ban), no, on ? LV_KO[s.level] || '' : ab.has(no) ? '결석' : '', on && s.score != null ? s.score : '', on ? s.text || '' : '']);
    }
  });
  return '\uFEFF' + lines.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
