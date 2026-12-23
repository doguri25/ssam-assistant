/* 학급: 학교에서 받은 진도표(교과·창체 연간지도계획)와 학년별 기초시간표를 글에서 읽기 (AI 없음, 화면 없음).
   글은 core/files.js의 readText가 한글 표를 「칸 | 칸」 줄로 바꾼 것. 합친 칸 때문에 줄마다 칸 수가 다름 */

import { schoolYearOf, yearOfMonth, weekday, isDate, addDays } from '../../core/calendar.js';
export { schoolYearOf };

export const normName = s => String(s == null ? '' : s).replace(/\s+/g, '');
/* 시간표 파일의 빈 시간 표시(「-」「×」「/」 같은 것만 든 칸)는 빈칸으로 — 교과로 세지 않게 */
export const slotName = s => (/^[-‐‑‒–—―−－ㅡ~·.xX×✕✖╳/／]+$/.test(normName(s)) ? '' : normName(s));

// 「3.2~3.6」「3. 2.~3. 6.」「3.2∼3.6」「3.2.(월)~3.6.(금)」「3/2~3/6」「3월 2일~3월 6일」
const PERIOD = /^(\d{1,2})\s*(?:[./]|월)\s*(\d{1,2})\s*[.일]?\s*(?:\([^)]{1,3}\))?\s*[~∼〜～–-]\s*(\d{1,2})\s*(?:[./]|월)\s*(\d{1,2})\s*[.일]?\s*(?:\([^)]{1,3}\))?$/;
// 뒤쪽 월을 뺀 「3월 2일~6일」
const PERIOD_DAY = /^(\d{1,2})\s*월\s*(\d{1,2})\s*일?\s*(?:\([^)]{1,3}\))?\s*[~∼〜～–-]\s*(\d{1,2})\s*일\s*(?:\([^)]{1,3}\))?$/;
// 뒤쪽 월을 뺀 점 꼴 「8.24~28」 — 한 주 안일 때만
const PERIOD_DOT = /^(\d{1,2})\s*[./]\s*(\d{1,2})\s*\.?\s*(?:\([^)]{1,3}\))?\s*[~∼〜～–-]\s*(\d{1,2})\s*\.?\s*(?:\([^)]{1,3}\))?$/;
// 주와 기간을 한 칸에 적은 꼴의 주 「1주(8.24~8.28)」
const WEEK_LEAD = /^제?\s*(\d{1,2})\s*주차?\s*(?=[(（\d])/;
/* 기간 칸 → [글, 월, 일, 끝 월, 끝 일] 또는 null. 앞의 주(「1주(8.24~8.28)」)·바깥 괄호·연도(「2026. 8. 24. ~ 2026. 8. 28.」「2026-08-24~2026-08-28」)는 빼고 읽음 */
function periodOf(v) {
  const s = String(v == null ? '' : v).trim().replace(WEEK_LEAD, '').replace(/^[(（]\s*(\d.*\d[.일]?\s*(?:\([^)]{1,3}\))?)\s*[)）]$/, '$1')
    .replace(/20\d{2}\s*-\s*(\d{1,2})\s*-\s*(\d{1,2})/g, '$1.$2').replace(/20\d{2}\s*[./년]\s*(?=\d{1,2}\s*[./월])/g, '');
  const m = PERIOD.exec(s);
  if (m) return m;
  const dot = PERIOD_DOT.exec(s), d = PERIOD_DAY.exec(s) || (dot && +dot[3] > +dot[2] && +dot[3] - +dot[2] < 7 && +dot[3] < 32 ? dot : null);
  return d && [d[0], d[1], d[2], d[1], d[3]];
}
// 차시 칸 「5/14」, 두 시간 줄 「2~3/4」(물결표·줄표는 기간 칸 PERIOD와 같은 글자 — 「2～3/4」「2–3/4」)
const LESSON_NO = /^\d+(?:\s*[~∼〜～–-]\s*\d+)?\s*\/\s*\d+$/;
const SUB_AREA = /^(자율.?자치활동|동아리활동|진로활동)$/;
const pad = n => String(n).padStart(2, '0');

