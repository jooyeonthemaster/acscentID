'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 인화 원판 — 검은 바탕 위 35mm 필름 두 줄(2×6 × 2), 둘 다 가로.
//   원판은 4×6(1200×1800) 그대로 — 프린터 '2 inch cut'(cine-save.tsx 가 cut '2inch' 로 보낸다)이 가운데(x 600)를 잘라 2×6 두 장이 된다.
//   2026-12-29 밤 사용자: 「결과지 두 장 둘 다 가로 — 하나는 사주, 하나는 손금 · 사주 결과물에는 찍은 얼굴 사진 · 얼굴은 한 컷」
//     (그 전 판 — 왼쪽 세로 줄 얼굴 네 컷 · 오른쪽 가로 줄 손바닥 + 운세 — 은 git 기록에)
//   ① 사주 줄(원판 왼쪽 반): 얼굴 사진 한 칸 · 사주 풀이 칸(키워드 · 한 줄 · 3~4문장) · 사주 네 기둥 칸(cine SALON · 원국 · 띠)
//   ② 손금 줄(원판 오른쪽 반): 손바닥 한 칸(오린 손 + 금빛 손금 + 주인공 손금 점선 동그라미) · 손금 풀이 칸 · QR 칸(찍은 날 · QR · LOTTE CINEMA)
//   두 줄 모두 1800×600 으로 그린다(v=0 바깥 변 · v=600 자르는 쪽). 원판에는 왼쪽 줄은 왼쪽으로(-90도), 오른쪽 줄은 오른쪽으로(+90도) 눕혀
//   글 윗머리가 늘 바깥 변 쪽 — 프린터가 바깥 네 변을 30px 자르고 칼이 x 590 쯤에 드는 버릇(CROP)에 두 줄이 같은 여백으로 맞는다.
//   휴대폰 · 화면에는 같은 줄을 세워서(눕히지 않고) 한 장씩 — renderSajuPalmStrip.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import type { PalmReport } from '@/lib/booth/programs/palm-reading'
import type { ReadingStory, SajuView } from '@/lib/booth/programs/reading'
import type { HandCutout } from './palm-cutout'
import type { PalmScan } from './palm-scan'
import { drawHand, meaning } from './palm-print'
import { LOTTE_PALM_LINES, LOTTE_PALM_TIPS } from './lotte-palm-lines'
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

export interface SajuPalmPrintInput {
  /** 사주 줄 얼굴 칸 — 찍은 사진 한 컷(뒷사람 흐림) */
  photo: Pic
  /** 얼굴(들) 가운데(0~1) — 칸에 이 자리로 자른다 */
  focus: { x: number; y: number } | null
  story: ReadingStory
  saju: SajuView
  palm: { report: PalmReport; scan: PalmScan; cut: HandCutout | null } | null
  /** 손바닥 사진 — 오린 손이 없을 때 손금 줄 첫 칸에 그대로 */
  palmPhoto: Pic | null
  /** 인쇄본 QR(그림) — 없으면 손금 줄 셋째 칸에 인장 */
  qr?: HTMLImageElement | null
}

const ART = '/assets/booth-programs/lotte-cine'
const art: Record<'logoCream' | 'seal' | 'lotte', HTMLImageElement | null> = { logoCream: null, seal: null, lotte: null }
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
  assets = Promise.all([font, img(`${ART}/logo-cream.png`), img(`${ART}/seal.png`), img(`${ART}/logo-lotte-cream.png`)])
    .then(([, logoCream, seal, lotte]) => { Object.assign(art, { logoCream, seal, lotte }) })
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
  // 자르는 쪽(가운데 x 600)은 틈 없이 끝까지 — 칼이 10px 밀리면 옆 줄의 검은 틈이 가는 띠로 묻어 나왔다
  if (vertical) ctx.fillRect(8, 0, w - 8, h)
  else ctx.fillRect(0, 8, w, h - 8)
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
/** 실제 인화(2026-12-29 사진)에서 잰 프린터 버릇 — 원판을 키워 바깥 네 변을 30px(2.5mm) 쯤 잘라 내고, 가운데 자르는 칼은 x 590 쯤(10px 왼쪽)에 든다.
 *  그래서 바깥 구멍이 반쪽 나고 맨 위 구멍 줄 · 맨 아래 로고가 잘렸다(사용자 「두 번째 장 여백」 · 「위아래로도 잘려」).
 *  구멍 · 글씨 · 로고를 모두 바깥 변에서 48px 넘게 들이고, 남는 여백이 그 버릇대로 잘렸을 때 양쪽이 비슷하게 남도록 놓는다. */
