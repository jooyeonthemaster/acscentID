// 2046! 미래 도시 주민 인화 2종(1200×1800) — print-designs.ts 에서 떼어 냄(2026-12-03). 목업 design-review/housing-mockups-20261203/type-v3/2046-print.jpg
// 2026-12-03 개편: 깊은 청록 #0E3B43 · 민트 #5EE6C1 · 유리 카드 · 얇은 기술 선 · 옅은 무지개(홀로그램) 선.
// 글꼴(housing-fonts.ts 가 인화 전에 받아 둔다): 워드마크 hz-wanted 1000(느낌표만 민트) · 한글 제목 hz-wanted · 주민 카드 칸 hz-orbit(민트, 넓은 자간) · 작은 영문 hz-wanted 500 대문자.
// 재미로 만든 카드 — 공식 신분증처럼 보이지 않게 번호(주민번호 · 카드 번호 등)는 넣지 않는다.
import { PRINT_H, PRINT_W, cover, photoClip, rect, shadow, text, today, type Design, type Pic } from './print-designs'
import { HZ } from './housing-fonts'

type Ctx = CanvasRenderingContext2D

const TEAL = '#0e3b43'
const DEEP = '#0a2c33'
const MINT = '#5ee6c1'
const ICE = '#eafbf6'
const W = `${HZ.wanted}, Pretendard, sans-serif`
const O = `${HZ.orbit}, ${HZ.wanted}, Pretendard, sans-serif`

/** 글자 간격까지 넣어 폭을 잰다 */
function widthOf(ctx: Ctx, value: string, font: string, spacing = 0): number {
  ctx.save(); ctx.font = font; ctx.letterSpacing = `${spacing}px`
  const w = ctx.measureText(value).width
  ctx.restore()
  return w
}

/** 한 줄 — 폭에 맞춰 줄인다(끝까지 안 맞으면 … 로 자른다). 그린 글자 크기를 돌려준다 */
function fitLine(ctx: Ctx, value: string, x: number, y: number, maxW: number, px: number, minPx: number, weight: string, family: string, color: string, align: CanvasTextAlign, spacing = 0, extra?: (c: Ctx) => void): number {
  let s = px
  const font = (n: number) => `${weight} ${n}px ${family}`
  while (s > minPx && widthOf(ctx, value, font(s), spacing * s / px) > maxW) s -= 2
  let v = value
  while (v.length > 1 && widthOf(ctx, v, font(s), spacing * s / px) > maxW) v = v.slice(0, -2) + '…'
  text(ctx, v, x, y, font(s), color, align, (c) => { c.letterSpacing = `${spacing * s / px}px`; extra?.(c) })
  return s
}

/** 여러 줄 — 낱말 단위로 줄을 나누고, maxLines 안에 들 때까지 줄인다(그래도 넘치면 마지막 줄을 … 로 자른다) */
function wrapFit(ctx: Ctx, value: string, maxW: number, maxLines: number, px: number, minPx: number, weight: string, family: string): { lines: string[]; px: number } {
  const split = (s: number): string[] => {
    const font = `${weight} ${s}px ${family}`
    const lines: string[] = []
    let line = ''
    for (const word of value.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word
      if (widthOf(ctx, next, font) <= maxW || !line) { line = next; continue }
      lines.push(line); line = word
    }
    if (line) lines.push(line)
    return lines
  }
  let s = px
  let lines = split(s)
  while (s > minPx && (lines.length > maxLines || lines.some((l) => widthOf(ctx, l, `${weight} ${s}px ${family}`) > maxW))) { s -= 2; lines = split(s) }
  if (lines.length > maxLines) lines = [...lines.slice(0, maxLines - 1), lines.slice(maxLines - 1).join(' ')]
  const font = `${weight} ${s}px ${family}`
  // 두 줄이면 두 줄 길이가 비슷하게 다시 나눈다(둘째 줄에 낱말 하나만 남지 않게)
  const words = value.split(/\s+/).filter(Boolean)
  if (lines.length === 2 && maxLines >= 2 && words.length > 2) {
    let best: string[] | null = null, bestW = Infinity
    for (let k = 1; k < words.length; k++) {
      const pair = [words.slice(0, k).join(' '), words.slice(k).join(' ')]
      const w = Math.max(...pair.map((l) => widthOf(ctx, l, font)))
      if (w <= maxW && w < bestW) { best = pair; bestW = w }
    }
    if (best) lines = best
  }
  lines = lines.map((l) => { let v = l; while (v.length > 1 && widthOf(ctx, v, font) > maxW) v = v.slice(0, -2) + '…'; return v })
  return { lines, px: s }
}

