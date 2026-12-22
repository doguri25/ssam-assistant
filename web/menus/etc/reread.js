/* 쪽지·회의록: 이미 쓴 것 위에 다른 글을 읽어 덮지 않게 묻기.
   넣기 칸의 글·파일은 저장하지 않아, 앱을 다시 켜면 어제 쓴 쪽지·지난주 회의록이 열린 채 넣기 칸만 비어 있음 — 거기에 오늘 메모를 넣고 읽으면
   어제 것이 오늘 것으로 바뀌고(최근 목록에서도 사라짐) 손으로 고친 칸(장소 등)은 어제 값이 남았음 */
const flat = s => String(s == null ? '' : s).replace(/\s+/g, '');
const pairs = s => { const out = new Set(); for (let i = 0; i + 1 < s.length; i++) out.add(s.slice(i, i + 2)); return out; };
/* 같은 메모인지(다시 읽기): 한쪽이 다른 쪽을 담았거나(뒤에 더 적음·일부를 지움) 두 글자씩 끊은 조각이 6할 넘게 같음(몇 군데 고침). 빈 글은 아님 */
export function sameText(a, b) {
  const x = flat(a), y = flat(b);
  if (!x || !y) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const p = pairs(x), q = pairs(y), [small, big] = p.size <= q.size ? [p, q] : [q, p];
  let n = 0;
  for (const k of small) if (big.has(k)) n++;
  return small.size > 0 && n / small.size >= 0.6;
}
/* 어디에 쓸지 묻기: again(지금 것을 다시) · fresh(새것으로 — 지금 것은 최근 목록에 그대로). 그만두면 아무 일도 없음 */
export function askReread({ title, note, againLabel, freshLabel, again, fresh }) {
  const S = window.SSAM || {};
  if (!S.openSheet) { if (confirm(`${title}\n${note}\n\n[확인]을 누르면 ${freshLabel}`)) fresh(); return; }
  S.openSheet(`<div id="etcReread"><h3></h3><p class="muted" style="margin:0"></p><div class="row" style="justify-content:flex-end">
    <button class="btn" type="button" data-close>그만두기</button><button class="btn" type="button" data-reread="again"></button><button class="btn primary" type="button" data-reread="fresh"></button></div></div>`, sh => {
    sh.querySelector('h3').textContent = title; sh.querySelector('p').textContent = note;
    sh.querySelector('[data-reread="again"]').textContent = againLabel; sh.querySelector('[data-reread="fresh"]').textContent = freshLabel;
    sh.addEventListener('click', e => {
      const b = e.target.closest('[data-reread]');
      if (!b) return;
      S.closeSheet();
      (b.dataset.reread === 'fresh' ? fresh : again)();
    });
  });
}
