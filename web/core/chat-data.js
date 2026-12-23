/* 「쌤」 채팅 — 앱 자료로 바로 답하기 (스펙 2026-11-14-chat-smarter §1).
   묻는 글(dataQuestion)이면 AI를 부르지 않고 이 컴퓨터의 자료로 셈해 답함: 단원평가 평균·학생 점수·도달하지 못한 학생·진도·시간표·기초학력 출석률·남은 공문 기한.
   학생은 번호로만(이름은 쓰지 않음). answer*는 미리 모은 자료로 글만 만드는 순수 함수(Node 시험), answerFor가 저장된 자료를 모음(필요한 모델만 그때 읽음) */

const r1 = n => Math.round(n * 10) / 10;
const pctText = n => `${r1(Number(n) || 0)}%`;
const DAY = '일월화수목금토';
const SUBJECTS = ['국어', '수학', '사회', '과학', '영어', '도덕', '음악', '미술', '체육', '실과', '바른 생활', '슬기로운 생활', '즐거운 생활', '통합', '창체'];

/* ---------- 날짜 (UTC로 셈 — 시간대와 상관없이) ---------- */
const toD = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fromD = d => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = toD(s); d.setUTCDate(d.getUTCDate() + n); return fromD(d); };
const wday = s => toD(s).getUTCDay();
const diffDays = (a, b) => Math.round((toD(b) - toD(a)) / 86400000);
const md = s => `${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일(${DAY[wday(s)]})`;
const mdShort = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
const relWord = (date, today) => ({ '-2': '그제', '-1': '어제', 0: '오늘', 1: '내일', 2: '모레' }[diffDays(today, date)] || '');

