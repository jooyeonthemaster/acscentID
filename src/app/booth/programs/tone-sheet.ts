// TONE! 인화물 두 가지(4×6 세로 1200×1800, 300dpi) — 손님 한 명을 위한 뷰티 매거진(2026-12-24 사용자 「출력물 디자인 전체적으로 크게 손볼 필요」 · 같은 날 「저거 두개만 선택 가능하게」).
//   card   「진단 카드」 — 색 천 여덟 줄 옆에 사진, 아래에 유형 이름과 메이크업 · 헤어 · 패션 · 액세서리 표
//   poster 「컬러 포스터」 — 표지: 베스트 컬러 한 면에 큰 유형 이름, 그 앞에 선 손님
// 종이는 손님 색 가운데 가장 옅은 색, 글자는 대표 색을 아주 어둡게 한 색 — 유형마다 종이까지 다르다(새까만 색은 겨울 두 유형만).
// 여백 · QR 자리는 ANSAN 실물 시험 값(strip-print.ts 머리말 — 드라이버가 원판을 3~4% 키워 위아래 6~7mm · 좌우 4mm 가 잘린다).

import { personalColorType } from '@/lib/kiosk/color-types'
import { TONE_TYPES, type ToneStory } from '@/lib/booth/programs/tone'
import { TONE_CARD } from '@/lib/booth/programs/tone-event'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'
import type { PersonalColorTypeId } from '@/types/analysis'
import { today } from './print-designs'
import { box, brand, CAP, contrast, FOOT, fit, H, hexOf, italic, line, M, measure, mix, pickKorean, rgb, roman, serif, serifBold, small, TIGHT, W, wrap, type Ctx } from './sheet-kit'
import { qrKeepLabel, type StripQr } from './strip-print'

export interface SheetInput {
  typeId: PersonalColorTypeId
  story: ToneStory
  /** 이 색 종이 앞에 선 사진(3:4). 못 오렸으면 찍은 사진 그대로 */
  on: (hex: string) => HTMLCanvasElement
  /** 같은 자리 · 같은 크기의 사람만(투명 배경) — 큰 글자를 머리 뒤에 놓을 때. 못 오렸으면 null */
  person: HTMLCanvasElement | null
  /** 받기 QR — 미리보기는 null(자리를 비워 두지 않는다) */
  qr: StripQr | null
}

// ───────── colour ─────────
/** 종이와 거의 같은 색 — 이런 천에는 가는 테두리를 둔다. 밝기가 아니라 색으로 본다(크림 종이 위의 버터 노랑은 잘 보인다) */
const faint = (hex: string, paper: string) => { const q = rgb(paper); return Math.hypot(...rgb(hex).map((v, i) => v - q[i])) < 28 }
/** 같은 색상을 다른 깊이로 — 명도 l, 채도는 lo~hi 사이 */
function tint(hex: string, l: number, lo: number, hi: number): string {
  const [r, g, b] = rgb(hex).map((v) => v / 255), top = Math.max(r, g, b), low = Math.min(r, g, b), d = top - low, mid = (top + low) / 2
  const h = !d ? 0 : top === r ? ((g - b) / d + 6) % 6 : top === g ? (b - r) / d + 2 : (r - g) / d + 4
  const s = Math.max(lo, Math.min(hi, d ? d / (1 - Math.abs(2 * mid - 1)) : 0)), c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h % 2) - 1)), m = l - c / 2
  return hexOf([[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6].map((v) => (v + m) * 255))
}
/** 톤온톤 — hex 의 색상 그대로, ground 위에서 이 대비가 나올 만큼만 어둡게 */
function shade(hex: string, ground: string, ratio: number): string {
  let l = 0.5
  while (l > 0.06 && contrast(tint(hex, l, 0.42, 0.72), ground) < ratio) l -= 0.005
  return tint(hex, l, 0.42, 0.72)
}
/** 단색 위 글자색 — 늘 4.5:1 이상 */
const inkOn = (hex: string, ink: string) => (contrast('#ffffff', hex) >= 4.5 ? '#ffffff' : contrast(ink, hex) >= 4.5 ? ink : '#0c0c0d')

/**
 * 여덟 유형의 색 쓰임 — 숫자는 모두 best 안의 자리.
 * paper: 종이(가장 옅은 색 — 가을 딥은 없어서 머스터드를 아주 옅게) · poster, card: 사진의 벽(두 인화물의 색이 서로 다르다)
 * name: 종이 위 유형 이름 · cover: 포스터 벽 위 유형 이름, null 이면 종이색의 밝은 글자
 */
