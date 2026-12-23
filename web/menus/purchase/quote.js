/* 견적서 읽기: 엑셀·CSV·한글·글은 표에서 품목을 찾고(AI 없음), 사진·글 없는 PDF는 AI가 읽음 → { items, by: 'table'|'ai', missed(표의 할인·반품 줄), fields(표에 적힌 합계가 품목 합과 다를 때 { total }), tables(품목을 못 찾은 엑셀의 시트들), vatOut(「부가세 별도」라고 적힌 견적서) }
   items: [{ name, spec, qty, price }] (수는 숫자). 합계·소계·총계·계·총액·부가세·공급가액 줄은 뺌(core/sheet.js isTotalName) */
import { readTable, readSheets, findItems, isTotalName, sumText, SUM_WORD, QTY_CELL, vatApart } from '../../core/sheet.js';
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

const tablesOf = async (name, u8) => (/\.xlsx$/i.test(name) ? (await readSheets(u8)).map(s => s.rows) : [await readTable(name, u8)]);

/* aiRead(images): 사진·글 없는 PDF를 다른 프롬프트로 읽고 싶을 때(아무거나 넣기) */
export async function readQuote(file, { aiRead } = {}) {
  const name = String(file.name || '');
  const missed = [];
  const said = text => ({ ...(missed.said ? { fields: { total: String(missed.said) } } : {}), ...(vatApart(text) ? { vatOut: true } : {}) });
  if (/\.(xlsx|csv)$/i.test(name)) {
    // 표지 시트가 앞에 있는 견적서: 첫 시트에 품목이 없으면 다음 시트
    const tables = await tablesOf(name, new Uint8Array(await file.arrayBuffer()));
    for (const rows of tables) {
      missed.length = 0; delete missed.said;
      const items = fromRows(rows, missed);
      if (items.length) return { items, by: 'table', missed, ...said(rows.map(r => (r || []).join('\t')).join('\n')) };
    }
    return { items: [], by: 'table', missed: [], tables };
  }
  if (/\.(hwpx?|docx|txt|pdf)$/i.test(name)) {
    let text = '';
    // 한글 표는 합친 칸 자리를 지켜 읽음(「구분」 칸을 세로로 합친 표의 둘째 줄부터 칸이 하나씩 밀려 「5」가 품명, 단가가 수량이 됐음)
    try { text = await readText(file, { grid: true }); } catch (e) { if (!(e && e.code === 'PDF_NO_TEXT')) throw e; }
    const items = fromRows(rowsOf(text), missed);
    if (items.length || !/\.pdf$/i.test(name)) return { items, by: 'table', missed, ...said(text) };
  }
  // 사진·글 없는 PDF: AI가 읽음 (키가 없으면 NO_AI)
  if (!ai.ready()) throw { code: 'NO_AI' };
  const images = await window.SSAM.files.toImages(file);
  if (aiRead) return aiRead(images);
  const v = await ai.generateJSON(quotePrompt(), { images, task: 'purchase', valid: x => normQuoteItems(x).length > 0 });
  return { items: normQuoteItems(v), by: 'ai' };
}
