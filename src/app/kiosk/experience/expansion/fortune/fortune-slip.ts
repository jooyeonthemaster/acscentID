'use client'

// 운세지 — 영수증(감열지 흑백 · 폭 512점)과 휴대폰으로 받는 카드(같은 배치를 2배로 · 스킨 색)를 한 그리기로 만든다.
//   RETRO: 자판기 티켓 — 검은 머리띠(양옆 티켓 홈) · 「제 37번」 알약 테 · 별 터짐 속 큰 등급 · 항목 라벨은 검은 칸 · 행운 세 칸 · 바코드 모양 띠 · 톱니 끝
//   SANGTONG: 산가지 · 전통 테두리 — 겹줄 광곽 · 위아래 번개무늬(뇌문) 띠 · 산가지 괘 세 칸(토정비결 인화물의 rodBox) · 큰 등급 + 도장 · 괘 표 같은 칸
// 담는 것: 번호 · 큰 등급 · (막대 잡기 별) · 총평 · 항목별 운세 여섯 · 행운의 색 · 물건 · 숫자 · (금빛 막대 덤 행운) · 덕담 한 줄 · (경품 당첨과 확인 코드) · 날짜 · 휴대폰으로 받기 QR.
// 감열지에서 또렷하게: 순흑 · 순백만, 가장 작은 글자 17점, 가는 선은 2점 이상(겹줄 안쪽 선만 1.5). 설명: docs/kiosk-fortune.md

import { FORTUNE_AREA_IDS, FORTUNE_AREAS, FORTUNE_CATCH, FORTUNE_GRADES, FORTUNE_TOPICS, type FortuneCatch, type FortuneStick, type FortuneTopic } from '@/lib/kiosk/expansion/fortune-data'
import { rodNumbers, type FortuneSkin } from '@/lib/kiosk/expansion/fortune'
import { rodBox } from '@/app/booth/programs/tojeong-print'
import { kxFontFamily, wrapLines } from '../../kx-canvas'
import type { KxReceipt, KxReceiptQr } from '../../kx-receipt'

export interface FortuneSlipInput {
  stick: FortuneStick
  skin: FortuneSkin
  topic: FortuneTopic | null
  /** 덕담 한 줄(AI 또는 미리 쓴 것) */
  line: string
  prize: { code: string } | null
  date: Date
  /** 막대 잡기 솜씨(게임을 껐으면 없음) — 별 도장 */
  caught?: FortuneCatch | null
  /** 금빛 막대를 잡았을 때의 덤 행운 한 줄 */
  bonus?: string | null
  /** 흉 액막이를 마쳤다 — 「액땜 완료」 도장 */
  charm?: boolean
}

const W = 512
const M = 26
// Impact 는 윈도 · 맥에만 있다 — 안드로이드 키오스크는 저장소의 검은고딕(ft-black)으로
const IMPACT = "Impact, 'ft-black', 'Arial Narrow', sans-serif"
const EULJIRO = "'ft-euljiro'"
const SONG = "'ft-song'"
const GOWUN = "'ft-gowun'"
const SERIF = "'Noto Serif KR', 'AppleMyungjo', Batang, serif"

/** 화면 CSS(fortune.css)와 같은 이름 · 같은 파일 — 캔버스는 FontFace 로 먼저 받는다 */
const FACES: [string, string, string][] = [
  ['ft-euljiro', '/fonts/ui/bm-euljiro/400.woff2', '400'],
  ['ft-black', '/fonts/ui/black-han-sans/400.woff2', '400'],
  ['ft-song', '/fonts/brush/song-myung.woff2', '400'],
  ['ft-gowun', '/fonts/card/gowun-batang-400.woff2', '400'],
  ['ft-gowun', '/fonts/card/gowun-batang-700.woff2', '700'],
]
let fontsLoading: Promise<void> | null = null
export function loadSlipFonts(): Promise<void> {
  fontsLoading ??= Promise.all(FACES.map(async ([family, url, weight]) => {
    try {
      const face = new FontFace(family, `url(${url})`, { weight })
      document.fonts.add(await face.load())
    } catch { /* 기본 글꼴로 */ }
  })).then(() => undefined)
  return fontsLoading
}

