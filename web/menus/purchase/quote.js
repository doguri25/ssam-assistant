/* 견적서 읽기: 엑셀·CSV·한글·글은 표에서 품목을 찾고(AI 없음), 사진·글 없는 PDF는 AI가 읽음 → { items, by: 'table'|'ai', missed(표의 할인·반품 줄) }
   items: [{ name, spec, qty, price }] (수는 숫자). 합계·소계·총계·계·총액·부가세·공급가액 줄은 뺌(core/sheet.js isTotalName) */
import { readTable, findItems, isTotalName, sumText, SUM_WORD, QTY_CELL } from '../../core/sheet.js';
import { toWon } from './budget-model.js';
import { readText } from '../../core/files.js';
import * as ai from '../../core/ai.js';

const num = v => { const n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? n : 0; };
/* AI가 숫자 대신 준 글: 수량 「10개」「3 EA」 → [수, 단위], 금액 「1만원」「1만 5천원」「3천원」 → 원 */
export const qtyCell = v => { const m = QTY_CELL.exec(String(v == null ? '' : v)); return m ? [Number(m[1].replace(/,/g, '')), m[2]] : null; };
export const wonText = v => (typeof v === 'string' && /[만천]/.test(v) ? toWon(v) : 0);

export function quotePrompt() {
  return ['[견적서 읽기]', '첨부한 이미지는 견적서입니다. 품목 표에서 품명·규격·수량·단가를 줄마다 뽑습니다.',
    '- 합계·소계·부가세·공급가액 줄은 빼고, 모르는 칸은 빈 글.', '- 수량·단가는 숫자(쉼표 없이).', '',
    '[출력] JSON 하나만: {"items":[{"name":"…","spec":"…","qty":1,"price":0}]}'].join('\n');
}
export function normQuoteItems(v) {
  const list = Array.isArray(v) ? v : v && Array.isArray(v.items) ? v.items : [];
  return list.filter(x => x && String(x.name || '').trim() && !SUM_WORD.test(sumText(x.name)) && !isTotalName(x.name))
    .map(x => ({ x, unit: String(x.unit || '').trim() || (qtyCell(x.qty) || [])[1] || '' }))
    .map(({ x, unit }) => ({ name: String(x.name).trim(), spec: String(x.spec || '').trim(), ...(unit ? { unit: unit.slice(0, 10) } : {}), qty: num(x.qty) || 1, price: wonText(x.price) || num(x.price), ...(typeof x.basis === 'string' && x.basis.trim() ? { basis: x.basis.trim() } : {}) }));
}
const fromRows = (rows, off) => normQuoteItems(findItems(rows, off));
const rowsOf = text => String(text || '').split('\n').map(l => l.split(/\t|\s*\|\s*/));

/* aiRead(images): 사진·글 없는 PDF를 다른 프롬프트로 읽고 싶을 때(아무거나 넣기) */
export async function readQuote(file, { aiRead } = {}) {
  const name = String(file.name || '');
  const missed = [];
  if (/\.(xlsx|csv)$/i.test(name)) return { items: fromRows(await readTable(name, new Uint8Array(await file.arrayBuffer())), missed), by: 'table', missed };
  if (/\.(hwpx?|txt|pdf)$/i.test(name)) {
    let text = '';
    try { text = await readText(file); } catch (e) { if (!(e && e.code === 'PDF_NO_TEXT')) throw e; }
    const items = fromRows(rowsOf(text), missed);
    if (items.length || !/\.pdf$/i.test(name)) return { items, by: 'table', missed };
  }
  // 사진·글 없는 PDF: AI가 읽음 (키가 없으면 NO_AI)
  if (!ai.ready()) throw { code: 'NO_AI' };
  const images = await window.SSAM.files.toImages(file);
  if (aiRead) return aiRead(images);
  const v = await ai.generateJSON(quotePrompt(), { images, task: 'purchase', valid: x => normQuoteItems(x).length > 0 });
  return { items: normQuoteItems(v), by: 'ai' };
}
