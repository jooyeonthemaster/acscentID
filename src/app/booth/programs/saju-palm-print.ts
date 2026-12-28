'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 인화 원판 — 2×6 두 줄.
//   원판은 4×6(1200×1800) 그대로 — 프린터 '2 inch cut'(cine-save.tsx 가 cut '2inch' 로 보낸다)이 가운데(x 600)를 잘라 2×6 두 장이 된다.
//   2026-12-26 사용자: 「하나는 얼굴 3장과 손바닥 1장 이미지만 4컷 아래로, 두 번째 장에 운세를 — 가로로 긴 쪽으로, 3~4문장」
//   2026-12-28 굿즈 조사(design-review/lotte-cine-review/goods-1/report.md) 뒤 다시 그림:
//     검은 35mm 필름은 같은 공간 포춘텔러(타로) 기계 결과물과 같은 모양이라 버리고, 고객 자료의 말(엽서 뒷면 크림 종이 + 가는 갈색 선 ·
//     붉은 새틴 · 아치 문 · CINESALON RED/GOLD)로 — 줄마다 주인공 하나(사진 줄 = 아치 창 넷, 운세 줄 = 키워드), 장식은 선 한 줄.
//   ① 왼쪽 줄(600×1800, 세로): 위 cine SALON / 아치 창 넷(얼굴 세 컷 · 새틴 위 손 + 주인공 손금 빨간 동그라미) / 찍은 날 · LOTTE CINEMA
//   ② 오른쪽 줄(600×1800 을 눕혀 1800×600 으로 그린다): 새틴 위 아치 문 속 초상 · 키워드 · 운세 ┊ 꼬리(QR · 찍은 시각 · 로고)
// 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG). 인화지 QR 을 켜면 인쇄본만 꼬리에 QR 이 들어간다(QR 은 폰 저장 사진의 주소라 폰 사진에는 넣을 수 없다).
// 그 전 판(검은 35mm 필름 두 줄 · 크림 엽서 한 장)은 git 기록에.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import type { PalmReport } from '@/lib/booth/programs/palm-reading'
import type { ReadingStory, SajuView } from '@/lib/booth/programs/reading'
import type { HandCutout } from './palm-cutout'
import type { PalmScan } from './palm-scan'
import { drawHand, meaning } from './palm-print'
import { grain } from './portrait-print'
import { READING_H, READING_W, wrap } from './reading-print'

type Ctx = CanvasRenderingContext2D
type Pic = HTMLImageElement | HTMLCanvasElement

const TITLE = "'csp-title', 'Pretendard', sans-serif"
const MYEONGJO = "'nh-myeongjo', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const SANS = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"

const PAPER = '#f6efe6'
const INK = '#3b2622'
const MUTE = '#8c7262'
const RED = '#992b2f'
const GOLD = '#bd9b6a'
/** 고객 엽서 뒷면의 가는 갈색 선 */
const LINE = 'rgba(140, 114, 98, 0.85)'

/** 맨 아래 안내 한 줄 — 개인정보 · 동의 글은 넣지 않는다(2026-12-26 사용자 「넣지마」) */
export const SAJU_PALM_NOTICE = '재미로 보는 새해 운세예요'

export interface SajuPalmPrintInput {
  /** 초상 칸 — AI 초상(portrait true) 또는 찍은 사진(뒷사람 흐림) */
  photo: Pic
  portrait: boolean
  /** 찍은 사진일 때 얼굴(들) 가운데(0~1) — 세 컷 모두 이 자리로 자른다 */
  focus: { x: number; y: number } | null
  story: ReadingStory
  saju: SajuView
  palm: { report: PalmReport; scan: PalmScan; cut: HandCutout | null } | null
  /** 얼굴 세 컷(연속 촬영) — 왼쪽 줄 1~3칸 */
  shots: Pic[]
  /** 손바닥 사진 — 오린 손이 없을 때 4칸에 그대로 */
  palmPhoto: Pic | null
  /** 인쇄본 QR(그림) — 없으면 반쪽표에 인장 */
  qr?: HTMLImageElement | null
  /** QR 로 더 볼 수 있는 풀이 장 수(「풀이 N장 더 보기」) */
  more?: number
}

