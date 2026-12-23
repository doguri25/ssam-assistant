/* 계획 › 결과 보고 (스펙 2026-11-03 5장): 계획서·관련 공문·작년 보고서·한 일 메모·사진 → AI 한 번 → 칸.
   결과 보고 공문(에듀파인 기안 꼴)과 결과 보고서(개요 표·소제목·사진 자료)는 앱이 맞춤. 화면 없이 돌아감(시험) */
import { normDate, fmtDay } from '../etc/message-ai.js';
import { schoolYearOf, yearOfMonth } from '../../core/calendar.js';
import { attachText } from '../purchase/rules.js';
import { maskStaff, maskContacts, PHONE_CUT } from '../../core/privacy.js';
import { maskName } from '../etc/gongmun-ai.js';
import { longNote } from '../../core/text-limit.js';

export const SOURCE_KINDS = [['plan', '계획서'], ['official', '관련 공문'], ['last', '작년 보고서'], ['etc', '기타']];
const KIND_IDS = SOURCE_KINDS.map(k => k[0]);
export const kindLabel = k => (SOURCE_KINDS.find(x => x[0] === k) || SOURCE_KINDS[3])[1];

const PHONE = new RegExp(PHONE_CUT, 'g');
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const clean = (v, n) => String(v == null ? '' : v).replace(PHONE, '').replace(EMAIL, '').replace(/\(\s*문의\s*\)|\(\s*\)/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, n);
const KO = '가나다라마바사아자차카타파하';

/* 넣은 문서의 종류 짐작: 위쪽에 수신·발신·문서번호 꼴이나 이름에 「공문」 → 관련 공문(먼저 봄),
   이름에 「작년」, 또는 이름·첫 줄에 「결과 보고」인데 적힌 연도가 학년도(year)보다 앞이거나 없으면 → 작년 보고서, 나머지 계획서 */
export function guessSourceKind(name, text, year) {
  const n = String(name || ''), head = String(text || '').split('\n').map(l => l.trim()).filter(Boolean);
  const first = head[0] || '', top = head.slice(0, 8).join('\n');
  if (/공문/.test(n) || /^\s*수\s*신(\s|:|$)/m.test(top) || /(^|\n)\s*(시행|발신|접수)\s/.test(top) || /[가-힣A-Za-z]+-\d{2,6}\s*\(\s*\d{4}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}/.test(top)) return 'official';
  if (/작년|전년|지난\s*해/.test(n)) return 'last';
  if (/결과\s*보고|보고서/.test(n) || /결과\s*보고/.test(first)) {
    const ys = [...`${n} ${first}`.matchAll(/(20\d{2})/g)].map(m => +m[1]);
    return !year || !ys.length || Math.max(...ys) < +year ? 'last' : 'plan';
  }
  return 'plan';
}