const CROP = 30


/** 사주 풀이 3~4문장 — 사주 이야기 세 줄에서(모자라면 덕담) */
export function sajuSentences(story: ReadingStory): string[] {
  const out = story.lines.flatMap(split)
  if (out.length < 3) out.push(story.wish)
  return out.slice(0, 4)
}

const split = (t: string) => (t.match(/[^.!?。]+[.!?。]?/g) ?? []).map((x) => x.trim()).filter((x) => x.length > 1)

/** 손을 못 쟀을 때(「이대로 할게요」) 손금 줄 글 — 손바닥 사진만 들어간다 */
const PALM_FALLBACK = ['손바닥에 새해의 길이 고르게 펼쳐져 있어요.', '지금 손에 쥔 것을 아끼면 더 큰 복이 들어와요.', '두 손으로 하는 일마다 정성이 묻어나는 해예요.']

/** 손금 풀이 3~4문장 — 손의 여덟 자리(손금 넷 · 손 모양 · 엄지 · 검지와 약지 · 새끼) 가운데 세 자리를 골라 그 자리 말(lotte-palm-lines.ts) 하나씩,
 *  넷째는 고른 자리 밖의 한마디. 주인공 손금(가장 뚜렷한 줄 — 손바닥 그림의 점선 동그라미)은 두 배로 자주 뽑힌다.
 *  손 측정값 + 사주 글로 고르니 같은 손 · 같은 글이면 화면 · 인화 · 휴대폰이 같은 줄(2026-12-29 겹침 점검 뒤 판을 손금 한 줄 → 손금 한 장으로 넓힘) */
export function palmSentences(story: ReadingStory, palm: SajuPalmPrintInput['palm']): string[] {
  if (!palm) return PALM_FALLBACK
  const r = palm.report
  let seed = (handSeed(palm) ^ textSeed(`${story.keyword}|${story.title}|${story.lines[0] ?? ''}`)) >>> 0
  const next = (n: number) => { const k = seed % n; seed = Math.floor(seed / n) || textSeed(String(seed + n)); return k }
  // 주인공 손금은 두 번 넣어 더 자주 — 늘 첫 줄로 두면 첫 줄이 손님 17%에게 같았다(가상 손님 300명, 2026-12-29 밤)
  const pool: { key: string; reading: string; tip?: string }[] = [r.hero, r.hero, r.lines.life, r.lines.head, r.lines.heart, r.lines.fate, r.shape, r.fingers.thumb, r.fingers.indexRing, r.fingers.little]
  const picked: typeof pool = []
  while (picked.length < 3 && pool.length) {
    const v = pool.splice(next(pool.length), 1)[0]
    if (!picked.some((x) => x.key === v.key)) picked.push(v)
  }
  const others = pool.filter((v) => !picked.some((x) => x.key === v.key))
  const out = picked.map((v) => {
    const said = LOTTE_PALM_LINES[v.key]
    return said?.length ? said[next(said.length)] : split(meaning(v.reading))[0]
  }).filter(Boolean)
  const tips = [...new Set(others.flatMap((v) => LOTTE_PALM_TIPS[v.key] ?? [split(v.tip ?? '')[0]]).filter(Boolean))]
  if (tips.length) out.push(tips[next(tips.length)])
  return [...new Set(out)].slice(0, 4)
}

/** 손금 줄 큰 글씨 — 주인공 손금 이름(앞 한자 낱말은 뺀다: 「天紋 감정선이 빼어난 손」 → 「감정선이 빼어난 손」) */
export function palmKeyword(palm: SajuPalmPrintInput['palm']): { keyword: string; title: string } {
  if (!palm) return { keyword: '새해의 손', title: '두 손에 담긴 정미년' }
  const r = palm.report
  return { keyword: r.hero.title.replace(/^[\u4e00-\u9fff]+\s*/, ''), title: r.shape.ko }
}

/** 글로 만든 수(FNV-1a) — 같은 손이라도 사람(사주 글)이 다르면 다른 줄 */
function textSeed(t: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0
  return h
}

/** 손 측정값으로 만든 작은 수 — 같은 손이면 늘 같다(화면 · 인화 · 휴대폰이 어긋나지 않게) */
function handSeed(palm: NonNullable<SajuPalmPrintInput['palm']>): number {
  const v = (palm.scan?.measure?.values ?? {}) as Record<string, number | undefined>
  let h = 0
  for (const k of ['palmRatio', 'fingerRatio', 'thumbAngle', 'spread', 'headSlope', 'lifeArc']) h = (h * 31 + Math.round((v[k] ?? 0) * 1000)) >>> 0
  return h
}



