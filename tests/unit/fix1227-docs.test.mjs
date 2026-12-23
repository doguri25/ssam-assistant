// 열한 번째 버그 찾기 · 계획·품의·문서 — 예시는 지어낸 것. 화면은 tests/e2e/fix1227-docs.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
class LS { constructor() { this.m = new Map(); } get length() { return this.m.size; } key(i) { return [...this.m.keys()][i] ?? null; } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } clear() { this.m.clear(); } }
globalThis.localStorage ||= new LS();
globalThis.document ||= { addEventListener() {}, dispatchEvent() {}, querySelector: () => null };
globalThis.window ||= globalThis;
const { readIntake } = await import('../../web/menus/purchase/intake.js');
const { checkPurchase, freshRelated, emptyForm } = await import('../../web/menus/purchase/rules.js');
const { normInfo, followSchool } = await import('../../web/menus/etc/multi-model.js');
const T = (...lines) => lines.join('\n');
const row = it => `${it.name}${it.spec ? `|${it.spec}` : ''} ${it.qty}${it.unit || ''}×${it.price}`;
const read = async t => { const r = await readIntake({ text: t, noAI: true }); return [r.items.map(row).join(' ; '), r.fields.total || '', r.missed.length].join(' / '); };

test('다면평가 학교 이름: 손대지 않았으면 설정을 따르고, 고친 이름은 지킴', () => {
  const i = followSchool(normInfo({}), '새싹초등학교');
  assert.equal(i.school, '새싹초등학교');
  assert.equal(followSchool(normInfo(JSON.parse(JSON.stringify(i))), '한빛초등학교').school, '한빛초등학교');
  // 고친 이름·설정에 이름이 없을 때는 그대로
  assert.equal(followSchool(normInfo({ ...i, school: '새싹초 병설유치원' }), '한빛초등학교').school, '새싹초 병설유치원');
  assert.equal(followSchool(normInfo(i), '').school, '새싹초등학교');
  // 예전 자료(표시 없음): 지금 설정과 같으면 앱이 채운 값으로 보고, 다르면 고친 것인지 몰라 그대로
  assert.equal(followSchool(normInfo({ school: '새싹초등학교' }), '새싹초등학교').schoolAuto, '새싹초등학교');
  assert.equal(followSchool(normInfo({ school: '옛날초등학교' }), '새싹초등학교').school, '옛날초등학교');
});

test('관련 칸의 빈 자리(학교 이름·연도)만 지금 값으로', () => {
  const c = { school: '새싹초등학교', year: 2027 };
  assert.equal(freshRelated('xx초등학교-xxxxx(2026. xx. xx.) 「과학의 날 계획」', c), '새싹초등학교-xxxxx(2027. xx. xx.) 「과학의 날 계획」');
  assert.equal(freshRelated('새싹초등학교-xxxxx(2026. xx. xx.)', c), '새싹초등학교-xxxxx(2027. xx. xx.)');
  for (const t of ['새싹초등학교-1234(2026. 3. 5.) 「과학의 날 계획」', '', '2026학년도 과학의 날 계획']) assert.equal(freshRelated(t, c), t);
  assert.equal(freshRelated('교무부-xxxxx(2026. xx. xx.)', c), '교무부-xxxxx(2027. xx. xx.)');
});

test('금액이 아닌 수(주문번호·사업자번호·인원, 수량인지 모르는 작은 수)는 품목이 되지 않음', async () => {
  assert.equal(await read(T('주문번호 2026110312345', '색종이 10묶음 3,000원', '풀 20개 500')), '색종이 10묶음×3000 ; 풀 20개×500 /  / 1');
  for (const t of ['사업자등록번호 1234567890', '참가 인원 120', '학생 수 250', '색종이 10', '상품코드 12345']) assert.equal(await read(t), ' /  / 1', t);
  // 「원」 없이 적은 금액은 지금처럼
  assert.equal(await read(T('아두이노 Uno 25000', '전기 코드 5000', '공책 100쪽 2000')), '아두이노 Uno 1×25000 ; 전기 코드 1×5000 ; 공책 100쪽 1×2000 /  / 0');
});

