// MOVE IN! 입주 기념사진 인화 2종(1200×1800) — print-designs.ts 에서 떼어 냄(2026-12-03). 목업 design-review/housing-mockups-20261203/type-v3/movein-print.jpg
// 2026-12-03 개편: 이삿날 알림 카드 — 따뜻한 흰 나뭇결 · 참나무 액자, 하늘색 #2F6FB0 · 해 노랑 #F2B33D, 손으로 그린 선(집 · 문 · 열쇠). 꽃가루 없이 담백하게.
// 글꼴(housing-fonts.ts 가 인화 전에 받아 둔다): 워드마크 hz-syne 800(아주 넓은 기하 대문자, 「!」만 노랑 — 목업 인화의 좁은 글자는 잘못 나온 것) · 한글 hz-suit · 날짜 hz-cormorant-i.
// 글자는 모두 폭에 맞춰 줄이고, 그래도 넘치면 두 줄로 나눈다(칸 밖으로 나가지 않게).
import { PRINT_H, PRINT_W, cover, rect, shadow, text, today, type Design, type Pic } from './print-designs'
import { HZ } from './housing-fonts'

type Ctx = CanvasRenderingContext2D

const BLUE = '#2f6fb0'
const BLUE_SOFT = '#6f9ed3'
const YELLOW = '#f2b33d'
const NAVY = '#1d3a66'
const OAK = '#b98a59'
const SYNE = `800 {px}px ${HZ.syne}, Pretendard, sans-serif`
const SUIT = `${HZ.suit}, Pretendard, sans-serif`
const CORM = `${HZ.cormorantItalic}, Georgia, serif`

// 손으로 그린 선 그림 — 화면(housing-movein.css)의 선 그림과 같은 모양(SVG 경로)
const HOUSE = new Map<string, string>([
  ['roof', 'M5 66 Q44 36 80 8 Q117 37 155 63 M15 71 L80 20 L146 68'],
  ['body', 'M112 34 L113 12 L128 13 L127 46 M24 62 Q23 94 24 125 M137 61 Q138 93 137 125 M10 125 Q80 122 152 126 M46 125 L46 86 Q46 80 52 80 L67 80 Q73 80 73 86 L73 125 M92 79 L123 78 L123 105 L92 106 Z M107.5 78.5 L107.5 105.5 M92 92 L123 91.5'],
])
const DOOR = 'M10 156 L10 16 L76 6 L76 156 M76 6 L98 18 L98 150 L76 156 M20 156 L20 26 L66 18 L66 156 M27 40 L59 35 L59 76 L27 79 Z M27 92 L59 90 L59 140 L27 141 Z M2 158 L106 158'
const KEY = 'M40 26 A16 16 0 1 1 8 26 A16 16 0 1 1 40 26 Z M29 26 A5 5 0 1 1 19 26 A5 5 0 1 1 29 26 Z M37 36 L116 72 M93 62 L88 73 M103 66 L99 77 M113 71 L110 79'
const KEY_RING = 'M52 22 A10 10 0 1 1 32 22 A10 10 0 1 1 52 22 Z'

/** SVG 경로 선 그림을 (x, y) 에 s 배로 — width 는 인화에서 보이는 선 굵기(px) */
function lineArt(ctx: Ctx, d: string, x: number, y: number, s: number, color: string, width = 6, alpha = 1) {
  ctx.save()
  ctx.translate(x, y); ctx.scale(s, s)
  ctx.globalAlpha = alpha
  ctx.strokeStyle = color; ctx.lineWidth = width / s; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(d))
  ctx.restore()
}

/** 늘 같은 무늬가 나오게 — 씨앗 난수 */
function seeded(seed: number) {
  let s = seed
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
}

