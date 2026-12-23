/* 외국 이름 가리기(다문화 가정 학생·보호자·원어민 선생님). 화면 없이 돌아감(시험).
   우리 성으로 시작하지 않아 privacy.js·chat-names.js 규칙이 못 보는 이름: 「응우옌 티 란 학생」「알리나가」「압둘라 어머니」「원어민 강사 마이클 스미스」「Nguyen Thi Lan」.
   maskPersons(chat-names.js)가 먼저 부름 — 채팅·쪽지·가정통신문·공문·회의록·인수인계서·평가의 AI 길이 모두 같은 규칙.
   ① 흔한 외국 이름(소리 나는 대로 적은 한글): 조사가 붙거나 홀로 써도. 우리말·물건과 겹치는 이름(마리아·사쿠라·하산·라이언)은 바로 옆에 사람 말(학생·어머니·선생님)이 있을 때만
   ② 베트남 이름은 성(응우옌·쩐·팜 …)과 가운데 이름(티·반)으로 ③ 로마자 이름은 사람 말 옆이나 「이름:」 뒤, 베트남·우리 성의 로마자 표기
   한계: 목록에 없고 사람 말도 옆에 없는 외국 이름(「딜푸자가 결석」)은 모름 */
const W = s => s.trim().split(/\s+/);
// 다른 말과 겹치지 않는 이름
const SURE = W(`빅토르 빅토리야 빅토리아 알렉산드르 알렉산드라 알렉산더 알렉세이 안드레이 드미트리 드미트리이 세르게이 블라디미르 블라디슬라프 니콜라이 미하일 아르툠 아르템 데니스 예브게니 예브게니아
 율리아 율리야 아나스타샤 아나스타시아 나타샤 나탈리아 나탈리야 나탈리 타티아나 타찌아나 옐레나 엘레나 에카테리나 예카테리나 카테리나 크리스티나 스베틀라나 다리야 폴리나 알리나 카리나 사비나 밀라나 에밀리아 소피야
 안젤리나 발레리아 발레리 루슬란 티무르 루스탐 아지즈 아지자 딜노자 딜노라 딜도라 딜쇼드 딜쇼다 딜푸자 굴노라 굴샤 굴샨 나르기자 사르도르 자혼기르 이슬롬 아이벡 아이다나 아이게림 누르술탄 누를란 압디라흐만 셰르조드 쇼흐루흐 마흐무드 마디나
 무함마드 모하메드 모하마드 무하마드 무하메드 마호메드 아흐메드 아흐마드 압둘라 압둘 압둘라흐만 이브라힘 유수프 유세프 오마르 우마르 후세인 파티마 아이샤 마리얌 카디자 칼리드 빌랄
 바트바야르 바트볼드 바트에르덴 바야르마 오윤치메그 오윤체체그 오윤게렐 간볼드 간바타르 간바트 엥흐자르갈 엥흐바야르 엥흐바트 엥흐툴 엥흐진 뭉흐바트 뭉흐진 뭉흐체체그 문흐바트 체체그 졸자야 아노진 테무진 테무친 텔멘 노민다리
 샤오밍 샤오메이 샤오홍 샤오리 샤오화 샤오룽 즈하오 쯔하오 쯔한 쯔쉬안 쯔모 위쉬안 하오란 하오위 하오쉬안 메이링 이쉬안 쯔퉁
 로드리게스 산토스 가르시아 곤잘레스 페르난데스 페르난도 마르티네스 로페스 에르난데스 카를로스 알레한드로 알레한드라 디에고
 마이클 데이비드 다니엘 대니얼 에밀리 제니퍼 제시카 크리스틴 크리스토퍼 로버트 윌리엄 토마스 토머스 새뮤얼 사무엘 앤드류 앤드루 매튜 브라이언 스티븐 스티브 리처드 에드워드 안젤라 스테파니 레이첼 올리비아 이사벨라 이사벨 클로이 엘리자베스 캐서린 사만다 조슈아 제이콥 에이든 제임스
 스미스 존슨 윌리엄스 앤더슨 테일러 데이비스 윌슨 톰슨 하루토 하루카 아야카 아야노 미사키 쇼타 켄타 히로시 다나카 스즈키 와타나베 나카무라 고바야시 야마다 야마모토 마츠모토 사사키
 솜차이 솜삭 크리슈나 산토시 라제시 라제쉬 샤르마 셰르파 타망 구룽 응우옌 응웬 응우엔 누엔`);