test('금액 같은 열이 둘인 표: 줄 합계가 금액, 하나 값이 단가', async () => {
  assert.equal(await read(T('상품명\t상품금액\t수량\t주문금액', '줄넘기\t5,000원\t20\t100,000원')), '줄넘기 20×5000 /  / 0');
  assert.equal(await read(T('품명\t수량\t금액\t총액', '풀\t10\t500\t5,000', '가위\t5\t1,000\t5,000', '합계\t\t\t10,000')), '풀 10×500 ; 가위 5×1000 /  / 0');
  assert.equal(await read(T('상품명\t옵션\t수량\t상품금액\t옵션금액\t합계', '티셔츠\tXL\t10\t10,000\t1,000\t110,000')), '티셔츠|XL 10×11000 /  / 0');
  assert.equal(await read(T('품명\t수량\t금액', '풀\t10\t5,000')), '풀 10×500 /  / 0');
});

test('배송비 칸이 따로 있으면 배송비도 품목으로(결제금액에 이미 들었거나 합계에서 뺀 배송비는 아님)', async () => {
  assert.equal(await read(T('상품명\t판매가\t수량\t배송비', '줄넘기\t5,000원\t20\t3,000원', '공\t2,000원\t5\t무료')), '줄넘기 20×5000 ; 공 5×2000 ; 배송비 1건×3000 /  / 0');
  assert.equal(await read(T('상품명\t수량\t배송비\t결제금액', '줄넘기\t20\t3,000\t103,000')), '줄넘기 20×5150 /  / 0');
  assert.equal(await read(T('상품명\t판매가\t수량\t배송비\t합계', '줄넘기\t5,000\t20\t3,000\t100,000', '합계\t\t\t\t100,000')), '줄넘기 20×5000 /  / 0');
  assert.equal(await read(T('색종이 10묶음 3,000원', '총 배송비 0원')), '색종이 10묶음×3000 /  / 0');
  assert.equal(await read(T('색종이 10묶음 3,000원', '총 배송비 3,000원')), '색종이 10묶음×3000 ; 배송비 1건×3000 /  / 0');
});

test('나란한 두 단 품목 표는 둘째 단까지', async () => {
  assert.equal(await read(T('번호\t품명\t수량\t단가\t번호\t품명\t수량\t단가', '1\t풀\t10\t500\t3\t자\t5\t1,000', '2\t가위\t5\t1,000\t4\t공\t2\t3,000', '\t\t\t\t합계\t\t\t21,000')), '풀 10×500 ; 가위 5×1000 ; 자 5×1000 ; 공 2×3000 /  / 0');
});

test('줄마다 합한 금액을 적은 견적: 적힌 합계와 맞으면 금액 ÷ 수량', async () => {
  for (const t of [T('A4용지 5박스 115,000원', '볼펜 3다스 18,000원', '합계 133,000원'), T('A4용지\t5박스\t115,000', '볼펜\t3다스\t18,000', '합계\t\t133,000'), 'A4용지 5박스 115,000원, 볼펜 3다스 18,000원, 합계 133,000원'])
    assert.ok((await read(t)).startsWith('A4용지 5박스×23000 ; 볼펜 3다스×6000 /'), t);
  // 한 개 값으로 셈해야 합계가 맞거나, 합계가 없으면 지금처럼
  assert.equal(await read(T('색종이 10묶음 3,000원', '풀 20개 500원', '합계 40,000원')), '색종이 10묶음×3000 ; 풀 20개×500 / 40000 / 0');
  assert.equal(await read('색종이 10묶음 3,000원'), '색종이 10묶음×3000 /  / 0');
});

test('「산출식」 칸도 산출 근거로, 「V.A.T」 줄은 품목이 아님', async () => {
  assert.equal(await read(T('내역\t산출식\t금액', '탁구공\t6,500원 × 10팩\t65,000')), '탁구공 10팩×6500 /  / 0');
  assert.equal(await read(T('품명\t수량\t단가\t금액', '현수막\t2\t45,000\t90,000', 'V.A.T\t\t\t9,000', '합계\t\t\t99,000')), '현수막 2×45000 / 99000 / 0');
});

test('「부가세 별도」 견적은 알려 줌(세액 줄·칸이 있으면 이미 셈에 들어감)', async () => {
  const out = async t => !!(await readIntake({ text: t, noAI: true })).vatOut;
  assert.equal(await out(T('현수막 1장 45,000원', '※ 부가세 별도')), true);
  assert.equal(await out(T('품명\t수량\t단가(VAT 별도)', '현수막\t2\t45,000')), true);
  assert.equal(await out(T('품명\t수량\t단가\t금액\n현수막\t2\t45,000\t90,000\n부가세\t\t\t9,000\n합계\t\t\t99,000\n(부가세 별도)')), false);
  assert.equal(await out('현수막 1장 45,000원(부가세 포함)'), false);
  const f = { ...emptyForm('goods'), items: [{ name: '현수막', qty: '2', price: '45000' }] };
  assert.ok(checkPurchase({ ...f, vat: false }).warnings.some(w => w.includes('99,000원')));
  assert.ok(!checkPurchase(f).warnings.some(w => w.includes('부가세')));
});

