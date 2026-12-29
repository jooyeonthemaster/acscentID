'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 인화 원판 — 검은 바탕 위 35mm 필름 두 줄(2×6 × 2).
//   원판은 4×6(1200×1800) 그대로 — 프린터 '2 inch cut'(cine-save.tsx 가 cut '2inch' 로 보낸다)이 가운데(x 600)를 잘라 2×6 두 장이 된다.
//   2026-12-26 사용자: 「하나는 얼굴 3장과 손바닥 1장 이미지만 4컷 아래로, 두 번째 장에 운세를 — 가로로 긴 쪽으로, 3~4문장」
//   2026-12-29 실제 인화를 보고 사용자: 「테두리 여백이 안 맞는다 · 테두리를 없애자」 → 「검은 바탕에 35mm 필름 스트립 두 장, 그 위에 결과물이 나오는 것처럼」
//     (12/28 크림 상영권 · 아치 창 판은 git 기록에). 바탕이 끝까지 검정이라 자르는 자리가 밀려도 여백 차이가 보이지 않는다. 테두리 선은 넣지 않는다.
//   2026-12-29 저녁 사용자: 「4컷을 쭉 이어지게 얼굴 사진, 손금은 그 가로 결과물에 · 옷 합성은 필요 없다」 → 얼굴 네 컷 · 손바닥은 오른쪽 줄 첫 칸 · AI 초상 없음
//   ① 왼쪽 줄(600×1800, 세로): 검은 바탕 · 필름 · 양옆 구멍 · 가장자리 글씨 / cine SALON / 얼굴 네 컷(연속 촬영) / 찍은 날 · LOTTE CINEMA
//   ② 오른쪽 줄(600×1800 을 눕혀 1800×600 으로 그린다): 구멍은 위아래 / 손바닥 한 칸(오린 손 + 금빛 손금 + 주인공 손금 점선 동그라미) · 운세 한 칸(키워드 · 3~4문장) · 어두운 QR 칸(QR 하나만)
// 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG). 인화지 QR 을 켜면 인쇄본만 반쪽표에 QR 이 들어간다(QR 은 폰 저장 사진의 주소라 폰 사진에는 넣을 수 없다).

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

/** 맨 아래 안내 한 줄 — 개인정보 · 동의 글은 넣지 않는다(2026-12-26 사용자 「넣지마」) */
export const SAJU_PALM_NOTICE = '재미로 보는 새해 운세예요'

