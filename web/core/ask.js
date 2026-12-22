/* 되묻는 창 — 브라우저의 confirm()(「확인/취소」, 주소가 뜨는 회색 창) 대신 앱 모양으로.
   단추가 하는 일을 말함(「지우기 / 그대로 두기」). 이미 떠 있는 창(#sheetRoot) 위에도 뜸(<dialog> — 초점은 이 창 안에서만, Esc는 그대로 두기).
   const yes = await ask({ title: '「독서 토론」 쪽지를 지울까요?', text: '되돌릴 수 없어요.', ok: '지우기' });
   danger(기본 true): 지우거나 덮는 일 — 처음 초점이 「그대로 두기」에 있어 Enter를 잘못 눌러도 안 지워짐 */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let now = null; // 지금 떠 있는 것 — 두 번 눌러도 창은 하나

export function ask({ title, text = '', ok = '하기', keep = '그대로 두기', danger = true } = {}) {
  if (now) return Promise.resolve(false);
  const from = document.activeElement;
  const d = document.createElement('dialog');
  d.className = 'ask';
  d.setAttribute('aria-labelledby', 'askTitle');
  if (text) d.setAttribute('aria-describedby', 'askText');
  d.innerHTML = `<h3 id="askTitle">${esc(title)}</h3>${text ? `<p id="askText">${esc(text)}</p>` : ''}
    <div class="ask-acts"><button class="btn" type="button" data-ask="0">${esc(keep)}</button><button class="btn ${danger ? 'danger' : 'primary'}" type="button" data-ask="1">${esc(ok)}</button></div>`;
  document.body.append(d);
  now = d;
  return new Promise(done => {
    let yes = false;
    const end = v => { yes = v; d.close(); };
    d.addEventListener('click', e => {
      e.stopPropagation(); // 뒤 화면의 누름 처리로 가지 않게
      const b = e.target.closest('[data-ask]');
      if (b) end(b.dataset.ask === '1');
      else if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) end(false); } // 창 밖
    });
    d.addEventListener('keydown', e => e.stopPropagation()); // Esc가 뒤에 있는 창까지 닫지 않게
    d.addEventListener('close', () => {
      now = null; d.remove();
      if (from && from.isConnected && from.focus) from.focus({ preventScroll: true });
      done(yes);
    });
    d.showModal();
    d.querySelector(`[data-ask="${danger ? 0 : 1}"]`).focus();
  });
}
if (globalThis.window) { window.SSAM = window.SSAM || {}; window.SSAM.ask = ask; }