/** 손바닥 한 칸 — 오린 손 + 손금(어두운 와인빛 바탕). 손을 못 오렸으면 손바닥 사진 그대로, 사진도 없으면 빈 와인빛 */
function palmCell(ctx: Ctx, input: SajuPalmPrintInput, f: { x: number; y: number; w: number; h: number }) {
  const g = ctx.createRadialGradient(f.x + f.w / 2, f.y + f.h / 2, 20, f.x + f.w / 2, f.y + f.h / 2, Math.max(f.w, f.h) * 0.7)
  g.addColorStop(0, '#4a1d1f'); g.addColorStop(1, '#1d0c0c')
  ctx.fillStyle = g; ctx.fillRect(f.x, f.y, f.w, f.h)
  if (input.palm?.cut) {
    // 손금은 가늘게(2/3) · 금빛 — 주인공 손금만 밝은 금, 나머지는 옅은 금. 굵은 빨강 · 파랑 · 주황이 어린이 그림 같았다(2026-12-29 어사이드 3차 6-3)
    const hero = input.palm.report.hero.line
    const pale = 'rgba(226, 196, 140, 0.8)'
    const ink = { life: pale, head: pale, heart: pale, fate: pale, [hero]: '#f6d58c' }
    const anchors = drawHand(ctx, { report: input.palm.report, scan: input.palm.scan, cut: input.palm.cut }, f.x + 14, f.y + 16, f.w - 28, f.h - 32, true, { ink, width: 0.66, halo: 'rgba(40, 14, 12, 0.55)' })
    const at = anchors[hero]
    if (at) {
      // 주인공 손금 — 크림색 점선 동그라미(빨강은 자주 바탕에서 안 보였다)
      ctx.save(); ctx.lineCap = 'round'
      ctx.translate(at.x, at.y); ctx.rotate(-0.25)
      ctx.strokeStyle = 'rgba(20, 6, 6, 0.45)'; ctx.lineWidth = 6
      ctx.beginPath(); ctx.ellipse(0, 0, 50, 32, 0, 0, Math.PI * 2); ctx.stroke()
      ctx.setLineDash([9, 8]); ctx.strokeStyle = '#f6ead2'; ctx.lineWidth = 3.5
      ctx.beginPath(); ctx.ellipse(0, 0, 50, 32, 0, 0, Math.PI * 2); ctx.stroke()
      ctx.restore()
    }
  } else if (input.palmPhoto) {
    cover(ctx, input.palmPhoto, null, f.x, f.y, f.w, f.h)
  }
}


// ───────── 필름 한 줄(1800×600, v=0 바깥 · v=600 자르는 쪽) ─────────

const L = READING_H, S = 600
const TOP = 100, CELL_H = 436
/** 세 칸 — 그림 360 · 글 1000 · 끝 칸(양끝 60px, 잘린 뒤 30px) */
const CELL_A = { x: 60, y: TOP, w: 360, h: CELL_H }
const CELL_B = { x: CELL_A.x + CELL_A.w + 20, y: TOP, w: 1000, h: CELL_H }
const CELL_C = { x: CELL_B.x + CELL_B.w + 20, y: TOP, w: L - (CELL_B.x + CELL_B.w + 20) - 60, h: CELL_H }

/** 줄 바탕 · 구멍 · 가장자리 글씨 — 구멍 34개를 길이 가운데에(57 ~ 1743, 잘린 뒤 양끝 27px).
 *  옆은 바깥 50 ~ 74(잘린 뒤 20px) · 자르는 쪽 562 ~ 586(칼 590 이면 이 줄에 10px 가 더 붙어 24px · 600 이면 14px) */
function stripBase(ctx: Ctx, first: number) {
  filmBase(ctx, L, S, false)
  ctx.fillStyle = HOLE
  for (let u = 57; u + PERF_W <= L - 57; u += PERF_STEP) {
    roundRect(ctx, u, CROP + 20, PERF_W, PERF_H, 6); ctx.fill()
    roundRect(ctx, u, 562, PERF_W, PERF_H, 6); ctx.fill()
  }
  ;[CELL_A, CELL_B, CELL_C].forEach((f, i) => edgeText(ctx, `▸ ${first + i}   ${first + i}A`, f.x + 6, TOP - 12, 0))
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 76, TOP + CELL_H + 18, 0)
}