/* nPhotos: 앞에 붙인 행사 사진 수, nDocImages: 그 뒤 글로 읽지 못한 문서(스캔본) 쪽 그림 수 */
// 교직원 이름·연락처는 ○○○로(계획 3종 textForAI와 같게)
const forAI = t => maskStaff(maskContacts(t)).text;
// AI로 보내는 글 길이(문서마다, 한 일 메모) — 넘으면 앞부분만, report.js가 알림(예전에는 6천 자·4천 자 뒤를 말없이 뺐음)
const MAX_SOURCE = 12000, MAX_MEMO = 8000;
export const longSources = ({ sources = [], memo = '' } = {}) => {
  const l = sources.filter(s => s && String(s.text || '').length > MAX_SOURCE);
  return (l.length ? longNote(l[0].text, MAX_SOURCE, { what: `「${String(l[0].name || '글').slice(0, 30)}」${l.length > 1 ? ` 외 ${l.length - 1}개` : ''} 글이`, did: '보고 썼어요' }) : '')
    + longNote(memo, MAX_MEMO, { what: '한 일 메모가', did: '보고 썼어요' });
};
export function reportPrompt({ sources = [], memo = '', nPhotos = 0, nDocImages = 0, year } = {}) {
  const docs = sources.filter(s => s && String(s.text || '').trim())
    // 파일 이름의 담당자·학생 이름(「…계획(담당 박솔빛).hwp」「…결과보고_한가람.hwp」)도 가림(공문 처리·가정통신문과 같게 gongmun-ai maskName)
    .map(s => `[${kindLabel(s.kind)}: ${(maskName(s.name) || '글').slice(0, 60)}]\n${forAI(String(s.text).slice(0, MAX_SOURCE))}`).join('\n\n');
  const hasLast = sources.some(s => s && s.kind === 'last' && String(s.text || '').trim());
  return ['[결과 보고]',
    `학교 행사·사업이 끝난 뒤 쓰는 결과 보고의 내용을 뽑고 씁니다. 학년도: ${year || new Date().getFullYear()}.`,
    nPhotos ? `첨부한 그림 중 앞의 사진 ${nPhotos}장은 행사 장면입니다(차례대로 사진 1, 2, …). 사진마다 무엇을 하는 장면인지 짧게 설명합니다(사람 이름·얼굴 묘사는 쓰지 않음).` : '',
    nDocImages ? `${nPhotos ? '그 뒤' : '첨부한'} 그림 ${nDocImages}장은 글로 읽지 못한 문서(스캔본)의 쪽입니다. 사진이 아니므로 photos에 넣지 않습니다.` : '',
    '- name: 행사·사업 이름(연도 포함, 예: 2026 과학의 날 행사). 「계획」·「결과 보고」 같은 말은 뺍니다.',
    '- related: 관련 문서(계획서·공문)마다 {"no":"문서번호(예: ○○초-1234)","date":"YYYY-MM-DD","title":"문서 제목"}. 모르면 빈 글. 없으면 [].',
    '- period: {"start":"YYYY-MM-DD","end":"며칠에 걸쳤으면 끝 날","time":"시간(있으면)"}, place: 장소, target: 대상, count: 참여 인원(예: 320명)',
    '- summary: 주요 내용 한 줄(공문의 「주요 내용」에 들어감)',
    `- sections: 결과 보고서의 소제목과 줄. ${hasLast ? '작년 보고서의 소제목 차례와 문체를 따르되 올해 내용으로 씁니다(개요·사진은 앱이 따로 만들므로 빼고).' : '「목적」·「추진 내용」·「성과」·「반성 및 개선 방안」 차례로.'} 줄은 짧은 개조식(~함, ~임).`,
    nPhotos ? '- photos: 사진마다 설명 한 줄(차례대로, 사진 수만큼)' : '- photos: []',
    '- 한 일 메모와 문서에 없는 성과·숫자·만족도는 지어내지 않습니다. 사람 이름·전화번호·이메일은 쓰지 않습니다.',
    '', docs ? docs : '(넣은 문서 없음)', '', '[한 일]', forAI(String(memo || '').slice(0, MAX_MEMO)) || '(메모 없음)',
    '', '[출력] JSON 하나만 출력합니다.',
    '{"name":"…","related":[{"no":"","date":"","title":""}],"period":{"start":"","end":"","time":""},"place":"","target":"","count":"","summary":"…","sections":[{"h":"목적","lines":["…"]}],"photos":["…"]}']
    .filter(l => l !== '').join('\n').replace('[출력]', '\n[출력]');
}

/* 연도 없는 날(「10.15」)은 학년도 year로 읽음: 3~12월은 그해, 1~2월은 다음 해 */
const schoolDay = (v, year) => {
  const m = /^\s*(\d{1,2})\s*[-./월]/.exec(String(v == null ? '' : v));
  return normDate(v, m && Number(year) ? yearOfMonth(+m[1], Number(year)) : year);
};
/* AI 답 → 결과 보고 칸. year: 연도 없는 날에 붙일 학년도(끝 날은 시작 날의 학년도) */
export function normReport(v, { year } = {}) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const p = o.period && typeof o.period === 'object' ? o.period : {};
  const start = schoolDay(p.start, year);
  // 끝 날을 날만 적은 것(「16일」)은 시작 날과 같은 달(예전에는 끝 날이 말없이 빠졌음)
  const only = /^\s*(\d{1,2})\s*일?\s*(?:[(（][일월화수목금토][)）])?\s*$/.exec(String(p.end == null ? '' : p.end));
  let end = start ? schoolDay(only ? `${start.slice(0, 8)}${only[1].padStart(2, '0')}` : p.end, schoolYearOf(start)) : '';
  if (end && end <= start) end = '';
  const arr = x => (Array.isArray(x) ? x : []);
  return {
    name: clean(o.name, 80),
    related: arr(o.related).filter(x => x && typeof x === 'object').slice(0, 4).map(x => ({ no: clean(x.no, 40), date: schoolDay(x.date, year), title: clean(x.title, 100) })).filter(x => x.no || x.title),
    period: { start, end, time: clean(p.time, 40) },
    place: clean(o.place, 80), target: clean(o.target, 80), count: clean(o.count, 40).replace(/^\d[\d,]*$/, '$&명'), summary: clean(o.summary, 200),
    sections: arr(o.sections).filter(s => s && typeof s === 'object').map(s => ({ h: clean(s.h, 40), lines: arr(s.lines).map(l => clean(l, 1500)).filter(Boolean).slice(0, 40) }))
      .filter(s => s.h && s.lines.length).slice(0, 8),
    photos: arr(o.photos).slice(0, 12).map(x => (typeof x === 'string' ? clean(x, 80) : ''))
  };
}

