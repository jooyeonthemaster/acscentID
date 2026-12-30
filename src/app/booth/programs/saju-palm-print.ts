'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 인화 원판 — 검은 바탕 위 35mm 필름 두 줄(2×6 × 2), 둘 다 가로.
//   원판은 4×6(1200×1800) 그대로 — 프린터 '2 inch cut'(cine-save.tsx 가 cut '2inch' 로 보낸다)이 가운데(x 600)를 잘라 2×6 두 장이 된다.
//   2026-12-29 밤 사용자: 「결과지 두 장 둘 다 가로 — 하나는 사주, 하나는 손금 · 사주 결과물에는 찍은 얼굴 사진 · 얼굴은 한 컷」
//     (그 전 판 — 왼쪽 세로 줄 얼굴 네 컷 · 오른쪽 가로 줄 손바닥 + 운세 — 은 git 기록에)
//   두 줄이 같은 틀(12-29 밤 인화 본 사용자 「두 장 일관되게」): [그림 | 풀이(같은 글 크기) | 기둥 넷 + 같은 QR(위 cine SALON · 찍은 날, 아래 띠 · 일간(손 모양) · LOTTE CINEMA)]
//   ① 사주 줄(원판 왼쪽 반): 얼굴 사진 · 사주 풀이 · 원국(일주 금빛)
//   ② 손금 줄(원판 오른쪽 반): 손바닥(오린 손 + 금빛 손금 + 주인공 손금 점선 동그라미) · 손금 풀이 · 손금 네 선(주인공 금빛)
//   두 줄 모두 1800×600 으로 그려 원판에 둘 다 같은 쪽(-90도)으로 눕힌다(12-29 현장 「방향이 달라 좌우 여백이 다르다」 — 전엔 왼쪽 -90 · 오른쪽 +90).
//   프린터가 바깥 네 변을 30px 자르고 칼이 x 590 쯤에 드는 버릇(CROP) — 줄 세로로 보이는 자리는 예전과 같다(renderSajuPalmPrint).
//   휴대폰 · 화면에는 같은 줄을 세워서(눕히지 않고) 한 장씩 — renderSajuPalmStrip.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { LINE_NAMES, type PalmReport } from '@/lib/booth/programs/palm-reading'
import type { ReadingStory, SajuView } from '@/lib/booth/programs/reading'
import type { HandCutout } from './palm-cutout'
import type { PalmScan } from './palm-scan'
import { drawHand, meaning } from './palm-print'
import { LOTTE_PALM_MEANS, LOTTE_PALM_SEEN, LOTTE_PALM_TIPS, LOTTE_SHAPE_NAME } from './lotte-palm-lines'
import { lotteLuckyLine, lotteSajuBasis } from '@/lib/booth/programs/lotte-saju-lines'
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
  /** 인쇄본 QR(그림) — 두 줄 끝 칸에 같은 QR. 없으면 인장 */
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


/** 풀이 한 줄 — 머리말(성향 · 올해 · 감정선 …) + 글. 인화지에서 머리말은 왼쪽 작은 금빛, 글은 그 오른쪽에 들여 쓴다(2026-12-30) */
export interface Said { label: string; text: string }

/** 사주 풀이 네 줄 — 성향(일간) · 올해(2027 십성) · 조심 · 행운(힘이 되는 오행). 근거(일간 · 십성)는 맨 위 작은 글씨(lotteSajuBasis) */
export function sajuSentences(story: ReadingStory, saju?: Pick<SajuView, 'yongsin'>): Said[] {
  const [nature, year, caution] = story.lines.map((l) => split(l)[0] ?? l)
  const out: Said[] = [{ label: '성향', text: nature }, { label: '올해', text: year }, { label: '조심', text: caution }]
  out.push(saju ? { label: '행운', text: lotteLuckyLine(saju.yongsin) } : { label: '한마디', text: story.wish })
  return out.filter((x) => x.text)
}