/** 워드마크 2046! — 「2046」은 밝은 민트빛 흰색, 느낌표만 민트. (cx, y) 가운데 · 글자 바닥선 */
function wordmark(ctx: Ctx, cx: number, y: number, px: number, body = ICE, extra?: (c: Ctx) => void) {
  const font = `1000 ${px}px ${W}`
  const spacing = -0.02 * px
  const a = widthOf(ctx, '2046', font, spacing), b = widthOf(ctx, '!', font, spacing)
  const left = cx - (a + b) / 2
  text(ctx, '2046', left, y, font, body, 'left', (c) => { c.letterSpacing = `${spacing}px`; extra?.(c) })
  text(ctx, '!', left + a, y, font, MINT, 'left', (c) => { c.letterSpacing = `${spacing}px`; extra?.(c) })
}

/** 옅은 무지개(홀로그램) 결 — 민트 · 연보라 · 분홍 · 하늘 */
function holo(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, alpha: number): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  const stops: [number, string][] = [[0, '94,230,193'], [0.3, '182,168,255'], [0.55, '255,190,226'], [0.8, '160,226,255'], [1, '94,230,193']]
  for (const [at, rgb] of stops) g.addColorStop(at, `rgba(${rgb},${alpha})`)
  return g
}

/** 가는 선 */
function line(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, color: string | CanvasGradient, width = 2, dash?: number[]) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width
  if (dash) ctx.setLineDash(dash)
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore()
}

/** 기술 눈금(작은 민트 네모) */
function tick(ctx: Ctx, x: number, y: number, size = 10, color = MINT) {
  rect(ctx, x - size / 2, y - size / 2, size, size, color)
}

/** 작은 빌딩 아이콘(「미래 도시」 칸 옆) */
function buildings(ctx: Ctx, x: number, base: number, h: number, color: string) {
  const u = h / 10
  ctx.save(); ctx.fillStyle = color
  ctx.fillRect(x, base - 6 * u, 3 * u, 6 * u)
  ctx.fillRect(x + 3.6 * u, base - 10 * u, 3.4 * u, 10 * u)
  ctx.fillRect(x + 7.6 * u, base - 4.5 * u, 3 * u, 4.5 * u)
  ctx.fillStyle = TEAL
  for (let r = 0; r < 4; r++) for (const wx of [4.4, 5.6]) ctx.fillRect(x + wx * u, base - 8.6 * u + r * 2 * u, 0.7 * u, 0.9 * u)
  ctx.restore()
}

/** 유리 테 사진 — 민트 빛 · 무지개 결 테두리 */
function glassPhoto(ctx: Ctx, pic: Pic, x: number, y: number, w: number, h: number, r: number) {
  ctx.save(); shadow(ctx, 40, 'rgba(94,230,193,0.28)'); rect(ctx, x - 14, y - 14, w + 28, h + 28, 'rgba(234,251,246,0.08)', r + 12); ctx.restore()
  ctx.save(); ctx.strokeStyle = 'rgba(94,230,193,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x - 14, y - 14, w + 28, h + 28, r + 12); ctx.stroke(); ctx.restore()
  photoClip(ctx, pic, x, y, w, h, r, 0.3)
  // 사진 위 옅은 유리 반사(왼쪽 위)
  ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.clip()
  const sheen = ctx.createLinearGradient(x, y, x + w * 0.6, y + h * 0.5)
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0)')
  ctx.fillStyle = sheen; ctx.fillRect(x, y, w, h); ctx.restore()
  ctx.save(); ctx.strokeStyle = holo(ctx, x, y, x + w, y + h, 0.95); ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.stroke(); ctx.restore()
}

