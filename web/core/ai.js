/* AI 부르기: 새 메뉴(품의·계획 등)는 이 파일만 씀.
   실제 호출·키·모델은 평가 메뉴(window.SSAM.ai)가 맡음 — Claude·Gemini·GPT·업스테이지 */
import * as wire from './ai-wire.js';
import './write-style.js'; // 글쓰기 원칙(window.SSAM_STYLE) — 평가 메뉴의 AI 부르기에서 씀
import './ai-log.js'; // AI로 보낸 글(window.SSAM.aiLog) — 평가 메뉴의 AI 부르기가 보낸 것을 적고 설정 › AI가 보여 줌
const A = () => (window.SSAM && window.SSAM.ai) || null;
// 평가 메뉴(옛 IIFE)의 AI 부르기가 요청 모양·사용량 읽기에 씀
if (typeof window !== 'undefined') window.SSAM_WIRE = wire;

/* 지금 AI가 쓰는 중인 요청 수 (학년도를 옮기기 전에 봄) */
let inflight = 0;
export const busyCount = () => inflight;

/* images: [{ mime, b64, blob }] → { text, truncated, usage }. 실패하면 { code, message }를 던짐.
   task: 업무(grade·writing·plan·notes)면 그 업무에 정한 AI로, role: 'main'|'review', use: { engine, model } 이 AI로
   shared: { text, images } 학생마다 같은 공통 부분(앞에 두어 캐시), meter: 사용량을 모을 곳(ai-wire newMeter),
   work: 'none'이면 세로 메뉴에 「AI가 일하는 중」 점을 띄우지 않음(쌤 채팅처럼 메뉴 일이 아닐 때 — core/shell.js),
   logAs: 「AI로 보낸 글」(core/ai-log.js)에 적을 업무 이름만(검토 AI처럼 use로 부를 때 — 글쓰기 원칙·점은 task로만) */
export function generate(prompt, { signal, images, careful, task, role, use, shared, meter, work, logAs } = {}) {
  const a = A();
  if (!a) return Promise.reject({ code: 'no_engine' });
  inflight++;
  // 검토 AI처럼 task 없이 logAs(업무)로 부르면 그 업무 메뉴에 「AI가 일하는 중」 점을 여기서 띄움(평가 메뉴의 AI 부르기는 task로만 셈 —
  // 그대로 두면 부를 때 보던 메뉴에 점이 떠서, 다른 메뉴에서 도는 채점 검토가 엉뚱한 메뉴에 보였음)
  const W = typeof window !== 'undefined' && window.SSAM_WORK;
  const own = !task && logAs && work !== 'none' && typeof W === 'function' ? W(logAs) : null;
  return Promise.resolve(a.generate(prompt, { signal, images, careful, fresh: true, task, role, use, shared, meter, work: own ? 'none' : work, logAs }))
    .finally(() => { inflight--; if (own) own(); });
}

export const ready = () => !!(A() && A().engineReady());
/* Claude 계정(claude.ai 안)으로 쓰는 중인지 — 동시 채점 수를 2로 */
export const isAccount = () => !!(A() && A().current && A().current().engine === 'account');
export const providerName = () => (A() && A().providerName()) || '';
export const errorMessage = (code, e) => (A() ? A().errMsg(code, e) : 'AI를 부르지 못했어요.');

/* AI 답에서 JSON 꺼내기: ```json 울타리를 벗기고, 앞뒤 설명이 있으면 첫 { 또는 [ 부터 짝이 되는 끝까지. 못 읽으면 null.
   답이 길이 한도에서 잘려 바깥 괄호가 닫히지 않았거나 깨졌으면 그 안의 조각을 답으로 읽지 않음(회의록 안건 하나가 회의록 전체가 되고 나머지가 사라졌음) */
const JSON_HEAD = /^(?:\{\s*"(?:[^"\\]|\\.)*"\s*:|\[\s*(?:\{\s*"|\[\s*[[{"]))/;
export function parseJSON(text) {
  const s = String(text == null ? '' : text).trim();
  if (!s) return null;
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(s);
  const body = fence ? fence[1].trim() : s;
  try { return JSON.parse(body); } catch (e) {}
  // 여는 괄호마다 따옴표 안은 건너뛰며 짝이 되는 닫는 괄호를 찾아 읽어 봄(처음 읽히는 것) — 예전에는 마지막 닫는 괄호까지 잘라
  // 뒤 설명의 「{{1}}」·앞 머리 「[출력]」이 있으면 못 읽었음
  const open = from => { const m = body.slice(from).search(/[{[]/); return m < 0 ? -1 : from + m; };
  for (let i = open(0), next, tries = 0; i >= 0 && tries < 40; i = open(next), tries++) {
    next = i + 1;
    const head = JSON_HEAD.test(body.slice(i));
    let depth = 0, q = false, j = -1;
    for (let k = i; k < body.length; k++) {
      const ch = body[k];
      if (q) { if (ch === '\\') k++; else if (ch === '"') q = false; continue; }
      if (ch === '"') q = true;
      else if (ch === '{' || ch === '[') depth++;
      else if (ch === '}' || ch === ']') { if (!--depth) { j = k; break; } }
    }
    if (j < 0) { if (head) return null; continue; }
    try { return JSON.parse(body.slice(i, j + 1)); } catch (e) { if (head) next = j + 1; }
  }
  return null;
}

const RETRY = '\n\n다른 말 없이 JSON만 답하세요.';
/* JSON으로 답을 받음 (PRD 6.2): 못 읽으면 한 번 더 묻고, 그래도 안 되면 { code: 'bad_json' }.
   valid(v)가 있으면 그 모양까지 맞아야 읽은 것으로 봄 */
export async function generateJSON(prompt, opts = {}) {
  const { valid, ...rest } = opts;
  const ok = v => v != null && (!valid || valid(v));
  let v = parseJSON((await generate(prompt, rest)).text);
  if (!ok(v)) v = parseJSON((await generate(prompt + RETRY, rest)).text);
  if (!ok(v)) throw { code: 'bad_json' };
  return v;
}