const split = (t: string) => (t.match(/[^.!?。]+[.!?。]?/g) ?? []).map((x) => x.trim()).filter((x) => x.length > 1)

/** 손을 못 쟀을 때(「이대로 할게요」) 손금 줄 글 — 손바닥 사진만 들어간다 */
const PALM_FALLBACK: Said[] = [
  { label: '손바닥', text: '선을 다 읽지 못했어요 — 사진으로 남겨 드려요.' },
  { label: '새해', text: '두 손으로 하는 일마다 정성이 묻어나는 해예요.' },
]

/** 손금 풀이 네 줄 — 가장 뚜렷한 줄 · 다른 줄 하나 · 손 모양 · 새해 한마디. 「무엇을 봤는지 — 그래서 무슨 뜻인지」(2026-12-30 사용자 「근거가 있는 거야?」)
 *  손 측정값 + 사주 글로 고르니 같은 손 · 같은 글이면 화면 · 인화 · 휴대폰이 같은 줄 */
export function palmSentences(story: ReadingStory, palm: SajuPalmPrintInput['palm']): Said[] {
  if (!palm) return PALM_FALLBACK
  const r = palm.report
  let seed = (handSeed(palm) ^ textSeed(`${story.keyword}|${story.title}|${story.lines[0] ?? ''}`)) >>> 0
  const next = (n: number) => { const k = seed % n; seed = Math.floor(seed / n) || textSeed(String(seed + n)); return k }
  const say = (key: string, fallback: string) => {
    const seen = LOTTE_PALM_SEEN[key], means = LOTTE_PALM_MEANS[key]
    return seen && means ? `${seen} — ${means[next(means.length)]}` : split(meaning(fallback))[0] ?? ''
  }
  const hero = r.hero.line
  const fate = Boolean(palm.scan.lines.find((l) => l.id === 'fate')?.present)
  const others = (['heart', 'head', 'life', ...(fate ? ['fate'] as const : [])] as const).filter((id) => id !== hero)
  const second = others[next(others.length)]
  const out: Said[] = [
    { label: LINE_NAMES[hero].ko, text: say(r.lines[hero].key, r.lines[hero].reading) },
    { label: LINE_NAMES[second].ko, text: say(r.lines[second].key, r.lines[second].reading) },
    { label: '손 모양', text: say(r.shape.key, r.shape.reading) },
  ]
  // 새해 한마디 — 한 줄에 드는 것(24자 이하)만
  const tips = [...new Set([r.hero, r.lines[second], r.shape, r.fingers.thumb, r.fingers.indexRing, r.fingers.little].flatMap((v) => LOTTE_PALM_TIPS[v.key] ?? []))].filter((t) => [...t].length <= 24)
  if (tips.length) out.push({ label: '새해', text: tips[next(tips.length)] })
  return out.filter((x) => x.text)
}

/** 손금 줄 큰 글씨 — 주인공 손금 이름(앞 한자 낱말은 뺀다: 「天紋 감정선이 빼어난 손」 → 「감정선이 빼어난 손」), 옆에 손 모양 이름(바람형 손) */
export function palmKeyword(palm: SajuPalmPrintInput['palm']): { keyword: string; title: string } {
  if (!palm) return { keyword: '새해의 손', title: '두 손에 담긴 정미년' }
  const r = palm.report
  return { keyword: r.hero.title.replace(/^[\u4e00-\u9fff]+\s*/, ''), title: LOTTE_SHAPE_NAME[r.shape.key] ?? r.shape.ko }
}

