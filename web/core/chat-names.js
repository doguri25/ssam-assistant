/* 「쌤」 채팅의 사람 이름 가리기 (채팅 기록·AI로 보내는 글·메뉴에 넘기는 글). 화면 없이 돌아감(시험).
   흔한 성 + 흔한 이름(두 글자) 목록으로 봄: 「김민수가」「박지훈 결석계」「이서연이」「김민수네」, 성 없이 「민준이가」(받침 있는 이름 + 이 + 조사).
   이름 목록에 없어도 앞뒤에 「학생·어머니·선생님·님·결석·상담」이나 「담임·회장·이름:」이 붙으면 이름 글자로만 된 낱말은 가림.
   「구구단을」「모둠원과」「마무리를」「한국사를」「고무줄을」「조각품을」처럼 흔한 성 글자로 시작하는 낱말은 그대로 */
import { SURNAME, MASK, nameCell, loneName, roName, roSpot, roGivenName, maskKnown, PLAIN_JOSA, SCHOOL } from './privacy.js';
import { maskForeign, foreignSpans } from './foreign-names.js';
import { fullName, givenOnly, givenAlone } from './given-names.js';

/* 흔한 이름(성을 뺀 두 글자): 요즘 학생 이름과 선생님·보호자 나이대 이름. 흔한 낱말과 겹치는 것(정한·해진·어진·하진·대한·성원·정원·연수·진주·나라)은 뺌 */
const NAMES = (
  '민준 서준 도윤 예준 시우 하준 주원 지호 지후 준우 준서 건우 도현 현우 지훈 우진 선우 서진 민재 현준 연우 유준 정우 승우 승현 시윤 준혁 은우 지환 승민 지우 유찬 윤우 '
  + '민성 준영 시후 진우 지원 수호 재윤 시현 동현 수현 태윤 민규 재원 한결 민우 재민 은찬 윤호 시원 이준 민찬 지안 시온 성민 준호 승준 성현 이안 현서 재현 하율 지성 태민 '
  + '예성 민혁 우빈 은호 태현 하람 도하 로운 이현 태양 준수 동하 지한 서우 은성 준희 현성 재희 지율 태준 주안 우현 도원 도진 도경 도겸 도영 서후 서율 시훈 시안 아준 예찬 '
  + '유건 윤재 은결 재하 준원 지오 지완 태오 하민 해준 현빈 정민 민호 성준 동건 동욱 상현 승훈 종현 태호 현수 경민 규민 대현 도훈 동민 동훈 민석 민수 병준 상우 상민 '
  + '석진 성우 성훈 세준 승재 영민 영훈 용준 우성 원준 윤성 재성 재훈 정훈 정현 종민 주형 준성 지혁 진호 진혁 창민 철민 태훈 태희 한빈 현민 현석 형준 호준 희찬 건희 경준 '
  + '광민 규현 기현 남준 대호 덕수 동진 명수 명준 무진 범수 범준 병현 보현 상훈 상철 석훈 선호 성진 성호 세훈 승호 시혁 영수 영호 영진 용호 우석 원석 은재 인호 인수 재석 '
  + '재우 재준 재호 정호 정수 종수 종훈 주호 준기 지섭 지웅 진수 진영 창호 철수 철호 태성 태우 태웅 한솔 현기 현진 형석 호진 효준 광수 병철 상수 성수 승철 영철 용수 종철 '
  + '동수 동규 상욱 성욱 승욱 재욱 종욱 지욱 현욱 주혁 민기 성기 영기 현규 승규 재규 동원 상준 상진 병수 병호 병훈 영준 영규 용진 용민 재영 종호 주현 철진 태영 현철 현호 '
  + '형민 명호 명진 문수 석호 세진 원호 기훈 기범 경호 경훈 광호 광현 '
  + '서연 서윤 서현 민서 하은 하윤 윤서 지유 지민 채원 지윤 은서 수아 다은 예은 지아 수빈 소율 예린 예원 소윤 하린 시은 유진 채은 윤아 유나 가은 서아 예서 아린 다인 '
  + '수민 서영 민지 예나 아윤 지현 소은 주아 나은 서은 혜원 다연 수연 시아 아인 채윤 은채 유하 지수 하연 소연 나연 예지 이서 연서 다윤 리아 라희 로아 다현 채아 '
  + '사랑 하나 하늘 보람 슬기 미소 가람 나래 초롱 아름 다솜 은비 한별 보민 민아 수진 혜진 은지 지혜 수정 은정 현정 미정 미영 정희 경희 영희 은희 미경 수경 지영 소영 '
  + '은영 선영 혜영 민영 현주 은주 미주 지은 혜인 예진 유리 세영 세은 수지 혜수 혜림 혜린 유정 윤정 은경 지연 미연 소희 은혜 혜지 보영 보은 선희 순희 정은 정아 수희 은아 '
  + '미선 미진 미숙 영숙 정숙 경숙 명숙 혜정 혜선 혜숙 연희 서희 채린 예림 예슬 아영 아현 나영 나현 주희 주은 주연 하영 하경 혜민 민정 민희 선아 소민 소정 소현 수인 승아 '
  + '승연 시연 아라 연아 영서 예빈 예솔 유빈 유주 윤지 윤희 은빈 은솔 인영 정윤 정인 주하 지나 지선 지예 지인 진아 진희 채연 해인 현아 현지 효원 효정 효주 희원 희정 경아 '
  + '경은 경미 미란 미라 미나 미현 미희 선미 선경 선주 성희 성은 성아 수미 순영 숙희 연경 영미 영란 영은 영주 영아 옥희 유경 유미 윤미 은미 은실 은숙 인숙 인희 정미 정란 '
  + '정연 정애 주영 지숙 지애 지희 현숙 현미 혜경 혜련 희경 희숙 희진 수영 연주 혜성 은하 '
  + '다온 라온 가온 서온 이레 소담 단비 은별 별하 하랑 도담 다올 누리 우주 민주 새롬 하엘').split(/\s+/).filter(Boolean);
// 「다」로 끝나는 이름(이바다·한바다): 목록 밖 이름은 낱말 끝 글자(LOOSE_END — 「다」는 「나가다가」「지나다가」「마시다가」 같은 동사 끝)로 걸러서 목록에 따로 둠.
// 이름 글자(SYL)에는 넣지 않음(「바」가 들어간 다른 낱말을 이름으로 보지 않게). 성 없이 「바다가」(바다)는 낱말(WORDLIKE)
const DA_NAMES = ['바다'];
export const GIVEN = new Set([...NAMES, ...DA_NAMES]);
// 이름에 쓰이는 글자(목록 밖 이름을 볼 때 두 글자 모두 이 글자여야 함) + 요즘 이름에 흔한 글자(서이든·김윤설·이하휘·박솔빛)
const SYL = new Set(NAMES.join('') + '든설휘빛');
/* 낱말과 같은 이름: 성 없이 쓰면(「하나가」「미소를」「지원이 필요」「정수를 더함」) 낱말일 수 있어 성 없는 이름 규칙에서는 뺌.
   (「김하나가」처럼 성이 붙거나 「하나는이」가 아니라 「하나 어머니」처럼 가족 말이 붙으면 이름) */
export const WORDLIKE = new Set(('하나 미소 우주 누리 슬기 보람 사랑 하늘 나래 이레 단비 은하 지혜 은혜 유리 연주 현지 현미 영아 정수 상수 진수 인수 지수 준수 선호 수호 경호 '
  + '성기 동수 민주 지나 가람 초롱 한결 한별 아름 태양 시원 지원 수정 수영 진영 혜성 지연 재원 동원 시연 지인 주연 수경 미정 미숙 정숙 미진 재현 지성 시안 로운 성현 바다').split(' '));
