# 쌤비서 작업 안내 (새 세션이 먼저 읽을 것)

교사용 학교 업무 AI 비서. `web/`은 빌드 없는 ES 모듈 정적 웹앱이고, `src-tauri/`가 Windows 앱으로 감싼다. 웹판은 GitHub Pages(`web/` 폴더만 배포).

## 지금 상태 (2026-12-30)

- 최신 릴리즈는 **v0.43.2**(평어에 「완벽하게」「실수 없이」를 쓰지 않고 근거와 견주어 실제로 한 일만 — 아래 「부풀리지 않는 평어」). 그 앞 v0.43.1(평어에 모둠 토의 허용, 남은 한계 고치기, 열한 번째 버그 찾기 — 아래 「평범한 평어」「열한 번째 버그 찾기」). 그 앞 v0.43.0(AI 모델 목록을 새 모델로, 교과 평어를 평범한 말로, 열 번째 버그 찾기 — 아래 「AI 모델 목록」「평범한 평어」「열 번째 버그 찾기」). 그 앞 v0.42.0(화면을 한 벌로 — 글자·모서리·색 토큰과 앱의 되묻는 창, 아홉 번째 버그 찾기 — 아래 「화면 한 벌」「아홉 번째 버그 찾기」). 그 앞 v0.41.0(빠른 찾기·글자 크기·화면 고도화, 여덟 번째 버그 찾기 — 아래 「화면 고도화」「여덟 번째 버그 찾기」). 그 앞 v0.40.0(평가지 채점 전담 모드, 전담 19건·앱 전체 49건 버그 찾기, 화면 다듬기, 노동절·제헌절 공휴일 — 아래 「전담 모드」「일곱 번째 버그 찾기」). 그 앞 v0.39.1(평가지 채점 결번·결석 번호 따로 — 결석생 나이스 칸은 비움, 아래 「평가지 채점 결번·결석 나누기」). 그 앞 v0.39.0(학급 — 다른 선생님 변경분 옮겨 넣기: [완료] 앞 교시도 함께·묻기 스위치, 주간학습안내 칸 단원, 다음 차시 학습 주제 — 아래 「학급 다른 선생님 변경분」). 그 앞 v0.38.3(시험용 업스테이지 중계 허용 주소에 짓다 사이트 `https://megayr4zclo6n5ft.jitda.io` 추가 — `relay/lib/guard.js` ORIGINS, Vercel `ssam-relay`에 파일 배포, 앱 기능은 0.38.2와 같음). 그 앞 v0.38.2(라이선스·출처 고지 — MIT `LICENSE`, 설정 › 정보 탭, 한컴 HWP 공개 문서 출처 문구, `web/licenses/THIRD-PARTY-NOTICES.txt`). 그 앞 v0.38.1(여섯 번째 버그 찾기 23건), v0.38.0(한 달 달력·이수증은 이수번호만·교직원 이름 가리기·오늘 화면 출석 물음, 세 번째~다섯 번째 버그 찾기 94건), v0.37.1(두 번째 버그 찾기 25건), v0.37.0(학년말 마감 도우미, 교내 자율연수, 쪽지 회신 기한·현황판 공유, 버그 25건). main과 작업 브랜치 `claude/wonderful-johnson-lqb8em`은 그 릴리즈 커밋.
  - 0.38.2 라이선스(2026-11-20 저작권 점검 뒤 「고쳐야 할 것 보완하면 좋을 것 수정해서 커밋 릴리즈해줘」): 저장소 `LICENSE`(MIT, 저작권자 「한국형-AI 기반 교사개발자 연수 3기 4조 (doguri25)」 — tauri.conf copyright와 같게, MIT가 아닌 pdf.js·글꼴·Rust 라이브러리는 따로 밝힘),
    한컴 출처 문구 「본 제품은 한글과컴퓨터의 한/글 문서 파일(.hwp) 공개 문서를 참고하여 개발하였습니다.」(LICENSE·README·설정 › 정보 `settings.js HANCOM_NOTE`·고지 파일·「쌤」 안내 `license`),
    설정 탭 `about`(정보 — 버전·라이선스 전문·공개 소프트웨어, 전문은 누를 때 `web/licenses/*.txt`를 fetch), `scripts/third-party-notices.mjs`(cargo metadata Windows 대상·dev 뺌, 라이선스 파일 없으면 같은 저장소·같은 라이선스 글 → 표준 글)
    (`tests/unit/fix1120-license.test.mjs` — 고지 목록이 Cargo.lock과 맞는지 봄, e2e `fix1120-about.mjs`).
  - 0.34.1: 남은 한계 고침 — 기준표 칸 글은 AI로 갈 때 이름을 ○○○로(`rubric-model.js aiCell`), 「김정대로 바꿔 줘」(privacy `DAERO`·`roGivenName`),
    물건 머리 줄의 이름은 다른 줄에서 사람으로 쓰일 때 배움(privacy `personUse`), 품의 「총 30자루 15,000원」(`tests/unit/fix1117-limits.test.mjs`).
  - 수준별 기준표(루브릭): 설계 `docs/superpowers/specs/2026-11-16-rubric-design.md`, 계획 `docs/superpowers/plans/2026-11-16-rubric.md`.
    `web/menus/evaluate/rubric-model.js`(규칙)·`rubric.js`(시트, `window.SSAM.rubric`). 과목·평가요소가 둘 다 같을 때만 채점·평어에 씀, 「직접 입력」은 안 씀.
    채점 기록에 사본(`GR.rubric`), 평가요소를 바꾸면 사본은 쉼(unitKey가 같을 때만). 요소가 다 있어야 기준 점수 ±4로 자름.
  - 품의(2026-11-17 선생님 요청): [바꾸기]는 예전 칸·초안을 지움, 계획서 제목은 「관련」·목적은 「목적」 항목으로(`planHead`),
    사유 차례 「(목적·일시·대상·장소 있을 때만) / 구입 품목 / 지출액 / (예산 과목) / 기타:」(예전 차례는 `reasonTailV1`로만 견줌),
    합계·총계·계 줄은 품목 아님(`core/sheet.js isTotalName`), 한글 조합 중에는 저장·다시 그리기를 미룸.
  - 0.34.2 품의 짧게(2026-11-17 두 번째 요청): 구입 품목 3개 이상은 「비커(500ml) 외 2개」(`itemsSummary`), 붙임은 「기타:」 바로 아래(빈 줄 없음),
    첫 문장은 한두 줄의 한 문장(`shortIntro` — 첫 문장만, 「다음과 같이」 뺌), 관련 기본값은 「학교 이름-xxxxx(올해. xx. xx.)」(`docNoBase`, 설정 › 학교 정보),
    계획서·AI가 채운 관련은 문서 번호가 없으면(다른 기관 공문 제목은 빼고) 앞에 그 꼴을 붙이고 「제목」(`relatedFill`), 선생님이 친 관련은 그대로. 예전 꼴은 `reasonTailV2`·`relatedLineV1`로만 견줌
    (`tests/unit/fix1117-purchase-short.test.mjs`).
  - 0.34.3 품의 계획서 산출 근거(2026-11-17 세 번째 요청): 3개 이상은 「외 n종」, 예산 표 「항목 | 산출 근거 | 금액」의 산출 근거
    「품명 단가원*수량단위(*수량)=금액원」을 품목마다 나눠 품명 칸에(`intake.js basisItems·splitBasis`, `sheet.js` HEAD.basis), 금액 없는 줄은 「못 읽은 줄」로 안 셈
    (`tests/unit/fix1117-plan-basis.test.mjs`).
  - 0.35.0 「쌤」 채팅 규정 질문 → 마주온 톡톡 안내(2026-11-18): `chat-route.js policyAsk·TOKTOK_NOTE`, `chat.js assist` 첫 줄,
    AI 공통 안내에 금액·날짜·조항을 지어내지 않는 규칙(스펙 `docs/superpowers/specs/2026-11-18-toktok-design.md`, `tests/unit/fix1118-toktok.test.mjs`).
  - 0.35.0 수업 아이디어(2026-11-18): 평가 › 활동지 [수업 아이디어] — `activity/idea-make.js`(규칙)·`idea.js`(화면, 저장 `activity:ideas` 5묶음),
    [이 아이디어로 활동지 만들기]는 `activity-maker.js startFromIdea`(범위 끝에 「수업 활동: …」 줄), 고르기 칸 `make-pick.js newPick({ kinds: [], countLabel })`
    (스펙 `docs/superpowers/specs/2026-11-18-lesson-idea-design.md`, `tests/unit/fix1118-idea.test.mjs`, e2e `fix1118-idea.mjs`).
  - 0.35.0 예산 집행 현황(2026-11-18): 품의 › 예산 탭(`purchase/budget.js`), 규칙·저장 `purchase/budget-model.js`(`budget:projects`·`budget:ledger`,
    학년도와 상관없는 요약 `budget:alerts` — years.js GLOBAL), 새 품의의 사업 칸·[에듀파인에 올렸어요]·등록 카드는 `purchase.js`(save()가 syncProject·syncLedger),
    알림은 `brief-data.js gather → briefing({ budgets })`, 인수인계서는 장부(`handover-model.js budgetRows` 5칸)
    (스펙 `docs/superpowers/specs/2026-11-18-budget-design.md`, `tests/unit/fix1118-budget.test.mjs`, e2e `fix1118-budget.mjs`).
  - 0.33.2 몫(릴리즈하지 않고 0.34.0에 합침): 미뤄 둔 작은 문제 2개, 0.31.1 뒤 버그 찾기 23개 중 22개(`tests/unit/fix1116-*.test.mjs`).