/* ---------- 묻는 글 알아보기 ---------- */
// 묻는 꼴(이게 있어야 자료 질문)
const ASK = /[?？]|몇|얼마|어때|어땠|어떤가|어떻게\s*(?:돼|되)|알려|보여|뭐(?:야|예요|에요|지|임|\s*있|\s*남)|누구|누가|어디까지|남았|남은|있어|있나|있니|있을까|나왔|나갔|궁금|됐어|됐나|볼래/;
// 하는 법·만들기·명령(자료를 묻는 게 아님)
const NOT = /어떻게(?!\s*(?:돼|되))|어떡|방법|하는\s*법|요령|양식|서식|만들|뽑아|뽑는|채점\s*해|넣어|넣는|넣을|넣고|바꾸|바꿔|고치|고쳐|처리\s*해|정리|써\s*줘|써줘|쓰는|작성|결과지|결과표|출석부|확인서|보고서|내려받|인쇄|체크/;
// 자료가 아니라 규정·쓰는 곳을 묻는 말 — 종류마다 따로 봄(NOT에 넣으면 「남은 공문 언제까지 내야 해?」까지 막힘)
const WHERE = /어디(?:서|에|로|\s*있)|등록|수정|삭제|지우|지울/; // 시간표·진도표·출석을 넣거나 고치는 곳
const ATT_RULE = /인정|신고서|결석계|(?:언제|며칠|몇\s*(?:일|시))\s*까지|규정|체험\s*학습|병결|처리|(?:하|되|걸리|아프)면/; // 출결 규정(「독감 걸리면 출석 인정 결석이야?」)
const ATT_COUNT = /출석률|현황|몇\s*명|누가|누구|어때|어땠|많|낮은/;
const GRADE_ADMIN = /성적.*(?:통지표|처리|입력|산출|정정|까지)|통지표/; // 성적 처리·통지표
const DAYW = [['오늘', 0], ['내일', 1], ['모레', 2], ['글피', 3], ['그저께', -2], ['그제', -2], ['어제', -1]];
const WEEK = [['일요일', 0], ['월요일', 1], ['화요일', 2], ['수요일', 3], ['목요일', 4], ['금요일', 5], ['토요일', 6]];
/* 「다다음 주」 2 · 「다음 주」 1 · 「이번 주」 0 · 「지난주」 -1 · 「지지난주」 -2, 주 말이 없으면 null (「다음 주」가 「다다음 주」 안에도 있어 긴 말 먼저) */
const weekShift = t => (/다다음\s*주|다음\s*다음\s*주/.test(t) ? 2 : /(?:다음|담)\s*주/.test(t) ? 1 : /지지난\s*주|저저번\s*주/.test(t) ? -2 : /지난\s*주|저번\s*주/.test(t) ? -1 : /이번\s*주|금주/.test(t) ? 0 : null);
/* 달도 같게(「다음 달」이 「다다음 달」 안에 있음) */
export const monthShift = t => (/다다음\s*달|다음\s*다음\s*달/.test(t) ? 2 : /다음\s*달|담달/.test(t) ? 1 : /지지난\s*달|저저번\s*달/.test(t) ? -2 : /지난\s*달|저번\s*달/.test(t) ? -1 : /이번\s*달|이달/.test(t) ? 0 : null);
/* 「내년」 1 · 「내후년」 2 · 「작년」 -1 · 「재작년」 -2 · 「올해」 0, 없으면 null */
export const yearShift = t => (/내후년/.test(t) ? 2 : /내년|다음\s*해/.test(t) ? 1 : /재작년|지지난해/.test(t) ? -2 : /작년|지난\s*해/.test(t) ? -1 : /올해|금년/.test(t) ? 0 : null);
const pad2 = n => String(n).padStart(2, '0');
const DATE = /\d{1,2}\s*월\s*\d{1,2}\s*일|(?<![\d.])\d{1,2}\s*[./]\s*\d{1,2}(?![\d])/;
const MONTHEND = /말일|마지막\s*날/;
const DAYNUM = /(?<![\d월./-]\s*|\d)(\d{1,2})\s*일(?!\s*(?:차|간|동안|째|씩|치|정))/; // 달 없이 「25일」
const LATER = /(?:(\d{1,2})\s*일|(\d)\s*주(?:일)?|(일주일|하루|이틀|사흘|나흘))\s*(뒤|후|전)(?=에|의|엔|[^가-힣]|$)/;
/* 달·해·며칠로 말한 날(「내년 3월 2일」「2027년 3월 2일」「다음 달 5일」「12월 말일」「25일」「3일 뒤」), 없으면 '' */
function saidDay(t, today) {
  const ty = +today.slice(0, 4), tm = +today.slice(5, 7), td = +today.slice(8, 10);
  const at = (y, m, d) => { const s = `${y}-${pad2(m)}-${pad2(d)}`; return m >= 1 && m <= 12 && fromD(toD(s)) === s ? s : ''; };
  const last = (y, m) => fromD(new Date(Date.UTC(y, m, 0)));
  const full = /(?<!\d)(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)/.exec(t), ys = yearShift(t), fy = /(?<!\d)(20\d{2})\s*년/.exec(t);
  if (full) return at(+full[1], +full[2], +full[3]);
  const year = fy ? +fy[1] : ys != null ? ty + ys : 0, m = /(\d{1,2})\s*월/.exec(t), ms = monthShift(t);
  if (MONTHEND.test(t)) {
    if (m && +m[1] >= 1 && +m[1] <= 12) return last(year || (+m[1] <= 2 ? (tm <= 2 ? ty : ty + 1) : tm <= 2 ? ty - 1 : ty), +m[1]);
    return last(ty, tm + (ms || 0));
  }
  if (m) { const d = year && /월\s*(\d{1,2})\s*일/.exec(t); return d ? at(year, +m[1], +d[1]) : ''; }
  const la = LATER.exec(t);
  // 「2주 뒤 월요일」은 그 주의 그 요일(며칠 뒤가 아니라)
  const lw = la && (la[2] || la[3] === '일주일') && WEEK.find(([w]) => t.includes(w));
  if (lw) return addDays(addDays(today, -((wday(today) + 6) % 7)), (lw[1] + 6) % 7 + (la[2] ? +la[2] : 1) * 7 * (la[4] === '전' ? -1 : 1));
  if (la) { const n = la[1] ? +la[1] : la[2] ? +la[2] * 7 : { 일주일: 7, 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4 }[la[3]]; return addDays(today, la[4] === '전' ? -n : n); }
  const d = DAYNUM.exec(t);
  if (!d || +d[1] < 1 || +d[1] > 31) return '';
  // 달을 말하지 않은 「5일」은 다가올 그날(이번 달에 지났으면 다음 달 — 요일과 같게)
  const on = k => at(ty + Math.floor(k / 12), ((k % 12) + 12) % 12 + 1, +d[1]), k = tm - 1 + (ms != null ? ms : +d[1] < td ? 1 : 0);
  return on(k) || (ms != null ? '' : on(k + 1)); // 2월의 「31일」은 3월 31일
}
function dayOf(t, today) {
  const said = saidDay(t, today);
  if (said) return said;
  // 날짜(「11월 24일」「12/1」「12. 1.」): 해는 오늘이 든 학년도(3~12월은 그해, 1·2월은 다음 해).
  // 다만 1·2월에 묻는 3~12월은 지난 학년도와 곧 올 학년도 가운데 오늘에 가까운 날(2월에 「3월 2일」은 곧 올 3월, 「12월 5일」은 지난 12월)
  const dm = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(t) || /(?<![\d.])(\d{1,2})\s*[./]\s*(\d{1,2})(?![\d])(?!\s*교시)/.exec(t);
  if (dm && +dm[1] >= 1 && +dm[1] <= 12 && +dm[2] >= 1 && +dm[2] <= 31) {
    const ty = +today.slice(0, 4), tm = +today.slice(5, 7), sy = tm <= 2 ? ty - 1 : ty, mmdd = `${pad2(+dm[1])}-${pad2(+dm[2])}`;
    const ok = y => { const d = `${y}-${mmdd}`; return fromD(toD(d)) === d ? d : ''; };
    let d = ok(+dm[1] <= 2 ? sy + 1 : sy);
    const up = tm <= 2 && +dm[1] >= 3 ? ok(ty) : '';
    if (up && (!d || Math.abs(diffDays(today, up)) < Math.abs(diffDays(today, d)))) d = up;
    if (d) return d;
  }
  if (/내일\s*모레/.test(t)) return addDays(today, 2);
  for (const [w, n] of DAYW) if (t.includes(w)) return addDays(today, n);
  const wk = weekShift(t), mon = addDays(today, -((wday(today) + 6) % 7)); // 이번 주 월요일
  // 「이번 주·금주 월요일」은 이번 주 그 요일(지난 요일이어도 — 다음 주로 넘기지 않음). 주 말이 없는 「월요일」만 다가올 그 요일
  for (const [w, n] of WEEK) if (t.includes(w) || t.includes(w.slice(0, 1) + '욜')) {
    if (wk != null) return addDays(mon, (n + 6) % 7 + wk * 7);
    return addDays(today, (n - wday(today) + 7) % 7);
  }
  return today;
}
/* 요일·날짜·오늘/내일 같은 말 없이 「다음 주·이번 주·지난주(저번 주)·다다음 주」만 있으면 그 주 월요일, 아니면 '' */
function weekOf(t, today) {
  const wk = weekShift(t);
  if (wk == null) return '';
  if (DATE.test(t) || saidDay(t, today) || DAYW.some(([w]) => t.includes(w)) || WEEK.some(([w]) => t.includes(w) || t.includes(w.slice(0, 1) + '욜'))) return '';
  return addDays(addDays(today, -((wday(today) + 6) % 7)), wk * 7);
}
const subjectOf = (t, extra = []) => [...extra, ...SUBJECTS].find(s => s && t.includes(s)) || '';
// 학생 번호(「3번 문항」「3번 문제」는 아님)
const nosOf = t => [...new Set([...t.matchAll(/(\d{1,2})\s*번(?!\s*(?:문항|문제|째))/g)].map(m => +m[1]).filter(n => n >= 1 && n <= 60))];