/* 날짜 없이 「3월 2주」로만 적은 시기 → 그 주의 월요일. 그 달 1일이 월~목이면 그 주가 1주, 금~일이면 다음 주가 1주 */
const MONTH_WEEK = /^(\d{1,2})\s*월\s*(?:제\s*)?([1-6])\s*주차?$/;
function monthWeek(mon, wk, year) {
  if (mon < 1 || mon > 12) return '';
  const first = `${yearOfMonth(mon, year)}-${pad(mon)}-01`, d = weekday(first);
  return addDays(first, (d >= 1 && d <= 4 ? 1 - d : (8 - d) % 7) + 7 * (wk - 1));
}
/* 「8.24~8.29」의 첫날. 1~2월은 학년도 다음 해, 다만 2월에 시작해 3월 넘어 끝나는 주(일~토로 적은 학년도 첫 주 「2.28~3.6」)는 그 학년도 */
export function periodStart(period, year) {
  const mw = MONTH_WEEK.exec(String(period == null ? '' : period).trim());
  if (mw) return monthWeek(+mw[1], +mw[2], year);
  const m = periodOf(period);
  if (!m) return '';
  const mon = +m[1], day = +m[2], end = +m[3];
  if (mon < 1 || mon > 12 || day < 1 || day > 31) return '';
  return `${mon <= 2 && end >= 3 ? year : yearOfMonth(mon, year)}-${pad(mon)}-${pad(day)}`;
}
/* 저장된 차시(기간·첫날)의 학년도: 그 기간을 그 학년도로 읽으면 같은 첫날이 나오는 해 */
export function lessonYear(l) {
  const y = +String(l && l.from).slice(0, 4);
  return [y, y - 1].find(x => periodStart(l.period, x) === l.from) || schoolYearOf(l.from);
}

/* 그 학년도로 읽은 기간이 주(월~금, 일~토)에 맞는 정도: 월~금 2, 공휴일로 늦게 시작해 금요일에 끝남 1, 일~토 2, 그 밖 0 */
function weekFit(period, year) {
  const m = periodOf(period), s = periodStart(period, year);
  if (!m || !s) return 0;
  const e = `${+s.slice(0, 4) + (+m[3] < +m[1] ? 1 : 0)}-${pad(+m[3])}-${pad(+m[4])}`;
  if (!isDate(s) || !isDate(e) || e < s) return 0;
  const a = weekday(s), b = weekday(e);
  return b === 5 ? (a === 1 ? 2 : a > 1 && a < 5 ? 1 : 0) : b === 6 && a === 0 ? 2 : 0;
}
/* 글에 학년도가 없는 진도표의 학년도: 1·2월에 지난 학년도 자료에서 준비하면 다음 학년도, 3월이 지나도 학년도를 안 바꿨으면 오늘이 든 학년도,
   그 밖에는 지금 자료의 학년도(year). 다만 기간(「3.2~3.6」)의 요일이 지금 자료의 학년도와 더 잘 맞으면 그 학년도(지난 학년도 진도표를 늦게 넣음).
   year가 없으면 예전처럼 오늘이 든 학년도 */
export function jindoYear(periods, { today, year } = {}) {
  const ty = schoolYearOf(today);
  if (!Number.isInteger(year)) return ty;
  const m = +String(today).slice(5, 7), prep = (m === 1 || m === 2) && year < ty + 1 ? ty + 1 : 0;
  const base = prep || Math.max(year, ty);
  if (base === year) return base;
  const list = [...new Set((periods || []).map(p => String(p == null ? '' : p).trim()).filter(periodOf))];
  const fit = y => list.reduce((n, p) => n + weekFit(p, y), 0);
  return fit(year) > fit(base) ? year : base;
}

/* 칸 나누기: 한글 표 글은 「|」, 엑셀·CSV(readText)·붙여 넣은 엑셀 표는 탭(빈 칸도 자리를 지킴). 탭이 「|」보다 많은 줄만 탭으로
   (한글 칸 안의 탭, 엑셀 칸 안의 「|」는 칸을 나누지 않게) */
const count = (s, ch) => s.split(ch).length - 1;
const cells = line => (count(line, '\t') > count(line, '|') ? line.split('\t') : line.split(/\s*\|\s*/)).map(c => c.trim());

