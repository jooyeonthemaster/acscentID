// TONE! 퍼스널 컬러 — 찍은 컷 오리기(기기 안)와 4×6 세로 인화물(1200×1800, 300dpi) 세 가지. AI 그림 없음.
//   four   「컬러 네 컷」 — 네 컷의 배경이 저마다 내 베스트 컬러(유형표의 four). 아래에 유형 이름 · 색 여덟 · QR
//   card   「진단 카드」 — 대표 컷 + 잘 어울리는 색(이름) · 피하면 좋은 색 · 메이크업 · 헤어 · 패션 · 액세서리
//   poster 「컬러 포스터」 — 베스트 컬러 한 장에 대표 컷을 크게, 유형 이름이 사람 뒤에
// 사람은 찍은 픽셀 그대로(얼굴 · 피부색을 건드리지 않는다 — 색 진단이라 특히). 오리지 못한 컷은 찍은 사진을 그대로 쓴다.
// 여백 · QR 자리는 ANSAN 실물 시험 값(strip-print.ts 머리말 — 드라이버가 원판을 3~4% 키워 위아래 6~7mm · 좌우 4mm 가 잘린다).

import { cutoutWebcamPerson } from '@/lib/funground/cutout'
import { personalColorType, readableInk } from '@/lib/kiosk/color-types'
import { SEASON_KO, TONE_TYPES, type ToneStory } from '@/lib/booth/programs/tone'
import type { ToneScores } from '@/lib/booth/programs/tone-event'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'
import type { PersonalColorTypeId } from '@/types/analysis'
import { cover, fitText, P, rect, text, today } from './print-designs'
import { qrKeepLabel, type StripQr } from './strip-print'
import { renderToneCard } from './tone-card-print'

export interface ToneCut {
  /** 찍은 사진(3:4 세로) */
  shot: HTMLCanvasElement
  shotUrl: string
  /** 같은 크기의 투명 배경 사람 — 오리지 못했으면 null */
  person: HTMLCanvasElement | null
  personUrl: string | null
}
export interface ToneLook {
  typeId: PersonalColorTypeId
  story: ToneStory
  /** 네 컷에서 잰 눈금(온도 · 명도 · 선명도 · 대비) — 유형 쪽과 맞을 때만(tone-event.ts cardScores) */
  scores?: ToneScores | null
  /** 행사판 — 이 사람에게서 잰 근거 한 줄(tone-judge.ts basisLine) */
  basis?: string | null
  /** 행사판 결과지 번호 */
  serial?: number
  /** COLOR! AI 「베스트 컬러 화보」(3:4) — 있으면 결과지 아치 사진은 이것(없으면 찍은 컷) */
  portrait?: HTMLCanvasElement | null
}
export type ToneDesign = 'four' | 'card' | 'poster' | 'sheet-v' | 'sheet-h'
export const TONE_DESIGNS: { id: ToneDesign; name: string; note: string }[] = [
  { id: 'four', name: '컬러 네 컷', note: '네 가지 베스트 컬러 배경' },
  { id: 'card', name: '진단 카드', note: '색 이름과 스타일 안내' },
  { id: 'poster', name: '컬러 포스터', note: '한 장에 크게' },
]
/** COLOR!(catalog 'color') — 결과지 세로 · 가로(tone-card-print.ts) */
export const TONE_EVENT_DESIGNS: { id: ToneDesign; name: string; note: string }[] = [
  { id: 'sheet-v', name: '결과지 세로', note: '4×6 세로 한 장' },
  { id: 'sheet-h', name: '결과지 가로', note: '4×6 가로 한 장' },
]
export const isLandscape = (d: ToneDesign) => d === 'sheet-h'

const W = 1200, H = 1800, SIDE = 64, FOOT = 1716
const K = 'Pretendard, sans-serif'
const INK = '#17171a', SUB = '#77757a', PAPER = '#fbfaf8'