/** 흰 칠한 나무 바탕 — 세로 판자 결 몇 줄과 옹이 */
function whitewash(ctx: Ctx, base: string, grain: string) {
  rect(ctx, 0, 0, PRINT_W, PRINT_H, base)
  const rnd = seeded(23)
  ctx.save()
  ctx.strokeStyle = grain; ctx.lineCap = 'round'
  for (let i = 0; i < 46; i++) {
    const x0 = rnd() * PRINT_W
    const amp = 6 + rnd() * 16
    const freq = 0.002 + rnd() * 0.004
    const phase = rnd() * 6
    ctx.globalAlpha = 0.35 + rnd() * 0.45
    ctx.lineWidth = 1.5 + rnd() * 2
    ctx.beginPath()
    for (let y = -10; y <= PRINT_H + 10; y += 24) {
      const x = x0 + Math.sin(y * freq + phase) * amp
      if (y < 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  // 옹이 — 결이 감도는 작은 타원(글 · 워드마크와 겹치지 않게 양쪽 가장자리에만)
  for (const [cx, cy] of [[54, 560], [1150, 420], [44, 1560], [1156, 1700]] as const) {
    ctx.globalAlpha = 0.5
    for (let r = 0; r < 4; r++) {
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.ellipse(cx, cy, 8 + r * 8, 30 + r * 15, 0, 0, Math.PI * 2); ctx.stroke()
    }
  }
  ctx.restore()
}

/** 참나무 액자 — 네 변을 45° 로 맞대고 변마다 결 방향을 다르게. (x, y, w, h) 는 액자 바깥, t 는 테 두께 */
function oakFrame(ctx: Ctx, x: number, y: number, w: number, h: number, t: number) {
  const rnd = seeded(41)
  const sides: { pts: [number, number][]; horizontal: boolean; shade: number }[] = [
    { pts: [[x, y], [x + w, y], [x + w - t, y + t], [x + t, y + t]], horizontal: true, shade: 0.06 },
    { pts: [[x + w, y], [x + w, y + h], [x + w - t, y + h - t], [x + w - t, y + t]], horizontal: false, shade: -0.02 },
    { pts: [[x + w, y + h], [x, y + h], [x + t, y + h - t], [x + w - t, y + h - t]], horizontal: true, shade: -0.06 },
    { pts: [[x, y + h], [x, y], [x + t, y + t], [x + t, y + h - t]], horizontal: false, shade: 0.02 },
  ]
  for (const side of sides) {
    ctx.save()
    ctx.beginPath(); side.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py))); ctx.closePath()
    const base = side.shade >= 0 ? `rgba(255,255,255,${side.shade})` : `rgba(90,50,10,${-side.shade})`
    ctx.fillStyle = '#d8ac78'; ctx.fill()
    ctx.fillStyle = base; ctx.fill()
    ctx.clip()
    // 결 — 변을 따라 가는 가는 선
    ctx.strokeStyle = 'rgba(150,100,50,0.32)'; ctx.lineCap = 'round'
    const lines = 16
    for (let i = 0; i < lines; i++) {
      ctx.lineWidth = 1 + rnd() * 2.2
      const off = (i + rnd() * 0.8) / lines
      const amp = 2 + rnd() * 5, ph = rnd() * 6
      ctx.beginPath()
      if (side.horizontal) {
        const yy = (side.pts[0][1] < side.pts[3][1] ? side.pts[0][1] : side.pts[3][1]) + off * t
        for (let xx = x; xx <= x + w; xx += 20) { const v = yy + Math.sin(xx * 0.012 + ph) * amp; if (xx === x) ctx.moveTo(xx, v); else ctx.lineTo(xx, v) }
      } else {
        const xx0 = Math.min(side.pts[0][0], side.pts[3][0]) + off * t
        for (let yy = y; yy <= y + h; yy += 20) { const v = xx0 + Math.sin(yy * 0.012 + ph) * amp; if (yy === y) ctx.moveTo(v, yy); else ctx.lineTo(v, yy) }
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  // 모서리 이음 · 안팎 가장자리
  ctx.save()
  ctx.strokeStyle = 'rgba(120,75,30,0.45)'; ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y); ctx.lineTo(x + t, y + t); ctx.moveTo(x + w, y); ctx.lineTo(x + w - t, y + t)
  ctx.moveTo(x + w, y + h); ctx.lineTo(x + w - t, y + h - t); ctx.moveTo(x, y + h); ctx.lineTo(x + t, y + h - t)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(110,70,25,0.55)'; ctx.lineWidth = 3; ctx.strokeRect(x + t - 1.5, y + t - 1.5, w - 2 * t + 3, h - 2 * t + 3)
  ctx.strokeStyle = 'rgba(255,240,215,0.6)'; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3)
  ctx.restore()
}

/** 「MOVE IN!」 — Syne 800, 「!」만 노랑. 폭에 맞춰 줄이고 그린 폭 · 크기를 돌려준다 */
function wordmark(ctx: Ctx, cx: number, baseline: number, px: number, maxW: number): { w: number; px: number } {
  let s = px
  const font = (n: number) => SYNE.replace('{px}', String(n))
  ctx.save()
  ctx.font = font(s)
  while (s > 40 && ctx.measureText('MOVE IN!').width > maxW) { s -= 2; ctx.font = font(s) }
  const head = ctx.measureText('MOVE IN').width
  const w = ctx.measureText('MOVE IN!').width
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
  ctx.fillStyle = BLUE; ctx.fillText('MOVE IN', cx - w / 2, baseline)
  ctx.fillStyle = YELLOW; ctx.fillText('!', cx - w / 2 + head, baseline)
  ctx.restore()
  return { w, px: s }
}

/** 한 줄을 폭에 맞춰 줄여 쓴다. minPx 까지 줄여도 넘치면 가운데 가까운 띄어쓰기에서 두 줄로 나눈다. 쓴 줄 수를 돌려준다 */
function fitBlock(ctx: Ctx, value: string, cx: number, y: number, maxW: number, px: number, minPx: number, weight: string, family: string, color: string, lineGap = 1.25): number {
  const font = (n: number) => `${weight} ${n}px ${family}`
  const widthAt = (v: string, n: number) => { ctx.save(); ctx.font = font(n); const w = ctx.measureText(v).width; ctx.restore(); return w }
  let s = px
  while (s > minPx && widthAt(value, s) > maxW) s -= 2
  if (widthAt(value, s) <= maxW) { text(ctx, value, cx, y, font(s), color); return 1 }
  // 두 줄 — 가운데에 가장 가까운 띄어쓰기
  const spaces = [...value].map((ch, i) => (ch === ' ' ? i : -1)).filter((i) => i > 0)
  const cut = spaces.sort((a, b) => Math.abs(a - value.length / 2) - Math.abs(b - value.length / 2))[0] ?? Math.floor(value.length / 2)
  const lines = [value.slice(0, cut).trim(), value.slice(cut).trim()]
  let s2 = px
  while (s2 > 16 && Math.max(...lines.map((l) => widthAt(l, s2))) > maxW) s2 -= 2
  const top = y - (s2 * lineGap) / 2
  lines.forEach((l, i) => text(ctx, l, cx, top + i * s2 * lineGap, font(s2), color))
  return 2
}

/** 「새 아파트 거실 · 2026.12.16」 — 집 이름은 SUIT, 날짜는 Cormorant 기울임. 한 줄 가운데 맞춤(폭에 맞춰 함께 줄인다). 줄의 오른쪽 끝 x 를 돌려준다 */
function placeAndDate(ctx: Ctx, place: string, cx: number, baseline: number, maxW: number, px: number): number {
  const date = today()
  const parts = (s: number) => [
    ...(place ? [{ v: place, font: `400 ${Math.round(s * 0.68)}px ${SUIT}`, color: '#4f6585' }, { v: '  ·  ', font: `400 ${Math.round(s * 0.68)}px ${SUIT}`, color: '#8aa0bb' }] : []),
    { v: date, font: `500 ${s}px ${CORM}`, color: '#3b4f6e' },
  ]
  const widthOf = (s: number) => parts(s).reduce((sum, p) => { ctx.save(); ctx.font = p.font; const w = ctx.measureText(p.v).width; ctx.restore(); return sum + w }, 0)
  let s = px
  while (s > 20 && widthOf(s) > maxW) s -= 2
  let x = cx - widthOf(s) / 2
  for (const p of parts(s)) {
    text(ctx, p.v, x, baseline, p.font, p.color, 'left')
    ctx.save(); ctx.font = p.font; x += ctx.measureText(p.v).width; ctx.restore()
  }
  return x
}

/** 사진을 칸에 채우되 2:3 원판이 아니면 위쪽(얼굴)을 살린다 */
function photo(ctx: Ctx, pic: Pic, x: number, y: number, w: number, h: number) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  cover(ctx, pic, x, y, w, h, 0.3)
  ctx.restore()
}

