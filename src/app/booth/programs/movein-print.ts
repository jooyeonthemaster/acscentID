// MOVE IN! 입주 기념사진 인화 2종(4×6 1200×1800) — print-designs.ts 에서 떼어 냄(2026-12-03).
// 2026-12-08 2차 다시 디자인(주거복지대전_인화디자인_2차 · 목업 ~/Downloads/포토부스_리디자인_목업/1_MOVEIN_개선안 A · B안):
//   1차(우리 집 잡지 · 입주 증명서 — 큰 제호 · 바코드 · 특집 줄 · 표 · 도장)가 여전히 장식이 많다 → 「사진이 주인공, 글자는 작은 제호 + 큰 숫자 하나」.
//   ① 에디토리얼 홈 — 크림 바탕(#F3EFE7). 합성 사진을 위 1200×1380 에 꽉(사람 중심 · 잘린 가슴 끝은 칸 밖), 사진 위 작은 글 둘
//      (왼쪽 위 「M O V E  I N」 Bodoni 60 · 오른쪽 위 「No.1216」 30 — 밝은 자리면 먹색), 아래 띠(420px)에 큰 날짜 「12.16」 Wanted 192 남색 +
//      「2026 · WED」, 오른쪽 맞춤으로 「우리 집 첫날」(마루부리 52) · 집 이름(30) · AI 한 줄 축하(나눔손글씨 펜 52 남색, 두 줄 안).
//   ② 우리 집 문패 — 흰 종이(#FBFAF7) 위 사진(60, 60, 1080×1320), 사진 왼쪽 아래에 겹친 문패 「1216호」(찍은 날 월일 = 호수, 집 종류마다 문패 색),
//      아래 손글씨 한 줄 축하(펜 80 → 56, 두 줄 안), 맨 아래 「2026. 12. 16 입주 · 집 이름」 · 「MOVE IN」.
//   두 원판 모두 사진 칸에 인화 톤(housing-print-kit printTone · TONES)을 마지막에 한 번.
// 글자는 30px 아래로 줄지 않는다. 행사 이름 · 기관 로고 · 바코드 · 표 · 도장은 넣지 않는다.
import type { Design } from './print-designs'
import { PH, PW, TONES, bodoni, dateParts, inkFor, maru, mmdd, pen, printTone, reportPhoto, tracking, wanted } from './housing-print-kit'
import { moveInLayersFor, type MoveInLayers } from './movein-layers'

type Ctx = CanvasRenderingContext2D
type Pic = HTMLImageElement | HTMLCanvasElement

/** 남색 — 큰 날짜 · 손글씨 */
const NAVY = '#1E2D4A'
const GREY = '#4a4a4a'
const FALLBACK = '새 보금자리에서 맞는 첫날을 축하해요'
const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
/** 집 종류마다 문패 색(② 우리 집 문패) — 나머지는 차콜 */
const PLATE: Record<string, string> = { apartment: '#2B2B2B', hanok: '#3B2A1E', country: '#2F4A3A', villa: '#1E2D4A' }

const size = (pic: Pic) => (pic instanceof HTMLImageElement ? [pic.naturalWidth, pic.naturalHeight] : [pic.width, pic.height])

/** 합성 원판(1200×1800 좌표)에서 frame 비율로 자를 자리 — 머리 위 여백을 두고, 잘린 가슴 끝(box.y1)은 칸 밖에. 사람이 없으면 위 42% 기준 */
function sourceRect(pic: Pic, box: MoveInLayers['box'] | null, aspect: number, headAt: number) {
  const [iw, ih] = size(pic)
  const k = iw / PW // 합성 원판 좌표 → 그림 픽셀
  const w = PW, h = Math.min(PH, w / aspect)
  let y: number
  if (box) {
    const maxY = Math.min(PH, box.y1 - 10) - h
    y = Math.max(0, Math.min(maxY, box.y0 - h * headAt))
  } else y = Math.max(0, Math.min(PH - h, PH * 0.42 - h * 0.45))
  return { x: 0, y: y * k, w: w * k, h: Math.min(ih - y * k, h * k) }
}

