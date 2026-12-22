/* 행동특성 「메모 한꺼번에 넣기」(2026-12-22): 한 줄에 여러 학생을 쓴 글을 학생마다 나눔(화면 없음 — Node 시험에서도 씀).
   core/bundle.js memoRows가 나눈 줄 { no, memo }을 받아
   - 줄 앞 번호를 「쌤」 채팅과 같은 규칙으로 읽음: 「5번은 …」「3, 5번 …」「3~5번 …」(예전에는 번호를 못 읽어 목록 차례의 다른 학생에게 들어감)
   - 한 줄 안의 다른 학생: 「5번 성실 8번 차분」처럼 분명하면 나누고, 분명하지 않으면 ask(나눈 안)를 붙여 되묻게 함.
   「줄넘기 8번 성공」「하루에 3번 발표함」 같은 횟수와 「8번을 도와줌」처럼 친구를 말한 것은 그대로 둠 */
import { memoRows } from '../../core/bundle.js';
import { parseMemo } from '../../core/chat-route.js';

const meat = s => String(s || '').replace(/[^가-힣A-Za-z0-9]/g, '');
const BULLET = /^[\s\-•*·○●▪□■※]+(?=\d)/;
// 번호 뒤에 오면 학생이 아닌 말: 문항·차시, 횟수(「8번 성공」「3번 이상」)
const NOT_STU = /^(?:문항|문제|단원|차시|교시|째|쪽|페이지|정도|이상|이하|넘게|연속|씩|만에|이나|중\s|모두|다\s)/;
const COUNT = /^(?:함|했|하[고며여]|됨|발표|지각|결석|조퇴|성공|실패|도전|시도|연습|반복|읽|손\s|질문|참여|봉사|칭찬|다녀|다시|거듭|넘|뛰|돎|씀|쓰|써|봄|옴|감|풂|풀|외|떨|던|받|맞|틀|물|찾|만[들나]|이기|이김|졌|짐)/;
// 사람의 됨됨이를 말하는 낱말: 「n번」 바로 뒤에 오면 횟수일 수 없음
const TRAIT = '성실|차분|책임|배려|꼼꼼|친절|활발|밝[음고은]|명랑|쾌활|유쾌|협동|협력|적극|소극|침착|온순|온화|조용|씩씩|예의|예절|정직|끈기|창의|리더|다정|상냥|겸손|공감|자신감|집중|호기심|긍정|솔선|부지런|산만|신중|순수|착[함하한]|의젓|듬직|너그|양보|정이|인내|열정|열심';
const TRAIT_HEAD = new RegExp(`^(?:${TRAIT})`);
// 「적극적으로」「꼼꼼히」「적극적인」처럼 뒤 말을 꾸미면 횟수 뒤일 수도 있음(「8번 적극적으로 연습함」)
const ADVERB = new RegExp(`^(?:${TRAIT})[가-힣]*?(?:으로|히|하게|껏|적인)(?=\\s|$)`);
// 앞 이야기가 끝난 자리
const END_AT = /(?:[,.;/·、，。!?~→|()]|(?:함|(?<![처다마])음|(?<!모)임|됨|짐|봄|줌|옴|남|했다|한다|였다|이다|어요|아요|해요|고|며|지만|는데))\s*$/;
// 앞 글이 됨됨이 낱말로 끝남(「5번 성실 8번 …」)
const TRAIT_END = new RegExp(`(?:^|[\\s,])(?:${TRAIT})[가-힣]{0,2}\\s*$`);
// 「n번」(앞에 이어 쓴 번호까지: 「8, 9번」「8~10번」). 을·를·과·와·에게… 가 붙으면 친구를 말한 것이라 잡지 않음
const NUM = /(?<![\d.])((?:\d{1,2}(?:\s*번)?\s*[·,、~\-]\s*)*)(\d{1,2})\s*번(?:\s*학생)?(은|는|이는|이가|이)?(?=\s|[,:.]|$)/g;
const tidy = s => String(s || '').replace(/^[\s,.:;/·、，→|~\-]+|[\s,:;/·、，→|~\-]+$/g, '').trim();