interface Style { paper: number | null; poster: number; card: number; name: string; cover: string | null }
const STYLE: Record<PersonalColorTypeId, Style> = {
  'spring-light': { paper: 6, poster: 1, card: 5, name: '#b63a30', cover: '#8f231f' },
  'spring-bright': { paper: 6, poster: 0, card: 4, name: '#ba2e0e', cover: '#102c60' },
  'summer-light': { paper: 4, poster: 0, card: 2, name: '#921a4c', cover: '#921a4c' },
  'summer-mute': { paper: 7, poster: 1, card: 0, name: '#2a627f', cover: '#1f3d4c' },
  'autumn-mute': { paper: 7, poster: 0, card: 3, name: '#7d522a', cover: '#432e1b' },
  'autumn-deep': { paper: null, poster: 2, card: 6, name: '#b7410e', cover: null },
  'winter-bright': { paper: 3, poster: 0, card: 1, name: '#e4007c', cover: null },
  'winter-deep': { paper: 6, poster: 5, card: 7, name: '#0b1f4b', cover: null },
}
function look(id: PersonalColorTypeId) {
  const t = TONE_TYPES[id], c = personalColorType(id), st = STYLE[id]
  const paper = st.paper === null ? mix(c.best[5], '#ffffff', 0.86) : mix(c.best[st.paper], '#ffffff', 0.3)
  const ink = c.best.includes('#111111') ? '#111111' : tint(c.best[t.four[0]], 0.125, 0, 0.46), [season, tone] = t.en.split(' ')
  return { ...st, id, t, warm: c.undertone === 'warm', best: c.best, avoid: c.avoid, paper, ink, soft: mix(ink, paper, 0.28), rule: mix(ink, paper, 0.7), season, tone, posterWall: c.best[st.poster], cardWall: c.best[st.card] }
}
type Look = ReturnType<typeof look>

// ───────── type ─────────
/** 한글 세로쓰기(한 글자씩). 높이를 돌려준다 */
function upright(ctx: Ctx, value: string, cx: number, y: number, px: number, font: string, color: string, { step = 1.08, space = 0.5, draw = true, fat = 0 } = {}): number {
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = fat; ctx.lineJoin = 'round'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  let at = y
  for (const ch of value) {
    if (ch === ' ') { at += px * space; continue }
    if (draw) {
      if (/[.,]/.test(ch)) ctx.fillText(ch, cx + px * 0.36, at + px * 0.3)
      else if (/[-~()[\]<>:…–—]/.test(ch)) { ctx.save(); ctx.translate(cx, at + px * 0.5); ctx.rotate(Math.PI / 2); ctx.textBaseline = 'middle'; ctx.fillText(ch, 0, 0); ctx.restore() }
      else { ctx.fillText(ch, cx, at + px * 0.88); if (fat) ctx.strokeText(ch, cx, at + px * 0.88) }
    }
    at += px * step
  }
  ctx.restore()
  return at - y - px * (step - 1)
}

// ───────── shapes ─────────
/** 천 한 장 — 아래 끝은 핑킹가위로 자른 톱니. 종이색과 같으면 안쪽에 그 색의 가는 테두리 */
function cloth(ctx: Ctx, L: Look, hex: string, x: number, y: number, w: number, h: number, tooth = 12) {
  const n = Math.max(2, Math.round(w / tooth)), t = w / n, d = t * 0.55
  const cut = () => { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + h - d); for (let k = 0; k < n; k++) { ctx.lineTo(x + (k + 0.5) * t, y + h); ctx.lineTo(x + (k + 1) * t, y + h - d) } ctx.lineTo(x + w, y) }
  ctx.save(); ctx.fillStyle = hex; cut(); ctx.closePath(); ctx.fill()
  if (faint(hex, L.paper)) { ctx.clip(); ctx.strokeStyle = mix(hex, L.ink, 0.2); ctx.lineWidth = 4; ctx.lineJoin = 'miter'; ctx.stroke() }
  ctx.restore()
}
/** 위 가장자리에서 나란히 드리운 여덟 줄 */
const strips = (ctx: Ctx, L: Look, x: number, w: number, h: number) => L.best.forEach((hex, i) => cloth(ctx, L, hex, x + i * w, -20, w, h + 20))
/** 색 견본 묶음 — 천이 겹쳐 있고 저마다 다음 천의 머리를 덮는다. h 는 전체 높이. i 번째 천이 드러난 부분의 가운데를 돌려준다 */
function book(ctx: Ctx, L: Look, colors: string[], x: number, y: number, w: number, h: number) {
  // 첫 천은 곧은 윗변이 보여서 조금 짧게 — 모두 같은 높이로 보인다
  const lap = 7, up = 4, row = (h - lap + up) / colors.length, head = (i: number) => (i ? y + i * row - up : y)
  for (let i = colors.length - 1; i >= 0; i--) cloth(ctx, L, colors[i], x, head(i), w, head(i + 1) + lap - head(i))
  return (i: number) => (head(i) + (i ? lap : 0) + head(i + 1)) / 2
}