- 학급 다른 선생님 변경분(2026-11-21 「다른 선생님이 학급 메뉴를 구현하셨어 … 지금 올린 기능이 구현 가능하게 빌드해줘. 새 기능 포함해서」, 0.39.0): 받은 파일은 11/4~11/5 판이라 덮어쓰지 않고(덮으면 교체·메모·시수만·이름 가리기 등이 사라짐) 바뀐 곳만 옮겨 넣음.
  ❶ 주간학습안내 칸 「교과 · 단원 · 학습 주제 (쪽수)」(`class-model cellText` — AI 알림 지시도 칸 글 그대로), ❸ 진도표·시수 「다음 차시」는 학습 주제 + 작은 글씨 단원·n/N차시(`nextLessonOf`, `progress.js nextCell`)·준비 화면 고른 다음 차시 상자(`setup.js nextBoxHTML`, 목록을 바꾸면 상자만 바꿈),
  ❷ 오늘 수업 [완료]: 같은 날 앞 교시의 같은 교과(체크 안 한 칸)도 함께 완료할지 물음(`prevSame`·`markWith` — 앞 교시 기록에 `by: 누른 교시`), 누른 칸 [완료]를 다시 누르면 같이 해제(`groupOf`·`unmarkWith`), 누른 칸을 따로 고치면 묶음이 풂(`editRec`),
     선생님 요청 「묻기 묻지 않기 토글 스위치」 — 같은 교과가 두 시간 넘는 날 아래 「앞 교시도 함께 완료할지 묻기」(`class:askPrev`, years.js GLOBAL, 처음은 켬)·묻는 창 「다음부터 묻지 않기」. 받은 미리보기 HTML은 넣지 않음
  (`tests/unit/fix1121-class-merge.test.mjs`, e2e `fix1121-class-merge.mjs`).
- 평가지 채점 결번·결석 나누기(2026-12-10 「수행평가지 검사할때 결번과 결석생을 따로 입력하게 해주고 … 결석생은 비우고 다음 학생에게 제대로 넣게 해줘. 결번은 … 지금처럼」, 0.39.1):
  예외 번호는 화면에서 「결번」(학급 명단과 같이 씀, 나이스 목록 `grNeisList`에서 뺌 — 그대로), 새 `GR.settings.absent`(결석 번호 — 그 채점에만, `grLoadLastSettings`·새 채점이면 비움, 기록에는 남음).
  `grNumbers`는 결번·결석을 건너뛰고, `grRenumber`는 빈 자리(`grSlot`)를 뺀 뒤 `grPlaceAbsent`로 결석 번호 자리를 「결석」 빈 학생으로 채움(차례로 나누면 시작 번호부터, 적힌 번호·기록은 첫 번호(앞에 붙은 결석·결번까지)부터 마지막 번호까지)
  → [전체복사]에 빈 글로 들어가 나이스 칸을 비우고 넘어감. 상태 칩 「결석」, 요약 「1~6번, 5번 결번, 2번 결석」 (e2e `fix1210-gr-absent.mjs`, `ui-tidy-eval` 요약 글 「n번 결번」).
- 평가지 채점 전담 모드(2026-12-22 「수행평가에 전담교사모드를 만들어서 한 과목을 200명 넘게 평어를 작성할 수 있게 해줘」, 0.40.0): 스펙 `docs/superpowers/specs/2026-12-22-subject-teacher-design.md`.
  반마다 지금 채점 기록(`ssam:gr:<gid>`, `jd: { set, ban, count }`) 하나 + 그 위에 묶음(`ssam:jds`·`ssam:jd:<id>`·`ssam:grmode`, `evaluate.js`의 `JD`). 규칙 `web/menus/evaluate/subject-model.js`(반 줄·수준 표·파일 이름의 반·겹침·진행 셈), 화면 `subject.js`(`window.SSAM.jd`)·`subject.css`.
  수준만 넣은 학생은 `given: 1`(점수 없을 수 있음 — 점수를 셀 때는 `eval-stage grScored`), 메모는 `summary`(AI에는 가려서). 바쁜지는 `grBusy()`(phase만 보지 않기). 다른 화면이 `ssam:gr:<id>`를 바로 쓰면 `jdSync(gid, b)`도 부를 것.
  한눈에·오늘 화면은 `eval-stage mergeSets`로 묶음을 한 줄로, 교과 평어 › 학생별은 반마다 나눔. 이름 가리기에 「빛」으로 끝나는 이름 더함(`chat-names SYL`)
  묶음과 학급 명단 번호는 `jdFit`이 맞추고 `jdSyncRecs`가 반 기록에 옮김. 선생님 메모는 AI에 `grSumAI`로 가려서.
  (`tests/unit/fix1222-subject.test.mjs`, e2e `fix1222-subject.mjs` — 8개 반 224명, `fix1222-subject-bugs.mjs`).