/* text → { kind, subject, nos, day, period } 또는 null. subjects: 진도표의 교과 이름(더 찾을 것) */
export function dataQuestion(text, { today = '', subjects = [] } = {}) {
  const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  if (!t || t.length > 80 || NOT.test(t)) return null;
  const ask = ASK.test(t), short = t.length <= 12;
  const subject = subjectOf(t, subjects), nos = nosOf(t);
  const base = { subject, nos };
  // 기초학력 출석: 기초학력·캠프라고 했거나 셀 말이 있을 때만. 출결 규정을 묻는 글은 도우미·안내가 답함
  if (/출석|결석|출결/.test(t) && ask) return !WHERE.test(t) && (/기초\s*학력|캠프/.test(t) || ((ATT_COUNT.test(t) || nos.length) && !ATT_RULE.test(t))) ? { kind: 'attendance', ...base } : null;
  if (/공문/.test(t) && /기한|마감|남|밀린|급한|언제|몇|뭐|(?:내야|제출|처리|낼)[가-힣\s]{0,6}공문/.test(t) && ask) return { kind: 'gongmun', ...base };
  // 예산 남은 돈(「예산 얼마 남았어?」「사업 예산 집행률은?」) — 「예산 과목」은 아님
  if (/예산|집행률/.test(t) && /얼마|남|집행률|현황|몇|어때|어떻게\s*돼/.test(t) && ask && !/과목|품의\s*(?:써|만들)/.test(t)) return { kind: 'budget', ...base };
  // 필수연수 남은 것(「연수 몇 개 남았어?」「필수연수 뭐 남았지?」) — 「연수 안내 쪽지 뭐라고 써?」는 아님
  if (/필수\s*연수|의무\s*연수|연수.{0,6}(?:남았|남은|몇\s*개|이수\s*(?:했|안|못))|이수\s*(?:안|못)\s*한\s*연수/.test(t) && ask && !/쪽지|안내문|공문/.test(t)) return { kind: 'training', ...base };
  if (WHERE.test(t) && /시간표|교시|진도표/.test(t)) return null;
  // 「오늘 몇 교시까지 있어?」「내일 체육 있어?」「다다음 주 화요일 시간표」(보여 달라는 말이 없어도)도 시간표
  const dayWord = weekShift(t) != null || DATE.test(t) || DAYW.some(([w]) => t.includes(w)) || WEEK.some(([w]) => t.includes(w));
  const howMany = (dayWord || /지금/.test(t)) && /몇\s*교시/.test(t) && !nos.length && !/남|시수|진도|단원|보강|결석|조퇴|지각/.test(t);
  const hasSub = dayWord && subject && !nos.length && new RegExp(`${subject}\\s*(?:수업|시간)?\\s*(?:이|은|도)?\\s*(?:있|들었|들어\\s*있)`).test(t);
  if ((/시간표|\d\s*교시/.test(t) && (ask || short)) || (dayWord && t.length <= 30 && !/째\s*주/.test(t) && /시간표\s*[.!~]*$/.test(t)) || (ask && (howMany || hasSub)) || (/(?:오늘|내일|모레|글피|어제|그제|그저께|[월화수목금]요일)\s*수업/.test(t) && ask)) {
    const p = t.match(/(\d)\s*교시/);
    // 요일·날짜 없이 「다음 주·이번 주·지난주 시간표」: 그 주 월~금(week: 그 주 월요일)
    const wk = weekOf(t, today);
    return { kind: 'timetable', ...base, day: wk || dayOf(t, today), period: p ? +p[1] : 0, ...(wk ? { week: wk } : {}) };
  }
  // 「3번 수학 점수」「5번 단원평가 결과」처럼 묻는 말 없이 점수만 말해도(관찰 메모로 넣지 않게)
  if (nos.length && t.length <= 20 && /(?:점수|성적|단원\s*평가(?:\s*결과)?)\s*[.!~]*$/.test(t)) return { kind: 'student', ...base };
  if (!ask) return null;
  if (/도달\s*(?:하지\s*)?못|미도달|도달\s*안|결손|부진|기초\s*학력\s*(?:에\s*)?(?:들어갈|넣을|대상|갈)|기준\s*(?:미만|아래|안\s*되)/.test(t)) return { kind: 'gap', ...base };
  if (GRADE_ADMIN.test(t)) return null;
  if (nos.length && /점수|성적|결과|몇\s*점|어때|어땠|잘\s*봤|평가|단원/.test(t)) return { kind: 'student', ...base };
  if (/진도/.test(t)) return { kind: 'progress', ...base };
  // 「성적」 하나만으로는 고르지 않음(「성적 알려 줘」「성적 어때?」처럼 보여 달라는 말이 있어야)
  if ((/단원\s*평가|단평|시험|평균|정답률|성적/.test(t) && /평균|점수|결과|몇\s*점|정답률|어땠|어때|잘\s*봤|나왔|성적\s*(?:은|을|이|좀)?\s*(?:알려|보여|궁금)/.test(t)) || (/단원\s*평가|단평|시험/.test(t) && /성적/.test(t))) return { kind: 'unit', ...base };
  return null;
}

