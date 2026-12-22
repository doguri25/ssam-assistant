/* 가운데 뜨는 창(#sheetRoot — evaluate.js openSheet)의 키보드: Tab은 창 안에서만 돌고, 닫으면 열기 전에 있던 단추로 돌아감.
   처음 열릴 때만 살짝 떠오르게(.sheet-in — core/ux.css), 창 이름은 제목(h3)으로 읽힘 */
const FOCUS = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),summary,[tabindex]:not([tabindex="-1"])';
const root = document.getElementById('sheetRoot');
let last = null, opener = null, open = false, t = 0;
document.addEventListener('focusin', e => { if (!root.contains(e.target)) last = e.target; });
/* 단추를 눌러 연 창은 그 단추로(초점을 받지 않은 누름도) */
document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest(FOCUS); if (b && !root.contains(b)) last = b; }, true);
const shown = el => !!el && el.isConnected && el.getClientRects().length > 0;
function back() {
  const a = document.activeElement;
  if (a && a !== document.body) return; // 닫으면서 다른 곳으로 옮겼으면 그대로
  const el = shown(opener) ? opener : opener && opener.id ? document.getElementById(opener.id) : null;
  if (shown(el)) el.focus({ preventScroll: true });
}
new MutationObserver(() => {
  const now = root.childElementCount > 0;
  if (now) {
    const s = root.querySelector('.sheet'), h = s && s.querySelector('h2,h3');
    if (s && h && !s.hasAttribute('aria-label') && !s.hasAttribute('aria-labelledby')) { if (!h.id) h.id = 'sheetTitle'; s.setAttribute('aria-labelledby', h.id); }
  }
  if (now && !open) { opener = last; root.classList.add('sheet-in'); clearTimeout(t); t = setTimeout(() => root.classList.remove('sheet-in'), 260); }
  if (!now && open) { back(); opener = null; }
  open = now;
}).observe(root, { childList: true });
document.addEventListener('keydown', e => {
  if (e.key !== 'Tab' || e.defaultPrevented || !root.childElementCount) return;
  const s = root.querySelector('.sheet');
  const list = s ? [...s.querySelectorAll(FOCUS)].filter(x => x.getClientRects().length && x.getAttribute('tabindex') !== '-1') : [];
  if (!list.length) return;
  const a = document.activeElement, first = list[0], end = list[list.length - 1];
  if (!s.contains(a)) { e.preventDefault(); (e.shiftKey ? end : first).focus(); }
  else if (e.shiftKey && a === first) { e.preventDefault(); end.focus(); }
  else if (!e.shiftKey && a === end) { e.preventDefault(); first.focus(); }
});
