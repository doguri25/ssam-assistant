/* 날짜 칸을 자판으로 칠 때(모든 화면).
   1) 연도를 두 자리로 치면(「26」 → 0026년) 칸을 벗어나거나 Enter를 누를 때 2026년으로 고침.
   2) data-late가 붙은 칸(바뀌면 화면을 다시 그리는 칸 — 오늘 수업 날짜 등): 브라우저는 「11」의 「1」만 눌러도 바뀌었다고(change) 알려,
      1월로 넘어가고 칸에서 튕겨 나왔음. 치는 동안에는 알리지 않고, 칸을 벗어나거나 Enter를 누르면 다 친 값으로 한 번 알림. 달력에서 고른 것은 바로 알림.
   그 밖의 칸은 치는 대로 저장하던 그대로 둠 */
export const fixYear = v => String(v || '').replace(/^00(\d\d)(-\d\d-\d\d)$/, '20$1$2');
const isDateBox = el => !!el && el.tagName === 'INPUT' && el.type === 'date';
let typing = null, held = null, passing = false;

function done(el) {
  const v = fixYear(el.value), types = v !== el.value ? ['input', 'change'] : el === held ? ['change'] : [];
  typing = held = null;
  if (!types.length || !el.isConnected) return;
  el.value = v;
  passing = true;
  try { for (const type of types) el.dispatchEvent(new Event(type, { bubbles: true })); } finally { passing = false; }
}
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', e => {
    if (!isDateBox(e.target)) return;
    if (e.key === 'Enter') { done(e.target); return; }
    // 달력 열기(Space·F4·Alt+아래)와 칸 안에서 옮겨 다니기는 치는 것이 아님
    if (e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown')) { typing = null; return; }
    if (e.ctrlKey || e.metaKey || e.altKey || /^(Tab|Escape|Shift|Control|Alt|Meta|ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) return;
    typing = e.target;
  }, true);
  document.addEventListener('pointerdown', () => { typing = null; }, true);
  document.addEventListener('change', e => {
    if (passing || !isDateBox(e.target)) return;
    if (e.target !== typing || !e.target.hasAttribute('data-late')) { if (e.target === held) held = null; return; }
    e.stopImmediatePropagation();
    held = typing;
  }, true);
  document.addEventListener('focusout', e => { if (isDateBox(e.target)) done(e.target); }, true);
}
