// 열 번째 버그 찾기 · 계획·품의 — 예시는 지어낸 것. 화면은 tests/e2e/fix1226-plan.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
class LS { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
globalThis.localStorage ||= new LS();
globalThis.document ||= { addEventListener() {}, dispatchEvent() {}, querySelector: () => null };
globalThis.window ||= globalThis;
const { tableItems, readIntake, fieldsToAdd, planHead, splitByVendor } = await import('../../web/menus/purchase/intake.js');
const { checkPurchase, itemsTSV } = await import('../../web/menus/purchase/rules.js');
const { zipStore } = await import('../../web/core/zip.js');
const row = it => `${it.name}${it.spec ? `|${it.spec}` : ''} ${it.qty}${it.unit || ''}×${it.price}`;
const read = async t => { const r = await readIntake({ text: t }); return [r.items.map(row).join(' ; '), r.fields.total || '', (r.missed || []).length].join(' / '); };
const T = (...lines) => lines.join('\n');
/* 시트 여러 개짜리 작은 엑셀 */
const xesc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const xlsx = sheets => zipStore([
  { name: 'xl/workbook.xml', data: `<workbook><sheets>${sheets.map((s, i) => `<sheet name="s${i}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
  { name: 'xl/_rels/workbook.xml.rels', data: `<Relationships>${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>` },
  ...sheets.map((rows, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: `<worksheet><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => (c === '' ? '' : `<c r="${String.fromCharCode(65 + x)}${y + 1}" t="inlineStr"><is><t>${xesc(c)}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>` }))
]);
const file = (name, u8) => ({ name, type: '', arrayBuffer: async () => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) });

test('부가세 별도·할인·단수 조정으로 표의 합계가 품목 합과 다르면 총액 칸에 넣어 알려 줌', async () => {
  const vat = T('품명\t규격\t단위\t수량\t단가\t금액', 'A4용지\t80g\t박스\t5\t20,000\t100,000', '색종이\t\t묶음\t10\t3,000\t30,000', '공급가액\t\t\t\t\t130,000', '부가세\t\t\t\t\t13,000', '합계\t\t\t\t\t143,000');
  assert.equal(await read(vat), 'A4용지|80g 5박스×20000 ; 색종이 10묶음×3000 / 143000 / 0');
  const r = await readIntake({ text: vat });
  assert.ok(checkPurchase({ items: r.items, total: r.fields.total }).warnings.some(w => /130,000원.*143,000원/.test(w)));
  // 합계 말이 번호 칸·단가 칸에 있거나 칸이 밀린 줄, 한 칸에 적은 줄, 표 위에 적은 견적서
  const head = '품명\t수량\t단가\t금액\nA4용지\t5\t20,000\t100,000\n';
  for (const t of ['No\t품명\t수량\t단가\t금액\n1\tA4용지\t5\t20,000\t100,000\n합계\t\t\t\t110,000', head + '\t\t합계\t110,000', head + '합계\t110,000', head + '총 합계 : 110,000원(부가세 포함)', head + '합계금액(VAT 포함)\t\t\t110,000',
    '합계금액(공급가액+세액)\t일금 일십일만원정\t(₩110,000)\n' + head, 'A4용지\t5\t20,000\t100,000\n합계\t\t\t110,000']) assert.equal(await read(t), 'A4용지 5×20000 / 110000 / 0', t);
  assert.equal(await read(head + '할인\t\t\t-10,000\n합계\t\t\t90,000'), 'A4용지 5×20000 / 90000 / 1');
  // 맞으면(세액 칸·소계마다 나눈 표·천 원 단위도) 총액 칸은 그대로 빈칸
  for (const t of [head + '합계\t\t\t100,000', head + '소계\t\t\t100,000\n풀\t10\t1,000\t10,000\n소계\t\t\t10,000\n총계\t\t\t110,000', head + '합계\t\t\t100,000\n풀\t10\t1,000\t10,000\n합계\t\t\t10,000',
    '품목\t수량\t단가\t공급가액\t세액\n노트북\t2\t1,000,000\t2,000,000\t200,000\n합계\t2\t\t2,000,000\t200,000', '(단위: 천원)\n항목\t금액\n강사비\t400\n간식비\t500\n계\t900']) assert.equal((await read(t)).split(' / ')[1], '', t);
  // 이미 품목이 있는 품의에 더하면 있던 품목 금액까지 더한 합계
  assert.equal(fieldsToAdd({ items: [{ name: '풀', qty: '10', price: '1000' }] }, { total: '143000' }).total, '153000');
  assert.equal(fieldsToAdd({ items: [{ name: '', qty: '', price: '' }] }, { total: '143000' }).total, '143000');
});

test('할인 칸이 있는 표는 실제로 내는 금액으로', async () => {
  for (const t of [T('품명\t수량\t단가\t할인율\t할인금액\t금액', '축구공\t5\t30,000\t10%\t15,000\t135,000', '합계\t\t\t\t\t135,000'), T('품명\t단가\t수량\t할인\t합계', '축구공\t30,000\t5\t15,000\t135,000'),
    T('품명\t수량\t단가\t금액\t할인금액\t할인후금액', '축구공\t5\t30,000\t150,000\t15,000\t135,000'), T('품명\t단가\t할인율\t할인가\t수량\t금액', '축구공\t30,000\t10%\t27,000\t5\t135,000')]) assert.equal(await read(t), '축구공 5×27000 /  / 0', t);
});

test('엑셀 칸 안에서 줄을 바꾼 품명은 한 칸으로(붙여 넣기·파일)', async () => {
  assert.equal(await read('품명\t수량\t단가\n"A4용지\n(80g)"\t5\t20,000\n"27"" 모니터"\t1\t200,000'), 'A4용지 (80g) 5×20000 ; 27" 모니터 1×200000 /  / 0');
  const r = await readIntake({ file: file('견적서.xlsx', xlsx([[['품명', '수량', '단가'], ['A4용지\n(80g)', '5', '20000']]])) });
  assert.equal(r.items.map(row).join(), 'A4용지 (80g) 5×20000');
  assert.equal(itemsTSV(r.items).split('\n').length, 3);
});

test('합친 칸: 품명 아래 규격만 다른 줄, 산출 근거·내역만 있는 줄도 품목', async () => {
  assert.equal(await read(T('품명\t규격\t수량\t단가\t금액', '티셔츠\tS\t5\t10,000\t50,000', '\tM\t10\t10,000\t100,000', '합계\t\t\t\t150,000')), '티셔츠|S 5×10000 ; 티셔츠|M 10×10000 /  / 0');
  assert.equal(await read(T('항목\t산출 근거\t금액', '운영비\t현수막 50,000원*2개=100,000원\t100,000', '\t간식 3,000원*30명=90,000원\t90,000', '합계\t\t190,000')), '현수막 2개×50000 ; 간식 30명×3000 /  / 0');
  assert.equal(await read(T('항목\t내역\t금액', '운영비\t현수막\t100,000', '\t간식\t90,000', '합계\t\t190,000')), '운영비 1×100000 ; 간식 1×90000 /  / 0');
  // 무엇인지 모르는 줄은 못 읽은 줄로, 이름 없는 합 줄(수량·금액만)은 아님
  assert.equal(await read(T('품명\t수량\t단가\t금액', '티셔츠\t5\t10,000\t50,000', '\t10\t10,000\t100,000', '\t15\t\t150,000')), '티셔츠 5×10000 /  / 1');
});

test('시키지 않은 줄(수량 0)은 품목이 아니고, 「3,000원정」「2박스(24개)」도 읽음', async () => {
  assert.equal(await read(T('품명\t수량\t단가\t금액', 'A4용지\t0\t20,000\t0', '색종이\t10\t3,000\t30,000', '풀\t\t500\t0')), '색종이 10×3000 /  / 0');
  assert.equal(await read(T('A4용지\t0\t20,000\t0', '색종이\t10\t3,000\t30,000')), '색종이 10×3000 /  / 1');
  assert.equal(await read(T('품명\t수량\t단가\t금액', '색종이\t10\t3,000원정\t30,000원정', '물티슈\t2박스(24개)\t20,000원(VAT포함)\t40,000원')), '색종이 10×3000 ; 물티슈 2박스×20000 /  / 0');
  // 값 없이 주는 물건은 그대로, 금액이 둘인 칸은 모름
  assert.equal(await read(T('품명\t수량\t단가\t금액', '색종이\t10\t3,000\t30,000', '견본\t1\t무상\t무상', '풀\t2\t500원~700원\t')), '색종이 10×3000 ; 견본 1×0 ; 풀 2×0 /  / 0');
});

test('쪽마다 되풀이되는 머리줄·뒤에 이어진 다른 표는 품목이 아님', async () => {
  const head = '품명\t규격\t수량\t단가\t금액';
  assert.equal(await read(T(head, 'A4용지\t80g\t5\t20,000\t100,000', head, '색종이\t\t10\t3,000\t30,000', '합계\t\t\t\t130,000')), 'A4용지|80g 5×20000 ; 색종이 10×3000 /  / 0');
  assert.equal(await read(T(head, 'A4용지\t80g\t5\t20,000\t100,000', '품명\t단가\t수량\t금액', '색종이\t3,000\t10\t30,000')), 'A4용지|80g 5×20000 ; 색종이 10×3000 /  / 0');
  assert.equal(await read(T('항목\t산출근거\t금액', '현수막\t50,000원*2개=100,000원\t100,000', '합계\t\t100,000', '시기\t내용\t담당', '3월\t계획 수립\t과학부', '4월\t행사 운영\t과학부')), '현수막 2개×50000 /  / 0');
  assert.equal(await read(T('항목\t수량\t단가\t금액', '현수막\t2\t50,000\t100,000', '학년\t남\t여\t계', '1\t10\t12\t22', '합계\t1,000\t1,200\t2,200')), '현수막 2×50000 /  / 0');
  assert.equal(await read(T(head, 'A4용지\t80g\t5\t20,000\t100,000', '견적 유효 기간\t30일\t납품 장소\t새싹초등학교\t')), 'A4용지|80g 5×20000 /  / 0');
});

test('표지 시트가 앞에 있는 엑셀 견적서는 품목이 있는 시트를 읽음', async () => {
  const r = await readIntake({ file: file('견적서.xlsx', xlsx([[['견 적 서'], ['새싹초등학교 귀하']], [['품명', '수량', '단가', '금액'], ['A4용지', '5', '20000', '100000'], ['합계', '', '', '110000']]])) });
  assert.equal(r.items.map(row).join(), 'A4용지 5×20000');
  assert.equal(r.fields.total, '110000');
  // 머리줄 없는 둘째 시트도 칸 모양으로
  const q = await readIntake({ file: file('목록.xlsx', xlsx([[['표지']], [['색종이', '10', '3,000', '30,000']]])) });
  assert.equal(q.items.map(row).join(), '색종이 10×3000');
});

test('구입처별로 나눈 품의에는 나누기 전 견적의 총액이 따라가지 않음', () => {
  const parts = splitByVendor({ total: '143000', items: [{ name: '색종이', qty: '1', price: '1000', vendor: '가나문구' }, { name: '풀', qty: '1', price: '500', vendor: '다라상사' }] });
  assert.deepEqual(parts.map(p => [p.total, p.items.map(i => i.name).join()]), [['', '색종이'], ['', '풀']]);
});

test('「3.1절」「4.19 혁명」의 앞 수를 번호로 떼지 않음: 품의 목적, 작년 계획서 목차, 결과 보고 소제목', async () => {
  assert.match(planHead('3.1절 계기교육 운영 계획\n1. 목적\n3.1절의 역사적 의의를 안다.\n2. 방침\n').purpose, /^3\.1절의/);
  const { parseOutline } = await import('../../web/menus/plan/classplan-model.js');
  const { yearOutline } = await import('../../web/menus/plan/year-model.js');
  const t = '1. 목적\n가. 나라 사랑\n2. 방침\n가. 전 학년\n3. 세부 추진 계획\n3.1절 계기교육 실시\n4.19 혁명 계기교육\n4. 예산\n5. 평가\n';
  const titles = parseOutline(t).filter(x => x.level === 1).map(x => x.title);
  assert.deepEqual(titles, ['목적', '방침', '세부 추진 계획', '예산', '평가']);
  assert.deepEqual(yearOutline(t).items.map(x => x.title), titles);
  // 번호는 그대로 번호
  assert.deepEqual(parseOutline('1.목적\n2.방침\n3.예산\n').map(x => x.title), ['목적', '방침', '예산']);
  const { normReport, reportDoc } = await import('../../web/menus/plan/report-ai.js');
  const h = reportDoc(normReport({ name: '계기교육', sections: [{ h: '3.1절 계기교육', lines: ['a'] }, { h: '1. 목적', lines: ['b'] }] }, { year: 2026 })).blocks.filter(b => b.type === 'h').map(b => b.text);
  assert.deepEqual(h, ['1. 개요', '2. 3.1절 계기교육', '3. 목적']);
});

test('결과 보고: 인원이 숫자만이면 「명」, 대상에 인원이 있으면 되풀이하지 않음, 끝 날 「16일」은 같은 달', async () => {
  const { normReport, composeReportLetter } = await import('../../web/menus/plan/report-ai.js');
  const body = v => composeReportLetter(normReport({ name: '체험학습', ...v }, { year: 2026 })).body;
  assert.match(body({ target: '전교생', count: 320 }), /전교생\(320명\)/);
  assert.match(body({ target: '전교생 320명', count: '320명' }), /전교생 320명(?!\()/);
  assert.match(body({ target: '3학년', count: '학생 60명, 교사 4명' }), /3학년\(학생 60명, 교사 4명\)/);
  const end = e => normReport({ period: { start: '10월 15일', end: e } }, { year: 2026 }).period.end;
  assert.equal(end('16일'), '2026-10-16'); assert.equal(end('16'), '2026-10-16'); assert.equal(end('16일(금)'), '2026-10-16');
  assert.equal(end('11월 2일'), '2026-11-02'); assert.equal(end('14일'), ''); assert.equal(end('32일'), '');
});

test('워드·엑셀 표의 칸 안 줄바꿈: 줄이 갈라져 뒤 칸이 다른 줄이 되지 않음(한 칸짜리 줄·본문은 그대로)', async () => {
  const { readText } = await import('../../web/core/files.js');
  const p = t => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`, tc = (...ls) => `<w:tc><w:tcPr/>${ls.map(p).join('')}</w:tc>`;
  const docx = body => file('계획.docx', zipStore([{ name: 'word/document.xml', data: `<w:document><w:body>${body}</w:body></w:document>` }]));
  const t = await readText(docx(p('운영 계획') + `<w:tbl><w:tr><w:trPr/>${tc('09:00')}${tc('개회식', '선서')}${tc('운동장')}</w:tr><w:tr>${tc('10:00')}<w:tc><w:p><w:r><w:t>달리기</w:t><w:br/><w:t>줄다리기</w:t></w:r></w:p></w:tc>${tc('운동장')}</w:tr></w:tbl>` + `<w:tbl><w:tr>${tc('가', '나')}</w:tr></w:tbl>` + p('끝')));
  assert.equal(t, '운영 계획\n09:00\t개회식 선서\t운동장\n10:00\t달리기 줄다리기\t운동장\n가\n나\n끝');
  assert.equal(await readText(file('일정.xlsx', xlsx([[['시간', '내용', '장소'], ['09:00', '개회식\n선서', '운동장']]]))), '시간\t내용\t장소\n09:00\t개회식 선서\t운동장');
});
