/* 평가지 채점(기존 화면 evaluate.js)의 「한꺼번에 넣기」: 칸 그리기와 나누기·확인 카드를 붙여 줌 (활동지 스펙 3.2) */
import { readBundle, openBundleCard, needsCard, bundleBoxHTML, onBundle, bundleMsg, maskNameFields, memoRows, memoForAI } from '../../core/bundle.js';
import { toast } from '../../core/ui.js';
import { maskPersons } from '../../core/chat-names.js';
import { maskContacts, maskStaff } from '../../core/privacy.js';
import { keepFiles } from '../../core/keep-files.js';
import { bulkMemos, settle } from './memo-split.js';
import '../../core/eval-refs.js';
// 근거가 보이는 평어(평가지 채점 평어·행동특성): evaluate.js가 window.SSAM.evidence로 씀
import '../../core/evidence.js';

const SS = () => window.SSAM || {};
SS().bundleBoxHTML = bundleBoxHTML;
// 설정 칸을 다시 그려도 「한꺼번에 넣기」 파일 칸은 그대로(evaluate.js가 씀)
SS().keepFiles = keepFiles;
// 행특 메모 한꺼번에 넣기·AI로 보내는 메모의 이름 칸 빼기(evaluate.js가 씀). bulk·settle: 한 줄에 여러 학생을 쓴 글 나누기(memo-split.js)
// hide: AI로 보내는 메모 속 친구 이름 — 행특 메모 규칙(memo: 목록 밖 이름 + 을·를·과·와도, 「쌤」 채팅의 메모 저장 maskMemo와 같게)
SS().memoNames = { rows: memoRows, bulk: bulkMemos, settle, forAI: memoForAI, hide: s => maskContacts(maskPersons(String(s || ''), { memo: true }).text) };
// [정답표 파일]로 넣은 한글 정답표 글도 한꺼번에 넣기처럼 이름 칸(「이름: 김민수」)만 가림(evaluate.js가 씀)
SS().maskNames = maskNameFields;
// AI로 보내는 선생님 글(창체 활동 등): 사람 이름·교직원 이름(명단 포함)·연락처를 ○○○로 — 짧은 칸 글이라 직함 뒤는 쌍점 뒤·세 글자 이름만(「부장 선거」「선생님 설명을」은 그대로)
SS().maskAI = s => maskContacts(maskStaff(maskPersons(String(s == null ? '' : s)).text, { colonOnly: true }).text);
onBundle('gr', async files => {
  if (!SS().gr) return;
  bundleMsg('gr', '읽는 중…');
  let b;
  // 평가지 채점 묶음에는 한글에서 내보낸 평가지·정답 PDF(글자층)도 들어오므로 expect는 정하지 않음.
  // 글자층이 있는 학생 스캔(복사기 「검색 가능 PDF」)은 scanLike가 「이름 김민수」로 알아봐 쪽으로 남기고, 그래도 문서가 된 글은 아래에서 이름 칸을 가림
  try { b = await readBundle(files, { say: m => bundleMsg('gr', m), mask: SS().gr.mask() }); }
  catch (e) { bundleMsg('gr', ''); toast(e && e.message === 'PDFJS' ? 'PDF를 읽는 도구를 불러오지 못했어요. 인터넷 연결을 확인하거나 사진으로 넣어 주세요.' : '파일을 읽지 못했어요.', 6000); return; }
  bundleMsg('gr', '');
  if (needsCard(b)) { const r = await openBundleCard(b, { what: '평가지 채점' }); if (!r) { SS().files.freePages(b.pages); return; } b = r; }
  // 정답·기준 글은 학생마다 보내는 채점 요청에 모두 실려 AI로 가니 이름 칸(「이름: 김민수」)만 가림. 정답(인물·도형 이름, 큰 수)은 그대로
  const clean = t => maskNameFields(t);
  SS().gr.putBundle({ ...b, doc: { ...b.doc, teacher: clean(b.doc.teacher), student: clean(b.doc.student) } });
});
// 이 모듈이 늦게 불러졌으면 칸·참고 목록이 보이게 다시 그림
if (SS().gr) SS().gr.refresh();