export interface SajuPalmPrintInput {
  /** 첫 컷(뒷사람 흐림) — 네 컷을 못 받았을 때 대신 */
  photo: Pic
  /** 옛 AI 초상 표시 — 롯데는 2026-12-29부터 늘 false(찍은 사진 그대로) */
  portrait: boolean
  /** 얼굴(들) 가운데(0~1) — 네 컷 모두 이 자리로 자른다 */
  focus: { x: number; y: number } | null
  story: ReadingStory
  saju: SajuView
  palm: { report: PalmReport; scan: PalmScan; cut: HandCutout | null } | null
  /** 얼굴 네 컷(연속 촬영) — 왼쪽 줄 1~4칸 */
  shots: Pic[]
  /** 손바닥 사진 — 오린 손이 없을 때 오른쪽 줄 첫 칸에 그대로 */
  palmPhoto: Pic | null
  /** 인쇄본 QR(그림) — 없으면 반쪽표에 인장 */
  qr?: HTMLImageElement | null
  /** QR 로 더 볼 수 있는 풀이 장 수(「풀이 N장 더 보기」) */
  more?: number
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

/** 운세 3~4문장 — 사주 이야기(앞 · 둘째 줄)에서 둘, 손금 풀이 · 한마디에서 하나씩(손을 못 쟀으면 사주 셋째 줄 · 덕담)
 *  2026-12-28 「너무 일관된 결과」 점검 — 손금 한마디가 주인공 손금(12가지)에 묶여 위 세 가지가 손님 57%였다 →
 *  한마디는 주인공 손금 · 손 모양 · 엄지 · 검지와 약지 · 새끼손가락의 tip 가운데 손 측정값으로 하나 고른다(같은 손이면 화면 · 인화가 같은 줄) */
export function fortuneSentences(story: ReadingStory, palm: SajuPalmPrintInput['palm']): string[] {
  const split = (t: string) => (t.match(/[^.!?。]+[.!?。]?/g) ?? []).map((x) => x.trim()).filter((x) => x.length > 1)
  const saju = [...split(story.lines[0] ?? ''), ...split(story.lines[1] ?? '')]
  const out = saju.slice(0, 2)
  if (palm) {
    // 2026-12-29 겹침 점검 — 셋째 줄이 주인공 손금 풀이(12가지)에 묶여 가상 손님 55%가 같은 문장이었다 →
    //   손의 여덟 자리 가운데 하나(주인공 손금은 두 배)를 고르고, 그 자리 말 네 가지(lotte-palm-lines.ts) 가운데 하나.
    //   넷째 줄(한마디)도 여덟 자리 tip 가운데 셋째 줄과 다른 자리에서. 손 측정값 + 사주 글로 고르니 같은 손 · 같은 글이면 화면 · 인화가 같다
    const r = palm.report
    const seed = (handSeed(palm) ^ textSeed(`${story.keyword}|${story.title}|${story.lines[0] ?? ''}`)) >>> 0
    const spots = [r.hero, r.hero, r.lines.life, r.lines.head, r.lines.heart, r.lines.fate, r.shape, r.fingers.thumb, r.fingers.indexRing, r.fingers.little]
    const spot = spots[seed % spots.length]
    const said = LOTTE_PALM_LINES[spot.key]
    out.push(said?.length ? said[Math.floor(seed / spots.length) % said.length] : split(meaning(spot.reading))[0] ?? split(meaning(r.hero.reading))[0])
    const tips = [...new Set([r.hero, r.lines.life, r.lines.head, r.lines.heart, r.lines.fate, r.shape, r.fingers.thumb, r.fingers.indexRing, r.fingers.little]
      .filter((v) => v !== spot).flatMap((v) => LOTTE_PALM_TIPS[v.key] ?? [split(v.tip ?? '')[0]]).filter(Boolean))]
    out.push(tips[Math.floor(seed / 97) % tips.length] ?? split(r.hero.tip)[0])
  } else {
    out.push(...split(story.lines[2] ?? '').slice(0, 1))
  }
  if (out.length < 3) out.push(...saju.slice(2), story.wish)
  return out.slice(0, 4)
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


// ───────── ① 왼쪽 줄 — 사진 네 컷(세로) ─────────

function photoStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  const W = 600, H = READING_H
  filmBase(ctx, W, H, true)
  ctx.fillStyle = HOLE
  // 구멍 34줄을 위아래 가운데에(63 ~ 1737) — 프린터가 30px 씩 잘라도 양끝 33px 가 남는다.
  //   옆은 바깥 50 ~ 86(잘린 뒤 20px 남음) · 자르는 쪽 532 ~ 568(칼 590 이면 22px · 600 이면 32px)
  for (let y = 63; y + PERF_H <= H - 63; y += PERF_STEP) {
    roundRect(ctx, CROP + 20, y, PERF_W, PERF_H, 6); ctx.fill()
    roundRect(ctx, 532, y, PERF_W, PERF_H, 6); ctx.fill()
  }
  // 네 칸 자리 — 가로 가운데 310 = 잘린 뒤 남는 줄(30 ~ 590)의 가운데
  const fx = 110, fw = 400, top = 122, bottom = H - 140, gap = 18
  const mid = fx + fw / 2
  // 맨 위 — cine SALON
  if (art.logoCream) {
    const lw = 190, lh = lw * (art.logoCream.naturalHeight / art.logoCream.naturalWidth)
    ctx.drawImage(art.logoCream, mid - lw / 2, 64, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `36px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', mid, 100)
  }
  // 네 칸 — 얼굴 네 컷을 이어서(필름 한 줄처럼)
  const fh = (bottom - top - gap * 3) / 4
  const frames = [0, 1, 2, 3].map((i) => ({ x: fx, y: top + i * (fh + gap), w: fw, h: fh }))
  frames.forEach((f, i) => {
    const pic = input.shots[i] ?? input.shots[0] ?? input.photo
    filmFrame(ctx, f.x, f.y, f.w, f.h, () => cover(ctx, pic, input.focus, f.x, f.y, f.w, f.h))
  })
  // 가장자리 글씨 — 왼쪽 필름 이름, 오른쪽 칸 번호
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 92, top + 20, Math.PI / 2)
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 92, top + fh * 2 + gap * 2 + 20, Math.PI / 2)
  frames.forEach((f, i) => {
    edgeText(ctx, `▸ ${i + 1}`, 515, f.y + 14, Math.PI / 2)
    edgeText(ctx, `${i + 1}A`, 515, f.y + f.h / 2 + 6, Math.PI / 2)
  })
  // 맨 아래 — 찍은 날 · 롯데시네마
  const { date } = stamp()
  ctx.fillStyle = CREAM; ctx.font = `22px ${MYEONGJO}`
  spaced(ctx, date, mid, H - 100, 3, 'center')
  if (art.lotte) {
    const lh = 24, lw = lh * (art.lotte.naturalWidth / art.lotte.naturalHeight)
    ctx.drawImage(art.lotte, mid - lw / 2, H - 84, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `20px ${TITLE}`; spaced(ctx, 'LOTTE CINEMA', mid, H - 64, 4, 'center')
  }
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

// ───────── ② 오른쪽 줄 — 운세(눕혀서 1800×600, v=0 바깥 · v=600 자르는 쪽) ─────────

function fortuneStrip(ctx: Ctx, input: SajuPalmPrintInput) {
  const L = READING_H, S = 600
  filmBase(ctx, L, S, false)
  ctx.fillStyle = HOLE
  // 구멍 34개를 길이 가운데에(57 ~ 1743, 잘린 뒤 양끝 27px).
  //   옆은 바깥 50 ~ 74(잘린 뒤 20px) · 자르는 쪽 562 ~ 586(칼 590 이면 이 줄에 10px 가 더 붙어 24px · 600 이면 14px)
  for (let u = 57; u + PERF_W <= L - 57; u += PERF_STEP) {
    roundRect(ctx, u, CROP + 20, PERF_W, PERF_H, 6); ctx.fill()
    roundRect(ctx, u, 562, PERF_W, PERF_H, 6); ctx.fill()
  }
  const top = 100, h = 436

  // 손바닥 칸 — 양끝 60px(잘린 뒤 30px). 세로로 긴 칸이라 손이 크게 든다
  const a = { x: 60, y: top, w: 360, h }
  filmFrame(ctx, a.x, a.y, a.w, a.h, () => palmCell(ctx, input, a))

  // 운세 칸 — 필름 위 자막(테두리 선 없이)
  const b = { x: a.x + a.w + 20, y: top, w: 1000, h }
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
  // 운세 글 34 → 38px 에서 시작(2.9mm 는 기념품으로 작다, 3차 9번) — 길면 아래에서 22까지 줄여 맞춘다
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

  // QR 칸 — 운세 칸과 같은 어두운 칸에 QR 하나만(2026-12-29 사용자 「어두운 배경으로 단순하게 QR만」).
  //   QR 은 흰 바탕이 있어야 휴대폰이 읽는다 — 흰 둥근 판(조용한 여백 포함) 하나만 얹는다. QR 이 없으면(인화지 QR 끔) 인장.
  const c = { x: b.x + b.w + 20, y: top, w: L - (b.x + b.w + 20) - 60, h }
  ctx.save()
  roundRect(ctx, c.x, c.y, c.w, c.h, 10); ctx.clip()
  ctx.fillStyle = '#120c0a'; ctx.fillRect(c.x, c.y, c.w, c.h)
  grain(ctx, c.x, c.y, c.w, c.h, 300, 0.07)
  ctx.restore()
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2
  if (input.qr) {
    // 흰 여백 약 3.2칸 → 4칸 넘게(바로 옆이 검정이라 휴대폰이 테를 잘못 잡지 않게, 3차 8번)
    const q = Math.min(c.w, c.h) - 72, pad = 20
    roundRect(ctx, cx - q / 2 - pad, cy - q / 2 - pad, q + pad * 2, q + pad * 2, 10); ctx.fillStyle = '#ffffff'; ctx.fill()
    ctx.drawImage(input.qr, cx - q / 2, cy - q / 2, q, q)
  } else if (art.seal) {
    const s = 150; ctx.globalAlpha = 0.85; ctx.drawImage(art.seal, cx - s / 2, cy - s / 2, s, s); ctx.globalAlpha = 1
  }

  // 가장자리 글씨(바깥쪽 구멍과 칸 사이 · 자르는 쪽 구멍과 칸 사이)
  ;[a, b, c].forEach((f, i) => edgeText(ctx, `▸ ${i + 5}   ${i + 5}A`, f.x + 6, top - 12, 0))
  edgeText(ctx, 'CINE SALON 2027  ◆  SAFETY FILM  ◆  5063', 76, top + h + 18, 0)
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