/** 어두운 칸 바탕(테두리 선 없이) */
function darkCell(ctx: Ctx, f: { x: number; y: number; w: number; h: number }, glow = true) {
  ctx.save()
  roundRect(ctx, f.x, f.y, f.w, f.h, 10); ctx.clip()
  if (glow) {
    const g = ctx.createRadialGradient(f.x + f.w * 0.5, f.y + f.h * 0.45, 40, f.x + f.w * 0.5, f.y + f.h * 0.45, f.w * 0.6)
    g.addColorStop(0, '#2e1f18'); g.addColorStop(1, '#120c0a')
    ctx.fillStyle = g
  } else ctx.fillStyle = '#120c0a'
  ctx.fillRect(f.x, f.y, f.w, f.h)
  grain(ctx, f.x, f.y, f.w, f.h, Math.round((f.w * f.h) / 270), 0.07)
  ctx.restore()
}

/** 풀이 칸 — 머리(작은 주황 줄) · 키워드 + 한 줄 · 금빛 선 · 3~4문장을 칸 세로 가운데에 */
function readingCell(ctx: Ctx, kicker: string, keyword: string, title: string, sentences: string[]) {
  const b = CELL_B
  darkCell(ctx, b)
  const tx = b.x + 48, tw = b.w - 96
  let size = 70
  ctx.font = `${size}px ${TITLE}`
  while (size > 46 && ctx.measureText(keyword).width > tw * 0.62) { size -= 4; ctx.font = `${size}px ${TITLE}` }
  const head = 30 + size + 20 + 22
  const room = b.h - 44 - head
  // 글 38px 에서 시작(2.9mm 는 기념품으로 작다, 어사이드 3차 9번) — 길면 22까지 줄여 맞춘다
  let fs = 38, lh = 55, lines: string[] = []
  for (; fs >= 22; fs -= 1) {
    lh = Math.round(fs * 1.45)
    ctx.font = `${fs}px ${MYEONGJO}`
    lines = sentences.flatMap((t) => wrap(ctx, t, tw))
    if (lines.length * lh <= room) break
  }
  const shown = lines.slice(0, Math.floor(room / lh))
  let ty = b.y + Math.max(20, (b.h - head - shown.length * lh) / 2)
  ctx.fillStyle = EDGE; ctx.font = `600 17px ${SANS}`
  spaced(ctx, kicker, tx, ty + 16, 4)
  ty += 30
  ctx.font = `${size}px ${TITLE}`; ctx.fillStyle = '#fbf0dc'; ctx.textAlign = 'left'
  ctx.fillText(keyword, tx, ty + size * 0.92, tw * 0.62)
  const kw = Math.min(tw * 0.62, ctx.measureText(keyword).width)
  ctx.fillStyle = '#d8c3a0'; ctx.font = `26px ${MYEONGJO}`
  ctx.fillText(title, tx + kw + 26, ty + size * 0.86, tw - kw - 26)
  ty += size + 20
  ctx.fillStyle = 'rgba(201, 166, 110, 0.6)'; ctx.fillRect(tx, ty, 120, 3)
  ty += 22
  ctx.fillStyle = CREAM; ctx.font = `${fs}px ${MYEONGJO}`
  shown.forEach((l, i) => ctx.fillText(l, tx, ty + lh * (i + 0.78), tw))
}

