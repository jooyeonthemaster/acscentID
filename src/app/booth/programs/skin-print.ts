// SKIN! AI 스킨케어 분석 — 4×6 세로 결과지(1200×1800, 300dpi) 한 장. 기기 안에서 그린다(AI 그림 없음).
//   위: 색 벽에 큰 영문 이름 · 피부 타입 · 점수와 손님. 사진은 테두리 없는 타원이고, 가장자리에서 배경이 흐려지며 벽 색으로 녹아든다(2026-12-25 사용자). 아래: 종이에 한 줄 풀이 · 다섯 항목 · 아침 / 저녁 차례 · 오늘부터.
//   모두 같은 자리(2026-12-25 사용자) — 벽이 끝나는 높이 · 얼굴 크기 · 글 자리가 손님마다 달라지지 않는다. 말은 모두 한 줄: 길이는 skin-analysis.ts 가 맞추고 여기서는 글자 크기로 마저 맞춘다.
//   얼굴 위에는 아무것도 그리지 않고 보정하지 않는다. 사람을 오리지 않는다(머리카락 자국이 남는다).
//   벽 색과 영문 이름은 손님의 가장 돋보이는 항목(titleItem)에서 온다 — 사람마다 다르고, 좋은 점이 먼저 보인다.
// 여백 · QR 자리는 다른 인화물과 같다(strip-print.ts 머리말 — 드라이버가 원판을 3~4% 키워 위아래 6~7mm · 좌우 4mm 가 잘린다).

import { SKIN_METRICS, SKIN_STEPS, scoreWord, titleItem, type SkinMetricId, type SkinReport } from '@/lib/booth/programs/skin'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'
import { today } from './print-designs'
import { box, brand, FOOT, H, italic, K, line, M, measure, mix, pickKorean, roman, serif, serifBold, small, TIGHT, W, type Ctx } from './sheet-kit'
import type { SkinMap } from './skin-map'
import { qrKeepLabel, type StripQr } from './strip-print'

// ───────── colour ─────────
/** wall 벽 · deep 벽 위의 글자 · paper 종이 · ink 종이 위의 글자 · accent 종이 위의 강조 */
interface Look { name: [string, string]; wall: string; deep: string; paper: string; ink: string; accent: string }
const LOOK: Record<SkinMetricId, Look> = {
  moisture: { name: ['Dewy', 'Skin'], wall: '#55abef', deep: '#0b2b5b', paper: '#f4f9fe', ink: '#14233c', accent: '#1762b8' },
  oil: { name: ['Balanced', 'Skin'], wall: '#f5b233', deep: '#4a2300', paper: '#fffaef', ink: '#2e1c06', accent: '#a35c00' },
  texture: { name: ['Smooth', 'Skin'], wall: '#fb8a7c', deep: '#5a0f1e', paper: '#fff6f3', ink: '#38121a', accent: '#c2303f' },
  tone: { name: ['Even', 'Tone'], wall: '#17b39e', deep: '#06302f', paper: '#f1faf7', ink: '#0f2a28', accent: '#08776a' },
  calm: { name: ['Calm', 'Skin'], wall: '#b39bec', deep: '#2f1463', paper: '#f9f6fe', ink: '#251745', accent: '#6a3fc0' },
}
/** 내세울 항목이 하나도 없으면(titleItem) — 없는 장점을 이름으로 쓰지 않는다 */
const PLAIN: Look = { name: ['Skin', 'Note'], wall: '#98c862', deep: '#1c3810', paper: '#f6faf1', ink: '#1f2d17', accent: '#4a7a2b' }
const lookOf = (report: SkinReport) => { const best = titleItem(report); return best ? LOOK[best] : PLAIN }
/** 먼저 챙길 항목 — 결과 화면 · 길잡이 말과 같은 것(점수가 같으면 앞의 것, SkinFlow ResultStep) */
const lowOf = (report: SkinReport) => SKIN_METRICS.slice().sort((a, b) => report.metrics[a.id].score - report.metrics[b.id].score)[0].id