/** 카메라 원본 → 3:4 세로 가운데(긴 변 1440 까지) — 화면 카메라 칸에 보인 그대로 */
export function crop34(src: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width, h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const cw = Math.min(w, h * 0.75), ch = cw / 0.75, s = Math.min(1, 1440 / ch)
  const c = document.createElement('canvas'); c.width = Math.round(cw * s); c.height = Math.round(ch * s)
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'
  g.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height)
  return c
}

/** 사람 오리기(사진 크기 그대로) — 실패 · 사람이 너무 작음 · 크기가 달라진 결과(예비 방식)는 null */
export async function cutTone(shot: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  try {
    const { canvas, coverage } = await cutoutWebcamPerson(shot, { fullFrame: true })
    return coverage >= 0.06 && Math.abs(canvas.width / canvas.height - shot.width / shot.height) < 0.01 ? canvas : null
  } catch (error) {
    console.warn('[tone] 오리기 실패 — 찍은 사진 그대로 쓴다', error)
    return null
  }
}

/** 색 배경 + 사람 — 배경은 색 하나에 위쪽만 아주 옅은 빛(색이 달라 보이지 않게), 사람 뒤에 옅은 그림자 */
function onColor(ctx: CanvasRenderingContext2D, cut: ToneCut, hex: string, x: number, y: number, w: number, h: number, focusY = 0.3) {
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.fillStyle = hex; ctx.fillRect(x, y, w, h)
  if (cut.person) {
    const g = ctx.createRadialGradient(x + w / 2, y + h * 0.3, 0, x + w / 2, y + h * 0.3, h * 0.8)
    g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h)
    ctx.shadowColor = 'rgba(0,0,0,0.2)'; ctx.shadowBlur = 34; ctx.shadowOffsetY = 10
    cover(ctx, cut.person, x, y, w, h, focusY)
  } else cover(ctx, cut.shot, x, y, w, h, focusY)
  ctx.restore()
}

/** 어절 단위 줄바꿈 — maxLines 를 넘으면 글자를 줄인다 */
function paragraph(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxW: number, px: number, color: string, { weight = 500, lines: maxLines = 3, lead = 1.5 } = {}): number {
  let size = px, lines: string[] = []
  for (; size >= 18; size -= 1) {
    ctx.font = `${weight} ${size}px ${K}`
    lines = []
    let line = ''
    for (const word of value.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word } else line = next
    }
    if (line) lines.push(line)
    if (lines.length <= maxLines) break
  }
  lines.forEach((l, i) => text(ctx, l, x, y + i * size * lead, `${weight} ${size}px ${K}`, color, 'left'))
  return y + (lines.length - 1) * size * lead
}

/** 오른쪽 아래 받기 QR(인쇄본만) */
function foot(ctx: CanvasRenderingContext2D, qr: StripQr | null, ink: string, sub: string) {
  if (!qr) return
  const x = W - SIDE - PRINT_QR_BOX, y = FOOT - PRINT_QR_BOX
  drawPrintQr(ctx, qr, x, y, { radius: 6, ink: '#111111' })
  text(ctx, '휴대폰으로 받기', x - 18, y + PRINT_QR_BOX - 36, `700 22px ${K}`, ink, 'right')
  text(ctx, `${qrKeepLabel(qr)} 보관`, x - 18, y + PRINT_QR_BOX - 8, `500 19px ${K}`, sub, 'right')
}

const brand = (ctx: CanvasRenderingContext2D, x: number, y: number, color: string, sub: string) => {
  text(ctx, 'TONE!', x, y, `italic 900 40px ${P()}`, color, 'left')
  text(ctx, today(), x + 138, y, `500 21px ${K}`, sub, 'left')
}

