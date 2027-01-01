// 접은 도장체 — 한글 한 글자를 곧은 선만으로 칸에 꽉 채워 쓴다. 관상 이름이 손님마다 달라서 글자를 그때그때 짓는다.

type P = [number, number]
type Line = P[]
const L = (...n: number[]): Line => Array.from({ length: n.length / 2 }, (_, i) => [n[i * 2], n[i * 2 + 1]] as P)

// 닿소리 — 1×1 칸
const ROUND: Line = Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), p = 0.55; return [0.5 + 0.5 * Math.sign(c) * Math.abs(c) ** p, 0.5 + 0.5 * Math.sign(s) * Math.abs(s) ** p] as P })
const at = (ls: Line[], x: number, y: number, w: number, h: number): Line[] => ls.map((l) => l.map(([a, b]) => [x + a * w, y + b * h] as P))
const G = [L(0, 0, 1, 0, 1, 1)], N = [L(0, 0, 0, 1, 1, 1)], D = [L(1, 0, 0, 0, 0, 1, 1, 1)], R = [L(0, 0, 1, 0, 1, 0.5, 0, 0.5, 0, 1, 1, 1)], M = [L(0, 0, 1, 0, 1, 1, 0, 1, 0, 0)]
const B = [L(0, 0, 0, 1, 1, 1, 1, 0), L(0, 0.5, 1, 0.5)], S = [L(0.5, 0, 0.5, 0.45), L(0, 1, 0, 0.45, 1, 0.45, 1, 1)], J = [L(0, 0, 1, 0), L(0.5, 0, 0.5, 0.5), L(0, 1, 0, 0.5, 1, 0.5, 1, 1)]
const C = [L(0.5, -0.02, 0.5, 0.2), ...at(J, 0, 0.26, 1, 0.74)], K = [...G, L(0, 0.5, 1, 0.5)], T = [...D, L(0, 0.5, 1, 0.5)], PP = [L(0, 0, 1, 0), L(0, 1, 1, 1), L(0.28, 0, 0.28, 1), L(0.72, 0, 0.72, 1)]
const H = [L(0.3, -0.02, 0.7, -0.02), L(0, 0.24, 1, 0.24), ...at([ROUND], 0.08, 0.5, 0.84, 0.5)]
const two = (a: Line[], b: Line[]) => [...at(a, 0, 0, 0.42, 1), ...at(b, 0.58, 0, 0.42, 1)]
const CHO = [G, two(G, G), N, D, two(D, D), R, M, B, two(B, B), S, two(S, S), [ROUND], J, two(J, J), C, K, T, PP, H]
const JONG = [[], G, two(G, G), two(G, S), N, two(N, J), two(N, H), D, R, two(R, G), two(R, M), two(R, B), two(R, S), two(R, T), two(R, PP), two(R, H), M, B, two(B, S), S, two(S, S), [ROUND], J, C, K, T, PP, H]

// 홀소리 — [세로 기둥 꼴 | 없음, 가로 막대 꼴 | 없음]
const A = [L(0, 0, 0, 1), L(0, 0.5, 1, 0.5)], AE = [L(0, 0, 0, 1), L(1, 0, 1, 1), L(0, 0.5, 1, 0.5)], YA = [L(0, 0, 0, 1), L(0, 0.32, 1, 0.32), L(0, 0.68, 1, 0.68)], YAE = [L(0, 0, 0, 1), L(1, 0, 1, 1), L(0, 0.32, 1, 0.32), L(0, 0.68, 1, 0.68)]
const EO = [L(1, 0, 1, 1), L(0, 0.5, 1, 0.5)], E = [L(0.55, 0, 0.55, 1), L(1, 0, 1, 1), L(0, 0.5, 0.55, 0.5)], YEO = [L(1, 0, 1, 1), L(0, 0.32, 1, 0.32), L(0, 0.68, 1, 0.68)], YE = [L(0.55, 0, 0.55, 1), L(1, 0, 1, 1), L(0, 0.32, 0.55, 0.32), L(0, 0.68, 0.55, 0.68)]
const I = [L(1, 0, 1, 1)], O = [L(0.5, 0, 0.5, 1), L(0, 1, 1, 1)], YO = [L(0.3, 0, 0.3, 1), L(0.7, 0, 0.7, 1), L(0, 1, 1, 1)], U = [L(0, 0, 1, 0), L(0.5, 0, 0.5, 1)], YU = [L(0, 0, 1, 0), L(0.3, 0, 0.3, 1), L(0.7, 0, 0.7, 1)], EU = [L(0, 0.5, 1, 0.5)]
const JUNG: [Line[] | null, Line[] | null][] = [[A, null], [AE, null], [YA, null], [YAE, null], [EO, null], [E, null], [YEO, null], [YE, null], [null, O], [A, O], [AE, O], [I, O], [null, YO], [null, U], [EO, U], [E, U], [I, U], [null, YU], [null, EU], [I, EU], [I, null]]