/* 「2026 과학의 날 행사」 → 「2026 과학의 날 행사 운영」 (이미 「운영」이 있으면 그대로) */
export function reportBase(r) {
  const n = String((r && r.name) || '').trim() || '행사';
  return /운영$/.test(n) ? n : `${n} 운영`;
}
export const reportTitle = r => `${reportBase(r)} 결과 보고서`;
const dotDate = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '')); return m ? `${+m[1]}. ${+m[2]}. ${+m[3]}.` : ''; };
export const relText = x => [x.no ? `${x.no}${x.date ? `(${dotDate(x.date)})` : ''}` : '', x.title ? `「${x.title}」` : ''].filter(Boolean).join(' ');
const periodText = p => [p.start ? (p.end ? `${fmtDay(p.start)}~${fmtDay(p.end, { noYear: p.end.slice(0, 4) === p.start.slice(0, 4) })}` : fmtDay(p.start)) : '', p.time].filter(Boolean).join(' ');
// 대상 칸에 인원까지 있으면(「전교생 320명」) 되풀이하지 않음
const targetText = r => (r.target && r.count && !r.target.replace(/\s/g, '').includes(r.count.replace(/\s/g, '')) ? `${r.target}(${r.count})` : r.target || r.count || '');

/* 결과 보고 공문 { title, body } (에듀파인 기안 본문 꼴) */
export function composeReportLetter(r) {
  const x = r || normReport(null), base = reportBase(x);
  const rel = (x.related || []).map(relText).filter(Boolean);
  const lines = [];
  let no = 1;
  if (rel.length === 1) lines.push(`${no++}. 관련: ${rel[0]}`);
  else if (rel.length > 1) lines.push(`${no++}. 관련: ${rel.map((t, i) => `${i ? '         ' : ''}${KO[i]}. ${t}`).join('\n')}`);
  lines.push(`${no}. ${rel.length ? '위 호와 관련하여 ' : ''}${base} 결과를 다음과 같이 보고합니다.`);
  [['일시', periodText(x.period || {})], ['장소', x.place], ['대상', targetText(x)], ['주요 내용', x.summary]]
    .filter(([, v]) => String(v || '').trim()).forEach(([l, v], i) => lines.push(`  ${KO[i]}. ${l}: ${v}`));
  lines.push('', attachText([`${reportTitle(x)} 1부`]));
  return { title: `${base} 결과 보고`, body: lines.join('\n') };
}

/* 결과 보고서 { title, blocks }. photos: [{ bytes, w, h }](화면에만 있는 사진), captions: 선생님이 고친 설명(비면 AI 설명) */
export function reportDoc(r, photos = [], captions = []) {
  const x = r || normReport(null);
  const rows = [['행사명', x.name], ['일시', periodText(x.period || {})], ['장소', x.place], ['대상', targetText(x)], ['관련', (x.related || []).map(relText).filter(Boolean).join('\n')]]
    .filter(([, v]) => String(v || '').trim());
  const blocks = [{ type: 'h', text: '1. 개요' }, { type: 'table', head: true, rows: [['구분', '내용'], ...rows] }];
  let n = 2;
  // 소제목에 붙어 온 번호(「1. 목적」「Ⅱ. 추진 내용」「가. 성과」)는 떼고 앱이 차례대로 매김(「2. 1. 목적」이 되지 않게)
  // (「3.1절 계기교육」「4.19 혁명」의 앞 수는 번호가 아님)
  const bare = h => String(h || '').replace(/^\s*(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]|\d{1,2}|[가-하])[.)](?!\d{1,2}(?:[\s.(]|절|운동|혁명|민주|전쟁|광복))\s*/, '').trim() || String(h || '');
  for (const s of x.sections || []) {
    blocks.push({ type: 'h', text: `${n++}. ${bare(s.h)}` }, { type: 'p', text: s.lines.map(l => (/^\s*([-·•○※]|\d+[.)](?!\d{1,2}(?:[\s.(]|절|운동|혁명|민주|전쟁|광복))|[가-하][.)])\s*/.test(l) ? l.replace(/^\s*[·•]\s*/, '- ') : `- ${l}`)).join('\n') });
  }
  const items = (photos || []).filter(p => p && p.bytes && p.bytes.length).map((p, i) => ({ ...p, caption: String(captions[i] || '').trim() || String((x.photos || [])[i] || '').trim() }));
  if (items.length) blocks.push({ type: 'h', text: `${n}. 사진 자료` }, { type: 'photos', items });
  return { title: reportTitle(x), blocks };
}

/* 에듀파인 공문 기안에 차례로 붙여넣기 조각 */
export const letterQueueItems = l => [{ label: '제목', text: String((l && l.title) || '') }, { label: '본문', text: String((l && l.body) || '') }];
export const isKind = k => KIND_IDS.includes(k);
