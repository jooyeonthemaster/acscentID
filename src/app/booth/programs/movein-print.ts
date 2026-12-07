// MOVE IN! 입주 기념사진 인화 2종(4×6 1200×1800) — print-designs.ts 에서 떼어 냄(2026-12-03).
// 2026-12-08 다시 디자인(주거복지대전_인화디자인_수정프롬프트_1208 · 공통 규칙 housing-print-kit.ts): 12/07 A안(매트 액자 · 가는 워드마크 · 띠)이 촌스럽다 →
//   ① 우리 집 잡지 — 합성 사진(1200×1800, movein-composite.ts)을 원판 전체에 깔고 위에 굵은 Bodoni 제호 MOVE IN!(폭 88%),
//      제호 아래 왼쪽에 표지 글 세 줄(호수 「2026 DEC · No.1216」 · 큰 제목 = 한 줄 축하 · 「특집 | ○○에서 맞는 첫날」), 사람 없는 아래 귀퉁이에 작은 바코드.
//      그리는 순서 배경 → 제호 → 오린 사람(movein-layers.ts) — 머리가 제호를 30% 넘게 가리면 제호를 앞에. 오리기 실패면 제호가 위.
//      제호 · 글 색은 그 자리 밝기를 재서(밝으면 쪽빛 · 먹, 어두우면 흰색), 중간 밝기면 위에서 사라지는 옅은 그늘.
//   ② 입주 증명서 — 크림 종이 · 쪽빛 겹줄 테두리 · 「입 주 증 명 서」 · 일련번호(끝 네 자리 = 찍은 시각) · 사람 중심으로 자른 큰 사진(45% 넘게) ·
//      표 세 줄(주택 유형 · 입주일 · 축하의 말) · 「위 사람이 … 증명합니다.」 · 날짜 · 붉은 「입주 확인」 도장. 색은 쪽빛 · 인주 · 먹 셋만.
// 글자는 30px 아래로 줄지 않는다(넘치면 두 줄). 행사 이름 · 기관 로고는 넣지 않는다.
import type { Design } from './print-designs'
import {
  KIT, MIN_PX, PH, PW, SAFE, BODY_PX, barcode, block, bodoni, cover, crop, dateParts, fit, hhmm, inkFor, koDate, maru,
  mmdd, monthYear, paper, reportPhoto, reportSeal, rule, sans, scrim, seal, tracking, wrap,
} from './housing-print-kit'
import { moveInLayersFor, type MoveInLayers } from './movein-layers'

type Ctx = CanvasRenderingContext2D

const HEADLINE = '우리 집 첫날'
/** 제호 — 원판 폭의 88% */
const MAST = 'MOVE IN!'
const MAST_W = Math.round(PW * 0.88)
const mastFont = (px: number) => bodoni(px, 900)

/** 제호 크기 · 기준선 — 위 여백 72px 에 글자 꼭대기가 오게 */
function mastMetrics(ctx: Ctx) {
  ctx.font = mastFont(200)
  const px = Math.floor((200 * MAST_W) / ctx.measureText(MAST).width)
  ctx.font = mastFont(px)
  const m = ctx.measureText(MAST)
  const top = 72
  return { px, x: (PW - m.width) / 2, base: top + m.actualBoundingBoxAscent, bottom: top + m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, width: m.width }
}

/** 오린 사람이 제호를 가리는 비율(제호 글자 픽셀 중 사람 알파 > 0.5 인 몫) */
function mastCover(front: HTMLCanvasElement, mm: ReturnType<typeof mastMetrics>): number {
  const y0 = 40, h = Math.ceil(mm.bottom - y0 + 30)
  const c = document.createElement('canvas'); c.width = PW; c.height = h
  const m = c.getContext('2d', { willReadFrequently: true })!
  m.font = mastFont(mm.px); m.textBaseline = 'alphabetic'; m.fillStyle = '#000'
  m.fillText(MAST, mm.x, mm.base - y0)
  const a = m.getImageData(0, 0, PW, h).data
  const p = front.getContext('2d', { willReadFrequently: true })!.getImageData(0, y0, PW, h).data
  let ink = 0, hit = 0
  for (let i = 3; i < a.length; i += 12) { if (a[i] < 128) continue; ink++; if (p[i] > 128) hit++ }
  return ink ? hit / ink : 0
}

/** 귀퉁이 상자에 사람이 얼마나 있나(알파 > 0.15 인 몫) */
function personIn(front: HTMLCanvasElement | null, x: number, y: number, w: number, h: number): number {
  if (!front) return 1
  const d = front.getContext('2d', { willReadFrequently: true })!.getImageData(x, y, w, h).data
  let n = 0, hit = 0
  for (let i = 3; i < d.length; i += 16) { n++; if (d[i] > 40) hit++ }
  return n ? hit / n : 1
}