/* 표 머리줄 「국어 교육과정 연간지도계획」의 교과 이름: 앞의 학년도·학기·학년과 끝의 「과」(국어과 → 국어)를 뺌.
   「연간 지도 계획」처럼 띄어 써도, 교육과정이 없어도(그때는 줄이 그 제목으로 끝나고 이름이 짧을 때만 — 「※ 각 교과 연간지도계획에 따라…」는 아님) */
const HEAD_CUR = /^(.+?)\s*교육\s*과정\s*연간\s*지도\s*계획/;
const HEAD_BARE = /^(.+?)\s*연간\s*지도\s*계획\s*(?:\(.*\))?\s*$/;
const KNOWN = ['국어', '수학', '사회', '과학', '영어', '음악', '미술', '체육', '도덕', '실과', '바른생활', '슬기로운생활', '즐거운생활', '통합', '정보'];
function headName(line) {
  const cur = HEAD_CUR.exec(line), m = cur || (line.includes('|') ? null : HEAD_BARE.exec(line));
  if (!m) return null;
  const source = m[1].trim();
  let n = normName(source).replace(/\d{4}학년도/g, '').replace(/[1-6]학년/g, '').replace(/[12]학기/g, '').replace(/^[\d.)·-]+/, '');
  if (/과$/.test(n) && KNOWN.includes(n.slice(0, -1))) n = n.slice(0, -1);
  if (!n || (!cur && (!/^[가-힣A-Za-z()·⋅]+$/.test(n) || n.length > 12 || /교과|각/.test(n)))) return null;
  return { source, name: n === '창의적체험활동' ? '창체' : n, n };
}

const NEXT_SHEET = '\u001d'; // 엑셀 시트 사이
/* 엑셀 시트들(core/sheet.js readSheets) → 글(시트 사이는 NEXT_SHEET 줄 — parseJindo가 앞 시트의 교과를 잇지 않게). 교과마다·반마다 시트가 따로인 파일에서 첫 시트만 읽지 않게.
   표 제목 없이 시트 이름만 「국어」「수학과」「국어 2학기」면 그 이름을 제목으로 붙임.
   grade를 주면(진도표) 학년마다 시트가 있는 파일은 그 학년 시트만(모르는 학년이면 첫 시트의 학년) — 여러 학년의 같은 교과가 한 교과로 이어지지 않게 */
export function sheetsText(sheets, { grade } = {}) {
  let list = (sheets || []).map(s => {
    const rows = (s.rows || []).map(r => (r || []).map(c => String(c == null ? '' : c).replace(/\s*\r?\n\s*/g, ' ')).join('\t').replace(/\t+$/, ''));
    const lines = rows.map(l => l.trim()), isRow = r => cells(r).some(x => LESSON_NO.test(x));
    const head = lines.map(l => headName(l)).find(Boolean), named = headName(`${String(s.name || '').replace(/[()（）\[\]_-]+/g, ' ').replace(/\s*\d+\s*$/, '').trim()} 연간지도계획`);
    const known = named && (KNOWN.includes(named.name) || named.name === '창체') && rows.some(isRow);
    const g = /(?:^|[^\d])([1-6])\s*학년(?!도)/.exec(`${s.name || ''} ${head ? head.source : ''} ${lines.slice(0, 5).filter(l => !isRow(l)).join(' ')}`);
    const use = !!head || rows.some(r => isRow(r) || /차시|교시/.test(r) || DAYS.every(d => cells(r).includes(d)));
    return { g: g ? +g[1] : 0, use, text: [...(!head && known ? [`${named.name} 연간지도계획`] : []), ...rows].join('\n').trim() };
  }).filter(x => x.text);
  // 진도표·시간표가 아닌 시트(명렬표 등)는 뺌 — 규칙으로 못 읽으면 이 글이 AI로 감. 하나도 없으면 예전처럼 첫 시트만
  list = list.some(x => x.use) ? list.filter(x => x.use) : list.slice(0, 1);
  if (grade !== undefined && new Set(list.map(x => x.g).filter(Boolean)).size > 1) {
    const g = list.some(x => x.g === grade) ? grade : (list.find(x => x.g) || {}).g;
    list = list.filter(x => !x.g || x.g === g);
  }
  return list.map(x => x.text).join(`\n${NEXT_SHEET}\n`);
}