/* ---------- 답 글 (순수) ---------- */
const sameSub = (a, b) => { const x = String(a || '').replace(/\s+/g, ''), y = String(b || '').replace(/\s+/g, ''); return !!x && !!y && (x.includes(y) || y.includes(x)); };
const out = (text, go) => ({ text, go });

/* units: [{ id, title, subject, date, n(채점한 학생), avg(%), low: [{ no, rate }], sample }] */
export function answerUnit(q, units = []) {
  const pool = (units || []).filter(u => u && u.n > 0), real = pool.filter(u => !u.sample);
  let list = real.length ? real : pool;
  if (!list.length) return out('아직 채점한 단원평가가 없어요. 평가 › 단원평가에서 채점하면 여기서 바로 알려 드려요.', 'unit');
  if (q.subject) {
    list = list.filter(u => sameSub(u.subject, q.subject) || String(u.title || '').includes(q.subject));
    if (!list.length) return noSubject(q);
  }
  const top = list.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 3);
  const lines = top.map(u => `- 「${u.title}」 평균 ${r1(u.avg)}점(${u.n}명 채점)${(u.low || []).length ? ` · 정답률 낮은 문항 ${u.low.map(x => `${x.no}번 ${Math.round(x.rate * 100)}%`).join(', ')}` : ''}`);
  return out([`${q.subject ? q.subject + ' ' : ''}단원평가(최근 ${top.length}개, 100점으로 환산)`, ...lines].join('\n'), 'unit');
}