// ───────── photo ─────────
const sheet = (w: number, h: number, read = false) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', read ? { willReadFrequently: true } : undefined)!; g.imageSmoothingQuality = 'high'; return g }
/** 완성된 사진 → 그 안의 사람만(투명 배경). 오리지 못한 사진은 없다 */
const people = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
/** 사진 — 빛이 든 이 색 종이 앞 */
function studio(s: SheetInput, hex: string): HTMLCanvasElement {
  const pic = s.on(hex)
  if (s.person) people.set(pic, s.person)
  return pic
}
/** 머리카락이 이미 사진 위로 잘렸나 */
const cutOff = (crown: number) => crown < 0.012
/**
 * 머리 꼭대기 · 머리(여럿이면 모두)의 가운데와 너비(사진 크기의 비율), 그리고 뒤 벽의 색. 사람 층에서 읽으니 머리색과 벽색이 비슷해도 상관없다.
 * 오리지 못한 사진은 층이 없다 — 점마다 옆쪽 벽과 견준다. 애매하면 더 높게 답한다(위 여백이 늘어날 뿐이다)
 */
function headOf(pic: HTMLCanvasElement) {
  const w = 96, h = 128, read = (p: HTMLCanvasElement) => { const g = sheet(w, h, true); g.drawImage(p, 0, 0, w, h); return g.getImageData(0, 0, w, h).data }
  const d = read(pic), who = people.get(pic), a = who && read(who)
  const wall = hexOf([0, 1, 2].map((q) => Array.from({ length: w }, (_, x) => d[x * 4 + q]).sort((m, n) => m - n)[w >> 1]))
  const body = (x: number, y: number) => {
    const k = (y * w + x) * 4
    if (a) return a[k + 3] > 110
    const r = (x < w / 2 ? 0 : w - 1) * 4
    return Math.abs(d[k] - d[r]) + Math.abs(d[k + 1] - d[r + 1]) + Math.abs(d[k + 2] - d[r + 2]) > 72
  }
  let top = -1
  for (let y = 0; y < h * (a ? 0.7 : 0.34) && top < 0; y++) { let m = 0; for (let x = 12; x < w - 12; x++) if (body(x, y)) m++; if (m > 5) top = y }
  if (top < 0) return { crown: 0.08, mid: 0.5, wide: 0.6, wall }
  const span = (to: number) => { let n = 0, sum = 0, l = w, r = 0; for (let y = top; y < to; y++) for (let x = 0; x < w; x++) if (body(x, y)) { n++; sum += x + 0.5; l = Math.min(l, x); r = Math.max(r, x + 1) } return { mid: sum / n / w, l: l / w, r: r / w } }
  const head = span(Math.min(h, top + h * 0.3)), wide = head.r - head.l
  // 머리가 여럿이면 양끝 머리의 가운데
  return { crown: top / h, mid: wide > 0.72 ? (head.l + head.r) / 2 : Math.max(0.4, Math.min(0.6, head.mid)), wide, wall }
}
/** 스튜디오 벽의 고운 종이 결(검고 흰 점, 255 중 0~7). even 은 점들이 바꾸는 평균 밝기를 되돌린다 */
let grain: HTMLCanvasElement | null = null
function grainTile() {
  if (grain) return grain
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!, im = g.createImageData(256, 256)
  let n = 11
  for (let i = 0; i < 65536; i++) { n = (n * 1103515245 + 12345) & 0x7fffffff; im.data.fill((n >> 16) & 1 ? 255 : 0, i * 4, i * 4 + 3); im.data[i * 4 + 3] = (n >> 8) & 7 }
  g.putImageData(im, 0, 0)
  return (grain = c)
}
const even = (v: number) => v + 0.0137 * (v - 127.5)
/** 사진의 맨 가장자리 1% 는 칸 밖에 둔다 — 거기 걸린 소매 솔기가 인쇄 흠처럼 보인다 */
const EDGE = 0.01
const across = (pic: HTMLCanvasElement, w: number) => w / (pic.width * (1 - 2 * EDGE))
/** 이보다 더 키우면 인화에서 흐려 보인다 */
const LIMIT = 1.5
interface PhotoOpt { top: number; stand?: number; wall?: string; shift?: number }
/**
 * 칸 안의 사진 — 스튜디오 인물 사진처럼 머리에 맞춘다: 머리 꼭대기가 칸 위에서 top px 아래, 머리는 가운데.
 * 사진 위쪽 여백이 모자라면 그 사진의 배경을 빛까지 이어 그리고, wall 이 있으면 그 단색으로 풀린다.
 * stand: 정해 준 배율로(칸보다 좁아지지 않게) — 사진이 칸 바닥에 선다.
 * shift: 드라이버가 자른 뒤의 가운데에 맞춘다. 사진 전체가 놓인 자리를 돌려준다
 */