// 동사와 같은 이름 + 는(「지우는 습관」「재우는」「태우는」)
const VERB_NAME = new Set(['지우', '재우', '태우']);
// 외자 이름(「김솔 학생」「이름: 박준」): 앞뒤에 사람을 가리키는 말이 있을 때만
const ONE = new Set('솔율별결준윤혁훈현민진찬산한빈린람겸건휘웅철호'.split(''));
// 흔한 성 글자 + 흔한 이름과 겹치는 낱말(이름이 아님)
const EXCEPT = new Set(('현미경 정지선 고시원 진지한 편하진 심하진 강하진 이야기 구성원 임원진 인원수 연수원 유치원 공무원 지원서 주소지 소재지 이순신 안중근 유관순 장영실 '
  + '김유신 정약용 강감찬 윤봉길 안창호 방정환 주시경 김정호 최무선 문익점 허난설 신사임 이육사 한용운 김소월 윤동주 홍길동 심청이 이몽룡 성춘향 '
  + '이민자 이번주 지난주 다음주 이번달 이로운 남은지 소인수 정해진 주어진 길어진 강해진 편해진 심해진 '
  // 흔한 성 글자 + 이름에 쓰는 두 글자인 낱말(「도우미가」「마무리를」「유리창이」「민주주의」)
  + '도우미 마무리 최우수 옥수수 은하수 원주민 이주민 민주주 유리창 우주선 손수건 조리원 지도원 모둠원 정원사 조리사 '
  // 흔한 성 글자 + 이름 목록의 두 글자인 낱말 + 로(「임시안으로」「예시안으로」「정동진으로」)
  + '임시안 예시안 백지안 정동진 공문철 '
  // 「10월 예정인 행사」
  + '예정인 '
  // 흔한 성 글자 + 이름 글자 두 글자인 생물·물건·시설 낱말(「송사리, 금붕어」「고사리, 도라지」 — 쉼표로 늘어놓으면 이름 목록으로 보였음)
  + '모서리 송사리 고사리 오소리 소나무 천문대 유리병 손수레 '
  // 흔한 성 글자 + 이름 글자 두 글자인 교과 낱말(「원주율 반지름 구하기」「오대양 육대주」 — 빈칸으로 이어 쓰면 이름 목록으로 보였음)
  + '원주율 반지름 오대양 육대주 기후대 용수철 오리온 '
  // 흔한 성 글자로 시작하는 빛깔 낱말(「하늘빛을」「연두빛이」)
  + '하늘빛 노을빛 주황빛 주홍빛 황금빛 연두빛 구릿빛 구리빛 장밋빛 우윳빛 우유빛 은은빛 신비빛 유리빛 오색빛 진주빛 '
  // 흔한 성 글자로 시작하는 평가·결과 낱말 + 가·과(「3월 진단평가 결과」「기초평가 미도달」「진단결과 읽기 미도달」 — 기초학력·행특 메모 넓이(memo)에서 「○○○가」가 됐음)
  + '진단평 기초평 정기평 추가평 최종평 차시평 진도평 진단결').split(' ').concat(PLAIN_JOSA, [...SCHOOL])); // 직함 뒤 보통 말(「학생 전원이」)·학교 낱말(「지하철은」「이수율이」)도 privacy와 같이
// 두 글자(성 + 외자)인데 흔한 낱말(「학교 기준 양식」「반별 학생 수」「학생을 위한 선생님의 역할」「인솔 교사」「인솔 선생님께」 — 뒤에 호칭이 와도 이름이 아님)
const EXCEPT2 = new Set('기준 표준 제한 성별 반별 조별 주별 표별 편한 심한 위한 인솔 이민 고민 주민 국민 도민 정진 전진 공현 차진 안진 오진 강진 노현 지진 추진 홍진 남산 한산 기한 우산 유산 원산 진산 반찬 기혁 신혁 구현 표현 모현 노한 공한 방한 반한 원한 유한 기호 신호 구호 보호 선호 주호 장호 전호'.split(' '));
// 위에 없는 두 글자 낱말(성 + 외자와 같은 꼴): 부서·「선정됨」 옆이나 줄 앞 「이름:」 자리에서만 이름으로 보지 않음(「여건:」「공람 연구부」)
const PLAIN2 = new Set(('강산 강철 강호 경진 경한 경호 고별 고산 고철 고한 공든 공람 공민 공산 공훈 구민 구한 국빈 국산 국철 국한 국호 금한 기린 기별 기진 노산 도산 마산 마진 명산 명한 모든 모진 문민 문진 문호 방진 방호 배웅 백호 변호 봉건 봉한 '
  + '서민 서한 석산 선결 선린 선산 선진 선한 선현 설산 성찬 성호 소산 소진 소한 손든 송별 신진 양산 양철 양호 어민 어진 엄호 여건 여진 여한 연민 연찬 연혁 연호 염산 예찬 예산 오산 오찬 위산 유람 이든 이산 이율 이전 인민 인산 인준 전철 전한 정결 정든 정산 '
  + '계산 연산 전산 제철 조준 조찬 주빈 주한 지휘 진단 진한 천민 천한 추산 추한 편린 하산 하한 한결 한철 허한 황산 변혁 편찬 구별 변별 차별 이별 유별 선별 연결 표결 의결 조율 선율 전율 안건 조건 용건 문건 이건 남한 연한 권한 신한 정한 변한 인한 금빛').split(' '));
const DOUBLE = /^(?:남궁|황보|제갈|선우|독고)/;