export const H2046_DESIGNS: [Design, Design] = [
  (ctx, { result, labels, comment }) => {
    // 미래 주민 카드(목업 2046-print.jpg) — 민트 테 안 청록 유리 카드, 맨 위 2046!, 「2046 미래 도시 주민 카드」, 큰 사진, 칸 두 줄(미래 도시 · 발급 2046)
    const bevel = ctx.createLinearGradient(0, 0, PRINT_W, PRINT_H)
    bevel.addColorStop(0, '#9af5dc'); bevel.addColorStop(0.35, '#4fc3a8'); bevel.addColorStop(0.7, '#3a9c8a'); bevel.addColorStop(1, '#8de6d2')
    ctx.fillStyle = bevel; ctx.fillRect(0, 0, PRINT_W, PRINT_H)
    const X = 26, Y = 26, CW = PRINT_W - 52, CH = PRINT_H - 52
    const body = ctx.createLinearGradient(0, Y, 0, Y + CH)
    body.addColorStop(0, '#174a53'); body.addColorStop(0.45, TEAL); body.addColorStop(1, DEEP)
    ctx.save(); ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(X, Y, CW, CH, 48); ctx.fill(); ctx.restore()
    ctx.save(); ctx.beginPath(); ctx.roundRect(X, Y, CW, CH, 48); ctx.clip()
    // 옅은 격자 · 오른쪽 위 낮빛
    ctx.save(); ctx.strokeStyle = 'rgba(94,230,193,0.045)'; ctx.lineWidth = 2
    for (let gx = X + 60; gx < X + CW; gx += 60) { ctx.beginPath(); ctx.moveTo(gx, Y); ctx.lineTo(gx, Y + CH); ctx.stroke() }
    for (let gy = Y + 60; gy < Y + CH; gy += 60) { ctx.beginPath(); ctx.moveTo(X, gy); ctx.lineTo(X + CW, gy); ctx.stroke() }
    ctx.restore()
    const day = ctx.createRadialGradient(PRINT_W, 0, 40, PRINT_W, 0, 900)
    day.addColorStop(0, 'rgba(214,255,243,0.22)'); day.addColorStop(1, 'rgba(214,255,243,0)')
    ctx.fillStyle = day; ctx.fillRect(X, Y, CW, CH)
    // 홀로그램 결 — 칸 자리 뒤 물결 선 몇 가닥(아주 옅게)
    for (let k = 0; k < 7; k++) {
      ctx.save(); ctx.strokeStyle = holo(ctx, X, 0, X + CW, 0, 0.10); ctx.lineWidth = 2; ctx.beginPath()
      for (let px = X; px <= X + CW; px += 12) { const py = 1475 + k * 26 + Math.sin(px / 95 + k * 0.7) * 22; if (px === X) ctx.moveTo(px, py); else ctx.lineTo(px, py) }
      ctx.stroke(); ctx.restore()
    }
    ctx.restore()
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(X + 3, Y + 3, CW - 6, CH - 6, 46); ctx.stroke(); ctx.restore()

    // 기술 선 — 세로 두 줄 · 가로 한 줄(워드마크 아래) · 만나는 곳 눈금
    const L = 96, R = PRINT_W - 96, RULE = 250
    line(ctx, L, Y + 30, L, Y + CH - 30, 'rgba(94,230,193,0.16)')
    line(ctx, R, Y + 30, R, Y + CH - 30, 'rgba(94,230,193,0.16)')
    line(ctx, X + 30, RULE, X + CW - 30, RULE, 'rgba(94,230,193,0.28)')
    line(ctx, X + 30, RULE, L - 20, RULE, MINT, 2, [6, 8])
    line(ctx, R + 20, RULE, X + CW - 30, RULE, MINT, 2, [6, 8])
    tick(ctx, L, RULE); tick(ctx, R, RULE)

    wordmark(ctx, PRINT_W / 2, 205, 150, ICE, (c) => shadow(c, 24, 'rgba(94,230,193,0.35)'))
    fitLine(ctx, '「2046 미래 도시 주민 카드」', PRINT_W / 2, 345, 1000, 70, 40, '600', W, '#d6fff3', 'center', -1.4)
    fitLine(ctx, `FUTURE RESIDENT CARD · ${today()}`, PRINT_W / 2, 398, 960, 24, 16, '500', W, 'rgba(94,230,193,0.85)', 'center', 7)

    // 사진 — 코멘트가 있으면 조금 줄여 사진 아래 두 줄까지
    const top = 440, ph = comment ? 790 : 900, px = 112, pw = PRINT_W - 224
    glassPhoto(ctx, result, px, top, pw, ph, 26)
    tick(ctx, L, top + ph + 14, 8); tick(ctx, R, top + ph + 14, 8)
    if (comment) {
      const { lines, px: s } = wrapFit(ctx, `“${comment}”`, 940, 2, 40, 28, '500', W)
      const lh = s * 1.3, mid = top + ph + 14 + (1442 - 60 - (top + ph + 14)) / 2
      lines.forEach((l, i) => text(ctx, l, PRINT_W / 2, mid + s * 0.36 + (i - (lines.length - 1) / 2) * lh, `500 ${s}px ${W}`, ICE, 'center', (c) => { c.letterSpacing = '-0.5px' }))
    }

    // 칸 — 왼쪽 이름(민트, Orbit) · 오른쪽 값(밝은 색, Orbit), 넓은 자간
    const rows: [string, string, number][] = [['미래 도시', labels.city ?? '미래 도시', 1452], ['발급', '2046', 1578]]
    rows.forEach(([k, v, y], i) => {
      text(ctx, k, 132, y, `54px ${O}`, MINT, 'left', (c) => { c.letterSpacing = '2px' })
      const kw = widthOf(ctx, k, `54px ${O}`, 2)
      if (i === 0) buildings(ctx, 132 + kw + 18, y, 46, MINT)
      fitLine(ctx, v, PRINT_W - 132, y, PRINT_W - 264 - kw - 110, 56, 32, '400', O, ICE, 'right', 2)
    })
    line(ctx, 118, 1505, PRINT_W - 118, 1505, 'rgba(94,230,193,0.24)')
    line(ctx, 118, 1630, PRINT_W - 118, 1630, holo(ctx, 118, 0, PRINT_W - 118, 0, 0.8), 3)
    text(ctx, 'AI가 만든 창작 이미지예요', PRINT_W / 2, 1704, `400 32px ${W}`, 'rgba(234,251,246,0.62)')
  },
  (ctx, { result, labels, comment }) => {
    // 미래 도시 포스터 — 사진 전면, 위 · 아래 청록 그늘, 얇은 유리 테 선, 아래 큰 2046! 과 도시 이름
    cover(ctx, result, 0, 0, PRINT_W, PRINT_H, 0.25)
    const head = ctx.createLinearGradient(0, 0, 0, 340)
    head.addColorStop(0, 'rgba(10,44,51,0.72)'); head.addColorStop(1, 'rgba(10,44,51,0)')
    ctx.fillStyle = head; ctx.fillRect(0, 0, PRINT_W, 340)
    const foot = ctx.createLinearGradient(0, 1020, 0, PRINT_H)
    foot.addColorStop(0, 'rgba(10,44,51,0)'); foot.addColorStop(0.42, 'rgba(10,44,51,0.78)'); foot.addColorStop(1, 'rgba(8,36,42,0.97)')
    ctx.fillStyle = foot; ctx.fillRect(0, 1020, PRINT_W, PRINT_H - 1020)
    // 바닥 쪽 옅은 격자(기술 선)
    ctx.save(); ctx.beginPath(); ctx.rect(0, 1400, PRINT_W, 400); ctx.clip(); ctx.strokeStyle = 'rgba(94,230,193,0.07)'; ctx.lineWidth = 2
    for (let gx = 0; gx <= PRINT_W; gx += 60) { ctx.beginPath(); ctx.moveTo(gx, 1400); ctx.lineTo(gx, PRINT_H); ctx.stroke() }
    for (let gy = 1440; gy <= PRINT_H; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(PRINT_W, gy); ctx.stroke() }
    ctx.restore()
    // 유리 테 선 + 네 모서리 눈금
    const I = 40
    ctx.save(); ctx.strokeStyle = 'rgba(234,251,246,0.5)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(I, I, PRINT_W - I * 2, PRINT_H - I * 2, 30); ctx.stroke(); ctx.restore()
    for (const [tx, ty] of [[I + 30, I], [PRINT_W - I - 30, I], [I + 30, PRINT_H - I], [PRINT_W - I - 30, PRINT_H - I]]) tick(ctx, tx, ty, 10)

    // 위 — 유리 알약 「2046 미래 도시 주민」 · 오른쪽 작은 영문
    const pill = '2046 미래 도시 주민'
    const pw = widthOf(ctx, pill, `700 34px ${W}`, -0.8) + 64
    ctx.save(); shadow(ctx, 20, 'rgba(0,0,0,0.25)'); rect(ctx, 84, 84, pw, 70, 'rgba(10,44,51,0.55)', 35); ctx.restore()
    ctx.save(); ctx.strokeStyle = 'rgba(94,230,193,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(84, 84, pw, 70, 35); ctx.stroke(); ctx.restore()
    text(ctx, pill, 84 + 32, 131, `700 34px ${W}`, ICE, 'left', (c) => { c.letterSpacing = '-0.8px' })
    fitLine(ctx, 'SEE YOU IN 2046', PRINT_W - 84, 130, PRINT_W - 84 - (84 + pw) - 40, 24, 14, '500', W, ICE, 'right', 7, (c) => shadow(c, 10, 'rgba(0,0,0,0.4)'))

    // 아래 — 코멘트(두 줄까지) · 큰 2046! · 도시 이름(Orbit 민트) · 창작 안내
    if (comment) {
      const { lines, px: s } = wrapFit(ctx, comment, 1000, 2, 46, 30, '700', W)
      const lh = s * 1.32, last = 1300
      lines.forEach((l, i) => text(ctx, l, PRINT_W / 2, last - (lines.length - 1 - i) * lh, `700 ${s}px ${W}`, '#ffffff', 'center', (c) => { c.letterSpacing = '-0.8px'; shadow(c, 16, 'rgba(0,0,0,0.55)') }))
    }
    wordmark(ctx, PRINT_W / 2, 1560, 290, ICE, (c) => shadow(c, 36, 'rgba(94,230,193,0.35)'))
    line(ctx, 150, 1608, PRINT_W - 150, 1608, holo(ctx, 150, 0, PRINT_W - 150, 0, 0.85), 3)
    fitLine(ctx, `${labels.city ?? '미래 도시'} 주민`, PRINT_W / 2, 1674, 900, 50, 30, '400', O, MINT, 'center', 6)
    text(ctx, `AI가 만든 창작 이미지예요 · ${today()}`, PRINT_W / 2, 1726, `400 26px ${W}`, 'rgba(234,251,246,0.7)')
  },
]
