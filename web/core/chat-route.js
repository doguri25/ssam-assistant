/* 「쌤」 채팅의 글 → 할 일 (스펙 2026-11-06 D·F). 화면 없이 돌아감(시험).
   먼저 앱 규칙(낱말)으로 고르고(routeText), 분명하지 않거나 묻는 글(isQuestion)이면 쌤비서 도우미(chat-assist.js)가 AI로 답하고 할 일을 고름.
   「3번 …」은 행동특성 관찰 메모(parseMemo·maskMemo·memoLine) */
import { stripNames, maskContacts, maskStaff } from './privacy.js';
import { maskAccounts } from './redact.js';
import { stripPersonal } from './survey.js';
import { maskPersons, rosterLine } from './chat-names.js';
import { monthShift, yearShift } from './chat-data.js';

/* 할 일: [id, 이름(후보 버튼 글), AI에 주는 설명] */
export const INTENTS = [
  ['purchase', '품의 초안', '물품 구입·강사 수당·행사 운영 품의서 초안'],
  ['message', '쪽지 쓰기', '선생님들께 보내는 업무 안내 쪽지(메신저)'],
  ['letter', '가정통신문', '보호자께 보내는 가정통신문·안내장'],
  ['translate', '가정통신문 번역', '가정통신문을 베트남어·중국어·러시아어·영어로 번역'],
  ['gongmun', '공문 처리', '받은 공문의 제출 기한·할 일 정리'],
  ['minutes', '회의록', '협의회·회의 메모를 안건·협의·결정·할 일 회의록으로 정리'],
  ['docedit', '문서 다듬기', '한글(.hwpx) 문서를 넣고 공문체·짧게·맞춤법처럼 말로 고치기(모양 그대로)'],
  ['report', '결과 보고', '행사·사업 결과 보고서'],
  ['year', '연간계획', '업무 연간 운영 계획'],
  ['event', '행사계획', '운동회·학예회·현장체험학습 같은 행사 계획'],
  ['classplan', '학급운영계획', '학급 교육과정 운영 계획'],
  ['unit', '단원평가', '단원평가 채점·결과지'],
  ['activity', '활동지', '활동지·학습지 채점'],
  ['gr', '평가지 채점', '수행평가·서술형 평가지 채점과 평어, 전담 선생님이 한 과목을 여러 반에 한꺼번에'],
  ['pyeongeo', '교과 평어', '교과 성적 평어(성취기준별 문장)'],
  ['hk', '행동특성', '행동특성 및 종합의견'],
  ['cc', '창체', '창의적 체험활동 특기사항'],
  ['check', '기재 점검', '생기부 기재 점검: 쓰면 안 되는 말·부정 표현·이름·같은 문장·글자 수'],
  ['weekly', '주간학습안내', '다음 주 주간학습안내'],
  ['today', '오늘 수업', '오늘 수업·시간표'],
  ['progress', '진도표', '진도표·시수'],
  ['camp', '기초학력', '기초학력 지원(캠프·교실·수업) 수업 일정·출석 체크·관찰 기록·수업 확인서·출석부·결과 보고서'],
  ['budget', '예산 집행 현황', '품의 › 예산: 사업마다 예산·집행·예정·남은 돈·집행 마감'],
  ['idea', '수업 아이디어', '평가 › 활동지 › 수업 아이디어: 진도표 다음 차시로 수업 활동 아이디어 받기'],
  ['yearend', '학년말 마감', '학년말 마감 도우미: 생활기록부 글·기재 점검·평가·진도·기초학력 문서·연수·예산·공문·인수인계서·백업·새 학년도 점검표'],
  ['month', '한 달 달력', '한 달 달력: 학사일정·공문 기한·연수·예산 마감·기초학력 수업·쪽지 회신·회의 할 일을 한 달에'],
  ['training', '필수연수', '연수 › 내 필수연수(이수 기한·이수증)·연수 현황판(교직원 이수증 제출 체크)'],
  ['memo', '관찰 메모', '학생 번호로 행동특성 관찰 메모 남기기'],
  ['memoView', '메모 보기', '학생 번호의 관찰 메모 보기'],
  ['briefing', '오늘 할 일', '오늘 할 일·급한 일 모아 보기'],
  ['handover', '인수인계서', '업무 인수인계서 만들기'],
  ['multi', '다면평가', '교사 다면평가: 정량평가 점수 계산·근거자료, 정성평가 자기실적평가서'],
  ['aikey', 'AI 키', '설정 › AI 키 넣기·바꾸기'],
  ['aiLog', 'AI로 보낸 글', '설정 › AI의 「AI로 보낸 글」: 이 창을 켠 뒤 AI에 실제로 보낸 글·그림 보기(최근 20개)'],
  ['tour', '3분 둘러보기', '지금 자료는 그대로 두고 지어낸 체험용 자료로 쌤비서를 둘러보기(끝내면 원래 자료로)']
];
export const INTENT_IDS = INTENTS.map(i => i[0]);
export const intentLabel = id => (INTENTS.find(i => i[0] === id) || [])[1] || '';
export const LANGS = [['vi', '베트남어'], ['zh', '중국어(간체)'], ['ru', '러시아어'], ['en', '영어']];
export const langLabel = id => (LANGS.find(l => l[0] === id) || [])[1] || '';
const LANG_RE = [['vi', /베트남/], ['zh', /중국|중문|간체/], ['ru', /러시아/], ['en', /영어|영문|english/i]];
const langOf = t => (LANG_RE.find(([, re]) => re.test(t)) || [''])[0];
// 번역을 바라는 말: 언어 이름 바로 뒤 「~로·~으로」「~판·~버전」「~ 가정통신문·안내장」(「베트남어로」「영문으로」「중국어판」「러시아어 가정통신문」).
// 「영어 캠프 안내 가정통신문」「중국 문화 체험 행사 안내장」처럼 언어 낱말이 내용에만 있으면 번역이 아님(「번역」 낱말은 따로 셈)
const LANG_CUE = /(?:(?:베트남|중국|러시아)(?:어|문)?|영어|영문|중문|간체)\s*(?:으로|로|(?:판|버전)(?![가-힣])|가정\s*통신문|통신문|안내장|안내문)/;

// 부탁 꼴(「써 줄 수 있어요?」「만들어 주실래요?」「써 주시겠어요?」「해 줄래?」)도 명령 꼬리(검토 M1)
const PLEASE = '(?:줘요|줘|주세요|줄래요?|주라|주겠니|주실래요?|주시겠어요?|줄\\s*수\\s*있(?:어요|어|나요|을까요?|니)|주실\\s*수\\s*있(?:어요|나요|을까요?))';
// 고치는 말 뒤가 부탁 꼬리뿐(글 끝): 「다듬어 줘」「교정 부탁드려요」「봐 줄래?」. 「교정 부탁 쪽지 써 줘」「다듬기 연수 안내 …」처럼 다른 글이 이어지면 그 글의 글감
const FIX_END = `\\s*(?:좀\\s*)?(?:${PLEASE}|요|봐|볼래|부탁(?:해요?|합니다|드려요|드립니다)?)?\\s*[.!?~]*$`;