- 일곱 번째 멀티에이전트 버그 찾기(2026-12-22 「버그를 찾아 수정하고 ui-ux를 다듬고 커밋 릴리즈해줘」「전담모드 뿐만 아니라 모든 곳에서 멀티에이전트로 버그를 찾아줘」, 0.40.0): 전담 모드 19건 + 앱 전체 5 영역 확인 49건 모두 고침
  (`tests/unit/fix1222-class`·`-eval`·`-planbuy`·`-names`·`-chat.test.mjs`, e2e `fix1222-class`·`-eval`·`-planbuy`·`-chat.mjs`).
  공휴일: 노동절(5/1)·제헌절(7/17)은 2026년부터 관공서 공휴일(대체공휴일도) — `core/calendar.js`.
  학급·연수: 명단 머리 줄이 되풀이되는 단 `staffCols`, 기간 `periodDates`, 폼 응답 한 칸 `formMark`(확인·이수일 지킴), 연수 여러 개 고른 폼 `coursesIn`, 진도표 머리 줄 자리 `class-import headCols`·「3월 2주」, 교시 수 `class-model setPeriods`(줄이면 언제부터인지 물음).
  평가: 채점 중에는 다른 기록을 열지 않음, 행특 `hkUse`(고른 후보 하나)·새 글을 받은 뒤에만 후보를 바꿈, 활동지 `itemsSig`, `pyMarkUsed`(기록마다 한 번 씀), 점수 null은 「알아보기 어려움」(`grNum`).
  계획·품의: 합계 줄은 `sheet.js sumText`로 봄(「VAT 포함」·「산소계」), 줄글 `intake.js chainOf`(단가×명×회)·`splitShip`·`dropParenWon`·관계를 모르는 금액이 둘이면 못 읽은 줄, 에듀파인에 올린 품의의 [바꾸기]는 새 id, 목차 `carryOutline`, [다시 만들기]는 새 답을 받은 뒤에만 바꿈, 예산 `firstWon`(천원).
  채팅·오늘·가정통신문: 여러 학생 메모 `memoSplit`(줄마다 한 학생, 못 나누면 되물음), 고치는 말 `leftOf`, 출결 규정 질문은 자료로 답하지 않음, 할 일 → `evalCheck.show('gr:<id>:')`, 가정통신문 `outEdited`.
  이름 가리기: 전화번호 규칙은 `privacy PHONE_SRC`·`PHONE_CUT` 하나를 같이 씀, 반·번호 뒤 `CLASS_NO`, 띄어 쓴 이름 `SPACED_NAME`, 표 옆 칸 `sideCell`, 문장은 명단 아님 `sentence`, 인수인계서 명단 줄은 빼지 않고 `maskRoster`, 회의록 발언자 `minutes-ai spotNames`·`loneName`.
  「교사 지원이」는 이름일 수 있어 그대로 가림.
  화면: 그림 글자 대신 SVG 아이콘, 휴대폰 `.rec-switch`·`.set-radios`·`.toast` 폭, 손가락 화면 `.icon-btn.tiny` 34px, 수준 고르기 색(`subject.css`).
- 화면 고도화(2026-12-22 「ui-ux를 더 고도화시켜주고 버그를 찾아 수정하고 커밋 릴리즈해줘」, 「모바일로는 접속하지 않으니깐 무시해」 — PC 화면만 봄, 0.41.0): 스펙 `docs/superpowers/specs/2026-12-23-ux-upgrade-design.md`.
  빠른 찾기 `core/find-model.js`(규칙 — 탭을 더하면 `TAB_WORDS`에도)·`find.js`(Ctrl+K, 저장한 것은 메뉴 모델의 목록에서), 글자 크기 `core/size.js`(`ssam:size` — `ux.css` zoom + 화면 폭 조건 `scaleMedia`), 가운데 창 초점 `core/sheet-focus.js`,
  이번 공통 모양은 `core/ux.css`(맨 나중에 얹힘 — 글 칸 `textarea[rows]`은 쓰는 만큼 커짐, AI 줄 `.ai-line`, 낮은 창 왼쪽 메뉴 `@container side`), 그림 글자는 `icons.js ico()`(HTML이라 `textContent`에 넣지 않음),
  공문 줄은 `goRoute({ to: 'gongmun', id })`가 그 공문으로 가서 표시(`spot`), 탭마다 보던 자리는 `shell.js scrolls`
  (`tests/unit/fix1223-ui.test.mjs`, e2e `fix1223-ui.mjs`).
- 여덟 번째 멀티에이전트 버그 찾기(같은 요청의 「버그를 찾아 수정하고」, 0.41.0): 4 영역(학급·연수 6 / 평가 10 / 계획·품의 9 / 문서·채팅·이름 가리기 6) 모두 고침
  (`tests/unit/fix1223-class`·`-eval`·`-plan`·`-etc.test.mjs`, e2e 같은 이름 넷).
  학급·연수: 교직원 명단 줄 꼴(「1 김하늘」·「교무부: 김하늘, 이바다」), 교시를 줄인 주의 앞 날 6교시, 체크 뒤 `dayOff`가 된 날은 시수·진도에서 뺌(기록은 남음), 현황판 합치기 같은 사람, 폼 누적 응답 「골라 주세요」 겹침, 기간 칸이 단원을 덮지 않음.
  평가: 전담 붙여 넣기 `subject-model parseLevels`(표 위·시트·파일 이름의 반 `titleBans`·`sheetLines`, 나란한 단 `bands`·`again` — 가르치지 않는 반 제목이면 고른 반에 넣지 않음), 엑셀 모든 시트 `sheet.js readSheets`,
  「학생당 쪽 수」는 채점 전 다른 반도 `jdSplitOthers`, 수준 안 나눈 학생 `jdToRank`(모든 반 평어 쓰기가 셈), 이미 평가지·결과가 있는 번호는 결석으로 두지 않음, 행특 후보는 모두 저장.
  품의: 머리줄 말 `sheet.js HEAD`(말마다 앞 줄 먼저)·`headCols`·천 원 단위 `inCheon`·총액 줄 `SUM_ALL`, 줄글 `intake.js` 빈칸 칸 맞춤 `columned`·단가 자리 `MID_WON`(모르면 「못 읽은 줄」), 장부에서 뺀 품의 `budget:dropped`(`dropLine`, 다시 넣기는 `upsertDraft({ back: true })`).
  문서·채팅: `ai.js parseJSON`은 바깥 괄호가 안 닫힌 답의 안쪽 조각을 읽지 않음(다시 물음), 번역본은 한 조각에 이름이 둘 넘으면 {{번호}}로, 넣기 칸 안 글 끌기 `textDrop`, 12,000자 넘으면 알림(`message-ai MAX_TEXT`), 인수인계서 담당자 칸 `dutyWord`.
  이름 가리기: 보통 말 `PLAIN_NOUN`·`PLAIN3`·`plainWord`(줄 빼기 세기는 예전 목록 `nameCellish`), 「~문의」 뒤 `ofMun`·`ofMunName`(두 글자는 `MUN_WORD` 보통 말만 빼고 이름으로 봄 — 견줌: 새로 안 가리는 것은 보통 말뿐).
- 화면 한 벌(2026-12-22 「설치된 새 디자인스킬(여기에 사용되지 않은)을 이용해서 컴도하여 uiux를 최적화하고 고도화해줘. 멀티에이전트를 돌려서 버그를 찾아 수정하고 커밋 릴리즈해줘」, 0.42.0 — PC 화면만): 스펙 `docs/superpowers/specs/2026-12-22-ui-system-design.md`.
  CSS는 `core/theme.css`의 토큰만 씀: 글자 `--fs-1…8`(12·13·14·15·17·20·24·28), 모서리 `--r-xs·s·m·l·pill`, 입력 테두리 `--field-line`, 올림·누름·못 누름 `--hover·--press·--accent-hover·--off`, 달력 색 `--k-*`, 어두운 바탕 글자 `--on-ink*`. 숫자 px 글자·hex 색·`transition: all`·옆 색 막대를 다시 넣으면 `tests/unit/fix1224-ui.test.mjs`가 실패(테마 다섯의 대비 4.5:1·3:1도 봄. 인쇄·종이 미리보기는 뺌).
  되묻는 창은 `core/ask.js`의 `ask({ title, text, ok, keep, danger }) → Promise<boolean>` — 브라우저 `confirm()`은 쓰지 않음(같은 시험이 봄). 기다린 뒤에는 상태를 다시 볼 것. e2e는 `helpers.mjs`가 이 창을 Playwright `'dialog'`로 이어 주고, 바로 결과를 볼 때는 `answered(page)`.
  본문 `#app`은 `position:relative`(안의 `.sr-only`가 문서를 늘려 화면이 통째로 밀리지 않게), 인쇄할 때만 `static`(인쇄 판 `.un-print`·`.cls-sheet`의 기준은 종이).
  폭이 좁아지면 접히는 근거 칸은 화면 폭이 아니라 칸 폭(`@container`)으로. 설정의 저장 전 값은 `settings.js typed`(「아직 저장하지 않았어요」)
  (e2e `fix1224-ui.mjs`).