/* 이름 뒤에 바로 붙는 말: 호칭·가족(김민수네·김민수님) + 조사(「김민준으로」도)·이다 */
const GLUE = '(?:님|씨|군|양|네|학생|학부모|어머니|어머님|아버지|아버님|부모님|엄마|아빠|선생님|쌤)';
const JOSA = '(?:이가|이는|이를|이랑|이와|이하고|이도|이의|이만|이한테|이에게|이처럼|이네|에게서|한테서|에게|께서|한테|하고|이랑|까지|부터|처럼|보다|마저|조차|밖에|이나|이며|이고|이야|이요|이에요|예요|이다|이었|였|입니다|이라고|라고|이라는|라는|이든|든|아|야|으로부터|로부터|으로|[은는이가을를과와의에도만께랑로])';
const SUFFIX = new RegExp(`^(?:${GLUE}${JOSA}?|${JOSA})?$`);
const GLUED = new RegExp(`^${GLUE}`);
// 성 없는 이름 + 이 + 조사(「민준이가」「서연이는」 — 「지원이 필요」처럼 조사가 없으면 아님)
const GIVEN_I = new RegExp(`^(?:가|는|를|랑|도|의|만|한테|에게|하고|와|네|처럼|보다|까지|부터|께|아)$`);
// 뒤 낱말(사람을 가리킴): 호칭·가족·학생 일(결석·상담 …)
const NEXT_CUE = /^(?:학생|학부모|어머니|어머님|아버지|아버님|부모님|보호자|엄마|아빠|할머니|할아버지|선생님|선생|쌤|교사|강사|부장|주무관|님|씨|군|양|네|가족|결석|지각|조퇴|상담|병결|생일|전학|전입|전출|입원|다침|부상)/;
// 성 없는 이름 뒤(가족만: 「민수 엄마」「지우 어머니」 — 「지원 학생」은 지원 받는 학생일 수 있어 뺌)
const FAMILY = /^(?:학부모|어머니|어머님|아버지|아버님|부모님|보호자|엄마|아빠|할머니|할아버지|네(?![가-힣]))/;
// 가족 말을 붙여 쓴 꼴(「민수엄마가」「서연이엄마가」「민수네엄마가」 — 「지원학부모회」는 아님)
const FAMILY_GLUED = /^이?네?(?:어머니|어머님|아버지|아버님|부모님|학부모(?!회|교실)|보호자|엄마|아빠|할머니|할아버지)/;
// 외자 이름 뒤(호칭만)
const HONOR = /^(?:학생|학부모|어머니|어머님|아버지|아버님|부모님|보호자|엄마|아빠|선생님|선생|쌤|교사|강사|님|씨|군|양)/;
// 사람이 받거나 맡는 일(「박솔 수상」「남다율 위촉」): 목록 밖 이름도(spotName)
const AWARD = /^(?:선정(?:됨|되|되어|자|$)|수상|입상|입선|당선|우승|임명|위촉|합격|발탁|선출|표창|전보|부임)/;
// 앞 낱말(직책·이름 칸)
const PREV_CUE = /^(?:담임|부담임|회장|부회장|반장|부반장|이름|성명|학생명|담당|담당자|강사|전입생|전출생|편입생|신고자|목격자|피해자|가해자|민원인|제보자)$/;
// 직함·맡은 일과 괄호로 붙은 이름(「교무부장(남다율)」「사회자(남다율), 기록(탁보결)」「담임 선생님(남다율)께」「탁보결(교무부장)」) — 괄호를 바로 닫을 때만.
// 「사회(한국사)」의 사회는 교과라 「사회자」만
const PAREN_CUE = /^(?:[가-힣]{0,4}부장|교감|교장|교감님|교장님|부?담임|선생님|교사|사회자|진행자|기록자|보고자|작성자|발표자|간사|위원장|부위원장|위원|주무관|실무사|강사|담당|담당자|인솔자|문의|기록|진행|촬영|회장|부회장|반장|부반장|총무|서기)$/;
// 받침(「민준」의 준)
const batchim = ch => { const c = ch.charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 && c % 28 !== 0; };
// 목록 밖 이름을 볼 때 이름으로 보지 않는 끝 글자(조사·낱말 끝: 「오늘은」「정하기」「지도안」「신청서」, 「한국사·조리사」「유창성·진정성」「우수상」)
const LOOSE_END = /[은는이가을를도의에로와과만기함임음됨짐줌씀큼냄림침힘히게서말글길날일들적력감화회권별제법실부생표단방작비장품물집책판증점식터반란락문약료금소당번처넷스님안관교과업계육습정한할된될던운른간친쓴쓸본볼둔줄갈낸낼인라며고니다요지데면까야여사성상랑께]$/;
// 사람에게 붙는 조사(목록 밖 이름도 이것이 붙으면 이름으로 봄 — 을·를·과·와는 「구구단을」「모둠원과」처럼 낱말에 흔해서 행특 메모에서만)
const PERSON = /^(?:이|가|은|는|랑|이랑|한테|에게|하고|의|께서|이가|이는|이한테|이에게|이하고|이의|한테서|에게서)$/;
// 「~하는·~리는·~지는」(정리하는·기다리는·정해지는): 동사 + 는이라 이름으로 보지 않음
const VERB_NEUN = /[하리지시주우이오가보서]$/;
// 홀로 쓴 목록 밖 이름 뒤의 메모 말(「김다빈 발표 잘함」「최윤슬 오늘 지각」)
const MEMO_NEXT = /^(?:발표|칭찬|잘함|잘했|잘하|열심히|성실|집중|참여|노력|수업|숙제|과제|청소|도움|도와|다툼|다퉜|싸움|싸웠|울음|울었|아파|아프|아픔|다쳤|보건실|오늘|어제|모둠|독서|태도)/;
// 「…해」 동사(양보해·설명해·주도해) 뒤에 오는 보조 동사·말(「줌」「주었음」「나감」「냄」「봄」「보임」「둠」「놓음」「드림」「함께」)
const HAE_AUX = /^(?:줌|준|줄|줘|줬[가-힣]?|주(?:었|어|고|며|는|기|려|니|면|시|셨|심)[가-힣]{0,2}|봄|본|볼|봐|봤[가-힣]?|보(?:았|아|고|며|는|기|려|니|면|임|였|이|여)[가-힣]{0,2}|나(?:감|간|갈|갔|가)[가-힣]{0,2}|냄|낸|낼|냈[가-힣]?|내(?:고|며|는|기|어|었)[가-힣]{0,2}|감|갈|갔[가-힣]?|가(?:고|며|는|기|면)[가-힣]{0,2}|옴|왔[가-힣]?|오(?:고|며|는|기)[가-힣]{0,2}|둠|둔|둘|둬|뒀[가-힣]?|두(?:고|며|는|기|어|었)[가-힣]{0,2}|놓(?:음|은|을|았|아|고|으며|는)[가-힣]{0,2}|버(?:림|린|렸|리)[가-힣]{0,2}|드(?:림|린|릴|렸|리)[가-힣]{0,2}|함께)$/;
// 성 없는 이름 + 이것(「지호가」「준서는」「서아를」「예나랑」 — 받침 없는 이름), 받침이 있어도 없어도(「민수도」「하준한테」)
const GIVEN_V = /^(?:가|는|를|랑|와)$/, GIVEN_ANY = /^(?:한테|에게|하고|도|만|의|처럼|보다)$/;
// 성 없는 이름을 홀로 쓰고 뒤에 오는 말(「시우 학생」「민수 결석」 — 낱말 같은 이름은 뺌)
const GIVEN_ILL = /^(?:결석|지각|조퇴|병결|상담|전학|생일)/; // 「다율이」 뒤에 와서 사람임을 알려 주는 말
const GIVEN_NEXT = /^(?:학생|군|양|결석|지각|조퇴|병결|상담|때문|또(?!는)|오늘|요즘|자꾸|문제(?![집지])|좀$)/;
// 행특 메모(memo)에서 목록 밖 이름에 넓게 보는 조사(을·를·과·와·도·만 …) — 이름 글자가 아닌 글자가 있으면 사람 조사만, 예전 규칙(nameCell)으로
// 「~같」: 「한결같이·한결같은」(한결 + 같다)은 이름이 아님
const OLD_END = /[이가는을를의에도만와과로한할된던운간친른막움님기상왕년자함임음됨옴짐줌봄둠씀큼냄킴림침힘히게서말글길날일들적력감개심같]$/;

/* 행특·기초학력 메모 속 친구 이름(memo): 흔한 이름 목록에도 이름 글자에도 없는 이름(「오새봄을 도와줌」「황이룸 도와줌」「윤봄에게 양보함」)은 사람끼리 하는 일이 이어질 때 가림.
   이름 꼴인지는 privacy loneName. 「배려심이 깊음」「도마뱀을 좋아함」처럼 그런 말이 없으면 그대로 */
