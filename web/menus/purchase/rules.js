/* 품의 계산·점검 규칙 (화면 없음 — Node 시험에서도 씀).
   금액은 원 단위 정수. 품의 사유의 가~라 줄과 산출 내역 숫자는 AI가 아니라 여기서 만든다 */
import { maskContacts } from '../../core/privacy.js';

const ex = (project, purpose, date, target, place, items) => ({ project, purpose, date, target, place, items: items.map(([name, spec, qty, price]) => ({ name, spec, qty, price })) });

/* 예시는 모두 지어낸 것 */
export const TYPES = [
  { id: 'goods', label: '물품 구입', hint: '수업·업무에 쓸 물품을 살 때 써요. 「아무거나 넣기」에 엑셀·견적서, 장바구니 캡처, 대충 쓴 글을 넣으면 품목 표가 채워져요.',
    example: ex('5학년 과학 실험 재료 구입', '용해와 용액 단원 모둠 실험', '2026-11-10', '5학년 4개 반 학생 100명', '과학실',
      [['비커', '500ml', 8, 4500], ['유리 막대', '30cm', 8, 1200], ['전자저울', '0.1g 단위', 4, 23000]]) },
  { id: 'lecturer', label: '강사 수당', hint: '외부 강사를 부를 때 써요. 주민번호·계좌번호는 넣지 않아요(행정실에서 따로 받아요).',
    example: ex('진로 체험 특강', '직업 세계 이해와 진로 탐색', '2026-11-18 5~6교시', '6학년 학생 90명', '시청각실',
      [['강사 수당(외부 강사)', '2시간', 1, 200000]]) },
  { id: 'event', label: '행사 운영', hint: '학교 행사를 운영할 때 써요. 행사계획에서 「품의로 이어 가기」를 누르면 칸이 채워져요.',
    example: ex('가을 학교 축제', '학생 자치 역량 강화와 공동체 의식 함양', '2026-11-20', '전교생 420명', '운동장·강당',
      [['현수막', '5m×0.9m', 2, 45000], ['체험 부스 재료 꾸러미', '부스당 1세트', 12, 30000], ['간식', '1인분', 420, 2500]]) },
  { id: 'meeting', label: '협의회', hint: '협의회·교내 연수 운영비를 쓸 때 써요.',
    example: ex('학년 교육과정 협의회', '2학기 평가 계획 협의', '2026-11-12 15:00', '5학년 담임 교사 4명', '5학년 연구실',
      [['다과', '1인분', 4, 8000], ['자료 인쇄', 'A4 컬러', 40, 300]]) }
];

export const emptyItem = () => ({ name: '', spec: '', unit: '', qty: '', price: '', vendor: '' });

/* 붙임 서류: 지출품의서 1부는 늘 1번(여기에 없음). on = 처음에 체크 (조사: 스펙 3장) */
export const ATTACH = {
  goods: [{ id: 'quote', label: '견적서', on: true }, { id: 'quote2', label: '비교 견적서', on: false }, { id: 'bizreg', label: '사업자등록증 사본', on: false }, { id: 'bankbook', label: '통장 사본', on: false }],
  lecturer: [{ id: 'card', label: '강사 카드(이력)', on: true }, { id: 'lesson', label: '강의 계획서', on: false }, { id: 'check', label: '성범죄·아동학대 전력 조회 동의서', on: true }],
  event: [{ id: 'plan', label: '행사 계획서', on: true }, { id: 'quote', label: '견적서', on: true }],
  meeting: [{ id: 'plan', label: '협의회 계획', on: true }, { id: 'list', label: '참석 예정자 명단', on: false }]
};
const attachOf = type => ATTACH[type] || ATTACH.goods;

export function emptyForm(type = 'goods') {
  return { type, related: '', project: '', purpose: '', date: '', target: '', place: '', budget: '', budgetUnknown: false, total: '', memo: '', items: [emptyItem()],
    vat: true, income: 'other', attach: attachOf(type).filter(a => a.on).map(a => a.id), attachMore: [] };
}
export const defaultUnit = type => (type === 'lecturer' ? '시간' : type === 'meeting' ? '명' : '개');

const blank = v => String(v == null ? '' : v).trim() === '';
const won = n => Number(n).toLocaleString('ko-KR');