// 다른 말과 겹치는 이름 — 사람 말이 바로 옆에 있을 때만
const MAYBE = W(`마리아 소피아 디아나 다이애나 마리나 이리나 올가 다리아 사쿠라 유키 유키코 나오 나오키 리쿠 유이 유타 아오이 히나 레오 노아 루카스 로건 리암 이안 라이언 케빈 알렉스 메리 안나 애나 엠마 미셸 니콜 벤자민 요한 조셉 요셉 찰스 제이크 헨리 피터 제인 케이트 엘라 릴리 루시 로라 한나 브라운 밀러 존스 화이트 마크 루크 타로
 하산 알리 아미나 마리암 라일라 살만 함자 사라 막심 로만 바트 바야르 오윤 엥흐 뭉흐 문흐 알탄 나란 소드 아노 아리온 웨이밍 리밍 라마 라지 타파 프리야 카밀라 카밀 자스민 말리카 아자마트 사비르 오딜 잠시드 네르기즈 제이든 다니 엘리 엘사 안토니오 호세 후안 루이스 미겔 마리오 루카 줄리아 줄리 산드라 샐리 낸시 린다 바바라 수잔 제니 소피 그레이스 크리스 앤디 토니 지미 바비 테디 하나코 미유 미나미 모모카 아야 켄지 츠바사 다이키 사토 이토 가토 요시다 크루즈 레예스 보바 사샤 마샤 미샤 카탸 카티아 율리안 아담 에바 에덴`);