function photo(ctx: Ctx, pic: HTMLCanvasElement, x: number, y: number, w: number, h: number, { top, stand, wall, shift = 0 }: PhotoOpt) {
  const { crown, mid, wide, wall: own } = headOf(pic)
  // 이미 잘린 머리카락은 칸이 자른 것처럼 — 위 여백을 두지 않는다
  const shut = cutOff(crown), base = stand !== undefined
  // 머리가 허락하는 만큼 크게 — 칸보다 좁지 않게, 머리카락이 옆에서 잘리지 않게
  const k = Math.max(across(pic, w), stand ?? Math.max(shut ? h / pic.height : 0, Math.min(LIMIT, w / (pic.width * Math.min(1, wide * 1.14)), (h - top) / (pic.height * (1 - crown))))), pw = pic.width * k, ph = pic.height * k
  // 턱은 사진의 42% 선 아래로, 꼭대기가 그 위에 있는 만큼 내려가 있다 — 턱과 옷깃이 칸 안에 남는다
  const oy = Math.max(h - ph, base ? h - ph : shut ? 0 : Math.min(top - crown * ph, h - (0.9 - crown) * ph)), ox = Math.max(w - pw * (1 - EDGE), Math.min(-pw * EDGE, w / 2 + shift - mid * pw)), head = Math.max(0, Math.round(oy))
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pic, x + ox, y + (head || oy), pw, ph)
  if (head > 0) {
    // 사진의 첫 줄들이 벽의 색과 빛이 지는 방향을 알려 준다. 가장자리에 닿은 머리카락은 뺀다
    const N = 48, R = 24, run = Math.min(head, 420), c = document.createElement('canvas'); c.width = N; c.height = R + 1
    const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'
    g.drawImage(pic, -ox / k, 0, w / k, 6, 0, 0, N, 1); g.drawImage(pic, -ox / k, 30, w / k, 12, 0, 1, N, 1)
    const im = g.getImageData(0, 0, N, R + 1), d = im.data, med = rgb(own), flat = wall ? rgb(wall) : null, Q = [0, 1, 2], cell = (i: number, r: number) => Q.map((q) => d[(r * N + i) * 4 + q]), off = (a: number[], b: number[]) => Q.reduce((n, q) => n + Math.abs(a[q] - b[q]), 0)
    const soft = (v: number[][], r: number) => v.map((_, i) => { const part = v.slice(Math.max(0, i - r), i + r + 1); return Q.map((q) => part.reduce((n, o) => n + o[q], 0) / part.length) })
    const raw = Array.from({ length: N }, (_, i) => [cell(i, 0), cell(i, 1)]), row = soft(raw.map(([a]) => (off(a, med) > 60 ? med : a)), 3)
    const fall = soft(raw.map(([a, b]) => (off(a, med) > 60 || off(a, b) > 30 ? [0, 0, 0] : Q.map((q) => Math.max(-16, Math.min(16, ((a[q] - b[q]) * run) / (33 * k)))))), 6)
    // 사진에서 위로 꺾임 없이 이어지다가 단색으로
    for (let r = 0; r <= R; r++) { const t = Math.max(0, 1 - r / (R - 1)), e = t * t * (3 - 2 * t), v = t * (1 - t) * (1 - t); for (let i = 0; i < N; i++) { for (const q of Q) d[(r * N + i) * 4 + q] = even(row[i][q] * (1 - e) + fall[i][q] * v + (flat ? flat[q] : row[i][q] + fall[i][q] * 0.25) * e); d[(r * N + i) * 4 + 3] = 255 } }
    g.putImageData(im, 0, 0)
    ctx.drawImage(c, 0, 0, N, 1, x, y, w, head - run + 1); ctx.drawImage(c, 0, 0, N, R, x, y + head - run, w, run)
    const dots = ctx.createPattern(grainTile(), 'repeat')!; dots.setTransform(new DOMMatrix().scale(k)); ctx.fillStyle = dots; ctx.fillRect(x, y, w, head)
  }
  ctx.restore()
  return [x + ox, y + (head || oy), pw, ph] as const
}