/* list: [{ no, rows: [{ title, score, total, pct, classAvg }](최근 것부터), domains: [{ name, rate }] }] */
export function answerStudent(q, list = []) {
  const parts = (list || []).map(s => {
    if (!s.rows || !s.rows.length) return `${s.no}번 학생은 채점한 단원평가가 없어요${q.subject ? `(${q.subject})` : ''}.`;
    const rows = s.rows.slice(0, 3).map(r => `- 「${r.title}」 ${r.score}/${r.total}점(${pctText(r.pct)})${r.classAvg != null ? ` · 반 평균 ${pctText(r.classAvg)}` : ''}`);
    const low = (s.domains || []).slice().sort((a, b) => a.rate - b.rate)[0];
    return [`${s.no}번 학생 단원평가(최근 ${rows.length}개${q.subject ? ` · ${q.subject}` : ''})`, ...rows, ...(low ? [`가장 낮은 영역: ${low.name} ${Math.round(low.rate * 100)}%`] : [])].join('\n');
  });
  return out(parts.join('\n\n') || '그 번호의 학생을 찾지 못했어요.', 'unit');
}

/* list: gapStudents 결과([{ no, areas: [{ name, subject, pct }] }]) 또는 null(채점한 평가 없음), cut: 기준 % */
export function answerGap(q, list, cut = 60) {
  if (list == null) return out('아직 채점한 단원평가가 없어요. 채점을 마치면 도달하지 못한 학생을 찾아 드려요.', 'unit');
  let rows = list.map(g => ({ no: g.no, areas: (g.areas || []).filter(a => !q.subject || sameSub(a.subject, q.subject)) })).filter(g => g.areas.length);
  if (!rows.length) return out(`${q.subject ? q.subject + '에서 ' : ''}기준(${cut}%)보다 낮은 학생이 없어요.`, 'unit');
  const shown = rows.slice(0, 10).map(g => { const a = g.areas[0]; return `${g.no}번(${a.subject ? a.subject + ' ' : ''}${a.name} ${pctText(a.pct)})`; });
  return out([`도달하지 못한 학생 ${rows.length}명(영역 점수율 ${cut}% 아래${q.subject ? ` · ${q.subject}` : ''}):`, shown.join(', ') + (rows.length > 10 ? ` 외 ${rows.length - 10}명` : ''),
    '기초학력에 넣으려면 평가 › 단원평가 › 결과 모아 보기의 「도달하지 못한 학생」에서 골라요.'].join('\n'), 'unit');
}