const set = new Set([...SURE, ...MAYBE]), sure = new Set(SURE);
const longFirst = a => [...a].sort((x, y) => y.length - x.length).join('|');
// 베트남 이름의 뒤 글자(성 뒤 「티·반」과 이름)
const VN_G = longFirst(new Set(W('티 반 득 민 투 탄 란 화 호아 린 안 응옥 응아 응언 프엉 푸엉 뚜안 뚜언 훙 흥 흐엉 후엔 후옌 장 짱 타오 하 칸 카인 남 록 롱 번 빈 비엣 선 썬 냔 년 니 닷 덩 동 디엔 디엠 띠엔 띤 따이 떰 땀 쩌우 쭉 찌 카 쾅 꽝 꾸인 뀐 타인 탕 탐 태 트엉 트랑 특 틴 팟 푹 한 항 호앙 히엔 히에우 뚱 끄엉 꾸옥 김 미 마이 바오 비 옌 튀 투이 투엣 쑤언 후이 후에')));
const VN_S = '응우옌|응웬|응우엔|누엔|쩐|쯔엉|즈엉|응오|부이|후인|팜|르엉|호앙|딘|찐|레|보|판|당|도|호|황|리|마이|까오|찌에우';
// 이름 뒤 조사·호칭 앞까지
const JOSA = '(?=$|[^가-힣]|(?:이가|이는|이를|이의|이와|이도|이랑|이에게|이한테|에게서|에게|한테|께서|께|이랑|랑|하고|처럼|부터|네|님|씨|군|양|[이가은는을를의와과도만])(?=$|[^가-힣])|(?:학생|어머니|아버지|어머님|아버님|보호자|선생님|강사|교사))';
const WHO = '(?:학생|아동|어린이|친구|어머니|어머님|엄마|아버지|아버님|아빠|부모님?|학부모님?|보호자님?|할머니|할아버지|가족|가정|선생님?|교사|강사|님|씨|군|양)';
const WHO_NEXT = `(?=[ \\t]*${WHO}(?=$|[^가-힣]|은|는|이|가|을|를|의|에|께|와|과|도|만|님|한테|랑)|이?(?:에게|한테)|[ \\t]*(?:결석|지각|조퇴|전학|전입|전출|병결)(?![가-힣]*(?:률|계|서)))`;
const WHO_PREV = `(?<=(?:학생|아동|친구|원어민|강사|보조강사|교사|선생님|담임|전입생|전출생|편입생|보호자|학부모|어머니|아버지|이름|성명|성함|가정)[ \\t]*[:：(（]?[ \\t]*|(?<!\\d)\\d{1,2}번[ \\t]+)`;
const VN_FULL = new RegExp(`(?<![가-힣])(?:(?:응우옌|응웬|응우엔|누엔)(?:[ \\t]?(?:${VN_G})){0,3}|(?:${VN_S})[ \\t]?(?:티|반)(?:[ \\t]?(?:${VN_G})){1,2})${JOSA}`, 'g');
// 「황 반 장」 같은 우리말은 사람 이름으로도 읽혀 그대로 두고, 우리말에 흔한 「반」 앞의 짧은 성은 티(여성 이름)일 때만
const VN_WEAK = /^(?:레|보|판|당|도|호|황|리|마이)[ \t]?반/, WHO_AT = new RegExp(`^${WHO_NEXT}`);
const NAME_K = longFirst(set), SURE_K = longFirst(sure);
// 중국 이름: 성 + 샤오밍 꼴
const CN_S = '(?:(?:왕|리|장|류|천|양|자오|황|저우|우|쉬|쑨|마|주|후|궈|허|린|가오|뤄|정|량|쑹|탕|펑|덩|차오|쩡)[ \\t]?)?';
const RUN = `(?:[ \\t·](?!${WHO}|원어민|영어|담임|전입|전출|다문화|결석|해당|우리|친구|외국|같은|전체|모든)[가-힣]{2,7}${WHO_NEXT}|[ \\t·](?:${NAME_K}))`;
const SURE_RE = new RegExp(`(?<![가-힣])${CN_S}(?:${SURE_K})(?:(?:${RUN}){0,2})${JOSA}`, 'g');
const NEAR_RE = new RegExp(`(?<![가-힣])(?:${NAME_K})(?:[ \\t·](?:${NAME_K})){0,2}${WHO_NEXT}|${WHO_PREV}(?<![가-힣])(?:${NAME_K})(?:[ \\t·](?:${NAME_K})){0,2}${JOSA}`, 'g');
const REST_RE = new RegExp(`(?<=(?:○○○|〔이름\\d+〕)[ \\t·])(?:${NAME_K})${JOSA}`, 'g');
// 이름에만 나오는 소리(쩐·옌·샤·벡 …)가 든 낱말 + 사람 말
const ODD_RE = new RegExp(`(?<![가-힣])(?=[가-힣]*(?:[쩐쯔쨔옌셰쟈쥬뱌랴댜탸캬퍄벡]|(?<=[가-힣])샤|샨|잔드|조드|흐메|흐마))[가-힣]{3,8}${WHO_NEXT}`, 'g');

