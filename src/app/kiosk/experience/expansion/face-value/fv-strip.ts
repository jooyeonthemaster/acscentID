// 얼굴값 결과지 — 감열지 한 줄(폭 512점 = 64mm, 1mm = 8점)에 이마에서 턱까지. 순흑 · 순백만 쓴다.
// 오른쪽 끝에 진짜 길이를 재는 자가 있다(80점 = 1cm) — 프린터가 줄이거나 늘리지 않으면 실제 자와 맞는다.

import { ditherForThermal } from '@/lib/kiosk/receipt-canvas'
import type { FaceItem, FaceValue } from '@/lib/kiosk/expansion/face-value'
import { FACE_VOICES } from '@/lib/kiosk/expansion/face-value-lines'
import { loadImage, wrapLines } from '../../kx-canvas'
import { bandCrop, cropCanvas, headCrop, type FaceShot } from './fv-face'

export const DOTS_PER_CM = 80
const W = 512, L = 14, R = 462, INNER = R - L
const PIX = "'fv-pixel'", BODY = "'fv-body'"

export interface StripInput {
  value: FaceValue
  shot: FaceShot
  /** 옆모습(배경 지운 사진) — 못 찍었으면 비운다 */
  sides: HTMLCanvasElement[]
  ticket: string
  date: string
  qr?: { dataUrl: string; until: string } | null
}

const breath = () => new Promise<void>((ok) => window.setTimeout(ok, 16))

export async function loadStripFonts() {
  await Promise.all([`700 48px ${PIX}`, `400 24px ${PIX}`, `900 30px ${BODY}`, `500 22px ${BODY}`].map((f) => document.fonts.load(f, '얼굴값 가나다 123')))
}