- 아홉 번째 멀티에이전트 버그 찾기(같은 요청, 0.42.0): 4 영역 모두 고침(`tests/unit/fix1224-eval`·`-plan`·`-etc`·`-class.test.mjs`, e2e 같은 이름 넷).
  평가: 다시 하다 실패하면 지난 결과 그대로(`stale`·`err`, 교과 평어 `run bring`), 채점 전 평가지 `grLeft`·`grLosing`·`grAskLose`, 메모 한 줄 여러 학생 `memo-split.js bulkMemos`·`settle`, 전담 붙여 넣기 「5번 상 성실 8번 중 차분」.
  문서·채팅: 이미 쓴 쪽지·회의록에 다른 글을 넣으면 물음 `etc/reread.js`(상태 `'ask'` — 채팅 `tell`도 앎), 긴 글 알림 `core/text-limit.js longNote`, 부서 뒤 이름 `chat-names deptCuts`, 한 줄 두 학생은 되물음 `chat-route TRAIT`.
  학급·연수: 진도표가 시작하는 날부터 셈 `class-model planStart·aheadFrom·beforeTerm`(칸 `early`), 엑셀 모든 시트 `class-import sheetsText`(명렬표 시트는 뺌), 기간 칸 `periodOf`, 합친 칸 `sheet.js merges`·`training-model spreadMerges·fillMerged`, 업무 낱말 `DUTY`, 폼 응답 `sameForm`·`fk`.
  계획·품의: 고친 글은 물은 뒤 바꿈(`report.js edited·askWrite·askLeave`, `event.js askSurvey`, `purchase.js draft.hand·askRedraft`), 뜻이 둘인 금액은 못 읽은 줄(`intake.js SPEC_X·mixed·withSum`), 빼는 줄 `sheet.js minusCell`·`findItems(rows, off)`, 「50만원」은 `budget-model toWon`, XML에서 U+FFFE·FFFF 뺌.
  이름 가리기(메모): 목록 밖 친구 이름은 사람끼리 하는 일이 이어질 때 `chat-names friend`(「…을 도와줌」「…에게」「…과 함께」, 보통 말은 `FR_NOT`).
- AI 모델 목록(2026-12-23 「오퍼스와 소넷 등 ai서비스가 버전업 되었으니 거기에 맞추어 ai api모델 선택도 업데이트해줘」, 0.43.0): `evaluate.js PROVIDERS` — `models`(첫째가 추천)와 `next`(목록에서 뺀 모델 → 이어받은 모델), `MODELS_AT`(옮긴 때).
  모델을 바꿀 때는 `models`를 고치고, 뺀 모델은 `next`에 넣고, `MODELS_AT`을 올릴 것 — 골라 둔 기본 모델은 켤 때 한 번(`ssam:mig:models`) 옮기고, 업무별 AI·검토 AI는 부를 때 `ai-roles.js renew·rolesNow`가 바꿈(「직접 입력」은 그대로). 회사가 이미 끝낸 업스테이지 모델은 `UPSTAGE_RETIRED`에 넣어 늘 바꿈.
  Gemini 4세대·Helium은 `GEMINI_THINK_RE`로 생각 수준을 정해 보냄, 쓰다가 거절한 답(`refusal`·`content_filter` 등)은 `refused`로 버림. 새 모델은 실제 키로는 불러 보지 못함(`tests/unit/fix1226-ai.test.mjs`, e2e `fix1226-ai-models.mjs`).
- 평범한 평어(2026-12-23 「평어작성시 너무 이상적인 수업 상황을 상정하여 작성되는데 좀 더 평범하고 여러군데 쓰일 수 있는 말로」, 0.43.0): `core/write-style.js PLAIN_RULE` — 평가계획에 없는 활동·장면을 지어내지 않고 어느 반에나 맞는 말로.
  교과 평어 문장 모음 `buildPrompt`·평가지 채점 `grWritePrompt`(「평가지 위주」는 꾸미지 않기만)·단원평가 `pyeongeoPrompt`·한 문장 고치기(field 'py')에 씀. 행동특성·창체는 관찰·활동으로 쓰는 글이라 그대로.
  모둠 토의·모둠 활동은 평가 정보에 없어도 어울리면 써도 됨(2026-12-23 「모둠토의는 두어도 될 것 같아」, 0.43.1) — 모든 문장에 넣지는 않고, 발표회·역할놀이·실험·전시 등은 그대로 지어내지 않음.
- 부풀리지 않는 평어(2026-12-30 「완벽하게 용어는 사용하지 말고 단순 사실을 과장하지 않도록 실제 수행과 대조하고 관찰 가능한 구체적 표현을 사용하게 해줘」「실수 없이도 사용하지 않도록 해줘」, 0.43.2): `core/write-style.js`
  `FACT_RULE`(근거와 견주기·보완할 점을 해낸 것처럼 쓰지 않기·눈으로 볼 수 있는 행동 — 교과 평어: 문장 모음·평가지 채점 세 방법 모두·단원평가·한 문장 고치기 'py'), `WORD_RULE`(「완벽하게」「실수 없이」는 평가기준에 있어도 쓰지 않음 — 행특·창체·채점 결과·한 문장 고치기).
  AI가 그래도 쓰면 `plainFact`가 고침(「바르게」, 그 문장에 이미 있으면 뺌, 「맞춤법 실수 없이」 → 「맞춤법에 맞게」, 「거의 실수 없이」 → 「대체로 바르게」) — `evidence.js normSentences`·`evaluate.js cleanLine·hkClean`·`normPyeongeo`·`normOne`·`normFix`·`normTextReview`가 부름. 생활기록부 글을 받는 곳을 새로 만들면 여기도 부를 것.
  선생님이 쓴 글·이미 저장한 글은 앱이 바꾸지 않고 기재 점검이 찾음(`check-rules WHY.over`, 종류 `ban`). 「실수를 줄이려고」「실수하지 않으려고」 같은 노력은 그대로 둠. 최상·상 수준 설명에 「완전히 충족」「능숙하게」를 다시 넣지 않음
  (`tests/unit/fix1230-fact.test.mjs`, e2e `fix1230-fact.mjs`).
- 열 번째 멀티에이전트 버그 찾기(2026-12-23 「멀티에이전트로 버그를 찾아 고쳐서 커밋 릴리즈해줘」, 0.43.0): 4 영역 모두 고침(`tests/unit/fix1226-class`·`-plan`·`-eval`·`-etc`·`-date.test.mjs`, e2e 같은 이름과 `fix1226-date-typing.mjs`).
  평가: [다시 채점]이 실패·멈춰도 지난 결과 그대로 `grHadRes·grSinglePhase`, 평어 쓴 반의 늦은 학생 `grJoin`(다른 학생 수준은 그대로), 채점한 단원평가에 답안 다시 넣기 `unit-grade rekey·blankCells`, 정답표 나란한 단·작은 문항 `unit-key unband·subNo`, 전담 두 줄 머리 `subject-model joined`.
  평가 저장: 두 창 맞춤 `merge3·pullOther·putMerged`(행특·창체 — 바꾼 곳만 합침)·`setsFromOther`·`grFromOther`, 평어 묶음은 바뀐 묶음만 씀(`Store._ld`), 못 쓴 채점은 `GRStore.left`에 들고 있음(기록을 쓸 때는 `GRStore.put`), 창을 떠날 때 `flushNow`.
  e2e에서 평가 화면을 고친 직후 저장소를 직접 바꾸고 새로 고칠 때는 먼저 `SSAM.flush()`(안 그러면 떠날 때 저장이 덮음).
  문서·채팅: 넣기 칸의 안 쓴 글은 물은 뒤 비움(`etc/reread.js leaveText` — 최근 것 열기·채팅에서 넘기기), 회의록 칸 길이 `minutes-ai LEN`, 스캔을 앞 몇 쪽만 읽으면 알림 `core/text-limit.js pagesNote`, 번역 자리 표시 되돌리기 `letter-translate restore`,
  한 줄 두 가지 일 `chat-route splitJobs`(둘 다 분명할 때만), 앞 것을 가리키는 말 `backRef`, 날짜 말 `chat-data saidDay·weekShift·monthShift·yearShift`.
  이름 가리기: 외국 이름 `core/foreign-names.js`(SURE는 홀로도, MAYBE는 사람 말 옆에서만 — 이름을 더할 때 우리말과 겹치면 MAYBE), 위원 뒤 `chat-names memberCuts`, 띄어 쓴 이름 `spacedCuts`, 꼴이 다른 번호 `privacy ODD_SRC`, 채팅 계좌 `redact maskAccounts`.
  학급·연수: 새 학년도로 옮길 때 3월 뒤 기한은 지킴(`training-model carry(…, since)`·`message-model carryMessages`), 학년도 첫날 앞은 쉬는 날(`makeCtx first`·`dayOff`·`closedOn`), `weekOff`, 빈 시간 표시 `class-import slotName`, `prepYear`는 3월 뒤에도.
  계획·품의: 적힌 합계 `sheet.js saidOf`(품목 합과 다르면 `off.said` → 총액 칸·`saidNote`), 할인 칸 `OFF_COL·PAID_COL`, 이어진 다른 표 `otherHead`, 합친 칸은 `readText(file, { grid: true })`, 엑셀 칸 안 줄바꿈 `unquote`, 「3.1절」은 번호 아님(`HEAD_NO`).
  날짜 칸 `core/date-input.js`: 두 자리 연도 고침은 모든 날짜 칸, 바뀌면 화면을 다시 그리는 날짜 칸에는 `data-late`를 붙일 것(다 친 뒤에만 change).