/* 로마자 이름 */
const L1 = "[A-Z][a-z]+(?:['’-][A-Za-z][a-z]*)?", LN = `${L1}(?:[ \\t]+(?:[A-Z]\\.|${L1})){0,3}`, CAPS = '[A-Z]{2,}(?:[ \\t]+[A-Z]{2,}){1,3}';
// 사람 말 앞에 와도 사람이 아닌 것(프로그램·기기·과목)
const TOOL = /^(?:Google|Zoom|Canva|Padlet|Kahoot|Classroom|You[Tt]ube|Excel|Word|English|Korean|Chinese|Microsoft|Office|Teams|Wee|Chrome|Chromebook|Class|Classting|Level|Grade|Group|Team|Native|Science|Math|Art|Music|School|Student|Teacher|Windows|Android|Apple|Samsung|Naver|Kakao|Notion|Scratch|Entry|Arduino|Python|Quizlet|Wordwall|Gather|Mentor|Mentee|Leader|Global|Digital|Smart|Green|Best|Good|New|The|All|Our|My|Dear|Mr|Ms|Mrs|Miss)$/;
const PAREN_K = '(?:[ \\t]?[(（][가-힣 \\t]{2,14}[)）])?';
const LAT = [
  new RegExp(`(?<![A-Za-z가-힣])(?:${LN}|${CAPS})${PAREN_K}${WHO_NEXT}`, 'g'),
  new RegExp(`(?<=(?:학생|아동|원어민|강사|교사|선생님|전입생|전출생|편입생|보호자|학부모|어머니|아버지|이름|성명|성함|Name|name|NAME)[ \\t]*[:：(（|][ \\t]*|(?:원어민|강사|전입생|전출생|편입생|이름|성명)[ \\t]+|(?<!\\d)\\d{1,2}번[ \\t]+|(?:원어민|영어)[ \\t]*교사[ \\t]+)(?<![A-Za-z])(?:${LN}|${CAPS})(?![A-Za-z])`, 'g'),
  // 흔한 로마자 이름 + 조사(「Alina가 결석」)
  new RegExp(`(?<![A-Za-z가-힣])(?:${W('Alina Aliya Aisha Fatima Mohammed Mohamed Muhammad Ahmed Ahmad Abdul Abdullah Ibrahim Yusuf Omar Ali Amina Victor Viktor Victoria Viktoria Alexander Alexandra Alexey Andrey Dmitry Dmitriy Sergey Vladimir Nikolai Anastasia Natalia Tatiana Elena Ekaterina Kristina Daria Polina Karina Diana Sofia Sofiya Maria Timur Rustam Aziz Michael David Daniel Emily Jennifer Jessica Christopher Robert William James John Thomas Sarah Emma Olivia Linh Huong Trang Thao Xiaoming Zihan Haoyu Haoran Yuki Haruto Sakura').join('|')})(?=이가|이는|이를|에게|한테|[이가은는을를와과의도])`, 'g'),
  // 베트남 성·우리 성의 로마자 표기 + 이름(사람 말이 없어도)
  new RegExp(`(?<![A-Za-z가-힣])(?:Nguyen|Tran|Pham|Huynh|Hoang|Phan|Truong|Duong|Kim|Lee|Choi|Jeong|Jung|Kang|Yoon|Hwang|Kwon|Ahn|Seo|Bae|Baek|Heo|Noh|NGUYEN|TRAN|PHAM|HUYNH|HOANG|KIM|LEE|PARK|CHOI|JEONG|JUNG|KANG|YOON)[ \\t]+(?:${L1}|[A-Z]{2,})(?:[ \\t](?:${L1}|[A-Z]{2,})(?![A-Za-z])|-[A-Za-z][a-z]+){0,2}(?![A-Za-z])`, 'g')
];

/* 외국 이름이 있는 곳 [{ start, end }] (겹치지 않게, 앞에서부터) */
export function foreignSpans(text) {
  const s = String(text == null ? '' : text), out = [];
  if (!s) return out;
  const add = m => { if (m[0].trim()) out.push({ start: m.index, end: m.index + m[0].length }); };
  if (/[가-힣]/.test(s)) {
    for (const m of s.matchAll(VN_FULL)) if (!VN_WEAK.test(m[0]) || WHO_AT.test(s.slice(m.index + m[0].length))) add(m);
    for (const re of [SURE_RE, NEAR_RE, REST_RE, ODD_RE]) for (const m of s.matchAll(re)) add(m);
  }
  if (/[A-Z][A-Za-z]/.test(s)) for (const re of LAT) for (const m of s.matchAll(re)) if (!TOOL.test(m[0].split(/[ \t(（]/)[0])) add(m);
  out.sort((a, b) => a.start - b.start || b.end - a.end);
  return out.reduce((l, x) => { const p = l[l.length - 1]; if (p && x.start < p.end) { p.end = Math.max(p.end, x.end); return l; } l.push({ ...x }); return l; }, []);
}
/* 외국 이름을 fill로 바꿈 → { text, masked } */
export function maskForeign(text, fill = () => '○○○') {
  const s = String(text == null ? '' : text), hits = foreignSpans(s);
  let out = s;
  for (const { start, end } of hits.slice().reverse()) out = out.slice(0, start) + fill(end - start) + out.slice(end);
  return { text: out, masked: hits.length };
}
