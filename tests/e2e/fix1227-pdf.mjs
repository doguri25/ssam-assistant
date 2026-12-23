/* 글꼴이 들어 있지 않은 한글 PDF(견적서·공문 — 나이스·한글·쇼핑몰 출력에 흔함): 글자를 읽고, 그림으로 보낼 때도 흰 종이가 되지 않음.
   pdf.js 한글 글자표(web/vendor/pdfjs/cmaps)가 있어야 함. 실행: node tests/e2e/fix1227-pdf.mjs */
import { open, enter } from './helpers.mjs';

const t = await open();
const { page, url, errors } = t;
let fail = 0;
const check = (name, ok, info = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !info ? '' : ' — ' + info}`); if (!ok) fail++; };

/* 글자표(encoding)로만 적고 글꼴은 넣지 않은 한 쪽짜리 PDF. lines: 16진수 글자 */
function pdf(encoding, font, lines) {
  const body = 'BT /F1 24 Tf 60 760 Td 36 TL ' + lines.map(h => `<${h}> Tj T*`).join(' ') + ' ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 7 0 R >>',
    `<< /Type /Font /Subtype /Type0 /BaseFont /${font} /Encoding /${encoding} /DescendantFonts [5 0 R] >>`,
    `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${font} /CIDSystemInfo << /Registry (Adobe) /Ordering (Korea1) /Supplement 1 >> /DW 1000 /FontDescriptor 6 0 R >>`,
    `<< /Type /FontDescriptor /FontName /${font} /Flags 6 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>`,
    `<< /Length ${body.length} >>\nstream\n${body}\nendstream`];
  let out = '%PDF-1.4\n'; const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return [...Buffer.from(out, 'latin1')];
}
const ucs2 = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
/* 완성형(CP949) 글자 번호: Node에는 바꾸는 기능이 없어 되짚어 찾음 */
const back = new Map(), dec = new TextDecoder('euc-kr');
for (let a = 0x81; a <= 0xfe; a++) for (let b = 0x41; b <= 0xfe; b++) { const c = dec.decode(new Uint8Array([a, b])); if (c.length === 1 && c !== '\ufffd' && !back.has(c)) back.set(c, a.toString(16) + b.toString(16)); }
const uhc = s => [...s].map(c => (c.charCodeAt(0) < 128 ? c.charCodeAt(0).toString(16).padStart(2, '0') : back.get(c))).join('');
const LINES = ['새싹초등학교 귀하 견적서', '색종이 10묶음 단가 3,000원', '합계 금액 삼만원정'];

await page.goto(url);
await page.waitForFunction(() => window.SSAM && window.SSAM.files);
const read = data => page.evaluate(async bytes => {
  const u8 = () => new Uint8Array(bytes);
  let text = '', dark = -1;
  try { text = await window.SSAM.files.pdfText(u8()); } catch (e) { text = '오류: ' + (e && e.message); }
  const [im] = await window.SSAM.files.toImages(new File([u8()], '견적서.pdf', { type: 'application/pdf' }));
  const img = new Image();
  img.src = `data:${im.mime};base64,${im.b64}`;
  await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data; dark = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dark++;
  return { text, dark };
}, data);

for (const [enc, font, to] of [['UniKS-UCS2-H', 'HYSMyeongJo-Medium', ucs2], ['KSCms-UHC-H', 'Batang', uhc], ['KSC-EUC-H', 'Gulim', uhc]]) {
  const r = await read(pdf(enc, font, LINES.map(to)));
  check(`${enc}: 글자를 그대로 읽음`, LINES.every(l => r.text.replace(/\s+/g, '').includes(l.replace(/\s+/g, ''))), r.text.slice(0, 120));
  check(`${enc}: 그림이 흰 종이가 아님`, r.dark > 500, `검은 점 ${r.dark}개`);
}
check('화면 오류 없음', !errors.length, errors.slice(0, 3).join(' | '));
console.log(fail ? `실패 ${fail}` : '모두 통과');
await t.close();
process.exitCode = fail ? 1 : 0;