// ───────── 1. card ─────────
function card(ctx: Ctx, s: SheetInput, L: Look) {
  box(ctx, 0, 0, W, H, L.paper)
  const w = W - M * 2, xt = M + 204, R = W - M, xq = R - PRINT_QR_BOX, top = FOOT - PRINT_QR_BOX
  const body = serif(28), bt = 28 * TIGHT, label = serifBold(28), bl = 42
  const rows = ([['메이크업', s.story.makeup], ['헤어', s.story.hair], ['패션', s.story.fashion], ['액세서리', s.story.accessory]] as const).map(([k, v]) => ({ k, lines: wrap(ctx, v, body, R - xt, bt) }))
  const rowH = (n: number) => 64 + (n - 1) * bl
  const sf = serif(30), st = 30 * TIGHT, sum = wrap(ctx, s.story.summary, sf, w, st), sl = 47
  // 아래에서부터 잰다 — 글이 길면 사진이 짧아진다
  const table = top - rows.reduce((a, r) => a + rowH(r.lines.length), 0)
  const sumY = table - 42 - (sum.length - 1) * sl, ko = sumY - 68
  // 제목은 여백에서 여백까지 — 포스터처럼 정체와 이탤릭
  const ends = (q: number) => [measure(ctx, L.season, roman(q), q * TIGHT), measure(ctx, L.tone, italic(q), q * TIGHT)]
  let px = 220
  while (ends(px)[0].w + ends(px)[1].w + px * 0.21 > w) px -= 1
  const down = Math.max(px * 0.13, ...ends(px).map((e) => e.down)), head = Math.round(ko - 50 - 22 - down), A = Math.round(head - px * CAP - 60)
  // 사진과 천 — 보통 길이의 글이면 천 하나가 51px 라 다섯째 천이 표의 글 첫머리 위에 선다
  const sw = Math.floor((W - Math.min(696, (A / 0.87) * 0.75) - 24 - M) / 8), xp = M + sw * 8 + 24
  photo(ctx, studio(s, L.cardWall), xp, 0, W - xp, A, { top: 112, shift: -10 })
  strips(ctx, L, M, sw, A)
  L.best.forEach((hex, i) => {
    const h = upright(ctx, L.t.bestNames[i], 0, 0, 32, serifBold(32), '#000', { draw: false })
    upright(ctx, L.t.bestNames[i], M + (i + 0.5) * sw, A - 36 - h, 32, serifBold(32), inkOn(hex, L.ink))
  })
  // 제목
  line(ctx, L.season, M, head, roman(px), L.name, { track: px * TIGHT })
  line(ctx, L.tone, R, head, italic(px), L.name, { track: px * TIGHT, align: 'right' })
  const kw = line(ctx, L.t.ko, M, ko, serifBold(56), L.name).w
  const kind = `${L.warm ? '웜톤' : '쿨톤'} · ${TONE_CARD[L.id].chips[1].split(' ').pop()}`, kindW = line(ctx, kind, R, ko, small, L.soft, { align: 'right' }).w
  const tp = fit(ctx, s.story.title, serif, w - kw - 28 - kindW - 32, 36, TIGHT)
  line(ctx, s.story.title, M + kw + 28, ko, serif(tp), L.ink, { track: tp * TIGHT, fat: 0.6 })
  sum.forEach((l, i) => line(ctx, l, M, sumY + i * sl, sf, L.ink, { track: st, fat: 0.6 }))
  // 표
  let y = table
  rows.forEach((r, n) => {
    box(ctx, M, y, w, 2, n ? L.rule : L.ink)
    line(ctx, r.k, M, y + 43, label, L.ink, { track: bt })
    r.lines.forEach((l, i) => line(ctx, l, xt, y + 43 + i * bl, body, L.ink, { track: bt, fat: 0.6 }))
    y += rowH(r.lines.length)
  })
  // 피하면 좋은 색
  const xe = s.qr ? xq - 24 : R
  box(ctx, M, top, xe - M, 2, L.rule)
  line(ctx, '피하면 좋은 색', M, top + 43, label, L.ink, { track: bt })
  let ax = xt
  L.avoid.forEach((hex, i) => {
    box(ctx, ax, top + 18, 32, 32, hex)
    if (faint(hex, L.paper)) { ctx.strokeStyle = L.rule; ctx.lineWidth = 2; ctx.strokeRect(ax + 1, top + 19, 30, 30) }
    ax += 32 + 10 + line(ctx, L.t.avoidNames[i], ax + 42, top + 43, small, L.ink).w + 26
  })
  brand(ctx, 'TONE!', M, FOOT, 40, L.name)
  if (s.qr) {
    line(ctx, today(), xt, FOOT, small, L.soft)
    line(ctx, `휴대폰으로 받기 · ${qrKeepLabel(s.qr)} 보관`, xe, FOOT, small, L.soft, { align: 'right' })
    drawPrintQr(ctx, s.qr, xq, top, { ink: '#111111' })
  } else line(ctx, today(), R, FOOT, small, L.soft, { align: 'right' })
}