const FR_SKIP = '^\\s*(?:(?:잘|많이|자주|늘|항상|먼저|서로|매우|정말|더|또|계속|자꾸|가끔|직접|꾸준히|친절히|친절하게|따뜻하게|몰래|심하게|크게|세게)\\s+){0,2}';
const FR_CARE = '도와|돕|도움|돌보|돌봐|보살|위로|격려|칭찬|놀리|놀려|놀림|때리|때려|때림|괴롭|응원|달래|달램|부축|따돌|꼬집|감싸';
const FR_OBJ = new RegExp(`${FR_SKIP}(?:${FR_CARE}|배려|업[고어]|챙기|챙겨|챙김|기다[리려림]|이끌|가르|불러|부르|밀[치쳐어]|설득|데[려리]|안아|존중|추천|소개|보호|걱정|방해|함께|같이)`), FR_CARE_AT = new RegExp(`${FR_SKIP}(?:${FR_CARE})`);
const FR_WITH = new RegExp(`${FR_SKIP}(?:함께|같이|짝|단짝|청소|놀[고아며이았]|놂|놀았|다투|다툼|다퉜|말다툼|싸우|싸움|싸웠|친하|친해|친함|친밀|친구|어울|협력|협동|대화|이야기|의논|상의|장난|화해|번갈|사이|역할|의견|부딪|갈등|모둠|나누|나눠|나눔|발표)`);
const FR_SUBJ = new RegExp(`${FR_SKIP}(?:다치|다쳤|다친|아프|아파|아팠|아픈|우는|울[고자었먹]|울음|넘어|속상|힘들|힘듦|부탁|말하|말을|말함|때려|때리|때림|놀려|놀리|놀림|괴롭|싸우|싸웠|싸움|도와|실수|혼자|던지|던져|빌려|빼앗|뺏|잃어|서운|미안|사과|양보|결석|지각|조퇴|전학|화를|화가|짜증)`);
const FR_TO = /^이?(?:에게|한테)(?:서|는|도|만)?$/, FR_WITH_S = /^이?(?:과|와|랑|하고)(?:도|는|만)?$/, FR_OBJ_S = /^이?(?:을|를|도|만)$/, FR_SUBJ_S = /^이?(?:이|가|은|는|도|만)$/;
// 이름처럼 생긴 보통 말(사람·동물·물건·마음)
const FR_NOT = new Set(('강아지 고양이 반려견 맹인견 도마뱀 원앙새 구관조 나무늘 민달팽 배추벌 소금쟁 이구아 장수풍 장애우 장애아 장애인 여자애 남자애 여자아 남자아 어린애 어린이 어르신 이재민 노약자 방문객 이방인 우리편 우리팀 심사위 손아래 하급생 '
  + '이미지 고구마 고무줄 고무공 공깃돌 공기돌 도미노 마니또 모서리 반찬통 변신춤 손전등 손거울 양치컵 우유곽 우유갑 원기둥 유리컵 장구채 주먹밥 지점토 채소밭 탁구공 배구공 배식차 우체통 편지지 유모차 조약돌 제기차 모종삽 모종컵 명찰줄 안전모 안전바 안전줄 '
  + '방역복 추리닝 전동휠 마이크 현미경 한지공 고깔모 모래성 마술쇼 함박눈 나팔꽃 민들레 백일홍 안개꽃 용담꽃 은행잎 장미꽃 제비꽃 진달래 봉숭아 한라봉 양보심 배려심 이해심 인내심 우애심 자존심 조심성 하소연 구슬땀 고집쟁 문제아 성교육 정답률 민주주').split(' '));
const FR_ONE = new Set([...ONE, ...'빛봄샘']), FR_NOT2 = new Set('구별 변별 차별 이별 유별 선별 연결 표결 의결 조율 선율 전율 안건 조건 용건 문건 이건 남한 연한 권한 금빛 옥빛 은빛 안봄 예산 정산 계산 연산 전산 변혁 편찬 도민 우민 이윤 문현 어찬'.split(' '));
function friend(tok, after) {
  if (!SURNAME.has(tok[0])) return 0;
  const said = (s, two) => FR_TO.test(s) || (FR_WITH_S.test(s) && FR_WITH.test(after)) || (FR_OBJ_S.test(s) && (two ? FR_CARE_AT : FR_OBJ).test(after)) || (FR_SUBJ_S.test(s) && FR_SUBJ.test(after)) || (!s && !two && FR_CARE_AT.test(after));
  const n = tok.slice(0, 3), s = tok.slice(3);
  if (tok.length >= 3 && loneName(n) && !EXCEPT.has(n) && !FR_NOT.has(n) && !(s === '는' && VERB_NEUN.test(n)) && said(s, false)) return 3;
  const m = tok.slice(0, 2);
  return tok.length > 2 && FR_ONE.has(tok[1]) && !EXCEPT2.has(m) && !FR_NOT2.has(m) && said(tok.slice(2), true) ? 2 : 0;
}

/* 낱말 하나(tok)를 보고 가릴 길이(앞에서부터)를 돌려줌(없으면 0). prev·next: 앞뒤 한글 낱말, before·after: 낱말 앞·뒤 글(「로」 자리 보기).
   memo: 행특 메모(잘못 가려도 덜 아까움 — 을·를·과도, 홀로 쓴 이름도), first: 줄의 첫 낱말 */