/* rows: [{ name, actual, plan, expected, diff, started, next: { unit, title, no } | null }] */
export function answerProgress(q, rows = []) {
  let list = (rows || []).filter(r => r && r.plan > 0);
  if (!list.length) return out('진도표가 아직 없어요. 학급 › 진도표·시수에서 진도표를 넣으면 교과마다 어디까지 했는지 알려 드려요.', 'progress');
  if (q.subject) {
    list = list.filter(r => sameSub(r.name, q.subject));
    if (!list.length) return out(`${q.subject} 진도표가 없어요. 학급 › 진도표·시수에서 넣어 주세요.`, 'progress');
  }
  const line = r => {
    const done = r.actual >= r.plan;
    const nx = !done && r.next ? ` · 다음 「${[r.next.unit, r.next.title].filter(Boolean).join(' · ')}${r.next.no ? `(${r.next.no})` : ''}」` : '';
    const gap = !r.started || done ? '' : r.diff < 0 ? ` · 진도표보다 ${-r.diff}차시 늦어요` : r.diff > 0 ? ` · 진도표보다 ${r.diff}차시 빨라요` : ' · 진도표대로예요';
    return `- ${r.name} ${r.actual}/${r.plan}차시${done ? ' · 다 했어요' : ''}${nx}${gap}`;
  };
  return out(['진도(한 차시/전체):', ...list.slice(0, 10).map(line)].join('\n'), 'progress');
}

/* view: { date, has(시간표가 있나), off(쉬는 까닭), slots: [{ period, subject, lesson: { title } | null }] } */
export function answerTimetable(q, view, today) {
  if (!view || !view.has) return out('시간표가 아직 없어요. 학급 › 진도표·시수에서 시간표를 넣어 주세요.', 'progress');
  const rel = relWord(view.date, today), label = `${rel ? rel + ' ' : ''}${md(view.date)}`;
  if (view.off) return out(`${label}은 수업이 없어요(${view.off}).`, 'today');
  const one = s => `${s.subject}${s.lesson && s.lesson.title ? `(${s.lesson.title})` : ''}`;
  if (q.period) {
    const s = view.slots.find(x => x.period === q.period);
    return out(s ? `${label} ${q.period}교시는 ${one(s)}이에요.` : `${label} ${q.period}교시는 수업이 없어요.`, 'today');
  }
  if (!view.slots.length) return out(`${label}은 시간표에 수업이 없어요.`, 'today');
  return out([`${label} 시간표`, ...view.slots.map(s => `- ${s.period}교시 ${one(s)}`)].join('\n'), 'today');
}