/* 낱말 규칙: [할 일, 낱말, 무게]. 한 할 일에서 맞은 무게 중 큰 것만 셈 */
const RULES = [
  ['purchase', /품의/, 3], ['purchase', /구입|구매|사\s*(?:려고|야\s*해|고\s*싶)|주문/, 1.5],
  // 「알코올램프 10개 사야 돼」「색종이 20묶음 살 거야」「복사용지 5박스 구입」「물품 주문해야 해」: 수량·물품과 사는 말이 함께면 품의
  ['purchase', /\d+\s*(?:개|권|박스|상자|세트|통|병|자루|묶음|팩|봉|롤|대|장|ea|EA)(?![가-힣]).{0,20}(?:사(?:야|려|고|자|$|\s)|살\s*(?:거|것|게|래)|구입|구매|주문)|물품\s*(?:구입|구매|주문|사|살)|(?:구입|구매|주문)\s*(?:해야|하려|할\s*거|하고\s*싶)/, 3],
  ['message', /쪽지|메신저/, 3], ['message', /쪽지\s*로/, 3.5], ['message', /선생님들?(?:께|에게)\s*(?:안내|알려)/, 2], ['message', /선생님들?(?:께|에게|한테)\s*(?:안내|알려|공지|전달)/, 3],
  ['letter', /가정\s*통신문|통신문|안내장/, 3], ['letter', /(?:통신문|안내장)\s*으로/, 3.5], ['letter', /(?:학부모|보호자|부모님)(?:께|에게)?\s*(?:안내|알림|알려)/, 2.5],
  // 「학부모님께 … 안내문 보내야 해」「안내문 써 줘」: 안내문은 가정통신문(선생님들께 보내는 안내는 쪽지)
  ['letter', /(?:학부모|보호자|부모)\s*님?(?:께|에게|한테)?.{0,30}(?:안내문|알림장|통신문)/, 3.5], ['letter', /안내문|알림장/, 2.5],
  // 「공문체」는 공문이 아니라 글 꼴(「공문체로 쪽지 써 줘」「한글 파일 공문체로」)
  ['gongmun', /공문(?!체)/, 2.5], ['gongmun', /공문\s*(?:처리|정리|기한|목록)/, 3.5],
  // 회의록: 「회의록·협의록」은 분명함. 「협의회 내용·결과」「회의 결과 정리」는 다른 글의 글감일 때가 많아 약하게(「협의회 결과 보고서」「… 안내 쪽지·가정통신문」은 그 일),
  // 글이 그 말로 끝나면(「회의 내용 정리해 줘」) 회의록(MINUTES_END). 여러 줄 글은 첫 줄에서만 셈(HEAD_IDS)
  ['minutes', /회의록|협의록|협의회\s*록/, 4], ['minutes', /협의회\s*(?:내용|결과)|회의\s*(?:내용|결과)\s*(?:정리|써|만들)/, 2],
  // 문서 다듬기: 「문서·한글 파일 … 다듬·고쳐·맞춤법」「공문체로 바꿔」
  ['docedit', /(?:문서|한글\s*(?:파일|문서)|hwpx?)(?:[^\n]{0,14})(?:다듬|고쳐|손봐|교정|맞춤법)|문서\s*다듬기|공문체로\s*(?:바꿔|고쳐|다듬)/i, 4],
  // 「한글 파일 공문체로」(가진 파일을 고치는 말)는 그 말로 글이 끝날 때만(FIX_END). 「이 공문 맞춤법 고쳐 줘」 같은 말은 DOC_FIX(scoreOf)
  ['docedit', new RegExp(`(?:문서|한글\\s*(?:파일|문서)|hwpx?)[^\\n]{0,14}공문체로?${FIX_END}`, 'i'), 4],
  ['report', /결과\s*보고|보고서/, 3], ['report', /결과\s*보고(?:서)?\s*로/, 3.5],
  ['year', /연간\s*(?:업무\s*)?(?:운영\s*)?계획|업무\s*계획/, 3],
  ['event', /행사\s*계획|(?:운동회|학예회|체험\s*학습|수학여행|발표회|축제|행사)\s*(?:운영\s*)?계획/, 3.5], ['event', /운동회|학예회|체험\s*학습|수학여행|발표회/, 1.5], ['event', /행사/, 1],
  ['classplan', /학급\s*(?:운영|교육과정)\s*(?:운영\s*)?계획/, 4],
  ['unit', /단원\s*평가/, 3], ['activity', /활동지|학습지/, 3],
  ['gr', /평가지\s*채점|수행\s*평가|서술형/, 3],
  // 전담 모드(2026-12-22): 여러 반 평어·수행평가는 평가지 채점(「전담 시수」는 진도표)
  ['gr', /전담\s*(?:교사\s*|선생님\s*)?모드|^(?![\s\S]*(?:쪽지|메시지|통신문|안내장|품의|공문|기안|회의|활동지|학습지|단원\s*평가|계획서|보고서))[\s\S]*?(?:(?:전담|여러\s*반|\d+\s*개\s*반)[^\n]{0,24}(?:평어|채점|수행\s*평가)|(?:평어|채점|수행\s*평가)[^\n]{0,24}(?:전담|여러\s*반|\d+\s*개\s*반))/, 4.5],
  ['unit', /채점/, 1], ['activity', /채점/, 1], ['gr', /채점/, 1],
  ['pyeongeo', /교과\s*평어|성취\s*기준|세특|세부\s*능력|교과\s*(?:학습\s*)?발달\s*상황/, 3], ['pyeongeo', /평어/, 2],
  ['hk', /행특|행동\s*특성|종합\s*의견/, 3],
  ['cc', /창체|창의적\s*체험|자율\s*활동|동아리\s*활동|진로\s*활동/, 3],
  ['check', /기재\s*점검|(?:생기부|학생부|생활\s*기록부)\s*점검|기재\s*요령|쓰면\s*안\s*되는\s*(?:말|표현|낱말|단어)|금지어/, 4],
  // 줄임말 「주안」은 낱말 처음이나 「다음·이번·1학기 …」 뒤에서만(「제주안내문」「경주안내문」「음주안전」은 아님)
  ['weekly', /주간\s*학습|주학|다음\s*주\s*안내|(?:(?<![가-힣])|(?<=다음|이번|지난|저번|학기|학년|학급)|(?<=(?<![가-힣])금))주안(?![점전])/, 3.5],
  ['today', /오늘\s*(?:수업|시간표)/, 3.5],
  // 학급 손보기(2026-11-18): 교체·보강·수업 메모는 오늘 수업, 전담·시수만 교과는 진도표·시수
  ['today', /교체\s*수업|수업\s*교체|보강\s*(?:넣|기록|체크|수업)|수업\s*메모|\d\s*교시\s*(?:수업\s*)?(?:완료|체크)/, 3.2], ['progress', /(?:교과\s*)?전담\s*(?:시수|시간|교과|수업|체크)|시수만/, 3],
  // 예산 집행 현황(품의 › 예산) — 「예산 과목」(품의 칸)은 아님
  ['budget', /예산\s*(?:집행|현황|탭|얼마|남)|남은\s*예산|집행\s*(?:률|현황|마감)|사업별\s*예산|불용\s*(?:액|예산)/, 3.6],
  // 「학년말 성적 처리 안내」 같은 글은 아님 — 마감·정리·점검을 같이 말할 때만
  ['yearend', /학년\s*말\s*(?:마감|정리|점검)|학기\s*말\s*(?:마감|정리)|마감\s*도우미|생기부\s*마감|생활\s*기록부\s*마감|학년\s*마무리/, 3.4],
  ['month', /한\s*달\s*(?:달력|일정|기한)|(?:이번|다음|지난|이)\s*달\s*(?:일정|달력|기한|할\s*일|스케줄)|월간\s*(?:달력|일정)|달력\s*(?:보여|열어|볼래|보기)/, 3.4], ['month', /(?:^|[^\d])(?:1[0-2]|[1-9])\s*월\s*(?:일정|달력|학사\s*일정|기한|할\s*일)/, 3.2], ['month', /달력/, 2.4],
  ['idea', /수업\s*아이디어|수업\s*활동\s*(?:추천|아이디어|구상)|수업\s*구상/, 3.6],
  ['progress', /진도표|시수/, 3], ['progress', /진도/, 2],
  // 기초학력(교과) 캠프: 「캠프 출석」, 캠프 + 출석·관찰·수업 확인서·보고서는 결과 보고·행특보다 앞섬. 「영어 캠프 안내 가정통신문」은 캠프가 아님
  ['camp', /(?:기초\s*학력|교과)\s*캠프/, 3.5], ['camp', /기초\s*학력\s*(?:출석|관찰|수업\s*(?:일정|확인)|일정|확인서|출석부|프로그램)/, 4.5], ['camp', /기초\s*학력|출결|출석\s*체크|출석부/, 2], ['camp', /캠프\s*출석|(?:기초\s*학력|교과)\s*캠프.{0,20}(?:출석|관찰|수업\s*확인|결과\s*보고|보고서|일정|기록)/, 4.5],
  ['briefing', /브리핑|오늘\s*(?:할\s*일|할일|일정)|할\s*일\s*(?:알려|보여|뭐|있)|급한\s*(?:일|것|거)|챙길\s*(?:일|것|거)|오늘\s*(?:뭐|무엇|뭘)\s*(?:를\s*)?(?:해야|하면|할까|하지|하나)/, 4],
  ['handover', /인수\s*인계|인계서/, 4],
  ['training', /필수\s*연수|의무\s*연수|법정\s*(?:연수|교육)|이수증|수료증|연수\s*(?:현황|이수)|이수\s*(?:현황|율)/, 3.2],
  // 교사 다면평가: 「정량평가」「정성평가」「자기실적평가서」도. 쪽지·가정통신문·단원평가·평어·결과 보고서 낱말(3)이 함께 있으면 그 탭이 앞섬
  ['multi', /다면\s*평가|자기\s*실적\s*평가|정량\s*평가|정성\s*평가/, 2.8],
  ['aikey', /(?:AI|ai|Ai|에이아이)\s*(?:키|설정)|API\s*키|api\s*key|키\s*(?:넣|바꾸|바꿔|설정|등록)/i, 4],
  // AI로 보낸 글: 「AI로·AI에(뭐·무엇을) 보낸·보냈」, 글 전체가 「보낸 글·내용(보기·보여 줘)」. 「쪽지 보낸 글」「어제 보낸 가정통신문」처럼 다른 일을 보낸 것은 그 일
  ['aiLog', /(?:^|[^a-z])(?:ai|에이아이|인공\s*지능|클로드|claude|제미나이|gemini|chatgpt|챗\s*gpt|gpt|지피티)\s*(?:으로|로|에게|에|한테|쪽으로|쪽에)?\s*(?:(?:뭐가|뭐|뭘|무엇|무얼|어떤\s*(?:글|것|거|내용))\s*(?:을|를|이|가)?\s*)?(?:보낸|보냈)(?![가-힣]*\s*(?:가정\s*통신문|통신문|평어|공문|회신|보고서|쪽지|품의|계획서|안내장|문서|메일|편지|행특|세특))/i, 4.5],
  ['aiLog', /^보낸\s*(?:글|내용|것|거|기록)(?:\s*(?:보기|봐|볼래|보자|보여\s*(?:줘|주세요|줄래요?)|확인|목록|알려\s*(?:줘|주세요)))?\s*[.?!~]*$/, 4.5],
  ['translate', /번역/, 4],
  // 3분 둘러보기: 「둘러보기·둘러볼래」, 글 전체가 「(앱) 체험(하기·해 볼래·모드·시작)」. 「현장체험학습」「창의적 체험활동」「숲 체험 안내 …」는 아님
  ['tour', /둘러\s*보(?:기|자|고\s*싶|려고)|둘러\s*볼(?:래|게|까)|둘러\s*봐/, 4],
  ['tour', /^(?:(?:앱|쌤비서|쌤)\s*)?체험(?:\s*(?:하기|해\s*볼래요?|해\s*보기|해\s*볼게요?|해\s*보자|모드|시작(?:하기)?|해\s*(?:줘|주세요)|할래요?))?\s*[.!~]*$/, 4.5]
];
const SURE = 2.5, GAP = 1; // 이만큼 이상이고 둘째보다 GAP 이상 앞서면 분명함
// 여러 줄 글에서 명령 줄(첫 줄, 메모 뒤 끝 줄 — cmdLine)에서만 세는 할 일: 「쪽지 써 줘\n… 회의록 열람 안내」「가정통신문 써 줘\n… 한글 파일을 고쳐서 …」는 그 일
const HEAD_IDS = ['minutes', 'docedit'];
// 「회의 내용 정리해 줘」「협의회 결과 써 줘」: 명령 꼬리를 뺀 글이 회의·협의회 내용·결과로 끝나면 회의록(「협의회 결과 보고서 써 줘」는 아님)
const MINUTES_END = /(?:협의회|회의)\s*(?:내용|결과)(?:\s*(?:을|를))?(?:\s*정리(?:하기)?)?$/;
// 「이 공문·가정통신문·보고서 맞춤법 고쳐 줘」「공문 다듬어 줘」(가진 글을 고치는 말 — 공문 처리·가정통신문 쓰기가 아님)는 그 말로 글이 끝날 때만(FIX_END):
// 「가정통신문 교정 부탁 쪽지 써 줘」「공문 다듬기 연수 안내 쪽지 써 줘」「공문 맞춤법 확인 안내 쪽지」「안내장 맞춤법 확인 후 발송」은 넣을 내용.
// 문서 다듬기는 한글 파일만 받아서 글은 넘기지 않음 — 그래서 text(공문·통신문 …)는 한 줄 글일 때만(여러 줄 글이면 그 공문·통신문은 붙여 넣은 글: 가정통신문·공문 처리가 받음),
// file(이거·이것·파일)은 한글 문서 파일을 함께 넣었을 때만(글만 쓴 「이거 좀 다듬어 줘」는 앞 대화를 아는 채팅 도우미가 받음)
const fixOf = (obj, head = '') => new RegExp(`${head}(?:${obj})\\s*(?:을|를|의)?\\s*(?:(?:맞춤법|띄어\\s*쓰기)(?:\\s*(?:과|와|이랑|하고|및|·|,)?\\s*(?:맞춤법|띄어\\s*쓰기))?\\s*(?:을|를|좀|만|도)?\\s*(?:고쳐|봐|검사(?:해)?|점검(?:해)?|다듬(?:어|기)?|교정(?:해)?|손봐)|(?:좀\\s*)?(?:다듬(?:어|기)?|교정(?:해)?|손봐))${FIX_END}`, 'i');
// text는 그 말만 쓴 한 줄일 때(「이 공문 다듬어 줘」) — 「…협조 바랍니다. 이 공문 다듬어 줘」처럼 붙여 넣은 글과 한 줄이면 그 글을 받는 공문 처리·가정통신문 쪽
const DOC_FIX = { text: fixOf('공문|가정\\s*통신문|통신문|안내장|보고서', '^(?:(?:이|위|그|첨부한?|올린|넣은|받은)\\s*)?'), file: fixOf('파일|이거|이것') };
/* 한 줄로 이은 글 → { 할 일: 무게 }. 한 할 일에서 맞은 무게 중 큰 것만.
   o.paste: 여러 줄 글(붙여 넣은 글이 함께 있음), o.docFile: 한글 문서 파일을 함께 넣음 */