function four(ctx: CanvasRenderingContext2D, look: ToneLook, cuts: ToneCut[], qr: StripQr | null) {
  const t = TONE_TYPES[look.typeId], color = personalColorType(look.typeId)
  rect(ctx, 0, 0, W, H, PAPER)
  const gap = 16, cw = (W - SIDE * 2 - gap) / 2, ch = 636, top = 76
  for (let i = 0; i < 4; i++) onColor(ctx, cuts[i % cuts.length], color.best[t.four[i]], SIDE + (i % 2) * (cw + gap), top + Math.floor(i / 2) * (ch + gap), cw, ch)
  const y = top + ch * 2 + gap
  fitText(ctx, t.en, SIDE - 4, y + 100, 700, 92, P(), INK, '900', 'left')
  text(ctx, `${t.ko} · ${look.story.title}`, SIDE, y + 150, `700 27px ${K}`, INK, 'left')
  const sw = 78
  color.best.forEach((hex, i) => { rect(ctx, SIDE + i * sw, y + 182, sw, 54, hex); if (readableInk(hex) === '#111111') { ctx.save(); ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.strokeRect(SIDE + i * sw + 0.5, y + 182.5, sw - 1, 53); ctx.restore() } })
  brand(ctx, SIDE, FOOT - 8, INK, SUB)
  foot(ctx, qr, INK, SUB)
}

function card(ctx: CanvasRenderingContext2D, look: ToneLook, main: ToneCut, qr: StripQr | null) {
  const t = TONE_TYPES[look.typeId], color = personalColorType(look.typeId), s = look.story
  rect(ctx, 0, 0, W, H, PAPER)
  const pw = 620, ph = 800, top = 76
  onColor(ctx, main, color.best[t.four[0]], SIDE, top, pw, ph)
  // 오른쪽 — 어울리는 색 여덟(색 위에 이름)
  const cx = SIDE + pw + 16, cw = W - SIDE - cx, rh = ph / 8
  color.best.forEach((hex, i) => {
    rect(ctx, cx, top + i * rh, cw, rh + 0.5, hex)
    text(ctx, t.bestNames[i], cx + 24, top + i * rh + rh / 2 + 9, `700 25px ${K}`, readableInk(hex), 'left')
  })
  let y = top + ph
  fitText(ctx, t.en, SIDE - 4, y + 108, 760, 96, P(), INK, '900', 'left')
  text(ctx, `${SEASON_KO[t.season]} · ${color.undertone === 'warm' ? '웜톤' : '쿨톤'}`, W - SIDE, y + 62, `700 24px ${K}`, SUB, 'right')
  text(ctx, t.ko, W - SIDE, y + 106, `800 38px ${K}`, INK, 'right')
  y = paragraph(ctx, s.summary, SIDE, y + 172, W - SIDE * 2, 27, INK, { lines: 3 })
  y += 46
  const colW = (W - SIDE * 2 - 48) / 2
  ;([['메이크업', s.makeup], ['헤어', s.hair], ['패션', s.fashion], ['액세서리', s.accessory]] as const).forEach(([label, value], i) => {
    const x = SIDE + (i % 2) * (colW + 48), by = y + Math.floor(i / 2) * 162
    rect(ctx, x, by, colW, 2, '#d9d6d2')
    text(ctx, label, x, by + 42, `800 24px ${K}`, INK, 'left')
    paragraph(ctx, value, x, by + 82, colW, 25, '#4a484d', { lines: 2 })
  })
  // 피하면 좋은 색 — 작은 칩
  const ay = FOOT - 106
  text(ctx, '피하면 좋은 색', SIDE, ay + 20, `700 21px ${K}`, SUB, 'left')
  color.avoid.forEach((hex, i) => { rect(ctx, SIDE + 150 + i * 58, ay - 6, 50, 34, hex); ctx.save(); ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.strokeRect(SIDE + 150.5 + i * 58, ay - 5.5, 49, 33); ctx.restore() })
  brand(ctx, SIDE, FOOT - 8, INK, SUB)
  foot(ctx, qr, INK, SUB)
}

