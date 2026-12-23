/* 품의 넣기 칸에 워드(.docx) 견적서(2026-12-23): 예전에는 받지 않았음. 합친 칸(세로·가로)이 있어도 열 자리로 읽음 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as store from '../../web/core/store.js';
import { zipStore as makeZip } from '../../web/core/zip.js';
import { readIntake } from '../../web/menus/purchase/intake.js';

function mem() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; }
store.useStorage(mem());
const p = t => (t ? `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>` : '<w:p/>');
const tc = c => (typeof c === 'string' ? `<w:tc><w:tcPr/>${p(c)}</w:tc>` : `<w:tc><w:tcPr>${c.span ? `<w:gridSpan w:val="${c.span}"/>` : ''}${c.v ? `<w:vMerge${c.v === 1 ? ' w:val="restart"' : ''}/>` : ''}</w:tcPr>${p(c.t)}</w:tc>`);
const docx = (rows, before = '') => new File([makeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(`<?xml version="1.0"?><w:document><w:body>${before}<w:tbl>${rows.map(r => `<w:tr>${r.map(tc).join('')}</w:tr>`).join('')}</w:tbl></w:body></w:document>`) }])], '견적서.docx');
const short = r => r.items.map(i => [i.name, i.qty, i.price]);

test('워드 견적서: 세로로 합친 「구분」 칸과 가로로 합친 합계 칸이 있어도 품목·수량·단가가 맞음', async () => {
  const r = await readIntake({ noAI: true, file: docx([['구분', '품명', '수량', '단가', '금액'], [{ t: '소모품', v: 1 }, '색종이', '10', '3,000', '30,000'], [{ t: '', v: 2 }, '딱풀', '20', '500', '10,000'], [{ t: '합계', span: 4 }, '40,000']], p('견적서')) });
  assert.deepEqual(short(r), [['색종이', '10', '3000'], ['딱풀', '20', '500']]);
  assert.ok(!r.fields.total || r.fields.total === '40000', JSON.stringify(r.fields));
});
test('워드 견적서: 품명이 두 칸을 차지해도 뒤 칸이 밀리지 않음, 머리줄이 다른 표도 칸 모양으로', async () => {
  const r = await readIntake({ noAI: true, file: docx([['품명', '규격', '수량', '단가', '금액'], [{ t: 'A4용지', span: 2 }, '5', '23,000', '115,000'], ['볼펜', '검정', '12', '700', '8,400']]) });
  assert.deepEqual(short(r), [['A4용지', '5', '23000'], ['볼펜', '12', '700']]);
  const s = await readIntake({ noAI: true, file: docx([['물품', '개수', '한 개 값'], ['비커', '4', '2,500원']]) });
  assert.deepEqual(short(s), [['비커', '4', '2500']]);
});
test('넣기 칸이 워드 파일을 고를 수 있게 함', () => {
  assert.match(readFileSync(new URL('../../web/menus/purchase/purchase.js', import.meta.url), 'utf8'), /id="pcIntakeFile" accept="[^"]*\.docx/);
});