/* 단원 칸이 아닌 칸: 성취기준(「[6과01-01] …」), 월 칸이 따로 있는 표의 날짜만 적은 기간(「2~6」「2일~6일」) */
const NOT_UNIT = /^\[?\s*\d[가-힣]{1,3}\d{2}\s*-\s*\d{2}|^\d{1,2}\s*일?\s*[~∼〜～–-]\s*\d{1,2}\s*일?$/;
/* 표 머리 줄에서 「차시」 칸이 「학습 주제·학습 내용·제재」 칸보다 앞인 표 → 차시 칸부터 센 자리 { title, pages, len }, 주제가 앞인 표는 {}, 머리 줄이 아니면 null.
   unit: 「단원」 칸 자리(대단원·중단원이면 뒤의 것, 없으면 -1), width: 머리 줄 칸 수 — 단원 뒤에 성취기준·영역 칸이 더 있는 표에서 단원만 읽게(칸 수가 같은 줄만) */
const TOPIC_H = /^(?:주요)?(?:학습|수업)?(?:주제|내용|제재|활동)명?(?:및.*)?$/;
function headCols(c) {
  const h = c.map(x => normName(x).replace(/\([^)]*\)$/, '')), no = h.findIndex(x => /^차시(?:\/.*)?$/.test(x));
  // 「제재 | 차시 | 학습 주제」는 주제 칸이 먼저
  let at = h.findIndex(x => TOPIC_H.test(x) && /주제/.test(x));
  if (at < 0) at = h.findIndex(x => TOPIC_H.test(x));
  if (no < 0 || at < 0) return null;
  const unit = { unit: h.map(x => /^[대중소]?단원명?$/.test(x)).lastIndexOf(true), width: c.length, mon: h.findIndex(x => x === '월'), wk: h.findIndex(x => /^주차?$/.test(x)) };
  if (at < no) return unit;
  const pg = c.findIndex((x, i) => i > at && /쪽|페이지/.test(x));
  return { ...unit, title: at - no, pages: (pg < 0 ? at + 1 : pg) - no, len: h.length - no };
}