- 열한 번째 멀티에이전트 버그 찾기(2026-12-23 「남은 한계와 버그를 찾아 수정하고 커밋 릴리즈해줘」, 0.43.1): 앞 회차의 남은 한계부터 고치고 4 영역 새 버그도 고침(`tests/unit/fix1227-class`·`-docs`·`-eval`·`-names`·`-calendar`·`-word-quote.test.mjs`, e2e `fix1227-class`·`-docs`·`-eval`·`-names`·`-pdf.mjs`).
  학급·연수: 주 번호 `class-model weekNos·lessonMondays·yearStart·lateYear`·`class-import monthWeek·byMonth·ownTable`(「n월 n주」는 1일이 월~목이면 그 주가 1주), 지난 학년도 알림 `home.js lateHTML`·`settings.js leftNote`, 명단 부서 빈칸 `training-model fillMerged ask·askDept`, 폼 시각 `formWhen`·지난해 응답 빼기 `formSince`(2월 1일 기준).
    남은 한계: 이수한 내 필수연수의 3월 기한은 새 학년도에 지워짐(0.43.0 시험이 정함), 한 학기짜리 주 번호 진도표를 학기 중간에 넣으면 오늘부터, 요일이 줄로 된 시간표는 AI로만, 두 자리 연도 이수일은 비움.
  계획·품의·문서: 다면평가 `multi-model followSchool`·`multi-qual lostCells`, 견적 `sheet.js vatApart·twoAmounts·unband`·`intake.js FREE_SHIP·vatOut`·워드 `files.js docxText(files, grid)`, 긴 계획 검토 `ai-review MAX_PLAN_SEC`, 문서 다듬기 `hwpx-edit spliceEdits`, 암호 파일 `files.js PDF_PASSWORD·OFFICE_PASSWORD`, 평가계획 나눠 읽기 `classplan-ai evalParts`, 회신서 가림 확인 `letter.js rcMask`(모든 장).
    남은 한계: 「수량 5개 45,000원」 한 칸·세로 장바구니·쉼표로 나눈 글·「3.000」은 못 읽은 줄, 제목이 글상자 안인 학교 양식은 채울 자리를 못 찾음.
  PDF: 글꼴이 안 든 한글 PDF는 `web/vendor/pdfjs/cmaps/`(글자표)가 있어야 읽힘 — PDF는 늘 `evaluate.js openPdf`로 열 것. 공휴일은 2030년 2월까지(`core/calendar.js` — `fix1227-calendar`가 규칙으로 다시 셈).
  평가: 두 창 맞춤 `mergeFlat·grMerge·jdMerge`·`GRStore.merged·saw`·`jdPull`(전담)·`rubric-model mergeRubric`(같은 요소면 물음), 학생을 따라가는 결과 `grReverse·grRenumber`, 지워지기 전 물음 `grAskAgain`, 고치던 글 저장 `hkKeep·pyKeep`, 나이스 목록 다시 준비 `neisRelist·neisMoved`(`neisCopyAll(src, 목록을 주는 함수)`), 여러 벌 표 `subject-model parseLevels({ pick }) → sets`, 가로 정답표 `unit-key acrossKey`, 번호를 바꾸면 평어도 `unit-model movePyeongeo`, 다시 채점 `activity-grading againAll`, 아이디어 차시 `idea.js ideaPick`.
    남은 한계: 채점 중 다른 창에서 고친 제목·기준과 같은 학생의 같은 칸은 채점하는 창이 이김, 채점이 도는 중에 바꾼 결번은 번호를 다시 매기지 않음, 단원평가는 답안을 나눈 뒤 학급 결번만 바꾸면 번호 그대로, 같은 학생 수의 다른 스캔을 올리면 다시 채점하기 전까지 앞 점수.
  이름 가리기: 성과 함께일 때만 보는 이름 `core/given-names.js`(더할 때 `TABLE`·`MORE`, 보통 말과 겹치면 `NOT_NAME`·`ALSO_WORD`), `chat-names AWARD·spotName·deptCuts·DEPT_AFTER`, 외국 이름 꼴 `foreign-names SHAPE_RE·listed`, 학교 낱말 `privacy SCHOOL·HANEUN·THING_WORD`, 집 주소·동호수·국번 없는 전화 `TAGGED_SRC`, 상품·사업자 번호 `redact NOT_ACCOUNT·taxNo`·은행 뒤 번호 `BANK_NO`.
    `SCHOOL`·`THING_WORD`에 낱말을 더할 때는 「성 + 이름」으로 읽어 볼 것 — 사람 이름이기도 한 말(유연성·신기록·지도원·한여름)은 넣지 않음(시험 `fix1227-both`). 끝 글자로 보통 말을 풀 때도 그 글자로 끝나는 이름(이병률·정다함)이 새지 않는지 볼 것.
  채팅: 표의 탭을 살림 `chat-route tidy`·시키는 줄 빼기 `dropCmd`, 고쳐 달라는 말 `ITS`, 공문 보기 `GM_VIEW`, 묻는 말은 메모 아님 `ASKS_NOW·LOOK_AT·VIEW`, 메모 먼저 `MEMO_FIRST`, 시간표 물음 `chat-data howMany·hasSub·lw`.
    남은 한계: 외자·보통 말과 겹치는 이름, 「김솔이 …」, 목록에 없는 외국 이름, 앞에 말이 없는 「1234-5678-9012」는 가림, 생년월일은 그대로 보냄, 가정통신문 번역은 한 번에 한 언어.
- 이름 가리기 원칙(2026-11-16 선생님과 정함): 이름이 새는 것이 낱말을 지나치게 가리는 것보다 나쁨. 고칠 때마다 원래 코드와 견줘 새로 새는 이름이 없는지 확인.
  남은 한계: 흔한 이름 목록에 없는 이름이 「준비물:」 같은 물건 머리 줄에만 나오고 다른 줄에서 사람으로 쓰이지 않으면 배우지 않음(그 줄은 보내지 않음).
