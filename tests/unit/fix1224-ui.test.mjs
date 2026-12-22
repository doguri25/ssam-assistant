/* 0.42.0 화면 단계(스펙 docs/superpowers/specs/2026-12-22-ui-system-design.md) — 글자·모서리·색을 토큰으로만 쓰는지, 테마마다 대비가 되는지 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../../web/', import.meta.url).pathname;
const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = [...walk(join(root, 'core')), ...walk(join(root, 'menus'))];
const css = files.filter(f => f.endsWith('.css'));
const js = files.filter(f => f.endsWith('.js'));
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
/* 종이 모양(인쇄·한글 파일 미리보기)은 실제 문서 크기를 따르니 뺌 */
const PAPER = /prev-doc|\.ho-prev|\.un-ps|\.un-print|#printDoc/;
/* 쌤비서 표(로고·말풍선 그림)의 색은 그림의 일부 */
const MARK = /\.ssam-mark|\.logo-mark/;

/* 규칙마다 { sel, body, at(바깥 @규칙) } */
function rules(src) {
  const out = [], stack = []; let buf = '';
  for (const c of strip(src)) {
    if (c === '{') { stack.push(buf.trim()); buf = ''; }
    else if (c === '}') { const sel = stack.pop() || ''; if (buf.trim() && !sel.startsWith('@media') && !sel.startsWith('@container') && !sel.startsWith('@supports')) out.push({ sel, body: buf, at: stack.join(' ') }); buf = ''; }
    else buf += c;
  }
  return out;
}
const screen = f => rules(readFileSync(f, 'utf8')).filter(r => !/@media print/.test(r.at) && !PAPER.test(r.sel) && !/@keyframes/.test(r.at));
const short = f => f.slice(root.length);