test('문서 다듬기: 글상자 제목과 표가 걸린 문단의 글도 줄로 보이고 바뀜(예전에는 「2026학년도」가 그대로 남았음), 표 칸과 함께 고쳐도 둘 다 남음', async () => {
  const { makeHwpx } = await import('../../web/core/hwpx.js'), { unzip, zipStore } = await import('../../web/core/zip.js');
  const { readForm, checkXml } = await import('../../web/core/hwpx-form.js'), { writeHwpx } = await import('../../web/core/hwpx-edit.js');
  const { startItems, swapItems, editsOf, applyChanges, changesOf } = await import('../../web/menus/etc/docedit-model.js');
  const files = await unzip(new Uint8Array(await makeHwpx({ title: '계획', blocks: [{ type: 'p', text: '1. 2026학년도 목적' }, { type: 'table', rows: [['2026학년도', '내용'], ['가', '나']] }, { type: 'p', text: '끝' }] })));
  const sec = 'Contents/section0.xml';
  let xml = new TextDecoder().decode(files.get(sec));
  // 「1. … 목적」 문단에 제목 글상자와 표를 걺
  const end = xml.indexOf('</hp:t>', xml.indexOf('1. 2026학년도 목적')) + 7, tbl = xml.slice(xml.indexOf('<hp:tbl'), xml.indexOf('</hp:tbl>') + 9);
  const box = '<hp:rect id="900"><hp:drawText><hp:subList id=""><hp:p id="901" paraPrIDRef="0" styleIDRef="0"><hp:run charPrIDRef="0"><hp:t>2026학년도 독서 교육 계획</hp:t></hp:run></hp:p></hp:subList></hp:drawText></hp:rect>';
  xml = xml.slice(0, end) + box + tbl + xml.slice(end);
  const u8 = zipStore([...files].map(([name, data]) => ({ name, data: name === sec ? xml : data })));
  const form = await readForm(u8, { all: true }), items = startItems(form.lines);
  assert.deepEqual(items.slice(1, 4).map(x => [x.where || '', x.text]), [['', '1. 2026학년도 목적'], ['글상자', '2026학년도 독서 교육 계획'], ['표 칸', '2026학년도']]);
  const text = async bytes => { const f = await readForm(bytes, { all: true }); f.secs.forEach(s => checkXml(s.xml)); return f.lines.map(l => l.text); };
  const r = swapItems(items, '2026학년도', '2027학년도');
  assert.equal(r.n, 4);
  assert.ok(!(await text(writeHwpx(form, editsOf(r.items)).bytes)).join('\n').includes('2026학년도'));
  // 표가 걸린 문단은 지우고 그 표 칸은 고침 → 문단 글만 비고 표 칸은 고친 글
  const edited = applyChanges(items, [{ id: 2, op: 'delete' }, { id: 4, op: 'replace', text: '올해' }, { id: 3, op: 'replace', text: '새 제목' }]);
  assert.equal(changesOf(edited).find(c => c.id === 3).where, '글상자');
  const w = writeHwpx(form, editsOf(edited)), got = await text(w.bytes);
  assert.deepEqual(w.warn, []);
  assert.ok(got.includes('새 제목') && got.includes('올해') && !got.some(t => t.includes('목적')), got.join(' / '));
  // 양식 채우기가 쓰는 줄은 예전 그대로
  assert.ok(!(await readForm(u8)).lines.some(l => l.text.includes('독서 교육 계획')));
});

test('계획 초안 검토: 칸 글을 앞 4,000자만 보내 [검토 안 쓰기]가 뒷부분을 지우지 않게 — 통째로 보내고, 너무 긴 고친 글은 버림', async () => {
  const doc = globalThis.document; delete globalThis.document; // 화면 파일은 화면이 없으면 그리지 않음
  const { planReviewPrompt, normPlanReview, MAX_PLAN_SEC } = await import('../../web/core/ai-review.js');
  globalThis.document = doc;
  const text = '가'.repeat(6000) + ' 9. 예산: 1,500,000원';
  assert.ok(planReviewPrompt('계획', [{ key: 'plan', label: '계획서', text }], '').includes('9. 예산: 1,500,000원'));
  const fix = n => normPlanReview({ items: [{ section: 'plan', problem: '학년도', fix: '나'.repeat(n) }] }, ['plan']);
  assert.equal(fix(6000)[0].fix.length, 6000);
  assert.equal(fix(MAX_PLAN_SEC + 5).length, 0);
});