const ART = '/assets/booth-programs/lotte-cine'
const art: Record<'logoRed' | 'seal' | 'satin' | 'lotteDark', HTMLImageElement | null> = { logoRed: null, seal: null, satin: null, lotteDark: null }
let assets: Promise<void> | null = null
/** 글꼴(카페24 클래식타입) · 행사 그림(로고 · 인장) — 처음 한 번 받아 둔다. 못 받으면 그림 없이 그린다 */
export function loadSajuPalmPrintAssets(): Promise<void> {
  if (assets) return assets
  const img = (src: string) => new Promise<HTMLImageElement | null>((resolve) => {
    const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src
  })
  const font = (async () => {
    try { const f = new FontFace('csp-title', "url(/fonts/cafe24-classic/Cafe24ClassicType-Regular.woff2) format('woff2')"); await f.load(); document.fonts.add(f) } catch { /* 기본 글꼴 */ }
  })()
  assets = Promise.all([font, img(`${ART}/logo-red.png`), img(`${ART}/seal.png`), img(`${ART}/satin.jpg`), img(`${ART}/logo-lotte-dark.png`)])
    .then(([, logoRed, seal, satin, lotteDark]) => { Object.assign(art, { logoRed, seal, satin, lotteDark }) })
  return assets
}

/** 사진을 칸에 꽉 차게 — 초상은 가운데 위쪽, 찍은 사진은 얼굴(들)을 위 40% 쯤에 */
function cover(ctx: Ctx, pic: Pic, focus: { x: number; y: number } | null, x: number, y: number, w: number, h: number) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  const fx = (focus?.x ?? 0.5) * iw, fy = (focus?.y ?? 0.42) * ih
  const sx = Math.max(0, Math.min(iw - sw, fx - sw / 2))
  const sy = Math.max(0, Math.min(ih - sh, fy - sh * 0.42))
  ctx.drawImage(pic, sx, sy, sw, sh, x, y, w, h)
}

/** 글자마다 띄워 쓴다(캔버스 letterSpacing 이 없는 브라우저도 같게) — 그린 너비를 돌려준다 */
function spaced(ctx: Ctx, text: string, x: number, y: number, gap: number, align: 'left' | 'center' = 'left'): number {
  const chars = [...text]
  const total = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + gap * (chars.length - 1)
  let px = align === 'center' ? x - total / 2 : x
  ctx.textAlign = 'left'
  for (const ch of chars) { ctx.fillText(ch, px, y); px += ctx.measureText(ch).width + gap }
  return total
}

/** 아치 문 모양(위가 반달) — 행사장 · 고객 엽서의 붉은 아치 문 */
function arch(ctx: Ctx, x: number, y: number, w: number, h: number, ry: number) {
  ctx.beginPath()
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + ry)
  ctx.ellipse(x + w / 2, y + ry, w / 2, ry, 0, Math.PI, Math.PI * 2)
  ctx.lineTo(x + w, y + h); ctx.closePath()
}

/** 크림 종이(고객 엽서 뒷면 빛) + 아주 옅은 결 */
function paper(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h)
  grain(ctx, 0, 0, w, h, Math.round((w * h) / 220), 0.05)
}

/** 아치 창 하나 — 사진을 넣고 살짝 따뜻하게 · 가장자리 어둡게 · 결, 바깥에 금색 가는 선 */
function archFrame(ctx: Ctx, x: number, y: number, w: number, h: number, ry: number, draw: () => void) {
  ctx.save()
  arch(ctx, x, y, w, h, ry); ctx.clip()
  ctx.fillStyle = '#2a1214'; ctx.fillRect(x, y, w, h)
  draw()
  ctx.fillStyle = 'rgba(150, 90, 40, 0.08)'; ctx.fillRect(x, y, w, h)
  const v = ctx.createRadialGradient(x + w / 2, y + h * 0.45, Math.min(w, h) * 0.42, x + w / 2, y + h * 0.45, Math.max(w, h) * 0.72)
  v.addColorStop(0, 'rgba(40, 14, 8, 0)'); v.addColorStop(1, 'rgba(40, 14, 8, 0.38)')
  ctx.fillStyle = v; ctx.fillRect(x, y, w, h)
  grain(ctx, x, y, w, h, Math.round((w * h) / 300), 0.07)
  ctx.restore()
  const o = 9
  ctx.strokeStyle = GOLD; ctx.lineWidth = 3
  arch(ctx, x - o, y - o, w + o * 2, h + o * 2, ry + o); ctx.stroke()
}

/** 붉은 새틴(고객 엽서 앞면과 같은 결) — 그림이 없으면 진한 빨강 */
function satin(ctx: Ctx, x: number, y: number, w: number, h: number, dark = 0.25) {
  if (art.satin) cover(ctx, art.satin, { x: 0.5, y: 0.5 }, x, y, w, h)
  else { ctx.fillStyle = '#81292b'; ctx.fillRect(x, y, w, h) }
  ctx.fillStyle = `rgba(30, 6, 8, ${dark})`; ctx.fillRect(x, y, w, h)
}