// ───────── 2. poster ─────────
/** 유형 이름을 한 덩어리로 — 두 낱말의 너비가 똑같다(정체 위에 이탤릭). 높이는 마지막 기준선에서 잰다 */
function lockup(ctx: Ctx, L: Look, w: number) {
  const per = (t: string, f: (px: number) => string) => measure(ctx, t, f(200), 200 * TIGHT).w / 200
  const p1 = w / per(L.season, roman), p2 = w / per(L.tone, italic)
  const a = measure(ctx, L.season, roman(p1), p1 * TIGHT), b = measure(ctx, L.tone, italic(p2), p2 * TIGHT), cap1 = p1 * CAP, cap2 = p2 * CAP
  // p · g 의 꼬리는 둘째 낱말 글자 사이로 내려온다 — 나머지는 서로 떨어져 있다
  const step = Math.max(a.down + 12 + cap2, 24 + b.up)
  return { p1, p2, cap1, cap2, step, height: cap1 + step, down: b.down }
}
/** 벽의 빛과 그림자를 작은 회색 그림으로(흰색 = 본래 색). 손님이 선 자리는 둘레 벽에서 이어 채운다 */
function shadeOf(ctx: Ctx, who: HTMLCanvasElement, x: number, w: number, wall: string, [px, py, pw, ph]: readonly number[]): HTMLCanvasElement {
  const q = 8, mw = Math.round(w / q), mh = H / q, grey = (c: ArrayLike<number>, k = 0) => c[k] * 0.3 + c[k + 1] * 0.59 + c[k + 2] * 0.11
  const m = sheet(mw, mh, true), body = sheet(mw, mh, true); m.drawImage(ctx.canvas, x, 0, w, H, 0, 0, mw, mh); body.drawImage(who, (px - x) / q, py / q, pw / q, ph / q)
  const im = m.getImageData(0, 0, mw, mh), d = im.data, a = body.getImageData(0, 0, mw, mh).data, lit = Array.from({ length: mw * mh }, (_, i) => (a[i * 4 + 3] > 5 ? -1 : Math.min(1, grey(d, i * 4) / grey(rgb(wall)))))
  for (let y = 0; y < mh; y++) for (let u = 0; u < mw; u++) {
    let n = 0, sum = 0
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const X = u + dx, Y = y + dy, v = 1 / (1 + dx * dx + dy * dy); if (X >= 0 && Y >= 0 && X < mw && Y < mh && lit[Y * mw + X] >= 0) { n += v; sum += v * lit[Y * mw + X] } }
    d.fill(n ? (255 * sum) / n : 255, (y * mw + u) * 4, (y * mw + u) * 4 + 3)
  }
  m.putImageData(im, 0, 0)
  return m.canvas
}
function poster(ctx: Ctx, s: SheetInput, L: Look) {
  const spine = 264, fw = W - spine, x0 = spine + 40, R = W - M, capTop = 108
  box(ctx, 0, 0, W, H, L.paper)
  const pic = studio(s, L.posterWall), cutout = people.has(pic), seen = headOf(pic), wall = cutout ? L.posterWall : seen.wall
  // 손님이 이름 앞에 선다. 오리지 못한 사진은 층이 없으니 이름이 머리 위에. 머리카락이 잘린 사진은 이름을 종이에 놓고 사진을 그 아래에서 시작한다
  const shut = cutOff(seen.crown), who = shut ? undefined : people.get(pic)
  let t = lockup(ctx, L, R - x0), b2: number, at: readonly [number, number, number, number]
  if (who) {
    // 머리 크기 — 머리카락이 칸의 58% 까지, 꼭대기는 이름이 들어갈 만큼 아래. 이름은 꼭대기를 따라가고, 머리가 마지막 대문자의 5분의 1 을 가린다
    const over = 0.2, share = 0.58
    const k = Math.max(across(pic, fw), Math.min((share * fw) / (seen.wide * pic.width), (H - capTop - t.height + t.cap2 * over) / (pic.height * (1 - seen.crown)), LIMIT))
    const crown = H - pic.height * k * (1 - seen.crown)
    while (crown + t.cap2 * over - t.height < capTop) t = lockup(ctx, L, (R - x0) * ((t.p1 - 1) / (lockup(ctx, L, R - x0).p1)))
    b2 = Math.round(crown + t.cap2 * over)
    // 둘이 섰거나 아이면 사진 아래쪽에 선다 — 이름은 표지 위쪽, 머리에 닿지 않게
    if (b2 - t.height > 420) b2 = Math.round(Math.min(300 + t.height, crown - t.down - 44))
    at = photo(ctx, pic, spine, 0, fw, H, { top: 0, stand: k, wall })
  } else {
    b2 = Math.round(capTop + t.height)
    const y0 = shut ? b2 + Math.round(t.down) + 64 : 0
    at = photo(ctx, pic, spine, y0, fw, H - y0, { top: b2 + t.down + 44, wall: cutout ? wall : undefined })
  }
  const b1 = Math.round(b2 - t.step), [px, py, pw, ph] = at
  // 글자는 종이색, 벽이 옅으면 그 유형의 어두운 색
  const pale = shut ? null : [L.paper, '#ffffff'].find((c) => contrast(c, wall) >= 4.5) ?? (contrast('#ffffff', wall) >= 3.9 ? '#ffffff' : null)
  const dark = L.cover ?? L.name, ink = pale ?? (shut ? L.name : contrast(dark, wall) >= 4.5 ? dark : shade(dark, wall, 4.8))
  const name = sheet(W, H)
  line(name, L.season, x0, b1, roman(t.p1), ink, { track: t.p1 * TIGHT })
  line(name, L.tone, x0, b2, italic(t.p2), ink, { track: t.p2 * TIGHT })
  if (pale) {
    // 사진의 빛이 밝은 글자의 대비를 빼앗지 않게 — 벽은 손님 색 그대로 두고 그림자만 남긴다
    let d = 0
    while (contrast(pale, mix(wall, '#000000', d)) < 4.5 && d < 0.14) d += 0.01
    if (who) {
      const g = sheet(W, H); box(g, spine, 0, fw, H, mix(wall, '#000000', d)); g.globalCompositeOperation = 'destination-out'; g.drawImage(who, px, py, pw, ph)
      ctx.save(); ctx.globalCompositeOperation = 'darken'; ctx.drawImage(g.canvas, 0, 0); ctx.restore()
    } else if (d) {
      // 사람 층이 없으면 — 위에서 부드러운 그늘(스튜디오 깃발 그림자처럼). 눈 높이 전에 사라진다
      const from = b2 + t.down, g = ctx.createLinearGradient(0, from - 60, 0, from + 320)
      for (let i = 0; i <= 8; i++) { const e = i / 8, v = Math.round(255 * (1 - d * (1 - e * e * (3 - 2 * e)))); g.addColorStop(e, `rgb(${v},${v},${v})`) }
      ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = g; ctx.fillRect(spine, 0, fw, H); ctx.restore()
    }
  }
  if (who) {
    // 글자는 벽 위에 있다 — 벽의 빛과 그림자를 그대로 받아 어디서나 대비가 같고, 머리카락 가까이는 옅은 그늘이 진다
    const cast = sheet(W, H); cast.drawImage(shadeOf(ctx, who, spine, fw, wall, at), spine, 0, fw, H); cast.globalCompositeOperation = 'multiply'; box(cast, spine, 0, fw, H, ink)
    name.globalCompositeOperation = 'source-in'; name.drawImage(cast.canvas, 0, 0)
    const g = sheet(who.width >> 1, who.height >> 1); g.drawImage(who, 0, 0, who.width >> 1, who.height >> 1); g.globalCompositeOperation = 'source-in'; g.fillStyle = mix(wall, '#000000', 0.75); g.fillRect(0, 0, who.width, who.height)
    name.globalCompositeOperation = 'source-atop'; name.globalAlpha = 0.16; name.filter = `blur(${Math.round(pw * 0.02)}px)`; name.drawImage(g.canvas, px + pw * 0.012, py + pw * 0.006, pw, ph)
    // 반투명한 머리카락은 글자가 비치고 잔머리는 글자의 얼룩처럼 보인다 — 이름 둘레의 머리카락은 있거나 없거나 둘 중 하나로. 그 모양으로 글자를 도려내고 머리카락을 위에 얹는다.
    // 글자 아래쪽 끝에서 사진의 머리카락으로 이어진다
    const hair = sheet(W, H, true), y0 = Math.max(0, Math.floor(b1)), h = Math.min(H, Math.ceil(b2 + t.down) + 2) - y0; hair.drawImage(who, px, py, pw, ph)
    const im = hair.getImageData(spine, y0, fw, h), d = im.data
    for (let i = 3; i < d.length; i += 4) { const e = Math.max(0, Math.min(1, (d[i] - 40) / 80)); d[i] = 255 * e * e * (3 - 2 * e) }
    hair.putImageData(im, spine, y0)
    const put = () => name.drawImage(hair.canvas, spine, y0, fw, h, spine, y0, fw, h)
    name.globalAlpha = 1; name.filter = 'none'; name.globalCompositeOperation = 'destination-out'; put()
    const f = hair.createLinearGradient(0, y0 + h - 70, 0, y0 + h); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, '#000')
    hair.globalCompositeOperation = 'destination-out'; hair.fillStyle = f; hair.fillRect(spine, y0 + h - 70, fw, H)
    name.globalCompositeOperation = 'source-over'; put()
  }
  ctx.drawImage(name.canvas, 0, 0)
  // 책등 — 한 장에 강조색 하나(글자색 또는 벽색)
  const accent = !pale && !shut ? ink : !cutout || shut ? L.name : contrast(wall, L.paper) >= 4.5 ? wall : L.name
  brand(ctx, 'TONE!', M, capTop + 32, 44, accent)
  line(ctx, today(), M, capTop + 72, small, L.soft)
  // 색 견본 — 윗변은 늘 같은 높이. QR 이 없으면 마지막 줄까지 길어진다
  const bookY = 1170
  book(ctx, L, L.best, M, bookY, 144, s.qr ? 294 : FOOT - bookY)
  if (s.qr) {
    const y = FOOT - PRINT_QR_BOX
    drawPrintQr(ctx, s.qr, M, y, { ink: '#111111' })
    // 아주 조금 좁게 — 긴 줄이 QR · 천과 같은 너비로 끝난다
    const get = '휴대폰으로 받기', track = Math.min(0, (PRINT_QR_BOX - measure(ctx, get, small).w) / (get.length - 1))
    line(ctx, `${qrKeepLabel(s.qr)} 보관`, M, y - 20, small, L.soft, { track }); line(ctx, get, M, y - 54, small, L.ink, { track })
  }
  // 이름과 한 줄 제목은 세로로, 사이에 가는 선. 머리는 큰 글자의 둘째 줄 높이에(제목이 길면 첫째 줄)
  const tall = upright(ctx, s.story.title, 0, 0, 42, serif(42), '#000', { draw: false }), room = (y: number) => bookY - 56 - y
  const low = Math.round(b2 - t.cap2), y = room(low) >= tall * 0.95 ? low : Math.max(236, Math.round(b1 - t.cap1)), tp = Math.floor(42 * Math.min(1, room(y) / tall))
  const h1 = upright(ctx, L.t.ko, M + 144 - 30, y, 60, serifBold(60), L.ink), h2 = upright(ctx, s.story.title, M + 21, y, tp, serif(tp), L.ink, { fat: 0.6 })
  box(ctx, M + 62, y, 2, Math.round(Math.max(h1, h2)), L.rule)
}

export function toneSheet(design: 'card' | 'poster', input: SheetInput): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!; ctx.imageSmoothingQuality = 'high'
  pickKorean()
  const L = look(input.typeId)
  if (design === 'card') card(ctx, input, L); else poster(ctx, input, L)
  return c
}