/* 진도표 글 → 교과마다 차시 목록. 한 줄 = 1시간(「2~3/4」 두 시간 줄은 한 시간씩). 글에 학년도가 없으면 jindoYear(지금 자료의 학년도 year·오늘·기간 요일), year가 없으면 오늘이 든 학년도 */
export function parseJindo(text, { today, year: dataYear } = {}) {
  const src = String(text || '');
  const ym = /(\d{4})\s*학년도/.exec(src);
  const year = ym ? +ym[1] : jindoYear(src.split(/\r?\n/).flatMap(cells).filter(periodOf), { today, year: dataYear });
  const subjects = [], secs = new Map(); // 교과 → 표마다 { total, n }
  let cur = null, sec = null, week = null, period = '', unit = '', cols = {}, mon = 0, mw = '';
  for (const raw of src.split(/\r?\n/)) {
    if (raw === NEXT_SHEET) { cur = null; continue; }
    const line = raw.trim();
    const head = headName(line);
    if (head) {
      const { source, name, n } = head;
      // 같은 교과 머리줄이 다시 나오면(1·2학기 표가 한 파일에 따로) 한 교과로 이어 붙임 — 따로 두면 둘 다 넣을 때 뒤 표가 앞 표를 지움
      cur = subjects.find(s => s.name === name);
      if (!cur) { cur = { name, source, total: null, pick: !SUB_AREA.test(n), lessons: [] }; subjects.push(cur); secs.set(cur, []); }
      sec = { total: null, n: 0 };
      secs.get(cur).push(sec);
      week = null; period = ''; unit = ''; cols = {}; mon = 0; mw = '';
      continue;
    }
    if (!cur) continue;
    const tm = /총\s*시수\s*[:：]\s*(\d+)/.exec(line);
    if (tm && sec.total == null) { sec.total = +tm[1]; continue; }
    const c = cells(raw);
    const k = c.findIndex(x => LESSON_NO.test(x));
    if (k < 0) { cols = headCols(c) || cols; continue; }
    // 차시 칸 바로 앞이 학습 주제, 바로 뒤가 쪽수. 차시가 앞인 표는 머리 줄의 자리대로(차시와 주제 사이의 합친 칸이 빠진 줄은 그만큼 당김)
    const flip = !!cols.title, gap = flip ? Math.max(0, Math.min(cols.len - (c.length - k), cols.title - 1)) : 0;
    if (!flip && k < 1) continue;
    const title = flip ? c[k + cols.title - gap] : c[k - 1], pg = flip ? k + cols.pages - gap : k + 1;
    if (!title) continue;
    const only = cols.unit >= 0 && c.length === cols.width ? cols.unit : -1;
    // 앞 두 칸이 「월 | 주」인 표(12 | 4), 「12월 4주」 한 칸 — 기간 칸이 없을 때 쓸 시기(byMonth). 합친 칸이 빠진 줄은 숫자가 하나면 주
    if (cols.mon === 0 && cols.wk === 1) {
      const lead = c.slice(0, 2).map(x => /^제?\s*(\d{1,2})\s*(월|주차?)?$/.exec(x)), whole = c.length === cols.width;
      const m = lead[0] && (whole || lead[1] || lead[0][2] === '월') && lead[0][2] !== '주' ? lead[0] : null, w = lead[1] || (!whole && !m ? lead[0] : null);
      if (m) mon = +m[1];
      if (w && mon) mw = `${mon}월 ${+w[1]}주`;
    }
    for (const [i, x] of c.slice(0, flip ? k : k - 1).entries()) {
      if (/^\d{1,2}\s*월\s*제?\s*\d\s*주차?$/.test(x)) mw = x;
      const w = /^제?\s*(\d+)\s*(?:주차?)?$/.exec(x);
      if (!x || /^\d{1,2}\s*월(?:\s*\d\s*주차?)?$/.test(x)) continue; // 「4월」「3월 2주」 칸은 단원이 아님
      if (w) week = +w[1];
      else if (periodOf(x)) { period = x; const lead = WEEK_LEAD.exec(x); if (lead) week = +lead[1]; }
      else if (only < 0 ? !NOT_UNIT.test(x) : i === only) unit = x;
    }
    const no = c[k].replace(/\s+/g, ''), two = /^(\d+)[~∼〜～–-](\d+)\/(\d+)$/.exec(no);
    const nos = two && +two[2] >= +two[1] && +two[2] - +two[1] < 10 ? Array.from({ length: +two[2] - +two[1] + 1 }, (_, i) => `${+two[1] + i}/${two[3]}`) : [no];
    for (const x of nos) cur.lessons.push({ week, period, from: periodStart(period, year), mw, unit, title, no: x, pages: c[pg] || '', memo: c[pg + 1] || '' });
    sec.n += nos.length;
  }
  // 총 시수: 차시가 있는 표마다 적힌 총 시수의 합(한 표라도 없으면 모름)
  for (const s of subjects) {
    const t = secs.get(s).filter(x => x.n || x.total != null);
    s.total = t.length && t.every(x => x.total != null) ? t.reduce((a, x) => a + x.total, 0) : null;
  }
  for (const s of subjects) byMonth(s, year);
  return { year, subjects: subjects.filter(s => s.lessons.length) };
}
/* 기간 칸이 없는 표의 「월·주」: 주가 달마다 1주부터 다시 세는 표(12월 4주 → 1월 1주)면 그 시기를 기간으로 — 주 번호로 읽으면 한 해 차시가 모두 1~5주에 몰림.
   달이 바뀌어도 이어 세는 주(3월 4주 → 4월 5주)는 그대로 주 번호 */
function byMonth(s, year) {
  const ls = s.lessons, of = l => MONTH_WEEK.exec(l.mw || '');
  let back = false;
  for (let i = 1; i < ls.length; i++) { const a = of(ls[i - 1]), b = of(ls[i]); if (a && b && a[1] !== b[1] && +b[2] <= +a[2]) back = true; }
  const use = back && ls.every(l => !l.period && of(l));
  s.lessons = ls.map(({ mw, ...l }) => (use ? { ...l, week: null, period: mw, from: periodStart(mw, year) } : l));
}