function hit(tok, prev, next, { memo = false, first = false, before = '', after = '', parenNext = '' } = {}) {
  // 「3번 남다율」「남다율(3번)」: 번호 바로 옆 이름, 「생일: 남다율」도 사람을 가리킴
  const cue = NEXT_CUE.test(next || '') || PREV_CUE.test(prev || '') || (prev === '번' && /\d\s*번\s*$/.test(before))
    || (prev === '생일' && /생일\s*[:：]\s*$/.test(before)) || /^\s?[(（]\s*\d{1,2}\s*번\s*[)）]/.test(after)
    // 「교무부장(남다율)」「담임 선생님(남다율 선생님)께」: 직함 바로 뒤 괄호 안 이름, 「탁보결(교무부장)」: 이름 바로 뒤 괄호 안 직함
    || (PAREN_CUE.test(prev || '') && /[(（]\s*$/.test(before) && /^\s*(?:선생님|님)?\s*[)）]/.test(after)) || PAREN_CUE.test(parenNext || '');
  // 이름만 적는 자리: 「남다율 선정됨」, 줄 앞 「남다율: 보고서」
  const spot = AWARD.test(next || '') || (first && /^\s*[:：]/.test(after));
  // 「로·으로(부터)」(s)는 이름 자리일 때만(privacy.js roSpot — 「바꿔·정함·뽑」 앞, 「로부터」는 「연락·받」 앞). 「예정대로」「노란색으로」는 낱말 끝 글자로도 거름(roName).
  // 목록의 이름(g)은 「로 해 줘·로 함」 앞에서도(「담당자를 김민준으로 해 줘」)
  const ro = (s, g = '') => !/^으?로/.test(s) || roSpot(s, before, after, GIVEN.has(g));
  // 두 글자 성(남궁·황보·제갈·선우·독고) + 두 글자 이름
  if (DOUBLE.test(tok) && tok.length >= 4) {
    const g = tok.slice(2, 4), s = tok.slice(4);
    if (SUFFIX.test(s) && ro(s, g) && (GIVEN.has(g) || ((cue || GLUED.test(s)) && SYL.has(g[0]) && SYL.has(g[1])))) return 4;
  }
  // 성 + 두 글자 이름: 목록의 이름이면 조사가 붙든 홀로 쓰든. 목록 밖이면 두 글자 모두 이름 글자이고, 낱말 끝이 아니고,
  // 앞뒤에 사람을 가리키는 말이 있거나 사람 조사가 붙거나 홀로 쓰고 뒤에 메모 말이 올 때(행특 메모는 조사가 무엇이든·홀로 써도)
  if (tok.length >= 3 && SURNAME.has(tok[0])) {
    const n = tok.slice(0, 3), g = n.slice(1), s = tok.slice(3);
    // 「로·으로」: 목록의 이름(「김민준으로」 — 끝 글자가 지안·은지·민호여도)은 이름 자리일 때, 목록 밖은 낱말 끝 글자도 봄(「공문체로」「노란색으로」는 아님)
    const roOk = !/^으?로/.test(s) || roName(n, s, before, after);
    if (!EXCEPT.has(n) && SUFFIX.test(s) && ro(s, g)) {
      // 「설정은」「인정은」「여성은」처럼 받침 있는 두 글자 낱말 + 은은 이름(정은·성은·영은·경은)과 같아 보여서, 홀로 쓰면 앞뒤를 봄
      const topic = g[1] === '은' && batchim(g[0]) && !s;
      // 「지도하는」「이동하는」「공유하는」「구별하는」: 이름(도하·동하·유하·별하) + 는과 같아 보이는 동사로 봄(「지도하는 교사」처럼 뒤에 사람 말이 와도)
      const verb = s === '는' && g[1] === '하';
      // 성과 함께일 때만 보는 이름(given-names.js — 「박솔빛 선정됨」「남다율: …」)도 앞뒤에 사람 말이 없어도
      if ((GIVEN.has(g) || fullName(n, s)) && (!topic || cue) && !verb) return 3;
      if (spot && !s && spotName(n)) return 3;
      // 「로·으로」 이름 자리에서 끝 글자가 낱말 끝과 같은 흔한 이름(「담당자를 김정대로 바꿔 줘」 — privacy roGivenName)
      if (/^으?로/.test(s) && roOk && roGivenName(n)) return 3;
      // 「양보해 줌」「설명해 줌」「주도해 나감」「제안해 함께」「성실해 보임」: 조사 없이 홀로 쓰고 뒤에 「-해」 다음에 오는 보조 동사(주다·보다·나가다·내다·가다·오다·두다·놓다·
      // 버리다·드리다·보이다)나 「함께」가 이어지는 「…해」는 동사(-하여)라 행특 메모(memo)에서도 이름으로 보지 않음.
      // 다른 낱말 앞(「남다해 때문에 울음」「남다해 괴롭힘」「탁지해 놀림에」)·사람 말(「김다해 학생」)·메모 말(「김다해 발표 잘함」) 앞은 예전처럼 이름으로 봄.
      // 조사가 붙은 「김다해가·김다해를」도 그대로 가림
      const hae = !s && n[2] === '해' && !cue && HAE_AUX.test(next || '');
      if (roOk && !LOOSE_END.test(n) && !hae && !(s === '는' && VERB_NEUN.test(n))) {
        const syl = SYL.has(g[0]) && SYL.has(g[1]);
        if (syl && (cue || GLUED.test(s) || PERSON.test(s) || (!s && MEMO_NEXT.test(next || '')) || memo)) return 3;
        // 행특 메모: 한 글자가 이름 글자가 아니어도 사람 조사가 붙으면(「박찬울이」) — 흔한 낱말(nameCell)·낱말 끝(「지우개가」)은 빼고
        if (memo && !syl && (SYL.has(g[0]) || SYL.has(g[1])) && PERSON.test(s) && nameCell(n) && !OLD_END.test(n)) return 3;
      }
    }
  }
  // 성 없는 이름 + 이 + 조사(「민준이가」「서연이는」), + 이 + 가족(「민준이 엄마」) — 「지원이 필요」처럼 조사가 없으면 아님
  if (tok.length >= 3 && tok[2] === '이') {
    const g = tok.slice(0, 2), s = tok.slice(3);
    if (GIVEN.has(g) && batchim(g[1]) && (GIVEN_I.test(s) || (!s && FAMILY.test(next || '')))) return 3;
    // 흔한 이름 목록에 없는 이름도(「다율이가 울었어요」「솔빛이 어머니」「다율이 결석」)
    if (batchim(g[1]) && ((givenOnly(g) && /^(?:가|는|를|랑|도|의|만|한테|에게|하고|처럼|보다|께)$/.test(s)) || (s === '네' && givenAlone(g) && /^(?:집|가족|부모|식구)/.test(next || '')) || (!s && givenAlone(g) && (FAMILY.test(next || '') || GIVEN_ILL.test(next || ''))))) return 3;
  }
  if (tok.length === 2 && givenAlone(tok) && FAMILY.test(next || '')) return 2;
  // 성 없는 이름 + 가족(「민수 엄마」「지우네」)
  if (GIVEN.has(tok.slice(0, 2)) && (tok.length === 2 ? FAMILY.test(next || '') : /^네(?:가|는|를|도|에|의|랑)?$/.test(tok.slice(2)))) return 2;
  if (GIVEN.has(tok.slice(0, 2)) && FAMILY_GLUED.test(tok.slice(2))) return tok[2] === '이' && batchim(tok[1]) ? 3 : 2;
  // 성 없는 이름(낱말 같은 이름은 빼고): 받침 없는 이름 + 가·는·를·랑(「지호가」「준서는」), 받침 있는 이름 + 이(「민준이 오늘 결석」),
  // 홀로 쓰고 뒤에 「학생·결석·상담」(「시우 학생」). 행특 메모는 조사가 무엇이든(「민준을」), 줄 첫 낱말이면 홀로 써도(「민준 발표 잘함」)
  const g2 = tok.slice(0, 2);
  if (GIVEN.has(g2) && !WORDLIKE.has(g2)) {
    const s = tok.slice(2);
    if (!batchim(g2[1]) && GIVEN_V.test(s) && !(s === '는' && VERB_NAME.has(g2))) return 2;
    if (GIVEN_ANY.test(s) || (batchim(g2[1]) && (s === '이' || s === '과'))) return 2;
    if (!s && GIVEN_NEXT.test(next || '')) return 2;
    if (memo && (s ? SUFFIX.test(s) && ro(s) && !GLUED.test(s) && !(s === '는' && VERB_NAME.has(g2)) : first)) return 2;
  }
  // 외자 이름(성 + 한 글자): 「김솔 학생」「김솔님」「이름: 박준」「강사 김솔」
  if (tok.length >= 2 && SURNAME.has(tok[0]) && ONE.has(tok[1]) && !EXCEPT2.has(tok.slice(0, 2))) {
    const s = tok.slice(2);
    if (SUFFIX.test(s) && ro(s) && (HONOR.test(next || '') || PREV_CUE.test(prev || '') || /^(?:님|씨|학생)/.test(s) || (spot && !s && !PLAIN2.has(tok)))) return 2;
  }
  return memo ? friend(tok, after) : 0;
}

/* 줄 안의 사람 이름을 ○○○로(조사·호칭은 남김) → { text, masked }. memo: 행특 메모(더 넓게 가림) */
export function maskPersons(text, { memo = false } = {}) {
  // 연수 현황판 교직원 명단에 넣은 이름은 먼저(흔한 이름 목록에 없어도)
  const k = maskKnown(String(text == null ? '' : text)), f = maskForeign(k.text), s = f.text; // 외국 이름(응우옌 티 란·압둘라·Nguyen …)도
  const cuts = personCuts(s, memo);
  let out = s;
  for (const [at, len] of cuts.reverse()) out = out.slice(0, at) + MASK + out.slice(at + len);
  return { text: out, masked: cuts.length + k.masked + f.masked };
}
/* 이름이 있는 곳 [{ start, end }] (평가 › 기재 점검이 글에 표시함) */
export const personSpans = (text, { memo = false } = {}) => {
  const s = String(text == null ? '' : text);
  return [...personCuts(maskForeign(s, n => '○'.repeat(n)).text, memo).map(([at, len]) => ({ start: at, end: at + len })), ...foreignSpans(s)].sort((a, b) => a.start - b.start);
};
/* 위원 자리 뒤의 이름(「위원장 탁보결」「학부모위원 남다율 위촉」「위원장: 탁보결」「| 위원장 | 탁보결 |」): 흔한 이름 목록에 없어도 가림.
   이름 꼴(privacy loneName — 「선출·구성·명단·인사말·직무대행」은 아님)이고 MEMBER_NOT에 없을 때 */
