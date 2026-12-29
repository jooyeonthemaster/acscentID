'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 인화 원판 — 검은 바탕 위 35mm 필름 두 줄(2×6 × 2).
//   원판은 4×6(1200×1800) 그대로 — 프린터 '2 inch cut'(cine-save.tsx 가 cut '2inch' 로 보낸다)이 가운데(x 600)를 잘라 2×6 두 장이 된다.
//   2026-12-26 사용자: 「하나는 얼굴 3장과 손바닥 1장 이미지만 4컷 아래로, 두 번째 장에 운세를 — 가로로 긴 쪽으로, 3~4문장」
//   2026-12-29 실제 인화를 보고 사용자: 「테두리 여백이 안 맞는다 · 테두리를 없애자」 → 「검은 바탕에 35mm 필름 스트립 두 장, 그 위에 결과물이 나오는 것처럼」
//     (12/28 크림 상영권 · 아치 창 판은 git 기록에). 바탕이 끝까지 검정이라 자르는 자리가 밀려도 여백 차이가 보이지 않는다. 테두리 선은 넣지 않는다.
//   ① 왼쪽 줄(600×1800, 세로): 검은 바탕 · 필름 · 양옆 구멍 · 가장자리 글씨 / cine SALON / 얼굴 세 컷 · 손바닥(오린 손 + 주인공 손금 빨간 동그라미) / 찍은 날 · LOTTE CINEMA
//   ② 오른쪽 줄(600×1800 을 눕혀 1800×600 으로 그린다): 구멍은 위아래 / 초상 한 칸 · 운세 한 칸(키워드 · 3~4문장) · 입장권 반쪽(QR · 찍은 시각 · 로고)
// 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG). 인화지 QR 을 켜면 인쇄본만 반쪽표에 QR 이 들어간다(QR 은 폰 저장 사진의 주소라 폰 사진에는 넣을 수 없다).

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

/** 바탕(검정) · 필름 몸(아주 조금 밝은 검정) · 구멍(빛이 비치는 크림) · 가장자리 글씨(필름 주황) */
const BLACK = '#070605'
const FILM = '#1b1512'
const HOLE = '#ece2d2'
const EDGE = '#d99a3e'
const CREAM = '#f3e6cf'
const PAPER = '#f6efe6'
const INK = '#3b2622'
const MUTE = '#8c7262'
const RED = '#992b2f'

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
const art: Record<'logoCream' | 'seal' | 'lotte' | 'lotteDark', HTMLImageElement | null> = { logoCream: null, seal: null, lotte: null, lotteDark: null }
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
  assets = Promise.all([font, img(`${ART}/logo-cream.png`), img(`${ART}/seal.png`), img(`${ART}/logo-lotte-cream.png`), img(`${ART}/logo-lotte-dark.png`)])
    .then(([, logoCream, seal, lotte, lotteDark]) => { Object.assign(art, { logoCream, seal, lotte, lotteDark }) })
  return assets
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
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

/** 검은 바탕 + 그 위 필름 몸(긴 쪽을 따라 바탕보다 조금 밝게) + 결 */
function filmBase(ctx: Ctx, w: number, h: number, vertical: boolean) {
  ctx.fillStyle = BLACK; ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = FILM
  if (vertical) ctx.fillRect(8, 0, w - 16, h)
  else ctx.fillRect(0, 8, w, h - 16)
  grain(ctx, 0, 0, w, h, Math.round((w * h) / 240), 0.06)
}