function scoreOf(t, o = {}) {
  const scores = {};
  for (const [id, re, w] of RULES) if (re.test(t)) scores[id] = Math.max(scores[id] || 0, w);
  if (((!o.paste || o.docFile) && DOC_FIX.text.test(t)) || (o.docFile && DOC_FIX.file.test(t))) scores.docedit = Math.max(scores.docedit || 0, 4);
  if (MINUTES_END.test(trimTail(t))) scores.minutes = Math.max(scores.minutes || 0, 3);
  // 번역: 언어 낱말 + 번역을 바라는 말(「번역」「베트남어로」「영문으로」「러시아어 가정통신문」)이면 번역(가정통신문보다 앞섬)
  const lang = langOf(t);
  if (lang && (/번역/.test(t) || LANG_CUE.test(t))) scores.translate = 5;
  // 다면평가 낱말은 글감일 때가 많음: 쪽지·가정통신문·단원평가·평어·결과 보고서 같은 글 넣는 일이 분명하면 그 일(「다면평가 위원회 안내 쪽지」)
  if (scores.multi && ['message', 'letter', 'unit', 'pyeongeo', 'report', 'gr', 'gongmun', 'purchase'].some(id => (scores[id] || 0) >= 3)) scores.multi = 1;
  // 붙여 넣은 여러 줄 글(공문·회의 메모)의 보강·교체·전담 낱말은 글감 — 오늘 수업·진도표는 예전 규칙(「오늘 수업」「진도표·시수」)으로만
  if (o.paste) {
    if (scores.today) { if (/오늘\s*(?:수업|시간표)/.test(t)) scores.today = 3.5; else delete scores.today; }
    if (scores.progress) { if (/진도표|시수/.test(t)) scores.progress = 3; else if (/진도/.test(t)) scores.progress = 2; else delete scores.progress; }
  }
  // 화면으로 가기만 하는 일(예산·연수·학년말·수업 아이디어·오늘 수업·진도표)은 글을 쓰는 일(쪽지·가정통신문·공문·보고서·품의·회의록·행사)이 분명하면 물러남 — 넘길 글을 잃지 않게
  const NAV_IDS = ['budget', 'training', 'yearend', 'idea', 'today', 'progress', 'month'];
  if (['message', 'letter', 'gongmun', 'report', 'purchase', 'minutes', 'event'].some(id => (scores[id] || 0) >= 2.5)) for (const id of NAV_IDS) if (scores[id] && scores[id] < 4) scores[id] = 1;
  // 다른 메뉴 일(인수인계서·주간학습안내·연간계획·기재 점검·평어·채점·기초학력·다면평가…)이 분명해도 물러남(「인수인계서에 연수 현황 넣어 줘」)
  if (['handover', 'weekly', 'year', 'classplan', 'check', 'pyeongeo', 'hk', 'cc', 'gr', 'unit', 'activity', 'camp', 'multi'].some(id => (scores[id] || 0) >= 2.5)) for (const id of NAV_IDS) if (scores[id] && scores[id] < 4) scores[id] = 1;
  // 「오늘 할 일 안내 쪽지 써 줘」「급한 일 있어 조퇴한다고 쪽지 써 줘」: 글을 써 달라는 말이 분명하면 할 일 낱말은 넣을 내용(두 가지 일이면 splitJobs가 먼저 나눔)
  if (scores.briefing && MAKE.test(t) && WRITE_IDS.some(id => (scores[id] || 0) >= 3)) scores.briefing = 1;
  // 붙여 넣은 여러 줄 글도 화면 가기로 보내지 않음(글이 사라짐)
  if (o.paste) for (const id of ['budget', 'training', 'yearend', 'idea', 'month']) if (scores[id]) scores[id] = Math.min(scores[id], 1);
  return scores;
}
/* 분명히 앞선 할 일(SURE 이상, 둘째보다 GAP 이상) 또는 null */
const sureTop = scores => {
  const r = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return r.length && r[0][1] >= SURE && r[0][1] - (r[1] ? r[1][1] : 0) >= GAP ? r[0][0] : null;
};
// 명령 꼴 줄: 부탁 꼬리(「써 줘」「정리해 주세요」「고쳐 줘」)가 있거나 할 일 낱말만 있는 줄(「가정통신문」「공문 처리:」)
const asks = l => TAIL.test(l) || REQUEST.test(l) || LEAD.test(`${l}\n`);
// 메모 뒤 끝 줄 명령은 더 좁게(안내·쪽지 글의 끝인사 줄 「첨부한 회의록 확인 부탁드려요」「회의록 작성은 ○○○ 선생님께 부탁드려요」「한글 파일 맞춤법 확인 부탁드려요」는 넣을 글):
// 회의록은 그 줄이 「(위 내용·이 메모·3학년 협의회) 회의록(으로) 써·정리해·만들어·작성해 (줘)」나 「회의록」뿐일 때,
// 문서 다듬기는 그 줄이 「(이·위·첨부한) 한글 파일·한글 문서·hwp·문서 (맞춤법)(공문체로) 다듬어·고쳐·바꿔·봐·점검해 (줘·주세요)」나 「문서 다듬기」뿐일 때 —
// 「제출 전 한글 파일 양식에 맞게 고쳐 주세요」「hwp 파일 맞춤법 꼭 봐 주세요」처럼 다른 말이 든 줄, 「… 교정 부탁드립니다」 같은 끝인사는 읽는 사람에게 하는 말.
// 붙여 넣은 글 뒤 「공문체로 바꿔 줘」「이 통신문 다듬어 줘」는 그 글을 고쳐 달라는 말이라 문서 다듬기(한글 파일만 받음)가 아님 — 파일을 함께 넣었으면(docFile) 이거·공문 …도
const docTail = obj => new RegExp(`^(?:(?:이|위|그|첨부한?|올린|넣은)\\s*)?(?:${obj})\\s*(?:을|를|의)?\\s*(?:(?:맞춤법|띄어\\s*쓰기)(?:\\s*(?:과|와|이랑|하고|및|·|,)?\\s*(?:맞춤법|띄어\\s*쓰기))?\\s*(?:을|를|좀|만|도)?\\s*)?(?:공문체로\\s*)?(?:좀\\s*)?(?:다듬(?:어|기)?|고쳐|손봐|교정(?:해)?|바꿔|봐|검사(?:해)?|점검(?:해)?)?\\s*(?:${PLEASE}|요|부탁해)?\\s*[.!?~]*$`, 'i');
const DOC_WORDS = '문서|한글\\s*(?:파일|문서)|hwpx?(?:\\s*파일)?';
// 파일 없이 글만 보낼 때 끝 줄은 한글 파일·hwp를 이름으로 말해야(「이 문서·위 문서 다듬어 줘」는 바로 위에 쓴 글 — 채팅 도우미가 받음) — 메뉴 이름 「문서 다듬기」만은 그 탭
const FILE_WORDS = '한글\\s*(?:파일|문서)|hwpx?(?:\\s*파일)?';
const TAIL_CMD = {
  menu: /^문서\s*다듬기\s*[.!?~]*$/,
  minutes: new RegExp(`^(?:(?:위|윗|앞|이|이번|오늘|방금|이거|이것|그거|내용|메모|글|것|거|\\d{1,2}\\s*학년|학년|교과|부서|협의회|회의)\\s*(?:의|을|를|으로|로)?\\s*){0,4}(?:회의록|협의록)\\s*(?:으로|로|을|를)?(?:\\s*(?:좀\\s*)?(?:써|정리해|만들어|작성해)\\s*(?:${PLEASE})?)?\\s*[.!?~]*$`),
  docedit: docTail(FILE_WORDS),
  doceditFile: docTail(`${DOC_WORDS}|파일|이거|이것|공문|가정\\s*통신문|통신문|안내장|보고서`)
};
// 읽는 사람에게 쓴 안내·쪽지 글: 부르는 말(「선생님들께」「○○ 선생님」「여러분」「선생님들께서는」「안녕하세요」)이 있거나 첫 줄이 안내 제목(「… 제출 안내」「… 알림」) —
// 그 끝 줄 「한글 파일 맞춤법 점검해 주세요」는 읽는 선생님들께 하는 말(문서 다듬기로 보내면 안내 글이 사라짐)
const READERS = /님들?\s*(?:께|에게|한테|[,!~]*$)|께서|선생님들|여러분|안녕하(?:세요|십니까)/;
const NOTICE_HEAD = /(?:안내|알림|공지|협조|요청|모집)(?:\s*(?:드립니다|합니다|입니다|드려요))?\s*[.!:]*$/;
const tailCmd = (id, lines, o) => {
  const last = lines[lines.length - 1];
  if (id === 'minutes') return TAIL_CMD.minutes.test(last);
  return ((o.docFile ? TAIL_CMD.doceditFile : TAIL_CMD.docedit).test(last) || TAIL_CMD.menu.test(last)) && !lines.some(l => READERS.test(l)) && !NOTICE_HEAD.test(lines[0]);
};
/* 여러 줄 글(줄 목록)의 회의록·문서 다듬기 명령 줄 → { tail(끝 줄인가), scores(그 줄의 무게) } 또는 null.
   첫 줄이 그 명령이면(「회의록 정리해 줘\n…」) 첫 줄. 메모를 먼저 쓰고 끝 줄에 그 명령만 써도(「…\n회의록 써 줘」「…\n위 내용 회의록으로 정리해 줘」 — TAIL_CMD) 그 줄 —
   첫 줄이 다른 일 명령이면(「쪽지 써 줘\n…\n회의록 정리해서 보내 주세요」「가정통신문\n…」) 끝 줄은 넣을 글. o.docFile: 한글 문서 파일을 함께 넣음 */