/** 결과지 한 장. 돌려주는 캔버스의 높이가 곧 길이(÷ 80 = cm) */
export async function drawStrip({ value, shot, sides, ticket, date, qr }: StripInput): Promise<HTMLCanvasElement> {
  await loadStripFonts()
  const tall = document.createElement('canvas'); tall.width = W; tall.height = 14000
  const g = tall.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, tall.height)
  g.fillStyle = '#000'; g.textBaseline = 'top'
  let y = 20

  const text = (s: string, size: number, { weight = 500, font = BODY, x = L, width = INNER, lh = 1.42, gap = 0, align = 'left' as CanvasTextAlign, color = '#000' } = {}) => {
    g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align
    const lines = wrapLines(g, s, width)
    for (const line of lines) { g.fillText(line, align === 'center' ? x + width / 2 : align === 'right' ? x + width : x, y); y += Math.round(size * lh) }
    y += gap; g.fillStyle = '#000'; g.textAlign = 'left'
  }
  const rule = (h = 3) => { g.fillRect(L, y, INNER, h); y += h }
  const dash = () => { for (let x = L; x < R; x += 12) g.fillRect(x, y, 7, 2); y += 2 }
  const picture = (c: HTMLCanvasElement, x: number, tone = 165) => { g.drawImage(ditherForThermal(c, c.width, c.height, tone), x, y) }
  const pair = (label: string, body: string) => {
    g.font = `700 24px ${PIX}`; g.fillText(label, L, y + 2)
    text(body, 25, { x: L + 104, width: INNER - 104, gap: 12 })
  }

  // ── 머리
  g.font = `700 156px ${PIX}`
  const mark = '얼굴값', mw = g.measureText(mark).width
  g.save(); g.translate(L, y); g.scale(INNER / mw, 1); g.fillText(mark, 0, 0); g.restore()
  y += 172
  rule(6); y += 10
  g.font = `400 24px ${PIX}`
  g.fillText(`No.${ticket}`, L, y); g.textAlign = 'right'; g.fillText(date, R, y); g.textAlign = 'left'; y += 34
  g.fillText('봐 준 사람', L, y); g.textAlign = 'right'; g.fillText(FACE_VOICES[value.voice].name, R, y); g.textAlign = 'left'; y += 34
  g.fillText('잰 곳', L, y); g.textAlign = 'right'; g.fillText(`${value.measured}군데`, R, y); g.textAlign = 'left'; y += 42

  const head = cropCanvas(shot.photo, headCrop(shot, 1.16), INNER)
  picture(head, L, 170); y += head.height + 14
  if (sides.length) {
    const gap = 12, w = Math.floor((INNER - gap) / 2)
    let h = 0
    sides.slice(0, 2).forEach((side, i) => { const c = cropCanvas(side, { x: side.width * 0.1, y: side.height * 0.06, w: side.width * 0.8, h: side.height * 0.7 }, w); picture(c, L + i * (w + gap), 170); h = Math.max(h, c.height) })
    y += h + 34
  }
  text(value.title, 60, { weight: 700, font: PIX, lh: 1.18, gap: 12 })
  // 얼굴값 — 위쪽만 사진으로 찍어도 들어오게 맨 위에도 찍는다
  const price = () => {
    rule(3); y += 12
    g.font = `400 26px ${PIX}`; g.fillText('얼굴값', L, y + 14)
    g.font = `700 40px ${PIX}`; g.textAlign = 'right'; g.fillText('매길 수 없음', R, y + 2); g.textAlign = 'left'
    y += 60; rule(3); y += 24
  }
  price()

  // ── 이마에서 턱까지
  const section = (it: FaceItem, i: number) => {
    rule(6); y += 14
    g.font = `700 72px ${PIX}`; g.fillText(it.name, L, y)
    g.textAlign = 'right'; g.font = `400 24px ${PIX}`; g.fillText(`${i + 1}/${value.items.length}`, R, y + 4)
    g.font = `900 25px ${BODY}`; g.fillText(it.type, R, y + 42); g.textAlign = 'left'
    y += 90
    const crop = cropCanvas(shot.photo, bandCrop(shot, it.band), INNER)
    picture(crop, L); y += crop.height + 12
    for (const line of it.observe) { g.fillRect(L, y + 9, 8, 8); text(line, 23, { weight: 700, x: L + 18, width: INNER - 18, lh: 1.34 }) }
    y += 14
    // 읽어 주는 사람의 말 — 검은 바탕에 흰 글씨
    if (it.say) {
      g.font = `800 31px ${BODY}`
      const lines = wrapLines(g, it.say, INNER - 40), h = lines.length * 43 + 34
      g.fillRect(L, y, INNER, h); g.beginPath(); g.moveTo(L + 34, y + h - 1); g.lineTo(L + 34, y + h + 20); g.lineTo(L + 62, y + h - 1); g.fill()
      g.fillStyle = '#fff'; lines.forEach((line, n) => g.fillText(line, L + 20, y + 19 + n * 43)); g.fillStyle = '#000'
      y += h + 32
    }
    text(it.reading, 27, { gap: 16, lh: 1.46 })
    if (it.plus) pair('잘 맞음', it.plus)
    if (it.tip) pair('한마디', it.tip)
    y += 16
  }
  // 칸마다 한 숨 쉰다 — 그리는 동안에도 화면이 멈추지 않게
  for (const [i, item] of value.items.entries()) { await breath(); section(item, i) }
  await breath()

  // ── 합계
  rule(6); y += 14
  text('합계', 72, { weight: 700, font: PIX, lh: 1.2, gap: 6 })
  pair('얼굴형', value.shape.name)
  text(value.shape.reading, 27, { gap: 16, lh: 1.46 })
  dash(); y += 14
  text(value.shape.say, 31, { weight: 800, lh: 1.38, gap: 14 })
  price()

  // 도장
  const stamp = FACE_VOICES[value.voice].stamp
  g.save(); g.translate(R - 110, y + 62); g.rotate(-0.12); g.lineWidth = 6; g.strokeRect(-104, -44, 208, 88)
  g.font = `700 36px ${PIX}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(stamp, 0, 2); g.restore(); g.textBaseline = 'top'; g.textAlign = 'left'
  if (qr) {
    const img = await loadImage(qr.dataUrl)
    g.imageSmoothingEnabled = false; g.drawImage(img, L - 6, y, 200, 200); g.imageSmoothingEnabled = true
    const keep = y; y += 128
    text(`휴대폰으로 받기\n${qr.until}`, 22, { weight: 700, x: L + 206, width: INNER - 206, lh: 1.4 })
    y = keep + 214
  } else y += 136
  text('재미로 보는 관상이에요', 22, { gap: 30 })

  // ── 자 — 실제 길이
  const total = y
  g.fillRect(R + 16, 0, 2, total)
  for (let cm = 1; cm * DOTS_PER_CM < total - 10; cm++) {
    const ty = cm * DOTS_PER_CM, ten = cm % 10 === 0, five = cm % 5 === 0
    g.fillRect(R + 16, ty - 1, ten ? 34 : five ? 24 : 14, ten ? 4 : 2)
    if (ten) { g.font = `700 24px ${PIX}`; g.save(); g.translate(R + 24, ty - 8); g.rotate(-Math.PI / 2); g.fillText(`${cm}cm`, 0, 0); g.restore() }
  }

  const out = document.createElement('canvas'); out.width = W; out.height = total
  out.getContext('2d')!.drawImage(tall, 0, 0)
  tall.width = tall.height = 0
  return out
}