/** 글자 하나의 선 — (x, y) 에서 w × h 칸 */
function glyph(ch: string, x: number, y: number, w: number, h: number): Line[] {
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return []
  const cho = CHO[Math.floor(code / 588)], [tall, flat] = JUNG[Math.floor((code % 588) / 28)], jong = JONG[code % 28]
  const GAP = 2.9, jh = jong.length ? Math.max(h * 0.3, jong === R || jong.length > 2 ? 4.8 : 3) : 0, top = jong.length ? h - jh - GAP : h
  const out: Line[] = [], left = tall ? w * 0.56 : w, post = tall ? Math.max(2.6, w * 0.16) : 0
  // 가로 홀소리가 밑에 붙으면 그만큼 닿소리를 줄인다
  const fh = !flat ? 0 : flat === EU ? 0.01 : Math.max(2.4, top * 0.26), ch0 = top - (flat ? fh + GAP * (flat === O || flat === YO ? 0.72 : 1) : 0)
  out.push(...at(cho, x, y, left, ch0))
  if (flat) out.push(...at(flat, x, y + top - fh, left, fh))
  if (tall) out.push(...at(tall, x + left + post, y, w - left - post, top))
  if (jong.length) out.push(...at(jong, x, y + h - jh, w, jh))
  return out
}

export interface SealArt { d: string; w: number; h: number }
const path = (ls: Line[]) => ls.map((l) => 'M' + l.map(([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`).join('L')).join('')

/** 도장 안의 글자 — 오른쪽 줄부터 아래로. 줄마다 글자 수가 달라도 칸을 꽉 채운다 */
export function sealStamp(text: string): SealArt {
  const cs = [...text.replace(/[^가-힣]/g, '')], n = cs.length, cols = n <= 2 ? 1 : n <= 6 ? 2 : 3, most = Math.ceil(n / cols)
  const gapX = 4, gapY = 3.8, cw = cols === 1 ? 22 : 15, w = cols * cw + gapX * (cols - 1), h = most * 20 + gapY * (most - 1), lines: Line[] = []
  let i = 0
  for (let c = 0; c < cols; c++) {
    const rows = Math.ceil((n - i) / (cols - c)), ch = (h - gapY * (rows - 1)) / rows
    for (let r = 0; r < rows; r++) lines.push(...glyph(cs[i++], w - cw - c * (cw + gapX), r * (ch + gapY), cw, ch))
  }
  return { d: path(lines), w, h }
}
/** 제목 — 손으로 다듬은 세 글자 */
export const SEAL_TITLE = [
  'M3.1 0H3.1Q6.2 0 6.2 3.1V3.5Q6.2 6.6 3.1 6.6H3.1Q0 6.6 0 3.5V3.1Q0 0 3.1 0Z M8.4 3H12 M12 -.6V7.6 M-.6 10H12V12H0V14H12V16H0V18H12.6',
  'M-.6 0H12V4 M-.6 6H12.6 M6 6V8.6 M-.6 10H12V12H0V14H12V16H0V18H12.6',
  'M-.6 0H6V7.6 M9.4 -.6V7.6 M9.4 3.6H12.6 M0 9.4V18H5V9.4 M0 13.6H5 M9.8 9.4V13.4 M7.4 18.6V13.4H12.2V18.6',
]
/** 훈민정음체 제목 — 짧은 획이 둥근 점 */
export const HAE_TITLE: { d: string; ring?: [number, number, number]; dot: [number, number] }[] = [
  { ring: [3.4, 3.5, 2.5], d: 'M11.2 -1V7.9M.1 10H11V12.8H1V15.7H12', dot: [8.55, 3.5] },
  { d: 'M.1 .1H11V4.4M-.8 6H12.8M.1 10.6H11V13.1H1V15.7H12', dot: [6, 8.28] },
  { d: 'M.1 .1H6V7.6M9.2 -1V8M.9 9.3V15.7H4.9V9.3M.9 12.5H4.9M10.1 9.1L7.5 16.7M10.1 9.1L12.7 16.7', dot: [11.8, 3.5] },
]
