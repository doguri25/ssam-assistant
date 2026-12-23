/* 품의 「아무거나 넣기」: 엑셀·견적서 파일, 장바구니·견적 캡처, 대충 쓴 줄글 → 품목과 빈 칸 (스펙 4.0).
   줄글은 먼저 앱이 규칙으로 읽고, 못 읽은 줄이 있으면 AI가 글 전체를 읽음. 캡처는 AI. 주문자·주소·전화는 받지 않음 */
import * as ai from '../../core/ai.js';
import { emptyItem, findPersonal, toNumber, plainItemName, plainOfficial, PER_UNIT } from './rules.js';
import { readQuote, qtyCell, wonText } from './quote.js';
import { findItems, isTotalName, totalKey, sumText, minusCell, saidOf, vatApart } from '../../core/sheet.js';
import { readText } from '../../core/files.js';
import { nameCell, staffName, MASK, maskContacts, peopleNames, RRN_RE } from '../../core/privacy.js';
import { makeRedactor } from '../../core/redact.js';
import { maskPersons, GIVEN } from '../../core/chat-names.js';

// 세는 말: 없는 말(「체육복 30벌」「간식 420인분」)은 수량 1로 읽혀 합계가 크게 줄었음. 「회·일·단」은 날짜·차례(「제3회」「12일」)와 헷갈려 넣지 않음
const UNITS = '박스|상자|개|권|자루|세트|장|통|묶음|팩|병|봉|봉지|EA|ea|Ea|명|인분|시간|차시|식|건|매|롤|켤레|벌|쌍|대|부|kg|g|L|ml|m|판|타|다스|캔|포|입|갑|곽|송이|다발|그루|마리|포기|줄|잔|BOX|Box|box|SET|Set|set|PCS|Pcs|pcs|포대|덩이';
const QTY = new RegExp(`(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(${UNITS})(?![가-힣A-Za-z])`, 'g');
const blank = v => String(v == null ? '' : v).trim() === '';
const money = (n, man) => Math.round(Number(String(n).replace(/,/g, '')) * (man ? 10000 : 1));
/* 전화번호(휴대전화·지역번호)·이메일 모양 — AI 답에 있으면 그 글은 넣지 않음 */
const CONTACT = /(?:^|[^\d])01[016789][-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)|(?:^|[^\d])0(?:2|[3-6]\d)[-.)\s]\d{3,4}[-.\s]\d{4}(?!\d)|[\w.+-]+@[\w-]+\.[\w.]+/;
export const hasContact = v => CONTACT.test(String(v == null ? '' : v));

/* 산출 근거 꼴 「품명 단가원*수량단위(*수량단위)=금액원」 → 품목들(2026-11-17 선생님: 계획서 예산 표의 산출 근거 칸).
   한 칸·한 줄에 여러 개(「인화지 37,000원*8개=296,000원 전시 용품 11,000원*31학급=341,000원」)도 나눔. 단위는 아무 말이나(학급·식·세트).
   글이 이 꼴로만 되어 있을 때만(남는 글에 숫자가 없을 때) 품목들, 아니면 null. 품명이 없으면(「4,500원×8개=36,000원」) name(줄의 품명) */
// 단가 뒤 「원」은 없어도 됨(「간식 2,500×120명=300,000원」 — 계획서·메모에 흔함. 예전에는 끝 금액을 단가로 읽어 합계가 120배가 됐음).
// 「원」이 없으면 단가 × 수량(× 수량)이 끝 금액과 맞을 때만(「5×0.9m=45,000원」 같은 규격은 아님)
const BASIS = /(?:([^\s=][^=]*?)\s*)?(?<![\d,.])(\d[\d,]*)\s*(원\s*)?[*×xX✕]\s*(\d[\d,]*(?:\.\d+)?)\s*([가-힣A-Za-z]{0,4})\s*(?:[*×xX✕]\s*(\d[\d,]*(?:\.\d+)?)\s*([가-힣A-Za-z]{0,4})\s*)?=\s*(\d[\d,]*)\s*원/g;
const LEAD = /^[\s,·•\-–/:;+]+|[\s,·:;+]+$/g;
const SIZE = /^\d[\d.,]*\s*(?:ml|mL|L|l|g|kg|mm|cm|m|인치|매|장|호|평)?$/;
/* 단가가 가운데·끝에 있는 곱(「25명×2,500원×2회」「25명 × 10장 × 50원」) → 단가를 앞으로(「2,500원×25명×2회」).
   예전에는 단가 옆의 수 하나만 수량으로 읽고 나머지 곱은 버려 합계가 말없이 적었음. 규격 단위(80g×500매)가 든 곱은 그대로 */
const FACTOR = '\\d[\\d,]*(?:\\.\\d+)?\\s*[가-힣A-Za-z]{0,4}';
const MID_WON = new RegExp(`(?<![\\d,.])((?:${FACTOR}\\s*[×xX*✕]\\s*)+)(\\d[\\d,]*(?:\\.\\d+)?\\s*(?:만\\s*)?원)((?:\\s*[×xX*✕]\\s*${FACTOR})*)(?![가-힣A-Za-z\\d,.])`, 'g');
const wonFirst = (s, min = 2) => String(s).replace(MID_WON, (m, pre, won, post) => {
  const fs = [...`${pre}${post}`.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*([가-힣A-Za-z]{0,4}?)(?=\s*(?:[×xX*✕]|$))/g)];
  if (fs.length < min || /원$/.test(pre.replace(/[×xX*✕\s]+$/, '')) || fs.some(f => MEASURE.test(f[2])) || !fs.some(f => f[2])) return m;
  return `${won}×${fs.map(f => f[1] + f[2]).join('×')}`;
});
export function basisItems(text, name = '') {
  const s = wonFirst(text || '', 1), out = [];
  let left = s;
  for (const m of s.matchAll(BASIS)) {
    // 앞 글이 「500ml」「30cm」 같은 크기뿐이면 품명이 아니라 규격(품명은 줄의 품명)
    const own = String(m[1] || '').replace(LEAD, '').trim(), size = SIZE.test(own);
    const nm = /[가-힣A-Za-z]/.test(own) && !size ? own : String(name || '').trim();
    if (!/[가-힣A-Za-z]/.test(nm)) return null;
    const p = toNumber(m[2]), q1 = toNumber(m[4]), q2 = m[6] ? toNumber(m[6]) : null, times = q2 ? `${m[4]}${m[5]}×${m[6]}${m[7]}` : '';
    if (!m[3]) { const t = toNumber(m[8]), got = p * q1 * (q2 || 1); if (!(t > 0) || Math.abs(got - t) > Math.max(1, t * 0.001)) return null; }
    out.push({ ...emptyItem(), name: plainItemName(nm), spec: [size ? own : '', times].filter(Boolean).join(' '), unit: q2 ? '' : m[5], qty: String((q2 ? q1 * q2 : q1) || 1), price: String(Math.round(p)) });
    left = left.replace(m[0], ' ');
  }
  return out.length && !/\d/.test(left) ? out : null;
}
/* 「=금액」 없이 곱만 적은 산출 근거(「100,000원×2시간」)·원이 없는 곱: 금액 칸과 맞으면 그 곱대로(예전에는 수량 1·단가가 금액 전체로 들어갔음) */
const noEq = (basis, row) => {
  const t = String(basis || '').trim(), amt = Math.round(toNumber(row.qty) * toNumber(row.price));
  if (!t || !(amt > 0) || !/[×xX*✕]/.test(t) || (t.match(/=/g) || []).length > 1) return null;
  const b = basisItems(`${t.replace(/\s*=\s*[\d,]*\s*원?\s*$/, '')}=${amt}원`, row.name);
  return b && b.length === 1 && near(toNumber(b[0].qty) * toNumber(b[0].price), amt) ? b : null;
};
/* 표·AI가 읽은 품목 가운데 규격(또는 품명) 칸이 산출 근거 꼴이면 그 안의 품목들로 바꿈.
   계획서 예산 표 「항목 | 산출 근거 | 금액」을 읽으면 항목이 품명, 산출 근거 전체가 규격에 들어갔었음(머리줄을 찾으면 산출 근거는 버렸음).
   basis: 표 머리줄이 「산출 근거」인 칸(core/sheet.js findItems) */
export const splitBasis = items => (items || []).flatMap(it => {
  if (!it) return [];
  const { basis, ...row } = it;
  const b = basisItems(basis, row.name) || noEq(basis, row) || basisItems(row.spec, row.name) || (blank(row.spec) ? basisItems(row.name) : null);
  return b ? b.map(x => ({ ...x, vendor: String(row.vendor || '') })) : [row];
});

/* 줄 하나 → { it, stated } 또는 null. stated: 「총 N원」으로 적은 금액(수량으로 나눠 단가를 냄) */
const WON = /([\d,]*\d(?:\.\d+)?)\s*(?:(만)\s*원|(만)(?![가-힣])|원)/g;
const MEASURE = /^(g|kg|ml|L|m|매|입|줄)$/; // 규격에 가까운 단위(100매·80g) — 포장 단위가 따로 있으면 수량이 아님
const SHIP = /^(배송비|택배비|운송비|배달비)$/;
// 「배송비 무료」「총 배송비 0원」: 내는 돈이 없는 줄(예전에는 0원 품목 「총 배송비」나 못 읽은 줄)
const FREE_SHIP = /^\s*[-•·*]?\s*(?:총\s*)?(?:배송비|배송료|택배비|운송비|배달비)\s*[:：]?\s*(?:무료|없음|포함|0\s*원?)\s*[.。]?\s*$/;
/* 「알코올램프 10개 5,000원, 다음 주 화요일 과학실 실험」: 쉼표로 이은 조각 중 수량·금액이 없는 조각(일시·장소·목적)은 품명에서 뺌.
   숫자 속 쉼표(5,000)·괄호 속 쉼표(볼펜(검정, 빨강))는 나누지 않음. 일시·장소·목적은 AI가 넣기 글 전체에서 따로 채움 */