/** ① 우리 집 잡지 */
const magazine: Design = (ctx, { result, labels, comment }) => {
  const now = new Date()
  const layers = moveInLayersFor(result)
  const mm = mastMetrics(ctx)

  // 표지 글 자리 — 제호 아래 왼쪽(사람은 아래 가운데에 서 있다)
  const x = Math.round(mm.x) + 4
  const textW = 780
  const issueY = Math.round(mm.bottom + 64)
  // 큰 제목은 두 줄 안 — 780 폭에서 두 줄이 안 되면 오른쪽 안전 여백까지 넓힌다
  let head = wrap(ctx, comment?.trim() || HEADLINE, textW, (px) => maru(px, 700), 74, 56)
  if (head.lines.length > 2) head = wrap(ctx, comment?.trim() || HEADLINE, PW - SAFE - x, (px) => maru(px, 700), 74, 52)
  const headY = issueY + 26 + head.px
  const headLast = headY + (head.lines.length - 1) * head.px * 1.22
  const featY = Math.round(headLast + 34 + BODY_PX)

  // 사진 — 사람이 표지 글 아래까지 올라오게 아래 기준으로 당겨 키운다(최대 1.25배 · 사람 위 끝이 표지 글 아래 70px). 오리기 실패면 그대로
  let view = { x: 0, y: 0, w: PW, h: PH }
  let front: HTMLCanvasElement | null = null
  if (layers) {
    const b = layers.box
    const z = Math.max(1, Math.min(1.25, (PH - (featY + 80)) / Math.max(1, PH - b.y0)))
    const w = PW / z, h = PH / z
    view = { x: Math.max(0, Math.min(PW - w, (b.x0 + b.x1) / 2 - w / 2)), y: PH - h, w, h }
    front = document.createElement('canvas'); front.width = PW; front.height = PH
    crop(front.getContext('2d')!, layers.front, view, 0, 0, PW, PH)
  }
  if (layers) crop(ctx, result, view, 0, 0, PW, PH)
  else {
    // 오리기 실패(찍은 사진 그대로) — 얼굴이 표지 글에 걸리지 않게 사진을 글 아래로 내리고, 위는 같은 사진을 흐리게 깐다
    const top = featY + 60
    ctx.save(); ctx.filter = 'blur(28px) brightness(0.92)'
    cover(ctx, result, -60, -60, PW + 120, PH + 120, 0.2)
    ctx.restore()
    ctx.save(); ctx.beginPath(); ctx.rect(0, top - 120, PW, PH - top + 120); ctx.clip()
    cover(ctx, result, 0, top - 120, PW, PH - top + 120, 0.35)
    ctx.restore()
    // 위 경계는 부드럽게 — 흐린 바탕에서 사진으로 120px 에 걸쳐 넘어간다
    const blur = document.createElement('canvas'); blur.width = PW; blur.height = 120
    const bx = blur.getContext('2d')!
    bx.filter = 'blur(28px) brightness(0.92)'; cover(bx, result, -60, -60 - (top - 120), PW + 120, PH + 120, 0.2)
    const mask = bx.createLinearGradient(0, 0, 0, 120)
    mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(1, 'rgba(0,0,0,0)')
    bx.filter = 'none'; bx.globalCompositeOperation = 'destination-in'; bx.fillStyle = mask; bx.fillRect(0, 0, PW, 120)
    ctx.drawImage(blur, 0, top - 120)
  }
  reportPhoto('합성 사진', 0, 0, PW, PH)

  // 색 — 제호 자리 · 표지 글 줄마다 밝기를 재서(가장 나쁜 줄 기준) 흰색 / 먹, 여유가 모자라면 글 아래까지 그늘
  ctx.font = maru(head.px, 700)
  const headW = Math.max(...head.lines.map((l) => ctx.measureText(l).width))
  const rows = [
    { x, y: issueY - 26, w: 520, h: 30 },
    ...head.lines.map((_, i) => ({ x, y: headY + i * head.px * 1.22 - head.px * 0.8, w: headW, h: head.px * 0.9 })),
    { x, y: featY - 30, w: 620, h: 34 },
  ]
  const textInk = inkFor(ctx, rows)
  if (textInk.scrim > 0) scrim(ctx, featY + 30, featY + 220, textInk.light, textInk.scrim)
  // 제호 색은 그늘을 깐 뒤에 잰다(제호는 크고 굵어서 그늘 없이 색만 고른다)
  const mastInk = inkFor(ctx, [{ x: mm.x, y: 72, w: mm.width, h: (mm.bottom - 72) / 2 }, { x: mm.x, y: (mm.bottom + 72) / 2, w: mm.width, h: (mm.bottom - 72) / 2 }])
  const mastColor = mastInk.light ? '#ffffff' : KIT.indigo
  const textColor = textInk.light ? '#ffffff' : KIT.ink
  const accent = textInk.light ? '#ffffff' : KIT.indigo

  // 제호 — 사람이 제호를 조금(30% 이하) 가리면 머리가 제호 앞으로(제호 → 사람 다시 그리기)
  ctx.font = mastFont(mm.px); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = mastColor
  ctx.fillText(MAST, mm.x, mm.base)
  if (front) {
    const c = mastCover(front, mm)
    if (c > 0 && c <= 0.3) ctx.drawImage(front, 0, 0)
  }

  // 호수 — 「2026 DEC · No.1216」
  ctx.font = sans(MIN_PX, 700); ctx.fillStyle = accent; tracking(ctx, 4)
  ctx.fillText(`${monthYear(now)}  ·  No.${mmdd(now)}`, x, issueY)
  tracking(ctx, 0)
  // 큰 제목 = 한 줄 축하(최대 두 줄)
  ctx.font = maru(head.px, 700); ctx.fillStyle = textColor
  head.lines.forEach((l, i) => ctx.fillText(l, x - 2, headY + i * head.px * 1.22))
  // 특집 줄
  const home = labels.home ?? '우리 집'
  ctx.font = sans(BODY_PX, 700); ctx.fillStyle = accent
  ctx.fillText('특집', x, featY)
  const fw = ctx.measureText('특집').width
  rule(ctx, x + fw + 18, x + fw + 21, featY - BODY_PX * 0.36, accent, 30)
  fit(ctx, [`${home}에서 맞는 첫날`], (px) => sans(px, 600), BODY_PX, textW - fw - 40, BODY_PX)
  ctx.fillStyle = textColor
  ctx.fillText(`${home}에서 맞는 첫날`, x + fw + 40, featY)

  // 바코드 — 사람이 없는 가장 낮은 옆 자리(오른쪽 먼저), 없으면 오른쪽 위(제호 아래 · 표지 글 옆)
  const bw = 264, bh = 78 + MIN_PX + 28 + 8
  const spots: [number, number][] = []
  for (let by = PH - SAFE - bh; by > featY + 40; by -= 40) spots.push([PW - SAFE - bw, by], [SAFE, by])
  const top: [number, number] = [PW - SAFE - bw, Math.round(mm.bottom + 30)]
  const topFree = rows.every((r) => r.x + r.w + 30 < top[0] || r.y > top[1] + bh || r.y + r.h < top[1])
  const spot = spots.find(([bx, by]) => personIn(front, bx, by, bw, bh) < 0.005) ?? (topFree ? top : null)
  // 자리가 없으면(오리기 실패 + 긴 제목) 바코드는 뺀다 — 얼굴 · 몸 · 글을 가리지 않는 게 먼저
  if (spot) barcode(ctx, spot[0], spot[1], bw, `8 801216 ${hhmm(now)}`)
}

