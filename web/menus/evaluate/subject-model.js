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
// 표 위 제목 줄에서 「n반」 뒤에 올 수 있는 것(「1반장」·「3반별」은 반 이름이 아님)
const BAN_END = '(?=$|[^가-힣]|의\\s|학생)';
const nameLike = v => /^[가-힣]{2,4}$/.test(v) && (SURNAME.has(v[0]) || v.length === 4);
/* 붙여 넣은 글 → 칸 줄. 탭이 있으면 탭으로. 없으면(메신저·한글) 빈칸·쉼표로 나누되 「매우 잘함」「노력 요함」은 한 칸, 머리 줄보다 칸이 많으면 나머지는 마지막 칸(메모) */
export function toRows(text) {
  let n = 0;
  return String(text || '').replace(/\r/g, '').split('\n').map(l => {
    if (l.includes('\t')) return l.split('\t');
    const r = l.trim().replace(/(매우)\s+(잘\s*함|우수)/g, '$1$2').replace(/노력\s+(요\s*함|필요)/g, '노력요함').replace(/(\d)\s+(번|점|반|학년)(?=\s|,|$)/g, '$1$2').split(/\s*[,|]\s*|\s+/);
    if (r.some(c => HEAD.no.test(c))) n = r.length;
    return n && r.length > n ? [...r.slice(0, n - 1), r.slice(n - 1).join(' ')] : r;
  });
}
/* rows: 칸 줄(엑셀에서 붙여 넣은 글을 탭으로 나눔, 또는 파일). classes: 명단의 반, cur: 반 칸이 없을 때 쓸 반
   pick: 점수·수준이 여러 벌인 표(수행평가 1·2·3, 듣기·말하기)에서 읽을 벌(0부터)
   → { items: [{ ban, no, level, score, memo, absent }], skipped: [{ line, why }], scored: 점수로 수준을 나눈 학생 수, top: 그 가운데 가장 높은 점수, sets: 벌 이름(하나뿐이면 없음) } — 줄 번호는 1부터. 같은 반·번호가 두 번이면 뒤 줄 */
