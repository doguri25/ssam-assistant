/* 견적서 표 읽기: CSV·엑셀(.xlsx) → 줄×칸 글, 그리고 품명·규격·수량·단가 찾기.
   DOMParser 없이 정규식으로 XML을 읽음 (Node 시험에서도 돎) */
import { unzip } from './zip.js';
import { toNumber } from '../menus/purchase/rules.js';

/* UTF-16(메모장 「유니코드」·엑셀 「유니코드 텍스트(*.txt)」 — BOM FF FE·FE FF, BOM 없어도 앞 글의 홀수 자리가 거의 0이면 LE),
   UTF-8(BOM 포함), 둘 다 아니면 EUC-KR(엑셀이 저장한 CSV) — 예전에는 UTF-16도 EUC-KR로 읽어 깨진 글이 그대로 들어갔음 */
function looksUtf16le(u8) {
  const n = Math.min(u8.length, 400) & ~1;
  if (n < 4) return false;
  let z = 0;
  for (let i = 1; i < n; i += 2) if (u8[i] === 0) z++;
  return z / (n / 2) > 0.6;
}
export function decodeText(u8) {
  if (u8.length >= 2 && u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8);
  if (u8.length >= 2 && u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8);
  if (looksUtf16le(u8)) return new TextDecoder('utf-16le').decode(u8);
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(u8); }
  catch (e) { return new TextDecoder('euc-kr').decode(u8); }
}