const hasNumber = p => new RegExp(QTY.source).test(p) || new RegExp(WON.source).test(p) || /[×xX*]\s*[\d,]+/.test(p) || /(?:^|\s)[\d,]{2,}\s*$/.test(p.trim());
/* 쉼표·쌍반점으로 나눈 조각(숫자 속·괄호 속 쉼표는 나누지 않음) */
function clauses(s) {
  const parts = [];
  let depth = 0, cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ('([{（'.includes(c)) depth++;
    else if (')]}）'.includes(c)) depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,，;]/.test(c) && !(/\d/.test(s[i - 1] || '') && /\d/.test(s[i + 1] || ''))) { parts.push(cur); cur = ''; continue; }
    cur += c;
  }
  parts.push(cur);
  // 「태블릿 거치대, 수량: 5, 단가: 12,000원」: 칸 이름으로 시작하는 조각은 앞 조각의 것(예전에는 품명 조각이 빠지고 품명이 「단가」가 됐음)
  return parts.reduce((out, p) => { if (out.length && /^\s*(?:(?:구입|구매|주문|신청)\s*)?(?:수량|단가|금액|가격|규격)\s*[:：]?\s*\S*\d/.test(p)) out[out.length - 1] += ` ${p.trim()}`; else out.push(p); return out; }, []);
}
function dropContext(s) {
  const parts = clauses(s);
  if (parts.length < 2) return s;
  const keep = parts.filter(hasNumber);
  return keep.length && keep.length < parts.length ? keep.join(', ') : s;
}
/* 「천·백」이 든 한글 금액·「만」 뒤에 붙은 숫자 → 원: 「2만 5천원」「1만2천」→ 25000원·12000원, 「3천 500원」「2천5백원」→ 3500원·2500원,
   「1만 5000원」→ 15000원 (WON은 「2만(원)」만 읽어 「2만 5천원」이 2만 원·품명 「5천원」이 되고 「2천원」은 못 읽었음).
   「2만(원)」 하나는 그대로(WON이 읽음), 단위 뒤에(띄어 써도) 한글·영문이 오면(「3천명」「1백 명」「1천 장」) 금액 아님 */
const KO_UNIT = { 만: 10000, 천: 1000, 백: 100 };
const KO_AMT = /(\d+(?:\.\d+)?\s*[만천백](?:\s*\d+(?:\.\d+)?\s*[천백])*)(?:\s*(\d,\d{3}|\d{1,4})(?=\s*원))?(?:\s*원|(?!\s*[가-힣A-Za-z]))/g;
const koWon = s => String(s).replace(KO_AMT, (m, head, tail) => {
  const parts = [...head.matchAll(/(\d+(?:\.\d+)?)\s*([만천백])/g)];
  if (parts.length === 1 && !tail && parts[0][2] === '만') return m;
  let n = 0, last = Infinity;
  for (const [, v, u] of parts) { if (KO_UNIT[u] >= last) return m; last = KO_UNIT[u]; n += v * KO_UNIT[u]; }
  if (tail) { const t = +tail.replace(',', ''); if (t >= last) return m; n += t; }
  return `${Math.round(n)}원`;
});
/* 크기(「5m×0.9m」「60×180cm」「120x60x75cm」): 규격 하나로 떼어 냄. 예전에는 크기 낱말만 규격으로 뽑고 남은 「( × )」가 품명에 남았고(「현수막( )」),
   수량이 따로 없으면 「0.9m」를 수량으로 읽어 합계가 틀렸음(45,000원 → 40,500원) */
const DIM = /(?<![\d.,])(?:\d[\d,]*(?:\.\d+)?\s*(?:mm|cm|m)?\s*[×xX*✕]\s*)+\d[\d,]*(?:\.\d+)?\s*(?:mm|cm|m)(?![A-Za-z가-힣])/;
/* 단가 뒤 「원」 없이 곱한 수(「다과 5,000×20명」「색연필 @1,000 x 10개」 — × 뒤 수에 세는 말): × 앞 수가 단가, × 뒤가 수량.
   예전에는 × 뒤 수를 단가로 읽어(20원 × 5,000명) 산출 근거 글이 틀렸음 */
const BARE_PQ = new RegExp(`(^|[\\s@(（:：])@?\\s*(\\d[\\d,]*)\\s*[×xX*✕]\\s*(?=((?:\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?))\\s*(?:${UNITS})(?![가-힣A-Za-z]))`);
const near = (a, b) => Math.abs(a - b) <= Math.max(1, b * 0.001);
/* 단가에 이어서 곱한 수가 둘 넘는 꼴 「다과 8,000원 × 4명 × 3회」「간식 2,000×25명×2일」 → { index, text, price, qty, spec: '4명×3회' }(산출 근거 basisItems와 같게 수량 = 곱).
   예전에는 뒤의 곱을 버려 합계가 적었음. 「원」이 없으면 곱한 수마다 세는 말이 있을 때만, 규격 단위(100매·500ml)는 아님 */
const TIMES = '\\s*[×xX*✕]\\s*(?:\\d[\\d,]*(?:\\.\\d+)?)\\s*[가-힣A-Za-z]{0,4}';
const CHAIN = new RegExp(`(?<![\\d,.])(\\d[\\d,]*(?:\\.\\d+)?)\\s*(만\\s*원|원)?((?:${TIMES}){2,})(?![가-힣A-Za-z\\d,.]|\\s*[×xX*✕])`);
function chainOf(s) {
  const m = CHAIN.exec(s);
  if (!m) return null;
  const ps = [...m[3].matchAll(/[×xX*✕]\s*(\d[\d,]*(?:\.\d+)?)\s*([가-힣A-Za-z]{0,4}?)(?=\s*(?:[×xX*✕]|$))/g)];
  if (ps.some(p => MEASURE.test(p[2])) || !(m[2] ? ps.some(p => p[2]) : ps.every(p => p[2]))) return null;
  const price = money(m[1], /만/.test(m[2] || '')), qty = ps.reduce((n, p) => n * toNumber(p[1]), 1);
  return price >= 10 && qty > 0 ? { index: m.index, text: m[0], price, qty, spec: ps.map(p => p[1] + p[2]).join('×') } : null;
}
// 총액을 적는 말: 금액 뒤 「20,000원(총액)」, 금액 앞 「총 20,000원」「= 20,000원」
const TOT_WORD = '(?:총액|총\\s*금액|총\\s*합계|총계|총|합계\\s*금액|합계|합)';
const AFTER_TOT = new RegExp(`([\\d,]*\\d(?:\\.\\d+)?\\s*)(만\\s*)?원\\s*[(（]\\s*${TOT_WORD}(?:[\\s,]*(?:VAT|부가세)\\s*포함)?\\s*[)）]`, 'i');
const TOT_WON = new RegExp(`(?:=|(?<![가-힣])${TOT_WORD})\\s*:?\\s*(?=[\\d,.]+\\s*(?:만\\s*)?원)`, 'g');
/* 배송비를 같이 적은 줄(「색종이 10묶음 3,000원(배송비 2,500원 별도)」) → [물품 줄, 「배송비 2,500원」]. 「배송비 … 포함」은 이미 든 돈이라 나누지 않고 뺌.
   예전에는 배송비가 물품의 단가가 됐음. 배송비를 떼고 남은 글에 (괄호 밖의) 품명과 금액이 없으면 그대로 */
const PAREN = /[(（][^()（）]*[)）]/g;
const SHIP_AMT = /[(（+]?\s*(?<![가-힣])(배송비|택배비|운송비|배달비)\s*[:：]?\s*(?:별도|추가)?\s*([\d,]*\d(?:\.\d+)?)\s*(만)?\s*원(?!\s*[×xX*✕])\s*(별도|추가|포함)?\s*[)）]?/g;
function splitShip(line) {
  const ships = [];
  const rest = line.replace(SHIP_AMT, (m, name, n, man, how, at) => {
    const w = money(n, man), tail = line.slice(at + m.length);
    // 뒤에 총액이 있으면(「배송비 2,500원 총 32,500원」) 배송비는 총액에 든 것
    if (w > 0 && how !== '포함' && tail.search(TOT_WON) < 0 && !AFTER_TOT.test(tail)) ships.push(`${name} ${w}원`);
    return ' ';
  }).trim();
  if (rest === line.trim() || !/[가-힣A-Za-z]/.test(rest.replace(PAREN, ' ').replace(WON, ' ')) || !(basisItems(rest) || itemClauses(rest).every(p => parseLine(p)))) return [line];
  return [rest, ...ships];
}
/* 괄호 밖에 금액이 있으면 괄호 속 다른 금액(「(정가 35,000원)」「(빨강, 정가 3,500원)」)은 단가가 아니라 뺌.
   괄호 속이 단가·수량·총액(「(개당 1,200원)」「(3개 9,000원)」「(총 5,000원)」)이거나 수량을 곱해 맞는 값이면 그대로. 따로 더하는 돈(「(부가세 300원 별도)」)이 있으면 null(못 읽은 줄) */
const KEEP_IN = new RegExp(`총|합계|전체|(?<![가-힣])합(?=[\\s:])|단가|(?:${PER_UNIT})\\s*당|${QTY.source}`);
function dropParenWon(s) {
  const wonsOf = t => [...t.matchAll(WON)].map(m => money(m[1], m[2] || m[3]));
  const out = s.replace(PAREN, ' '), outW = wonsOf(out), ns = [...out.matchAll(QTY)].map(m => toNumber(m[1]));
  if (!outW.length) return s;
  if ((s.match(PAREN) || []).some(g => wonsOf(g).length && /별도|추가/.test(g))) return null;
  return s.replace(PAREN, g => {
    const inW = wonsOf(g);
    if (!inW.length || KEEP_IN.test(g) || inW.some(a => outW.some(b => ns.some(n => near(a * n, b) || near(b * n, a))))) return g;
    const keep = clauses(g.slice(1, -1)).map(p => p.trim()).filter(p => p && !wonsOf(p).length);
    return keep.length ? `(${keep.join(', ')})` : ' ';
  });
}
/* 칸 이름을 붙여 쓴 수(「수량 5개 단가 12,000원」「수량: 5, 단가: 12,000원」)는 이름을 떼고(단가는 PER_WON이 봄), 골뱅이 단가(「25개 @1,200 = 30,000」)·
   「원」 없는 합계(「= 30,000」)는 원으로, 「가위 25개에 30,000원」은 총액으로(예전에는 25개 × 30,000원이나 수량 1·품명 「가위 25개에」) */