test('암호를 건 파일은 암호라고 알림(예전에는 PDF가 「연결이 잠깐 끊겼어요」, 엑셀은 까닭 없이 「읽지 못했어요」)', async () => {
  const { oldOffice } = await import('../../web/core/sheet.js'), { fileMessage, readText } = await import('../../web/core/files.js');
  const { zipStore } = await import('../../web/core/zip.js');
  const ole = name => { const u = new Uint8Array(2048); u.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]); [...name].forEach((c, i) => { u[1024 + 128 + i * 2] = c.charCodeAt(0); }); return u; };
  assert.equal(oldOffice(ole('EncryptedPackage')), 'OFFICE_PASSWORD');
  assert.equal(oldOffice(ole('Workbook')), 'XLS_OLD');
  assert.equal(oldOffice(new Uint8Array([0x50, 0x4B, 3, 4])), '');
  const codeOf = async (name, u8) => { try { await readText(new File([u8], name)); return ''; } catch (e) { return e.code; } };
  assert.equal(await codeOf('견적.xlsx', ole('EncryptedPackage')), 'OFFICE_PASSWORD');
  assert.equal(await codeOf('계획.docx', ole('EncryptedPackage')), 'OFFICE_PASSWORD');
  assert.equal(await codeOf('견적.xlsx', ole('Workbook')), 'XLS_OLD');
  const locked = zipStore([{ name: 'mimetype', data: 'application/hwp+zip' }, { name: 'META-INF/manifest.xml', data: '<odf:manifest><odf:file-entry><odf:encryption-data/></odf:file-entry></odf:manifest>' }]);
  assert.equal(await codeOf('계획.hwpx', locked), 'HWP_PASSWORD');
  for (const c of ['PDF_PASSWORD', 'OFFICE_PASSWORD', 'HWP_PASSWORD']) assert.match(fileMessage(c), /암호/, c);
});

test('길게 쓴 글이 다시 열 때 잘리지 않음(가정통신문 알림 글 1,200자·회신서 칸 8개, 인수인계서 4,000자, 결과 보고 메모 6,000자)', async () => {
  const L = await import('../../web/menus/etc/letter-model.js'), R = await import('../../web/menus/plan/report-model.js');
  const H = await import('../../web/menus/etc/handover-model.js'), M = await import('../../web/menus/etc/message-model.js');
  const long = n => '우산을 챙겨 주세요. '.repeat(Math.ceil(n / 12)).trim() + ' 맨끝';
  const fields = Array.from({ length: 12 }, (_, i) => `칸 ${i + 1}`), body = Array.from({ length: 260 }, (_, i) => `줄 ${i + 1}`);
  L.saveCurrent({ id: 'lt1', memo: long(8000), out: { title: '안내', body, reply: { title: '회신서', fields, due: '' }, replyOn: true, short: long(1400) }, send: { body: long(6000) } });
  const l = L.getCurrent();
  assert.ok(l.memo.endsWith('맨끝') && l.out.short.endsWith('맨끝') && l.send.body.endsWith('맨끝'));
  assert.deepEqual([l.out.reply.fields.length, l.out.body.length], [12, 260]);
  R.saveCurrent({ id: 'rp1', memo: long(8000), r: { name: '행사' }, letter: { title: '보고', body: long(9000) } });
  assert.ok(R.getCurrent().memo.endsWith('맨끝') && R.getCurrent().letter.body.endsWith('맨끝'));
  H.saveHandover({ note: long(5000) });
  assert.ok(H.getSaved().note.endsWith('맨끝'));
  M.pushMessage({ id: 'msg1', title: '쪽지', m: {}, body: long(8000) });
  assert.ok(M.listMessages()[0].body.endsWith('맨끝'));
});