/** 손글씨 줄 나누기 — 띄어쓰기에서 나누고 max → min 으로 줄여 maxLines 안에. 그래도 넘치면 마지막 줄 끝을 「…」로 */
function penLines(ctx: Ctx, text: string, maxW: number, max: number, min: number, maxLines: number): { lines: string[]; px: number } {
  const split = (px: number) => {
    ctx.font = pen(px)
    const words = text.split(' ')
    const lines: string[] = []
    let cur = ''
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w
      if (ctx.measureText(next).width <= maxW || !cur) cur = next
      else { lines.push(cur); cur = w }
    }
    if (cur) lines.push(cur)
    return lines
  }
  for (let px = max; px >= min; px -= 2) {
    const lines = split(px)
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxW)) return { lines, px }
  }
  const lines = split(min).slice(0, maxLines)
  const last = lines.length - 1
  while (lines[last].length > 1 && ctx.measureText(`${lines[last]}…`).width > maxW) lines[last] = lines[last].slice(0, -1)
  lines[last] = `${lines[last].replace(/[\s,.]+$/, '')}…`
  return { lines, px: min }
}

/** ① 에디토리얼 홈 */
const editorial: Design = (ctx, { result, labels, comment }) => {
  const now = new Date()
  const { y, m, d } = dateParts(now)
  ctx.fillStyle = '#F3EFE7'; ctx.fillRect(0, 0, PW, PH)

  // 사진 — 위 1200×1380 꽉
  const FH = 1380
  const s = sourceRect(result, moveInLayersFor(result)?.box ?? null, PW / FH, 0.3)
  ctx.drawImage(result, s.x, s.y, s.w, s.h, 0, 0, PW, FH)
  printTone(ctx, 0, 0, PW, FH, TONES.editorial)
  reportPhoto('합성 사진', 0, 0, PW, FH)

  // 사진 위 작은 글 둘 — 그 자리 밝기로 흰색(옅은 그림자) / 먹
  ctx.font = bodoni(60, 400); tracking(ctx, 19)
  const mast = 'MOVE IN'
  const mm = ctx.measureText(mast)
  const base = 76 + mm.actualBoundingBoxAscent
  ctx.font = bodoni(30, 500); tracking(ctx, 6)
  const no = `No.${mmdd(now)}`
  const nw = ctx.measureText(no).width
  // 글 하나씩 그 자리 밝기를 재서 흰색(옅은 그림자) / 먹
  const put = (text: string, font: string, track: number, x: number, yb: number, box: { x: number; y: number; w: number; h: number }, align: CanvasTextAlign) => {
    const ink = inkFor(ctx, [box], '#1a1a1a')
    ctx.save()
    if (ink.light) { ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 1 }
    ctx.fillStyle = ink.color; ctx.textBaseline = 'alphabetic'; ctx.font = font; tracking(ctx, track); ctx.textAlign = align
    ctx.fillText(text, x, yb)
    ctx.restore()
  }
  put(mast, bodoni(60, 400), 19, 80, base, { x: 80, y: 76, w: mm.width, h: mm.actualBoundingBoxAscent }, 'left')
  put(no, bodoni(30, 500), 6, PW - 80 + 6, base - 6, { x: PW - 80 - nw, y: base - 30, w: nw, h: 24 }, 'right') // 자간이 끝 글자 뒤에도 붙는다 — 오른쪽 끝을 맞춘다
  tracking(ctx, 0); ctx.textAlign = 'left'

  // 아래 띠 — 왼쪽 큰 날짜 · 연도 요일
  const top = FH + 52
  ctx.fillStyle = NAVY; ctx.font = wanted(192, 700); tracking(ctx, -7.7)
  const date = `${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`
  const dm = ctx.measureText(date)
  const dateBase = top + dm.actualBoundingBoxAscent
  ctx.fillText(date, 80 - 4, dateBase)
  ctx.font = wanted(30, 700); tracking(ctx, 7.2)
  ctx.fillText(`${y} · ${DAYS[now.getDay()]}`, 80, dateBase + 84)
  tracking(ctx, 0)

  // 오른쪽 맞춤 — 우리 집 첫날 · 집 이름 · 손글씨 한 줄 축하(두 줄 안)
  const R = PW - 80, L = 80 + dm.width + 56
  ctx.textAlign = 'right'
  ctx.font = maru(52, 600); ctx.fillStyle = '#1a1a1a'
  ctx.fillText('우리 집 첫날', R, 1500)
  ctx.font = wanted(30, 500); ctx.fillStyle = GREY
  ctx.fillText(labels.home ?? '우리 집', R, 1555)
  const note = penLines(ctx, comment?.trim() || FALLBACK, R - L, 52, 38, 2)
  ctx.font = pen(note.px); ctx.fillStyle = NAVY
  note.lines.forEach((l, i) => ctx.fillText(l, R, 1625 + i * note.px * 1.04))
  ctx.textAlign = 'left'
}