const LABEL = '(?:(?:구입|구매|주문|신청)\\s*)?수량';
const EA_TOTAL = new RegExp(`(?<![\\d,.])(\\d[\\d,]*)\\s*(${UNITS})에\\s*(?=(총\\s*)?[\\d,.]+\\s*(?:만\\s*)?원\\s*(씩)?)`);
const BARE_EQ = new RegExp(`(?<![\\d,.])(\\d[\\d,]*)\\s*(${UNITS})?\\s*[×xX*✕]\\s*(\\d[\\d,]*)\\s*(${UNITS})?\\s*=\\s*(\\d[\\d,]*)\\s*원?\\s*$`);
const plainAmounts = t => {
  let s = t.replace(new RegExp(`(^|[\\s,(（/])${LABEL}\\s*[:：]?\\s*(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)(?!\\d|[,.]\\d)(\\s*[가-힣A-Za-z]+)?`, 'g'), (m, a, n, u) => `${a}${n}${u || '개'}`)
    .replace(/(^|\s)(?:일\s*)?금\s*(?=\d[\d,]*\s*원)/g, '$1').replace(/원\s*정(?![가-힣\d])/g, '원')
    .replace(/@\s*(\d[\d,]*)(?![\d,.]|\s*(?:원|만|[×xX*✕]))/g, ' $1원 ')
    // 「25개 x 1200 = 30000」「25*1200=30,000」: 곱이 금액과 맞으면 세는 말이 없는 쪽(둘 다 없으면 큰 쪽)이 단가
    .replace(BARE_EQ, (m, a, ua, b, ub, t) => {
      const [x, y] = [toNumber(a), toNumber(b)];
      if ((ua && ub) || x * y !== toNumber(t)) return m;
      const first = ub || (!ua && x >= y);
      return first ? ` ${b}${ub || '개'} ${a}원` : ` ${a}${ua || '개'} ${b}원`;
    })
    .replace(/=\s*(\d{1,3}(?:,\d{3})+|\d{3,})\s*$/, '= $1원');
  // 수량이 그것 하나일 때만(「100개에 10,000원짜리 2봉지」는 아님)
  const ea = EA_TOTAL.exec(s);
  if (ea && [...s.matchAll(QTY)].every(m => MEASURE.test(m[2]))) s = s.replace(EA_TOTAL, ea[3] || ea[4] ? '$1$2 ' : '$1$2 총 ');
  return s;
};
const LIST_WON = /(?<![가-힣])(?:정가|원가|소비자가|시중가)\s*:?\s*[\d,]*\d(?:\.\d+)?\s*(?:만\s*)?원\s*(?:→|->|⇒)?/g;
const PER_EQ = new RegExp(`(?:단가|각|(?:${PER_UNIT})\\s*당|가격|(?<!\\d)1\\s*(?:${UNITS}))\\s*$`);
// 바로 뒤 금액이 단가인 말(「개당 1,200원」「단가 1,200원」「1개에 1,200원」)
const PER_WON = new RegExp(`(?:단가|각|(?:${PER_UNIT})\\s*당|(?<!\\d)1\\s*(?:${UNITS})에)\\s*:?\\s*$`);
/* 빼는 수(「-2개」「-3,000원」「△5,000원」, 표 칸 「-6,000」): 반품·할인이라 품목으로 더하면 합계가 커짐 → 못 읽은 줄로. 띄어 쓴 줄표(「색종이 - 10묶음」)는 아님 */
const MINUS = /(?:^|[\s(（:：=₩￦])[-−－△▲]\s?(?=[₩￦]?\d)(?<![-−－]\s)/;
/* 규격 × 수량(「물티슈 100매 x 20개 24,000원」「생수 500ml×40병 8,000원」)에 금액이 하나면 한 개 값인지 모두 합한 값인지 모름 */
const MEAS = '\\d[\\d,.]*\\s*(?:g|kg|ml|L|m|매|입|줄)', PACKED = `\\d[\\d,]*\\s*(?:${UNITS.split('|').filter(u => !MEASURE.test(u)).join('|')})(?![가-힣A-Za-z])`;
const SPEC_X = new RegExp(`${MEAS}\\s*[×xX*✕]\\s*${PACKED}|${PACKED}\\s*[×xX*✕]\\s*${MEAS}(?![가-힣A-Za-z])`);
// 한 개 값이라고 적은 말(「개당」「각」「@1,200」「1,200원씩」「1,200원짜리」), 금액에 바로 곱한 것(「× 1,200원」「1,200원 ×」)
const UNIT_PRICE = /@|원\s*(?:씩|짜리)|[×xX*✕]\s*[\d,.]+\s*(?:만\s*)?원|원\s*[×xX*✕]/;
// 모두 합한 값으로 보면 하나에 100원도 안 되는 금액은 한 개 값(「우유 200ml x 25개 1,000원」)
const CHEAP = 100;
// 끝의 「원」 없는 수가 금액이 아닌 줄의 이름
const NOT_WON = /(?:번호|(?:상품|제품|물품|품목)\s*코드|인원|인원\s*수|명수|(?:학생|학급|참가자?)\s*수|수량|개수|연도|학년도)\s*[:：]?\s*$/;
function parseLine(raw) {
  // 줄 머리: 「-」「1.」「1)」「(1)」, 계획·공문에서 옮긴 「가.」「나)」「(다)」「①」(뒤에 빈칸이 올 때만 — 「가위」「나무」는 이름). 「1.5V 건전지」의 「1.」은 번호가 아님
  let s = dropContext(String(raw).replace(/^\s*(?:[-•·*▪◦]|\d+[).](?!\d)|\(\d+\)|[가-하][.)](?=\s)|\([가-하]\)|[①-⑳])\s*/, '').trim());
  if (!s || MINUS.test(s)) return null;
  const unitSaid = UNIT_PRICE.test(s), specX = SPEC_X.test(s.replace(PAREN, ' '));
  let dims = '';
  const dm = DIM.exec(s);
  if (dm) { dims = dm[0].replace(/\s+/g, '').replace(/[xX*✕]/g, '×'); s = `${s.slice(0, dm.index)} ${s.slice(dm.index + dm[0].length)}`; }
  s = dropParenWon(plainAmounts(s));
  if (s == null) return null;
  // 「가위 25*1200」: 세는 말도 「원」도 없는 곱은 어느 것이 단가인지(크기인지도) 몰라 못 읽은 줄로(예전에는 뒤의 수를 단가로, 수량 1)
  if (/(?:^|\s)\d[\d,]*\s*[×xX*✕]\s*\d[\d,]*(?![\d,.]|\s*[가-힣A-Za-z×*✕=])/.test(s) && s.search(WON) < 0 && !new RegExp(QTY.source).test(s)) return null;
  // 「정가 15,000원 할인가 12,000원」: 다른 금액이 있으면 정가는 단가가 아님
  const sale = s.replace(LIST_WON, ' ');
  if (sale.search(WON) >= 0) s = sale;
  // 금액 뒤 「20,000원(총액)」「(합계)」 → 「총 20,000원」
  s = s.replace(AFTER_TOT, ' 총 $1$2원 ');
  // 「색종이 10묶음 = 30,000원」: 금액이 그것 하나면 「=」 뒤는 모두 합한 값(예전에는 10묶음 × 30,000원). 「단가 = 3,000원」「1묶음 = 3,000원」은 한 개 값
  const eqAt = /=\s*(?=[\d,.]+\s*(?:만\s*)?원)/.exec(s);
  if (eqAt && [...s.matchAll(WON)].length === 1 && !BARE_PQ.test(s) && !PER_EQ.test(s.slice(0, eqAt.index))) s = `${s.slice(0, eqAt.index)} 총 ${s.slice(eqAt.index + eqAt[0].length)}`;
  let price = null, total = null, bareP = null;
  const wf = wonFirst(s);
  if (wf !== s && chainOf(wf)) s = wf;
  const chain = chainOf(s);
  if (chain) {
    // 같이 적은 금액(「= 96,000원」「총 96,000원」)이 곱과 다르면 어느 것이 맞는지 몰라 못 읽은 줄로
    const left = `${s.slice(0, chain.index)} ${s.slice(chain.index + chain.text.length)}`;
    if ([...left.matchAll(WON)].some(m => !near(chain.price * chain.qty, money(m[1], m[2] || m[3])))) return null;
    // 「원」 없이 적은 합계 「= 100,000」도 품명에 남기지 않음(곱과 다르면 못 읽은 줄)
    const eq = /=\s*(\d[\d,]*)(?![\d,.]|\s*[가-힣A-Za-z])/.exec(left);
    if (eq && !near(chain.price * chain.qty, toNumber(eq[1]))) return null;
    s = left.replace(TOT_WON, ' ').replace(WON, ' ').replace(eq ? eq[0] : /$^/, ' ');
  }
  const bp = chain ? null : BARE_PQ.exec(s);
  if (bp) {
    // 「간식 2,500×120명=300,000원」(쉼표로 이은 조각 안에서도): 산출 근거 꼴로 읽음
    const b = basisItems(s);
    if (b && b.length === 1) return { it: { ...b[0], spec: [dims, b[0].spec].filter(Boolean).join(' ') }, stated: null };
    const p0 = toNumber(bp[2]), q0 = toNumber(bp[3]), eq = /=\s*(\d[\d,]*)\s*(?:원(?![가-힣]))?/.exec(s);
    const wons = [...s.slice(0, eq ? eq.index : s.length).matchAll(WON)].map(m => money(m[1], m[2] || m[3]));
    // 단가 × 수량이 적은 금액과 맞지 않으면(「… = 310,000원」) 어느 수가 단가인지 몰라 못 읽은 줄로(AI·선생님이 봄)
    if (eq && !near(p0 * q0, toNumber(eq[1]))) return null;
    if (wons.length && !wons.some(w => near(p0 * q0, w) || near(p0, w))) return null;
    if (p0 >= 10) {
      bareP = p0;
      if (eq) s = s.slice(0, eq.index) + ' ' + s.slice(eq.index + eq[0].length);
      s = s.slice(0, bp.index) + bp[1].replace(/@/g, ' ') + ' ' + s.slice(bp.index + bp[0].length);
    }
  }
  // 「볼펜 총 30자루 15,000원」: 수량 앞 「총」은 모두 합한 수량(총액이 아님) — 그 줄에 금액이 하나면 그 금액이 총액(단가 = 금액 ÷ 수량)
  // 「간식 전체 420명 2,500원」의 「전체」는 수량을 꾸미는 말(총액도, 모두 합한 수량도 아님 — 2,500원은 단가)이라 빼기만 함
  const all = new RegExp(`(?:^|\\s)총\\s*(?=(?:\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(?:${UNITS})(?![가-힣A-Za-z]))`).exec(s);
  if (all) s = `${s.slice(0, all.index)} ${s.slice(all.index + all[0].length)}`;
  s = s.replace(new RegExp(`(^|\\s)전체\\s*(?=(?:\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)\\s*(?:${UNITS})(?![가-힣A-Za-z]))`), '$1');
  // 총액 뒤에 세는 말(「합계 420명」)이 오면 총액이 아님
  // 「총액 5,000원」「합 5,000원」(「합」은 낱말 하나로 뒤에 바로 금액이 올 때만 — 「종합」「합 3종」은 아님)
  const tot = chain ? null : new RegExp(`(?:총액|총\\s*합계|총계|총|합계|전체|(?<![가-힣])합(?=\\s*:?\\s*(?:[\\d,.]+\\s*(?:만\\s*)?원|\\d{1,3},\\d{3})))\\s*(?:금액)?\\s*:?\\s*([\\d,]+(?:\\.\\d+)?)(?![\\d,.]|\\s*(?:${UNITS})(?![가-힣A-Za-z]))\\s*(만)?\\s*원?`).exec(s);
  if (tot) { total = money(tot[1], tot[2]); s = s.replace(tot[0], ' '); }
  let amounts = null, times0 = 0, perWon = null;
  // 「현수막 45,000원 × 2」「현수막 2 × 45,000원」: 세는 말 없이 금액에 바로 곱한 수(금액 바로 뒤·앞만 — 「30x40」「30 x 40」 같은 규격은 아님)
  const ta = bareP != null || chain ? null : /(원)\s*[×xX*✕]\s*(\d[\d,]*(?:\.\d+)?)(?![\d,.]|\s*[가-힣A-Za-z%])/.exec(s)
    || /(?:^|\s)(\d[\d,]*(?:\.\d+)?)\s*[×xX*✕]\s*(?=\d[\d,]*(?:\.\d+)?\s*(?:만\s*)?원)/.exec(s);
  if (ta && toNumber(ta[2] || ta[1]) > 0) { times0 = toNumber(ta[2] || ta[1]); s = s.slice(0, ta.index) + (ta[2] ? '원 ' : ' ') + s.slice(ta.index + ta[0].length); }
  // 총액이 있어도 같이 적은 단가(「개당 1,200원 총 12,000원」)는 품명에서 뺌(단가는 총액 ÷ 수량)
  if (total != null) for (const m of [...s.matchAll(WON)]) s = s.replace(m[0], ' ');
  if (chain) price = chain.price;
  else if (total == null) {
    const wons = [...s.matchAll(WON)];
    // × 뒤 수에 세는 말이 붙으면(「×20명」) 단가가 아니라 수량(QTY가 읽음)
    const times = new RegExp(`[×xX*]\\s*([\\d,]+(?:\\.\\d+)?)(?![\\d,.])(?!\\s*(?:${UNITS})(?![가-힣A-Za-z]))\\s*(만)?\\s*원?`).exec(s);
    if (bareP != null) { for (const m of wons) s = s.replace(m[0], ' '); price = bareP; }
    else if (wons.length) {
      amounts = wons.map(m => money(m[1], m[2] || m[3]));
      const pw = wons.find(m => PER_WON.test(s.slice(0, m.index)));
      if (pw) perWon = money(pw[1], pw[2] || pw[3]);
      price = amounts[amounts.length - 1];
      for (const m of wons) s = s.replace(m[0], ' ');
    } else if (times) { price = money(times[1], times[2]); s = s.replace(times[0], ' '); }
  }
  // 괄호 밖에 수량이 있으면 괄호 속 수(「1박스(5권)」「3다스(36자루)」「5세트(세트당 4개)」)는 낱개 수라 규격으로 — 예전에는 그것이 수량이 돼 5권 × 25,000원.
  // 적은 두 금액(단가·금액)이 괄호 속 수와 맞으면 그 수가 수량
  let inner = '';
  const outQ = [...s.replace(PAREN, g => ' '.repeat(g.length)).matchAll(QTY)].filter(m => !MEASURE.test(m[2]));
  if (outQ.length && !chain) {
    const am = amounts && new Set(amounts).size >= 2 ? [Math.min(...amounts), Math.max(...amounts)] : null;
    const fits = n => am && near(am[0] * toNumber(n), am[1]);
    s = s.replace(PAREN, g => {
      const ns = [...g.matchAll(QTY)].filter(m => !MEASURE.test(m[2]));
      if (!ns.length || (ns.some(m => fits(m[1])) && !outQ.some(m => fits(m[1])))) return g;
      inner = [inner, g.slice(1, -1).trim()].filter(Boolean).join(' '); return ' ';
    });
  }
  // 괄호 안에만 수량이 둘 넘게 있음(「간식(과자 25개, 음료 25개) 75,000원」): 예전에는 마지막 「25개」만 수량으로 읽어 25 × 75,000원, 품명은 「간식(과자 25개, 음료 )」.
  // 적은 금액으로 수량을 알 수 있을 때만 그 수량, 총액이면 1 × 총액(총액만 맞게), 모르면 못 읽은 줄
  let mixed = null;
  if (!outQ.length && !chain && !(times0 > 0)) {
    const inQ = (s.match(PAREN) || []).flatMap(g => [...g.matchAll(QTY)]).filter(m => !MEASURE.test(m[2]));
    if (inQ.length >= 2) {
      const ns = inQ.map(m => toNumber(m[1])), same = inQ.every(m => m[2] === inQ[0][2]), even = ns.every(n => n === ns[0]), add = ns.reduce((a, b) => a + b, 0);
      const two = amounts && new Set(amounts).size === 2 ? [Math.min(...amounts), Math.max(...amounts)] : null;
      const by = two && [...(same ? [add] : []), ...(even ? [ns[0]] : [])].find(n => near(two[0] * n, two[1]));
      if (total != null) mixed = { qty: 1, unit: '' };
      else if (by) mixed = { qty: by, unit: by === add && same ? inQ[0][2] : '' };
      else if (same && !two && price > 0 && (perWon != null || (!even && price / add < CHEAP))) mixed = { qty: add, unit: inQ[0][2] };
      else return null;
      s = s.replace(PAREN, g => { if (!new RegExp(QTY.source).test(g)) return g; inner = [inner, g.slice(1, -1).trim()].filter(Boolean).join(' '); return ' '; });
    }
  }
  const qs = [...s.matchAll(QTY)];
  const pack = qs.filter(m => !MEASURE.test(m[2]));
  const q = (pack.length ? pack : qs).at(-1);
  let qty = 1, unit = '', spec = '';
  if (chain || (times0 && !pack.length)) {
    // 곱한 수가 수량 — 「비커 500ml 4,500원 × 8」의 500ml은 규격(예전에는 수량 500이 되고 × 8은 버려졌음)
    const ms = qs.filter(m => MEASURE.test(m[2]));
    qty = chain ? chain.qty : times0; spec = [...ms.map(m => m[0].replace(/\s+/g, '')), ...(chain ? [chain.spec] : [])].join(' ');
    for (const m of ms.reverse()) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
  } else if (q) {
    qty = Number(String(q[1]).replace(/,/g, '')); unit = q[2];
    if (times0 > 1 && qty === 1) qty = times0;   // 「1묶음 3,000원 × 10」
    if (pack.length) spec = qs.filter(m => MEASURE.test(m[2])).map(m => m[0].replace(/\s+/g, '')).join(' ');
    for (const m of [...qs].reverse()) if (m === q || (pack.length && MEASURE.test(m[2]))) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
  }
  if (mixed) { qty = mixed.qty; unit = mixed.unit; }
  if (inner) spec = [spec, inner].filter(Boolean).join(' ');
  if (dims) spec = [dims, spec].filter(Boolean).join(' ');
  if (price == null && total == null) {
    const bare = /(?:^|\s)([\d,]{2,})\s*$/.exec(s);
    // 「주문번호 2026110312345」「사업자번호 1234567890」 같은 번호, 「참가 인원 120」 같은 수, 수량인지 금액인지 모르는 작은 수(「색종이 10」)는 금액이 아님
    // (예전에는 번호가 단가가 되어 2조 원짜리 품목이 말없이 들어갔음)
    if (bare && (/^\d{8,}$/.test(bare[1]) || NOT_WON.test(s.slice(0, bare.index)) || (!q && toNumber(bare[1]) < 100))) return null;
    if (bare) { price = money(bare[1]); s = s.slice(0, bare.index); }
  }
  if (all && total == null && amounts && amounts.length === 1) total = amounts[0];
  // 규격 × 수량에 금액 하나(한 개 값·합한 값이라는 말이 없음): 어느 쪽인지 몰라 못 읽은 줄로(예전에는 늘 한 개 값으로 읽어 24,000원이 480,000원이 됐음)
  if (specX && !unitSaid && total == null && perWon == null && amounts && new Set(amounts).size === 1 && qty > 1 && amounts[0] / qty >= CHEAP) return null;
  if (total != null) price = Math.round(total / (qty || 1));
  // 「1,200원 = 12,000원」처럼 단가와 금액이 같이 있으면 단가
  if (amounts && new Set(amounts).size >= 2) {
    const lo = Math.min(...amounts), hi = Math.max(...amounts);
    if (qty > 1 && near(lo * qty, hi)) price = lo;
    // 어느 것이 단가인지 모르는 금액이 둘 이상이면 못 읽은 줄로(예전에는 마지막 금액을 단가로)
    else if (perWon == null) return null;
    else price = perWon;
  }
  // 「강사 시간당 5만원」「다과 1인당 5천원」처럼 수량이 없으면 「~당」의 단위를 단위 칸에(인 → 명). 「~당」 말은 품명에서 뺌(plainItemName)
  const per = new RegExp(`(?:^|\\s|\\()\\s*(?:\\d+\\s*)?(${PER_UNIT})\\s*당`).exec(s);
  if (!unit && per && !chain) unit = per[1] === '인' ? '명' : per[1];
  // 「내가 필요한 책」·「A4 용지 사주세요」 같은 1인칭·구어는 품명에서 뺌, 금액 뒤 「짜리」(「5천원짜리 공책」)도
  // 기호를 먼저 지우고 빈 괄호를 지움(한 번에 하면 「( × )」가 「( )」로 품명에 남았음)
  const name = plainItemName(s.replace(/[=@×*✕]/g, ' ').replace(/(^|\s)[/／](?=\s|$)/g, ' ').replace(/(^|\s)(?:x|X|각|개당|(?:단가|금액|가격)\s*[:：]?|씩|짜리|권(?=\s|$))(?=\s|$)/g, ' ').replace(/\(\s*\)|（\s*）|\[\s*\]/g, ' ').replace(/\s+(?=[)）])/g, '')
    .replace(/(^|\s)[,，;]+(?=\s|$)/g, ' ').replace(/(?:[,:\-–·]+\s*)+$/, '').replace(/\s+/g, ' ').trim()).replace(/(\S)\s+(?:할인|견적|판매|구매|구입)가$/, '$1').replace(/^총\s*(?=(?:배송|택배|운송|배달)비$)/, '');
  if (!name || price == null || !Number.isFinite(price)) return null;
  // 「단가: 3,000원」「수량: 10」처럼 칸 이름만 있는 줄은 품목이 아님(품명이 다른 줄·조각에 있음)
  if (/^(?:수량|단가|금액|가격|규격|단위|품명|품목|판매가)\s*[:：]?$/.test(name)) return null;
  if (!unit && SHIP.test(name)) unit = '건';
  // lone: 수량과 금액 하나만 적은 줄(「A4용지 5박스 115,000원」 — 한 개 값인지 합한 값인지는 적힌 합계로 앎, parseLines byLine)
  const lone = total == null && qty > 1 && !unitSaid && perWon == null && !chain && bareP == null && !(times0 > 0) && (!amounts || amounts.length === 1);
  return { it: { ...emptyItem(), name, spec, unit, qty: String(qty), price: String(price) }, stated: total, ...(lone ? { lone } : {}) };
}