test('글자 크기는 --fs-1~8 단계로만', () => {
  const bad = [];
  for (const f of css) for (const r of screen(f)) {
    for (const m of r.body.matchAll(/(?:font-size|\bfont)\s*:\s*([^;]+)/g)) if (/(^|[\s(,])[\d.]+(px|rem)(?=[\s/;,)]|$)/.test(m[1].replace(/\/\s*[\d.]+(px|rem)/g, ''))) bad.push(`${short(f)} ${r.sel} → ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test('색 값은 토큰 자리(:root·테마)에만', () => {
  const bad = [];
  for (const f of css) for (const r of screen(f)) {
    if (/:root|html\[data-theme/.test(r.sel) && /--[\w-]+\s*:/.test(r.body)) continue;
    if (MARK.test(r.sel)) continue;
    const m = r.body.match(/#[0-9a-fA-F]{3,8}\b/); if (m) bad.push(`${short(f)} ${r.sel} → ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test('모서리는 토큰 — 눈금 같은 작은 표시(4px 아래)와 동그라미만 숫자', () => {
  const bad = [];
  for (const f of css) for (const r of screen(f)) for (const m of r.body.matchAll(/border-radius\s*:\s*([^;]+)/g)) {
    for (const v of m[1].matchAll(/([\d.]+)px/g)) if (+v[1] > 6) bad.push(`${short(f)} ${r.sel} → ${m[0]}`);
  }
  assert.deepEqual(bad, []);
});

test('쓰는 토큰은 모두 정의되어 있음', () => {
  const all = [...css, ...js, join(root, 'index.html')].map(f => readFileSync(f, 'utf8')).join('\n');
  const def = new Set([...all.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]).concat([...all.matchAll(/setProperty\('(--[\w-]+)'/g)].map(m => m[1])));
  const bad = new Set();
  for (const f of css) for (const m of strip(readFileSync(f, 'utf8')).matchAll(/var\((--[\w-]+)/g)) if (!def.has(m[1])) bad.add(`${short(f)} ${m[1]}`);
  assert.deepEqual([...bad], []);
});

test('움직임: transition: all 없음, 폭·높이·자리를 움직이지 않음, 한쪽 색 막대 없음', () => {
  const bad = [];
  for (const f of css) for (const r of screen(f)) {
    const t = (r.body.match(/transition\s*:\s*([^;]+)/) || [])[1] || '';
    if (/\ball\b/.test(t) || /(^|[\s,])(width|height|top|left|right|bottom|margin|padding)\b/.test(t)) bad.push(`${short(f)} ${r.sel} → transition:${t}`);
    if (/border-left\s*:\s*[3-9]px/.test(r.body)) bad.push(`${short(f)} ${r.sel} → border-left`);
  }
  assert.deepEqual(bad, []);
});

/* ---------- 대비: 테마마다 토큰을 풀어 잼 ---------- */
const hex = h => { h = h.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
function themes() {
  const base = {}, by = {};
  const put = (o, body) => { for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)) o[m[1]] = m[2].trim(); };
  for (const f of ['menus/evaluate/evaluate.css', 'core/shell.css', 'core/theme.css']) for (const r of rules(readFileSync(join(root, f), 'utf8'))) {
    if (r.at) continue;
    for (const s of r.sel.split(',').map(x => x.trim())) {
      if (s === ':root') put(base, r.body);
      const m = /^(?::root|html)\[data-theme="?([\w-]+)"?\]$/.exec(s); if (m) put(by[m[1]] = by[m[1]] || {}, r.body);
    }
  }
  return { base, by };
}
const { base, by } = themes();
function val(name, t, depth = 0) {
  const v = (t && t[name]) || base[name]; assert.ok(v && depth < 9, `${name} 값`);
  return color(v, t, depth);
}
function color(v, t, depth) {
  if (v[0] === '#') return hex(v);
  let m = /^var\((--[\w-]+)\)$/.exec(v); if (m) return val(m[1], t, depth + 1);
  m = /^color-mix\(in srgb,\s*(var\([^)]+\)|#\w+)\s+([\d.]+)%,\s*(var\([^)]+\)|#\w+)\)$/.exec(v);
  assert.ok(m, `못 읽은 색: ${v}`);
  const a = color(m[1], t, depth + 1), b = color(m[3], t, depth + 1), p = +m[2] / 100;
  return a.map((x, i) => x * p + b[i] * (1 - p));
}
test('테마 다섯: 글자 4.5:1, 입력 칸 테두리·초점 3:1', () => {
  const list = [['기본', null], ...Object.entries(by)];
  assert.ok(list.length >= 5, `테마 ${list.map(x => x[0]).join()}`);
  const bad = [];
  const need = (n, t, fg, bg, min) => { const r = ratio(val(fg, t), val(bg, t)); if (r < min) bad.push(`${n} ${fg} / ${bg} = ${r.toFixed(2)} (${min})`); };
  for (const [n, t] of list) {
    for (const bg of ['--surface', '--bg']) for (const fg of ['--ink', '--ink2', '--ink3', '--accent', '--err', '--ok', '--warn', '--turn-ink']) need(n, t, fg, bg, 4.5);
    for (const [fg, bg] of [['--on-accent', '--accent'], ['--on-accent', '--accent-hover'], ['--on-accent', '--accent-press'], ['--accent-ink', '--accent-soft'], ['--err', '--err-soft'], ['--ok', '--ok-soft'], ['--warn', '--warn-soft'], ['--turn-ink', '--turn-soft'], ['--mark-ink', '--mark'], ['--on-ink', '--ink'], ['--on-ink2', '--ink'], ['--ink2', '--surface2']]) need(n, t, fg, bg, 4.5);
    need(n, t, '--field-line', '--surface', 3); need(n, t, '--accent', '--surface', 3);
    for (const k of ['school', 'gongmun', 'training', 'budget', 'camp', 'message', 'minutes']) need(n, t, `--k-${k}`, '--surface', 4.5);
  }
  assert.deepEqual(bad, []);
});
test('묻는 창은 core/ask.js — 브라우저의 confirm()·alert()·prompt()를 쓰지 않음', () => {
  const bad = [];
  for (const f of js) {
    const s = strip(readFileSync(f, 'utf8')).replace(/^\s*\/\/.*$/gm, '');
    const own = new Set([...s.matchAll(/function\s+(confirm|alert|prompt)\b/g)].map(m => m[1])); // plan/reform.js는 제 함수
    for (const m of s.matchAll(/(?<![\w.$])(?:window\.)?(confirm|alert|prompt)\(/g)) if (!own.has(m[1])) bad.push(`${short(f)}: ${s.slice(m.index, m.index + 40)}`);
  }
  assert.deepEqual(bad, []);
});
