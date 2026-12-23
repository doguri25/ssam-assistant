/* 문서 글 읽기: 한글(.hwp·.hwpx)·PDF(글자 층)·워드(.docx)·엑셀(.xlsx)·CSV·글(.txt) → 글.
   한글·PDF는 기존 평가 메뉴의 파서(window.SSAM.files)를 씀. 실패하면 { code }를 던짐 */
import { readTable, decodeText, oldOffice } from './sheet.js';
import { unzip } from './zip.js';

const MSG = {
  UNSUPPORTED: '이 형식은 읽지 못해요. 한글(.hwp·.hwpx)·PDF·워드·엑셀·CSV 파일이나 붙여넣기로 넣어 주세요.',
  XLS_OLD: '옛 엑셀(.xls) 파일이에요. 엑셀에서 .xlsx로 다시 저장해 넣어 주세요.',
  DOC_OLD: '옛 워드(.doc) 파일이에요. 워드에서 .docx로 다시 저장해 넣어 주세요.',
  PDF_NO_TEXT: '글자가 없는 PDF(스캔본)예요. 한글 파일을 넣거나 내용을 붙여넣어 주세요.',
  HWP_PASSWORD: '암호가 걸린 한글 파일이에요. 한글에서 암호를 풀고 다시 저장한 뒤 넣어 주세요.',
  PDF_PASSWORD: '암호가 걸린 PDF예요. 암호를 푼 파일을 넣거나 내용을 복사해 붙여넣어 주세요.',
  OFFICE_PASSWORD: '암호가 걸린 엑셀·워드 파일이에요. 파일을 열어 암호를 풀고 다시 저장한 뒤 넣어 주세요.',
  HWP_DISTRIBUTION: '배포용 문서라 내용을 읽을 수 없어요. 한글에서 일반 문서로 다시 저장하거나 내용을 붙여넣어 주세요.',
  READ_FAILED: '파일을 읽지 못했어요. 파일이 손상됐을 수 있어요. 내용을 복사해 붙여넣어 주세요.'
};
export const fileMessage = code => MSG[code] || MSG.READ_FAILED;
export const isFileCode = code => !!MSG[code];

const bridge = () => (window.SSAM && window.SSAM.files) || {};
const tidy = s => String(s || '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/* 워드 표에서 칸이 둘 넘는 줄: 칸 안에서 줄을 바꾼 글(문단 여럿·줄바꿈)은 빈칸으로 이음(한글 읽기와 같게) — 예전에는 줄이 갈라져 뒤 칸이 다른 줄이 됐음 */
const oneRow = x => x.replace(/<w:tr\b(?:(?!<w:tr\b)[\s\S])*?<\/w:tr>/g, tr => ((tr.match(/<w:tc\b/g) || []).length < 2 ? tr
  : tr.replace(/<w:tc\b[\s\S]*?<\/w:tc>/g, tc => { const t = tc.replace(/<w:br\b[^>]*\/>/g, ' '), last = t.lastIndexOf('</w:p>'); return t.replace(/<\/w:p>/g, (m, at) => (at < last ? ' ' : m)); })));
/* 워드 본문 XML → 글: 문단마다 줄, 표 칸은 탭(줄 끝 탭은 뺌), 줄바꿈·탭 표시.
   본문이 아닌 것은 먼저 뺌: 글상자의 옛 워드용 사본(mc:Fallback — 워드 2010 이후는 같은 글상자를 Choice·Fallback에 한 벌씩 저장해 글이 두 번 들었음),
   변경 내용 추적으로 지운 글(w:delText)·옮기기 전 자리(w:moveFrom), 목차·쪽 번호 필드 코드(w:instrText — 「 PAGEREF _Toc15 \h」) */
const XENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
/* 가로로 합친 칸(gridSpan) 뒤에 빈칸을 두어 열 자리를 지킴(견적서처럼 열로 읽는 표) */
const spanPad = x => x.replace(/<w:tc\b(?:(?!<w:tc\b)[\s\S])*?<\/w:tc>/g, tc => { const m = /<w:gridSpan\s+w:val="(\d+)"/.exec(tc); return tc + '<w:tc></w:tc>'.repeat(m ? Math.min(20, +m[1] - 1) : 0); });
function docxText(files, grid = false) {
  const x = files.get('word/document.xml');
  if (!x) throw { code: 'READ_FAILED' };
  const xml = oneRow(new TextDecoder().decode(x));
  return (grid ? spanPad(xml) : xml)
    .replace(/<mc:Fallback\b[^>]*\/>|<mc:Fallback\b[\s\S]*?<\/mc:Fallback>/g, '')
    .replace(/<w:(delText|instrText|delInstrText)\b[^>]*\/>|<w:(delText|instrText|delInstrText)\b[^>]*>[\s\S]*?<\/w:\2>/g, '')
    .replace(/<w:moveFrom\b[^>]*\/>|<w:moveFrom\b[^>]*>[\s\S]*?<\/w:moveFrom>/g, '')
    .replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n').replace(/<\/w:tc>/g, '\t').replace(/\n\t/g, '\t').replace(/<\/w:tr>/g, '\n')
    .replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|apos);/g, (m, k) => XENT[k]).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n))
    .replace(/\t+\n/g, '\n');
}