/* 「색종이 10묶음 3,000원, 풀 20개 500원」: 쉼표로 이은 조각 중 숫자가 있는 조각이 둘 이상이고 모두 품명과 금액을 갖춘 품목이면 조각마다 한 품목
   (한 품목으로 읽으면 앞 품목의 수량·단가가 사라져 합계가 틀렸음). 「A4 용지 5박스, 2만원」「간식 2,500원, 420명」처럼 품목 하나를 나눠 쓴 줄과
   숫자 없는 조각(일시·장소·목적)만 붙은 줄은 그대로 한 줄 */
function itemClauses(line) {
  // 「축구공 1개 25,000원 / 농구공 2개 30,000원」: 빗금으로 이은 조각마다 품명과 금액이 있으면 품목마다
  const sl = line.split(/\s+[/／]\s+/);
  if (sl.length >= 2 && !sl.some(p => /^\s*(?:정가|원가|소비자가|시중가|총액)/.test(p)) && sl.every(p => /[가-힣A-Za-z]/.test(p.replace(WON, ' ')) && p.search(WON) >= 0 && parseLine(p))) return sl;
  const nums = clauses(line).filter(hasNumber);
  return nums.length >= 2 && nums.every(p => parseLine(p)) ? nums : [line];
}
/* 합계·소계·세액·할인만 적은 줄(「합계 36,000원」「총 결제금액: 78,000원」「소요예산: 금125,000원(금십이만오천원)」「계 1,140,000원」「합계 36,000원(VAT 포함)」「총액은 3만원 정도」):
   품목으로 읽으면 소요 예산에 합계가 한 번 더 들어갔음. 이름은 core/sheet.js isTotalName(견적서 표와 같은 말)으로 봄.
   합계·총액 → 총액 칸(total), 소계·공급가액·세액 → 버림(품목 금액에 이미 들어 있음, part), 할인·빼는 금액 → 못 읽은 줄(off — AI가 되면 할인 뒤 단가로 다시 읽음) */