/** ② 입주 증명서 */
const certificate: Design = (ctx, { result, labels, comment }) => {
  const now = new Date()
  paper(ctx, KIT.cream)
  // 쪽빛 겹줄 테두리
  ctx.strokeStyle = KIT.indigo
  ctx.lineWidth = 8; ctx.strokeRect(36, 36, PW - 72, PH - 72)
  ctx.lineWidth = 2; ctx.strokeRect(52, 52, PW - 104, PH - 104)
  guilloche(ctx, PW / 2, 176, 300, 88)

  // 일련번호(끝 네 자리 = 찍은 시각)
  const { y } = dateParts(now)
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'right'
  ctx.font = bodoni(MIN_PX, 600); ctx.fillStyle = KIT.ink; tracking(ctx, 2)
  ctx.fillText(`No. ${y}-${mmdd(now)}-${hhmm(now)}`, PW - 100, 112)
  tracking(ctx, 0)
  // 제목
  ctx.textAlign = 'center'
  ctx.font = maru(84, 700); ctx.fillStyle = KIT.indigo; tracking(ctx, 30)
  ctx.fillText('입주증명서', PW / 2 + 15, 204)
  ctx.font = bodoni(MIN_PX, 600); tracking(ctx, 10)
  ctx.fillText('CERTIFICATE OF MOVE-IN', PW / 2 + 5, 250)
  tracking(ctx, 0); ctx.textAlign = 'left'

  // 사진 — 사람 중심으로 자른 큰 사진(종이에 붙인 듯 옅은 그림자 · 네 귀 사진 모서리)
  const fx = 100, fy = 280, fw = PW - fx * 2, fh = 985
  const s = personCrop(moveInLayersFor(result)?.box ?? null, fw / fh)
  ctx.save()
  ctx.shadowColor = 'rgba(40, 30, 20, 0.22)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6
  ctx.fillStyle = '#fff'; ctx.fillRect(fx, fy, fw, fh)
  ctx.restore()
  crop(ctx, result, s, fx, fy, fw, fh)
  reportPhoto('입주자 사진', fx, fy, fw, fh)
  corners(ctx, fx, fy, fw, fh)

  // 표 — 주택 유형 · 입주일 · 축하의 말
  const lx = 120, vx = 350, vw = PW - 120 - vx
  const rows: [string, string][] = [
    ['주택 유형', labels.home ?? '우리 집'],
    ['입주일', koDate(now)],
    ['축하의 말', comment?.trim() || '새 보금자리에서 맞는 첫날을 축하해요'],
  ]
  let ry = fy + fh + 26
  rule(ctx, lx, PW - lx, ry, KIT.indigo, 3)
  for (const [label, value] of rows) {
    const t = wrap(ctx, value, vw, (px) => maru(px, 600), BODY_PX, BODY_PX)
    const rh = 16 + t.lines.length * BODY_PX * 1.3 + 4
    ctx.font = sans(BODY_PX, 700); ctx.fillStyle = KIT.indigo
    ctx.fillText(label, lx, ry + 14 + BODY_PX)
    ctx.font = maru(t.px, 600); ctx.fillStyle = KIT.ink
    t.lines.forEach((l, i) => ctx.fillText(l, vx, ry + 14 + BODY_PX + i * BODY_PX * 1.3))
    ry += rh
    rule(ctx, lx, PW - lx, ry, KIT.indigo, 2)
  }
  // 증명 문장 · 날짜 · 도장
  const sy = ry + 24 + BODY_PX
  block(ctx, '위 사람이 새 보금자리에 입주하였음을 증명합니다.', lx, sy, PW - lx * 2, (px) => maru(px, 600), BODY_PX, KIT.ink, 'left', BODY_PX)
  const dy = sy + 58
  ctx.font = maru(BODY_PX, 700); ctx.fillStyle = KIT.ink; ctx.textAlign = 'right'
  ctx.fillText(koDate(now), PW - 250, dy)
  ctx.textAlign = 'left'
  reportSeal(PW - 168, Math.min(dy - 34, PH - SAFE - 100), 150)
  seal(ctx, PW - 168, Math.min(dy - 34, PH - SAFE - 100), 150, ['입주', '확인'], KIT.seal, -0.16)
}