- 학급 손보기(2026-11-18, 0.36.0): 스펙 `docs/superpowers/specs/2026-11-18-class-fix-design.md` A·B·C 34건 모두.
  - 오늘 수업·진도표(A): 시간표 판(`versions`), `hours0`(체크 전 실시)·`offset`(진도 자리)·`posAt`(진도 자리 정한 날), 재량휴업일 등은 `dayOff`, 시수만 교과·전담(`class:extra`), 교체·메모, 공문 띠는 `home-model dueBand`
    (`tests/unit/fix1118-class-today.test.mjs`, e2e `fix1118-class-today.mjs`).
  - 주간학습안내(B): AI 지시·채우기 `weekly-ai.js`(이름 가림·수업 없는 날 건너뜀·학부모께 공문/연간계획 일정 뺌), 고친 칸 표시·[다시 채우기] 물음, `announce`(알려 드립니다),
    체크하지 않은 지난 칸도 진도표대로(`lessonAt` ctx.assume — 주간학습안내만), 이름 가리기에 맡은 일 말 앞 이름(`privacy roleNames`)·「인솔:」 뒤
    (`tests/unit/fix1118-class-weekly.test.mjs`, e2e `fix1118-class-weekly.mjs`).
  - 기초학력(C): `tests/unit/fix1118-camp.test.mjs`, e2e `fix1118-camp.mjs`.
- 연수 메뉴(2026-11-18, 0.36.0): 스펙 `docs/superpowers/specs/2026-11-18-training-design.md`. 규칙·저장 `web/menus/training/training-model.js`(`training:mine`·`training:board`, AI 안 부름),
  화면 `training.js`(공문 처리 [내 필수연수에 넣기]는 `addFromGongmun`), 학사일정 출처 `training`(브리핑 학사일정 줄·인수인계서·학부모 안내에서는 뺌 — 주간학습안내 `forParents`는 `event:`·직접 넣은 일정만),
  오늘 할 일 `briefLines → briefing({ trainings })`, 채팅 intent `training`·`dataQuestion` kind `training`, 인수인계서 `handover-model` trainings, 새 학년도 `years.js carryTraining`
  (`tests/unit/fix1118-training.test.mjs`, e2e `fix1118-training.mjs`).
  - 연수 수합(2026-11-19 「연수 수합도 해야 하는데 가능할까?」 — 결과물 넷 다·받기는 메신저·구글 폼·종이): 스펙 §4. 구분 `guessKind`(교원·직원·공무직)·연수 대상 `target`(`inTarget`),
    칸에 이수일·시간·링크·`kept`, 이수증 파일은 IndexedDB `forms('training')`(열쇠 `fileKey` 학년도|연수|사람 — 백업 안 됨, 미제출로 돌리거나 사람·연수를 지우면 지움),
    ZIP 풀어 넣기 `training.js expand`, 구글 폼 `formResponses`, 수합 마무리 `reportDoc`(결과 보고)·`statsTsv`(실적 표)·`bundleEntries`(묶음 ZIP)·`boardCsv`
    (단위 `fix1118-training.test.mjs` 끝 3개, e2e `fix1119-training-collect.mjs`).
  - 수합 더하기(2026-11-19 「더 구현할 방법이 있다면 추가해 줘」): 쪽지 작성 연수 안내 → `training.js addCourseFrom`(공문 처리 [연수 현황판에 넣기]도), `personalText`(사람별 미제출),
    `formGuide`(구글 폼 만들기 안내), 「쌤」 버튼 .zip → kind `cert`(ask) → 현황판 `expand` (e2e `fix1119-training-more.mjs`).
- 학년말 마감·교내 자율연수·작게 손볼 것(2026-11-19 「1,6 그리고 작게 손볼것을 추가하고 멀티에이전트로 버그를 찾아 수정하고 빌드 배포해줘」, 0.37.0): 스펙 `docs/superpowers/specs/2026-11-19-yearend-design.md`.
  학년말 마감 `web/menus/home/yearend-model.js`(줄 규칙)·`yearend.js`(모으기 `gatherYearend`, 시트 `openYearend`, `[data-ye-open]`, 저장 `yearend:done`), 기재 점검 요약 `check.js checkSummary`,
  오늘 화면 카드(12~2월)·설정 › 학년도·채팅 intent `yearend`. 교내 연수 `course.inhouse`·`inhouseNotice`·`signSheetDoc`·`allPresent`·`inhouseReportDoc`, 현황판 공유 `exportBoard`·`parseBoardFile`·`mergeBoards`,
  쪽지 회신 기한 `message-model deadlineLines → briefing({ messages })` (`tests/unit/fix1119-yearend.test.mjs`, e2e `fix1119-yearend.mjs`).
- 0.36.0 뒤 멀티에이전트 버그 찾기(2026-11-19, 0.37.0): 5 영역 찾기 + 영역마다 검증, 확인된 26건(겹친 1건) 모두 고침(`tests/unit/fix1119-bugs.test.mjs`).
  이름 가리기 `roleNames`(맡은 일 머리 뒤·쉼표로 이은 이름, -문·-별 낱말은 아님)·`ITEM`(괄호 안 목록)·「인솔」은 쌍점 뒤·띄어 쓴 이름만, 주간학습안내 자리 표시 옮긴 답은 버림,
  진도 `assumeFrom`은 posAt 없으면 세지 않음·`leftPeriods`는 posAt·start 앞 빼기·메모만 칸은 교체 아님·판마다 교시 수 `periodsOn`·`termStart` 진도 자리 끝·`prevHours0`,
  기초학력 AI 일정 closedDays·날짜 넣기 periods·합치기 1000자, 연수 `maskForAI`·`certDate(text, today)`·`certHours` 분·띄어 쓴 명단·직위/구분 칸·칸 지울 때 물음·CP949 ZIP 이름(`core/zip.js`),
  떠 있는 버튼 이수증은 본문 말이 있을 때만·늘 물음, 채팅 화면 가기 intent는 쓰기 명령·붙여 넣은 글에 물러남, 학년말 예산 예정·현황판 명단 없음·카드 다시 셈.
- 0.37.0 뒤 두 번째 멀티에이전트 버그 찾기(2026-11-19 「멀티에이전트로 다시 버그를 찾아 수정해줘」, 0.37.1): 확인된 25건 모두 고침(`tests/unit/fix1119-bugs2.test.mjs`).
  이름 가리기 `roleWord`·`colonWord`(맡은 일 쌍점 뒤 -리·-형·-별 이름)·`ROLE_COLON` 진행자·후보·`roleNames(text, known)`·redact `tie`(아는 이름에 쉼표로 이은 이름)·`INSOL_GROUP`/`insolName`(「인솔: 전학년 담임」은 아님),
  진도 `posDone`(진도 자리를 정할 때 그날 앞 완료 수 — 뒤에 그 앞 날을 체크하면 시수만)·`h0At`(체크 전 실시가 담은 날, `leftPeriods`가 그날까지 뺌)·`doneCount`·새 학년도·다시 넣은 교과 posAt = 시작 전날·
  `assumedList`(주간학습안내 「이어 셌어요」는 이어 센 날만)·`termStart` 오늘 기록이 앞 학기를 마치면 내일, 학년말 진도 줄은 `p.left`(실시),
  기초학력 `closedDays`는 방학·한 주 넘는 휴업 기간 빼고·날짜 넣기 같은 시각이면 교시 수 그대로·날마다 한 덩어리는 periods null·`longMergeDates`(1000자 넘는 날은 합치지 않음)·오늘 화면 카드 `shownName`·빈 칸으로 셈,
  연수 `STAFF_H`·`parseStaffLines`(서로 부르지 않음)·`nameTok`(looksLikeName·`ROLE_TOK`)·`certDate` 끝나지 않은 기간은 마지막에 첫날·폼 다시 넣기는 같은 주소면 그대로·`mergeBoards` 반려는 `at`·`lecturerNames`,
  채팅 `WRITE_IDS`(쓰기 명령이면 dataQuestion 안 함)·붙여 넣은 글은 오늘 수업·진도표 예전 규칙만·다른 메뉴 일이 분명하면 화면 가기 물러남, 이수증 본문 말 넓힘·사진 이수증도 물음, 쪽지 마감 줄 한 번.