export const MOVEIN_DESIGNS: [Design, Design] = [
  (ctx, { result, labels, comment }) => {
    // 입주 기념 액자 — 흰 나뭇결 바탕 · 지붕 선 얹은 워드마크와 양옆 나무 막대 · 참나무 액자 · 「입주를 축하합니다」 · 한 줄 · 날짜
    whitewash(ctx, '#fbf6ee', '#eadcc6')
    // 액자 뒤로 비치는 선 그림 — 왼쪽 파란 집, 오른쪽 파란 지붕 · 노란 문
    lineArt(ctx, HOUSE.get('roof')! + ' ' + HOUSE.get('body')!, -150, 940, 2.6, BLUE_SOFT, 6, 0.75)
    lineArt(ctx, HOUSE.get('roof')!, 980, 560, 2.2, BLUE_SOFT, 6, 0.75)
    lineArt(ctx, DOOR, 1050, 830, 2.4, YELLOW, 6, 0.85)

    // 워드마크 — 작은 지붕 선(굴뚝 포함) · 양옆 참나무 막대
    const mark = wordmark(ctx, PRINT_W / 2, 196, 100, 800)
    ctx.save(); ctx.strokeStyle = OAK; ctx.lineWidth = 11; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(PRINT_W / 2 - 150, 108); ctx.lineTo(PRINT_W / 2, 44); ctx.lineTo(PRINT_W / 2 + 150, 108); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(PRINT_W / 2 + 76, 76); ctx.lineTo(PRINT_W / 2 + 76, 50); ctx.lineTo(PRINT_W / 2 + 104, 50); ctx.lineTo(PRINT_W / 2 + 104, 88); ctx.stroke()
    ctx.restore()
    const barY = 196 - mark.px * 0.35, gap = 30
    const left = PRINT_W / 2 - mark.w / 2 - gap, right = PRINT_W / 2 + mark.w / 2 + gap
    if (left - 92 > 60) {
      rect(ctx, 92, barY - 8, left - 92, 16, '#d2a676', 4)
      rect(ctx, right, barY - 8, PRINT_W - 92 - right, 16, '#d2a676', 4)
    }

    // 참나무 액자 + 그림자
    const fx = 104, fy = 250, fw = 992, fh = 1196, t = 50
    ctx.save(); shadow(ctx, 40, 'rgba(90,55,20,0.35)'); rect(ctx, fx, fy, fw, fh, '#d8ac78'); ctx.restore()
    photo(ctx, result, fx + t, fy + t, fw - 2 * t, fh - 2 * t)
    // 사진 안쪽 가장자리 그림자(액자에 끼운 느낌)
    ctx.save(); ctx.beginPath(); ctx.rect(fx + t, fy + t, fw - 2 * t, fh - 2 * t); ctx.clip()
    ctx.strokeStyle = 'rgba(60,35,10,0.35)'; ctx.lineWidth = 14; ctx.filter = 'blur(6px)'; ctx.strokeRect(fx + t - 4, fy + t - 4, fw - 2 * t + 8, fh - 2 * t + 8)
    ctx.restore()
    oakFrame(ctx, fx, fy, fw, fh, t)

    // 아래 글 — 제목 · 한 줄(있으면) · 집 이름과 날짜 + 열쇠
    const bottom = PRINT_H - 40
    const titleY = comment ? 1548 : 1600
    fitBlock(ctx, '「입주를 축하합니다」', PRINT_W / 2, titleY, 1000, 66, 40, '700', SUIT, NAVY)
    if (comment) fitBlock(ctx, comment, PRINT_W / 2, 1630, 1020, 40, 28, '700', SUIT, BLUE, 1.2)
    const dateY = Math.min(bottom - 30, comment ? 1718 : 1710)
    const end = placeAndDate(ctx, labels.home ?? '', PRINT_W / 2 - 40, dateY, 900, 48)
    lineArt(ctx, KEY + ' ' + KEY_RING, end + 22, dateY - 66, 0.62, YELLOW, 4)
    ctx.save(); ctx.translate(end + 52, dateY - 58); ctx.rotate(0.9); lineArt(ctx, KEY, 0, 0, 0.6, NAVY, 4, 0.85); ctx.restore()
  },
  (ctx, { result, comment }) => {
    // 우리 집 프레임 — 하늘 · 잔디 위 지붕 있는 집 모양 사진(노란 지붕 선 · 굴뚝), 아래 Welcome Home
    const sky = ctx.createLinearGradient(0, 0, 0, PRINT_H)
    sky.addColorStop(0, '#d6e7f6'); sky.addColorStop(0.55, '#eef5fb'); sky.addColorStop(1, '#f8f4ea')
    ctx.fillStyle = sky; ctx.fillRect(0, 0, PRINT_W, PRINT_H)
    // 구름 선 · 해
    ctx.save(); ctx.strokeStyle = 'rgba(111,158,211,0.7)'; ctx.lineWidth = 4; ctx.lineCap = 'round'
    const cloud = (cx: number, cy: number, s: number) => {
      ctx.beginPath(); ctx.moveTo(cx - 70 * s, cy)
      ctx.quadraticCurveTo(cx - 72 * s, cy - 30 * s, cx - 40 * s, cy - 28 * s); ctx.quadraticCurveTo(cx - 24 * s, cy - 62 * s, cx + 10 * s, cy - 44 * s)
      ctx.quadraticCurveTo(cx + 44 * s, cy - 60 * s, cx + 52 * s, cy - 24 * s); ctx.quadraticCurveTo(cx + 80 * s, cy - 20 * s, cx + 74 * s, cy); ctx.lineTo(cx - 70 * s, cy); ctx.stroke()
    }
    cloud(150, 330, 1); cloud(1060, 300, 0.8)
    ctx.strokeStyle = YELLOW; ctx.lineWidth = 5
    ctx.beginPath(); ctx.arc(1060, 120, 38, 0, Math.PI * 2); ctx.stroke()
    for (let i = 0; i < 8; i++) { const a = (Math.PI / 4) * i; ctx.beginPath(); ctx.moveTo(1060 + Math.cos(a) * 54, 120 + Math.sin(a) * 54); ctx.lineTo(1060 + Math.cos(a) * 72, 120 + Math.sin(a) * 72); ctx.stroke() }
    ctx.restore()
    // 잔디 언덕
    ctx.save()
    ctx.fillStyle = '#d5e6bd'
    ctx.beginPath(); ctx.moveTo(0, 1430); ctx.quadraticCurveTo(PRINT_W * 0.3, 1380, PRINT_W * 0.6, 1420); ctx.quadraticCurveTo(PRINT_W * 0.85, 1450, PRINT_W, 1400); ctx.lineTo(PRINT_W, PRINT_H); ctx.lineTo(0, PRINT_H); ctx.closePath(); ctx.fill()
    ctx.fillStyle = '#e6f0d6'
    ctx.beginPath(); ctx.moveTo(0, 1500); ctx.quadraticCurveTo(PRINT_W * 0.5, 1470, PRINT_W, 1510); ctx.lineTo(PRINT_W, PRINT_H); ctx.lineTo(0, PRINT_H); ctx.closePath(); ctx.fill()
    ctx.strokeStyle = 'rgba(120,160,90,0.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round'
    const rnd = seeded(7)
    for (let i = 0; i < 22; i++) {
      const edge = i % 2 ? 20 + rnd() * 90 : PRINT_W - 110 + rnd() * 90
      const gx = i < 8 ? 140 + rnd() * (PRINT_W - 280) : edge, gy = i < 8 ? 1466 + rnd() * 18 : 1540 + rnd() * 230
      ctx.beginPath(); ctx.moveTo(gx - 8, gy); ctx.lineTo(gx - 12, gy - 16); ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 20); ctx.moveTo(gx + 8, gy); ctx.lineTo(gx + 13, gy - 14); ctx.stroke() }
    ctx.restore()

    wordmark(ctx, PRINT_W / 2, 196, 100, 820)

    // 집 모양 — 흰 바탕(그림자) · 안쪽 사진 · 노란 지붕 선 · 굴뚝
    const x = 120, w = 960, roof = 300, top = 262, bottom = 1452, mid = PRINT_W / 2
    const housePath = (inset: number) => {
      ctx.beginPath()
      ctx.moveTo(x + inset, top + roof + inset * 0.6); ctx.lineTo(mid, top + inset * 1.3); ctx.lineTo(x + w - inset, top + roof + inset * 0.6)
      ctx.lineTo(x + w - inset, bottom - inset); ctx.lineTo(x + inset, bottom - inset); ctx.closePath()
    }
    ctx.save(); shadow(ctx, 34, 'rgba(30,60,100,0.28)'); housePath(0); ctx.fillStyle = '#fffdf8'; ctx.fill(); ctx.restore()
    ctx.save(); housePath(30); ctx.clip(); cover(ctx, result, x + 30, top + 30, w - 60, bottom - top - 60, 0.3); ctx.restore()
    ctx.save(); housePath(30); ctx.strokeStyle = 'rgba(29,58,102,0.18)'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore()
    // 굴뚝(오른쪽 지붕) — 지붕 선 아래로 들어가게 먼저
    const slope = roof / (w / 2)
    const chX = mid + 250, chW = 70, chTop = top + 60
    const chBase = top + (chX + chW - mid) * slope
    ctx.save(); ctx.fillStyle = '#fffdf8'; ctx.strokeStyle = YELLOW; ctx.lineWidth = 16; ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(chX, top + (chX - mid) * slope); ctx.lineTo(chX, chTop); ctx.lineTo(chX + chW, chTop); ctx.lineTo(chX + chW, chBase); ctx.closePath(); ctx.fill(); ctx.stroke()
    ctx.restore()
    ctx.save(); ctx.strokeStyle = YELLOW; ctx.lineWidth = 30; ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    ctx.beginPath(); ctx.moveTo(x - 40, top + roof + 22); ctx.lineTo(mid, top - 12); ctx.lineTo(x + w + 40, top + roof + 22); ctx.stroke()
    ctx.restore()
    // 집 벽 노란 테
    ctx.save(); ctx.strokeStyle = YELLOW; ctx.lineWidth = 12; ctx.lineJoin = 'round'
    ctx.beginPath(); ctx.moveTo(x + 6, top + roof + 10); ctx.lineTo(x + 6, bottom - 6); ctx.lineTo(x + w - 6, bottom - 6); ctx.lineTo(x + w - 6, top + roof + 10); ctx.stroke()
    ctx.restore()

    // 아래 글 — Welcome Home(기울임) · 한 줄(있으면) · 우리 집 첫날과 날짜
    fitBlock(ctx, 'Welcome Home', PRINT_W / 2, comment ? 1566 : 1596, 900, comment ? 92 : 104, 60, '500', CORM, NAVY)
    if (comment) fitBlock(ctx, comment, PRINT_W / 2, 1652, 940, 40, 28, '700', SUIT, BLUE, 1.2)
    placeAndDate(ctx, '우리 집 첫날', PRINT_W / 2, comment ? 1738 : 1700, 900, 46)
  },
]