const SUM_LINE = /^\s*(?:[-•·*▪◦]\s*|\d+[).]\s*|\(\d+\)\s*|[가-하][.)]\s+|\([가-하]\)\s*|[①-⑳]\s*)?((?:[^\d\n(（]|[(（][^)）\n]*[)）])*?)\s*(?:[:：=]|[-–](?!\d))?\s*((?:일\s*)?금\s*[:：]?\s*)?([-−－](?=\d))?\s*([\d,]+(?:\.\d+)?)\s*(만)?\s*원?\s*(?:정(?!도))?\s*(?:[(（][^)）\n]*[)）])?\s*(?:정도|쯤|가량|내외|이내|입니다|이에요|예요|임)?\s*[.。]?\s*$/;
function sumLine(line) {
  const m = SUM_LINE.exec(line);
  if (!m) return null;
  // 빼는 금액(「배송비 할인 -3,000원」「쿠폰 -2,000원」)은 사는 물품이 아님
  if (m[3]) return { kind: 'off' };
  // 「금 125,000원(금십이만오천원)」만 적은 줄도 합계
  const name = m[2] && !isTotalName(m[1]) && isTotalName(`${m[1]}금`) ? `${m[1]}금` : m[1];
  if (!isTotalName(name) && !(m[2] && !m[1].trim())) return null;
  const k = totalKey(name);
  const kind = /할인|쿠폰|적립|포인트/.test(k) ? 'off'
    : /공급|세액|부가세|부가가치세|VAT|소계/i.test(k) && !/포함|총계|총액|결제|합계금액/.test(k) ? 'part' : 'total';
  return { kind, amount: money(m[4], m[5]) };
}
/* 한 줄 끝에 적은 모두 합한 금액(「A4용지 5박스 20,000원, 배송비 3,000원, 총 103,000원」): 앞의 품목·배송비를 더한 값과 같으면 떼고 앞의 품목들로 읽음.
   예전에는 합계를 수량으로 나눠 단가가 20,600원이 되고 배송비 줄이 사라졌음 */
const END_SUM = new RegExp(`(?:=|(?<![가-힣])${TOT_WORD})\\s*:?\\s*([\\d,]*\\d(?:\\.\\d+)?)\\s*(만)?\\s*원?\\s*[.。]?\\s*$`);
function withSum(line) {
  const m = END_SUM.exec(line);
  if (!m) return null;
  const r = parseLines(line.slice(0, m.index).replace(/[\s,，/]+$/, ''), money(m[1], m[2]));
  return r.items.length >= 2 && !r.missed.length && r.fields.total == null && near(r.items.reduce((n, it) => n + Math.round(toNumber(it.qty) * toNumber(it.price)), 0), money(m[1], m[2])) ? r.items : null;
}
// 붙여 쓴 「100매x20개」: 단위 뒤 x를 곱하기로(예전에는 100매를 못 읽어 품명이 「물티슈 100매x」)
const UNIT_X = new RegExp(`(\\d\\s*(?:${UNITS}))[xX](?=\\s*\\d)`, 'g');
/* 줄마다 적은 금액을 그대로 더해야 적힌 합계가 되면(「A4용지 5박스 115,000원 / 볼펜 3다스 18,000원 / 합계 133,000원」) 그 금액은 한 개 값이 아니라 줄의 합 → 단가 = 금액 ÷ 수량.
   예전에는 5박스 × 115,000원으로 읽었음. 합계가 없으면 지금처럼 한 개 값 */
function byLine(items, lone, said) {
  const amt = it => Math.round((toNumber(it.qty) || 1) * toNumber(it.price)), line = it => (lone.has(it) ? toNumber(it.price) : amt(it));
  if (!lone.size || !(said > 0) || items.reduce((n, it) => n + amt(it), 0) === said || items.reduce((n, it) => n + line(it), 0) !== said) return;
  for (const it of lone) it.price = String(Math.round(toNumber(it.price) / toNumber(it.qty)));
}
export function parseLines(text, saidBy = null) {
  const items = [], missed = [], lone = new Set();
  let said = saidBy, sum = 0, inexact = false;
  for (const raw of String(text || '').split(/\r?\n/)) {
    if (!raw.trim()) continue;
    // 「₩3,000」「￦3,000」은 「3,000원」으로
    // 빈칸은 하나로: 빈칸으로 칸을 맞춘 줄(「색종이          10          3,000」)에서 SUM_LINE이 빈칸 수만큼 되짚어 20칸이면 6초, 30칸이면 화면이 멈췄음
    const whole = koWon(raw.replace(/\s+/g, ' ').replace(/[₩￦]\s*(\d[\d,]*(?:\.\d+)?)/g, '$1원').replace(UNIT_X, '$1 × ')), t = sumLine(whole);
    if (t) { if (t.kind === 'total') said = t.amount; else if (t.kind === 'off') missed.push(raw.trim()); continue; }
    if (FREE_SHIP.test(whole)) continue;
    const many = withSum(whole);
    if (many) { for (const it of many) { items.push(it); sum += Math.round(toNumber(it.qty) * toNumber(it.price)); } continue; }
    for (const line of splitShip(whole)) {
      const b = basisItems(line);
      if (b) { for (const it of b) { if (findPersonal(it.name)) { missed.push(raw.trim()); continue; } items.push(it); sum += Math.round(toNumber(it.qty) * toNumber(it.price)); } continue; }
      const parts = itemClauses(line);
      for (const part of parts) {
        const p = parseLine(part);
        if (!p || findPersonal(p.it.name)) { missed.push((parts.length > 1 ? part : raw).trim()); continue; }
        items.push(p.it);
        if (p.lone) lone.add(p.it);
        const q = toNumber(p.it.qty) || 1, amt = Math.round(q * toNumber(p.it.price));
        if (p.stated != null) { sum += p.stated; if (p.stated !== amt) inexact = true; } else sum += amt;
      }
    }
  }
  // 「총 1만원」을 3개로 나누면 9,999원이 되니 적은 총액을 총액 칸에(확인 목록이 다르다고 알려 줌)
  byLine(items, lone, said);
  const fields = saidBy != null ? {} : said != null ? { total: String(said) } : inexact ? { total: String(sum) } : {};
  return { items, fields, missed };
}