/** 사람 상자 둘레로 frame 비율에 맞춘 자르기 — 머리 위 여백 18%, 사람이 없으면(오리기 실패) 가운데 위쪽 */
function personCrop(box: MoveInLayers['box'] | null, aspect: number) {
  const b = box ?? { x0: 240, y0: 420, x1: 960, y1: PH }
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0
  let h = Math.min(PH, Math.max(bh * 1.28, (bw * 1.12) / aspect, 700))
  let w = h * aspect
  if (w > PW) { w = PW; h = w / aspect }
  const cx = (b.x0 + b.x1) / 2
  const x = Math.max(0, Math.min(PW - w, cx - w / 2))
  const y = Math.max(0, Math.min(PH - h, b.y0 - h * 0.18))
  return { x, y, w, h }
}

/** 사진 모서리(검은 삼각 귀) */
function corners(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const s = 54
  ctx.fillStyle = KIT.ink
  const tri = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill() }
  tri(x - 8, y - 8, x - 8 + s, y - 8, x - 8, y - 8 + s)
  tri(x + w + 8, y - 8, x + w + 8 - s, y - 8, x + w + 8, y - 8 + s)
  tri(x - 8, y + h + 8, x - 8 + s, y + h + 8, x - 8, y + h + 8 - s)
  tri(x + w + 8, y + h + 8, x + w + 8 - s, y + h + 8, x + w + 8, y + h + 8 - s)
}

/** 제목 뒤 옅은 쪽빛 무늬(증권 무늬) — 줄 2px */
function guilloche(ctx: Ctx, cx: number, cy: number, rx: number, ry: number) {
  ctx.save()
  ctx.strokeStyle = KIT.indigo; ctx.globalAlpha = 0.1; ctx.lineWidth = 2
  for (let k = 0; k < 14; k++) {
    ctx.beginPath()
    for (let t = 0; t <= 360; t += 2) {
      const a = (t * Math.PI) / 180
      const r = 1 + 0.12 * Math.sin(a * 9 + k * 0.45)
      const px = cx + Math.cos(a) * rx * r * (0.62 + k * 0.03), py = cy + Math.sin(a) * ry * r * (0.62 + k * 0.03)
      if (t) ctx.lineTo(px, py); else ctx.moveTo(px, py)
    }
    ctx.stroke()
  }
  ctx.restore()
}

export const MOVEIN_DESIGNS: [Design, Design] = [magazine, certificate]