/* 한 주(월~금) 시간표: views는 날마다 answerTimetable과 같은 { date, has, off, slots } */
export function answerWeek(q, views = [], today) {
  if (!views.length || !views[0].has) return out('시간표가 아직 없어요. 학급 › 진도표·시수에서 시간표를 넣어 주세요.', 'progress');
  const one = s => `${s.subject}${s.lesson && s.lesson.title ? `(${s.lesson.title})` : ''}`;
  const lines = views.map(v => {
    const rel = relWord(v.date, today), head = `${rel ? rel + ' ' : ''}${mdShort(v.date)}(${DAY[wday(v.date)]})`;
    if (v.off) return `- ${head}: 수업 없음(${v.off})`;
    if (q.period) { const s = v.slots.find(x => x.period === q.period); return `- ${head} ${q.period}교시: ${s ? one(s) : '수업 없음'}`; }
    return `- ${head}: ${v.slots.length ? v.slots.map(s => `${s.period}교시 ${one(s)}`).join(', ') : '수업 없음'}`;
  });
  return out([`${md(views[0].date)}~${md(views[views.length - 1].date)} 시간표`, ...lines].join('\n'), 'today');
}

/* camp: { name, sessions(수업 수), students: [{ label, no, present, absent, marked }] } 또는 null */
export function answerAttendance(q, camp) {
  if (!camp) return out('기초학력 프로그램이 아직 없어요. 학급 › 기초학력에서 만들면 출석을 세어 드려요.', 'camp');
  const pct = s => (s.marked ? Math.round(s.present / s.marked * 100) : null);
  if (q.nos && q.nos.length) {
    const ss = camp.students.filter(s => q.nos.includes(s.no));
    if (!ss.length) return out(`「${camp.name}」에 ${q.nos.join('·')}번 학생이 없어요.`, 'camp');
    return out([`「${camp.name}」 출석(체크한 수업 기준)`, ...ss.map(s => `- ${s.label}: 출석 ${s.present}번 · 결석 ${s.absent}번(체크한 수업 ${s.marked}번 · 전체 ${camp.sessions}번)`)].join('\n'), 'camp');
  }
  const present = camp.students.reduce((n, s) => n + s.present, 0), marked = camp.students.reduce((n, s) => n + s.marked, 0);
  if (!marked) return out(`「${camp.name}」은 아직 출석을 체크한 수업이 없어요.`, 'camp');
  const low = camp.students.filter(s => s.marked && pct(s) < 80).sort((a, b) => pct(a) - pct(b));
  return out([`「${camp.name}」 출석률 ${Math.round(present / marked * 100)}%(체크한 수업 기준 · 학생 ${camp.students.length}명 · 수업 ${camp.sessions}번)`,
    low.length ? `출석이 낮은 학생: ${low.slice(0, 8).map(s => `${s.label} ${s.present}/${s.marked}`).join(', ')}` : '출석률이 80%보다 낮은 학생은 없어요.'].join('\n'), 'camp');
}

/* docs: [{ title, due, done }] */
export function answerGongmun(q, docs = [], today) {
  const left = (docs || []).filter(d => d && !d.done);
  if (!left.length) return out('남은 공문이 없어요.', 'gongmun');
  const dated = left.filter(d => d.due).sort((a, b) => a.due.localeCompare(b.due)), none = left.length - dated.length;
  const when = d => { const n = diffDays(today, d.due); return n < 0 ? `기한 지남(${mdShort(d.due)})` : n === 0 ? `오늘까지(${mdShort(d.due)})` : `D-${n}(${mdShort(d.due)})`; };
  return out([`남은 공문 ${left.length}개`, ...dated.slice(0, 6).map(d => `- 「${d.title || '제목 없는 공문'}」 ${when(d)}`),
    ...(dated.length > 6 ? [`- 그 밖에 ${dated.length - 6}개`] : []), ...(none ? [`기한 없는 공문 ${none}개`] : [])].join('\n'), 'gongmun');
}

