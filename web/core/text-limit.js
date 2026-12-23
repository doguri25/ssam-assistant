/* AI로 보내는 글이 길면 앞부분만 보냄 — 뒤쪽이 말없이 빠지지 않게 알림 끝에 붙이는 말(짧으면 빈 글) */
export const longNote = (text, max, { what = '글이', did = '읽었어요' } = {}) => (String(text == null ? '' : text).length > max ? ` · ${what} 길어 앞 ${max.toLocaleString('ko-KR')}자까지만 ${did}` : '');
/* 스캔·사진을 앞 몇 쪽만 그림으로 보낼 때: 넣은 쪽이 더 많으면 알림 끝에 붙이는 말 */
export const pagesNote = (total, max) => (total > max ? ` · 스캔·사진은 앞 ${max}쪽까지만 읽어서 뒤쪽은 읽지 않았어요` : '');