test('AI가 쓴 긴 문단·표 줄이 300자에서 끊기지 않음(가정통신문·결과 보고)', async () => {
  const { normLetter } = await import('../../web/menus/etc/letter-ai.js'), { normReport, reportPrompt, longSources } = await import('../../web/menus/plan/report-ai.js');
  const para = '1. ' + '현장 체험 학습에서 배우는 내용을 안내합니다. '.repeat(20) + '도시락을 준비해 주세요.';
  const row = `| ${'가'.repeat(200)} | ${'나'.repeat(200)} |`;
  assert.deepEqual(normLetter({ title: '안내', greeting: [], intro: '', items: [para, row], closing: '' }).items, [para, row]);
  assert.equal(normReport({ name: '행사', sections: [{ h: '성과', lines: [para] }] }, { year: 2026 }).sections[0].lines[0], para);
  // 결과 보고: 계획서 뒤쪽(6,000자 뒤)도 보내고, 그래도 넘으면 알림
  const plan = '가'.repeat(9000) + ' 장소: 본교 강당', src = text => [{ kind: 'plan', name: '계획서.hwpx', text }];
  assert.ok(reportPrompt({ sources: src(plan), year: 2026 }).includes('장소: 본교 강당'));
  assert.equal(longSources({ sources: src(plan), memo: '짧음' }), '');
  assert.match(longSources({ sources: src('가'.repeat(13000)) }), /「계획서\.hwpx」 글이 길어 앞 12,000자까지만/);
});

test('다면평가 정성평가: 칸에 쓴 긴 글이 탭을 옮겼다 와도 남고, 새 양식에 없는 칸의 글은 바꾸기 전에 물음', async () => {
  const { normReport: norm, defaultQual, parseQualText, lostCells, setAt, buildReport } = await import('../../web/menus/etc/multi-qual.js');
  const r = buildReport({ parsed: defaultQual(), info: {}, facts: {}, draft: '' }), long = '기초학력 보충 지도를 함 '.repeat(30) + '맨끝';
  setAt(r, 'sections.learn.추진 실적', [long]); setAt(r, 'basics.그 밖의 실적사항', long); setAt(r, 'sections.life.추진 실적', ['상담 25건']);
  const again = norm(r, defaultQual());
  assert.ok(again.basics['그 밖의 실적사항'].endsWith('맨끝') && again.sections[0].parts[1].items[0].endsWith('맨끝'));
  const form = parseQualText('자기실적평가서\n4. 평가자 기초 자료\n○ 담당 업무: \n5. 자기실적 평가\n가. 수업 활동\n ◦ 수업 목표 -\n ◦ 수업 성과 -\n나. 생활지도\n ◦ 추진 목표 -\n ◦ 추진 실적 -\n');
  assert.deepEqual(lostCells(r, form), ['그 밖의 실적사항', '학습지도 추진 실적']);
  assert.deepEqual(lostCells(r, defaultQual()), []);
  assert.deepEqual(lostCells(null, form), []);
});

test('학급운영계획 평가 표: 평가계획이 길어도(학기마다 넣은 두 파일) 뒤 교과까지 나눠 읽음, 자료 칸은 AI에 앞부분만 가면 알림', async () => {
  const { evalParts, evalPrompt, guidePrompt } = await import('../../web/menus/plan/classplan-ai.js'), { capNote } = await import('../../web/core/text-limit.js');
  const { newPlan, savePlan, getPlan } = await import('../../web/menus/plan/classplan-model.js');
  const doc = subs => subs.map(s => Array.from({ length: 100 }, (_, i) => `${s}\t${i + 1}단원\t성취기준을 이해하고 자기 말로 설명한다\t관찰 평가`).join('\n')).join('\n');
  const text = doc(['국어', '수학', '사회', '과학', '영어', '음악', '미술', '체육', '도덕']), parts = evalParts(text);
  assert.ok(parts.length > 1 && parts.every(p => p.length <= 18000));
  assert.equal(parts.join('\n'), text);
  assert.deepEqual(evalParts('짧은 글'), ['짧은 글']);
  assert.ok(evalPrompt(parts.at(-1), { prev: '체육' }).includes('이어지는 「체육」') && !evalPrompt(parts[0]).includes('이어지는'));
  const p = { ...newPlan(), attach: [{ id: 'a1', name: '평가계획.txt', kind: 'eval', text: text + '\n맨끝' }] };
  savePlan(p);
  assert.ok(getPlan(p.id).attach[0].text.endsWith('맨끝'));
  assert.ok(!guidePrompt({ ...p, sources: { lastPlan: '', guide: '지침 '.repeat(6000) + '맨끝' } }).includes('맨끝'));
  assert.equal(capNote(15000, 15000), '');
  assert.match(capNote(15001, 15000), /AI에는 앞 15,000자까지만/);
  assert.match(capNote(60000, 12000), /앞 6만 자만 저장하고/);
});
