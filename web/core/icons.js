// 메뉴 아이콘 (24×24 선 아이콘의 path)
export const ICON_PATH = {
  home: 'M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  more: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  evaluate: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  training: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14zM20 17v4H6.5A2.5 2.5 0 0 1 4 19.5',
  plan: 'M8 3v4M16 3v4M3 9h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
  class: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  purchase: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
  etc: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'
};
export const icon = (name, size = 19) => `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATH[name]}"/></svg>`;

/* 단추·상태에 쓰는 작은 그림(글자 ✕·‹·▾·✓ 대신 — 글꼴마다 크기가 달라 점처럼 작게 보이던 것). 크기는 글자에 맞춤(core/ux.css .ico).
   ico('x') → <svg class="ico">. 메뉴 아이콘 이름(evaluate·plan …)도 그대로 씀 */
export const ICO_PATH = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', warn: 'M12 4L2.8 19.5h18.4zM12 10v4M12 17h.01',
  left: 'M14.5 6l-6 6 6 6', right: 'M9.5 6l6 6-6 6', down: 'M6 9.5l6 6 6-6', up: 'M6 14.5l6-6 6 6', go: 'M5 12h14M13 6l6 6-6 6',
  clip: 'M20.5 11.2l-8.4 8.4a5.2 5.2 0 0 1-7.4-7.4l8.6-8.5a3.5 3.5 0 0 1 4.9 4.9l-8.5 8.5a1.7 1.7 0 0 1-2.5-2.4l7.9-7.8', spark: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  chat: 'M21 11.5a8.4 8.4 0 0 1-12.2 7.5L3 21l2-5.4A8.4 8.4 0 1 1 21 11.5z', file: 'M12 16V5M7.5 9.5L12 5l4.5 4.5M5 19h14', play: 'M8 5.5l10.5 6.5L8 18.5z', half: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 4v16', circle: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z'
};
export const ico = (name, cls = '') => `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${ICO_PATH[name] || ICON_PATH[name] || ICO_PATH.go}"/></svg>`;