// ───────── guest ─────────
/** 벽이 끝나는 높이 · 영문 이름의 기준선 */
const EDGE = 1076, HEAD = 296
/** 사진 타원 — 가운데와 반지름(이 선에서 완전히 벽 색이 된다). 눈에 보이는 크기는 이 85% 쯤이라 영문 이름 · 종이와 겹치지 않는다 */
const OVAL = { x: 835, y: 682, a: 345, b: 436 }
/** 얼굴 너비 ÷ 타원 너비 · 턱 아래 여백 ÷ 얼굴 높이 — 머리카락보다 배경이 먼저 녹는 크기 */
const FILL = 0.51, NECK = 0.22
/** 가장자리 — [흐림(px), 여기까지는 다 보이고, 여기서 사라진다(타원 반지름의 비율)]. 바깥일수록 더 흐리다 */
const MELT: [number, number, number][] = [[34, 0.57, 1], [14, 0.58, 0.91], [0, 0.55, 0.82]]
/** 얼굴을 못 찾았을 때 — 촬영 화면이 머리를 이 자리에 맞춰 준다 */
const FACE = { x: 0.5, y: 0.465, w: 0.47, h: 0.42 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** 손님 — 테두리 없는 타원. 가운데는 찍은 그대로, 가장자리로 갈수록 흐려지며 벽 색으로 녹는다. 사람을 오리지 않는다 */
function portrait(ctx: Ctx, photo: HTMLCanvasElement, map: SkinMap | null) {
  const f = map?.face ?? FACE, { x, y, a, b } = OVAL, least = Math.max((a * 2) / photo.width, (b * 2) / photo.height)
  const k = clamp((a * 2 * FILL) / (f.w * photo.width), least, least * 3.4), w = photo.width * k, h = photo.height * k
  // 턱 아래에 목과 어깨가 조금 보이게. 얼굴이 아주 작은 휴대폰 사진은 타원 아래로 처지지 않게
  const top = Math.min(y + b * 0.84 - (f.y + f.h * (0.5 + NECK)) * h, y + b * 0.2 - f.y * h), left = clamp(x - f.x * w, x + a - w, x - a)
  for (const [blur, from, to] of MELT) {
    const c = document.createElement('canvas'); c.width = W; c.height = EDGE
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'
    if (blur) g.filter = `blur(${blur}px)`
    g.drawImage(photo, left, clamp(top, y + b - h, y - b), w, h); g.filter = 'none'
    g.globalCompositeOperation = 'destination-in'; g.setTransform(a, 0, 0, b, x, y)
    const fade = g.createRadialGradient(0, 0, from, 0, 0, to)
    // 뒤로 갈수록 빨리 옅어지게 — 검은 머리카락이 가장자리에 탁하게 남지 않는다
    for (let i = 0; i <= 12; i++) { const t = i / 12; fade.addColorStop(t, `rgba(0,0,0,${(1 - t * t * (3 - 2 * t)) ** 1.7})`) }
    g.fillStyle = fade; g.fillRect(-9, -9, 18, 18); ctx.drawImage(c, 0, 0)
  }
}

// ───────── sheet ─────────
/** 결과지 한 장 — map: 얼굴 자리 · qr 이 있으면 오른쪽 아래에 휴대폰 받기 QR(인쇄본) */
export function renderSkin(photo: HTMLCanvasElement, report: SkinReport, map: SkinMap | null, qr: StripQr | null = null): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!; ctx.imageSmoothingQuality = 'high'
  pickKorean()
  const look = lookOf(report), { name: [first, second], wall, deep, paper, ink, accent } = look, soft = mix(ink, paper, 0.3), rule = mix(ink, paper, 0.72)
  const R = W - M, text = (value: string, x: number, y: number, px: number, color = ink) => line(ctx, value, x, y, serif(px), color, { track: px * TIGHT, fat: 0.6 }).w
  /** 한 줄에 — 너비를 넘으면 글자를 줄인다 */
  const one = (value: string, font: (px: number) => string, room: number, px: number) => { let s = px; while (s > 24 && measure(ctx, value, font(s), s * TIGHT).w > room) s -= 0.5; return s }

  // 벽 · 손님 · 영문 이름
  box(ctx, 0, 0, W, H, paper); box(ctx, 0, 0, W, EDGE, wall)
  portrait(ctx, photo, map)
  // 글자 너비는 크기에 비례한다 — 100px 로 한 번만 재고 두 낱말이 양끝에 닿는 크기를 구한다
  const ends = [measure(ctx, first, roman(100), 100 * TIGHT), measure(ctx, second, italic(100), 100 * TIGHT)], px = Math.floor(((R - M) * 100) / (ends[0].w + ends[1].w + 20))
  line(ctx, first, M, HEAD, roman(px), deep, { track: px * TIGHT }); line(ctx, second, R, HEAD, italic(px), deep, { track: px * TIGHT, align: 'right' })

  // 왼쪽 — 피부 타입 · 한 줄 진단 · 종합 점수. 숫자는 획의 높이가 모두 같다
  const room = 500, q = one(report.skinType, serifBold, room, 54), p = one(report.headline, serif, room, 34)
  line(ctx, report.skinType, M, 420, serifBold(q), deep, { track: q * TIGHT }); text(report.headline, M, 478, p, deep)
  const n = measure(ctx, String(report.score), roman(100), 100 * TIGHT), low = EDGE - 52, big = (258 * 100) / (n.up + n.down)
  line(ctx, String(report.score), M, Math.round(low - (n.down * big) / 100), roman(big), deep, { track: big * TIGHT })
  line(ctx, '종합 컨디션', M, low - 258 - 36, serifBold(34), deep, { track: 34 * TIGHT })

  // 종이 — 한 줄 풀이
  text(report.line, M, 1166, one(report.line, serif, R - M, 36))

  // 표 — 다섯 항목 | 아침 | 저녁. 셋 다 다섯 줄까지라 줄이 나란하다
  const row = 51, table = 1212, cols = [[M, 624], [674, 876], [926, R]] as const, lowest = lowOf(report), weak = report.metrics[lowest].score < 68 ? lowest : null /* 다 좋으면 「먼저」를 붙이지 않는다 */, base = (i: number) => table + row * i + 36
  ;['나의 피부', '아침', '저녁'].forEach((label, i) => { const [x, end] = cols[i]; box(ctx, x, table, end - x, 3, ink); line(ctx, label, x, base(0) + 1, serifBold(28), ink, { track: 28 * TIGHT }) })
  SKIN_METRICS.forEach(({ id, label }, i) => {
    const y = base(i + 1), [x, end] = cols[0], { score, note } = report.metrics[id], words = note || scoreWord(score), color = id === weak ? accent : ink
    box(ctx, x, table + row * (i + 1), end - x, 2, rule)
    const w = text(label, x, y, 28, color)
    if (id === weak && !words.startsWith('먼저')) { ctx.fillStyle = accent; ctx.beginPath(); ctx.roundRect(x + w + 12, y - 26, 60, 33, 16.5); ctx.fill(); line(ctx, '먼저', x + w + 23, y - 1, `700 24px ${K}`, paper) }
    line(ctx, words, x + 240, y - 1, small, id === weak ? accent : soft)
    line(ctx, String(score), end, y + 1, roman(38), color, { align: 'right' })
  })
  ;[report.am, report.pm].forEach((steps, k) => steps.forEach((s, i) => {
    const y = base(i + 1), [x, end] = cols[k + 1]
    box(ctx, x, table + row * (i + 1), end - x, 2, rule)
    line(ctx, String(i + 1), x, y - 1, `600 24px ${K}`, accent); text(SKIN_STEPS[s.id], x + 30, y, 28)
  }))

  // 오늘부터 · 마지막 줄
  const xe = R - PRINT_QR_BOX - 28, xt = M + 130, tipY = 1592
  line(ctx, '오늘부터', M, tipY, serifBold(28), accent, { track: 28 * TIGHT })
  text(report.tip, xt, tipY, one(report.tip, serif, xe - xt, 28))
  line(ctx, report.photo ? '사진과 답으로 본 뷰티 체험이에요 · 의학적 진단이 아니에요' : '답으로 정리한 뷰티 체험이에요 · 의학적 진단이 아니에요', M, FOOT - 58, small, soft)
  const after = M + brand(ctx, 'SKIN!', M, FOOT, 40, accent) + 24
  if (qr) {
    line(ctx, today(), after, FOOT, small, soft)
    line(ctx, `휴대폰으로 받기 · ${qrKeepLabel(qr)} 보관`, xe, FOOT, small, soft, { align: 'right' })
    drawPrintQr(ctx, qr, R - PRINT_QR_BOX, FOOT - PRINT_QR_BOX)
  } else line(ctx, today(), R, FOOT, small, soft, { align: 'right' })
  return c
}