/** 손금 줄 맨 위 작은 글씨(근거) — 「2027 丁未年 손금 · 바람형 손 · 감정선이 가장 뚜렷」 */
function palmBasis(palm: SajuPalmPrintInput['palm']): string {
  if (!palm) return '2027 丁未年 손금'
  const r = palm.report
  return `2027 丁未年 손금  ·  ${LOTTE_SHAPE_NAME[r.shape.key] ?? r.shape.ko}  ·  ${LINE_NAMES[r.hero.line].ko}이 가장 뚜렷`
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
// 2026-12-29 밤 인화 본 사용자 「사주 쪽 여백 정렬이 안 맞고, 손금과 글자 크기 · 칸 비율이 다르다 · 둘 다 오른쪽에 같은 QR · 일주 월주 년주는 그 왼쪽 · 두 장 일관되게」
//   → 두 줄이 같은 틀: [그림 360 | 풀이 820 | 끝 칸 480 = 기둥 넷(사주 원국 · 손금 네 선) + 같은 QR]. 키워드 · 글 크기도 두 줄이 같은 값(layoutOf)

const L = READING_H, S = 600
const TOP = 100, CELL_H = 436
const CELL_A = { x: 60, y: TOP, w: 360, h: CELL_H }
const CELL_C = { x: L - 60 - 480, y: TOP, w: 480, h: CELL_H }
const CELL_B = { x: CELL_A.x + CELL_A.w + 20, y: TOP, w: CELL_C.x - 20 - (CELL_A.x + CELL_A.w + 20), h: CELL_H }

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

/** 풀이 칸 안 — 글 왼쪽 · 너비 · 위 여백(머리 줄 윗선이 두 줄에서 같은 자리) */
const PAD = 44
const TEXT_X = CELL_B.x + PAD, TEXT_W = CELL_B.w - PAD * 2
const HEAD_TOP = CELL_B.y + 40
const KW_MAX = 64, KW_MIN = 44
const FS_MAX = 36, FS_MIN = 28
const lineH = (fs: number) => Math.round(fs * 1.45)
const headH = (kw: number) => 28 + kw + 16 + 20
const roomOf = (kw: number) => CELL_B.y + CELL_B.h - 34 - (HEAD_TOP + headH(kw))

interface Reading { kicker: string; keyword: string; title: string; sentences: Said[] }
/** 줄바꿈한 한 줄 — 머리말은 그 글의 첫 줄에만 */
interface Row { label: string; text: string }
interface Layout { kw: number; fs: number; saju: Row[]; palm: Row[] }

function readings(input: SajuPalmPrintInput): { saju: Reading; palm: Reading } {
  const { keyword, title } = palmKeyword(input.palm)
  return {
    saju: { kicker: lotteSajuBasis(input.saju), keyword: input.story.keyword, title: input.story.title, sentences: sajuSentences(input.story, input.saju) },
    palm: { kicker: palmBasis(input.palm), keyword, title, sentences: palmSentences(input.story, input.palm) },
  }
}

/** 머리말 칸 — 가장 긴 머리말(「손 모양」 「한마디」) 너비 + 사이 */
const labelFont = (fs: number) => `600 ${Math.round(fs * 0.7)}px ${SANS}`
function labelW(ctx: Ctx, fs: number, all: Said[]): number {
  ctx.font = labelFont(fs)
  return Math.ceil(Math.max(...all.map((x) => ctx.measureText(x.label).width), 0)) + 18
}

/** 두 줄이 함께 쓰는 키워드 · 글 크기 — 두 풀이가 다 들어가는 가장 큰 값(글은 36 → 28). 28 에서도 넘치면 뒤 줄을 통째로 덜어 낸다(문장 중간에서 끊지 않게) */
function layoutOf(ctx: Ctx, r: { saju: Reading; palm: Reading }): Layout {
  let kw = KW_MAX
  const kwFits = (k: number) => [r.saju, r.palm].every((x) => { ctx.font = `${k}px ${TITLE}`; return ctx.measureText(x.keyword).width <= TEXT_W * 0.66 })
  while (kw > KW_MIN && !kwFits(kw)) kw -= 2
  const room = roomOf(kw)
  const all = [...r.saju.sentences, ...r.palm.sentences]
  const rowsOf = (said: Said[], fs: number): Row[] => {
    const lw = labelW(ctx, fs, all)
    ctx.font = `${fs}px ${MYEONGJO}`
    return said.flatMap((x) => wrap(ctx, x.text, TEXT_W - lw).map((t, i) => ({ label: i ? '' : x.label, text: t })))
  }
  const fits = (said: Said[], fs: number) => rowsOf(said, fs).length * lineH(fs) <= room
  let fs = FS_MAX
  while (fs > FS_MIN && !(fits(r.saju.sentences, fs) && fits(r.palm.sentences, fs))) fs -= 1
  const trim = (said: Said[]) => { let out = said; while (out.length > 1 && !fits(out, fs)) out = out.slice(0, -1); return rowsOf(out, fs).slice(0, Math.floor(room / lineH(fs))) }
  return { kw, fs, saju: trim(r.saju.sentences), palm: trim(r.palm.sentences) }
}

/** 풀이 칸 — 근거(작은 주황 줄) · 키워드 + 옆 글 · 금빛 선 · 머리말 붙은 풀이. 두 줄이 같은 자리 · 같은 크기 */
function readingCell(ctx: Ctx, r: Reading, rows: Row[], lay: Layout, all: Said[]) {
  const b = CELL_B
  darkCell(ctx, b)
  const tx = TEXT_X, tw = TEXT_W
  let ty = HEAD_TOP
  ctx.fillStyle = EDGE; ctx.font = `600 17px ${SANS}`; ctx.textAlign = 'left'
  spaced(ctx, r.kicker, tx, ty + 16, 3)
  ty += 28
  ctx.font = `${lay.kw}px ${TITLE}`; ctx.fillStyle = '#fbf0dc'
  ctx.fillText(r.keyword, tx, ty + lay.kw * 0.92, tw * 0.66)
  const kwW = Math.min(tw * 0.66, ctx.measureText(r.keyword).width)
  ctx.fillStyle = '#d8c3a0'; ctx.font = `26px ${MYEONGJO}`
  ctx.fillText(r.title, tx + kwW + 24, ty + lay.kw * 0.86, tw - kwW - 24)
  ty += lay.kw + 16
  ctx.fillStyle = 'rgba(201, 166, 110, 0.6)'; ctx.fillRect(tx, ty, 120, 3)
  ty += 20
  const lh = lineH(lay.fs), lw = labelW(ctx, lay.fs, all)
  rows.forEach((row, i) => {
    const base = ty + lh * (i + 0.8)
    if (row.label) { ctx.fillStyle = EDGE; ctx.font = labelFont(lay.fs); ctx.fillText(row.label, tx, base - lay.fs * 0.04) }
    ctx.fillStyle = CREAM; ctx.font = `${lay.fs}px ${MYEONGJO}`
    ctx.fillText(row.text, tx + lw, base, tw - lw)
  })
}

/** 끝 칸 — 왼쪽 기둥 넷(사주 원국 · 손금 선) · 오른쪽 같은 QR. 위: cine SALON | 찍은 날, 아래: 띠 · 일간(손 모양) | LOTTE CINEMA */
const COL_W = 46, COL_GAP = 8, COL_H = 132
const ZONE_L = { x: CELL_C.x + 24, w: 4 * COL_W + 3 * COL_GAP }
const ZONE_R = { x: ZONE_L.x + ZONE_L.w + 26, w: CELL_C.x + CELL_C.w - 24 - (ZONE_L.x + ZONE_L.w + 26) }
interface Pillar { top: string; bottom: string; label: string; hot: boolean }

function endCell(ctx: Ctx, input: SajuPalmPrintInput, cols: Pillar[], foot: string) {
  const c = CELL_C
  darkCell(ctx, c, false)
  const midY = c.y + c.h / 2
  const lcx = ZONE_L.x + ZONE_L.w / 2, rcx = ZONE_R.x + ZONE_R.w / 2
  // 위 줄 — 같은 높이
  const topY = c.y + 50
  if (art.logoCream) {
    const lw = 138, lh = lw * (art.logoCream.naturalHeight / art.logoCream.naturalWidth)
    ctx.drawImage(art.logoCream, lcx - lw / 2, topY - lh * 0.8, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `26px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', lcx, topY); ctx.textAlign = 'left'
  }
  ctx.fillStyle = CREAM; ctx.font = `20px ${MYEONGJO}`
  spaced(ctx, stamp().date, rcx, topY, 3, 'center')
  // 기둥 — 위아래 두 글자(천간 · 지지 / 선 이름 두 글자), 아래 이름. 주인공(일주 · 주인공 손금)은 금빛 판
  const block = COL_H + 34
  const y0 = midY - block / 2
  const x0 = lcx - (cols.length * COL_W + (cols.length - 1) * COL_GAP) / 2
  ctx.textAlign = 'center'
  cols.forEach((p, i) => {
    const x = x0 + i * (COL_W + COL_GAP) + COL_W / 2
    ctx.fillStyle = p.hot ? 'rgba(232, 196, 128, 0.92)' : 'rgba(201, 166, 110, 0.25)'
    roundRect(ctx, x - COL_W / 2, y0, COL_W, COL_H, 6); ctx.fill()
    ctx.fillStyle = p.hot ? '#2a160f' : '#fbf0dc'; ctx.font = `40px ${MYEONGJO}`
    ctx.fillText(p.top, x, y0 + 52); ctx.fillText(p.bottom, x, y0 + 112)
    ctx.fillStyle = '#c9a66e'; ctx.font = `600 15px ${SANS}`
    ctx.fillText(p.label, x, y0 + COL_H + 26)
  })
  // QR — 흰 둥근 판(조용한 여백 포함). 없으면(휴대폰 사진 · 인화지 QR 끔) 인장
  const q = 176, pad = 16
  if (input.qr) {
    // 아래에 「자세히 보기」 한 줄(2026-12-30 사용자 — 휴대폰에서 사주 · 손금 자세한 결과지) — 그 자리만큼 QR 을 조금 올린다
    const cy = midY - 12
    roundRect(ctx, rcx - q / 2 - pad, cy - q / 2 - pad, q + pad * 2, q + pad * 2, 10); ctx.fillStyle = '#ffffff'; ctx.fill()
    ctx.drawImage(input.qr, rcx - q / 2, cy - q / 2, q, q)
    ctx.fillStyle = '#e8c480'; ctx.font = `600 19px ${SANS}`
    spaced(ctx, '자세히 보기 ›', rcx, cy + q / 2 + pad + 30, 2, 'center')
  } else if (art.seal) {
    const sz = 140; ctx.globalAlpha = 0.85; ctx.drawImage(art.seal, rcx - sz / 2, midY - sz / 2, sz, sz); ctx.globalAlpha = 1
  }
  // 아래 줄 — 같은 높이
  const footY = c.y + c.h - 38
  ctx.fillStyle = CREAM; ctx.font = `22px ${MYEONGJO}`
  ctx.fillText(foot, lcx, footY, ZONE_L.w + 20)
  if (art.lotte) {
    const lh = 20, lw = lh * (art.lotte.naturalWidth / art.lotte.naturalHeight)
    ctx.drawImage(art.lotte, rcx - lw / 2, footY - lh + 3, lw, lh)
  } else {
    ctx.font = `16px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', rcx, footY, 4, 'center')
  }
  ctx.textAlign = 'left'
}

/** ① 사주 줄 — 얼굴 · 사주 풀이 · 원국(태어난 시를 모르면 세 기둥) + QR */
function sajuStrip(ctx: Ctx, input: SajuPalmPrintInput, lay: Layout) {
  stripBase(ctx, 1)
  const a = CELL_A
  filmFrame(ctx, a.x, a.y, a.w, a.h, () => cover(ctx, input.photo, input.focus, a.x, a.y, a.w, a.h))
  const rs = readings(input)
  readingCell(ctx, rs.saju, lay.saju, lay, [...rs.saju.sentences, ...rs.palm.sentences])
  // 「—」 가 명조체로 「一」 처럼 보여 모르는 기둥은 뺀다
  const cols = input.saju.pillars.filter((p) => p.hanja).slice(0, 4).map((p) => {
    const [top = '', bottom = ''] = [...(p.hanja ?? '')]
    return { top, bottom, label: p.label, hot: p.label === '일주' }
  })
  endCell(ctx, input, cols, `${input.saju.zodiac}띠 · ${input.saju.dayMaster.hanja} 일간`)
}

/** ② 손금 줄 — 손바닥 · 손금 풀이 · 손금 네 선(운명선은 있을 때만, 주인공 손금 금빛) + 같은 QR */
function palmStrip(ctx: Ctx, input: SajuPalmPrintInput, lay: Layout) {
  stripBase(ctx, 4)
  const a = CELL_A
  filmFrame(ctx, a.x, a.y, a.w, a.h, () => palmCell(ctx, input, a))
  const rs = readings(input), r = rs.palm
  readingCell(ctx, r, lay.palm, lay, [...rs.saju.sentences, ...rs.palm.sentences])
  const hero = input.palm?.report.hero.line
  const fate = Boolean(input.palm?.scan.lines.find((l) => l.id === 'fate')?.present) || hero === 'fate'
  const ids = (['life', 'head', 'heart', ...(fate ? ['fate'] as const : [])] as const)
  const cols = ids.map((id) => {
    const [top = '', bottom = ''] = [...LINE_NAMES[id].hanja]
    return { top, bottom, label: LINE_NAMES[id].ko, hot: id === hero }
  })
  endCell(ctx, input, cols, r.title || '손금')
}

/** 인쇄 원판 4×6 — 왼쪽 반에 사주 줄(왼쪽으로 눕힘), 오른쪽 반에 손금 줄(오른쪽으로 눕힘). 두 줄 모두 글 윗머리가 바깥 변 */
export function renderSajuPalmPrint(program: ProgramDef, input: SajuPalmPrintInput): string {
  void program
  const canvas = document.createElement('canvas')
  canvas.width = READING_W; canvas.height = READING_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const lay = layoutOf(ctx, readings(input))
  // 두 줄을 같은 쪽으로 눕힌다(둘 다 -90도, 글 윗머리가 원판 왼쪽) — 2026-12-29 현장 인화 「서로 방향이 다르게 나와 가로로 놓으면 좌우 여백이 다르다」.
  //   예전엔 왼쪽 줄 -90 · 오른쪽 줄 +90 이라 프린터가 원판 위아래를 다르게 자르면 두 장의 왼쪽 · 오른쪽 여백이 서로 반대로 달랐다. 같은 쪽이면 늘 같다.
  //   줄 세로(v)로 보이는 자리는 예전과 같게 — 왼쪽 줄은 원판 x 30 ~ 590(v 30 ~ 590), 오른쪽 줄은 x 590 ~ 1170 이 v 30 ~ 610 이 되도록 x = 560 + v 에 그린다
  //   (칼 x 590 · 바깥 30px 자름, CROP). v 600 ~ 610(원판 x 1160 ~ 1170)은 필름 색으로 미리 깐다
  ctx.fillStyle = FILM; ctx.fillRect(1160, 0, READING_W - 1160, READING_H)
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 590, READING_H); ctx.clip()
  ctx.translate(0, READING_H); ctx.rotate(-Math.PI / 2)
  sajuStrip(ctx, input, lay)
  ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.rect(590, 0, READING_W - 590, READING_H); ctx.clip()
  ctx.translate(560, READING_H); ctx.rotate(-Math.PI / 2)
  palmStrip(ctx, input, lay)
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
  // 두 장이 같은 글 크기가 되게 — 인화본과 같은 값(layoutOf)
  const lay = layoutOf(ctx, readings(input))
  if (kind === 'saju') sajuStrip(ctx, { ...input, qr: null }, lay)
  else palmStrip(ctx, { ...input, qr: null }, lay)
  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