/* 엑셀·한글 표에서 복사한 칸(탭으로 나뉜 글): 머리줄이 있으면 그 열대로, 없으면 칸 모양으로(글 = 품명·규격, 단위, 수 = 수량·단가·금액) */
const UNIT_CELL = new RegExp(`^(${UNITS})$`);
const NUM_CELL = /^[₩￦\\\s]*\d[\d,]*(?:\.\d+)?\s*원?$/;
// 수에 포장 단위가 붙은 칸(「10묶음」「8개」 — 규격 단위 500ml·80g은 규격): 그 칸이 수량, 남은 수 칸은 단가(·금액)
const QTY_UNIT_CELL = new RegExp(`^(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNITS})$`);
const packCell = c => { const m = QTY_UNIT_CELL.exec(c); return m && !MEASURE.test(m[2]) ? m : null; };
function rowItem(cells) {
  const at = cells.findIndex(c => c && !NUM_CELL.test(c) && !UNIT_CELL.test(c) && !packCell(c));
  if (at < 0) return null;
  const rest = cells.slice(at + 1).filter(Boolean);
  const nums = rest.filter(c => NUM_CELL.test(c)).map(toNumber);
  if (!nums.length) return null;
  if (nums.length >= 3 && nums[0] === 0 && nums[2] === 0) return null; // 시키지 않은 줄(「A4용지 | 0 | 20,000 | 0」)
  // 포장 단위 칸을 수량으로 보는 것은 남은 수가 단가 하나일 때(「색종이 | 10묶음 | 3,000」)나 그 수 × 단가가 금액과 대충 맞을 때
  // (「현수막 | 2개 | 45,000 | 90,000」 — 부가세 포함·할인·끝수로 금액이 딱 맞지 않는 「2개 | 45,000 | 99,000」「3세트 | 3,333 | 10,000」도).
  // 「품명 | 규격 | 수량 | 단가」의 규격 칸이 「12자루」「1000개」「1식」이면(「색연필 | 12자루 | 30 | 4,500」) 그 칸은 규격, 수 둘이 수량·단가.
  // 수가 셋 넘게 있으면(「면장갑 | 10켤레 | 3 | 8,000 | 24,000」) 수량 × 단가가 금액과 맞는 쪽으로
  const qc0 = rest.map(packCell).find(Boolean), q0 = qc0 ? toNumber(qc0[1]) : 0;
  const near = (a, b, tol) => Math.abs(a - b) <= Math.max(1, tol * Math.abs(b));
  const packFit = nums.length >= 2 && near(q0 * nums[0], nums[1], 0.2), specFit = nums.length >= 3 && near(nums[0] * nums[1], nums[2], 0.2);
  const qc = qc0 && (nums.length === 1 || (packFit && !(specFit && !near(q0 * nums[0], nums[1], 0))) || (nums.length >= 3 && !specFit)) ? qc0 : null;
  const pack = c => qc && packCell(c);
  const name = cells[at], texts = rest.filter(c => !NUM_CELL.test(c) && !UNIT_CELL.test(c) && !pack(c));
  const unit = rest.find(c => UNIT_CELL.test(c)) || (qc ? qc[2] : '');
  let [qty, price] = qc ? [q0, nums[0]] : nums.length >= 2 ? [nums[0], nums[1]] : [1, nums[0]];
  if (!qc && nums.length >= 2) {
    const cs = rest.filter(c => NUM_CELL.test(c)), isWon = c => /[₩￦\\원]/.test(c);
    // 「정가 | 할인가 | 수량 | 금액」처럼 앞의 두 수를 곱해 금액이 안 나오면 곱이 금액과 맞는 이웃한 두 수로
    if (nums.length >= 4 && !near(qty * price, nums[2], 0.2)) { const i = nums.findIndex((n, k) => k > 0 && k < nums.length - 2 && near(n * nums[k + 1], nums[k + 2], 0)); if (i > 0) { qty = nums[i]; price = nums[i + 1]; } }
    // 단가를 먼저 적은 줄(「색종이 | 3,000원 | 10」「색종이 | 3,000 | 10 | 30,000」): 뒤의 수가 수량
    const a = cs[nums.indexOf(qty)], b = cs[nums.indexOf(price)];
    if ((isWon(a) && !isWon(b)) || (isWon(a) === isWon(b) && qty >= 1000 && qty % 10 === 0 && price < 50)) [qty, price] = [price, qty];
    // 수량도 단가도 천이 넘는 줄(「도서 | 2024 | 12,000 | 3」 출판연도·「정가 | 할인가 | 수량」)은 어느 수가 수량인지 모름 → 못 읽은 줄
    if (qty >= 1000 && price >= 1000 && !(nums.length >= 3 && nums.slice(2).some(n => near(qty * price, n, 0.2)))) return null;
  }
  return { ...emptyItem(), name, spec: texts[0] || '', unit, qty: String(qty > 0 ? qty : 1), price: String(Math.round(price)) };
}
/* 엑셀에서 복사한 칸 안에 줄바꿈·따옴표가 있으면 엑셀이 칸을 "…"로 감쌈(「"A4용지⏎(80g)"⇥5」): 한 칸으로 풂. 예전에는 줄이 갈라져 품명이 「(80g)"」였음 */
const unquote = text => text.replace(/(^|\t|\n)"((?:[^"\t]|"")*)"(?=\t|\r?\n|\r?$)/g, (m, a, v) => a + v.replace(/""/g, '"').replace(/\s+/g, ' ').trim());
/* 이미 품목이 있는 품의에 더할 때: 표·글에 적힌 합계는 새로 읽은 것만의 합계라 있던 품목의 금액을 더해 견줌 */
export function fieldsToAdd(form, fields) {
  const have = (form.items || []).reduce((n, it) => n + (emptyRow(it) ? 0 : Math.round((toNumber(it.qty) || 1) * toNumber(it.price))), 0);
  return have && fields && !blank(fields.total) ? { ...fields, total: String(have + toNumber(fields.total)) } : fields;
}
export function tableItems(text) {
  const rows = String(text || '').split(/\r?\n/).filter(l => l.trim()).map(l => l.split('\t').map(c => c.trim()));
  const off = [], head = findItems(rows, off);
  if (head.length) return { items: splitBasis(head.map(it => ({ ...emptyItem(), name: it.name, spec: it.spec || '', unit: it.unit || '', qty: String(it.qty), price: String(it.price), basis: it.basis }))), fields: off.said ? { total: String(off.said) } : {}, missed: [...off] };
  const items = [], missed = [], lone = new Set();
  let said = 0;
  for (const cells of rows) {
    said = saidOf(cells) || said;
    // 수량·금액이 빼는 수인 줄(반품·할인)은 품목이 아니라 못 읽은 줄로
    const it = cells.some(minusCell) ? null : rowItem(cells);
    if (it && (TOTAL.test(sumText(it.name).trim()) || isTotalName(it.name))) continue;
    // 금액이 없는 줄(계획서 본문·날짜·제목·머리줄)은 품목을 못 읽은 줄로 세지 않음 — 계획서를 넣으면 「못 읽은 줄 44개」가 떴음
    if (it) {
      items.push(it);
      if (toNumber(it.qty) > 1 && cells.slice(cells.indexOf(it.name) + 1).filter(c => NUM_CELL.test(c)).length === 1) lone.add(it);
    } else if (cells.some(c => /\d\s*원|\d,\d{3}/.test(c))) missed.push(cells.filter(Boolean).join(' '));
  }
  byLine(items, lone, said);
  const sum = items.reduce((n, it) => n + Math.round(toNumber(it.qty) * toNumber(it.price)), 0);
  return { items: splitBasis(items), fields: items.length && said && said !== sum ? { total: String(said) } : {}, missed };
}

export function intakePrompt(kind, text = '') {
  return ['[품의 넣기]',
    kind === 'image' ? '첨부한 이미지는 학교에서 물품을 사려고 찍은 장바구니·견적서·주문서 화면입니다.' : '아래 글은 선생님이 품의(물품 구입)를 쓰려고 대충 적은 메모입니다.',
    '사려는 물품을 줄마다 뽑습니다.',
    '- name: 상품 이름만 짧게(「내가 필요한」「제가 쓸」「사 주세요」 같은 1인칭·구어는 빼기), spec: 옵션·규격, unit: 수량 단위(개·박스·세트 등), qty: 수량(숫자), price: 1개를 실제로 결제하는 단가(할인 뒤, 숫자·쉼표 없이)',
    '- vendor: 판매처(쇼핑몰·업체 이름). 모르면 빈 글.',
    '- 배송비는 품목에 넣지 말고 shipping에 판매처별로 넣습니다(무료면 0).',
    '- 합계·소계·부가세·공급가액·할인 줄, 반품·환불처럼 빼는(음수) 줄은 품목이 아닙니다.',
    '- 「물티슈 100매 x 20개 24,000원」처럼 규격과 포장 수를 곱으로 적고 금액이 하나인데 1개 값인지 전체 값인지 모르면 전체 값으로 봅니다(qty 1, spec에 「100매 x 20개」).',
    '- fields: 글에 있을 때만 related(관련)·project(사업명)·purpose(목적)·target(대상)·date(일시)·place(장소)·budget(예산 과목). 없으면 빼고, 지어내지 않습니다.',
    '- 계획서 예산 표의 산출 근거(「인화지 37,000원*8개=296,000원 전시 용품 11,000원*31학급=341,000원」)는 그 안의 품목마다 한 줄씩(name은 그 품목, unit은 「개·학급·식」, qty·price는 숫자). 표의 「항목」 이름(행사·활동 이름)은 품명으로 쓰지 않습니다.',
    '- related(관련): 넣은 것이 계획서·공문이면 그 문서 제목을 그대로(예: 2026학년도 학교폭력 예방 캠페인 운영 계획). purpose(목적)는 계획서면 그 「목적」 항목의 내용을 짧게 쓰고, 계획서 제목을 옮기지 않습니다.',
    '- 주문자·받는 사람 이름, 주소, 전화번호, 이메일, 결제 수단, 주민번호·계좌번호는 절대 쓰지 않습니다.',
    ...(kind === 'text' ? ['', '[메모]', String(text).slice(0, 8000)] : []),
    '', '[출력] JSON 하나만 출력합니다.',
    '{"items":[{"name":"…","spec":"","unit":"개","qty":1,"price":0,"vendor":""}],"shipping":[{"vendor":"","fee":0}],"fields":{"purpose":"…"}}'].join('\n');
}

const FIELDS = ['related', 'project', 'purpose', 'target', 'date', 'place', 'budget'];
const TOTAL = /^(합\s*계|소\s*계|부\s*가\s*세|공급\s*가|할인|총\s*(결제|금액))/;

/* 넣은 글이 계획서면 → { related(계획서 제목), purpose(「목적」 항목의 첫 내용) }, 아니면 {}.
   품의 사유 첫 문장이 계획서 제목을 그대로 따라 쓰지 않게: 제목은 「1. 관련:」 줄로, 계획서의 목적은 목적 칸으로(초안 AI가 첫 문장에 씀).
   제목: 앞 네 줄 안에서 「… 계획(서)(안)」으로 끝나는 짧은 줄(금액·수량이 든 줄은 아님 — 「수업 계획에 쓸 색종이 3000원」) */
const PLAN_TITLE = /계획\s*서?\s*(?:\(\s*안\s*\))?$/;
// (「3.1절의 의의」「4.19 혁명」의 앞 수는 번호가 아님)
const HEAD_NO = /^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.?|\d+\s*[.)](?!\d{1,2}(?:[\s.(]|절|운동|혁명|민주|전쟁|광복))|\(\d+\)|[가-하]\s*[.)]|\([가-하]\)|[○●◦▪■□◆◇※·•\-–*])\s*/;
const PURPOSE = /^목\s*적\s*(?:[:：]\s*(.*))?$/;
const tidyLine = s => String(s || '').replace(HEAD_NO, '').replace(/[.。]\s*$/, '').trim().slice(0, 120);
export function planHead(text) {
  const lines = String(text || '').split(/\r?\n/).map(l => l.replace(/\s*\|\s*/g, ' ').trim()).filter(Boolean);
  const ti = lines.slice(0, 4).findIndex(l => l.length <= 60 && PLAN_TITLE.test(l.replace(/^[<「『【\[]+|[>」』】\]]+$/g, '').trim()) && !/\d\s*(?:원|개)/.test(l));
  if (ti < 0) return {};
  const out = { related: lines[ti].replace(/^[<「『【\[]+|[>」』】\]]+$/g, '').trim() };
  for (let i = ti + 1; i < lines.length; i++) {
    const m = PURPOSE.exec(lines[i].replace(HEAD_NO, ''));
    if (!m) continue;
    // 「1. 목적: …」 한 줄, 아니면 바로 다음 줄(「가. …」「- …」) — 다음 줄이 다른 큰 항목(「2. 일시: …」)이면 목적 없음
    const body = m[1] && m[1].trim() ? m[1] : (lines[i + 1] && !/^(?:[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]+\.?|\d+\s*[.)](?!\d{1,2}(?:[\s.(]|절|운동|혁명|민주|전쟁|광복)))\s*\S/.test(lines[i + 1]) ? lines[i + 1] : '');
    if (tidyLine(body)) out.purpose = tidyLine(body);
    break;
  }
  return out;
}
const str = (v, n = 200) => String(v == null ? '' : v).trim().slice(0, n);
const listOf = (v, k) => (v && Array.isArray(v[k]) ? v[k] : []);

/* AI 답 다듬기: 모양 틀린 것·개인정보 모양은 버리고, 칸은 6개만. 전화번호·이메일이 든 글도 버리고 수(dropped)를 셈.
   캡처(kind 'image')의 장소는 받는 곳 주소일 수 있어 받지 않음 */