function cmdLine(lines, o = {}) {
  if (lines.length < 2) return null;
  const p = { ...o, paste: true }, head = scoreOf(lines[0], p);
  if (HEAD_IDS.includes(sureTop(head))) return { tail: false, scores: head };
  const last = lines[lines.length - 1], tail = scoreOf(last, p), top = sureTop(tail);
  if (HEAD_IDS.includes(top) && tailCmd(top, lines, o) && !(sureTop(head) && asks(lines[0]))) return { tail: true, scores: tail };
  return null;
}

/* 명령 꼬리(「써 줘」「만들어 주세요」「해 줘」…)와 맨 끝 마침표 — 부탁 꼴(PLEASE)은 RULES 위 */
const TAIL = new RegExp(`(?:^|\\s)(?:좀\\s*)?(?:써|만들어|작성해|올려|해|부탁해|짜|정리해|보내|열어|보여|처리해|넣어|챙겨|알려)\\s*(?:${PLEASE}|봐|볼래|요)?\\s*[.!?~]*\\s*$|(?:^|\\s)부탁(?:해요|합니다|드려요)?\\s*[.!?~]*\\s*$`);
const HEAD = /^(?:좀\s*)?(?:써|만들어|작성해|올려|부탁해)\s*(?:줘|주세요|줄래요?)?\s*[:,.]?\s*/;
const trimTail = t => { let s = String(t || '').trim(), p; do { p = s; s = s.replace(TAIL, '').trim(); } while (s !== p && s); return s.replace(/[\s,.:;·]+$/, '').replace(/^[\s,.:;·]+/, '').replace(HEAD, ''); };
/* 할 일 낱말을 뺀 남은 글 (내용이 있는지 보려고) */
const KW = {
  purchase: /품의\s*(?:서|초안)?(?:\s*초안)?/g, message: /(?:안내\s*)?쪽지(?:로|를|\s*초안)?/g, letter: /가정\s*통신문(?:으로|을|\s*초안)?|안내장(?:으로|을)?/g,
  gongmun: /공문(?:\s*처리)?(?:을|으로)?/g, report: /결과\s*보고(?:서)?(?:를)?/g,
  // 회의록: 「3학년 협의회 회의록 보여 줘」「지난주 회의 내용 다시 정리」의 낱말(남은 글이 짧으면 메모가 아님 — MEMO_MIN)
  minutes: /(?:회의록|협의록)(?:으로|을|를)?|협의회|회의|내용|결과|정리|열어|보여|다시|지난\s*주|이번\s*주|어제|오늘/g
};
// 기간·제출 말(「다음 주·이번 달·11월·2학기·내일까지·아직 안 낸·낼·제출할」)도 보는 말(「다음 주 공문 기한」「11월 가정통신문 다시 보기」는 넣을 글이 아님)
const VIEW_W = /기한|예전|이전|마감|목록|확인|정리|보기|쓰기|보여|보자|열어|열기|다시|이어서|이어|쓰던|쓴|지난|보낸|받은|밀린|남은|급한|이번\s*주|오늘|어제|거|것|좀|(?:이번|다음|지난|저번)\s*(?:달|주)|저번(?:에)?|\d{1,2}\s*월(?:에)?|[12]\s*학기|내일|모레|까지|아직|안\s*낸|낼|제출할|내야\s*할/g;
// 품의: 쓰던 품의·최근 작성·저장한 템플릿을 보거나 다시 여는 말(「쓰던 품의 이어서」「최근 품의 보여 줘」「저장한 품의 템플릿」)
const PC_VIEW = /최근|작성(?:한|했던)?|템플릿|양식|저장(?:한|된|해\s*둔)?|기록|내역|쓰는|불러(?:와|오기)?|전에|(?:^|\s)새로?(?=\s|$)/g;
/* 쓰던 것을 고치거나 다시 보는 말(「품의 수정해 줘」「한글 파일로 내려받아 줘」「어제 만든 가정통신문」): 넣을 글이 아님.
   낱말(띄어쓰기)째로만 봄 — 「복사지·수정테이프·인쇄용지·클리어 파일」은 물건 이름. 「취소·변경」 같은 이름씨는 글 끝에서만(「시간 변경 안내 쪽지」는 넣을 내용) */
const EDIT_N = '수정|삭제|취소|복사|인쇄|출력|저장|변경|교정|다운로드|다운';
const EDIT_END = new RegExp(`^(?:${EDIT_N})$`);
const EDIT_W = new RegExp(`^(?:(?:${EDIT_N})(?:을|를)?(?:해|했던|한|할|하(?:고|기|게|려|려고|는|자|면|여))(?:야|서|요|줘|둔)?|(?:지워|바꿔|고쳐|내려받아|다운받아|뽑아|없애|되돌려)(?:야|서|요|줘|봐)?|(?:지우|바꾸|고치|내려받|다운받|없애|되돌리)(?:고|기|게|려|려고|는|자|면)|(?:지울|바꿀|고칠|내려받을)(?:래|게)?|만든|만들었던|만들어둔|아까|짧게|길게|간단하게|간단히)$`);
// 고치는 말이 있을 때만 빼는 말(무엇을·어떻게)
const EDIT_OBJ = /^(?:(?:한글|한컴|워드|pdf|hwpx?|엑셀|파일|제목|본문|내용|글|문구|문장|초안|날짜|금액|단가|수량|품목|사유|이거|그거|이것|그것|처음)(?:을|를|은|는|이|가|도|만|의|로|으로|에|에서|부터)?|이|그|더|좀|다시|새로|전부|모두|다|을|를|은|는|가|도|만|의|로|으로|에|에서|해|돼|싶어|싶어요|싶은데)$/i;
const wordsOf = s => s.replace(/(내려|다운)\s+받/g, '$1받').split(/\s+/).map(meat).filter(Boolean);
/* 글(s)에서 할 일 낱말(kw)과 고치는 말을 뺀 남은 글. 고치는 말이 없으면 할 일 낱말만 뺌 */
function leftOf(s, kw) {
  const b = s.replace(new RegExp(`\\s*${PLEASE}\\s*[.!?~]*$`), ''), rest = s.replace(kw, ' ');
  const ws = wordsOf(b.replace(kw, ' ')), last = wordsOf(b).pop() || '', end = EDIT_END.test(last);
  if (!end && !ws.some(w => EDIT_W.test(w))) return rest;
  return ws.filter((w, i) => !(EDIT_W.test(w) || EDIT_OBJ.test(w) || (end && i === ws.length - 1))).join(' ');
}
const MEMO_MIN = 15; // 한 줄 글은 회의록 낱말을 빼고 이만큼 넘게 남아야 메모(줄을 바꿔 쓴 글은 내용이 있으면 메모)
// 글 앞의 「가정통신문 써 줘」「쪽지:」「공문 처리」+줄바꿈 (뒤에 내용이 이어질 때)
const LEAD_W = '(?:가정\\s*통신문|안내장|(?:안내\\s*)?쪽지|공문(?:[ \\t]*처리)?|결과\\s*보고(?:서)?|회의록|협의록)';
const LEAD_V = '[ \\t]*(?:좀[ \\t]*)?(?:써|만들어|작성해|처리해|정리해|부탁해)[ \\t]*';
const LEAD = new RegExp(`^${LEAD_W}(?:${LEAD_V}(?:줘|주세요|줄래요?)?)?[ \\t]*(?:[:,.][ \\t]*\\n?|\\n)\\s*|^${LEAD_W}${LEAD_V}(?:줘|주세요|줄래요?)[ \\t]*[:,.]?\\s*`);
const meat = s => String(s || '').replace(/[^가-힣a-zA-Z0-9]/g, '');
// 줄마다 빈칸만 정리(줄바꿈은 살림: 공문·안내 글은 줄로 나뉘고, 전화번호 줄만 빼려면 줄이 남아야 함). 엑셀에서 복사한 표의 탭도 살림 — 탭이 빈칸이 되면 「색연필⇥10⇥5000」의 수량·단가 칸을 못 나눔
const tidy = s => String(s || '').replace(/\r\n?/g, '\n').split('\n').map(l => l.replace(/[ \u00a0]+/g, ' ').replace(/ ?\t ?/g, '\t').replace(/^ | $/g, '')).map(l => (/^\s*$/.test(l) ? '' : l)).join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
/* 여러 줄 글의 첫 줄·끝 줄이 시키는 말뿐이면(「이거 품의해줘」「위 내용으로 쪽지 써 줘」) 그 줄은 넣을 내용이 아님 */
const CMD_FILL = /(?:^|\s)(?:이거|이것|이|위|위에|아래|다음|여기|내용|글|표|품목|물품|목록|자료|거|것|그대로)(?:들)?(?:으로|로|을|를|은|는|의|대로)?(?=\s|$)/g;
function dropCmd(t, kw) {
  const ls = t.split('\n'), cmd = l => { const x = l.replace(kw, ' '); return x !== l && !meat(trimTail(x.replace(CMD_FILL, ' ').replace(CMD_FILL, ' '))); };
  if (ls.length > 1 && cmd(ls[0])) ls.shift(); else if (ls.length > 1 && cmd(ls[ls.length - 1])) ls.pop();
  return ls.join('\n').replace(/^\n+|\n+$/g, '');
}
/* 앞에 쓴 것을 가리키는 한 줄 글(「그거 말고 쪽지로 써 줘」「아까 그 쪽지에 준비물 추가해 줘」「방금 그 가정통신문 제목 바꿔 줘」) — 그 말을 새 글의 내용으로 넣지 않게.
   → 'edit'(쓰던 것을 고치는 말: 그 탭만 엶) | 'that'(앞 대화의 내용: 앞 대화를 아는 채팅 도우미가 옮김) | '' (내용이 있음) */