export function readCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const unxml = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[k];
});
const attr = (attrs, name) => { const m = new RegExp(`\\b${name}="([^"]*)"`).exec(attrs); return m ? m[1] : null; };
/* <t>…</t>들을 이어 붙임 (일본어 읽기 rPh는 뺌) */
const texts = xml => [...String(xml).replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(m => unxml(m[1])).join('');
const colIndex = ref => { let n = 0; for (const ch of String(ref).replace(/\d+/g, '').toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

/* 날짜·시각 칸: 엑셀·구글 시트는 날짜를 일련번호(1900 기준 날 수, 소수는 시각)에 날짜 서식을 붙여 저장함 —
   styles.xml cellXfs의 서식 번호(기본 날짜 14~17·22·27~31·34~36·50~54·57·58, 시각 18~21·32·33·45~47·55·56,
   사용자 서식은 따옴표·[색] 밖에 y·d가 들면 날짜, h·s만 들면 시각, [h]는 지난 시간)로 알아봄.
   예전에는 「46345.633333333331」 그대로 읽어 구글 폼 응답 .xlsx의 제출일이 비고 AI에 일련번호가 갔음 */
const DATE_IDS = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 57, 58]);
const TIME_IDS = new Set([18, 19, 20, 21, 32, 33, 45, 47, 55, 56]);
function numFmtKinds(stylesXml) {
  const custom = new Map();
  for (const m of String(stylesXml).matchAll(/<numFmt\b([^>]*?)\/?>/g)) {
    const id = attr(m[1], 'numFmtId'), code = attr(m[1], 'formatCode');
    if (id != null && code != null) custom.set(+id, unxml(code));
  }
  const kindOf = id => {
    if (DATE_IDS.has(id)) return 'date';
    if (TIME_IDS.has(id)) return 'time';
    if (id === 46) return 'span';
    const code = custom.get(id);
    if (code == null) return '';
    // 따옴표 글·\글자·_글자(빈칸)·*글자(채움)·[색·지역]은 빼고 봄([h]·[mm]·[ss] 지난 시간은 둠)
    const bare = code.split(';')[0].replace(/"[^"]*"|\\.|_.|\*.|\[(?![hms]+\])[^\]]*\]/gi, '');
    if (/[yd]/i.test(bare) || /m{3,}/i.test(bare)) return 'date';
    if (/\[h+\]/i.test(bare)) return 'span';
    if (/[hs]/i.test(bare)) return 'time';
    return '';
  };
  const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(String(stylesXml));
  return xfs ? [...xfs[1].matchAll(/<xf\b([^>]*?)(?:\/>|>)/g)].map(m => kindOf(+(attr(m[1], 'numFmtId') || 0))) : [];
}
const p2 = n => String(n).padStart(2, '0');
function serialText(v, kind) {
  const n = Number(v);
  if (!isFinite(n) || n < 0 || (kind === 'date' && (n < 1 || n > 2958465))) return v;
  const mins = Math.round(n * 1440);
  if (kind === 'span') return `${Math.floor(mins / 60)}:${p2(mins % 60)}`;
  const day = Math.floor(mins / 1440), hm = `${p2(Math.floor(mins % 1440 / 60))}:${p2(mins % 60)}`;
  if (kind === 'time') return hm;
  const d = new Date(Date.UTC(1899, 11, 30) + day * 86400000);
  const ymd = `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  return mins % 1440 ? `${ymd} ${hm}` : ymd;
}

/* zip이 아닌 엑셀·워드(옛 .xls·.doc을 이름만 바꾼 것, 암호를 건 것 — 암호를 걸면 옛 꼴 묶음 속 「EncryptedPackage」에 들어감) → 오류 코드, 아니면 '' */
export function oldOffice(u8, old = 'XLS_OLD') {
  if (!(u8[0] === 0xD0 && u8[1] === 0xCF && u8[2] === 0x11 && u8[3] === 0xE0)) return '';
  const key = 'EncryptedPackage', n = u8.length - key.length * 2;
  for (let i = 512; i < n; i += 128) { let k = 0; while (k < key.length && u8[i + k * 2] === key.charCodeAt(k) && !u8[i + k * 2 + 1]) k++; if (k === key.length) return 'OFFICE_PASSWORD'; } // 묶음의 이름 줄은 128바이트마다
  return old;
}
/* 엑셀의 시트들 → [{ name, rows: 줄×칸 글, merges: 합친 칸 [첫 줄, 첫 칸, 끝 줄, 끝 칸] }] (통합 문서에 적힌 차례, 숨긴 시트는 뺌). all: false면 첫 시트만 */
export async function readSheets(u8, all = true) {
  if (oldOffice(u8)) throw Object.assign(new Error('OLD_OFFICE'), { code: oldOffice(u8) });
  const files = await unzip(u8);
  const text = name => { const f = files.get(name); return f ? new TextDecoder().decode(f) : ''; };
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => texts(m[1]));
  const fmt = numFmtKinds(text('xl/styles.xml'));
  const rels = [...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)\/?>/g)].map(m => m[1]);
  const out = [];
  for (const [i, m] of [...text('xl/workbook.xml').matchAll(/<sheet\b([^>]*)\/?>/g)].entries()) {
    if (i && (!all || /^(hidden|veryHidden)$/.test(attr(m[1], 'state') || ''))) continue;
    // 시트의 파일: workbook.xml의 sheet → 관계 파일의 Target
    const rid = attr(m[1], 'r:id'), rel = rid && rels.find(a => attr(a, 'Id') === rid), target = rel && attr(rel, 'Target');
    const xml = (target && text(target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, ''))) || (i ? '' : text('xl/worksheets/sheet1.xml'));
    if (xml) out.push({ name: unxml(attr(m[1], 'name') || ''), rows: sheetRows(xml, shared, fmt), merges: mergesOf(xml) });
  }
  if (!out.length) {
    const xml = text('xl/worksheets/sheet1.xml');
    if (!xml) throw new Error('NO_SHEET');
    out.push({ name: '', rows: sheetRows(xml, shared, fmt), merges: mergesOf(xml) });
  }
  return out;
}
const mergesOf = xml => [...xml.matchAll(/<mergeCell\b[^>]*?\bref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].map(m => [+m[2] - 1, colIndex(m[1]), +m[4] - 1, colIndex(m[3])]);
/* 첫 시트를 줄×칸 글로 */
export const readXlsx = async u8 => (await readSheets(u8, false))[0].rows;
function sheetRows(xml, shared, fmt) {
  const rows = [];
  let next = 0;
  for (const m of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = attr(m[1], 'r');
    const ri = r ? +r - 1 : next;
    next = ri + 1;
    const cells = [];
    let ci = 0;
    for (const c of (m[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(c[1], 'r'), t = attr(c[1], 't'), inner = c[2] || '';
      if (ref) ci = colIndex(ref);
      const v = /<v>([\s\S]*?)<\/v>/.exec(inner);
      let val = v ? unxml(v[1]) : '';
      if (t === 's') val = shared[+val] || '';
      else if (t === 'inlineStr') val = texts(inner);
      else if (t === 'b') val = val === '1' ? 'TRUE' : 'FALSE';
      else if ((!t || t === 'n') && val !== '') { const k = fmt[+(attr(c[1], 's') || 0)]; if (k) val = serialText(val, k); }
      while (cells.length < ci) cells.push('');
      cells[ci] = val;
      ci++;
    }
    while (rows.length < ri) rows.push([]);
    rows[ri] = cells;
  }
  return rows;
}

export async function readTable(name, u8) {
  if (/\.xlsx$/i.test(name)) return readXlsx(u8);
  if (/\.csv$/i.test(name)) return readCsv(decodeText(u8));
  throw new Error('UNSUPPORTED');
}

/* 열마다 머리줄 말(앞 줄의 말이 먼저 — 「정가 | 할인가」면 할인가가 단가, 「항목 | 품명」이면 품명이 이름).
   모르는 말이면 머리줄을 못 찾아 칸 모양으로 읽으며 수량·단가가 바뀌거나 정가 × 할인가가 됐음(도서 구입 표 「도서명 | 정가 | 할인가 | 수량 | 금액」, 쇼핑몰 「상품정보 | 판매가 | 수량 | 합계」) */
const HEAD = {
  name: [/^(품명|품목|품목명|물품명|상품명|제품명|도서명|책명|책이름|책제목|교재명|교구명|(?:구입|구매|주문|신청)(?:물품|품목|상품|도서|교재|교구)명?|(?:품명|품목|상품명?|제품명|물품명)(?:및|[/·,])(?:규격|사양|옵션|모델명?)|(?:주문)?상품정보|주문상품)$/,
    /^(내역|항목|물품|물건|상품|제품|도서|교재|교구|준비물)$/],
  spec: [/^(규격|사양|모델|모델명|규격\/사양)$/, /^(옵션|옵션명|선택옵션|옵션정보)$/, /^(저자|지은이|글쓴이|저자명)$/, /^(출판사|출판사명)$/],
  unit: [/^(단위)$/],
  qty: [/^(수량|개수)$/, /^((?:구입|구매|주문|신청|필요|총)수량|권수|주문량|구매량|구입량)$/],
  price: [/^(단가|개당가격|가격)$/, /^((?:개당|권당|1인당|1개당|개별|판매|할인|구입|구매|예상|예정|실제?)단가|(?:개당|권당|개별|판매|할인|구입|구매|예상|예정|실제?)(?:가격?|금액)|단위가격)$/, /^(공급가|견적가|견적단가|공급단가)$/, /^(정가|소비자가격?|시중가격?|원가)$/],
  amount: [/^(금액|공급가액|합계금액)$/, /^((?:총|상품|주문|결제|구매|구입|예상|소요|견적|예산|지출|판매)금액|총액|합계|합계액|총계|소계|계|소요액|소요예산|예산액?|상품가격|비용)$/],
  supply: [/^(공급가액)$/],
  tax: [/^(세액|부가세|부가가치세)$/],
  // 계획서 예산 표의 「산출 근거」 칸(「인화지 37,000원*8개=296,000원 …」) — 품의 넣기가 그 안의 품목들로 나눔(intake.js splitBasis)
  basis: [/^(산출근거|산출내역|산출기초|산출식|계산식|산출|세부내역|세부산출내역)$/],
  ship: [/^(배송비|배송료|택배비|운송비|배달비)$/]
};
// 「내용 | 단가 | 수량」: 흔한 말이라 단가와 수량 열이 다 있을 때만 이름 열
const WEAK_NAME = /^(내용|적요|제목|구입내용|구입내역)$/;
// 「합계」「예산」「비용」은 인원·점수 표에도 있는 말이라 단가 열이 없으면 그 열에 돈다운 수(천 이상)가 있을 때만 금액 열
const WEAK_AMOUNT = /^(합계|총계|소계|계|예산액?|소요예산|비용)$/, LIST_PRICE = HEAD.price[3];
const headCols = row => {
  const ns = (row || []).map(normHead), cols = {}, used = new Set();
  // 「구매가」「예상 금액」처럼 두 칸에 맞는 말이 있어 앞에서 쓴 칸은 다시 쓰지 않음(공급가액 = 금액이면서 공급가액은 그대로)
  const find = k => { for (const re of HEAD[k]) { const i = ns.findIndex((n, j) => re.test(n) && (k === 'supply' || !used.has(j))); if (i >= 0) return i; } return -1; };
  for (const k in HEAD) { const i = find(k); if (i >= 0) { cols[k] = i; if (k !== 'supply') used.add(i); } }
  // 「예상 금액」만 있고 금액 열이 없으면 단가가 아니라 금액(「품명 | 수량 | 예상금액」)
  if (cols.price != null && cols.amount == null && /금액$/.test(ns[cols.price]) && !/^(?:개당|권당|개별)/.test(ns[cols.price])) { cols.amount = cols.price; delete cols.price; }
  // 「공급가 | 세액」이면 공급가액
  if (cols.price != null && cols.tax != null && ns[cols.price] === '공급가') { cols.supply = cols.price; if (cols.amount == null) cols.amount = cols.price; delete cols.price; }
  if (cols.name == null && cols.price != null && cols.qty != null) { const i = ns.findIndex(n => WEAK_NAME.test(n)); if (i >= 0) cols.name = i; }
  return cols;
};
/* 합계·소계·세액·할인 같은 줄의 이름(품목이 아님 — 품목으로 읽으면 소요 예산에 합계가 한 번 더 들어감).
   「합계·소계·총계·부가세·VAT」가 든 이름(「합계금액」「부가세(VAT)」)은 예전처럼, 견적서·계획서 표의 「합   계」「총 계」「총 액(부가세 포함)」처럼
   띄어 쓰거나 괄호를 붙인 이름은 띄어쓰기·괄호 속 말·쌍점을 빼고 이름 전체가 합계 말일 때만(「계량컵」「총채」「세제」「소 계량컵」은 품목).
   견적서 읽기(sheet·quote)·품의 넣기(줄글·표·AI 답)·행사계획 예산이 함께 씀.
   품목에 붙인 「(VAT 포함)」「부가세 별도」와 「산소계·염소계」(물질 이름)의 「소계」는 합계 말이 아님 — 예전에는 「노트북(VAT 포함)」「산소계 표백제」가 말없이 빠졌음 */
const NOT_STUFF = '(?<!(?<![예정계결])산|[염탄수질])'; // 「예산 소계」는 합계 말
const SUM_IN = new RegExp(`합계|${NOT_STUFF}소계|총계|부가세|VAT|V\\.A\\.T`, 'i');
const SUM_ALL = new RegExp('^(?:계|합|총|합계|소계|총계|총합|총합계|총액|총금액|합계금액|금액합계|합산|모두|전부|다해서|전체(?:금액)?'
  + '|공급가액?|공급금액|세액|부가세|부가가치세|v\\.?a\\.?t\\.?|(?:총|최종)?결제(?:예정)?(?:금액|액)|총?주문(?:금액|액)|총?상품(?:금액|가격)|소요(?:예산|액|금액)'
  + '|총?예산액?|총(?:구입|구매|지출|사업)(?:비|액|금액)|총비용|총?소요비용|총?(?:구입|구매|품의|지출|집행|청구|견적|납품|소요|신청|예상)(?:예정|예상)?(?:금액|액|예산)'
  + '|(?:이상|전부|모두|다|총)?(?:합쳐서?|합해서?|합하면|합치면)|이상(?:총|합계|총액|총계)|(?:sub|grand)?total|sum|할인(?:금액|액)?|에누리|쿠폰(?:할인)?|적립금(?:사용)?|포인트사용)$', 'i');
const noParen = s => String(s == null ? '' : s).replace(/[(（[［][^)）\]］]*[)）\]］]/g, '');
export const totalKey = s => noParen(s).replace(/[\s:：=]/g, '');
/* 괄호 속 말과 「VAT 포함」「부가세 10% 별도」를 뺀 이름. 그 말만 적은 줄(「VAT 별도」「부가세 포함 금액」「납품 금액(부가세 포함)」)은 세액·합계 줄이라 그대로 둠 */
const VAT_NOTE = /(?:V\.?A\.?T\.?|부가세|부가가치세)\s*(?:10\s*%)?\s*(?:미포함|불포함|포함|별도|제외)/gi;
export function sumText(s) {
  const cut = noParen(s).replace(VAT_NOTE, ' ');
  return /^[\s:：=]*(?:[가-힣]{0,4}\s*(?:금액|가격)|가|액|단가)?[\s:：=]*$/.test(cut) ? String(s == null ? '' : s) : cut;
}
/* 「부가세 별도」「(VAT 미포함)」라고만 적고 세액 줄·칸은 없는 견적서: 단가·합계가 부가세를 뺀 값(예전에는 아무 말 없이 10% 적은 금액으로 들어갔음) */
export function vatApart(text) {
  const t = String(text == null ? '' : text), rest = t.replace(/(?:V\.?A\.?T\.?|부가세|부가가치세)\s*(?:10\s*%)?\s*(?:미포함|불포함|별도|제외)/gi, '');
  return rest !== t && !/세액|V\.?A\.?T|부가세|부가가치세/i.test(rest);
}
/* 「합 계」「소 계」「부 가 세」「공급가 …」가 든 이름(AI·파일 견적서 — quote.js) */
export const SUM_WORD = new RegExp(`합\\s*계|${NOT_STUFF}소\\s*계|부\\s*가\\s*세|공급\\s*가`);
export function isTotalName(s) {
  const t = sumText(s), k = totalKey(t);
  // 「총액은」「합계가」처럼 조사가 붙은 말도(「공급가」는 그대로 봄)
  return !!k && (SUM_IN.test(t) || SUM_ALL.test(k) || SUM_ALL.test(k.replace(/(?:은|는|이|가)$/, '')));
}
// 열 이름 뒤 괄호(「수량(개)」「수량(EA)」「단가(원)」「금액（원）」)는 빼고 봄 — 「수량(개)」를 못 읽으면 수량이 모두 1이 됐음
export const QTY_CELL = /^\s*(\d[\d,]*(?:\.\d+)?)\s*([가-힣A-Za-z]{1,4})\s*$/;
const normHead = v => String(v == null ? '' : v).replace(/\s|[(（][^)）]*[)）]/g, '');

/* 금액 칸: 「200천원」「5천 원」「3만원」도(예전에는 0원) */
const wonCell = v => { const m = /^[₩￦\\\s]*(\d[\d,]*(?:\.\d+)?)\s*([천만])\s*원?\s*$/.exec(v); return m ? Math.round(toNumber(m[1]) * (m[2] === '만' ? 10000 : 1000)) : toNumber(v) || wonTail(v); };
/* 「3,000원정」「3,000원(VAT포함)」「3,000원/개」「금 3,000원」처럼 뒤에 말이 붙은 금액 칸(예전에는 0원). 금액이 둘이거나 곱한 칸(「3,000원~5,000원」「3,000원×5명」)은 모름 */
const wonTail = v => { const m = /^\s*(?:일?금)?\s*[₩￦\\@]?\s*(\d[\d,]*(?:\.\d+)?)\s*원(?!.*(?:\d\s*원|[×xX*]\s*\d))/.exec(v); return m ? toNumber(m[1]) : 0; };
/* 예산 표의 「(단위: 천원)」「금액(천원)」: 금액 칸이 천 원 단위인지. 예전에는 「강사비 200」이 200원으로 들어갔음.
   천 원 단위라고 적고 원으로 쓴 표(10만이 넘는 수)는 그대로 원 */
const CHEON = /천\s*원/, UNIT_CHEON = /단\s*위\s*[:：]?\s*천\s*원/;
function inCheon(list, h, cols) {
  const money = ['price', 'amount', 'supply', 'tax'].filter(k => cols[k] != null).map(k => cols[k]);
  if (!money.some(i => CHEON.test(String((list[h] || [])[i] || ''))) && !list.slice(0, h + 1).some(r => (r || []).some(c => UNIT_CHEON.test(String(c == null ? '' : c))))) return false;
  return !list.slice(h + 1).some(r => money.some(i => { const v = String((r || [])[i] == null ? '' : r[i]); return /[원천만]/.test(v) || toNumber(v) >= 100000; }));
}
/* 빼는 수가 든 칸(「-6,000」「△5,000」「(5,000)」): 반품·할인 */
export const minusCell = v => /^[₩￦\\\s]*(?:[-−－△▲]\s*[₩￦\\]?\s*\d|[(（]\s*[₩￦\\]?\s*\d{1,3}(?:,\d{3})+\s*원?\s*[)）]\s*$)/.test(String(v == null ? '' : v));
const OFF_NAME = /할인|에누리|쿠폰|적립|포인트/;
/* 표에 적힌 합계 줄(「합계」「총계」「합계금액(VAT 포함)」 — 소계·공급가액·세액·할인은 아님)의 금액. 아니면 0.
   세액 칸이 있으면 공급가액 + 세액, 칸이 밀린 줄(합친 칸 — 「합계 | 143,000」)은 그 줄의 가장 큰 수 */
const SAID_KEY = /^(?:계|합|총|합계|총계|총합|총합계|총액|총금액|합계액|합계금액|총합계금액|금액합계|(?:총|최종)?결제(?:예정)?(?:금액|액)|총?견적(?:금액|액)|(?:grand)?total)$/i;
const SAID_NUM = /\s*[:：]?\s*(?:일?금)?\s*[₩￦\\]?\s*(\d{1,3}(?:,\d{3})+|\d{4,})\s*원?\s*정?\s*(?:[(（][^)）]*[)）])?\s*$/; // 「합계 : 143,000원(VAT 포함)」처럼 한 칸에
// 「(₩143,000)」「일금 일십사만삼천원정(₩143,000)」
const saidNum = c => wonCell(c.replace(/^[(（\[]|[)）\]]$/g, '')) || toNumber((/[₩￦\\]\s*(\d{1,3}(?:,\d{3})+)/.exec(c) || [])[1]);
export function saidOf(r, cols = {}, k1000 = 1) {
  const cells = (r || []).map(c => String(c == null ? '' : c).trim());
  const i = cells.findIndex(c => c && SAID_KEY.test(totalKey(sumText(c.replace(SAID_NUM, '')))));
  if (i < 0) return 0;
  const one = SAID_NUM.exec(cells[i]);
  if (one) return toNumber(one[1]) * k1000;
  const at = k => (cols[k] == null ? 0 : wonCell(cells[cols[k]] || ''));
  const v = at('amount') > 0 ? (cols.tax != null ? (at('supply') || at('amount')) + at('tax') : at('amount')) : Math.max(0, ...cells.map(saidNum));
  return v * k1000 >= 1000 ? Math.round(v * k1000) : 0;
}
/* 할인 칸이 따로 있는 표(「수량 | 단가 | 할인금액 | 금액」)와 그 표에서 할인 뒤 실제로 내는 돈의 칸 */
const OFF_COL = /^(?:할인|할인율|할인액|할인금액|에누리|DC|D\/C|DC율|쿠폰할인?)$/i, PAID_COL = /^(?:(?:최종|실|총)?결제|할인(?:후|적용)|최종|실)(?:금액|액)$/;
/* 품목 표 아래에 이어진 다른 표의 머리줄(「시기 | 내용 | 담당」「학년 | 남 | 여 | 계」): 그 표의 줄은 품목이 아님 */
const OTHER_HEAD = /^(?:구분|순|순번|연번|번호|no\.?|학년|학반|반|학급|일시|날짜|일자|월|월일|요일|시간|시각|시기|기간|차시|단계|장소|내용|(?:주요|세부|활동|추진|업무|역할|평가|점검)내용|활동|활동명|프로그램|프로그램명|주제|대상|인원|인원수|남|여|남자|여자|담당|담당자|담당부서|담당교사|성명|이름|직위|직급|부서|역할|업무|방법|비고|협조사항|일정|추진일정|추진사항|평가항목|점검항목|확인)$/i;
/* 단가 열 없이 금액 같은 열이 둘 넘는 표(「상품금액 | 수량 | 주문금액」「수량 | 금액 | 총액」): 줄마다 가장 큰 열이 금액, 그 앞 열 × 수량이 금액과 맞으면 그 열이 단가.
   예전에는 첫 금액 열을 모두 합한 값으로 보고 수량으로 또 나눠(5,000원 × 20개 → 250원) 말없이 적게 들어갔음 */
function twoAmounts(rows, head, cols) {
  if (cols.price != null || cols.amount == null || cols.qty == null || cols.tax != null || cols.ship != null) return;
  const at = head.map((c, i) => (HEAD.amount.some(re => re.test(normHead(c))) ? i : -1)).filter(i => i >= 0);
  const val = (r, i) => wonCell(String(r[i] == null ? '' : r[i]).trim());
  const body = rows.filter(r => r && !isTotalName(r[cols.name]) && at.every(i => val(r, i) > 0) && toNumber(r[cols.qty]) > 0);
  if (at.length < 2 || !body.length) return;
  const big = at.find(i => body.every(r => at.every(j => val(r, i) >= val(r, j))));
  if (big == null) return;
  const unit = at.find(i => i !== big && body.every(r => val(r, i) * toNumber(r[cols.qty]) === val(r, big)));
  cols.amount = big;
  if (unit != null) cols.price = unit;
}
/* 품목 표가 나란한 두 단(「품명 | 수량 | 단가 | 금액 | 품명 | 수량 | 단가 | 금액」)이면 둘째 단을 첫 단 아래로(예전에는 둘째 단 품목이 사라졌음).
   합계 줄은 나누지 않고 맨 아래에. 두 단이 아니면 그대로 */
function unband(list, h) {
  const ns = (list[h] || []).map(normHead), a = headCols(list[h]);
  if (a.name == null || (a.price == null && a.amount == null)) return list;
  const again = ns.indexOf(ns[a.name], a.name + 1), w = again - a.name;
  if (again < 0 || headCols(list[h].slice(w)).name !== a.name || !ns.slice(0, w).every((n, i) => !n || n === (ns[i + w] || ''))) return list;
  const body = list.slice(h + 1), sums = body.filter(r => saidOf(r) > 0), rest = body.filter(r => !(saidOf(r) > 0));
  return [...list.slice(0, h), list[h].slice(0, w), ...rest.map(r => (r || []).slice(0, w)), list[h].slice(w), ...rest.map(r => (r || []).slice(w)), ...sums];
}
const noDigit = r => !(r || []).some(c => /\d/.test(String(c == null ? '' : c)));
const otherHead = r => noDigit(r) && (r || []).map(normHead).filter(n => OTHER_HEAD.test(n)).length >= 2;
const NONE_CELL = /^(?:[-–—]|0+(?:\.0+)?|[₩￦\\]\s*[-–—0])?$/;
/* 머리줄(위 15줄 안, 품명 열 + 단가나 금액 열)을 찾아 품목만 뽑음.
   off(배열)를 주면 빼는 줄(할인·반품 — 품목으로 넣지 않음)의 글을 담음: 예전에는 할인 줄이 말없이 빠지고, 반품 줄(「-2 | 3,000 | -6,000」)은 더하기로 들어갔음.
   표에 적힌 합계가 품목 금액의 합과 다르면(부가세 별도·할인·단수 조정) off.said에 그 합계 — 예전에는 부가세 별도 견적서가 부가세를 뺀 금액으로 말없이 들어갔음 */
export function findItems(rows, off = null) {
  let list = Array.isArray(rows) ? rows : [];
  for (let h = 0; h < Math.min(15, list.length); h++) {
    list = unband(list, h);
    let cols = headCols(list[h]);
    if (cols.name == null || (cols.price == null && cols.amount == null)) continue;
    let k1000 = inCheon(list, h, cols) ? 1000 : 1;
    if (cols.price == null && WEAK_AMOUNT.test(normHead(list[h][cols.amount])) && !list.slice(h + 1).some(r => wonCell(String((r || [])[cols.amount] == null ? '' : r[cols.amount]).trim()) * k1000 >= 1000)) continue;
    let listed = false, cut = false, open = true;
    const start = (head, n) => {
      twoAmounts(list.slice(n + 1), head, cols);
      const ns = head.map(normHead), paid = ns.findIndex(n => PAID_COL.test(n));
      listed = cols.price != null && LIST_PRICE.test(ns[cols.price]); cut = ns.some(n => OFF_COL.test(n));
      if (cut && paid >= 0 && paid !== cols.price) cols.amount = paid;
    };
    start(list[h], h);
    const out = [];
    let ship = 0;
    let said = 0, before = 0, last = '';
    for (const [n, r] of list.entries()) {
      if (n <= h) continue;
      // 쪽마다 되풀이되는 머리줄(품목이 많은 견적서)은 그 줄부터 그 열대로, 다른 표가 이어지면(계획서의 예산 표 아래 일정·역할 표) 다음 품목 표까지 건너뜀.
      // 예전에는 「품명」「시기」「3월」이 1개·0원 품목으로 들어갔음
      if (noDigit(r)) {
        const c = headCols(r);
        if (c.name != null && (c.price != null || c.amount != null)) { cols = c; k1000 = inCheon(list, n, c) ? 1000 : 1; start(r, n); open = true; last = ''; continue; }
        if (otherHead(r)) open = false;
      }
      if (!open) continue;
      // 칸 안에서 줄을 바꾼 것(엑셀 「A4용지⏎(80g)」)은 빈칸 하나로 — 품명에 줄바꿈이 남으면 에듀파인에 붙여 넣을 표가 갈라졌음
      const cell = k => (cols[k] == null || !r ? '' : String(r[cols[k]] == null ? '' : r[cols[k]]).replace(/\s+/g, ' ').trim());
      const t = saidOf(r, cols, k1000);
      if (t) { said = t; last = ''; continue; }
      let name = cell('name');
      // 품명 칸을 합친 표: 「티셔츠 | S」 아래 「 | M」(규격·수량·단가)·「현수막 …원*2개」 아래 산출 근거만 있는 줄은 바로 앞 품명,
      // 「운영비 | 현수막 | 50,000」 아래 「 | 간식 | 90,000」은 그 글이 이름. 그 밖에 수량이 있는 줄은 몰라서 못 읽은 줄
      if (!name && last && r && !r.some(c => isTotalName(c) || minusCell(c))) {
        const q = toNumber((QTY_CELL.exec(cell('qty')) || [])[1] || cell('qty')) > 0, p = wonCell(cell('price')) > 0;
        const free = r.map((c, i) => (Object.values(cols).includes(i) ? '' : String(c == null ? '' : c).trim())).filter(c => /[가-힣A-Za-z]/.test(c));
        const b = cell('basis'), sure = wonCell(cell('amount')) > 0 || /=\s*\d[\d,]*\s*원/.test(b);
        if (b ? /\d/.test(b) && sure : cell('spec') && q && p) name = last;
        else if (free.length === 1 && ((q && p) || wonCell(cell('amount')) > 0)) name = free[0].replace(/\s+/g, ' ');
        else if (off && ((q && (p || cell('spec'))) || /\d\s*원/.test(b))) { off.push(r.map(c => String(c == null ? '' : c).trim()).filter(Boolean).join(' ')); continue; }
      }
      const nums = ['qty', 'price', 'amount', 'supply'].map(cell);
      if (name && (nums.some(minusCell) || (OFF_NAME.test(name) && isTotalName(name) && nums.slice(1).some(v => wonCell(v) > 0)))) {
        if (off && !(isTotalName(name) && !OFF_NAME.test(name))) off.push(r.map(c => String(c == null ? '' : c).trim()).filter(Boolean).join(' '));
        continue;
      }
      if (!name || isTotalName(name)) continue;
      // 수량·단가·금액·세액·산출 근거 칸이 모두 빈 줄은 품목이 아님(한글·PDF 견적서 표 아래 「위와 같이 견적합니다」·날짜·「○○문구 대표 …(인)」 줄)
      if (!['qty', 'price', 'amount', 'supply', 'tax', 'basis'].some(k => cell(k) !== '')) continue;
      // 수량·금액 칸이 모두 글인 줄(「견적 유효 기간 | 30일 | 납품 장소 | 새싹초등학교」)도
      if (cell('qty') && noDigit(['qty', 'price', 'amount', 'supply'].map(cell)) && cell(cols.price != null ? 'price' : 'amount').length > 1 && !NONE_CELL.test(cell('qty')) && !/무료|무상|포함|별도|서비스|기증|협찬|증정|미정|협의/.test(r.join(' '))) continue;
      // 수량 칸에 단위가 붙은 것(「10자루」「20 권」) — toNumber는 0이 되어 수량이 1로 들어갔음. 단위 열이 없으면 그 단위를 단위 칸에
      const qc = QTY_CELL.exec(cell('qty').replace(/[(（][^)）]*[)）]\s*$/, '')), q = qc ? toNumber(qc[1]) : toNumber(cell('qty')), qUnit = qc ? qc[2] : '';
      const p0 = wonCell(cell('price')), n0 = cols.tax == null && p0 > 0 ? wonCell(cell('amount')) / p0 : 0;
      // 수량 열이 없거나 빈 줄(「항목 | 단가 | 인원 | 횟수 | 금액」)은 금액 ÷ 단가가 나누어떨어지면 그 수
      const qty = q > 0 ? q : n0 > 1 && Number.isInteger(n0) ? n0 : 1;
      // 수량이 0인 줄(주문서의 시키지 않은 물품 「A4용지 | 0 | 20,000 | 0」)은 품목이 아님 — 예전에는 1개로 들어갔음
      if (q === 0 && NONE_CELL.test(cell('qty')) && NONE_CELL.test(cell('amount')) && (cell('qty') || cell('amount')) && !cell('basis')) continue;
      const amt = k => wonCell(cell(k)) * k1000;
      let price = cell('price') !== '' ? amt('price') : Math.round(amt('amount') / qty);
      // 정가 열만 있고 깎은 금액이 따로 있으면(「정가 | 수량 | 할인율 | 합계」) 금액 ÷ 수량
      if ((listed || cut) && cols.tax == null && amt('amount') > 0 && amt('amount') < price * qty) price = Math.round(amt('amount') / qty);
      // 세액 칸이 따로 있는 견적서: 단가·공급가액은 부가세 빼고 적은 값 → 단가는 (공급가액 + 세액) ÷ 수량(앱의 단가는 부가세 포함)
      if (cols.tax != null) {
        const supply = cols.supply != null && cell('supply') !== '' ? amt('supply') : price * qty;
        price = Math.round((supply + amt('tax')) / qty);
      }
      // 배송비 칸이 따로 있는 표(「단가 | 수량 | 배송비」): 배송비도 내는 돈(「결제금액」처럼 배송비가 든 금액 하나뿐이면 단가에 이미 들어 있음)
      if (cols.ship != null && (cols.price != null || !/^(?:총|합|결제|주문)/.test(normHead(list[h][cols.amount])))) ship += amt('ship');
      const unit = cols.unit != null ? cell('unit') || qUnit : qUnit;
      out.push({ name, spec: cell('spec'), ...(cols.unit != null || unit ? { unit } : {}), qty, price, ...(cell('basis') ? { basis: cell('basis') } : {}) });
      // 표마다 합계가 있고 뒤에 품목이 더 있으면(「소모품 합계」 아래 「비품 …」) 앞 합계도 더해 견줌
      if (said) { before += said; said = 0; }
      last = name;
    }
    // 합계를 표 위에 적은 견적서(「합계금액 | 일금 …원정 | ₩143,000」)
    if (!said && !before) for (const r of list.slice(0, h)) said = saidOf(r) || said;
    let sum = out.reduce((n, it) => n + Math.round(it.qty * it.price), 0);
    // 적힌 합계가 배송비를 뺀 품목 합과 같으면(배송비는 따로 내지 않음) 더하지 않음
    if (ship > 0 && said !== sum && before + said !== sum && !out.some(it => /^(?:총\s*)?(?:배송|택배|운송|배달)[비료]$/.test(it.name))) { out.push({ name: '배송비', spec: '', unit: '건', qty: 1, price: ship }); sum += ship; }
    if (off && out.length && said && said !== sum && before + said !== sum) off.said = said;
    return out;
  }
  return [];
}