const DAYS = ['월', '화', '수', '목', '금'];
/* 교시 칸: 「1」 또는 「1교시」 → 1, 아니면 0 */
const periodNo = x => { const m = /^(\d{1,2})\s*(?:교시)?$/.exec(String(x || '').trim()); return m ? +m[1] : 0; };

/* 학년별 기초시간표 글에서 우리 반({학년}-{반}) 칸 읽기 → { periods, cells[요일][교시-1] } 또는 null.
   교시 칸이 숫자(「1」·「1교시」)인 줄까지. 4·5교시 사이 「점심시간」, 머리 아래 「아침활동」 같은 줄은 2줄 안에 이어지는 교시 줄이 있으면 건너뜀 */
export function parseTimetable(text, { grade, room } = {}) {
  const label = `${grade}-${room}`;
  const lines = String(text || '').split(/\r?\n/).map(cells);
  for (let i = 0; i < lines.length; i++) {
    const c = lines[i];
    const at = c.findIndex((x, j) => x === label && DAYS.every((d, n) => c[j + 1 + n] === d));
    if (at < 0) continue;
    const rows = [];
    for (let r = i + 1; r < lines.length && rows.length < 7; r++) {
      if (!periodNo(lines[r][at])) {
        const k = [r + 1, r + 2].find(x => x < lines.length && periodNo(lines[x][at]) === rows.length + 1);
        if (!k) break;
        r = k - 1;
        continue;
      }
      rows.push(DAYS.map((d, n) => slotName(lines[r][at + 1 + n] || '')));
    }
    let periods = rows.length;
    while (periods > 0 && rows[periods - 1].every(x => !x)) periods--;
    if (!periods) return null;
    periods = Math.min(7, Math.max(4, periods));
    return { periods, cells: DAYS.map((d, n) => Array.from({ length: periods }, (_, p) => (rows[p] ? rows[p][n] : ''))) };
  }
  return ownTable(lines, grade, room);
}
/* 반 이름 칸이 없는 우리 반 시간표(「교시 | 월 | 화 | …」 표가 파일에 하나뿐): 그 표를 읽음. 다른 반 이름이 적혀 있거나 표가 여럿이면 null(어느 반 것인지 모름) */
const PERIOD_CELL = /^([1-7])(?:\s*교시|(?=[\s(]|$))\s*(?:\(?\s*\d{1,2}\s*[:：]\s*\d{2}.*)?$/;
function ownTable(lines, grade, room) {
  const heads = lines.flatMap((c, i) => { const j = c.findIndex((x, n) => DAYS.every((d, k) => normName(c[n + k] || '').replace(/요일$/, '') === d)); return j < 0 ? [] : [[i, j]]; });
  if (heads.length !== 1) return null;
  const mine = m => +m[1] === +grade && +m[2] === +room;
  if (lines.some(c => c.some(x => [...x.matchAll(/([1-6])\s*(?:학년|-)\s*(\d{1,2})\s*반/g), ...x.matchAll(/^([1-6])\s*-\s*(\d{1,2})$/g)].some(m => !mine(m))))) return null;
  const [top, at] = heads[0], rows = [];
  for (const c of lines.slice(top + 1, top + 25)) {
    const m = c.slice(0, Math.max(1, at)).map(x => PERIOD_CELL.exec(x.trim())).find(Boolean);
    if (!m) continue; // 쉬는 시간·점심시간 줄
    if (+m[1] !== rows.length + 1) break;
    const from = at || 1; // 머리 줄의 첫 칸이 빠진 표
    rows.push(DAYS.map((d, n) => slotName(c[from + n] || '')));
  }
  while (rows.length && rows[rows.length - 1].every(x => !x)) rows.pop();
  if (rows.length < 3) return null;
  const periods = Math.max(4, rows.length);
  return { periods, cells: DAYS.map((d, n) => Array.from({ length: periods }, (_, p) => (rows[p] ? rows[p][n] : ''))) };
}