/** ② 우리 집 문패 */
const nameplate: Design = (ctx, { result, choices, labels, comment }) => {
  const now = new Date()
  const { y, m, d } = dateParts(now)
  ctx.fillStyle = '#FBFAF7'; ctx.fillRect(0, 0, PW, PH)

  // 사진 (60, 60, 1080×1320)
  const fx = 60, fy = 60, fw = 1080, fh = 1320
  const layers = moveInLayersFor(result)
  const s = sourceRect(result, layers?.box ?? null, fw / fh, 0.26)
  ctx.drawImage(result, s.x, s.y, s.w, s.h, fx, fy, fw, fh)
  printTone(ctx, fx, fy, fw, fh, TONES.nameplate)
  reportPhoto('합성 사진', fx, fy, fw, fh)

  // 문패 — 사진 왼쪽 아래에 겹쳐, 아래로 떨어지는 그림자 · 안쪽 4px 테두리. 얼굴(턱 아래 조금까지)을 가리면 오른쪽 아래 → 왼쪽 조금 아래(사진 끝에 걸치게)
  const pw = 380, ph = 152
  const [iw] = size(result), k = iw / PW, z = fw / (s.w / k)
  const faces = (layers?.faces ?? []).map((f) => ({ x0: fx + (f.x0 - s.x / k) * z, y0: fy + (f.y0 - s.y / k) * z, x1: fx + (f.x1 - s.x / k) * z, y1: fy + (f.y1 - s.y / k) * z + (f.y1 - f.y0) * z * 0.15 }))
  const hits = (x: number, y: number) => faces.some((f) => f.x0 < x + pw && f.x1 > x && f.y0 < y + ph && f.y1 > y)
  const spot = ([[108, 1180], [PW - 108 - pw, 1180], [108, 1268], [PW - 108 - pw, 1268]] as const).find(([x, y]) => !hits(x, y)) ?? [108, 1268]
  const [px, py] = spot
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.38)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 10
  ctx.fillStyle = PLATE[choices.home ?? ''] ?? PLATE.apartment
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 16); ctx.fill()
  ctx.restore()
  ctx.strokeStyle = GREY; ctx.lineWidth = 4
  ctx.beginPath(); ctx.roundRect(px + 10, py + 10, pw - 20, ph - 20, 10); ctx.stroke()
  const num = mmdd(now)
  ctx.font = wanted(88, 600); tracking(ctx, 5.3)
  const nm = ctx.measureText(num)
  ctx.font = wanted(40, 600); tracking(ctx, 0)
  const hw = ctx.measureText('호').width
  const tw = nm.width - 5.3 + 14 + hw
  const nx = px + (pw - tw) / 2, nb = py + ph / 2 + nm.actualBoundingBoxAscent / 2
  ctx.fillStyle = '#F2EBDD'; ctx.textBaseline = 'alphabetic'
  ctx.font = wanted(88, 600); tracking(ctx, 5.3); ctx.fillText(num, nx, nb)
  ctx.font = wanted(40, 600); tracking(ctx, 0); ctx.fillText('호', nx + nm.width - 5.3 + 14, nb)

  // 손글씨 한 줄 축하 — 80 → 56, 두 줄 안
  const note = penLines(ctx, comment?.trim() || FALLBACK, PW - 160, 80, 56, 2)
  ctx.font = pen(note.px); ctx.fillStyle = '#222'
  note.lines.forEach((l, i) => ctx.fillText(l, 80, 1444 + note.px * 0.78 + i * note.px * 1.04))

  // 맨 아래 — 날짜 · 집 이름(왼쪽), MOVE IN(오른쪽)
  const bb = PH - 72
  ctx.font = wanted(30, 500); ctx.fillStyle = GREY
  ctx.fillText(`${y}. ${m}. ${d} 입주 · ${labels.home ?? '우리 집'}`, 80, bb)
  ctx.font = bodoni(36, 400); tracking(ctx, 10.8); ctx.fillStyle = '#222'; ctx.textAlign = 'right'
  ctx.fillText('MOVE IN', PW - 80 + 10.8, bb)
  tracking(ctx, 0); ctx.textAlign = 'left'
}

export const MOVEIN_DESIGNS: [Design, Design] = [editorial, nameplate]
