/* AI로 보내는 글이 길면 앞부분만 보냄 — 뒤쪽이 말없이 빠지지 않게 알림 끝에 붙이는 말(짧으면 빈 글) */
export const longNote = (text, max, { what = '글이', did = '읽었어요' } = {}) => (String(text == null ? '' : text).length > max ? ` · ${what} 길어 앞 ${max.toLocaleString('ko-KR')}자까지만 ${did}` : '');