const NOUN = '(?:가정\\s*통신문|통신문|안내장|안내문|쪽지|품의(?:서)?|회의록|결과\\s*보고(?:서)?|보고서|공문)';
const BEFORE = '(?:아까|방금|조금\\s*전|좀\\s*전|앞에|위에)(?:에)?';
const THAT = new RegExp(`^(?:아니(?:요|야)?[,\\s]+)?(?:(?:그거|그것|그걸|이거|이것|이걸|저거)|(?:${BEFORE}|그|이|앞|위)\\s*(?:(?:그|쓴|한|만든|말한|보낸|적은|넣은)\\s*)?(?:거|것|내용|글|말)|${BEFORE}(?:\\s*(?:그|쓴|만든|한|보낸|올린|작성한))?(?=\\s))\\s*(?:말고|대신에?|을|를|으로|로|은|는|도)?(?=\\s|$)\\s*`);
const MY = new RegExp(`^(?:아니(?:요|야)?[,\\s]+)?(?:${BEFORE}\\s*(?:(?:그|쓴|만든|한|보낸|올린|작성한)\\s*)?|(?:그|이)\\s+)${NOUN}(?!\\s*(?:으로|로)(?:\\s|$))`);
const EDITS = new RegExp(`(?:추가|수정|변경|삭제|교정)\\s*(?:해|좀)?\\s*(?:${PLEASE}|요)?\\s*[.!?~]*$|(?:고쳐|바꿔|빼|줄여|늘려|다듬어|넣어|지워|더해)\\s*(?:${PLEASE}|요|봐)?\\s*[.!?~]*$`);
// 앞말 없이 쓰던 글을 고쳐 달라는 말(「쪽지 좀 짧게 줄여줘」「가정통신문 말투를 친절하게 고쳐줘」「가정통신문에 준비물 추가해줘」「품의 수량 20개로 바꿔줘」) — 그 말로 새 글을 쓰지 않게
const ITS_J = '(?:을|를|은|는|이|가|도|만|에|의|로|으로|부터)?(?=\\s|$)';
const ITS = new RegExp(`^${NOUN}(?![^\\n]*[:：])(?:(?:에|의|에서)\\s|\\s*(?:을|를|은|는|이|가)?\\s+(?:(?:좀|더|조금|너무|첫|맨|끝(?:부분)?|반으로|한\\s*(?:장|쪽|줄)|\\d+\\s*(?:자|번(?:째)?)|제목|본문|내용|글|문구|문장|표현|초안|날짜|시간|장소|금액|단가|수량|품목|항목|사유|말투|어투|문체|분량|길이|마지막)${ITS_J}|[가-힣]{1,4}게\\s))`);
function backRef(t, kw) {
  if (/\n/.test(t)) return '';
  if ((MY.test(t) || ITS.test(t)) && EDITS.test(t)) return 'edit';
  const m = !/다시|보여|열어|이어서?/.test(t) && THAT.exec(t); // 「아까 그 쪽지 다시 써 줘」「방금 쓴 거 보여 줘」는 예전처럼 그 탭만
  return m && meat(trimTail(t.slice(m[0].length)).replace(kw, ' ')).replace(/^(?:으로|로)?도?$/, '').length < 3 ? 'that' : '';
}
/* 받은 공문을 보거나 찾는 한 줄 글 — 그 말을 새 공문으로 넣지 않고 그 탭만 엶: 「연수 관련 공문 찾아줘」「공문 다 처리했어」, 「공문」 앞이 때·처리 말뿐인 글(「처리해야 할 공문」「마감 임박 공문」).
   「12월 3일까지 방과후 신청서 제출 공문」은 넣을 내용 */
const GM_WHEN = '(?:오늘|내일|모레|(?:이번|다음|지난)\\s*(?:주|달)|금요일|월말|까지|에|이|안에|기한|마감|제출|처리|회신|급(?:한|하게)|빨리|먼저|아직|새로|임박(?:한|인)?|다가오는|지난|남은|인|안\\s*(?:한|된|낸|보낸)|못\\s*(?:한|낸)|해야|내야|보내야|할|하는|낼|한|온|된)';
const GM_VIEW = new RegExp(`공문(?:들)?\\s*(?:을|를|은|는|이|만|도)?\\s*(?:좀\\s*)?(?:목록|검색|찾기|보기|(?:보여|알려|찾아|열어|골라|모아|지워)\\s*(?:${PLEASE}|요|봐)?)\\s*[.!~]*$|^공문(?:은|을|이|도)?\\s*(?:다|전부|모두|하나|\\d+\\s*개)\\s|^(?:${GM_WHEN}\\s*)+공문\\s*[.!~]*$`);
/* 한 줄에 두 가지 일을 말한 글(「3번 발표 잘함 메모하고 오늘 시간표 알려줘」「오늘 할 일 알려주고 방학식 안내 쪽지도 써 줘」) → [앞 일, 뒤 일] 또는 null.
   둘 다 저마다 분명한지는 부르는 쪽(chat.js)이 봄 — 아니면 나누지 않고 예전처럼(후보 버튼·도우미) */
const AND = /\s*(?:(메모|기록)(?:에|로)?\s*(?:해\s*주고|해\s*주시고|해\s*두고|하고|남기고|넣고)|(알려|보여|말해)\s*(?:주고|주시고))[,\s]+(?:그리고\s+)?|\s*(?<=줘|주세요|줘요)\s*[,.]?\s+그리고\s+/;
export function splitJobs(text) {
  const t = String(text == null ? '' : text).trim();
  if (!t || t.length > 300 || /\n/.test(t)) return null;
  const m = AND.exec(t);
  if (!m || !m.index) return null;
  const a = `${t.slice(0, m.index)}${m[1] ? ' 메모해 줘' : m[2] ? ` ${m[2]} 줘` : ''}`.trim();
  const b = t.slice(m.index + m[0].length).replace(new RegExp(`(${NOUN}|시간표|일정|할\\s*일)도(?=\\s)`), '$1').trim();
  return meat(b).length >= 4 && (REQUEST.test(b) || /[?？]\s*$/.test(b)) ? [a, b] : null;
}
/* 할 일마다 메뉴에 넘길 것: 품의는 품의 낱말까지 뺀 글(앱이 품목으로 읽음), 쪽지·가정통신문·공문·결과 보고는 명령 꼬리만 뺀 글(내용이 없으면 빈칸).
   줄바꿈은 그대로 둠. 전화번호·전자 우편 가리기는 부르는 쪽(chat.js maskContacts) */
export function payloadFor(intent, text) {
  const t = tidy(text), ref = ['purchase', 'message', 'letter', 'report', 'gongmun'].includes(intent) ? backRef(t, KW[intent]) : '';
  if (ref) return { text: '', [ref]: true };
  if (intent === 'purchase') {
    const s = trimTail(tidy(dropCmd(t, KW.purchase).replace(KW.purchase, ' ')));
    // 한 줄 글이 보는 말뿐이면(「쓰던 품의 이어서」「품의 목록」) 품목이 아님 — 쓰던 품의를 치우고 AI를 부르지 않게 그 탭만(템플릿·최근 작성은 그 탭)
    // 「품의 수정해 줘」「품의 한글 파일로 내려받아 줘」「어제 만든 품의」도(leftOf)
    if (!/\n/.test(t) && meat(leftOf(trimTail(t), KW.purchase).replace(VIEW_W, ' ').replace(PC_VIEW, ' ')).length < 2)
      return { text: '', view: /템플릿|양식/.test(s) ? 'templates' : !/쓰던|이어/.test(s) && /최근|기록|목록|내역|지난|예전|이전|어제|쓴|작성|만든|만들었던|아까/.test(s) ? 'recent' : '' };
    return { text: meat(s).length >= 2 ? s : '' };
  }
  if (['message', 'letter', 'gongmun', 'report', 'minutes'].includes(intent)) {
    // 회의록: 메모 뒤 끝 줄 명령(「…\n회의록 써 줘」)은 넘길 메모에서 뺌
    const body = intent === 'minutes' && (cmdLine(t.split('\n').filter(Boolean)) || {}).tail ? t.slice(0, t.lastIndexOf('\n')).trim() : intent === 'minutes' ? t : dropCmd(t, KW[intent]);
    const s = trimTail(body).replace(LEAD, ''), rest = meat(s.replace(KW[intent], ''));
    if (intent === 'gongmun' && !/\n/.test(t) && meat(t).length < 25 && GM_VIEW.test(t)) return { text: '' };
    // 회의록: 짧은 말(「3학년 협의회 회의록 보여 줘」「회의 내용 정리해 줘」)은 회의록 탭만 엶 — 메모로 넣어 AI를 부르지 않게
    if (intent === 'minutes') return { text: rest.length >= (/\n/.test(t) ? 2 : MEMO_MIN) ? s : '' };
    // 한 줄 글: 목록·기한을 보거나 다시 여는 말(「공문 기한 확인」「밀린 공문 정리」「지난 쪽지 다시 보기」「가정통신문 쓰던 거 이어서」)은 넣을 내용이 아님 — 그 탭만 엶
    // 쓰던 것을 고치는 말(「쪽지 수정해 줘」「어제 만든 가정통신문」)도(leftOf)
    const left = /\n/.test(t) ? rest : meat(leftOf(s, KW[intent]).replace(VIEW_W, ' '));
    return { text: rest.length >= 4 && left.length >= 2 ? s : '' };
  }
  if (intent === 'translate') {
    // 붙여 넣은 가정통신문 + 번역 말(「이 가정통신문 베트남어로 번역해 줘\n…」「…\n위 내용 영어로 번역해 줘」): 첫 줄·끝 줄의 번역 말을 뺀 글이 남으면 그 글도(text) —
    // 가정통신문 탭에 있던 다른 글을 번역하지 않게(chat.js가 이 글로 먼저 가정통신문을 씀). 한 줄 글(「가정통신문 베트남어로」)은 언어만
    const ls = t.split('\n'), cmd = l => !!langOf(l) && (/번역/.test(l) || LANG_CUE.test(l)) && l.length <= 40;
    if (ls.length > 1 && cmd(ls[0])) ls.shift(); else if (ls.length > 1 && cmd(ls[ls.length - 1])) ls.pop(); else ls.length = 0;
    // 한 줄로 「… 안내 가정통신문 써서 베트남어로 번역해 줘」(먼저 쓰라는 말)도 앞쪽 내용을 — 탭에 있던 다른 가정통신문을 번역하고 내용을 버리지 않게
    const first = t.includes('\n') ? null : /^(.{4,}?(?:가정\s*통신문|통신문|안내장|안내문))\s*(?:을|를)?\s*(?:써서|쓰고|쓴\s*(?:뒤|다음|후)|만들어서|만들고|만든\s*(?:뒤|다음|후)|작성해서|작성하고|작성한\s*(?:뒤|다음|후))(?=[\s,]|에)/.exec(t);
    const body = first ? first[1] : ls.join('\n').trim(), text = meat(body).length >= 10 ? payloadFor('letter', body).text : '';
    return text ? { lang: langOf(t), text } : { lang: langOf(t) };
  }
  if (intent === 'multi') return { view: /정성|자기\s*실적/.test(t) ? 'qual' : /정량/.test(t) ? 'quant' : '' };
  if (intent === 'memo' || intent === 'memoView') { const m = parseMemo(t); return m ? { nos: m.nos, body: m.body } : { nos: [], body: '' }; }
  // 한 달 달력: 「다음 달 일정」「지난달 달력」이면 그 달
  if (intent === 'month') { const m = /(?:^|[^\d])(1[0-2]|[1-9])\s*월/.exec(t), y = /(20\d{2})\s*년/.exec(t);
    const rel = yearShift(t);
    return { text: { 2: '다다음 달', 1: '다음 달', '-1': '지난달', '-2': '지지난달' }[monthShift(t)] || '', mon: m ? +m[1] : 0, ...(y ? { year: +y[1] } : rel != null ? { rel } : {}) }; }
  return {};
}