- 선생님 요청(2026-11-19 「1,2 이수증 파일은 스캔해서 코드만 받게 해줘 … 6 한달 달력 넣어주고 멀티에이전트를 돌려서 버그를 찾아내어 수정해줘」, 0.38.0):
  1) 교직원 이름 가리기: 연수 현황판 명단 이름은 어느 길에서든(`privacy knownStaff`·`maskKnown` — stripNames·maskStaff·`chat-names maskPersons`가 부름, 저장값 비교는 `store.getRaw`),
     「미제출:」「아직 안 낸 분:」「참석자:」 뒤 목록(`LIST_HEAD`·`maskPeopleList`), 쪽지·가정통신문·공문 처리·결과 보고의 `cleanSheet`도 maskStaff.
  2) 오늘 화면 기초학력 출석: 결석이 섞인 학생을 누르면 먼저 물음(`home-model absentOn`).
  이수증은 이수번호만: `training-model certCode`(「제 … 호」「이수번호:」, 글 속 「기관-구분-20xx-번호」)·`codeNorm`, 칸 `code`·내 필수연수 `certNo`, 파일은 보관하지 않음(예전 `kept` 파일만 [예전 이수증 묶음]),
     연수 이름 시트·못 맞춘 줄에서 이수번호 넣기, 구글 폼 「이수번호」 칸·만들기 안내, 결과 보고 명단·엑셀 명단표에 이수번호, 붙임 2는 kept가 있을 때만 (`tests/unit/fix1119-asks.test.mjs`).
  6) 한 달 달력: 스펙 `docs/superpowers/specs/2026-11-19-month-calendar-design.md`. `web/menus/home/month-model.js`(칸·그날 할 것)·`month.js`(`gatherMonth`, 시트 `openMonth`, `[data-month-open]`),
     오늘 화면 머리·공문 기한 카드 단추, 채팅 intent `month`(「12월 일정」은 그 학년도 달) (`tests/unit/fix1119-month.test.mjs`, e2e `fix1119-month.mjs`).
  세 번째 멀티에이전트 버그 찾기(같은 요청의 「멀티에이전트를 돌려서 버그를 찾아내어 수정해줘」, 0.38.0): 5 영역(새 기능·평가·계획/품의·기타·core) 찾기+검증, 확인된 34건 모두 고침(`tests/unit/fix1119-bugs3.test.mjs`).
     이름 가리기 `knownRe`(세 글자 넘는 명단 이름은 뒤 글자를 보지 않음)·`LIST_WHO`/`LIST_HEAD`(「미제출(2명):」「미제출 선생님:」「- 」)·`LIST_BARE`(「미제출자 남다율, 탁보결」)·`maskListBody` 항목마다,
     `cleanSheet(text, { staff })` — 쪽지·공문·가정통신문·결과 보고(기본)는 maskStaff 다음 makeRedactor(조사·맡은 일·괄호·배운 이름), 활동지(`staff: false`)는 직함 뒤 이름을 쌍점 뒤만(`maskStaff colonOnly`),
     파일 이름 `gongmun-ai maskName`, 인수인계서 `cleanText`(roleNames·maskJosaNames·maskPersons)·`nameTokens`(부서 끝말은 아님), 다면평가 줄글 `multi-ai maskDraft`, 품의 `intake maskForAI`(redactText — maskNames 규칙은 줄을 넘지 않음),
     행사계획 `event.js evAI`, 행특 메모 `memoNames.hide`·창체 `SSAM.maskAI`(gr-bundle), 채팅 `chat-names listCuts`(쉼표·가운뎃점·「랑·과」로 늘어놓은 이름).
     이수번호 `codeNorm`(「제주-…」는 그대로)·`certCode` 이름표 줄 먼저·「제…호」는 괄호·지정번호·과정 아님·폼 이수번호 칸 고르기(전화·개인번호 칸 아님)·`mergeBoards fill`. 채점 `score0` 저장·복원,
     단원평가 결과·평어는 같은 교과에 진짜 평가가 있으면 예시 뺌, 품의 수량 칸 단위(`sheet QTY_CELL`·`intake packCell`)·「전체 N명」·「45,000원 × 2」·포장 단위 BOX/SET/pcs/포대·견적서 아래 줄, 연간계획 합계 줄,
     채팅 `MEMO_END` 메모 먼저·`VIEW_W` 보기 말은 그 탭만·달력 해(`year`·`rel`)·후보 버튼/AI 할 일의 달·`dayOf` 다음 주/지난주·날짜·내일모레, 체험 중 `refreshAlerts` 안 함,
     연수 폼 응답 CSV는 `cert`(현황판 formFile), 백업 불러오기는 지금 학년도와 다르면 물음·백업보다 새 보관 자료는 미리 체크 안 함(`parseBackup createdAt`).
- 네 번째 멀티에이전트 버그 찾기(2026-11-19 「멀티에이전트로 버그를 찾아 수정해줘. 없으면 넘어가고」, 0.38.0): 5 영역(세 번째 고침의 회귀·학급·연수/오늘 화면·파일/AI 답·채팅/학년도) 찾기+검증, 확인 34건 모두 고침
  (`tests/unit/fix1119-bugs4r3.test.mjs`·`-class`·`-trhome`·`-files`, e2e `fix1119-bugs4-files.mjs`).
  이름 가리기 `listCuts` 호칭(`TITLE3` — 선생님·어머니·주무관은 이름 아님, 이름 뒤 호칭은 건너뛰어 이음)·땅/시설 끝말(`PLACE_END`)·괄호 건너뛰기(`PAREN`)·화살표·빈칸으로 이은 이름(strong 2개 넘게)·「바다」(`DA_NAMES`)·번호 옆 이름,
  `personWord` 직함+님은 아님, `LIST_DECOR`(「1학년 김솔」), 활동지·창체·행사 칸은 `maskStaff colonOnly`가 쌍점 없이도 세 글자 이름+사람 조사는 가림, 품의 `maskForAI`는 품목 줄을 빼지 않고 이름·긴 번호만 가림,
  `rowItem` 포장 단위 칸은 남은 수가 하나이거나 곱이 금액과 맞을 때만 수량. 학급 기초학력 요일 범위·전각 물결표, 진도표 기간 칸 날짜 꼴, 준비 AI 글 가림, 오늘 수업 메모.
  연수 「부서 ⇥ 이름」 명단·미제출로 돌릴 때 이수번호 물음·지난 학년도 현황판 가져오기 물음·결과 보고 인원·폼 「없음」, 달력 기초학력 줄. .hwpx 탭·줄바꿈·머리말, .docx 글상자·지운 글, .xlsx 날짜, UTF-16 글, `parseJSON` 짝 괄호.
  채팅 번역에 붙여 넣은 글(먼저 가정통신문), AI가 고른 회의록은 가리기 전 글, 문제지 머리 「번호( ) 이름( )」은 명단 아님, 시간표 어제·다음 주·2월에 묻는 3월, 「3교시 보강 넣기」는 오늘 수업, 1·2월에 묻는 1·2월.
- 다섯 번째 멀티에이전트 버그 찾기(2026-11-19 「다시 멀티에이전트로 버그 잡아주고 커밋 릴리즈해줘」, 0.38.0): 5 영역(네 번째 고침의 회귀·AI로 보내는 길 전수·평가·계획/품의·문서/학급 화면) 찾기+검증, 확인 27건(겹친 1건) 모두 고침
  (`tests/unit/fix1119-bugs5-r4`·`-ai`·`-eval`·`-planbuy`·`-etc.test.mjs`, e2e `fix1119-bugs5-budget-move.mjs`·`handover.mjs`·`message.mjs` 단계 더함).
  품의 `maskForAI` 되살린 줄은 weak 낱말도 가리고 이름이 남으면 뺌·`rowItem` 금액 20% 안 맞으면도 포장 칸 수량·「원」 없는 산출 근거·주문자/수령인 뒤 이름·괄호 안 규격, 예산 탭에서 옮긴 사업 유지·「50만원」, 원천징수 끝수,
  `chat-names` EXCEPT(원주율·반지름…)·EXCEPT2 「인솔」·`PAREN_CUE`(직함(이름)·이름(직함))·memo 「…해」 동사, 행특 메모 `maskPersons(…, { memo: true })`, 행사 `evAI`·활동지 colonOnly(선생님 한마디 등),
  학급운영계획 AI 글·연간계획/행사 참고 글 `sourceForAI`·결과 보고 파일 이름, 기초학력 「월-수-금」·관찰 메모 이름, 단원평가 정답지 학년·교과·단원·채점 기준 칸,
  쪽지 붙임 다시 넣기는 그 파일만 읽음, 인수인계서 [AI로 정리]는 써 둔 글이 있으면 물음, 공문 제목 점.