export function parseLevels(rows, { classes = [], cur = '', pick = 0 } = {}) {
  const R = (Array.isArray(rows) ? rows : []).map(r => (Array.isArray(r) ? r.map(s1) : []));
  const byBan = new Map(classes.map(c => [c.ban, c])), got = new Map(), skipped = [], byScore = new Map(), alias = new Map();
  let sets = [];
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
  const done = () => { const v = [...byScore.values()]; return { items: clean([...got.values()]), skipped, scored: v.length, top: v.length ? Math.max(...v) : 0, ...(sets.length ? { sets } : {}) }; };
  const num = c => /^\d{1,2}\s*번?$/.test(c);
  /* 표 위·표 사이 줄에 적힌 반(「4학년 1반 영어 말하기」 「가람반」 「3-1 | 3-2」) → 차례대로. 날짜와 「1~3반」 「1, 2반」은 반 하나가 아니라 뺌.
     only: 반 말고 다른 글이 있으면 제목으로 보지 않음(표 가운데 이어진 메모 줄 「1반 친구를 도움」) */
  const own = classes.map(c => c.ban.replace(/^[1-6]-/, '')).filter(b => b && !/^\d+$/.test(b));
  const TITLE = new RegExp(`(?<!\\d)([1-6])\\s*(?:학년도?\\s*|[-–—_.]\\s*)(\\d{1,2})\\s*반${BAN_END}|(?<![\\d\\-–—_.])(\\d{1,2})\\s*반${BAN_END}${own.length ? `|(?<![가-힣])(?:([1-6])\\s*(?:학년\\s*|-\\s*))?(${own.map(reEsc).join('|')})\\s*반${BAN_END}` : ''}`, 'g');
  const titleBans = (r, only) => {
    const cells = r.filter(Boolean);
    if (cells.length && cells.every(c => /^[1-6]\s*[-–—]\s*\d{1,2}$/.test(c))) { const l = cells.map(c => real(normBan(c))); return l.every(b => byBan.has(b)) ? l : []; }
    const t = cells.join(' ').replace(/\d{4}\s*[-./년]\s*\d{1,2}\s*[-./월]\s*\d{1,2}\s*일?|\d{1,2}\s*월\s*\d{1,2}\s*일/g, ' ');
    if (/\d\s*반?\s*[,·~∼、]\s*\d{1,2}\s*반|(?<!\d)\d{1,2}\s+\d{1,2}\s*반/.test(t)) return []; // 뒤쪽: 「1, 2반」이 칸으로 나뉜 것
    if (only && !/^[^가-힣A-Za-z0-9]*(?:\d{1,2}\s*명)?[^가-힣A-Za-z0-9]*$/.test(t.replace(TITLE, ' '))) return [];
    return [...t.matchAll(TITLE)].map(m => real(m[1] ? `${+m[1]}-${+m[2]}` : m[3] ? String(+m[3]) : m[4] ? `${m[4]}-${m[5]}` : m[5]));
  };
  // 옆으로 나란한 표 n개 가운데 k번째의 반: 반이 하나면 모두 그 반, 표 수와 같으면 차례대로
  const titleFor = (list, k, n) => (new Set(list).size === 1 ? list[0] : list.length === n ? list[k] : '');
  const kinds = head => {
    const at = k => head.findIndex(c => HEAD[k].test(c)), ni = at('no');
    return { at, ni, li: at('level'), si: at('score'), cols: head.map((c, i) => [i, i === ni ? '' : real(normBan(c))]).filter(([, b]) => byBan.has(b)) };
  };
  /* 점수·수준 칸을 벌로 묶음: 같은 종류가 또 나오거나 위 줄 이름이 바뀌면 다음 벌. 수준 칸이 하나뿐이면(점수만 여럿) 한 벌 → [{ name, li, si }] */
  const setsOf = (h, a, head, many) => {
    const isLv = i => HEAD.level.test(head[i]), lvs = many.filter(isLv).length;
    if (many.length < 2 || lvs === 1) return [];
    let up = '';
    const over = joined.has(h) ? head.map((c, i) => (up = R[h - 1][a + i] || up)) : [], out = [];
    for (const i of many) {
      const k = isLv(i) ? 'li' : 'si', top = over[i] || '', last = out[out.length - 1];
      if (last && last[k] < 0 && last.top === top) last[k] = i; else out.push({ li: -1, si: -1, top, [k]: i, own: alias.get(`${h}|${a + i}`) || R[h][a + i] });
    }
    const only = key => new Set(out.map(x => x[key])).size === out.length && out.every(x => x[key]);
    out.forEach((x, i) => { x.name = only('top') ? x.top : only('own') ? x.own : `${i + 1}번째${x.top ? ` ${x.top}` : ' 칸'}`; });
    return out;
  };
  /* 표 하나: 머리 줄 h, 칸 a~z, 줄은 to 앞까지. home(반 칸이 없을 때의 반) → 마지막에 쓴 home */
  const readTable = (h, to, [a, z], home, k, n) => {
    const cut = r => (r || []).slice(a, z), head = cut(R[h]).map(squash);
    const { at, ni, cols: cols0 } = kinds(head), body = R.slice(h + 1, to);
    let { li, si } = kinds(head), span = [0, Infinity];
    // 번호 × 반 표: 수준·점수 칸이 없고 반 이름이 머리에 있음
    let cols = cols0;
    // 두 줄 머리: 위 줄에 반(셀 병합이면 첫 칸에만), 아래 줄은 「번호 | 수준 | 수준」
    const many = head.map((c, i) => i).filter(i => i !== ni && (HEAD.level.test(head[i]) || HEAD.score.test(head[i])));
    let two = false;
    if (many.length > 1 && h > 0) {
      let b = '';
      const top = cut(R[h - 1]), up = head.map((c, i) => (b = real(normBan(top[i])) || b)), hit = many.filter(i => byBan.has(up[i]));
      if (new Set(hit.map(i => up[i])).size > 1) { cols = hit.map(i => [i, up[i]]); two = true; }
    }
    if ((two || (li < 0 && si < 0)) && cols.length) {
      body.forEach((r0, j) => {
        const r = cut(r0), no = +(/^\d{1,2}$/.exec(r[ni] || '') || [0])[0];
        if (!no) return;
        for (const b of new Set(cols.map(x => x[1]))) {
          const cs = cols.filter(x => x[1] === b).map(x => r[x[0]]), w = cs.map(wordOf).find(Boolean) || '', sc = cs.map(scoreOf).find(v => v != null);
          if (w || sc != null) put(h + j + 2, b, no, w, sc ?? null, '');
        }
      });
      return home;
    }
    const group = setsOf(h, a, head, many);
    if (group.length > 1) {
      if (!sets.length) sets = group.map(x => x.name);
      const x = group[pick];
      if (!x) { skipped.push({ line: h + 1, why: `고른 「${sets[pick] || ''}」 칸이 없는 표` }); return home; }
      li = x.li; si = x.si; span = [Math.min(...[li, si].filter(i => i >= 0)), pick + 1 < group.length ? Math.min(...[group[pick + 1].li, group[pick + 1].si].filter(i => i >= 0)) : Infinity];
    } else if (li >= 0) si = many.filter(i => i < li && HEAD.score.test(head[i])).pop() ?? si; // 「1차 점수 | 2차 점수 | 총점 | 수준」: 수준 바로 앞의 점수
    const gi = at('grade'), bi = at('ban'), nm = at('name'), memos = head.map((c, i) => i).filter(i => i !== li && i !== si && HEAD.memo.test(head[i]));
    const mi = memos.find(i => i > span[0] && i < span[1]) ?? memos[0] ?? -1; // 고른 벌 옆의 메모 먼저
    let g = '', b = '';
    body.forEach((r0, j) => {
      const r = cut(r0);
      // 셀 병합으로 빈 학년·반 칸은 위 줄 것
      if (gi >= 0 && r[gi]) { const x = (/[1-6]/.exec(r[gi]) || [''])[0]; if (x !== g) { g = x; if (!(bi >= 0 && r[bi])) b = ''; } }
      if (bi >= 0 && r[bi]) b = normBan(r[bi]);
      const no = +(/^(\d{1,3})\s*번?$/.exec(r[ni] || '') || [0, 0])[1];
      if (!no) { if (bi < 0 && !r0.some(num)) home = titleFor(titleBans(r0, true), k, n) || home; return; } // 표 가운데 「3학년 2반」 줄: 다음 줄부터 그 반
      if (nm >= 0 && squash(r[nm]).length >= 2) names.push(/^[가-힣]{2,5}$/.test(squash(r[nm])) ? squash(r[nm]) : r[nm]);
      const w = li >= 0 ? wordOf(r[li]) : '', sc = si >= 0 ? scoreOf(r[si]) : li >= 0 && !w ? scoreOf(r[li]) : null;
      if (!w && sc == null) { if (li >= 0 && r[li]) skipped.push({ line: h + j + 2, why: `수준을 알아보지 못함(${r[li].slice(0, 10)})` }); return; }
      const ban = bi < 0 ? home : g && /^(\d+|[^-\d][^-]*)$/.test(b) ? `${g}-${b}` : b;
      put(h + j + 2, byBan.has(real(ban)) ? ban : byBan.has(b) ? b : ban, no, w, sc, mi >= 0 ? r[mi] : '');
    });
    return home;
  };
  /* 옆으로 나란한 표(「번호 수준 번호 수준」 — 한 반을 두 단으로, 또는 반마다 한 단): 칸 자리 [시작, 끝). 나눈 단마다 수준·점수 칸이 있을 때만 */
  const bands = r => {
    const head = r.map(squash), at = head.map((c, i) => (HEAD.no.test(c) ? i : -1)).filter(i => i >= 0), first = head.findIndex(Boolean), d = at[0] - first;
    if (at.length < 2) return [[0, Infinity]];
    const from = at.map((p, i) => (i ? (p - d > at[i - 1] && head[p - d] === head[first] ? p - d : p) : 0)), out = from.map((f, i) => [f, from[i + 1] ?? Infinity]);
    return out.every(([f, z]) => { const x = kinds(head.slice(f, z)); return x.li >= 0 || x.si >= 0; }) ? out : [[0, Infinity]];
  };
  // 합친 칸 때문에 두 줄인 머리(「번호 | 성명 | 수행평가」 아래 「  |  | 점수 | 수준」): 아래 줄에 위 줄의 이름을 채워 그 줄을 머리로(위 줄은 반 이름을 볼 때 그대로 씀)
  const joined = new Set();
  for (let i = 0; i + 1 < R.length; i++) {
    const up = R[i], ni = up.findIndex(c => HEAD.no.test(squash(c))), low = R[i + 1].map(squash), has = low.filter(Boolean);
    if (ni < 0 || low[ni] || !has.length || !has.every(c => /^[^\d※]{1,8}$/.test(c.replace(/\([^)]*\)$/, ''))) || !low.some(c => HEAD.level.test(c) || HEAD.score.test(c))) continue;
    R[i + 1] = Array.from({ length: Math.max(up.length, low.length) }, (_, j) => R[i + 1][j] || up[j] || '');
    joined.add(++i);
  }
  // 머리 줄: 「번호」가 있고 수준·점수·반 칸이 있는 줄. 첫 표는 위 15줄 안, 아래에 또 나오면(반마다 이어 붙인 표) 그 줄부터 다음 표
  const isHead = r => { const h = r.map(squash); if (!h.some(c => HEAD.no.test(c))) return false; const x = kinds(h); return x.li >= 0 || x.si >= 0 || x.cols.length > 0; };
  const h1 = R.slice(0, 15).findIndex(r => r.some(c => HEAD.no.test(squash(c)))), h0 = h1 >= 0 && joined.has(h1 + 1) ? h1 + 1 : h1;
  // 「번호 | 이름 | 듣기 | 말하기」처럼 머리에 「수준」이 없고 칸이 거의 수준 낱말인 표: 그 칸을 수준 칸으로(이름은 alias에). 그대로 두면 첫 칸만 수준이 되고 나머지 「중 하」가 메모로 들어감
  const noHeads = R.map((r, i) => i).filter(i => R[i].some(c => HEAD.no.test(squash(c))));
  for (const [q, h] of noHeads.entries()) {
    if (isHead(R[h])) continue;
    const hd = R[h].map(squash), ni = hd.findIndex(c => HEAD.no.test(c)), body = R.slice(h + 1, noHeads[q + 1] ?? R.length).filter(r => num(r[ni] || '')), low = R[h + 1] && !R[h + 1].some(num) ? R[h + 1] : [];
    let last = '';
    for (let i = ni + 1; i < Math.max(hd.length, ...body.map(r => r.length)); i++) {
      last = R[h][i] || last;
      const full = body.map(r => r[i]).filter(Boolean);
      if (!last || full.length < 2 || full.length * 2 < body.length || full.filter(wordOf).length < full.length * 0.8 || ['grade', 'ban', 'name', 'memo'].some(k => HEAD[k].test(hd[i] || ''))) continue;
      alias.set(`${h}|${i}`, low[i] || last); R[h][i] = '수준';
    }
  }
  if (h0 >= 0 && isHead(R[h0])) {
    const heads = R.map((r, i) => i).filter(i => i === h0 || (i > h0 && !joined.has(i + 1) && isHead(R[i]) && R[i].some(c => /번호$/.test(squash(c)))));
    let homes = [];
    heads.forEach((h, i) => {
      const B = bands(R[h]), n = B.length;
      // 머리 위 제목 줄의 반(앞 표의 학생 줄까지 올라가며 가장 가까운 것). 없으면 앞 표의 반을 이음(쪽마다 되풀이되는 머리 줄)
      let list = [];
      for (let j = h - 1; j > (i ? heads[i - 1] : -1) && !list.length && !(i && R[j].some(num)); j--) list = titleBans(R[j]);
      homes = B.map((x, k) => readTable(h, heads[i + 1] ?? R.length, x, titleFor(list, k, n) || homes[k] || homes[0] || cur, k, n));
    });
    return done();
  }
  // 머리가 없는 줄: [학년] [반] 번호 [이름] 수준 [메모] — 수준 낱말 앞의 숫자·반 이름으로
  const isName = c => nameLike(c) || /^[가-힣A-Za-z]+(?: [가-힣A-Za-z]+)+$/.test(c); // 띄어 쓴 이름(「응우옌 티 마이」)도
  // 수준만 잇달아 여러 칸인 줄(「1 상 중 하」)이 절반을 넘으면 여러 벌: 첫 수준 칸 자리 lv0부터 sets.length칸
  const runs = R.map(r => { const f = r.findIndex((c, i) => i > 0 && wordOf(c)); let n = f < 0 ? 0 : 1; while (n && wordOf(r[f + n] || '')) n++; return [f, n]; }).filter(x => x[1]);
  const often = l => [...l.reduce((m, v) => m.set(v, (m.get(v) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1])[0][0];
  const multi = runs.filter(x => x[1] > 1), lv0 = multi.length > 1 && multi.length * 2 > runs.length ? often(multi.map(x => x[0])) : -1;
  if (lv0 > 0) sets = Array.from({ length: often(multi.map(x => x[1])) }, (_, i) => `${i + 1}번째 수준`);
  const readLine = (line, r0, home) => {
    let r = r0, li = r.findIndex((c, i) => i > 0 && wordOf(c));
    if (!r.some(Boolean)) return;
    if (lv0 > 0 && li >= lv0 && li < lv0 + sets.length) {
      if (!wordOf(r[lv0 + pick] || '')) return; // 고른 벌에는 아직 적지 않은 학생
      r = [...r.slice(0, lv0), r[lv0 + pick], ...r.slice(lv0 + sets.length)]; li = lv0;
    }
    if (li < 0) { names.push(...r.filter((c, i) => i && num(r[i - 1]) && isName(c))); skipped.push({ line, why: '번호와 수준을 찾지 못함' }); return; } // 수준이 빈 학생의 이름도 다른 학생 메모에서 가림
    const all = r.slice(0, li).filter(Boolean), gc = all.find(c => /^[1-6]\s*학년$/.test(c)), g = gc ? gc[0] : '', before = all.filter(c => c !== gc);
    const ns = before.filter(num).map(c => parseInt(c, 10));
    const bc = before.find(c => !num(c) && (byBan.has(real(normBan(c))) || /^(?:[1-6]\s*(?:학년|[-–—])\s*)?\d{1,2}\s*반$/.test(c)));
    names.push(...before.filter(c => c !== bc && isName(c)));
    const no = ns[ns.length - 1];
    if (!no) { skipped.push({ line, why: '번호를 찾지 못함' }); return; }
    let ban = bc ? normBan(bc) : ns.length >= 3 ? `${ns[0]}-${ns[1]}` : ns.length === 2 ? String(ns[0]) : '';
    // 학년이 따로 적힌 줄(「4학년 1반 5 상」): 학년과 반을 합침. 반 없이 학년만이면 고른 반이 그 학년일 때만 그 반
    if (g && ban) { if (!ban.includes('-') && !(byBan.has(ban) && !/^\d+$/.test(ban))) ban = `${g}-${ban}`; }
    else if (!ban) ban = !g || !banGrade(home) || banGrade(home) === +g ? home : '';
    // 한 줄에 두 학생(「5번 상 성실 8번 중 차분」): 메모 안에 더 큰 「번호 수준」이 또 나오면 거기서 나눔. 「8번 중 2번 성공」「8번 상 받음」은 횟수라 메모 그대로
    const rest = r.slice(li + 1).filter(Boolean), k = rest.findIndex((c, i) => /^\d{1,2}\s*번$/.test(c) && parseInt(c, 10) > no && wordOf(rest[i + 1] || '') && !/^(?:\d|받|탔|탐|탄)/.test(rest[i + 2] || ''));
    put(line, ban, no, wordOf(r[li]), null, (k < 0 ? rest : rest.slice(0, k)).join(' '));
    if (k >= 0) readLine(line, rest.slice(k), ban || home);
  };
  /* 머리 없이 두세 단으로 늘어놓은 줄(「1 김하늘 상 14 이바다 중」): 같은 칸 자리에서 번호·(이름)·수준이 되풀이되는 줄이 둘 이상이고 절반이 넘으면 그 자리에서 나눔 */
  const again = r => {
    const li = r.findIndex((c, i) => i > 0 && wordOf(c)), out = [];
    let no = li - 1;
    while (no >= 0 && !num(r[no])) no--;
    if (li < 0 || no < 0) return out;
    for (let j = li + 1; j < r.length; j++) {
      if (!num(r[j])) continue;
      const q = wordOf(r[j + 1]) ? j + 1 : /^[가-힣A-Za-z ]{2,12}$/.test(r[j + 1] || '') && wordOf(r[j + 2]) ? j + 2 : 0;
      if (q) { out.push(j - no > li ? j - no : j); j = q; }
    }
    return out;
  };
  const cnt = new Map(), lined = R.filter(r => r.some((c, i) => i > 0 && wordOf(c))).length;
  for (const r of R) for (const j of again(r)) cnt.set(j, (cnt.get(j) || 0) + 1);
  const cuts = [0, ...[...cnt].filter(([, v]) => v > 1 && v * 2 >= lined).map(([j]) => j).sort((x, y) => x - y)];
  const homes = cuts.map(() => cur);
  let seen = false;
  R.forEach((r, i) => {
    if (!r.some(num) && !r.some(wordOf)) {
      const list = titleBans(r, seen);
      if (list.length) { homes.forEach((_, k) => { homes[k] = titleFor(list, k, homes.length) || homes[k]; }); return; }
    }
    if (r.some(num)) seen = true;
    const v = r.filter(Boolean);
    // 「1 상 2 중 3 하」: 번호·수준만 번갈아 적은 줄
    if (v.length >= 4 && v.length % 2 === 0 && v.every((c, j) => (j % 2 ? wordOf(c) : num(c)))) { for (let j = 0; j < v.length; j += 2) readLine(i + 1, v.slice(j, j + 2), homes[cuts.length * 2 === v.length ? j / 2 : 0]); return; }
    if (!v.length || cuts.length < 2) { readLine(i + 1, r, homes[0]); return; }
    cuts.forEach((f, k) => readLine(i + 1, r.slice(f, cuts[k + 1]), homes[k]));
  });
  return done();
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

/* 엑셀 파일의 시트들 → { rows, ban }(parseLevels에 넣을 줄과 반 칸이 없을 때의 반). 시트 이름이 명단의 반(「3-1」「2반」)이면 그 시트들을
   반 줄과 함께 이어 붙임(반마다 시트를 나눈 파일). 아니면 첫 시트만, 반은 파일 이름(「3-1 영어.xlsx」)에서. 어느 반인지 안 적혔으면 ban은 '' */
export function sheetLines(sheets, classes, file = '') {
  const all = sheets || [], hit = all.map(s => ({ ban: banOfFile(`${s.name}.x`, classes), rows: s.rows })).filter(s => s.ban);
  if (hit.length > 1) return { rows: hit.flatMap(s => [[banLabel(s.ban)], ...s.rows, []]), ban: '' };
  return hit.length ? hit[0] : { rows: (all[0] || { rows: [] }).rows, ban: banOfFile(file, classes) || '' };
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