/* 「3번 …」「3·5번 …」「3, 5번 …」「3번, 5번 …」「3~5번 …」 → { nos, body }. 번호는 1~60, 범위는 40명까지.
   번호 사이(구분 글자 앞뒤 빈칸 또는 빈칸만)는 한 가지로만 읽히게 — 빈칸을 나눠 읽는 길이 여럿이면 숫자가 길게 이어진 글(「1  2  3 … 25」)에서 창이 멈춤 */
const NOS = /^\s*((?:\d{1,2}(?:\s*번)?(?:\s*(?:[·,、/~\-]|와|과|하고|이랑|랑)\s*|\s+))*\d{1,2})\s*번(?:\s*학생)?(?:은|는|이|이가|이는|의)?(?=\s|[,:.(（]|$)\s*[,:.]?\s*/;
// 번호 앞의 「메모」「행특 메모:」「메모해 줘」「오늘 메모」(「메모 3번 발표 잘함」)는 메모로 넣으라는 말
const MEMO_FIRST = new RegExp(`^\\s*(?:오늘\\s*)?(?:(?:행특|관찰|행동\\s*특성|학생)\\s*)?메모\\s*(?:(?:좀\\s*)?(?:해|남겨|적어|넣어)\\s*${PLEASE})?\\s*[:,.]?\\s*(?=\\d{1,2}\\s*번)`);
export function parseMemo(text) {
  const t = String(text || '').replace(MEMO_FIRST, '');
  const m = NOS.exec(t);
  if (!m) return null;
  const nos = new Set();
  for (const part of m[1].replace(/\s*([~\-])\s*/g, '$1').split(/[·,、/]|와|과|하고|랑|\s+|번/).map(s => s.trim()).filter(Boolean)) {
    const r = /^(\d{1,2})\s*[~\-]\s*(\d{1,2})$/.exec(part);
    if (r) { const a = +r[1], b = +r[2]; if (b >= a && b - a < 40) for (let i = a; i <= b; i++) nos.add(i); continue; }
    for (const n of part.split(/[~\-]/)) if (/^\d{1,2}$/.test(n.trim())) nos.add(+n);
  }
  const list = [...nos].filter(n => n >= 1 && n <= 60).sort((a, b) => a - b);
  if (!list.length) return null;
  return { nos: list, body: t.slice(m[0].length).trim() };
}
// 「3번 메모 (좀) 보기·봐 줘·보여 줘·확인해 줘·열어 줘·알려 줘」
const VIEW = new RegExp(`^(?:학생\\s*)?(?:행특\\s*|관찰\\s*|행동\\s*특성\\s*)?메모\\s*(?:을|를)?\\s*(?:좀\\s*)?(?:보기|볼래|보자|확인|(?:봐|보여|확인\\s*해|알려|열어)\\s*(?:${PLEASE}|요)?|(?:뭐|무엇|뭘|뭐라고)\\s*(?:적|썼|쓴|있|남|넣)[가-힣]{0,6}|몇\\s*개[가-힣]{0,5})?\\s*[.?!~]*$`);
// 번호 뒤 글이 수·때·사람을 묻는 말로 끝나면(「3번 결석 며칠이야」「3번 이름이 뭐예요」) 물음표가 없어도 메모가 아님
const ASKS_NOW = /(?:며칠|몇[가-힣\s]{0,8}?|얼마[가-힣\s]{0,6}?|언제|누구|어디|뭐|무엇)\s*(?:했|이었|였|있었|됐|갔|왔)?(?:이?야|이?지|이?죠|이?니|냐|나요|까요?|예요|이에요)\s*[?？.!~]*$/;
// 관찰 메모 끝말(「~함」「~임」「~했어요」): 다른 할 일 낱말이 있어도 메모
export const MEMO_END = /(?:함|임|음|됨|짐|봄|줌|했다|한다|였다|이다|좋다|있다|없다|해요|했어요|어요|아요|이에요|예요|했음|많음)\s*[.!]*$/;
// 「n번」 뒤 글이 부탁 꼬리(「… 줘」「… 주세요」「… 부탁해」)로 끝나면 관찰 메모가 아니라 해 달라는 말(「3번 메모 지워 줘」「3번 평어 다시 써 줘」「3번 출석 체크해 줘」)
const ASK_END = new RegExp(`(?:${PLEASE}|부탁(?:해요?|합니다|드려요|드립니다))\\s*[.!?~]*$`);
// 「… 줘요」는 해요체 관찰(「청소를 잘 도와줘요」「친구한테 양보해 줘요」)일 수도 — 앱 일(메모·평어·점수·출석 …)이나 고치는 말이 있을 때만 부탁
const ASK_AMBIG = /줘요\s*[.!~]*$/;
const APP_ASK = /메모|행특|행동\s*특성|평어|점수|성적|출석|결석|출결|기초\s*학력|채점|문자|쪽지|가정\s*통신문|시간표|진도|기록|지워|삭제|고쳐|바꿔|다시|보여|확인/;
// 다만 메모를 넣어 달라는 꼬리(「… 메모해 줘」「… 메모로 남겨 줘」「… 행특에 넣어 줘」)는 그 꼬리를 뺀 글이 메모
const MEMO_PUT = new RegExp(`(?:이?라고)?\\s*(?:(?:(?:행특|관찰|행동\\s*특성)\\s*)?메모(?:에|로|를)?\\s*(?:좀\\s*)?(?:해|넣어|남겨|적어|써|추가해|달아)?|(?:행특|행동\\s*특성|관찰\\s*기록)(?:에|으로|로)\\s*(?:좀\\s*)?(?:넣어|남겨|적어|써))\\s*(?:둬|놔)?\\s*(?:${PLEASE}|요)\\s*[.!~]*$`);
// 「… 기록해 줘」는 남은 글이 관찰 메모 끝말일 때만(「발표 잘함 기록해 줘」 — 「출석 기록해 줘」는 아님)
const NOTE_PUT = new RegExp(`\\s*(?:(?:으로|로|라고)\\s*)?(?:기록|적어|남겨)\\s*(?:해)?\\s*(?:둬|놔)?\\s*(?:좀\\s*)?(?:${PLEASE}|요)\\s*[.!~]*$`);
// 「메모에 … 넣어 줘」「메모: … 적어 줘」
const MEMO_LEAD = /^(?:(?:행특|관찰|행동\s*특성)\s*)?메모(?:에|로)?(?![가-힣])\s*[:,]?\s*/;
const PUT_END = new RegExp(`\\s*(?:을|를)?\\s*(?:넣어|적어|남겨|써|추가해)\\s*(?:둬|놔)?\\s*(?:${PLEASE}|요)\\s*[.!~]*$`);
/* 「n번」 뒤 글(body) → { body }(메모로 넣을 글) | { view: true }(메모 보기) | null(메모가 아닌 부탁 — 「메모 지워 줘」「평어 써 줘」) */
export function memoAsk(body) {
  const b = String(body || '').trim();
  if (VIEW.test(b)) return { view: true };
  if (MEMO_END.test(b) || !ASK_END.test(b) || (ASK_AMBIG.test(b) && !APP_ASK.test(b))) return { body: b };
  const tidyRest = s => s.replace(/[\s,.:;·]+$/, '').replace(MEMO_LEAD, '').trim();
  let m = MEMO_PUT.exec(b), rest = m ? tidyRest(b.slice(0, m.index)) : '';
  if (meat(rest).length >= 2) return { body: rest };
  m = NOTE_PUT.exec(b); rest = m ? tidyRest(b.slice(0, m.index)) : '';
  if (meat(rest).length >= 2 && MEMO_END.test(rest)) return { body: rest };
  const lead = MEMO_LEAD.exec(b), put = PUT_END.exec(b);
  rest = lead && put && put.index > lead[0].length ? tidyRest(b.slice(lead[0].length, put.index)) : '';
  return meat(rest).length >= 2 ? { body: rest } : null;
}
// 번호 뒤에 와도 메모가 아닌 말(「3번 문항」「3번 단원평가」…)
const NOT_MEMO = /^(?:제외|빼고|말고|문항|문제|단원|차시|교시|째|쪽|페이지)/;
// 번호 뒤가 볼 것의 이름뿐이면(「3번 국어 평어」「3번 수학 점수」) 메모로 저장하지 않음
const LOOK_AT = /^(?:[가-힣]{2,4}\s*)?(?:교과\s*)?(?:평어|점수|성적)\s*[.!~]*$/;
/* 학생 관찰 메모 꼴(「3번 …」, 「3번 문항·단원평가 …」는 아님)이면 { nos, body }, 아니면 null */
export const memoParts = text => { const m = parseMemo(text); return m && !NOT_MEMO.test(m.body) ? m : null; };

/* 여러 학생을 한 번에 쓴 글(한 학생의 관찰이 다른 학생 메모에 들어가지 않게 — 2026-12-22):
   줄마다 「n번 …」이고 줄마다 메모로 넣을 글이 있으면 { list: [{ nos, body }] }, 다른 학생이 섞였지만 분명히 나눌 수 없으면 { ask: true }(넣지 않고 되물음), 한 학생 글이면 null.
   한 줄 안에서는 나누지 않고 되물음(「지각 2번 함, 3번 결석함」의 「3번」은 횟수일 수도) */
// 번호 뒤 횟수 말(「2번 연속 성공」)은 학생이 아님
const TIMES = /^(?:정도|이상|넘게|연속|씩|만에|이나)/;
// 앞 이야기가 끝난 자리(쉼표·마침표·「… 함」「… 하고」) 뒤의 「n번 …」은 다른 학생일 수 있음
const SPLIT_AT = /(?:[,.;/·、，。!?~→|()]|(?:함|(?<![처다마])음|(?<!모)임|됨|짐|봄|줌|옴|남|했다|한다|였다|이다|어요|아요|해요|고|며|지만|는데))\s*$/;
// 「5번 성실 8번 차분」「3번 배려 5번 협력」: 번호 앞이 성품을 적은 낱말로 끝나거나 뒤가 그 낱말로 시작하면 쉼표가 없어도 다른 학생(「줄넘기 2번 성공」「양보 2번 해 줌」「2번 성실히」는 횟수일 수도)
const TRAIT = '(?:성실|차분|활발|산만|꼼꼼|친절|배려|협력|협동|책임감|리더십|예의|정직|명랑|쾌활|적극|소극|침착|신중|온순|다정|겸손|솔직|끈기|인내심?|창의|조용|급함|예민|소심|씩씩|부지런|집중력?|우수|원만|사교|자신감|호기심|공감|모범|밝음|얌전|상냥|순수|유쾌|열정|양보심?)';
const TRAIT_BEFORE = new RegExp(`(?:^|[^가-힣])${TRAIT}\\s*$`), TRAIT_AFTER = new RegExp(`^(?:매우\\s*|아주\\s*|조금\\s*)?${TRAIT}(?:적|함|하[고며여])?(?![가-힣])`);
// 「3번 지각 5번 결석」: 출결 낱말 하나씩(「지각 5번 결석 2번」은 한 학생의 횟수)
const ATT_BEFORE = /(?:^|[^가-힣])(?:지각|조퇴|결석|병결)\s*$/, ATT_AFTER = /^(?:지각|조퇴|결석|병결)\s*[.!]*$/;
function otherNo({ nos, body }) {
  for (const m of body.matchAll(/(?<!\d)(\d{1,2})\s*번(?:\s*학생)?(은|는|이가|이는|이|도|의)?(?=\s|[,:.]|$)/g)) {
    if (nos.includes(+m[1])) continue;
    const after = body.slice(m.index + m[0].length).replace(/^[\s,:.]+/, '');
    if (NOT_MEMO.test(after) || TIMES.test(after) || meat(after).length < 2) continue;
    const before = body.slice(0, m.index);
    if (/^(?:은|이는)$/.test(m[2] || '') || SPLIT_AT.test(before) || (TRAIT_BEFORE.test(before) && !/^(?:함|했|해|하|받|보|있)/.test(after)) || TRAIT_AFTER.test(after) || (ATT_BEFORE.test(before) && ATT_AFTER.test(after))) return true;
  }
  return false;
}
// 둘째 줄부터의 「8번이 놀려서 …」「8번의 발표를 …」「8번 때문에 …」는 앞 학생 이야기의 이어짐일 수 있음
const CONT = /^\d{1,2}\s*번(?:\s*학생)?(?:(?:이|이가|의)(?=\s)|\s+(?:때문|덕분|대신|옆|뒤|앞|자리|짝|학생))/;
export function memoSplit(text) {
  const lines = String(text || '').replace(MEMO_FIRST, '').split('\n').map((l, i) => (i ? l.replace(/^[\s\-•*·○●▪□■※]+/, '') : l).trim()).filter(Boolean);
  // 끝 줄이 「메모해 줘」뿐이면 뺌
  const tail = lines.length > 1 && MEMO_PUT.exec(lines[lines.length - 1]);
  if (tail && !tail.index) lines.pop();
  const first = lines.length ? memoParts(lines.join('\n')) : null;
  if (!first) return null;
  const numbered = lines.slice(1).filter(l => /^\d{1,2}\s*번(?!째)/.test(l) && !(parseMemo(l) && !memoParts(l)));
  if (!numbered.length) return otherNo({ nos: first.nos, body: first.body }) ? { ask: true } : null;
  const list = lines.map((l, i) => {
    const p = i && CONT.test(l) ? null : memoParts(l), how = p && memoAsk(p.body);
    if (!how || how.body == null || meat(how.body).length < 2 || (isQuestion(l) && !MEMO_END.test(how.body)) || otherNo({ nos: p.nos, body: how.body })) return null;
    return { nos: p.nos, body: how.body };
  });
  return list.every(Boolean) ? { list } : { ask: true };
}

/* 번호 목록 → 「3번」「3·5번」, 넷 이상 이어지면 「1~25번」 */
export function nosText(nos) {
  const a = [...new Set(nos)].sort((x, y) => x - y), out = [];
  for (let i = 0; i < a.length;) {
    let j = i;
    while (j + 1 < a.length && a[j + 1] === a[j] + 1) j++;
    if (j - i >= 3) out.push(`${a[i]}~${a[j]}`); else for (let k = i; k <= j; k++) out.push(String(a[k]));
    i = j + 1;
  }
  return out.join('·') + '번';
}

/* 글 → { intent, payload, confidence(0~1), candidates([할 일 id], 애매할 때 2~3개) }. 모르면 intent null.
   낱말은 한 줄로 이어 보고, 넘길 글(payload)은 받은 글 그대로(줄바꿈 살림).
   docFile: 한글 문서 파일을 이 글과 함께 넣었음(「이거 다듬어 줘」의 「이거」가 그 파일) — 채팅 글만 보내는 지금은 늘 아님 */
export function routeText(text, { docFile = false } = {}) {
  const raw = String(text == null ? '' : text), t = raw.replace(/\s+/g, ' ').trim();
  const none = { intent: null, payload: {}, confidence: 0, candidates: [], question: false };
  if (!t) return none;
  const asksNow = !/\n/.test(raw.trim()) && ASKS_NOW.test(t);
  let ask = isQuestion(raw) || asksNow;
  const lines = raw.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const o = { docFile: !!docFile, paste: lines.length > 1 };
  let scores = scoreOf(t, o);
  if (lines.length > 1) {
    // 첫 줄(또는 메모 뒤 끝 줄)이 회의록·문서 다듬기 명령이면(「회의록 정리해 줘」) 다른 줄은 넣을 글 — 메모 속 「행사 계획」「가정통신문」「쪽지로」는 세지 않음
    const cmd = cmdLine(lines, o), head = scoreOf(lines[0], o);
    if (cmd) scores = cmd.scores;
    else for (const id of HEAD_IDS) { if (head[id]) scores[id] = head[id]; else delete scores[id]; }
  }
  // 관찰 메모: 글 앞이 「n번」
  const pm = parseMemo(t), how = pm && !NOT_MEMO.test(pm.body) && !LOOK_AT.test(pm.body) ? memoAsk(pm.body) : undefined;
  // 부탁 꼬리로 끝나는 글: 메모 보기·메모 넣기 꼬리(「… 메모해 줘」)만 메모, 다른 부탁(「3번 메모 지워 줘」「3번 평어 다시 써 줘」)은 메모에 넣지 않고 다른 할 일·도우미로
  if (how && how.view) return { intent: 'memoView', payload: { nos: pm.nos }, confidence: 1, candidates: [], question: false };
  if (how === null && /메모|행특|행동\s*특성/.test(pm.body)) scores.hk = Math.max(scores.hk || 0, 1);
  const memo = how && how.body != null ? { nos: pm.nos, body: how.body } : null;
  if (memo) {
    // 묻는 글(「3번 학생 상담 어떻게 하면 좋을까?」)은 메모로 넣지 않음(메모 끝말이면 메모)
    if (meat(memo.body).length >= 2 && (!ask || (MEMO_END.test(memo.body) && !asksNow))) {
      const other = Object.entries(scores).filter(([id]) => !['briefing'].includes(id)).sort((a, b) => b[1] - a[1]);
      // 번호 뒤 글에 다른 할 일 낱말이 크게 있으면(「3번 단원평가 채점」) 애매함
      if (!other.length || other[0][1] < SURE || MEMO_END.test(memo.body)) return { intent: 'memo', payload: { nos: memo.nos, body: memo.body, ...memoSplit(raw) }, confidence: 0.9, candidates: [], question: false };
      return { intent: null, payload: {}, confidence: 0.4, candidates: ['memo', ...other.slice(0, 2).map(o => o[0])], question: ask };
    }
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return { ...none, question: ask };
  const [top, s1] = ranked[0], s2 = ranked[1] ? ranked[1][1] : 0;
  // 부탁 꼬리(써 줘·만들어 주세요 …)가 있고 글 넣는 일이 분명하면 명령(「방과후 신청 방법 안내 가정통신문 만들어 줘」) — 어떻게·하는 법은 그대로 묻는 글
  if (ask && REQUEST.test(t) && WRITE_IDS.includes(top) && s1 >= SURE && !HOW.test(t) && !HOWTO.test(t)) ask = false;
  // 묻는 글(「단원평가 결과지 어떻게 뽑아?」「AI 키 없이 써도 돼?」)은 그 메뉴 낱말이 있어도 바로 하지 않음(쌤비서 도우미가 답함) — 오늘 할 일은 답이 곧 브리핑
  if (ask && !ASK_OK.includes(top)) return { intent: null, payload: {}, confidence: Math.min(0.5, s1 / 8), candidates: ranked.slice(0, 3).map(r => r[0]), question: true };
  const pay = payloadFor(top, raw);
  // 「그거 말고 쪽지로 써 줘」: 무엇을 쓸지는 앞 대화에 있음 — 앞 대화를 아는 채팅 도우미로(AI가 없으면 후보 버튼)
  if (s1 >= SURE && s1 - s2 >= GAP && pay.that) return { intent: null, payload: {}, confidence: 0.5, candidates: [top], question: ask };
  if (s1 >= SURE && s1 - s2 >= GAP) return { intent: top, payload: pay, confidence: Math.min(1, 0.6 + (s1 - s2) / 10 + s1 / 20), candidates: [], question: ask };
  return { intent: null, payload: {}, confidence: Math.min(0.5, s1 / 8), candidates: ranked.slice(0, 3).map(r => r[0]), question: ask };
}
export const isSure = r => !!(r && r.intent && r.confidence >= 0.6);

/* ---------- 묻는 글 ---------- */
// 글 넣는 일(분명하면 부탁 꼬리가 있을 때 묻는 낱말이 있어도 명령)
export const WRITE_IDS = ['purchase', 'message', 'letter', 'gongmun', 'report', 'minutes'];
// 어떻게·왜·뭐·무슨·차이·뜻: 묻는 말(명령 꼬리가 있어도)
export const HOW = /어떻게|어떡|무엇|뭐(?:야|예요|에요|지|가|를|부터|해야|하면|라고|\s*(?:있|써|해|하|넣|골라|고르))|뭔가요|뭔지|무슨|왜(?=\s|[?？요죠지냐]|$)|차이(?:가|는|점|를)?|뜻이|의미가|설명해/;
// 「~하는 법·방법·순서·요령」: 묻는 말(「신청하는 방법 안내 가정통신문」처럼 뒤에 「안내」가 오면 넣을 내용)
export const HOWTO = /(?:하|쓰|만들|작성하|넣|고치|바꾸|뽑|올리|내려받|채점하|정하|읽|보|고르)는\s*(?:법|방법|순서|요령)(?!\s*(?:안내|설명\s*자료))/;
// 언제·어디·누구·몇 시·방법·요령: 묻는 말일 수도, 넣을 내용일 수도(「누구나 참여 가능한 … 쪽지 써 줘」「방과후 신청 방법 안내 …」) —
// 글 넣는 일을 해 달라는 말(써 줘·만들어 주세요 …)이 있으면 넣을 내용(검토 I1)
const WEAK = /언제|어디|누가|누구|몇\s*(?:번째|개|명|시|일|분|쪽|자|번)|방법|요령|노하우/;
const MAKE = /(?:써|만들어|작성해|올려|정리해|보내|넣어|부탁해|짜)\s*(?:주세요|주실래요?|주시겠어요?|주실\s*수|줄래요?|줄\s*수|주라|줘)|부탁(?:해요|합니다|드려요|드립니다)\s*[.!?~]*$/;
// 되나요·돼?·가능해?·있어?·맞아?·괜찮아?: 예·아니오로 묻는 말(명령 꼬리가 없을 때)
const YESNO = /(?:해|써|넣어|봐|돼|되어|보내|올려|바꿔|안\s*써|안\s*해|없이\s*써)도\s*(?:돼|되|될|괜찮)|(?:돼요?|있어요?|없어요?|맞아요?)\s*[?？]|(?:되나요?|될까요?|되니|되죠|가능(?:해|한가|할까|하나|한지|해요)|있나요?|있을까요?|없나요?|맞나요?|괜찮(?:아|나|을까|은가)요?|인가요?|일까요?|나요)\s*[?？]*$/;
// 해 달라는 꼬리(「써 줄래?」「해 줄 수 있어?」는 묻는 말이 아니라 부탁)
const REQUEST = /(?:줘요?|주세요|줄래요?|주실래요?|주시겠어요?|주겠니|주라|줄\s*수\s*있(?:어|어요|나요|을까요?|니)|주실\s*수\s*있(?:어요|나요|을까요?)|할래요?|볼래요?|넣을래요?|하자|가자)\s*[?？!.~]*$/;
const ASK_OK = ['briefing', 'memoView', 'aiLog']; // 묻는 꼴이어도 규칙대로(답이 곧 그 일 — 「AI로 뭐 보냈어?」는 보낸 글 카드)
/* 글이 묻는 말인지(줄이 여럿이거나 아주 길면 넣을 내용으로 봄) */
export function isQuestion(text) {
  const t = String(text == null ? '' : text).trim();
  if (!t || t.length > 150 || /\n/.test(t)) return false;
  if (HOW.test(t) || HOWTO.test(t)) return true;
  if (WEAK.test(t)) return !MAKE.test(t);
  if (REQUEST.test(t)) return false;
  return YESNO.test(t) || /[?？]\s*$/.test(t);
}

/* ---------- 규정 질문 → 마주온 톡톡 (스펙 2026-11-18-toktok-design) ----------
   복무·수당·여비·휴가·징계·민원·교육청 정책 같은 규정은 교육청 AI(마주온 톡톡)가 정확함 — 「쌤」 답 위에 안내(AI 없이).
   쌤비서 쓰는 법(품의·평어·가정통신문 …)을 묻거나 해 달라는 글에는 붙이지 않음 */
export const TOKTOK_NOTE = '교육청 규정은 **마주온 톡톡**이 정확해요. 마주온(ai.cne.go.kr) 로그인 → 첫 화면 맨 아래 「마주온 톡톡」에서 물어보세요.';
const POLICY = /복무|연가|병가|공가|특별\s*휴가|조퇴|외출|지참|육아\s*시간|모성\s*보호|출장|여비|수당|호봉|봉급|급여|성과급|초과\s*근무|시간\s*외\s*근무|근무\s*시간|휴직|복직|징계|규정|지침|법령|법률|조례|훈령|예규|민원|교육청\s*정책|맞춤형\s*복지|복지\s*포인트|연수\s*학점|직무\s*연수\s*시간|겸직|정보\s*공개/;
// 쌤비서 기능 낱말(그 기능을 묻는 글). 「연수」는 규정(연수 학점)일 수 있어 「연수 메뉴·탭·화면」만
const APP_WORDS = /품의|평어|행특|행동\s*특성|생활\s*기록부|생기부|가정\s*통신문|쪽지|공문\s*처리|결과\s*보고|단원\s*평가|활동지|평가지|채점|기재\s*점검|회의록|문서\s*다듬기|인수\s*인계|다면\s*평가|진도표|주간\s*학습|기초\s*학력|쌤비서|메뉴|버튼|화면|탭|설정|AI\s*키/i;
const ASK_POLICY = /얼마|몇|되나|되나요|돼\s*[?？]|가능|알려\s*(?:줘|주세요)|필요해|필요한가|해야\s*(?:해|하나|돼|되나|할까)|인가요|나요\s*[?？]*$/;
export function policyAsk(text) {
  const t = String(text == null ? '' : text).trim();
  if (!t || t.length > 150 || /\n/.test(t) || !POLICY.test(t) || APP_WORDS.test(t) || MAKE.test(t)) return false;
  return isQuestion(t) || (ASK_POLICY.test(t) && !REQUEST.test(t.replace(/알려\s*(?:줘|주세요)[?？!.~]*$/, '')));
}

/* ---------- 관찰 메모·기록·넘길 글의 이름 가리기 ---------- */
/* 줄 하나의 이름 가리기: 개인정보 규칙(stripNames: 직책·이름 칸·「김민수 학생」·전화번호 줄)에 더해
   흔한 성 + 흔한 이름(「김민수가」「박지훈」), 목록 밖 이름 + 사람 조사(「김다빈이」), 성 없는 「민준이가」「지호가」도 ○○○로(chat-names.js).
   memo: 행특 메모(을·를·과도, 홀로 쓴 이름도 — 잘못 가려도 덜 아까움) → { text, masked, dropped } */
// 채팅(행특 메모가 아님): 명단 줄이 아니면 이름이 많아 보여도 줄을 빼지 않고 이름만 가림(묻는 글이 남게 — 검토 M3)
const KEEP = line => !rosterLine(line);
function maskLine(text, memo) {
  const r = stripNames(String(text || '').replace(/\s*\n\s*/g, ' '), memo ? {} : { keep: KEEP });
  const p = maskPersons(r.text, { memo });
  return { text: p.text.replace(/\s+/g, ' ').trim(), masked: r.masked + p.masked, dropped: r.dropped };
}
/* 행특 메모에 저장하기 전 이름처럼 보이는 말 가리기(넓게) */
export const maskMemo = text => maskLine(text, true);
/* 채팅 기록·AI로 보내는 글: 전화번호·전자 우편은 그 자리만 가리고(줄을 통째로 빼면 같은 줄 내용까지 없어짐),
   명단·개인정보 열·명단 줄은 빼고(stripPersonal — 이름이 많아 보여도 명단이 아닌 줄은 남김), 줄마다 이름처럼 보이는 말은 가림 */
export function safeText(text) {
  const s = stripPersonal(maskStaff(maskAccounts(maskContacts(text))).text, { keep: KEEP }).text; // 직함 앞뒤 교직원 이름(「이바다 선생님이」)도
  return s.split('\n').map(l => maskLine(l, false).text).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/* 메뉴에 넘기는 글: 줄·띄어쓰기는 그대로 두고 전화번호·전자 우편과 사람 이름만 그 자리에서 ○○○로(「박지훈 결석계 가정통신문」 → 「○○○ 결석계 가정통신문」).
   명단 줄 빼기는 그 메뉴의 개인정보 규칙이 다시 함 */
export function handoffText(text) {
  return maskContacts(text).split('\n').map(l => maskPersons(l).text).join('\n');
}
/* 행특 메모 끝에 한 줄 더하기(있던 메모 끝의 빈칸·빈 줄은 정리하고 줄을 바꿔서) */
export const appendMemo = (prev, line) => { const p = String(prev || '').replace(/\s+$/, ''); return p.trim() ? `${p}\n${line}` : String(line || ''); };
/* 「[11. 6.] 토론에서 근거 들어 반론 잘함」 (date: 'YYYY-MM-DD') */
export function memoLine(body, date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  return `${m ? `[${+m[2]}. ${+m[3]}.] ` : ''}${String(body || '').replace(/\s+/g, ' ').trim()}`;
}