interface Palette { paper: string; ink: string; soft: string; accent: string; onAccent: string; second: string }
function palette(skin: FortuneSkin, mono: boolean): Palette {
  if (mono) return { paper: '#fff', ink: '#000', soft: '#000', accent: '#000', onAccent: '#fff', second: '#000' }
  return skin === 'retro'
    ? { paper: '#fff8ea', ink: '#2a1a17', soft: '#6b5048', accent: '#c4232f', onAccent: '#fff8ea', second: '#2f8f78' }
    : { paper: '#f6ecd6', ink: '#2a1510', soft: '#6a4a3a', accent: '#9c1a1d', onAccent: '#f6ecd6', second: '#1f6b55' }
}

const dateText = (d: Date) => new Intl.DateTimeFormat('ko', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' }).format(d)

/**
 * 운세지 한 장 — mono 면 영수증(폭 512점), 아니면 휴대폰 카드(scale 배, 스킨 색).
 * qr 는 영수증에만(휴대폰 카드에는 넣지 않는다).
 */
export async function drawFortuneSlip(input: FortuneSlipInput, { mono, scale = 1, qr = null, stamp }: { mono: boolean; scale?: number; qr?: KxReceiptQr | null; stamp?: string }): Promise<HTMLCanvasElement> {
  await loadSlipFonts()
  const family = kxFontFamily()
  const SANS = family
  const P = palette(input.skin, mono)
  const retro = input.skin === 'retro'
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(3400 * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.fillStyle = P.paper
  ctx.fillRect(0, 0, W, 3400)
  ctx.textBaseline = 'top'
  const inner = W - M * 2
  let y = retro ? 18 : 30

  const font = (weight: number | string, size: number, face: string) => `${weight} ${size}px ${face}, ${SANS}`
  const text = (value: string, size: number, weight: number | string, face: string, { center = true, color = P.ink, gap = 8, width = inner, x = M, line = 1.4, spacing = 0 }: { center?: boolean; color?: string; gap?: number; width?: number; x?: number; line?: number; spacing?: number } = {}) => {
    ctx.font = font(weight, size, face)
    ctx.fillStyle = color
    ctx.letterSpacing = `${spacing}px`
    ctx.textAlign = center ? 'center' : 'left'
    for (const l of wrapLines(ctx, value, width)) { ctx.fillText(l, center ? x + width / 2 : x, y); y += Math.round(size * line) }
    ctx.letterSpacing = '0px'
    y += gap
  }
  const dashes = (gap = 14, color = P.ink) => { ctx.fillStyle = color; for (let x = M; x < W - M; x += 11) ctx.fillRect(x, y, 6, 2); y += 2 + gap }
  const box = (x: number, by: number, w: number, h: number, line: number, color = P.ink, r = 0) => {
    ctx.strokeStyle = color; ctx.lineWidth = line
    ctx.beginPath(); ctx.roundRect(x + line / 2, by + line / 2, w - line, h - line, r); ctx.stroke()
  }
  // 뇌문(번개무늬) 띠 — 산통 스킨 위아래
  const meander = (top: number, h = 20) => {
    ctx.strokeStyle = P.second === '#000' ? P.ink : P.accent; ctx.lineWidth = 2.5
    ctx.strokeRect(M + 1, top, inner - 2, h)
    const u = h - 6, y0 = top + 3
    ctx.beginPath()
    for (let x = M + 6; x + u <= W - M - 6; x += u + 4) {
      ctx.moveTo(x, y0 + u); ctx.lineTo(x, y0); ctx.lineTo(x + u, y0); ctx.lineTo(x + u, y0 + u); ctx.lineTo(x + u * 0.3, y0 + u); ctx.lineTo(x + u * 0.3, y0 + u * 0.35); ctx.lineTo(x + u * 0.7, y0 + u * 0.35)
    }
    ctx.stroke()
  }
  const starburst = (cx: number, cy: number, r: number, spikes: number) => {
    ctx.beginPath()
    for (let i = 0; i < spikes * 2; i++) {
      const a = (Math.PI * i) / spikes - Math.PI / 2, rr = i % 2 ? r * 0.82 : r
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
    }
    ctx.closePath()
  }
  const grade = FORTUNE_GRADES[input.stick.grade]

  // ───── 머리 ─────
  if (retro) {
    // 검은 머리띠 + 양옆 티켓 홈
    const h = 112
    ctx.fillStyle = P.ink === '#000' ? '#000' : P.accent
    ctx.beginPath(); ctx.roundRect(M, y, inner, h, 12); ctx.fill()
    ctx.fillStyle = P.paper
    for (const x of [M, W - M]) { ctx.beginPath(); ctx.arc(x, y + h / 2, 13, 0, Math.PI * 2); ctx.fill() }
    ctx.fillStyle = P.onAccent; ctx.textAlign = 'center'
    ctx.font = `400 66px ${IMPACT}`; ctx.letterSpacing = '3px'; ctx.fillText('LUCKY!', W / 2, y + 10); ctx.letterSpacing = '0px'
    ctx.font = font(400, 21, EULJIRO); ctx.fillText('★ 오늘의 운세 뽑기 티켓 ★', W / 2, y + 80)
    y += h + 18
    // 제 37번 — 알약 테
    ctx.font = font(400, 40, EULJIRO)
    const label = `제 ${input.stick.no}번`, lw = ctx.measureText(label).width + 64
    box((W - lw) / 2, y, lw, 62, 3, P.ink, 31); box((W - lw) / 2 + 6, y + 6, lw - 12, 50, 1.5, P.ink, 25)
    ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.fillText(label, W / 2, y + 12)
    y += 62 + 14
    // 별 터짐 속 큰 등급
    const r = 96, cy = y + r + 4
    starburst(W / 2, cy, r, 18)
    if (mono) { ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.stroke(); starburst(W / 2, cy, r - 10, 18); ctx.lineWidth = 1.5; ctx.stroke() }
    else { ctx.fillStyle = P.accent; ctx.fill(); starburst(W / 2, cy, r - 10, 18); ctx.lineWidth = 2; ctx.strokeStyle = P.onAccent; ctx.stroke() }
    const gsize = grade.label.length > 1 ? 74 : 104
    ctx.font = font(400, gsize, EULJIRO); ctx.fillStyle = mono ? '#000' : P.onAccent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(grade.label, W / 2, cy + 4); ctx.textBaseline = 'top'
    y = cy + r + 12
    text(grade.note, 19, 700, SANS, { color: P.soft, gap: 12 })
  } else {
    meander(y)
    y += 20 + 18
    text('오늘의 운세', 50, 400, SONG, { gap: 0, spacing: 4 })
    text('산통을 흔들어 뽑은 산가지', 18, 400, GOWUN, { color: P.soft, gap: 14 })
    // 산가지 괘 세 칸 — 막대 번호로 정한 上 · 中 · 下(그림일 뿐 뜻은 없다)
    const nums = rodNumbers(input.stick.no)
    const gap = 12, bw = (inner - 40 - gap * 2) / 3, bh = 92, bx = M + 20
    ;['상', '중', '하'].forEach((label, i) => {
      const x = bx + i * (bw + gap)
      rodBox(ctx, x, y + 26, bw, bh, nums[i], mono ? { ink: '#000', rod: '#000', numeral: '#000' } : { ink: P.ink, rod: '#3a2616', numeral: P.accent })
      ctx.textBaseline = 'top' // rodBox 는 글자 기준선을 alphabetic 으로 두고 나온다
      ctx.font = font(400, 19, SONG); ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.fillText(`${label}괘`, x + bw / 2, y)
    })
    y += 26 + bh + 18
    text(`제 ${input.stick.no}번 산가지`, 34, 400, SONG, { gap: 10 })
    // 큰 등급 + 도장(한자)
    const gy = y
    ctx.font = font(400, 112, SONG); ctx.fillStyle = mono ? '#000' : P.accent; ctx.textAlign = 'center'
    const gw = ctx.measureText(grade.label).width
    ctx.fillText(grade.label, W / 2 - 34, gy)
    const sx = W / 2 - 34 + gw / 2 + 18, sy = gy + 26, ss = 66
    ctx.save(); ctx.translate(sx + ss / 2, sy + ss / 2); ctx.rotate(-0.06)
    ctx.fillStyle = mono ? '#000' : P.accent; ctx.fillRect(-ss / 2, -ss / 2, ss, ss)
    ctx.strokeStyle = mono ? '#fff' : P.paper; ctx.lineWidth = 2; ctx.strokeRect(-ss / 2 + 5, -ss / 2 + 5, ss - 10, ss - 10)
    ctx.fillStyle = mono ? '#fff' : P.paper; ctx.textBaseline = 'middle'
    ctx.font = `900 ${grade.hanja.length > 1 ? 26 : 40}px ${SERIF}`
    if (grade.hanja.length > 1) { ctx.fillText(grade.hanja[0], 0, -13); ctx.fillText(grade.hanja[1], 0, 15) } else ctx.fillText(grade.hanja, 0, 2)
    ctx.restore(); ctx.textBaseline = 'top'
    y = gy + 126
    text(grade.note, 19, 700, GOWUN, { color: P.soft, gap: 12 })
  }

  // ───── 액땜 완료 도장(흉 액막이) ─────
  if (input.charm) {
    const top = y, h = 96, sw = 92
    // 왼쪽 네모 도장(액땜 · 완료) + 오른쪽 한 줄
    const sx = M + 6
    ctx.save(); ctx.translate(sx + sw / 2, top + h / 2); ctx.rotate(-0.05)
    ctx.fillStyle = mono ? '#000' : P.accent; ctx.fillRect(-sw / 2, -sw / 2 + 2, sw, sw - 4)
    ctx.strokeStyle = mono ? '#fff' : P.paper; ctx.lineWidth = 2.5; ctx.strokeRect(-sw / 2 + 6, -sw / 2 + 8, sw - 12, sw - 16)
    ctx.fillStyle = mono ? '#fff' : P.paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.font = font(400, 30, retro ? EULJIRO : SONG); ctx.fillText('액땜', 0, -15); ctx.fillText('완료', 0, 19)
    ctx.restore(); ctx.textBaseline = 'top'
    const tx = sx + sw + 16, tw = W - M - tx
    box(tx - 6, top + 4, tw + 6, h - 8, 2.5, P.ink, retro ? 10 : 0)
    y = top + 16
    text('먹구름을 걷어 냈어요', 21, 800, retro ? SANS : GOWUN, { center: false, x: tx + 6, width: tw - 12, gap: 4 })
    text('조심하면 지나가는 운 — 웃으며 지나가요', 17, 600, retro ? SANS : GOWUN, { center: false, x: tx + 6, width: tw - 12, gap: 0, line: 1.35 })
    y = top + h + 12
  }

  // ───── 막대 잡기 별 ─────
  if (input.caught) {
    const c = FORTUNE_CATCH[input.caught]
    text(`막대 잡기 ${c.label}  ${'★'.repeat(c.stars)}${'☆'.repeat(3 - c.stars)}`, 20, 800, retro ? SANS : GOWUN, { gap: 10, spacing: 1 })
  }

  // ───── 총평 ─────
  dashes(14)
  text(input.stick.summary, 24, retro ? 800 : 700, retro ? SANS : GOWUN, { gap: 12, line: 1.45 })
  dashes(16)

  // ───── 항목별 운세 ─────
  const labelW = 92
  for (const area of FORTUNE_AREA_IDS) {
    const label = FORTUNE_AREAS[area]
    ctx.font = font(retro ? 600 : 700, 20, retro ? SANS : GOWUN)
    const lines = wrapLines(ctx, input.stick.lines[area], inner - labelW - 12)
    const h = Math.max(36, lines.length * 28 + 8)
    if (retro) {
      ctx.fillStyle = mono ? '#000' : P.second
      ctx.beginPath(); ctx.roundRect(M, y, labelW, 36, 8); ctx.fill()
      ctx.fillStyle = mono ? '#fff' : P.paper; ctx.font = font(400, label.length > 2 ? 18 : 21, EULJIRO); ctx.textAlign = 'center'; ctx.fillText(label, M + labelW / 2, y + (label.length > 2 ? 9 : 7))
    } else {
      box(M, y, labelW, 36, 2, P.ink); box(M + 4, y + 4, labelW - 8, 28, 1.5, P.ink)
      ctx.fillStyle = mono ? '#000' : P.accent; ctx.font = font(400, label.length > 2 ? 18 : 21, SONG); ctx.textAlign = 'center'; ctx.fillText(label, M + labelW / 2, y + (label.length > 2 ? 9 : 7))
    }
    ctx.fillStyle = P.ink; ctx.textAlign = 'left'; ctx.font = font(retro ? 600 : 700, 20, retro ? SANS : GOWUN)
    lines.forEach((l, i) => ctx.fillText(l, M + labelW + 12, y + 7 + i * 28))
    y += h + 10
  }
  y += 4

  // ───── 행운 ─────
  const cellW = (inner - 16) / 3, cellH = 92
  const lucky: [string, string][] = [['행운의 색', input.stick.lucky.color], ['행운의 물건', input.stick.lucky.item], ['행운의 숫자', String(input.stick.lucky.number)]]
  lucky.forEach(([label, value], i) => {
    const x = M + i * (cellW + 8)
    if (retro) box(x, y, cellW, cellH, 3, P.ink, 10)
    else { box(x, y, cellW, cellH, 2.5, P.ink); box(x + 5, y + 5, cellW - 10, cellH - 10, 1.5, P.ink) }
    ctx.textAlign = 'center'; ctx.fillStyle = retro ? P.ink : (mono ? '#000' : P.accent)
    ctx.font = font(retro ? 400 : 400, 17, retro ? EULJIRO : SONG); ctx.fillText(label, x + cellW / 2, y + 12)
    ctx.fillStyle = P.ink
    if (i === 2) { ctx.font = `400 46px ${IMPACT}`; ctx.fillText(value, x + cellW / 2, y + 34) }
    else {
      let size = 25
      ctx.font = font(800, size, retro ? SANS : GOWUN)
      while (ctx.measureText(value).width > cellW - 14 && size > 17) { size -= 1; ctx.font = font(800, size, retro ? SANS : GOWUN) }
      ctx.fillText(value, x + cellW / 2, y + 44)
    }
  })
  y += cellH + 18

  // ───── 금빛 막대 덤 행운 ─────
  if (input.bonus) {
    ctx.font = font(700, 21, retro ? SANS : GOWUN)
    const n = wrapLines(ctx, input.bonus, inner - 32).length
    const top = y, h = 18 + 26 + n * 30 + 12
    box(M, top, inner, h, 3, P.ink, retro ? 10 : 0)
    if (!retro) box(M + 5, top + 5, inner - 10, h - 10, 1.5, P.ink)
    y = top + 16
    text('★ 금빛 막대 덤 행운 ★', 18, 400, retro ? EULJIRO : SONG, { gap: 6, color: retro ? P.ink : (mono ? '#000' : P.accent) })
    text(input.bonus, 21, 700, retro ? SANS : GOWUN, { gap: 0, line: 1.43, width: inner - 32, x: M + 16 })
    y = top + h + 16
  }

  // ───── 덕담 ─────
  if (input.line) {
    dashes(12)
    const head = input.topic && input.topic !== 'any' ? `${FORTUNE_TOPICS[input.topic].label}에 건네는 덕담` : '오늘의 덕담'
    text(head, 18, 400, retro ? EULJIRO : SONG, { color: retro ? P.ink : (mono ? '#000' : P.accent), gap: 4 })
    text(input.line, 22, retro ? 700 : 400, retro ? SANS : SONG, { gap: 12, line: 1.45 })
  }

  // ───── 경품 ─────
  if (input.prize) {
    y += 4
    const top = y, h = 172
    ctx.fillStyle = mono ? '#000' : P.accent
    ctx.fillRect(M, top, inner, 50)
    ctx.fillStyle = mono ? '#fff' : P.onAccent; ctx.textAlign = 'center'; ctx.font = font(400, 30, retro ? EULJIRO : SONG); ctx.fillText('★ 경품 당첨 ★', W / 2, top + 9)
    box(M, top, inner, h, 5, mono ? '#000' : P.accent)
    y = top + 60
    text('직원에게 이 운세지를 보여 주세요', 21, 800, SANS, { gap: 4 })
    ctx.font = `400 46px ${IMPACT}`; ctx.fillStyle = P.ink; ctx.textAlign = 'center'; ctx.letterSpacing = '3px'; ctx.fillText(input.prize.code, W / 2, y); ctx.letterSpacing = '0px'
    y = top + h + 16
  }

  // ───── 휴대폰으로 받기 QR(영수증만) ─────
  if (qr) {
    dashes(14)
    text(qr.title, 24, 800, SANS, { gap: 6 })
    const QRCode = (await import('qrcode')).default
    const code = document.createElement('canvas')
    await QRCode.toCanvas(code, qr.url, { width: 210, margin: 1, color: { dark: '#000000', light: '#ffffff' } })
    ctx.drawImage(code, Math.round((W - code.width) / 2), y)
    y += code.height + 8
    text(qr.desc, 17, 600, SANS, { gap: 2 })
    text(qr.until, 17, 800, SANS, { gap: 10 })
  }

  // ───── 꼬리 ─────
  if (retro) {
    dashes(12)
    // 바코드 모양 띠(장식 — 읽히는 코드가 아니다)
    let x = M + 40
    const seed = input.stick.no * 7919
    for (let i = 0; x < W - M - 40; i++) { const w = 2 + ((seed >> (i % 13)) + i * 3) % 4; ctx.fillStyle = P.ink; ctx.fillRect(x, y, w, 44); x += w + 2 + (i * 5 + seed) % 3 }
    y += 50
    text(`TICKET No.${String(input.stick.no).padStart(3, '0')} · ${dateText(input.date)}`, 17, 700, SANS, { gap: 6 })
    if (stamp) text(stamp, 17, 500, SANS, { color: P.soft, gap: 8 })
    // 톱니 끝
    ctx.fillStyle = P.ink
    for (let x0 = M; x0 < W - M; x0 += 16) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + 8, y + 12); ctx.lineTo(x0 + 16, y); ctx.closePath(); ctx.fill() }
    y += 26
  } else {
    y += 2
    text(dateText(input.date), 18, 700, GOWUN, { gap: 4 })
    if (stamp) text(stamp, 17, 400, GOWUN, { color: P.soft, gap: 10 })
    meander(y)
    y += 20 + 16
    // 겹줄 광곽 — 머리 띠부터 꼬리 띠까지 둘레
    box(8, 12, W - 16, y - 16, 3.5, P.ink); box(15, 19, W - 30, y - 30, 1.5, P.ink)
    // 네 모서리 꺾쇠
    ctx.fillStyle = mono ? '#000' : P.accent
    for (const [cx, cy, sx, sy] of [[8, 12, 1, 1], [W - 8, 12, -1, 1], [8, y - 4, 1, -1], [W - 8, y - 4, -1, -1]] as const) { ctx.fillRect(cx, cy, 22 * sx, 6 * sy); ctx.fillRect(cx, cy, 6 * sx, 22 * sy) }
    y += 8
  }

  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = Math.round(y * scale)
  const o = out.getContext('2d')!
  o.drawImage(canvas, 0, 0)
  return out
}

/** 영수증 — kx-receipt 의 render 길(그림을 직접 그리는 체험)로 인쇄 · 미리보기에 그대로 쓰인다 */
export function fortuneReceipt(input: FortuneSlipInput): KxReceipt {
  return { tag: 'LUCKY!', title: '운세 뽑기', blocks: [], render: (qr, stamp) => drawFortuneSlip(input, { mono: true, qr, stamp }) }
}

/** 휴대폰으로 받는 카드 — 같은 배치를 2배 크기 · 스킨 색으로(JPG) */
export async function fortuneCardBlob(input: FortuneSlipInput): Promise<Blob> {
  const canvas = await drawFortuneSlip(input, { mono: false, scale: 2 })
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('운세지를 그리지 못했어요'))), 'image/jpeg', 0.9))
}