const MEMBER = /(?<![가-힣])(?:[가-힣]{0,8}위원장?님?|간사)(?:[ \t]*[:：|][ \t]*|[ \t]+)([가-힣]{3})(?=(?:이|가|께|께서|에게|한테|은|는|의|와|과|님)?(?![가-힣]))/g;
const MEMBER_NOT = new Set('여러분 전문성 남교사 여교사 민간인 외부인 정족수 신청서 추천서 지원서 동의서 서약서 위촉장 임명장 지원자 신청자 추천자 후보자 대표자 연임제 호선제 모집중 정리중 심사중 하나씩 조금씩 하루씩 하나뿐 어르신 방문객 안건지 고지서 지시서 지도서 변경분 추가분 구입건 선정위 심사위 전원참'.split(' '));
function memberCuts(s, cuts) {
  for (const m of s.matchAll(MEMBER)) {
    const at = m.index + m[0].length - 3;
    if (loneName(m[1]) && !EXCEPT.has(m[1]) && !MEMBER_NOT.has(m[1]) && !cuts.some(([a, len]) => at < a + len && a < at + 3)) cuts.push([at, 3]);
  }
}
/* 글자를 띄어 쓴 이름(「김 하 늘 학생」)·두 글자 성 뒤를 띄운 이름(「황보 바다 선생님」): 바로 뒤에 사람 말이 있을 때 */
const SPACED3 = /(?<![가-힣])([가-힣])[ \t]+([가-힣])[ \t]+([가-힣])(?=[ \t]*(?:학생|학부모|어머니|어머님|아버지|아버님|보호자|선생님)(?![가-힣]*(?:회|용)))/g;
const SPACED_GIVEN = /(?<![가-힣])([가-힣])[ \t]{2,}([가-힣]{2})(?=[ \t]*(?:학생|학부모|어머니|어머님|아버지|아버님|보호자|선생님)(?![가-힣]*(?:회|용)))/g; // 「김  하늘 학생」(두 칸)
const SPACED2 = /(?<![가-힣])(?:남궁|황보|제갈|선우|독고|사공|서문)[ \t]+[가-힣]{1,2}(?=[ \t]*(?:학생|학부모|어머니|어머님|아버지|아버님|보호자|선생님)(?![가-힣]*(?:회|용)))/g;
function spacedCuts(s, cuts) {
  const free = (a, b) => !cuts.some(([at, len]) => at < b && a < at + len);
  for (const m of s.matchAll(SPACED3)) if (SURNAME.has(m[1]) && (GIVEN.has(m[2] + m[3]) || (SYL.has(m[2]) && SYL.has(m[3]) && nameCell(m[1] + m[2] + m[3]) && !EXCEPT.has(m[1] + m[2] + m[3]))) && free(m.index, m.index + m[0].length)) cuts.push([m.index, m[0].length]);
  for (const m of s.matchAll(SPACED_GIVEN)) if (SURNAME.has(m[1]) && GIVEN.has(m[2]) && !cuts.some(([at, len]) => at < m.index + 1 && m.index < at + len)) { cuts.splice(0, cuts.length, ...cuts.filter(([at]) => at < m.index || at >= m.index + m[0].length)); cuts.push([m.index, m[0].length]); }
  for (const m of s.matchAll(SPACED2)) if (free(m.index, m.index + m[0].length)) cuts.push([m.index, m[0].length]);
}
function personCuts(s, memo) {
  const toks = [...s.matchAll(/[가-힣]+/g)].map(m => ({ w: m[0], i: m.index }));
  const cuts = [];
  toks.forEach((t, k) => {
    if (t.i > 0 && s[t.i - 1] === '○') return; // 이미 가림
    let w = t.w, at = t.i;
    // 「3번김민수」처럼 번호 뒤에 붙여 씀
    if (/^번[가-힣]{3}/.test(w) && t.i > 0 && /\d/.test(s[t.i - 1])) { w = w.slice(1); at++; }
    // 앞뒤 낱말: 띄어쓰기·쌍점·괄호만 사이에 있을 때
    const gapP = k > 0 ? s.slice(toks[k - 1].i + toks[k - 1].w.length, t.i) : '', gapN = k + 1 < toks.length ? s.slice(t.i + t.w.length, toks[k + 1].i) : '';
    const prev = k > 0 && /^[\s:：(（]*$/.test(gapP) ? toks[k - 1].w : '';
    const next = k + 1 < toks.length && /^[\s)）]*$/.test(gapN) ? toks[k + 1].w : '';
    // 이름 바로 뒤 괄호 안 낱말 하나(「탁보결(교무부장)」 — 괄호를 바로 닫을 때만)
    const parenNext = k + 1 < toks.length && /^\s?[(（]\s*$/.test(gapN) && /^\s*[)）]/.test(s.slice(toks[k + 1].i + toks[k + 1].w.length)) ? toks[k + 1].w : '';
    const len = hit(w, prev, next, { memo, first: k === 0, before: s.slice(0, at), after: s.slice(t.i + t.w.length), parenNext });
    if (len) cuts.push([at, len]);
  });
  spacedCuts(s, cuts);
  memberCuts(s, cuts);
  deptCuts(s, cuts);
  return listCuts(s, cuts);
}
/* 부서 이름 바로 뒤의 이름(「연구부 남다율, 정보부 탁보결」「교무부: 남다율」「1학년부-남다율」): 직함·호칭이 없고 흔한 이름 목록에 없어도 가림.
   이름만 적고 끝나면(쉼표·가운뎃점·줄 끝·다음 부서 앞) 이름 꼴 낱말(privacy loneName)을, 뒤에 다른 말이 이어지면(「연구부 남다율 계획서 제출」) 두 글자 모두 이름 글자인 것(nameTok)만.
   「연구부 회의」「정보부 예산 정리」「과학부 준비물」처럼 부서의 일·물건을 적은 말은 그대로 */