/** ① 사주 줄 — 얼굴 · 사주 풀이 · 네 기둥 */
function sajuStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  stripBase(ctx, 1)
  const a = CELL_A
  filmFrame(ctx, a.x, a.y, a.w, a.h, () => cover(ctx, input.photo, input.focus, a.x, a.y, a.w, a.h))
  readingCell(ctx, '살롱 데스티니  ·  2027 丁未年 사주', input.story.keyword, input.story.title, sajuSentences(input.story))
  // 네 기둥 — 위 cine SALON, 가운데 원국(시 · 일 · 월 · 년, 천간 위 · 지지 아래), 아래 띠 · 일간
  const c = CELL_C
  darkCell(ctx, c, false)
  const cx = c.x + c.w / 2
  if (art.logoCream) {
    const lw = 150, lh = lw * (art.logoCream.naturalHeight / art.logoCream.naturalWidth)
    ctx.drawImage(art.logoCream, cx - lw / 2, c.y + 34, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `28px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', cx, c.y + 62); ctx.textAlign = 'left'
  }
  // 태어난 시를 모르면 시주는 빼고 세 기둥(「—」 가 명조체로 「一」 처럼 보였다)
  const cols = input.saju.pillars.filter((p) => p.hanja).slice(0, 4)
  const colW = 56, x0 = cx - (cols.length * colW) / 2
  const y0 = c.y + 130
  ctx.textAlign = 'center'
  cols.forEach((p, i) => {
    const x = x0 + colW * i + colW / 2
    const [gan, ji] = [...(p.hanja ?? '')]
    ctx.fillStyle = 'rgba(201, 166, 110, 0.25)'; roundRect(ctx, x - 23, y0 - 6, 46, 150, 6); ctx.fill()
    ctx.fillStyle = '#fbf0dc'; ctx.font = `44px ${MYEONGJO}`
    ctx.fillText(gan, x, y0 + 48); ctx.fillText(ji, x, y0 + 116)
    ctx.fillStyle = '#c9a66e'; ctx.font = `600 16px ${SANS}`
    ctx.fillText(p.label, x, y0 + 176)
  })
  ctx.fillStyle = CREAM; ctx.font = `24px ${MYEONGJO}`
  ctx.fillText(`${input.saju.zodiac}띠 · ${input.saju.dayMaster.hanja} 일간`, cx, c.y + c.h - 40, c.w - 30)
  ctx.textAlign = 'left'
}

/** ② 손금 줄 — 손바닥 · 손금 풀이 · QR(찍은 날 · QR · LOTTE CINEMA). QR 이 없으면(인화지 QR 끔 · 휴대폰 사진) 인장 */
function palmStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  stripBase(ctx, 4)
  const a = CELL_A
  filmFrame(ctx, a.x, a.y, a.w, a.h, () => palmCell(ctx, input, a))
  const { keyword, title } = palmKeyword(input.palm)
  readingCell(ctx, '살롱 데스티니  ·  2027 丁未年 손금', keyword, title, palmSentences(input.story, input.palm))
  // QR 은 흰 바탕이 있어야 휴대폰이 읽는다 — 흰 둥근 판(조용한 여백 포함) 하나만 얹는다(2026-12-29 사용자 「어두운 배경으로 단순하게 QR만」)
  const c = CELL_C
  darkCell(ctx, c, false)
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2
  ctx.fillStyle = CREAM; ctx.font = `20px ${MYEONGJO}`
  spaced(ctx, stamp().date, cx, c.y + 46, 3, 'center')
  if (input.qr) {
    const q = Math.min(c.w, c.h) - 92, pad = 20
    roundRect(ctx, cx - q / 2 - pad, cy - q / 2 - pad, q + pad * 2, q + pad * 2, 10); ctx.fillStyle = '#ffffff'; ctx.fill()
    ctx.drawImage(input.qr, cx - q / 2, cy - q / 2, q, q)
  } else if (art.seal) {
    const s = 150; ctx.globalAlpha = 0.85; ctx.drawImage(art.seal, cx - s / 2, cy - s / 2, s, s); ctx.globalAlpha = 1
  }
  if (art.lotte) {
    const lh = 22, lw = lh * (art.lotte.naturalWidth / art.lotte.naturalHeight)
    ctx.drawImage(art.lotte, cx - lw / 2, c.y + c.h - 52, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `18px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', cx, c.y + c.h - 34, 4, 'center')
  }
}

/** 인쇄 원판 4×6 — 왼쪽 반에 사주 줄(왼쪽으로 눕힘), 오른쪽 반에 손금 줄(오른쪽으로 눕힘). 두 줄 모두 글 윗머리가 바깥 변 */
export function renderSajuPalmPrint(program: ProgramDef, input: SajuPalmPrintInput): string {
  void program
  const canvas = document.createElement('canvas')
  canvas.width = READING_W; canvas.height = READING_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 600, READING_H); ctx.clip()
  ctx.translate(0, READING_H); ctx.rotate(-Math.PI / 2)
  sajuStrip(ctx, input)
  ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.rect(600, 0, 600, READING_H); ctx.clip()
  ctx.translate(READING_W, 0); ctx.rotate(Math.PI / 2)
  palmStrip(ctx, input)
  ctx.restore()
  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}

/** 한 줄을 세워서(1800×600) — 휴대폰 저장 · 화면용. QR 은 넣지 않는다(휴대폰 사진의 주소라) */
export function renderSajuPalmStrip(kind: 'saju' | 'palm', input: SajuPalmPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = L; canvas.height = S
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  if (kind === 'saju') sajuStrip(ctx, input)
  else palmStrip(ctx, { ...input, qr: null })
  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