/* 「12,000원」「 2.5 」「￦12,000」 → 숫자. 못 읽으면 0. 원 표시는 ₩·전각 ￦·한글 윈도 CSV의 \ 모두 */
export function toNumber(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(String(v == null ? '' : v).replace(/[,\s원₩￦\\]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

export const itemAmount = it => Math.round(toNumber(it.qty) * toNumber(it.price));

/* 품명이 빈 줄은 빼고, 수량 빈칸은 1 */
export function cleanItems(items) {
  return (Array.isArray(items) ? items : [])
    .filter(it => it && !blank(it.name))
    .map(it => ({ ...it, name: String(it.name).trim(), spec: String(it.spec == null ? '' : it.spec).trim(), qty: blank(it.qty) ? 1 : it.qty }));
}

export const sumItems = items => cleanItems(items).reduce((s, it) => s + itemAmount(it), 0);

/* 개인정보 모양: 주민번호(6자리-7자리), 계좌번호(은행 이름 + 숫자 10~16개).
   「우리·하나·기업」처럼 흔한 말은 「은행」이 붙어야 은행으로 봄. 휴대전화 번호는 계좌로 보지 않음 */
const RRN = /\d{6}\s*-\s*\d{7}/;
const BANK = /은행|국민|신한|농협|카카오뱅크|토스뱅크|케이뱅크|우체국|새마을금고|신협|수협|SC제일|씨티|KB|NH|IBK/i;
const PHONE = /^01[016-9]-?\d{3,4}-?\d{4}$/;
export function findPersonal(text) {
  const s = String(text == null ? '' : text);
  if (RRN.test(s)) return 'rrn';
  if (BANK.test(s)) {
    for (const tok of s.match(/\d[\d-]*\d/g) || []) {
      const digits = tok.replace(/-/g, '').length;
      if (digits >= 10 && digits <= 16 && !PHONE.test(tok)) return 'account';
    }
  }
  return null;
}

// 관련(계획·공문) 칸도 사유 첫 줄과 초안 AI로 가서 같이 봄
const TEXT_FIELDS = ['related', 'project', 'purpose', 'date', 'target', 'place', 'budget', 'memo'];
const unitOf = (it, type) => (blank(it.unit) ? defaultUnit(type) : String(it.unit).trim());

/* 금액 한글 읽기: 75000 → 금칠만오천원 */
const DIG = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], SMALL = ['', '십', '백', '천'], BIG = ['', '만', '억', '조'];
export function koreanWon(n) {
  let v = Math.max(0, Math.floor(toNumber(n)));
  if (!v) return '금영원';
  let out = '', g = 0;
  while (v > 0) {
    const part = v % 10000;
    if (part) {
      let w = '';
      String(part).padStart(4, '0').split('').forEach((d, i) => { if (d !== '0') w += DIG[+d] + SMALL[3 - i]; });
      out = w + BIG[g] + out;
    }
    v = Math.floor(v / 10000); g++;
  }
  return `금${out}원`;
}

/* 산출 근거 한 줄: 비커(500ml) 4,500원 × 8개 = 36,000원 */
export function basisLine(it, type) {
  const name = String(it.name || '').trim() + (blank(it.spec) ? '' : `(${String(it.spec).trim()})`);
  return `${name} ${won(toNumber(it.price))}원 × ${won(toNumber(blank(it.qty) ? 1 : it.qty))}${unitOf(it, type)} = ${won(itemAmount({ qty: blank(it.qty) ? 1 : it.qty, price: it.price }))}원`;
}

/* 공급가액(부가세 뺀 값): 포함이면 ÷1.1, 원 아래 버림. 2천만 원 이하면 1인 견적 (참고) */
export const SOLO_LIMIT = 20000000;
export const supplyValue = (total, vat) => (vat ? Math.floor(Math.round(toNumber(total) * 10) / 11) : Math.floor(toNumber(total)));
export function quoteNote(total, vat) {
  const sv = supplyValue(total, vat), solo = sv <= SOLO_LIMIT;
  return { solo, supply: sv, text: solo
    ? `공급가액 ${won(sv)}원 · 1인 견적으로 수의계약할 수 있어요(학교 지침이 비교 견적을 요구하면 2곳) · 행정실 확인`
    : `공급가액 ${won(sv)}원 · 2인 이상 견적·계약 절차를 행정실에 확인해 주세요` };
}

/* 강사 수당 원천징수(참고): 기타소득 125,000원 넘으면 8.8%, 사업소득 3.3%, 10원 아래 버림 */
export const INCOME = [['other', '기타소득(일시 강의)'], ['business', '사업소득(계속·반복 강의)'], ['staff', '교직원(기타수당)']];
export function withholding(amount, income) {
  const a = Math.round(toNumber(amount));
  if (income === 'staff') return { tax: null, net: null, note: '근로소득으로 행정실에서 계산해요' };
  // 정수로 셈: 소득세(사업 3%, 기타 = 필요경비 60%를 뺀 20% = 8%)와 지방소득세(소득세의 10%)를 따로 10원 아래 버림.
  // 예전에는 a × 0.088의 소수 오차로 10원 덜 뗐음(180,000원 → 15,830원, 맞는 값 15,840원)
  const it = income === 'business' ? Math.floor(a * 3 / 1000) * 10 : a > 125000 ? Math.floor(a * 8 / 1000) * 10 : 0;
  const tax = it + Math.floor(it / 100) * 10;
  return { tax, net: a - tax, note: income === 'business' ? '사업소득 3.3%' : a > 125000 ? '기타소득 8.8%' : '기타소득 125,000원 이하 · 떼지 않음' };
}

/* 협의회: 인원 × 1인 단가 × 횟수 → 품목 줄 하나 */
export function meetingItem({ people, price, times = 1 }) {
  const n = Math.max(1, Math.round(toNumber(people))), m = Math.max(1, Math.round(toNumber(times) || 1));
  return { name: '협의회 다과비', spec: `${n}명 × ${m}회`, unit: '명', qty: String(n * m), price: String(Math.round(toNumber(price))), vendor: '' };
}
const perPerson = it => toNumber(it.price);
/* 1인당 줄: 단위 명, 규격에 「N명」, 다과·식사 같은 품명 (대관료 1식 같은 줄은 상한과 상관없음) */
const perPersonLine = it => String(it.unit || '').trim() === '명' || /\d\s*명/.test(String(it.spec || '')) || FOOD.test(String(it.name || ''));

/* 예산 과목 추천 (참고, AI 없음) */
const EDU = /교구|실험|재료|교재|체험|학습|만들기|키트|교육/, SUPPLY = /소모품|인쇄|사무|토너|용지|복사|문구|파일|테이프|건전지|잉크/;
const DURABLE = /노트북|태블릿|프린터|책상|의자|카메라|TV|티비|모니터|컴퓨터|빔|프로젝터|복합기|냉장고|청소기/i;
const FOOD = /식사|간식|도시락|식비|다과|음료|급식|중식|석식/;
export function budgetHints(form) {
  const f = form || {}, items = cleanItems(f.items);
  if (f.type === 'meeting') return ['업무추진비'];
  if (f.type === 'lecturer') return [f.income === 'staff' ? '기타수당' : '운영수당'];
  if (f.type === 'event') return items.some(it => FOOD.test(it.name)) ? ['교육운영비', '업무추진비'] : ['교육운영비'];
  const out = [];
  if (items.some(it => DURABLE.test(it.name) && toNumber(it.price) >= 300000)) out.push('자산취득비');
  if (items.some(it => EDU.test(it.name))) out.push('교육운영비');
  if (items.some(it => SUPPLY.test(it.name))) out.push('일반수용비');
  return out.length ? out.slice(0, 2) : ['일반수용비', '교육운영비'];
}

/* 붙임 줄들: 지출품의서 1부 → 체크한 서류 → 직접 더한 것 */
export function attachLines(form) {
  const f = form || {}, type = f.type || 'goods';
  const on = Array.isArray(f.attach) ? f.attach : [];
  const more = Array.isArray(f.attachMore) ? f.attachMore.map(x => String(x).trim()).filter(Boolean) : [];
  return ['지출품의서 1부', ...attachOf(type).filter(a => on.includes(a.id)).map(a => `${a.label} 1부`), ...more.map(x => (/\d+\s*부$/.test(x) ? x : `${x} 1부`))];
}
export function attachText(lines) {
  if (lines.length === 1) return `붙임  ${lines[0]}.  끝.`;
  return lines.map((l, i) => `${i ? '      ' : '붙임  '}${i + 1}. ${l}.`).join('\n') + '  끝.';
}

/* 확인 목록 (P-6·P-7). missing·personal은 칸 이름. 필수는 목적·품목 1개(일시·대상은 아님, 스펙 3.2).
   guessPurpose: 목적이 비어도 초안 AI가 짐작해 씀 */
export function checkPurchase(form, { limit, meetCap, guessPurpose = false } = {}) {
  const f = form || {};
  const items = cleanItems(f.items);
  const missing = guessPurpose ? [] : ['purpose'].filter(k => blank(f[k]));
  if (!items.length) missing.push('items');
  const personal = TEXT_FIELDS.filter(k => findPersonal(f[k]));
  if ((Array.isArray(f.items) ? f.items : []).some(it => it && ['name', 'spec', 'unit', 'vendor'].some(k => findPersonal(it[k])))) personal.push('items');
  if ((Array.isArray(f.attachMore) ? f.attachMore : []).some(x => findPersonal(x))) personal.push('attach');
  const total = sumItems(f.items);
  const warnings = [], oks = [];
  if (!blank(f.total)) {
    const want = toNumber(f.total);
    if (want !== total) warnings.push(`품목 금액의 합(${won(total)}원)과 총액(${won(want)}원)이 달라요`);
    else oks.push('품목 금액의 합과 총액이 같아요');
  }
  // 「단가는 부가세 포함이에요」를 끈 품의(부가세 별도 견적서): 그대로 올리면 부가세만큼 모자람
  if (f.vat === false && total > 0 && (f.type === 'goods' || f.type === 'event')) warnings.push(`단가가 부가세 별도예요. 부가세를 더하면 ${won(Math.round(total * 11 / 10))}원 · 단가를 고친 뒤 「단가는 부가세 포함이에요」를 켜 주세요`);
  if (f.budgetUnknown || blank(f.budget)) warnings.push('예산 과목 · 행정실 확인 필요');
  if (limit > 0 && total > limit) warnings.push(`별도 계약 절차 확인 필요 (합계 ${won(total)}원 > 기준 ${won(limit)}원)`);
  const cap = meetCap > 0 ? meetCap : 40000;
  if (f.type === 'meeting') { const over = items.filter(perPersonLine).find(it => perPerson(it) > cap); if (over) warnings.push(`1인 단가 ${won(perPerson(over))}원이 협의회 상한 ${won(cap)}원보다 커요 · 행정실 확인`); }
  if (f.type === 'event' && items.some(it => FOOD.test(it.name))) warnings.push('행사성 식비는 업무추진비로 따로 품의하는지 행정실 확인');
  if (!personal.length) oks.push('주민번호·계좌번호가 들어 있지 않아요');
  return { missing, personal, warnings, oks, total, canDraft: !missing.length && !personal.length };
}

const hasVendor = items => cleanItems(items).some(it => !blank(it.vendor));
/* 산출 내역을 탭으로 나눈 글로 (에듀파인·엑셀에 붙여넣기). 숫자는 쉼표 없이. 구입처가 있으면 구입처 열 */
export function itemsTSV(items, type = 'goods') {
  const v = hasVendor(items);
  const rows = cleanItems(items).map(it => [it.name, it.spec, unitOf(it, type), toNumber(it.qty), toNumber(it.price), itemAmount(it), ...(v ? [String(it.vendor || '').trim()] : [])].join('\t'));
  return [`품명\t규격\t단위\t수량\t단가\t금액${v ? '\t구입처' : ''}`, ...rows, `합계\t\t\t\t\t${sumItems(items)}${v ? '\t' : ''}`].join('\n');
}

/* 에듀파인에 차례로 붙여넣기 조각 (스펙 2026-11-03 3.2): 제목 → 품의 사유 → 산출 내역.
   mode 'table': 산출 내역을 표 한 번에(표 복사와 같은 글) · 'cells': 품목마다 품명·규격·단위·수량·단가 한 칸씩(숫자는 쉼표 없이) */
export function purchaseQueueItems(draft, form, mode = 'cells') {
  const d = draft || {}, f = form || {}, type = f.type || 'goods';
  const out = [{ label: '제목', text: String(d.title || '') }, { label: '품의 사유', text: String(d.reason || '') }];
  if (mode === 'table') return [...out, { label: '산출 내역(표)', text: itemsTSV(f.items, type) }];
  cleanItems(f.items).forEach((it, i) => {
    const n = `${i + 1}. `;
    out.push({ label: n + '품명', text: String(it.name || '').trim() }, { label: n + '규격', text: String(it.spec || '').trim() },
      { label: n + '단위', text: unitOf(it, type) }, { label: n + '수량', text: String(toNumber(it.qty) || '') }, { label: n + '단가', text: String(toNumber(it.price) || '') });
  });
  return out;
}

/* 초안 AI(와 검토 AI)에 보내는 메모 줄. 강사 수당은 강사 칸 글(이름일 수 있음)을 보내지 않고 사람 수·시간만.
   칸에 적은 전화번호·이메일(「업체 담당 010-…」)은 ○○○로 가림 */
export function draftMemo(form) {
  const f = form || {}, type = TYPES.find(t => t.id === f.type) || TYPES[0], its = cleanItems(f.items);
  const items = type.id === 'lecturer'
    ? `강사 ${its.length}명, 모두 ${won(its.reduce((n, it) => n + toNumber(it.qty), 0))}시간`
    : its.map(it => `${it.name}${it.spec ? `(${it.spec})` : ''} ${won(toNumber(it.qty))}${String(it.unit || '').trim() || defaultUnit(type.id)} × ${won(toNumber(it.price))}원`).join(', ');
  const line = (k, v) => (String(v || '').trim() ? `- ${k}: ${maskContacts(String(v).trim())}\n` : '');
  return line('종류', type.label) + line('관련', f.related) + line('사업명', f.project) + line('목적', f.purpose) + line('일시', f.date) + line('대상', f.target) + line('장소', f.place)
    + line('품목', items) + `- 합계: ${won(sumItems(f.items))}원\n` + line('그 밖의 메모', f.memo);
}

/* 품의 사유의 앱이 만드는 부분: 가~ 줄(빈 칸 빼고 다시 매김) + 붙임 (스펙 4.5).
   기본 차례는 「구입 품목 → 지출액 → 기타」(2026-11-17 선생님): 목적·일시·대상·장소는 칸에 글이 있을 때만 맨 앞에,
   예산 과목은 있을 때만 지출액 뒤에, 「기타:」 줄은 비어 있어도 늘 마지막에(선생님이 채움). 강사 수당은 「지급 내역」.
   구입 품목이 3개 이상이면 「비커(500ml) 외 2종」(강사는 「외 2명」), 붙임은 「기타:」 바로 다음 줄(빈 줄 없음 — 2026-11-17 선생님) */
const KO = '가나다라마바사아자차카타파하';
export const ITEMS_LABEL = type => (type === 'lecturer' ? '지급 내역' : '구입 품목');
const tailRows = rows => rows.filter(([, v]) => !blank(v)).map(([l, v], i) => `  ${KO[i]}. ${l}: ${String(v).trim()}`);
const budgetOf = f => (f.budgetUnknown || blank(f.budget) ? '' : f.budget);
const spentOf = (items, total) => (items.length ? `금${won(total)}원(${koreanWon(total)})` : '');
/* 가~ 줄의 품목: 1~2개는 산출 근거(단가 × 수량 = 금액), 3개 이상은 「첫 품목 외 n종」(강사는 외 n명 — 2026-11-17 선생님) */
export function itemsSummary(list, type = 'goods') {
  const items = cleanItems(list);
  if (items.length < 3) return items.map(it => basisLine(it, type)).join(', ');
  const first = items[0].name + (blank(items[0].spec) ? '' : `(${items[0].spec})`);
  return `${first} 외 ${items.length - 1}${type === 'lecturer' ? '명' : '종'}`;
}
export function reasonTail(form) {
  const f = form || {}, type = f.type || 'goods', items = cleanItems(f.items);
  const rows = tailRows([['목적', f.purpose], ['일시', f.date], ['대상', f.target], ['장소', f.place],
    [ITEMS_LABEL(type), itemsSummary(items, type)], ['지출액', spentOf(items, sumItems(f.items))], ['예산 과목', budgetOf(f)]]);
  rows.push(`  ${KO[rows.length]}. 기타:`);
  return `${rows.join('\n')}\n${attachText(attachLines(f))}`;
}
/* 예전 가~ 줄 — 그때 맞춘 초안을 열 때 「품목·붙임이 바뀌었어요」로 잘못 보지 않게 견줄 때만 씀 */
const oldBasis = (items, type) => items.slice(0, items.length > 3 ? 1 : 3).map(it => basisLine(it, type)).join(', ') + (items.length > 3 ? ` 외 ${items.length - 1}건` : '');
/* 0.34: 구입 품목(4개부터 「외 n건」)·지출액·예산 과목·기타, 붙임 앞 빈 줄 */
export function reasonTailV2(form) {
  const f = form || {}, type = f.type || 'goods', items = cleanItems(f.items);
  const rows = tailRows([['목적', f.purpose], ['일시', f.date], ['대상', f.target], ['장소', f.place],
    [ITEMS_LABEL(type), items.length ? oldBasis(items, type) : ''], ['지출액', spentOf(items, sumItems(f.items))], ['예산 과목', budgetOf(f)]]);
  rows.push(`  ${KO[rows.length]}. 기타:`);
  return `${rows.join('\n')}\n\n${attachText(attachLines(f))}`;
}
/* 0.33 까지: 목적·일시·대상·장소·소요 예산·예산 과목·산출 근거 */
export function reasonTailV1(form) {
  const f = form || {}, type = f.type || 'goods', items = cleanItems(f.items);
  const rows = tailRows([['목적', f.purpose], ['일시', f.date], ['대상', f.target], ['장소', f.place],
    ['소요 예산', spentOf(items, sumItems(f.items))], ['예산 과목', budgetOf(f)], ['산출 근거', items.length ? oldBasis(items, type) : '']]);
  return `${rows.join('\n')}\n\n${attachText(attachLines(f))}`;
}
export const oldTails = form => [reasonTailV2(form), reasonTailV1(form)];

/* 「1. 관련:」 줄(2026-11-17 선생님): 선생님(또는 AI)이 적은 것 그대로 → 비었으면 「(설정 › 학교 정보의 학교 이름)-xxxxx(올해. xx. xx.)」.
   xxxxx·xx는 선생님이 문서 번호·날짜로 바꿈. 학교 이름을 저장하지 않았으면 「xx초등학교」 */
export const docNoBase = (year, school) => `${String(school || '').trim() || 'xx초등학교'}-xxxxx(${Number.isInteger(year) ? year : new Date().getFullYear()}. xx. xx.)`;
export function relatedLine(form, year, school) {
  const own = String((form || {}).related || '').trim();
  return own || docNoBase(year, school);
}
/* 문서 번호(「과학과-1234」「새싹초등학교-xxxxx」)나 「(2026. 3. 5.)」 꼴 날짜가 든 관련. 이름 속 붙임표(「AI-디지털」「1-2학기」)는 아님 */
const DOC_NO = /[가-힣A-Za-z)]\s*-\s*(?:\d{1,7}|[xX○]{2,})(?![\d가-힣])|\(\s*\d{4}\s*\.\s*(?:\d{1,2}|xx)\s*\./;
export const hasDocNo = s => DOC_NO.test(String(s || ''));
/* 계획서 제목·AI가 채운 관련을 관련 칸에 넣을 때: 문서 번호가 없으면 「학교-xxxxx(올해. xx. xx.) 「제목」」(선생님이 번호·날짜만 채우게).
   선생님이 칸에 직접 친 관련은 이것을 거치지 않음(치는 중에 글이 바뀌지 않게) */
// 다른 기관 공문(「○○교육지원청 …」)은 우리 학교 문서 번호가 아니라 그대로
const OUTSIDE = /교육(?:지원)?청|교육부|교육원|연수원|위원회|(?:시|군|구|도)청/;
export function relatedFill(text, { school, year } = {}) {
  const t = String(text || '').trim();
  if (!t || hasDocNo(t) || OUTSIDE.test(t)) return t;
  return `${docNoBase(year, school)} 「${t.replace(/^「\s*|\s*」$/g, '')}」`;
}
/* 아직 번호를 채우지 않은 「학교-xxxxx(연도. xx. xx.)」의 빈 자리만 지금 값으로: 학교 이름을 저장하기 전에 넣은 「xx초등학교」, 지난해에 저장한 템플릿의 연도.
   선생님이 바꾼 앞부분(「교무부-xxxxx」)·번호를 채운 관련은 그대로 */
export const freshRelated = (text, { school, year } = {}) => String(text || '').replace(/^(\s*)([^\n「」()]{1,40})-xxxxx\(\d{4}\. xx\. xx\.\)/,
  (m, a, who) => a + docNoBase(year, who === 'xx초등학교' ? school : who));
/* 0.34 까지의 기본값: 물품 외에는 「(학년도) 사업명 운영 계획」 → 「(학년도) 학교 교육과정 운영 계획」 — 그때 맞춘 초안과 견줄 때만 씀 */
export function relatedLineV1(form, year) {
  const f = form || {}, own = String(f.related || '').trim();
  if (own) return own;
  // 사업명 앞의 「2026학년도」·끝의 「운영(비)·계획」은 빼고 붙임(「운영 운영 계획」「2026학년도 2026학년도」가 되지 않게)
  const raw = String(f.project || '').trim(), py = /^(\d{4})\s*(?:학년도|년도|년)\s*/.exec(raw);
  const y = py ? `${py[1]}학년도 ` : Number.isInteger(year) ? `${year}학년도 ` : '';
  const p = (py ? raw.slice(py[0].length) : raw).replace(/\s*(?:운영\s*비|운영\s*계획|운영|계획)$/, '').trim();
  return p && (f.type || 'goods') !== 'goods' ? `${y}${p} 운영 계획` : `${y}학교 교육과정 운영 계획`;
}
/* 첫 문장 앞 번호(「2.」)만 뺌. 「2026. 11. 20.(금) …」처럼 날짜로 시작하면 그대로 */
export const introText = s => String(s || '').trim().replace(/^\d\.(?!\s*\d)\s*/, '');
/* 첫 문장을 짧게(2026-11-17 선생님: 한두 줄): 첫 문장만(「…니다.」 뒤는 버림), 「다음과 같이」는 뺌. 날짜(「2026. 11. 20.」)에서는 자르지 않음 */
export function shortIntro(s) {
  const t = introText(s), m = /^[\s\S]*?(?:니다|어요|해요)\.(?=\s|$)/.exec(t);
  return (m ? m[0] : t).replace(/\s*다음과\s*같이\s+/g, ' ').replace(/\s+/g, ' ').trim();
}
/* 품의 사유(에듀파인 기안문 꼴): 1. 관련: … / 2. AI가 쓴 첫 문장 / 가. 나. 다.(앱이 만듦, 두 칸 들여 씀) / 붙임 … 끝.
   head: 손으로 쓴 머리(「1. 근거:」·여러 줄 관련·지운 관련 줄 — ownHead)가 있으면 「1. 관련:」 줄 대신 그대로 씀 */
export function composeReason({ intro, form, year, school, head = null }) {
  const tail = reasonTail(form);
  const top = head == null ? `1. 관련: ${relatedLine(form, year, school)}\n` : head ? `${head}\n` : '';
  return `${top}2. ${introText(intro)}${tail.startsWith('\n') ? '' : '\n'}${tail}`;
}
/* 사유에서 첫 문장 자리: 붙임 앞의 「2.」 줄(붙임의 「2. 견적서」는 아님). 「1. 관련:」 줄을 지우거나 바꿔도 그 줄.
   「2.」 줄이 없으면(예전 꼴) 첫 문단, 「가.」 줄 앞까지(맨 앞 「1. …」 줄은 빼고) — 가~ 줄이 첫 문장에 섞여 두 번 들어가지 않게 */
function introAt(reason) {
  const s = String(reason || ''), b = /\n[ \t]*붙임/.exec(s), body = b ? s.slice(0, b.index) : s;
  const m = /(^|\n)([ \t]*)2\.[ \t]*([^\n]*)/.exec(body);
  if (m) return { start: m.index + m[1].length, end: m.index + m[0].length, text: m[3].trim(), num: `${m[2]}2. ` };
  const e = /\n\s*\n|\n[ \t]*가\./.exec(s), end = e ? e.index : s.length;
  const h = /^\s*1\.[^\n]*\n/.exec(s.slice(0, end)), start = h ? h[0].length : 0;
  return { start, end, text: s.slice(start, end).trim(), num: '' };
}
/* 사유에서 첫 문장 */
export const introOf = reason => introAt(reason).text;
/* 사유의 첫 문장만 바꿈(나머지는 그대로) */
export function withIntro(reason, intro) {
  const s = String(reason || ''), p = introAt(s);
  return s.slice(0, p.start) + p.num + introText(intro) + s.slice(p.end);
}
/* 사유 첫 줄의 관련: 「1. 관련: …」 한 줄일 때만(글을 지웠으면 ''). 「1. 근거:」·여러 줄 관련(가. 나.)·예전 꼴이면 null
   (쌍점 뒤는 같은 줄만 읽음 — 관련을 비워도 다음 줄 「2. …」을 관련으로 읽지 않게) */
const REL_LINE = /^\s*1\.[ \t]*관련[ \t]*:[ \t]*([^\n]*)/;
export function relatedOf(reason) {
  const s = String(reason || ''), m = REL_LINE.exec(s);
  if (!m) return null;
  const p = introAt(s), end = m.index + m[0].length;
  // 관련 줄과 「2.」 줄 사이에 다른 줄이 있거나(「2.」 줄이 없으면 바로 아래가 「가.」 꼴이면) 여러 줄 관련
  if (p.num ? s.slice(end, p.start).trim() : /^\n[ \t]*[가-하]\./.test(s.slice(end))) return null;
  return m[1].trim();
}
/* 손으로 쓴 사유 머리(「2.」 줄 앞): 「1. 근거:」·여러 줄 관련·지운 관련 줄('')·일부러 비운 「1. 관련:」 — [사유 다시 맞추기] 때 그대로 살림.
   관련 글이 있는 「1. 관련: …」 한 줄이거나 「2.」 줄이 없으면 null(앱이 「1. 관련:」 줄을 씀) */
export function ownHead(reason) {
  const s = String(reason || ''), p = introAt(s), rel = relatedOf(s);
  return p.num && (rel == null || rel === '') ? s.slice(0, p.start).replace(/\n$/, '').replace(/[ \t]+$/, '') : null;
}
/* 사유 첫 줄의 관련만 바꿈(손으로 고친 나머지는 그대로). 새 꼴이 아니면 그대로 */
export const withRelated = (reason, rel) => String(reason || '').replace(/^(\s*1\.[ \t]*관련[ \t]*:)[ \t]*[^\n]*/, (m, head) => `${head} ${String(rel || '').trim()}`);

/* 넣은 글의 1인칭·구어(「내가 필요한」「제가 쓸」「사 주세요」)는 품의에 넣지 않음 */
/* 주어만으로는 지우지 않음(「우리 반 채무 관계」「나는 기다립니다」「내가 가장 슬플 때」 같은 책 이름, 「소리 나는」), 「공동구매」도 그대로 */
const SUBJ = '(?:내가|제가|나는|저는|저희가|저희는|(?:우리|저희)\\s*반(?:에서|이|에|의)?|저희|우리가|우리는)';
// 「쓸 수 있는」「원하는 것을」처럼 뒤에 매인 말(것·수·때…)이 오면 이름의 일부
const BOUND = '(?!(?:것|수|때|곳|데|줄|만큼|만한)(?:[을를이가은는도만의]|\\s|$))';
const NEED = `(?:필요한|필요하는|쓸|쓰는|사용할|사용하는|사야\\s*할|살|구입할|구매할|주문할|사려는|사고\\s*싶은|원하는)\\s+${BOUND}`;
// 주어 없이 앞에 와도 뺄 만큼 뚜렷한 말(「쓸 만한 …」 같은 이름은 남게 「쓸·살」은 뺌)
const NEED_ALONE = `(?:필요한|필요하는|사용할|사야\\s*할|구입할|구매할|주문할|사려는|사고\\s*싶은)\\s+${BOUND}`;
const ASK_LONG = '(?:사\\s*주세요|사\\s*줘|구입해\\s*주세요|구매해\\s*주세요|주문해\\s*주세요|부탁(?:드립니다|합니다|해요)|필요해요|필요합니다|필요함)';
// 「구입·구매·주문·좀」은 띄어 쓴 때만 끝말로 봄(「공동구매」는 그대로)
const ASK_WORD = '(?:구입|구매|주문|부탁|좀)';
const LEAD_SUBJ_NEED = new RegExp(`^${SUBJ}\\s+${NEED}`), LEAD_NEED = new RegExp(`^${NEED_ALONE}`);
const TAIL_ASK = new RegExp(`(?:\\s*(?:좀\\s*)?${ASK_LONG}|\\s+(?:좀\\s+)?${ASK_WORD})\\s*$`);
// 끝말 앞 조사: 「을」은 받침 있는 글자 뒤, 「를」은 받침 없는 글자 뒤일 때만(「사과마을」「노을」「가을」의 「을」은 이름). 한글이 아니면(LED를) 둘 다
const hasBatchim = c => { const n = c.charCodeAt(0) - 0xAC00; return n >= 0 && n < 11172 ? n % 28 !== 0 : null; };
function cutAsk(t) {
  const u = t.replace(TAIL_ASK, '');
  return u === t ? t : u.replace(/(\S)\s*(을|를)$/, (m, c, p) => { const b = hasBatchim(c); return b == null || b === (p === '을') ? c : m; });
}
/* 품명: 앞의 「내가 필요한」·「제가 쓸」(주어 + 필요한), 뒤의 「사주세요」·「 구입」을 뺌(다 지워지면 그대로) */
/* 「1인당」「부스당」「시간당」「(1개당)」 같은 단가 단위 말은 품명이 아님(단가·단위 칸이 나타냄). 「강당·식당·사탕」은 이름이라 그대로 */
export const PER_UNIT = '인|명|팀|반|학급|학년|조|모둠|부스|개|장|권|박스|상자|세트|자루|통|팩|병|봉지|봉|시간|차시|회|건|일|대|벌|켤레|쌍|매|부|kg|EA|ea';
const PER = new RegExp(`(^|\\s)\\(?\\s*(?:\\d+\\s*)?(?:${PER_UNIT})\\s*당\\s*\\)?(?=\\s|$|[,.)])`, 'g');
export const dropPerUnit = name => String(name == null ? '' : name).replace(PER, '$1').replace(/\s+/g, ' ').trim();
export function plainItemName(name) {
  const s = String(name == null ? '' : name).trim();
  let t = dropPerUnit(s).replace(LEAD_SUBJ_NEED, '');
  for (let i = 0; i < 2; i++) t = t.replace(LEAD_NEED, '');
  for (let i = 0; i < 2; i++) t = cutAsk(t);
  t = t.trim();
  return t || s;
}
// 공문 글에서 빼는 주어: 「제가·저는·저희가」는 어디서나, 「내가·우리가」는 「필요한·구입할」처럼 사는 말과 함께일 때만
// (「내가 가장 슬플 때」 같은 책 이름, 「우리가 원하는 학교 만들기」「내가 쓰는 시 공모전」 같은 사업명), 「나는」(소리 나는)·「우리 반」은 빼지 않음
const ANY_SUBJ = new RegExp(`(^|\\s)(?:(?:제가|저는|저희가|저희는)\\s+(?:${NEED})?|(?:내가|우리가|우리는)\\s+${NEED_ALONE})`, 'g');
/* 제목·첫 문장·목적 같은 글: 「내가 (필요한)」 같은 1인칭 주어만 뺌(「구입」 같은 말은 그대로) */
export function plainOfficial(text) {
  const s = String(text == null ? '' : text);
  const t = s.replace(ANY_SUBJ, '$1').replace(/\s{2,}/g, ' ').trim();
  return t || s.trim();
}

/* 한글 파일(.hwpx)로 내보낼 문서: 제목, 1. 품의 사유, 2. 산출 내역 표, 예산 과목 */
export function purchaseDoc(form, draft) {
  const f = form || {}, d = draft || {};
  const items = cleanItems(f.items);
  const type = f.type || 'goods', v = hasVendor(f.items);
  const rows = [['품명', '규격', '단위', '수량', '단가', '금액', ...(v ? ['구입처'] : [])],
    ...items.map(it => [it.name, it.spec, unitOf(it, type), String(toNumber(it.qty)), won(toNumber(it.price)), won(itemAmount(it)), ...(v ? [String(it.vendor || '').trim()] : [])]),
    ['합계', '', '', '', '', won(sumItems(f.items)), ...(v ? [''] : [])]];
  const budget = f.budgetUnknown || blank(f.budget) ? '행정실 확인 필요' : String(f.budget).trim();
  const reason = String(d.reason || '');
  return {
    title: String(d.title || f.project || '품의').trim(),
    blocks: [
      // 사유 안에 「1. 관련」·「2.」 번호가 있어 머리말에는 번호를 붙이지 않음
      { type: 'h', text: '품의 사유' }, { type: 'p', text: d.reason || '' },
      { type: 'h', text: '산출 내역' }, { type: 'table', head: true, rows },
      // 사유에 이미 있으면(앱이 만든 사유) 다시 쓰지 않음, 손으로 고쳐 빠졌으면 씀
      ...(/산출 근거|구입 품목|지급 내역/.test(reason) ? [] : [{ type: 'p', text: `산출 근거: ${items.map(it => basisLine(it, type)).join(' / ')}` }]),
      ...(reason.includes('예산 과목') ? [] : [{ type: 'p', text: `예산 과목: ${budget}` }]),
      ...(/(^|\n)\s*붙임/.test(reason) ? [] : [{ type: 'p', text: attachText(attachLines(f)) }])
    ]
  };
}