const DEPT = '(?:[가-힣]{0,8}[가-힣]{2}부|\\d\\s?학년부|(?:행정|교무|보건|급식|상담|전산|도서|돌봄|방송)실|[가-힣]{2,8}팀|\\d\\s?학년)';
const DEPT_AT = new RegExp(`(?<![가-힣\\d])(${DEPT})(?:은|는|[ \\t]+소속)?(?:[ \\t]*[:：\\-–/=|(（][ \\t]*|[ \\t]+)(?=[가-힣])`, 'g');
const DEPT_NEXT = new RegExp(`^[ \\t]+${DEPT}(?![가-힣])`), DEPT_WORD = new RegExp(`^${DEPT}(?:은|는)?$`), DEPT_BEHIND = new RegExp(`(?<![가-힣])([가-힣]{3,4})[ \\t]?[(（][ \\t]*(${DEPT})[ \\t]*[)）]`, 'g');
const DEPT_AFTER = new RegExp(`(?<=^|[\\n,，·、/|\\d.)][ \\t]*)([가-힣]{2,4})[ \\t]+(${DEPT})(?=[ \\t]*(?:$|[\\n,，·、/|)]))`, 'g');
// 「부」로 끝나도 부서가 아닌 말(「일부 …」「첨부: …」「출석부 …」「교육부 …」)
const NOT_DEPT = /(?:^(?:대부|후반|전반|초반|중반|교육)|(?:기록|생기|출석|가계|접수|대출|관리)|^[일전세첨내외여장명기납교배공상하본피농어신승정간두북남동서중대])부$/;
// 부서 뒤에 흔히 오는, 이름처럼 생긴 보통 말: 물건·일 낱말, 「정리해·구입건·모집중·홍보용」(하는 일 + 해·건·중·용), 이름에 쓰지 않는 끝(「정한다」「나란히」「하나씩」)
const DEPT_PLAIN = new Set(('이미지 유연성 유창성 연결성 손그림 정답률 이수율 유초중 소프트 연수명 문자열 반올림 모서리 위아래 원천세 고정폭 연파랑 연주황 구분선 나눗셈 배려심 어울림 성희롱 성교육 '
  + '변경분 추가분 도서명 한라산 석가탑 지퍼백 표시줄 고무줄 원기둥 공모전 이름순 고구마 모나미 한라봉 예금주 소득세 마이크 안전모 지점토 조각칼 양배추 유리컵 장난침 강사명 장소명 염소계 '
  + '정원외 은행잎 명사형 나이대 노하우 고정석 지정석 전용석 최우선 우선순 예정순 경비원 기자재 정담임 전담임 이동시 주문량 구매량 구입량 권장량 차상위 연세대 유튜버 이마트 문제아 문단수 안전망 '
  + '문서철 서류철 문서대 설문폼 손소독 손세정 전자칠 전자펜 정기전 선발전 지도서 지시서 고지서 안건지 편지지 정보망 전산망 연락망 하드디 고장난 안보임 이상무 전원참 공기계 노인정 문구류 배드민 '
  + '변기통 서가대 고정대 고정핀 여벌옷 연필깎 장구채 조명등 채소밭 우쿨렐 차세대 하이런 이음교 한지공 마니또 공유폴 하이톡 심리검 선정위 명찰줄 안전줄 전선줄 안전봉 안전콘 마감재 조경석 전기선 '
  + '공개수 연구학 인원수 예산 정산 계산 연산 전산 주산 조건 안건 이건 문건 권한 연한 편람 어휘 연결 배율 조율 진한 강한 신한 정한 변한 인한').split(' '));
const DEPT_DO = '(?:표시|정리|추가|연결|설명|이용|어림|지도|양보|주도|이해|위로|제안|주문|차지|이수|허용|성실|공유|지정|안내|조사|구입|지출|지원|전달|문의|조정|신설|정비|추진|모집|진행|고정|구성|표현|선정|인정|주의|이관|정산|조율|회수|구상|연수|차량|하자|심사|홍보|문서|기재|소재|오늘|지금)';
const DEPT_END = new RegExp(`^${DEPT_DO}[해건중]$|^(?!이)${DEPT_DO}용$|(?:[줘씩데럼뿐돼히]|마다|[해쳐려켜]야|(?<!바)다)$`);
// 부서 옆에 홀로 적은 낱말이 이름인지(세 글자, 두 글자 성은 네 글자)
const deptPlain = n => EXCEPT.has(n) || DEPT_PLAIN.has(n) || TITLE3.test(n) || DEPT_END.test(n);
// 홀로 적은 이름 자리(「○○○ 선정됨」「○○○: …」)의 목록 밖 이름: 낱말 끝으로 흔한 글자(「신소재:」「조사원 선정됨」「하한선:」)는 뺌
const spotName = n => nameTok(n) && !deptPlain(n) && !/[해대원형시도재세선성경용율명수제소아나병]$/.test(n);
// 두 글자 이름(성 + 외자 「김솔」)
const oneName = w => w.length === 2 && SURNAME.has(w[0]) && ONE.has(w[1]) && !EXCEPT2.has(w) && !DEPT_PLAIN.has(w) && !PLAIN2.has(w);
const deptName = w => (DOUBLE.test(w) ? w.length === 4 : w.length === 3 && SURNAME.has(w[0])) && !deptPlain(w) && (loneName(w) || nameTok(w));
function deptCuts(s, cuts) {
  const cut = new Set(cuts.map(c => c[0])), weak = [];
  let pairs = 0;
  const add = (at, len) => { if (!cut.has(at)) { cuts.push([at, len]); cut.add(at); } };
  for (const m of s.matchAll(DEPT_AT)) {
    if (NOT_DEPT.test(m[1])) continue;
    // 다음 부서 이름이나 쉼표 같은 끝까지의 낱말들
    const at = m.index + m[0].length, line = /^[가-힣]+(?:[ \t]+[가-힣]+)*/.exec(s.slice(at))[0], ws = [];
    for (const x of line.matchAll(/[가-힣]+/g)) { if (ws.length && DEPT_WORD.test(x[0])) break; ws.push({ w: x[0], i: at + x.index }); }
    const last = ws[ws.length - 1], rest = s.slice(last.i + last.w.length), w = ws[0].w;
    const end = /^[ \t]*(?:$|[\n\t,，·、/|;.)）→]|[(（]\s*[^가-힣]|[가-힣])/.test(rest) || (/^[ \t]+\d/.test(rest) && DEPT_NEXT.test(rest));
    if (end && ws.every(x => cut.has(x.i) || deptName(x.w))) {
      // 「3학년 남다율」은 학년마다 이름을 늘어놓은 글(둘 넘게)에서만
      if (/학년$/.test(m[1])) ws.forEach(x => cut.has(x.i) || weak.push([x.i, x.w.length])); else ws.forEach(x => add(x.i, x.w.length));
      pairs++; continue;
    }
    if (cut.has(at)) { pairs++; continue; }
    // 두 글자 이름(성 + 외자 「연구부 김솔」)도(「3학년 김솔」은 이름만 적고 끝날 때)
    const one = oneName(w.slice(0, 2)) && (w.length === 2 || PERSON.test(w.slice(2)) || GLUED.test(w.slice(2)));
    if (one && (/학년$/.test(m[1]) ? end && w.length === 2 && ws.length === 1 : true)) { add(at, 2); pairs++; continue; }
    // 낱말과 같은 두 글자(「2학년 이산」)는 부서마다 이름을 늘어놓은 글에서만
    if (w.length === 2) { if (end && ws.length === 1 && SURNAME.has(w[0]) && ONE.has(w[1]) && !EXCEPT2.has(w) && !DEPT_PLAIN.has(w)) { weak.push([at, 2]); pairs++; } continue; }
    // 뒤에 말이 이어지거나 조사가 붙은 글: 이름 글자로만 된 낱말만. 「설정은 …」(정은) 「정리하는」은 이름이 아님(hit와 같게)
    const len = DOUBLE.test(w) && w.length >= 4 ? 4 : 3, n = w.slice(0, len), tail = w.slice(len);
    if (/학년$/.test(m[1]) || (len === 3 && !SURNAME.has(n[0])) || deptPlain(n) || !nameTok(n) || (tail && !PERSON.test(tail) && !GLUED.test(tail))) continue;
    if ((!tail && n[2] === '은' && batchim(n[1])) || (tail === '는' && VERB_NEUN.test(n))) continue;
    add(at, len); pairs++;
  }
  // 「남다율(연구부)」: 이름 바로 뒤 괄호 안 부서
  for (const m of s.matchAll(DEPT_BEHIND)) if (!NOT_DEPT.test(m[2]) && !/학년$/.test(m[2]) && deptName(m[1])) add(m.index, m[1].length);
  // 「남다율 연구부」「김솔 연구부」: 이름을 부서 앞에 적고 끝날 때(목록의 이름은 이미 가림)
  for (const m of s.matchAll(DEPT_AFTER)) if (!NOT_DEPT.test(m[2]) && !/학년$/.test(m[2]) && (oneName(m[1]) || (m[1].length > 2 && nameTok(m[1]) && !deptPlain(m[1])))) add(m.index, m[1].length);
  if (pairs >= 2) weak.forEach(([at, len]) => add(at, len));
}
/* 쉼표·가운뎃점·「와·과·랑·하고」로 늘어놓은 이름(「이바다, 남다율, 탁보결 셋이」「한가람, 남도율 둘이」「남다율·탁보결 둘이」):
   늘어선 낱말이 모두 성 + 두 글자(○○○ 포함)이고 그중 하나라도 이미 가렸거나 이름 꼴(nameTok)이면 모두 가림. 마지막 낱말은 조사가 붙어도 됨 */