/* 메모 글(nos 학생의 것) → null(한 학생 글) | { sure, parts: [{ nos, memo }] }. has(n): 우리 반 번호인지 */
function inner(nos, body, has) {
  const cuts = [];
  let sure = true, last = Math.max(...nos);
  for (const m of body.matchAll(NUM)) {
    const n = +m[2], after = body.slice(m.index + m[0].length).replace(/^[\s,:.]+/, ''), before = body.slice(0, m.index);
    if (n < 1 || n > 60 || nos.includes(n) || NOT_STU.test(after) || meat(after).length < 2) continue;
    const topic = /^(?:은|는|이는)$/.test(m[3] || ''), trait = TRAIT_HEAD.test(after), adv = ADVERB.test(after);
    const end = !before.trim() || END_AT.test(before) || TRAIT_END.test(before), up = n > last;
    let how = '';
    if (trait && !adv) how = end ? 'sure' : up && has(n) ? 'ask' : '';
    else if (!has(n)) how = ''; // 우리 반에 없는 번호는 횟수(「30번 넘음」)
    else if (topic) how = end && up && !COUNT.test(after) ? 'sure' : end || up ? 'ask' : '';
    else if (end) how = up || !COUNT.test(after) ? 'ask' : ''; // 「성실함, 3번 지각함」(앞 번호보다 작고 횟수 말)은 횟수
    if (!how) continue;
    const g = m[1] ? parseMemo(`${m[1]}${m[2]}번 `) : null;
    if (m[1] && (m[1].match(/\d+/g) || []).some(x => +x <= last || +x >= n)) how = 'ask'; // 「90, 8번」의 90은 점수일 수도
    if (how === 'ask') sure = false;
    cuts.push({ from: m.index, to: m.index + m[0].length, nos: g && g.nos.includes(n) ? g.nos : [n] });
    last = n;
  }
  if (!cuts.length) return null;
  const parts = [{ nos, memo: tidy(body.slice(0, cuts[0].from)) }, ...cuts.map((c, i) => ({ nos: c.nos, memo: tidy(body.slice(c.to, cuts[i + 1] ? cuts[i + 1].from : body.length)) }))];
  // 줄 앞에 번호만 잇달아 쓴 것(「3번 5번 청소를 잘함」): 뒤 글을 함께 씀 — 「3 ⇥ 5번 발표함」의 횟수일 수도 있어 물음
  for (let i = parts.length - 2; i >= 0; i--) if (!meat(parts[i].memo)) { parts[i].memo = parts[i + 1].memo; sure = false; }
  if (parts.some(p => meat(p.memo).length < 2)) sure = false;
  return { sure, parts };
}
const flat = parts => parts.flatMap(p => p.nos.map(no => ({ no, memo: p.memo })));

/* 붙여 넣은 글 → { rows: [{ no, memo, ask? }], names } — ask: 나눈 안 [{ no, memo }](되물을 줄), line: 그 줄의 글. has: 우리 반 번호인지(없으면 모두) */
export function bulkMemos(text, has = () => true) {
  // 「3-5번 …」은 3번의 「5번 …」이 아니라 3~5번
  const src = String(text || '').replace(/^([^\S\n]*)(\d{1,2})(?:[^\S\n]*번)?-(\d{1,2})(?=[^\S\n]*번)/gm, (m, s, a, b) => (+b > +a ? `${s}${a}~${b}` : m));
  const { rows, names } = memoRows(src), out = [], L = [];
  rows.forEach(r => {
    if (r.no != null) { L.push({ nos: [r.no], memo: r.memo }); return; }
    const m = parseMemo(r.memo.replace(BULLET, ''));
    if (m && meat(m.body) && !NOT_STU.test(m.body)) { L.push({ nos: m.nos, memo: m.body }); return; }
    // 번호 없는 줄은 차례대로. 다만 앞뒤 번호 사이에 들어갈 자리가 없으면(「3 성실함 / 발표도 잘함 / 4 차분」) 앞 학생 글이 이어진 줄
    L.push({ nos: null, memo: r.memo });
  });
  for (let i = 0; i < L.length; i++) {
    if (L[i].nos || !i) continue;
    let j = i;
    while (j < L.length && !L[j].nos) j++;
    const a = L[i - 1], b = L[j];
    if (b && Math.min(...b.nos) - Math.max(...a.nos) - 1 < j - i) {
      for (const x of L.splice(i, j - i)) a.memo += (a.memo ? (/[.,!?。]$/.test(a.memo) ? ' ' : ', ') : '') + x.memo;
      i--;
    } else i = j;
  }
  for (const { nos, memo } of L) {
    const x = nos && memo ? inner(nos, memo, has) : null;
    if (!x) { out.push(...(nos ? flat([{ nos, memo }]) : [{ no: null, memo }])); continue; }
    if (x.sure) { out.push(...flat(x.parts)); continue; }
    nos.forEach((no, i) => out.push({ no, memo, ...(i ? { more: true } : { ask: flat(x.parts), line: `${nos.join('·')}번 ${memo}` }) }));
  }
  return { rows: out, names };
}
/* 되물은 답: split이면 나눈 안대로, 아니면 줄 앞 번호에게 그대로 */
export const settle = (rows, split) => (split ? rows.filter(r => !r.more).flatMap(r => r.ask || [r]) : rows).map(({ no, memo }) => ({ no, memo }));