/** 날짜 · 시각 — 찍은 날 하나만(행사 기간은 적지 않는다) */
function stamp(d = new Date()): { date: string; time: string } {
  const p = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}. ${p(d.getMonth() + 1)}. ${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` }
}

/** 운세 3~4문장 — 사주 이야기(앞 · 둘째 줄)에서 둘, 손금 풀이 · 한마디에서 하나씩(손을 못 쟀으면 사주 셋째 줄 · 덕담)
 *  2026-12-28 「너무 일관된 결과」 점검 — 손금 한마디가 주인공 손금(12가지)에 묶여 위 세 가지가 손님 57%였다 →
 *  한마디는 주인공 손금 · 손 모양 · 엄지 · 검지와 약지 · 새끼손가락의 tip 가운데 손 측정값으로 하나 고른다(같은 손이면 화면 · 인화가 같은 줄) */
export function fortuneSentences(story: ReadingStory, palm: SajuPalmPrintInput['palm']): string[] {
  const split = (t: string) => (t.match(/[^.!?。]+[.!?。]?/g) ?? []).map((x) => x.trim()).filter((x) => x.length > 1)
  const saju = [...split(story.lines[0] ?? ''), ...split(story.lines[1] ?? '')]
  const out = saju.slice(0, 2)
  if (palm) {
    const r = palm.report
    out.push(...split(meaning(r.hero.reading)).slice(0, 1))
    const tips = [...new Set([r.hero.tip, r.shape.tip, r.fingers.thumb.tip, r.fingers.indexRing.tip, r.fingers.little.tip].map((t) => split(t ?? '')[0]).filter(Boolean))]
    out.push(tips[handSeed(palm) % tips.length] ?? split(r.hero.tip)[0])
  } else {
    out.push(...split(story.lines[2] ?? '').slice(0, 1))
  }
  if (out.length < 3) out.push(...saju.slice(2), story.wish)
  return out.slice(0, 4)
}

/** 손 측정값으로 만든 작은 수 — 같은 손이면 늘 같다(화면 · 인화 · 휴대폰이 어긋나지 않게) */
function handSeed(palm: NonNullable<SajuPalmPrintInput['palm']>): number {
  const v = (palm.scan?.measure?.values ?? {}) as Record<string, number | undefined>
  let h = 0
  for (const k of ['palmRatio', 'fingerRatio', 'thumbAngle', 'spread', 'headSlope', 'lifeArc']) h = (h * 31 + Math.round((v[k] ?? 0) * 1000)) >>> 0
  return h
}

// ───────── ① 왼쪽 줄 — 사진 네 컷(세로) ─────────
// 크림 종이 · 가는 갈색 테(엽서 뒷면) · 아치 창 넷(얼굴 셋 + 붉은 새틴 위 손) · 위 cine SALON · 아래 찍은 날 + LOTTE CINEMA.
// 안전선: 바깥 50px · 자르는 쪽(x 600) 40px 안에는 글자 · 얼굴을 두지 않는다. 자르는 쪽 가장자리는 두 줄 모두 크림 — 칼이 밀려도 다른 색이 묻지 않는다.

function photoStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  const W = 600, H = READING_H
  paper(ctx, W, H)
  ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(30, 30, W - 60, H - 60)
  // 맨 위 — cine SALON(빨강)
  if (art.logoRed) {
    const lw = 220, lh = lw * (art.logoRed.naturalHeight / art.logoRed.naturalWidth)
    ctx.drawImage(art.logoRed, (W - lw) / 2, 92 - lh / 2, lw, lh)
  } else {
    ctx.fillStyle = RED; ctx.font = `40px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', W / 2, 106)
  }
  // 아치 창 넷
  const fx = 78, fw = W - fx * 2, top = 168, bottom = H - 176, gap = 34
  const fh = (bottom - top - gap * 3) / 4, ry = 92
  const frames = [0, 1, 2, 3].map((i) => ({ x: fx, y: top + i * (fh + gap), w: fw, h: fh }))
  frames.slice(0, 3).forEach((f, i) => {
    const pic = input.shots[i] ?? input.shots[0] ?? input.photo
    archFrame(ctx, f.x, f.y, f.w, f.h, ry, () => cover(ctx, pic, input.focus, f.x, f.y, f.w, f.h))
  })
  const pf = frames[3]
  archFrame(ctx, pf.x, pf.y, pf.w, pf.h, ry, () => {
    if (input.palm?.cut) {
      satin(ctx, pf.x, pf.y, pf.w, pf.h, 0.3)
      const anchors = drawHand(ctx, { report: input.palm.report, scan: input.palm.scan, cut: input.palm.cut }, pf.x + 20, pf.y + 26, pf.w - 40, pf.h - 40, true)
      // 주인공 손금 — 빨간 색연필 동그라미 한 번(밀착 인화지에서 고른 컷 표시처럼)
      const a = anchors[input.palm.report.hero.line]
      if (a) {
        ctx.save(); ctx.lineCap = 'round'
        ctx.translate(a.x, a.y); ctx.rotate(-0.25)
        ctx.strokeStyle = 'rgba(250, 242, 224, 0.75)'; ctx.lineWidth = 8
        ctx.beginPath(); ctx.ellipse(0, 0, 50, 32, 0, 0.2, Math.PI * 2 + 0.55); ctx.stroke()
        ctx.strokeStyle = '#c0262b'; ctx.lineWidth = 4
        ctx.beginPath(); ctx.ellipse(0, 0, 50, 32, 0, 0.2, Math.PI * 2 + 0.55); ctx.stroke()
        ctx.restore()
      }
    } else if (input.palmPhoto) {
      cover(ctx, input.palmPhoto, null, pf.x, pf.y, pf.w, pf.h)
    } else {
      satin(ctx, pf.x, pf.y, pf.w, pf.h)
    }
  })
  // 맨 아래 — 찍은 날 · LOTTE CINEMA
  ctx.fillStyle = INK; ctx.font = `24px ${MYEONGJO}`
  spaced(ctx, stamp().date, W / 2, H - 112, 3, 'center')
  if (art.lotteDark) {
    const lh = 24, lw = lh * (art.lotteDark.naturalWidth / art.lotteDark.naturalHeight)
    ctx.drawImage(art.lotteDark, (W - lw) / 2, H - 88, lw, lh)
  } else {
    ctx.fillStyle = INK; ctx.font = `20px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', W / 2, H - 68, 4, 'center')
  }
}

// ───────── ② 오른쪽 줄 — 운세(눕혀서 1800×600) ─────────
// 크림 상영권: [붉은 새틴 위 아치 문 + 초대 손님(초상)] [살롱 데스티니 · 키워드 · 한 줄 · 운세 3~4문장] ┊ [QR · 찍은 시각 · 로고]
// 점선(위아래 반달 홈)까지가 본표(약 120mm) — 꼬리를 잘라 내면 지갑 · 다이어리에 들어간다.

function fortuneStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  const L = READING_H, S = 600
  paper(ctx, L, S)
  const perf = 1436
  // 테 — 점선 자리는 반달 홈으로 끊는다
  ctx.strokeStyle = LINE; ctx.lineWidth = 2
  const notch = 16, edge = 30
  ctx.beginPath()
  ctx.moveTo(perf - notch, edge); ctx.lineTo(edge, edge); ctx.lineTo(edge, S - edge); ctx.lineTo(perf - notch, S - edge)
  ctx.arc(perf, S - edge, notch, Math.PI, 0, false)
  ctx.lineTo(L - edge, S - edge); ctx.lineTo(L - edge, edge); ctx.lineTo(perf + notch, edge)
  ctx.arc(perf, edge, notch, 0, Math.PI, false)
  ctx.stroke()
  ctx.save(); ctx.setLineDash([2, 9]); ctx.lineCap = 'round'; ctx.strokeStyle = LINE; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(perf, edge + notch + 10); ctx.lineTo(perf, S - edge - notch - 10); ctx.stroke(); ctx.restore()

  // 붉은 새틴 판 + 아치 문 안의 초대 손님
  const a = { x: 58, y: 58, w: 380, h: S - 116 }
  ctx.save(); ctx.beginPath(); ctx.rect(a.x, a.y, a.w, a.h); ctx.clip()
  satin(ctx, a.x, a.y, a.w, a.h, 0.15)
  ctx.restore()
  const d = { x: a.x + 62, y: a.y + 46, w: a.w - 124, h: a.h - 82 }
  archFrame(ctx, d.x, d.y, d.w, d.h, d.w / 2, () => cover(ctx, input.photo, input.portrait ? null : input.focus, d.x, d.y, d.w, d.h))

  // 본문 — 살롱 데스티니 · 키워드(+ 한 줄) · 금색 선 · 운세
  const tx = a.x + a.w + 56, tw = perf - 52 - tx
  let size = 84
  ctx.font = `${size}px ${TITLE}`
  while (size > 56 && ctx.measureText(input.story.keyword).width > tw * 0.6) { size -= 4; ctx.font = `${size}px ${TITLE}` }
  const head = 19 + 18 + size + 22 + 3 + 26
  // 운세 — 3~4문장, 판 높이(a.h)에 들도록 글자 크기를 맞추고, 글 묶음 전체를 판 높이 가운데에
  const sentences = fortuneSentences(input.story, input.palm)
  const room = a.h - 24 - head
  let fs = 33, lh = 50, lines: string[] = []
  for (; fs >= 22; fs -= 1) {
    lh = Math.round(fs * 1.55)
    ctx.font = `${fs}px ${MYEONGJO}`
    lines = sentences.flatMap((t) => wrap(ctx, t, tw))
    if (lines.length * lh <= room) break
  }
  lines = lines.slice(0, Math.floor(room / lh))
  let ty = a.y + Math.max(12, (a.h - head - lines.length * lh) / 2) + 17
  ctx.fillStyle = RED; ctx.font = `600 19px ${SANS}`
  spaced(ctx, '살롱 데스티니  ·  2027 丁未年 신년운세', tx, ty, 3)
  ty += 18
  ctx.font = `${size}px ${TITLE}`
  ctx.fillStyle = RED; ctx.textAlign = 'left'
  ctx.fillText(input.story.keyword, tx - 2, ty + size * 0.9, tw * 0.6)
  const kw = Math.min(tw * 0.6, ctx.measureText(input.story.keyword).width)
  ctx.fillStyle = INK; ctx.font = `28px ${MYEONGJO}`
  ctx.fillText(input.story.title, tx + kw + 28, ty + size * 0.86, tw - kw - 28)
  ty += size + 22
  ctx.fillStyle = GOLD; ctx.fillRect(tx, ty, 120, 3)
  ty += 26
  ctx.fillStyle = INK; ctx.font = `${fs}px ${MYEONGJO}`
  lines.forEach((l, i) => ctx.fillText(l, tx, ty + lh * (i + 0.78), tw))

  // 꼬리 — cine SALON · QR(또는 인장) · 찍은 시각 · LOTTE CINEMA
  const cx = (perf + L - edge) / 2, cw = L - edge - perf - 40
  if (art.logoRed) {
    const lw = 168, lh2 = lw * (art.logoRed.naturalHeight / art.logoRed.naturalWidth)
    ctx.drawImage(art.logoRed, cx - lw / 2, 96 - lh2 / 2, lw, lh2)
  }
  const q = 178, qy = 134
  if (input.qr) {
    ctx.drawImage(input.qr, cx - q / 2, qy, q, q)
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `600 20px ${SANS}`
    ctx.fillText(input.more ? `풀이 ${input.more}장 더 보기` : '풀이 더 보기', cx, qy + q + 34, cw)
  } else if (art.seal) {
    const s = 160; ctx.drawImage(art.seal, cx - s / 2, qy + 4, s, s)
  }
  const t = stamp()
  ctx.textAlign = 'center'; ctx.fillStyle = MUTE; ctx.font = `20px ${MYEONGJO}`
  ctx.fillText(`${t.date}  ${t.time}`, cx, 400, cw)
  ctx.font = `500 15px ${SANS}`
  spaced(ctx, 'WORLD TOWER', cx, 426, 4, 'center')
  ctx.textAlign = 'center'; ctx.font = `400 15px ${SANS}`
  ctx.fillText(SAJU_PALM_NOTICE, cx, 468, cw)
  if (art.lotteDark) {
    const ratio = art.lotteDark.naturalWidth / art.lotteDark.naturalHeight
    const lw = Math.min(cw, 22 * ratio)
    ctx.drawImage(art.lotteDark, cx - lw / 2, 492, lw, lw / ratio)
  } else {
    ctx.fillStyle = INK; ctx.font = `18px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', cx, 510, 3, 'center')
  }
}

export function renderSajuPalmPrint(program: ProgramDef, input: SajuPalmPrintInput): string {
  void program
  const canvas = document.createElement('canvas')
  canvas.width = READING_W; canvas.height = READING_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  // ① 왼쪽 줄
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 600, READING_H); ctx.clip()
  photoStrip(ctx, input)
  ctx.restore()
  // ② 오른쪽 줄 — 눕혀 그린다(긴 쪽이 가로, 글 윗머리가 바깥쪽 = 줄을 왼쪽으로 돌려 읽는다)
  ctx.save(); ctx.beginPath(); ctx.rect(600, 0, 600, READING_H); ctx.clip()
  ctx.translate(READING_W, 0); ctx.rotate(Math.PI / 2)
  fortuneStrip(ctx, input)
  ctx.restore()
  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