// 화살표(「남다율 → 탁보결」)도 이음. 이름 바로 뒤 짧은 괄호(「남다율(11/23), 탁보결(11/27)」「남다율(칠판), 탁보결(우유)」)는 건너뜀 — 괄호 안에 이름 모양 낱말이 있으면 그대로 봄
const LINK = /^(?:와|과|랑|이랑|하고)$/;
const PAREN = /(?<=[가-힣])[ \t]?[(（]([^()（）\n]{1,15})[)）]/g;
// 흔한 성 글자로 시작하는 호칭·직함·가족 말(「○○○ 선생님, ○○○ 선생님」의 선생님 — 이름 목록에 묶으면 가리개가 배워 글 전체의 「선생님」을 가렸음)
const TITLE3 = /^(?:선생님|선생들|어머니|어머님|주무관|강사님|강사진|선배님|원장님|원어민|기사님|위원님|위원장|반장님|조리사|영양사)$/;
// 땅 이름·시설·부서 끝 글자(「경주시, 안동시」「경복궁, 인사동」「민속촌, 용인시」「석굴암」「○○○, 연구부 ○○○」) — 이미 가린 자리나 흔한 이름 목록의 이름이 아니면 이름 목록에 넣지 않음
const PLACE_END = /[시군읍면궁촌암사동부실과팀]$/;
function listCuts(s0, cuts) {
  const cut = new Set(cuts.map(c => c[0]));
  const named = t => [...t.matchAll(/[가-힣]{3,}/g)].some(m => SURNAME.has(m[0][0]));
  const s = s0.replace(PAREN, (m, inner) => (named(inner) ? m : ' '.repeat(m.length)));
  const toks = [...s.matchAll(/○○○|[가-힣]+/g)].map(m => ({ i: m.index, w: m[0] }));
  // 낱말 하나: { i, base(3글자), tail(붙은 조사), end }
  const items = [];
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.w === MASK) { // 「○○○이랑」: 가린 자리 뒤에 바로 붙은 조사
      const n = toks[k + 1], tail = n && n.i === t.i + 3 && /^[가-힣]+$/.test(n.w) ? n.w : '';
      items.push({ i: t.i, base: MASK, tail, end: t.i + 3 + tail.length }); if (tail) k++;
      continue;
    }
    items.push({ i: t.i, base: t.w.slice(0, 3), tail: t.w.slice(3), end: t.i + t.w.length });
  }
  const title = x => x.base !== MASK && TITLE3.test(x.base);
  // 「함께하는·공부하는」(~하 + 는)은 동사(hit의 verb와 같게)
  const shape = x => x.base === MASK || (x.base.length === 3 && SURNAME.has(x.base[0]) && !EXCEPT.has(x.base) && !/\d/.test(x.base) && !title(x)
    && !(x.tail === '는' && /하$/.test(x.base) && !cut.has(x.i))
    && (!PLACE_END.test(x.base) || cut.has(x.i) || GIVEN.has(x.base.slice(1))));
  const strong = x => x.base === MASK || cut.has(x.i) || nameTok(x.base);
  // 빈칸으로만 이은 이름(「탁보결 남다율 남도율 셋이」 — 쉼표 없이): 낱말마다 이름 꼴이거나 두 글자가 이름 글자(「모둠으로」「정리함」은 아님)이고,
  // 묶음에 이름 꼴(strong)이 2개 이상일 때만(「한국사 세계사」 같은 낱말 줄은 아님)
  const loose = x => strong(x) || (x.base.length === 3 && SYL.has(x.base[1]) && SYL.has(x.base[2]));
  const runs = []; let run = [], spaced = false, prevSpace = false;
  const close = () => { if (run.length >= 2) runs.push({ r: run, spaced }); run = []; spaced = false; };
  let link = false;
  for (let k = 0; k < items.length; k++) {
    const x = items[k];
    if (!shape(x) || (x.tail && !SUFFIX.test(x.tail))) { close(); link = false; prevSpace = false; continue; }
    if (prevSpace && !loose(x)) close();
    // 이름 바로 뒤에 띄어 쓴 호칭(「○○○ 선생님, 이바다 선생님」「한가람 어머니, 이바다 어머니께」): 호칭을 건너뛰어 그 뒤 쉼표·「과」로 이음
    let last = x;
    const t = items[k + 1];
    const titled = !x.tail && t && title(t) && /^[ \t]+$/.test(s.slice(x.end, t.i)) && (!t.tail || SUFFIX.test(t.tail));
    // 호칭 뒤 「과·와·랑」(「○○○ 선생님과」)에 이어지는 낱말은 그 자체가 이름 꼴이거나 뒤에 호칭이 올 때만(「○○○ 선생님과 함께하는」은 아님)
    if (link && !strong(x) && !titled) close();
    if (titled) { last = t; k++; }
    run.push(x);
    const gap = k + 1 < items.length ? s.slice(last.end, items[k + 1].i) : '';
    const space = last === x && !x.tail && /^[ \t]+$/.test(gap) && loose(x);
    const joined = !last.tail ? /^\s*(?:[,，·、/]|→|->|⇒)\s*$/.test(gap) || space : LINK.test(last.tail) && /^\s+$/.test(gap);
    if (space) spaced = true;
    prevSpace = space;
    link = joined && !!last.tail && last !== x;
    if (!joined) close();
  }
  close();
  for (const { r, spaced: sp } of runs) {
    if (r.filter(strong).length < (sp ? 2 : 1)) continue;
    for (const x of r) if (x.base !== MASK && !cut.has(x.i)) { cuts.push([x.i, 3]); cut.add(x.i); }
  }
  return cuts.sort((a, b) => a[0] - b[0]);
}

/* 명단 줄인지: 이름(○○○·성 + 이름 글자 두 글자·목록의 이름)만 셋 넘게 늘어선 줄(「김민수 이서연 박지훈」「김다빈, 최윤슬, 조예담」).
   채팅의 묻는 글(「김다빈 엄마가 상담 요청했는데 어떻게 답하지?」)은 명단이 아니어서 줄을 빼지 않고 이름만 가림 */
const nameTok = t => t === MASK || (t.length === 4 && DOUBLE.test(t)) || (GIVEN.has(t) && !WORDLIKE.has(t))
  || (t.length === 3 && SURNAME.has(t[0]) && !EXCEPT.has(t) && (GIVEN.has(t.slice(1)) || fullName(t) || (SYL.has(t[1]) && SYL.has(t[2]) && !LOOSE_END.test(t))));
export function rosterLine(line) {
  const ws = String(line == null ? '' : line).split(/[\s|,，·、/()（）:：;]+/).map(t => t.replace(/^\d+[.)번]?/, '')).filter(t => /^[가-힣○]+$/.test(t));
  const n = ws.filter(nameTok).length;
  return n >= 3 && n / ws.length >= 0.6;
}