/** 필름 칸 하나 — 사진을 넣고 필름 색(살짝 따뜻하게) · 가장자리 어둡게 · 결 */
function filmFrame(ctx: Ctx, x: number, y: number, w: number, h: number, draw: () => void) {
  ctx.save()
  roundRect(ctx, x, y, w, h, 10); ctx.clip()
  ctx.fillStyle = '#2a1214'; ctx.fillRect(x, y, w, h)
  draw()
  ctx.fillStyle = 'rgba(120, 70, 30, 0.10)'; ctx.fillRect(x, y, w, h)
  const v = ctx.createRadialGradient(x + w / 2, y + h * 0.46, Math.min(w, h) * 0.36, x + w / 2, y + h * 0.46, Math.max(w, h) * 0.66)
  v.addColorStop(0, 'rgba(10, 4, 2, 0)'); v.addColorStop(1, 'rgba(10, 4, 2, 0.5)')
  ctx.fillStyle = v; ctx.fillRect(x, y, w, h)
  grain(ctx, x, y, w, h, Math.round((w * h) / 260), 0.08)
  ctx.restore()
}

/** 필름 가장자리 글씨 — rot 만큼 돌려서 */
function edgeText(ctx: Ctx, text: string, x: number, y: number, rot: number, size = 14) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.fillStyle = EDGE; ctx.font = `600 ${size}px ${SANS}`
  spaced(ctx, text, 0, 0, 2)
  ctx.restore()
}