/** 사람의 머리끝 — 위에서부터 비율(0~1). 작게 줄여 불투명한 첫 줄을 찾는다 */
function headTop(person: HTMLCanvasElement): number {
  const c = document.createElement('canvas'); c.width = 90; c.height = 120
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(person, 0, 0, 90, 120)
  const d = g.getImageData(0, 0, 90, 120).data
  for (let y = 0; y < 120; y++) { let n = 0; for (let x = 0; x < 90; x++) if (d[(y * 90 + x) * 4 + 3] > 128) n++; if (n >= 4) return y / 120 }
  return 0
}

function poster(ctx: CanvasRenderingContext2D, look: ToneLook, main: ToneCut, qr: StripQr | null) {
  const t = TONE_TYPES[look.typeId], color = personalColorType(look.typeId), hex = color.best[t.four[0]], ink = readableInk(hex)
  const sub = ink === '#111111' ? 'rgba(17,17,17,0.66)' : 'rgba(255,255,255,0.76)'
  rect(ctx, 0, 0, W, H, hex)
  const [a, b] = t.en.split(' ')
  const bandY = 1468
  // 사람 뒤 큰 글자(계절 · 톤) → 사람 → 아래 색 띠
  fitText(ctx, a, W / 2, 330, W - SIDE * 2, 300, P(), ink, '900')
  if (main.person) {
    ctx.save()
    ctx.beginPath(); ctx.rect(0, 0, W, bandY); ctx.clip()
    ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 12
    // 종이 너비보다 조금 크게(어깨가 종이 밖으로 이어지게) — 머리끝이 글자 가운데쯤, 아래는 색 띠까지 닿게
    const w = W + 16, h = (w * main.person.height) / main.person.width
    ctx.drawImage(main.person, -8, Math.max(bandY - h, 258 - headTop(main.person) * h), w, h)
    ctx.restore()
  } else { ctx.save(); ctx.beginPath(); ctx.rect(150, 400, 900, bandY - 400); ctx.clip(); cover(ctx, main.shot, 150, 400, 900, bandY - 400, 0.3); ctx.restore() }
  rect(ctx, 0, bandY, W, H - bandY, hex)
  const sw = W / 8
  color.best.forEach((c, i) => rect(ctx, i * sw, bandY, sw + 0.5, 44, c))
  text(ctx, b, SIDE - 2, bandY + 138, `italic 900 88px ${P()}`, ink, 'left')
  text(ctx, `${t.ko} · ${look.story.title}`, SIDE, bandY + 184, `700 26px ${K}`, ink, 'left')
  brand(ctx, SIDE, FOOT - 8, ink, sub)
  foot(ctx, qr, ink, sub)
}

/** 인화물 한 장 — main: 대표 컷 번호(card · poster) */
/** qr: 받기 QR · null 미리보기(결과지는 QR 자리만 그린다) · 'none' QR 없이 인쇄(받기 주소를 못 받았을 때) */
export function renderTone(design: ToneDesign, look: ToneLook, cuts: ToneCut[], main: number, qr: StripQr | 'none' | null = null): HTMLCanvasElement {
  if (design === 'sheet-v' || design === 'sheet-h') {
    const cut = cuts[main] ?? cuts[0]
    return renderToneCard(design === 'sheet-v' ? 'portrait' : 'landscape', { typeId: look.typeId, scores: look.scores ?? null, basis: look.basis ?? null, serial: look.serial ?? 1, shot: look.portrait ?? cut.shot, person: look.portrait ? null : cut.person, qr: qr === 'none' ? null : qr ?? 'slot' })
  }
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  const code = qr === 'none' ? null : qr
  if (design === 'four') four(ctx, look, cuts, code)
  else if (design === 'card') card(ctx, look, cuts[main] ?? cuts[0], code)
  else poster(ctx, look, cuts[main] ?? cuts[0], code)
  return canvas
}