/* 한글(.hwpx)에 암호를 걸면 본문 조각이 암호로 바뀌고 목록 파일에 암호 정보가 적힘 */
async function hwpxLocked(u8) {
  try { const m = (await unzip(u8)).get('META-INF/manifest.xml'); return !!m && /encryption-data/.test(new TextDecoder().decode(m)); } catch (e) { return false; }
}

/* opts.columns: 2쪽 모아찍기 PDF는 왼쪽 단을 먼저 (단원평가 문제지·정답지).
   opts.grid: 한글·워드 표의 합친 칸 자리를 빈칸으로 남김(견적서·예산 표처럼 열 자리로 읽을 때) */
export async function readText(file, opts = {}) {
  const name = String(file && file.name || '');
  const ext = (/\.([a-z0-9]+)$/i.exec(name) || [, ''])[1].toLowerCase();
  // 옛 엑셀·워드(나이스 명렬표 .xls 등)는 무엇을 하면 되는지 알려 줌
  if (ext === 'xls' || ext === 'doc') throw { code: ext === 'xls' ? 'XLS_OLD' : 'DOC_OLD' };
  if (!['hwp', 'hwpx', 'pdf', 'docx', 'csv', 'xlsx', 'txt'].includes(ext)) throw { code: 'UNSUPPORTED' };
  let u8;
  try { u8 = new Uint8Array(await file.arrayBuffer()); } catch (e) { throw { code: 'READ_FAILED' }; }
  try {
    if (ext === 'hwp' || ext === 'hwpx') {
      let t = '', err = null;
      try { t = tidy(await (opts.grid && bridge().readHwpGridText ? bridge().readHwpGridText(u8, { once: true }) : bridge().readHwpText(u8))); } catch (e) { err = e; }
      if (!t && await hwpxLocked(u8)) throw { code: 'HWP_PASSWORD' };
      if (err) throw err;
      return t;
    }
    if (ext === 'pdf') {
      const t = await bridge().pdfText(u8, { columns: !!opts.columns });
      if (String(t).replace(/\s/g, '').length < 20) throw { code: 'PDF_NO_TEXT' };
      return tidy(t);
    }
    if (ext === 'txt') return tidy(decodeText(u8));
    if (ext === 'docx' && oldOffice(u8)) throw { code: oldOffice(u8, 'DOC_OLD') };
    if (ext === 'docx') return tidy(docxText(await unzip(u8), !!opts.grid));
    const rows = await readTable(name, u8);
    return rows.map(r => (r.filter(c => String(c || '').trim()).length > 1 ? r.map(c => String(c == null ? '' : c).replace(/\s*\n\s*/g, ' ')) : r).join('\t').replace(/\t+$/, '')).join('\n').trim();
  } catch (e) {
    if (e && e.name === 'PasswordException') throw { code: 'PDF_PASSWORD' }; // pdf.js(code는 숫자 1)
    if (e && e.code) throw e;
    const m = String(e && e.message || '');
    throw { code: MSG[m] ? m : 'READ_FAILED' };
  }
}