- 여섯 번째 멀티에이전트 버그 찾기(2026-11-19 「멀티에이전트로 디버깅해주고 커밋 릴리즈해줘」, 0.38.1): 5 영역(다섯 번째 고침의 회귀·학급·연수/오늘 화면·채팅·화면 흐름 Playwright) 찾기+검증, 확인 23건 모두 고침
  (`tests/unit/fix1119-bugs6-r5`·`-class`·`-trhome`·`-chat`·`-ui.test.mjs`, e2e `fix1119-bugs6-class`·`-trhome`·`-chat`·`-ui.mjs`).
  품의 `maskForAI` 되살린 줄은 강한 이름·maskPersons만(weak 물건 낱말은 가린 이름 옆일 때만, 다시 빼지 않음)·ORDER_HEAD 뒤 장소·학년 낱말, `chat-names` EXCEPT 진단평·기초평…·hae는 보조 동사 앞만, `sourceForAI` 머리 말 낱말,
  진도 2학기 바꿀 때 1학기 offset·hours0 정리·`class-import` 「～」「–」 차시, 기초학력 계획 「(5교시)」·교시 길이, 시간표 AI 자리 표시. 연수 `sameCourse`(공문에서 넣을 때 기본 목록 줄에 이음)·`hoursIn`(「2시간」「90분」)·certHours 「n시 m분」 아님,
  calendar 겹침에서 training 출처 뺌, 학년말 카드 학년도, 교내 연수 시트 고친 칸 유지, 못 맞춘 줄 고른 값 유지, 달력 기초학력 줄 `date`. 채팅 「n번 … 지워줘/고쳐줘」는 메모 아님·`VIEW_W` 다음 주/n월·품의 목록 말, 「이번 주 n요일」. 회의록 처음 쓸 때 지금 회의록 정함.
- 메뉴 사이 흐름 점검(2026-11-18 「각 정보와 메뉴가 유기적으로 돌아가는지 확인해줘」, 0.36.0): 채팅 intent `budget`·`idea`·교체/보강/메모 → 오늘 수업·전담 → 진도표,
  「예산 얼마 남았어?」(`budget-model chatAnswer`), 떠 있는 버튼 kind `cert`(이수증 → `training.js putCerts`), 기초학력 수업 날은 `calendar closedDays`(재량휴업일 등 — 방학은 아님) 건너뜀,
  인수인계서에 기초학력(`camp-model handoverRows`)·연수 (`tests/unit/fix1118-flow.test.mjs`, e2e `fix1118-flow.mjs`).

## 꼭 지킬 것

- 선생님께는 늘 **한국어**로 답한다.
- AI 키·비밀값은 코드·저장소·로그·백업에 넣지 않는다. 키 값을 붙여 넣지 않는다.
- PR은 선생님이 말할 때만 만든다. 커밋·PR·코드에 AI 모델 이름을 넣지 않는다.
- 작업은 작업 브랜치에서 한다. main은 **릴리즈할 때만** fast-forward 하고, 릴리즈도 선생님이 말할 때만 한다(main에 올리면 웹판이 바로 배포된다).
- 실제 학생·학교 파일은 저장소에 넣지 않는다. 학생 이름은 AI로 보내지 않는다. 시험·예시에는 지어낸 이름만 쓴다(김하늘, 이바다, 한가람, 박솔빛, 새싹초등학교).
- 선생님이 올린 실제 계획서(.hwp)에 실제 교사 이름이 있다. 그 이름을 옮겨 적거나 커밋하지 않는다.
- **연수**·**학급**은 2026-11-18 선생님이 맡겼다(학급: 「네가 맡아서 알아서 고쳐줘. 지금 탭을 제대로 구현해줘」, 연수: 「연수쪽도 진행해주고 학급도 진행해줘」) — `web/menus/class/**`·`web/menus/training/**`도 고친다.
- 앱에서 저장·결재·상신 단추는 누르지 않는다.
- **모바일은 신경 쓰지 않는다**(2026-12-22 「앞으로도 지금도 모바일에서 접속할 일 없으니깐 모바일은 신경쓰지마」) — 화면은 PC만 보고 고친다. 휴대폰 폭(390px 등) 시험만 실패하면 고치느라 시간을 쓰거나 릴리즈를 미루지 않는다(PC에서도 생기는 문제인지만 확인).
- GitHub에 댓글을 쓸 때는 선생님 허락을 먼저 받고, 끝에 Claude Code 표시를 붙인다.
- 발표 자료(덱)는 선생님이 말할 때까지 손대지 않는다.

## 시험

- 단위 시험: `node --test tests/unit/*.test.mjs` (지금 2006개 통과)
- e2e 한 파일: `node tests/e2e/<이름>.mjs`
- e2e 전체: `node tests/e2e/run-all.mjs` (약 220개 파일, 45~50분). 파일마다 다른 포트를 써서 나눠 돌려도 된다(한 번에 5개까지). 전체가 도는 동안에는 작업 폴더를 고치지 말고 `.claude/worktrees/` 아래 worktree에서 일한다(그 안에서는 저장소의 node_modules를 그대로 찾는다).

## 릴리즈 하는 법

0. `src-tauri/Cargo.lock`(라이브러리)이 바뀌었으면 `node scripts/third-party-notices.mjs`로 고지(`web/licenses/`)를 다시 만든다(`LICENSE`를 고쳤을 때도 — 앱 안 사본).
1. 버전 올리기: `package.json`(3줄), `package-lock.json`(3·9줄), `src-tauri/Cargo.toml`(3줄), `src-tauri/Cargo.lock`(`name = "ssam"` 다음 줄), `tests/unit/release-config.test.mjs`(3곳, 정규식 안의 `0\.33\.1` 꼴 포함).
2. `.github/RELEASE_NOTES.md`: `<!-- whats-new -->` 표시 사이에 새 내용을 넣고, 앞 버전 내용은 그 아래 `#### X에서 바뀐 점`으로 옮긴다.
3. 작업 브랜치에 커밋·푸시하고 main을 fast-forward 한다.
4. `release.yml`을 돌린다: `gh api -X POST repos/doguri25/ssam-assistant/actions/workflows/release.yml/dispatches -f ref=main -F 'inputs[release]=true'`(GitHub MCP는 2026-12 은퇴 — `gh api` REST만, 진행은 `gh api repos/doguri25/ssam-assistant/actions/workflows/release.yml/runs?per_page=1`).
5. `gh api repos/doguri25/ssam-assistant/releases/tags/v<버전>`으로 파일 네 개를 확인한다: `ssam-<버전>-setup.exe`, `ssam-<버전>-portable.exe`, `latest.json`, `SHA256SUMS.txt`.

## 코드 길잡이

- 저장소: `ssam:` 키는 학년도마다 따로 저장된다. 예외는 `web/core/years.js`의 GLOBAL 목록뿐이다.
- 이름 가리기: `web/core/redact.js`(`makeRedactor()`), `web/core/privacy.js`(`stripNames`, `RRN_RE` 등).
- 「쌤」 채팅: `web/core/chat-route.js`(할 일 고르기, `safeText`), `web/core/chat-knowledge.js`(안내). 새 기능을 넣으면 안내 항목과 `README.md` 기능 줄도 함께 더한다.
- 평가 › 한눈에: `web/menus/evaluate/eval-stage.js`, `eval-board.js`, `eval-close.js`(결과 확인 칸 [마치기], 저장 키 `eval:closed`).
