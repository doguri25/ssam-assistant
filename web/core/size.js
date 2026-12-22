/* 글자 크기(설정 › 화면): 보통·크게·아주 크게. <html data-size="big|xl"> 하나로 화면 전체를 같은 비율로 키움(core/ux.css --z).
   이 컴퓨터에만 저장(ssam:size — years.js GLOBAL). 켤 때 깜빡이지 않게 index.html 첫 스크립트가 먼저 정함 */
export const SIZES = [
  { id: 'base', label: '보통', desc: '화면에 가장 많이 보여요' },
  { id: 'big', label: '크게', desc: '글자와 단추가 10% 커져요' },
  { id: 'xl', label: '아주 크게', desc: '글자와 단추가 20% 커져요' }
];
const KEY = 'ssam:size', ZOOM = { base: 1, big: 1.1, xl: 1.2 };
const known = id => SIZES.some(s => s.id === id);
export function getSize() {
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (known(v)) return v; } catch (e) {}
  const shown = typeof document !== 'undefined' ? document.documentElement.dataset.size : '';
  return known(shown) ? shown : 'base';
}
/* 화면 폭 조건(@media (max-width:1100px) …)도 같은 비율로 키움: 글자가 커진 만큼 좁은 화면으로 쳐서 칸이 겹치지 않고 아래로 내려가게 */
export const scaleMedia = (text, z) => String(text).replace(/((?:min|max)-width:\s*)(\d+(?:\.\d+)?)px/g, (m, k, n) => `${k}${Math.round(n * z * 100) / 100}px`);
const orig = new WeakMap();
function fitMedia(id) {
  const walk = rules => { for (const r of rules || []) {
    if (r.media && r.cssRules) { if (!orig.has(r)) orig.set(r, r.media.mediaText); const t = scaleMedia(orig.get(r), ZOOM[id]); if (r.media.mediaText !== t) r.media.mediaText = t; }
    if (r.cssRules) walk(r.cssRules);
  } };
  for (const s of document.styleSheets) { try { walk(s.cssRules); } catch (e) {} } // 바깥 글꼴 CSS는 읽을 수 없음
}
export function setSize(id) {
  if (!known(id)) id = 'base';
  if (id === 'base') delete document.documentElement.dataset.size; else document.documentElement.dataset.size = id;
  fitMedia(id);
  try { localStorage.setItem(KEY, JSON.stringify(id)); } catch (e) {}
  return id;
}
if (typeof document !== 'undefined' && document.styleSheets && document.documentElement.dataset.size) { fitMedia(getSize()); window.addEventListener('load', () => fitMedia(getSize())); }