/** 날짜 · 시각 — 찍은 날 하나만(행사 기간은 적지 않는다) */
function stamp(d = new Date()): { date: string; time: string } {
  const p = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}. ${p(d.getMonth() + 1)}. ${p(d.getDate())}`, time: `${p(d.getHours())}:${p(d.getMinutes())}` }
}

/** 구멍 — 바깥 가장자리 쪽 16px, 자르는 쪽은 28px 안(칼이 조금 밀려도 구멍이 덜 잘리게) */
const PERF_W = 36, PERF_H = 24, PERF_STEP = 50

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

function photoStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  const W = 600, H = READING_H
  filmBase(ctx, W, H, true)
  ctx.fillStyle = HOLE
  for (let y = 16; y + PERF_H < H - 10; y += PERF_STEP) {
    roundRect(ctx, 18, y, PERF_W, PERF_H, 6); ctx.fill()
    roundRect(ctx, W - 28 - PERF_W, y, PERF_W, PERF_H, 6); ctx.fill()
  }
  // 맨 위 — cine SALON
  if (art.logoCream) {
    const lw = 190, lh = lw * (art.logoCream.naturalHeight / art.logoCream.naturalWidth)
    ctx.drawImage(art.logoCream, (W - lw) / 2, 30, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `36px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', W / 2, 66)
  }
  // 네 칸 — 얼굴 세 컷 · 손바닥
  const fx = 74, fw = W - fx - 84, top = 104, bottom = H - 120, gap = 18
  const fh = (bottom - top - gap * 3) / 4
  const frames = [0, 1, 2, 3].map((i) => ({ x: fx, y: top + i * (fh + gap), w: fw, h: fh }))
  frames.slice(0, 3).forEach((f, i) => {
    const pic = input.shots[i] ?? input.shots[0] ?? input.photo
    filmFrame(ctx, f.x, f.y, f.w, f.h, () => cover(ctx, pic, input.focus, f.x, f.y, f.w, f.h))
  })
  const pf = frames[3]
  filmFrame(ctx, pf.x, pf.y, pf.w, pf.h, () => {
    if (input.palm?.cut) {
      // 오린 손 + 손금 — 어두운 와인빛 바탕 위에, 주인공 손금은 빨간 색연필 동그라미 한 번
      const g = ctx.createRadialGradient(pf.x + pf.w / 2, pf.y + pf.h / 2, 20, pf.x + pf.w / 2, pf.y + pf.h / 2, pf.w * 0.7)
      g.addColorStop(0, '#4a1d1f'); g.addColorStop(1, '#1d0c0c')
      ctx.fillStyle = g; ctx.fillRect(pf.x, pf.y, pf.w, pf.h)
      const anchors = drawHand(ctx, { report: input.palm.report, scan: input.palm.scan, cut: input.palm.cut }, pf.x + 14, pf.y + 12, pf.w - 28, pf.h - 24, true)
      const a = anchors[input.palm.report.hero.line]
      if (a) {
        ctx.save(); ctx.lineCap = 'round'
        ctx.translate(a.x, a.y); ctx.rotate(-0.25)
        ctx.strokeStyle = 'rgba(250, 242, 224, 0.75)'; ctx.lineWidth = 8
        ctx.beginPath(); ctx.ellipse(0, 0, 50, 32, 0, 0.2, Math.PI * 2 + 0.55); ctx.stroke()
        ctx.strokeStyle = '#d0262b'; ctx.lineWidth = 4
        ctx.beginPath(); ctx.ellipse(0, 0, 50, 32, 0, 0.2, Math.PI * 2 + 0.55); ctx.stroke()
        ctx.restore()
      }
    } else if (input.palmPhoto) {
      cover(ctx, input.palmPhoto, null, pf.x, pf.y, pf.w, pf.h)
    }
  })
  // 가장자리 글씨 — 왼쪽 필름 이름, 오른쪽 칸 번호
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 64, top + 20, Math.PI / 2)
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 64, top + fh * 2 + gap * 2 + 20, Math.PI / 2)
  frames.forEach((f, i) => {
    edgeText(ctx, `▸ ${i + 1}`, W - 72, f.y + 14, Math.PI / 2)
    edgeText(ctx, `${i + 1}A`, W - 72, f.y + f.h / 2 + 6, Math.PI / 2)
  })
  // 맨 아래 — 찍은 날 · 롯데시네마
  const { date } = stamp()
  ctx.fillStyle = CREAM; ctx.font = `22px ${MYEONGJO}`
  spaced(ctx, date, fx + fw / 2, H - 76, 3, 'center')
  if (art.lotte) {
    const lh = 24, lw = lh * (art.lotte.naturalWidth / art.lotte.naturalHeight)
    ctx.drawImage(art.lotte, fx + fw / 2 - lw / 2, H - 58, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `20px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', fx + fw / 2, H - 38, 4, 'center')
  }
}

// ───────── ② 오른쪽 줄 — 운세(눕혀서 1800×600, v=0 바깥 · v=600 자르는 쪽) ─────────

function fortuneStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  const L = READING_H, S = 600
  filmBase(ctx, L, S, false)
  ctx.fillStyle = HOLE
  for (let u = 18; u + PERF_W < L - 10; u += PERF_STEP) {
    roundRect(ctx, u, 18, PERF_W, PERF_H, 6); ctx.fill()
    roundRect(ctx, u, S - 28 - PERF_H, PERF_W, PERF_H, 6); ctx.fill()
  }
  const top = 70, h = S - top - 80

  // 초상 칸
  const a = { x: 44, y: top, w: 360, h }
  filmFrame(ctx, a.x, a.y, a.w, a.h, () => cover(ctx, input.photo, input.portrait ? null : input.focus, a.x, a.y, a.w, a.h))

  // 운세 칸 — 필름 위 자막(테두리 선 없이)
  const b = { x: a.x + a.w + 20, y: top, w: 1030, h }
  ctx.save()
  roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.clip()
  const g = ctx.createRadialGradient(b.x + b.w * 0.5, b.y + b.h * 0.45, 40, b.x + b.w * 0.5, b.y + b.h * 0.45, b.w * 0.6)
  g.addColorStop(0, '#2e1f18'); g.addColorStop(1, '#120c0a')
  ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h)
  grain(ctx, b.x, b.y, b.w, b.h, 1600, 0.07)
  ctx.restore()
  const tx = b.x + 48, tw = b.w - 96
  // 머리 · 키워드 · 한 줄 · 금빛 선 · 3~4문장 — 한 덩어리를 칸 세로 가운데에
  ctx.font = `${70}px ${TITLE}`
  let size = 70
  while (size > 52 && ctx.measureText(input.story.keyword).width > tw * 0.6) { size -= 4; ctx.font = `${size}px ${TITLE}` }
  const sentences = fortuneSentences(input.story, input.palm)
  const head = 30 + size + 20 + 22
  const room = b.h - 44 - head
  let fs = 34, lh = 52, lines: string[] = []
  for (; fs >= 22; fs -= 1) {
    lh = Math.round(fs * 1.5)
    ctx.font = `${fs}px ${MYEONGJO}`
    lines = sentences.flatMap((t) => wrap(ctx, t, tw))
    if (lines.length * lh <= room) break
  }
  const shown = lines.slice(0, Math.floor(room / lh))
  let ty = b.y + Math.max(20, (b.h - head - shown.length * lh) / 2)
  ctx.fillStyle = EDGE; ctx.font = `600 17px ${SANS}`
  spaced(ctx, '살롱 데스티니  ·  2027 丁未年 신년운세', tx, ty + 16, 4)
  ty += 30
  ctx.font = `${size}px ${TITLE}`; ctx.fillStyle = '#fbf0dc'; ctx.textAlign = 'left'
  ctx.fillText(input.story.keyword, tx, ty + size * 0.92, tw * 0.6)
  const kw = Math.min(tw * 0.6, ctx.measureText(input.story.keyword).width)
  ctx.fillStyle = '#d8c3a0'; ctx.font = `26px ${MYEONGJO}`
  ctx.fillText(input.story.title, tx + kw + 26, ty + size * 0.86, tw - kw - 26)
  ty += size + 20
  ctx.fillStyle = 'rgba(201, 166, 110, 0.6)'; ctx.fillRect(tx, ty, 120, 3)
  ty += 22
  ctx.fillStyle = CREAM; ctx.font = `${fs}px ${MYEONGJO}`
  shown.forEach((l, i) => ctx.fillText(l, tx, ty + lh * (i + 0.78), tw))

  // 입장권 반쪽 — 크림 종이 한 칸(QR 은 밝은 바탕이어야 읽힌다) · 테두리 선 없음
  const c = { x: b.x + b.w + 20, y: top, w: L - (b.x + b.w + 20) - 40, h }
  ctx.save()
  roundRect(ctx, c.x, c.y, c.w, c.h, 10); ctx.fillStyle = PAPER; ctx.fill(); ctx.clip()
  grain(ctx, c.x, c.y, c.w, c.h, 300, 0.05)
  ctx.restore()
  const cx = c.x + c.w / 2
  ctx.fillStyle = RED; ctx.font = `24px ${TITLE}`
  spaced(ctx, 'ADMIT ONE', cx, c.y + 44, 4, 'center')
  if (input.qr) {
    const q = 176
    ctx.drawImage(input.qr, cx - q / 2, c.y + 60, q, q)
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `600 19px ${SANS}`
    ctx.fillText(input.more ? `풀이 ${input.more}장 더 보기` : '풀이 더 보기', cx, c.y + 60 + q + 28, c.w - 30)
  } else if (art.seal) {
    const s = 160; ctx.drawImage(art.seal, cx - s / 2, c.y + 70, s, s)
  }
  const { date, time } = stamp()
  ctx.textAlign = 'center'; ctx.fillStyle = MUTE; ctx.font = `500 16px ${SANS}`
  ctx.fillText(`${date}  ${time}`, cx, c.y + c.h - 82, c.w - 30)
  ctx.fillText(SAJU_PALM_NOTICE, cx, c.y + c.h - 58, c.w - 30)
  if (art.lotteDark) {
    const ratio = art.lotteDark.naturalWidth / art.lotteDark.naturalHeight
    const lw = Math.min(c.w - 56, 22 * ratio)
    ctx.drawImage(art.lotteDark, cx - lw / 2, c.y + c.h - 40, lw, lw / ratio)
  } else {
    ctx.fillStyle = INK; ctx.font = `18px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', cx, c.y + c.h - 22, 3, 'center')
  }

  // 가장자리 글씨(바깥쪽 구멍과 칸 사이 · 자르는 쪽 구멍과 칸 사이)
  ;[a, b, c].forEach((f, i) => edgeText(ctx, `▸ ${i + 5}   ${i + 5}A`, f.x + 6, top - 14, 0))
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 60, top + h + 22, 0)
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