export function normIntake(v, kind = 'text') {
  let dropped = 0;
  const off = []; // 빼는 줄(수량·금액이 음수 — 반품): 예전에는 더하기로 들어갔음
  const bad = t => findPersonal(t) || hasContact(t);
  const items = [];
  // AI가 계획서 표를 「항목 = 품명, 산출 근거 = 규격」으로 읽어 와도 산출 근거 안의 품목들로(splitBasis)
  for (const x of splitBasis(listOf(v, 'items').filter(x => x && typeof x === 'object').map(x => ({ ...x, name: str(x.name, 120), spec: String(x.spec == null ? '' : x.spec) })))) {
    if (!(x && typeof x === 'object') || blank(x.name) || TOTAL.test(sumText(str(x.name)).trim()) || isTotalName(x.name)) continue;
    // AI가 수량을 「10개」, 금액을 「1만원」처럼 줘도(예전에는 수량 1·단가 0원으로 들어갔음)
    const qc = qtyCell(x.qty), qn = qc ? qc[0] : toNumber(x.qty);
    const it = { name: plainItemName(str(x.name, 120)), spec: str(x.spec, 80), unit: str(x.unit, 10) || (qc ? qc[1] : ''), qty: String(qn > 0 ? qn : 1), price: String(Math.max(0, Math.round(wonText(x.price) || toNumber(x.price)))), vendor: str(x.vendor, 40) };
    if (qn < 0 || toNumber(x.price) < 0) { off.push(it.name); continue; }
    if (bad(it.name) || ['spec', 'unit', 'vendor'].some(k => findPersonal(it[k]))) { dropped++; continue; }
    for (const k of ['spec', 'unit', 'vendor']) if (hasContact(it[k])) { it[k] = ''; dropped++; }
    items.push(it);
  }
  const shipping = listOf(v, 'shipping').filter(x => x && typeof x === 'object').map(x => ({ vendor: hasContact(x.vendor) ? '' : str(x.vendor, 40), fee: Math.max(0, Math.round(wonText(x.fee) || toNumber(x.fee))) }));
  // AI가 배송비를 품목(items)에도 넣고 배송비(shipping)에도 넣으면 두 번 더해졌음: 같은 판매처(한쪽이 비어도)·같은 금액인 배송비 품목은 뺌(배송비 줄 하나만)
  for (const s of shipping) {
    if (!(s.fee > 0)) continue;
    const i = items.findIndex(it => SHIP.test(it.name.replace(/\s/g, '')) && Math.round(toNumber(it.qty) * toNumber(it.price)) === s.fee
      && (!(it.vendor || it.spec) || !s.vendor || (it.vendor || it.spec) === s.vendor));
    if (i >= 0) items.splice(i, 1);
  }
  const fields = {};
  const f = v && v.fields && typeof v.fields === 'object' ? v.fields : {};
  for (const k of FIELDS) {
    const t = str(f[k]);
    if (!t || (k === 'place' && kind === 'image')) continue;
    if (bad(t)) { dropped++; continue; }
    fields[k] = k === 'project' || k === 'purpose' ? plainOfficial(t) : t;
  }
  return { items, shipping, fields, ...(dropped ? { dropped } : {}), ...(off.length ? { off } : {}) };
}

/* 배송비 → 품목 줄(0원·무료는 빼고) */
export const shippingItems = shipping => (shipping || []).filter(s => s && toNumber(s.fee) > 0)
  .map(s => ({ ...emptyItem(), name: '배송비', spec: str(s.vendor, 40), unit: '건', qty: '1', price: String(Math.round(toNumber(s.fee))), vendor: str(s.vendor, 40) }));

/* 빈 칸만 채움 (선생님이 쓴 칸은 그대로). 총액은 줄글의 합계 줄에서만 옴 */
export function fillEmpty(form, fields) {
  const out = { ...form };
  for (const k of [...FIELDS, 'total']) if (fields && !blank(fields[k]) && blank(out[k])) out[k] = fields[k];
  return out;
}
/* [바꾸기]: 예전 품의의 글 칸(관련·사업명·목적·일시·대상·장소·예산 과목·총액·메모)과 「AI가 채움」 표시는 지우고 새로 읽은 칸만 넣음.
   종류·부가세·소득 구분·붙임 같은 설정은 그대로(품목은 mergeItems 'replace') */
const CONTENT = [...FIELDS, 'total', 'memo'];
export function replaceForm(form, fields) {
  const out = { ...form, budgetUnknown: false, guessed: [] };
  for (const k of CONTENT) out[k] = '';
  return fillEmpty(out, fields);
}

const emptyRow = x => !x || ['name', 'spec', 'qty', 'price'].every(k => blank(x[k]));
export function mergeItems(items, add, how) {
  if (how === 'replace') return add.length ? add.slice() : [emptyItem()];
  const out = (items || []).slice();
  for (const it of add) { const i = out.findIndex(emptyRow); if (i >= 0) out[i] = it; else out.push(it); }
  return out;
}

const vendorOf = it => str(it.vendor) || (str(it.name) === '배송비' ? str(it.spec) : '');
export function vendorsOf(items) {
  const out = [];
  for (const it of items || []) { const v = vendorOf(it); if (v && !out.includes(v)) out.push(v); }
  return out;
}
/* 구입처별로 품의 나누기: 첫 구입처(와 구입처 없는 품목)가 [0] */
export function splitByVendor(form) {
  const vs = vendorsOf(form.items);
  if (vs.length < 2) return [form];
  // 총액은 나누기 전 견적 전체의 합계라 비움(그대로 두면 나눈 품의마다 「총액이 달라요」)
  return vs.map((v, i) => ({ ...form, total: '', items: form.items.filter(it => (vendorOf(it) || (i === 0 ? v : '')) === v && !emptyRow(it)) }));
}

/* AI로 보내는 글의 사람 이름(줄을 넘지 않음 — 「… 학생\n한라봉 2박스」의 품목은 아님): 「김철수 강사」「이영희 선생님」 → 「○○○ 강사」, 「강사 김철수」「외부강사: 박하늘」 → 「강사 ○○○」.
   이름 모양(흔한 성 + 세 글자, 두 글자 성 + 두 글자)만 가림 — 「담임교사」「체육 강사님」은 그대로 */
const ROLE_AFTER = /(^|[^가-힣])([가-힣]{3,4})([ \t]*)(강사님|강사|선생님|선생|교수님|교수|교사|님|씨)(?=[^가-힣]|$|께|이|가|은|는|을|를|의|과|와)/g;
const ROLE_BEFORE = /(강사님?|선생님|교수님?|교사)([ \t]*[:：][ \t]*|[ \t]+)([가-힣]{3,4})(?![가-힣])/g;
/* 학생·보호자 이름도: 「김하늘 학생」「한가람 학생의」「이바다 어머니」「학생 이바다」 → ○○○ (학생 이름은 AI로 보내지 않음).
   「성실한·신청한 학생」 같은 꾸미는 말, 「학생 인솔비」 같은 「~비·~회·~생」 낱말은 이름이 아님(core/privacy.js의 홀로 쓴 이름 규칙과 같게) */
const KIN_AFTER = /(^|[^가-힣○])([가-힣]{2,4})([ \t]*)(학생|학부모|어머니|어머님|아버지|아버님|부모님|보호자)(?=$|[^가-힣]|[은는이가을를과와의에도께랑만한님])/g;
const KIN_BEFORE = /((?:학생|학부모|보호자)(?:[ \t]*[:：][ \t]*|[ \t]+))([가-힣]{3,4})(?![가-힣])/g;
const NOT_NAME_END = /[도감력화회권별제법실부생들표단방작비장품물집책판함증점식터반란이가는을를의에만와과로한할된던운간친른막움님기상왕년자]$/;
// 성씨 글자로 시작하지만 이름이 아닌 낱말(「유치원 학부모」「학생 한마당」「이번주 학생」 — 「~원」은 김지원 같은 이름이 있어 끝 글자로 거르지 않음)
const KIN_WORD = new Set(['유치원', '한마당', '인원수', '문화원', '이번주', '이번달', '지난주', '지난달', '정원외', '장학금', '마스크', '안전모', '전학년', '한학기', '기숙사', '도서관']);
// 두 글자는 「김솔 학생」처럼 이름 뒤에서만, 흔한 낱말(전체·우수·장애·전학 학생 …)은 빼고
const KIN_TWO = new Set(['장애', '전학', '임원', '도움', '소수', '육상', '진급', '우수', '신입', '모범', '유학', '지각', '조퇴', '정원', '구매', '해당', '대상', '참가', '희망', '일반', '수상', '입상', '선수', '부진', '결석', '탈북', '귀국', '다문', '저소', '위기', '관심', '상담', '교내', '교외', '기숙', '통학', '도보', '급식', '방학', '학년', '학급', '체험', '참여', '모집', '선착', '신청', '지역', '마을', '인근', '근처', '소속', '재학', '졸업', '입학', '예비', '성인', '학부', '한반']);
const kinName = n => !KIN_WORD.has(n) && (n.length === 2 ? staffName(n) && !KIN_TWO.has(n) : nameCell(n) && !NOT_NAME_END.test(n));
/* 쇼핑몰 주문서·장바구니를 복사하면 딸려 오는 「주문자 남다율」「수령인: 박솔빛」「받는 분 탁보결」「신청자: 탁보결」「구매 요청: 탁보결」:
   이 머리 말 뒤의 이름 모양 낱말 하나도 가림(흔한 이름 목록에 없는 이름도 — 예전에는 그대로 AI로 갔음). 두 글자(「주문자 정보」)는 쌍점 뒤만 */
const ORDER_HEAD = /(^|[^가-힣])((?:주문|구매|구입|신청|요청)(?:자|인)|주문하신[ \t]*분|수령(?:인|자)|받(?:는|으시는|으실)[ \t]*(?:사람|분)|보내(?:는|시는)[ \t]*(?:사람|분)|(?:구입|구매)[ \t]*요청(?:자|인)?)((?:[ \t]*(?:명|성명|이름))?)([ \t]*[:：][ \t]*|[ \t]+)([가-힣]{2,4}?)(?=(?:님|씨)?(?![가-힣]))/g;
// 쌍점 없이 띄어 쓴 꼴은 품목 줄(「신청자 안내문 10장 500원」)이 아닐 때만, 「~문·~란」 같은 낱말 끝은 아님.
// 쌍점 뒤라도 곳·무리·부서 끝말(「수령인: 도서실」「신청자: 전교생」「신청자: 전학년」「수령인: 지원청」「신청자: 연구부」)은 이름이 아님 — 흔한 이름(김은실)은 이름
const ORDER_NOT = new Set(['정보', '이름', '성명', '주소', '연락처', '전화', '확인', '명단', '전원', '배송', '수령']);
const ORDER_PLACE = /[실생년청반부]$/;
const orderName = (n, colon, rest) => !ORDER_NOT.has(n) && (n.length === 2 ? colon && staffName(n)
  : nameCell(n) && (colon ? !ORDER_PLACE.test(n) || GIVEN.has(n.slice(1)) : (!NOT_NAME_END.test(n) && !/문$/.test(n) && !new RegExp(`${QTY.source}|\\d\\s*(?:만\\s*)?원`).test(rest))));