/* ---------- 저장된 자료 모아 답하기 (필요한 모델만 그때 읽음) ---------- */
const UNIT = '../menus/evaluate/unit/unit-model.js';
/* 과목(sameSub 또는 제목 — answerUnit과 같게)을 거른 뒤 최근 20개. other: 그 과목은 없고 다른 과목 평가만 있음 */
async function unitTests(subject) {
  const M = await import(UNIT);
  const sums = M.listTests().filter(s => s.n > 0), real = sums.filter(s => !s.sample), all = real.length ? real : sums;
  const pool = all.filter(s => !subject || sameSub(s.subject, subject) || String(s.title || '').includes(subject)).slice(0, 20);
  return { M, sums: pool, tests: pool.map(s => M.getTest(s.id)).filter(Boolean), other: !pool.length && all.length > 0 };
}
const noSubject = q => out(`${q.subject} 단원평가는 아직 채점한 것이 없어요.`, 'unit');
export async function answerFor(q, { today }) {
  if (q.kind === 'unit') {
    const { M, sums, other } = await unitTests(q.subject);
    if (other) return noSubject(q);
    return answerUnit(q, sums.slice(0, 10).map(s => { const t = M.getTest(s.id); return { ...s, low: t ? M.reteach(t).slice(0, 3).map(x => ({ no: x.no, rate: x.rate })) : [] }; }));
  }
  if (q.kind === 'student') {
    const { M, tests } = await unitTests(q.subject);
    return answerStudent(q, q.nos.slice(0, 3).map(no => { const h = M.studentHistory(tests, no); return { no, rows: h.rows.slice().reverse(), domains: h.domains }; }));
  }
  if (q.kind === 'gap') {
    const { M, tests, other } = await unitTests(q.subject);
    if (other) return noSubject(q);
    if (!tests.length) return answerGap(q, null);
    const G = await import('../menus/evaluate/unit/unit-gap.js'), cut = G.normCut(M.getSet().gapCut);
    return answerGap(q, G.gapStudents(tests, { cut }), cut);
  }
  if (q.kind === 'progress' || q.kind === 'timetable') {
    const C = await import('../menus/class/class-model.js'), ctx = C.makeCtx(today);
    if (q.kind === 'progress') {
      return answerProgress(q, C.summary(ctx).map(p => {
        const l = p.sub.lessons[p.actual];
        return { name: p.sub.name, actual: p.actual, plan: p.plan, expected: p.expected, diff: p.diff, started: p.started, next: l ? { unit: l.unit, title: l.title, no: l.no } : null };
      }));
    }
    if (q.week) {
      const has = C.hasTimetable(ctx.tt);
      return answerWeek(q, [0, 1, 2, 3, 4].map(i => { const d = addDays(q.week, i), v = C.dayView(ctx, d); return { date: d, has, off: v.off || '', slots: v.slots.map(s => ({ period: s.period, subject: s.subject, lesson: s.lesson })) }; }), today);
    }
    const v = C.dayView(ctx, q.day);
    return answerTimetable(q, { date: q.day, has: C.hasTimetable(ctx.tt), off: v.off || '', slots: v.slots.map(s => ({ period: s.period, subject: s.subject, lesson: s.lesson })) }, today);
  }
  if (q.kind === 'attendance') {
    const P = await import('../menus/class/camp-model.js');
    const camp = P.getCamp(P.currentCampId()) || P.listCamps()[0] || null;
    if (!camp) return answerAttendance(q, null);
    return answerAttendance(q, {
      name: camp.name || '기초학력', sessions: P.attStats(camp, '').total, // 날마다 출석은 수업 날 수(같은 날 줄이 여럿이어도 한 번)
      students: camp.students.map((s, i) => { const a = P.attStats(camp, s.id); return { label: s.no ? `${s.grade && s.cls ? `${s.grade}-${s.cls} ` : ''}${s.no}번` : P.aliasOf(i), no: s.no, present: a.present, absent: a.absent, marked: a.marked }; })
    });
  }
  if (q.kind === 'gongmun') {
    const G = await import('../menus/etc/gongmun-model.js');
    return answerGongmun(q, G.listDocs(), today);
  }
  if (q.kind === 'budget') {
    const [B, Y] = await Promise.all([import('../menus/purchase/budget-model.js'), import('./years.js')]);
    return out(B.chatAnswer(B.summary(Y.currentYear(today), today)), 'budget');
  }
  if (q.kind === 'training') {
    const M = await import('../menus/training/training-model.js');
    return out(M.chatAnswer(M.listMine(), today), 'training');
  }
  return null;
}