export const maskNames = t => String(t || '')
  .replace(ORDER_HEAD, (m, pre, head, suf, sp, n, at, all) => (orderName(n, /[:：]/.test(sp), all.slice(at + m.length).split('\n')[0]) ? `${pre}${head}${suf}${sp}${MASK}` : m))
  .replace(ROLE_AFTER, (m, pre, n, sp, role) => (nameCell(n) ? `${pre}${MASK}${sp || ' '}${role}` : m))
  .replace(ROLE_BEFORE, (m, role, sp, n) => (nameCell(n) ? `${role}${sp}${MASK}` : m))
  .replace(KIN_AFTER, (m, pre, n, sp, who) => (kinName(n) ? `${pre}${MASK}${sp || ' '}${who}` : m))
  .replace(KIN_BEFORE, (m, pre, n) => (kinName(n) ? `${pre}${MASK}` : m));
/* AI로 가는 품의 글: maskNames(직함·학생 옆 이름) 다음 core/redact.js 가리개(쉼표·가운뎃점으로 이은 이름, 「수상자: …」 목록, 맡은 일 말 앞 이름, 명단 줄 빼기)를 한 번 더.
   자리 표시는 ○○○로(답을 되돌리지 않음). 가리개가 보내지 않는 줄이라도 수량·금액이 있는 품목 줄(「이순신 장영실 정약용 위인전 3권 36,000원」
   「상품번호 1234-5678-9012 색연필 10개」)은 빼지 않고 그 줄의 이름 모양 낱말·긴 번호만 ○○○ — AI 답이 규칙으로 읽은 품목을 통째로 대신해서, 줄을 빼면 그 품목이 조용히 사라졌음.
   주민번호·계좌 말(계좌·예금주)·연락처가 있는 줄은 그대로 뺌.
   물건 머리 줄(「내용: 6학년 1반 김민준 이서연 박지훈 체험학습비 45,000원」「품목: 남다율 탁보결 한가람 상장 …」)의 이름은 「쌤」 채팅 규칙(chat-names maskPersons —
   흔한 이름 목록·빈칸으로 이은 이름)으로 한 번 더 가림. 물건 머리 줄의 이름 모양 낱말을 모두(peopleNames weak) 가리면 품목 이름(현수막·마이크·안전모·도화지·지점토)이
   ○○○이 되고, 가린 뒤 명단 줄로 다시 빼면(stripNames) 「지우개, 우드락, 고무판 …」 품목 줄이 통째로 사라졌음(초안·검토 AI의 「- 품목:」 줄도) */
const LONG_NO = /(?<![\d-])\d{2,6}(?:-\d{2,8}){2,3}(?![\d-])/g;
const ITEM_LINE = new RegExp(`${QTY.source}|\\d\\s*(?:만\\s*)?원`);
export const maskForAI = t => {
  const ls = maskNames(t).split('\n'), rd = makeRedactor(), out = rd.lines(ls);
  return out.map((x, k) => {
    if (x) return x.text;
    const l = ls[k];
    if (RRN_RE.test(l) || /계좌|예금주/.test(l) || hasContact(l) || !ITEM_LINE.test(l)) return null;
    const weak = [], ns = [...new Set([...peopleNames(l, { weak }), ...rd.names])].filter(n => /^[가-힣]{2,4}$/.test(n)).sort((a, b) => b.length - a.length);
    let v = maskPersons(ns.reduce((v, n) => v.split(n).join(MASK), l.replace(LONG_NO, m => (m.replace(/\D/g, '').length >= 10 ? MASK : m)))).text;
    // 물건 머리 줄의 이름 모양 낱말(weak)은 가린 이름과 빈칸·쉼표로 바로 이어질 때만(「품목: 김하늘 이바다 박솔빛 상장」의 박솔빛 — 「현수막 1개, 마이크 2개」는 아님)
    for (let k = 0; k < weak.length; k++) {
      const w = weak.find(x => new RegExp(`(?<=${MASK}[ \\t,，·、]+)${x}(?![가-힣])|(?<![가-힣])${x}(?=[ \\t,，·、]+${MASK})`).test(v));
      if (!w) break;
      v = v.replace(new RegExp(`(?<=${MASK}[ \\t,，·、]+)${w}(?![가-힣])|(?<![가-힣])${w}(?=[ \\t,，·、]+${MASK})`, 'g'), MASK);
    }
    return v;
  }).filter(x => x != null).join('\n').replace(/〔이름\d+〕|\{\{\d+\}\}/g, MASK);
};

/* 넣기: { text } | { file } → { items(배송비 줄 포함), fields, by: 'rule'|'table'|'ai', missed, vatOut(「부가세 별도」라고 적힌 견적) }
   noAI: 강사 수당 품의 — 글은 앱 규칙으로만 읽고, 그림·글 없는 PDF는 읽지 않음(강사 이름이 AI로 가지 않게) */
const IMAGE = /\.(png|jpe?g|webp|gif|bmp)$/i;
async function aiRead(kind, { images, text } = {}) {
  const v = await ai.generateJSON(intakePrompt(kind, text), { images, task: 'purchase', valid: x => normIntake(x, kind).items.length > 0 });
  const r = normIntake(v, kind);
  return { items: [...r.items, ...shippingItems(r.shipping)], fields: r.fields, by: 'ai', missed: r.off || [], dropped: r.dropped || 0 };
}
/* 세로줄(「색종이 | 10 | 3,000」)이나 넓은 빈칸으로 칸을 맞춘 표(채팅·문서·메모장에서 옮긴 표)를 탭으로. 예전에는 줄글로 읽어 수량 1·품명 「색종이 | 10 |」.
   수가 있는 줄이 모두 그런 꼴일 때만(줄글이 섞이면 줄글 규칙으로) */
const PIPE_SEP = /^[\s|:-]*\|[\s|:-]*$/;
function columned(text) {
  const lines = text.split('\n').filter(l => l.trim() && !PIPE_SEP.test(l)), nums = lines.filter(l => /\d/.test(l));
  for (const [gap, edge] of [[/ *\| */g, /^ *\||\| *$/g], [/ {3,}/g, /^ +| +$/g]]) {
    const n = nums.map(l => (l.replace(edge, '').match(gap) || []).length);
    if (n.some(x => x >= 2) && n.every(x => x >= 1)) return lines.map(l => l.replace(edge, '').replace(gap, '\t')).join('\n');
  }
  return text;
}
export async function readIntake({ text, file, noAI = false } = {}) {
  if (file) {
    // 글 파일은 줄글로(탭으로 나뉜 표면 표로)
    if (/\.txt$/i.test(String(file.name || ''))) return readIntake({ text: await readText(file), noAI });
    const isImage = IMAGE.test(String(file.name || '')) || /^image\//.test(String(file.type || ''));
    if (isImage) {
      if (noAI) throw { code: 'NO_AI_LECTURER' };
      if (!ai.ready()) throw { code: 'NO_AI' };
      return aiRead('image', { images: await window.SSAM.files.toImages(file) });
    }
    const q = await readQuote(file, { aiRead: images => { if (noAI) throw { code: 'NO_AI_LECTURER' }; return aiRead('image', { images }); } });
    if (q.by === 'ai' && q.fields) return q;
    // 품명·단가 머리줄이 없는(「물품·가격」처럼 다른 이름인) 엑셀·CSV 표, 한글 파일의 표(칸은 「 | 」)·줄글 목록: 칸 모양·줄글 규칙으로 읽음.
    // 견적서가 아닌 파일(명단 등)을 잘못 넣어도 이름이 가지 않게 AI로는 보내지 않음
    if (q.tables) {
      let r = null;
      for (const rows of q.tables) {
        const x = await readIntake({ text: rows.map(l => l.map(c => String(c == null ? '' : c).replace(/\s+/g, ' ')).join('\t').replace(/\t+$/, '')).join('\n').trim(), noAI: true });
        if (x.items.length) return x;
        r = r || x;
      }
      return r;
    }
    if (!q.items.length && /\.(?:hwpx?|docx)$/i.test(String(file.name || ''))) return readIntake({ text: (await readText(file, { grid: true })).replace(/[ \t]*\|[ \t]*/g, '\t'), noAI: true });
    // 한글·PDF 계획서를 넣으면 표의 품목과 함께 계획서 제목(관련)·목적(planHead)
    const head = /\.(hwpx?|docx|pdf)$/i.test(String(file.name || '')) ? await readText(file).then(planHead, () => ({})) : {};
    return { items: splitBasis(q.items.map(it => ({ ...emptyItem(), name: it.name, spec: it.spec || '', unit: it.unit || '', qty: String(it.qty), price: String(it.price), vendor: it.vendor || '', basis: it.basis }))), fields: { ...(q.fields || {}), ...head }, by: q.by, missed: q.missed || [], ...(q.vatOut ? { vatOut: true } : {}) };
  }
  // 주민번호·계좌 모양이 있는 줄은 읽지 않고(AI로도 보내지 않음) 수만 알려 줌
  const lines = (String(text || '').includes('\t') ? unquote(String(text)) : String(text || '')).split(/\r?\n/);
  const personal = lines.filter(l => findPersonal(l)).length;
  const safe = lines.filter(l => !findPersonal(l)).join('\n');
  // 계획서 글이면 제목(관련)·목적은 글에 적힌 그대로(AI가 읽은 칸보다 앞섬 — AI는 제목을 목적에 옮기곤 함)
  const head = planHead(safe), withHead = r => ({ ...r, fields: { ...(r.fields || {}), ...head }, ...(r.items.length && vatApart(safe) ? { vatOut: true } : {}) });
  const tabbed = safe.includes('\t') ? safe : columned(safe);
  if (tabbed.includes('\t')) {
    const t = tableItems(tabbed);
    if (t.items.length) return withHead({ ...t, by: 'table', personal });
  }
  const r = parseLines(safe);
  if (r.missed.length && !noAI && ai.ready()) {
    // 전화번호·이메일은 그 자리만 가려 보냄(업체 담당·문의 줄의 다른 글은 남김 — 초안 AI와 같게 연락처는 보내지 않음)
    try { return withHead({ ...(await aiRead('text', { text: maskContacts(maskForAI(safe)) })), personal }); }
    catch (e) { if (!r.items.length) throw e; }
  }
  return withHead({ ...r, by: 'rule', personal });
}
