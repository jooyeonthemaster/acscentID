'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 4×6 세로 한 장(1200×1800) — 2026-12-26 「35mm 필름 스트립」으로 바꿈(사용자 「시네필들이 좋아할 만한 결과물」):
//   검은 필름 · 양옆 구멍 · 가장자리 글씨(가짜 필름 이름 SAFETY FILM · 칸 번호) / ① 와이드 스틸 컷(얼굴 + 자막) ② 무성영화 자막 카드(키워드 · 띠 · 일간 · 새해 한 줄 | 2027 丁未年 · 원국 여덟 칸 · 오행)
//   ③ 손금 카드 / 맨 아래 입장권 ADMIT ONE(행운 · 덕담 | 점선 | 반쪽표에 QR 또는 인장) / 롯데 행사 띠. 아래 줄들은 그 전 「살롱 포스트카드」 때 기록:
// (옛) 「살롱 포스트카드」(CARTE POSTALE)의 결(2026-12-25, 고객 행사 자료):
//   크림 엽서 종이 · 붉은 새틴 리본 · 「Salon」 밀랍 인장 · 카페24 클래식타입 제목 · 브랜드 RED #992B2F · GOLD #BD9B6A.
//   위: cine SALON 로고 · Salon Destiny / 왼쪽: 붉은 아치 문 안의 얼굴(AI 살롱 초상 · 또는 찍은 사진 그대로 — 뒷사람은 흐리게)
//   오른쪽: 2027 丁未年 · 원국 여덟 칸 · 오행 · 띠 · 일간 · 도움 기운 · 키워드 / 가운데: 정미년 새해 한 줄 / 아래: 주인공 손금(오린 손 + 손금 · 한 낱말 · 한 줄)
//   엽서 뒷면 칸: CARTE POSTALE · 줄 위에 행운 · 덕담 · 안내 | 우표(TIMBRE) 칸에 자세한 풀이 QR(또는 인장)
//   맨 아래: 행사 띠(PRINT_BAND_H — 문구 · 색은 src/lib/booth/lotte-cine/brand.ts)
// 2026-12-26 어사이드 1차 검토(O3 · T6) — 영어 장식은 CARTE POSTALE · TIMBRE 둘만(소인 · Salon Destiny · Four Pillars · My Keyword · Palm Reading · from cine Salon 뺌),
//   가장 작은 글 22px 안팎, 손금 제목 한자 뺌, 키워드 외톨이 줄 없앰, 안내는 한 줄, 띠는 로고 없이 두 줄, 찍은 사진은 아치 안 가장자리를 와인빛으로
// 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG). 인화지 QR 을 켜면 인쇄본만 우표 칸에 QR 이 들어간다(QR 은 폰 저장 사진의 주소라 폰 사진에는 넣을 수 없다).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { keywordOf, type PalmReport } from '@/lib/booth/programs/palm-reading'
import { sajuNatureOf, type ReadingStory, type SajuView } from '@/lib/booth/programs/reading'
import { ELEMENT_HANJA, GAN, GAN_ELEMENT, GAN_HANJA, JI, JI_ELEMENT, JI_HANJA, principalStemOf, sipseongOf, type Element } from '@/lib/saju'
import { LOTTE_PRINT_BAND, PRINT_BAND_H } from '@/lib/booth/lotte-cine/brand'
import type { HandCutout } from './palm-cutout'
import type { PalmScan } from './palm-scan'
import { drawHand, meaning } from './palm-print'
import { grain } from './portrait-print'
import { READING_H, READING_W, wrap } from './reading-print'

type Ctx = CanvasRenderingContext2D
type Pic = HTMLImageElement | HTMLCanvasElement

const TITLE = "'csp-title', 'Pretendard', sans-serif"
const SCRIPT = "'nh-serif', 'Times New Roman', serif"
const MYEONGJO = "'nh-myeongjo', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const HANJA = "'nh-hanja', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const SANS = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"

/** 엽서 종이 · 글 · 브랜드 색(로고 제안서) */
const PAPER = '#f8efe4'
const INK = '#3b2622'
const BODY = '#5b4238'
const MUTE = '#9a8076'
const RED = '#992b2f'
const GOLD = '#bd9b6a'
const RULE = 'rgba(189, 155, 106, 0.7)'
const ELEMENT_ORDER: Element[] = ['목', '화', '토', '금', '수']
/** 오행 칸 색 — 사주 카드와 같은 뜻, 빛깔만 엽서(브랜드 빨강 · 금)에 맞춰 차분하게 */
const CELL: Record<Element, { bg: string; ink: string; edge?: string }> = {
  목: { bg: '#4f7d5a', ink: '#ffffff' },
  화: { bg: RED, ink: '#ffffff' },
  토: { bg: '#c9a24a', ink: '#2b1d10' },
  금: { bg: '#fffaf2', ink: '#2b1d10', edge: GOLD },
  수: { bg: '#2c2a33', ink: '#ffffff' },
}

/** 엽서 맨 아래 한 줄 — 개인정보 · 동의 글은 넣지 않는다(2026-12-26 사용자 「넣지마」) */
export const SAJU_PALM_NOTICE = '재미로 보는 새해 운세예요'
/** 손금 제목 앞 한자 이름(예: 「天紋 감정선이 …」)을 뗀다 */
const plainTitle = (t: string) => t.replace(/^[\u4e00-\u9fff]+\s*/, '')

export interface SajuPalmPrintInput {
  /** 얼굴 — AI 초상(portrait true) 또는 찍은 사진(뒷사람 흐림) */
  photo: Pic
  portrait: boolean
  /** 찍은 사진일 때 얼굴(들) 가운데(0~1) */
  focus: { x: number; y: number } | null
  story: ReadingStory
  saju: SajuView
  palm: { report: PalmReport; scan: PalmScan; cut: HandCutout | null } | null
  /** 인쇄본 QR(그림) — 없으면 우표 칸에 인장 */
  qr?: HTMLImageElement | null
  /** QR 로 더 볼 수 있는 풀이 장 수(「풀이 N장 더 보기」) */
  more?: number
}

const ART = '/assets/booth-programs/lotte-cine'
const art: Record<'logoRed' | 'logoCream' | 'ribbon' | 'seal' | 'band' | 'lotte', HTMLImageElement | null> = { logoRed: null, logoCream: null, ribbon: null, seal: null, band: null, lotte: null }
let assets: Promise<void> | null = null
/** 글꼴(카페24 클래식타입) · 행사 그림(로고 · 리본 · 인장 · 띠 그림) — 처음 한 번 받아 둔다. 못 받으면 그림 없이 그린다 */
export function loadSajuPalmPrintAssets(): Promise<void> {
  if (assets) return assets
  const img = (src: string | null) => new Promise<HTMLImageElement | null>((resolve) => {
    if (!src) return resolve(null)
    const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = src
  })
  const font = (async () => {
    try { const f = new FontFace('csp-title', "url(/fonts/cafe24-classic/Cafe24ClassicType-Regular.woff2) format('woff2')"); await f.load(); document.fonts.add(f) } catch { /* 기본 글꼴 */ }
  })()
  assets = Promise.all([font, img(`${ART}/logo-red.png`), img(`${ART}/logo-cream.png`), img(`${ART}/ribbon.png`), img(`${ART}/seal.png`), img(LOTTE_PRINT_BAND.image), img(`${ART}/logo-lotte-cream.png`)])
    .then(([, logoRed, logoCream, ribbon, seal, band, lotte]) => { Object.assign(art, { logoRed, logoCream, ribbon, seal, band, lotte }) })
  return assets
}

function para(ctx: Ctx, text: string, font: string, color: string, lh: number, x: number, y: number, w: number, draw = true, max = 9): number {
  ctx.font = font
  let lines = wrap(ctx, text, w)
  if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = `${lines[max - 1].replace(/[.,]?\s*$/, '')}…` }
  if (draw) { ctx.fillStyle = color; ctx.textAlign = 'left'; lines.forEach((l, i) => ctx.fillText(l, x, y + lh * (i + 0.78))) }
  return lines.length * lh
}

function rule(ctx: Ctx, x: number, y: number, w: number, dash = false) {
  ctx.save()
  if (dash) ctx.setLineDash([4, 6])
  ctx.strokeStyle = RULE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke()
  ctx.restore()
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

/** 사진을 칸에 꽉 차게 — 초상은 가운데 위쪽(지시문이 얼굴을 위 가운데에 둔다), 찍은 사진은 얼굴(들)을 위 40% 쯤에 */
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

interface Glyph { hanja: string; element: Element; sipseong: string }
function columnsOf(saju: SajuView) {
  const dayGan = saju.dayMaster.gan
  const count: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 }
  const cols = saju.pillars.map((p) => {
    const gi = p.hanja ? GAN_HANJA.indexOf(p.hanja[0]) : -1, ji = p.hanja ? JI_HANJA.indexOf(p.hanja[1]) : -1
    if (gi < 0 || ji < 0) return { label: p.label, gan: null as Glyph | null, ji: null as Glyph | null }
    count[GAN_ELEMENT[gi]]++; count[JI_ELEMENT[ji]]++
    return {
      label: p.label,
      gan: { hanja: GAN_HANJA[gi], element: GAN_ELEMENT[gi], sipseong: p.label === '일주' ? '나' : sipseongOf(dayGan, GAN[gi]) },
      ji: { hanja: JI_HANJA[ji], element: JI_ELEMENT[ji], sipseong: sipseongOf(dayGan, principalStemOf(JI[ji])) },
    }
  })
  return { cols, count }
}

// ───────── 오른쪽 — 사주 ─────────

function sajuColumn(ctx: Ctx, input: SajuPalmPrintInput, x: number, y0: number, w: number, bottom: number, opts: { rows?: boolean; keyword?: boolean } = {}) {
  const { saju, story } = input
  let y = y0
  ctx.textAlign = 'left'; ctx.fillStyle = RED
  ctx.font = `48px ${TITLE}`; ctx.fillText('2027', x, y + 42)
  const yw = ctx.measureText('2027 ').width
  ctx.fillStyle = INK; ctx.font = `36px ${HANJA}`; ctx.fillText('丁未年', x + yw, y + 40)
  y += 58
  ctx.fillStyle = GOLD; ctx.fillRect(x, y, w, 2); ctx.fillRect(x, y + 6, w, 1)
  y += 22

  // 원국 여덟 칸(시 · 일 · 월 · 년)
  const { cols, count } = columnsOf(saju)
  const gap = 14, cw = (w - gap * 3) / 4, cell = Math.min(cw, 86)
  cols.forEach((col, i) => {
    const cx = x + i * (cw + gap) + cw / 2
    ctx.textAlign = 'center'
    ctx.fillStyle = MUTE; ctx.font = `22px ${MYEONGJO}`; ctx.fillText(col.label, cx, y + 20)
    ;[col.gan, col.ji].forEach((g, k) => {
      const cy = y + 32 + k * (cell + 10), left = cx - cell / 2
      if (!g) {
        ctx.strokeStyle = RULE; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); roundRect(ctx, left + 1, cy + 1, cell - 2, cell - 2, 12); ctx.stroke(); ctx.setLineDash([])
        ctx.fillStyle = MUTE; ctx.font = `21px ${MYEONGJO}`; ctx.fillText('모름', cx, cy + cell / 2 + 8)
        return
      }
      const c = CELL[g.element]
      ctx.fillStyle = c.bg; roundRect(ctx, left, cy, cell, cell, 12); ctx.fill()
      // 칸마다 금빛 안쪽 줄(초대장 테두리 결)
      ctx.strokeStyle = c.edge ?? 'rgba(227, 203, 156, 0.75)'; ctx.lineWidth = c.edge ? 2 : 1.5
      roundRect(ctx, left + 4, cy + 4, cell - 8, cell - 8, 9); ctx.stroke()
      ctx.fillStyle = c.ink; ctx.font = `${Math.round(cell * 0.6)}px ${HANJA}`; ctx.fillText(g.hanja, cx, cy + cell * 0.72)
    })
    ctx.fillStyle = INK; ctx.font = `22px ${MYEONGJO}`; ctx.fillText(col.ji?.sipseong ?? '', cx, y + 32 + cell * 2 + 10 + 26)
  })
  y += 32 + cell * 2 + 10 + 42

  // 오행 개수
  const unit = w / 5
  ELEMENT_ORDER.forEach((el, i) => {
    const cx = x + i * unit, c = CELL[el]
    ctx.fillStyle = c.bg; ctx.beginPath(); ctx.arc(cx + 11, y + 12, 10, 0, Math.PI * 2); ctx.fill()
    if (c.edge) { ctx.strokeStyle = c.edge; ctx.lineWidth = 2; ctx.stroke() }
    ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `23px ${HANJA}`; ctx.fillText(ELEMENT_HANJA[el], cx + 27, y + 21)
    ctx.font = `25px ${MYEONGJO}`; ctx.fillStyle = count[el] ? INK : MUTE; ctx.fillText(String(count[el]), cx + 56, y + 22)
  })
  y += 42
  if (opts.rows === false) return y
  rule(ctx, x, y, w, true)
  y += 8

  // 띠 · 일간 · 도움 기운
  const zodiacHanja = saju.pillars.find((p) => p.label === '년주')?.hanja?.[1] ?? ''
  const nature = sajuNatureOf(saju.dayMaster.gan)
  const rows: [string, string][] = [
    ['띠', `${saju.zodiac}띠${zodiacHanja ? ` · ${zodiacHanja}` : ''}`],
    ['일간', `${saju.dayMaster.hanja}${ELEMENT_HANJA[saju.dayMaster.element]} · ${nature.image}`],
    ['도움 기운', `${ELEMENT_HANJA[saju.yongsin]}(${saju.yongsin})`],
  ]
  for (const [k, v] of rows) {
    ctx.textAlign = 'left'
    ctx.fillStyle = MUTE; ctx.font = `22px ${MYEONGJO}`; ctx.fillText(k, x, y + 30)
    ctx.fillStyle = INK; ctx.font = `26px ${MYEONGJO}`; ctx.fillText(v, x + 108, y + 31, w - 108)
    y += 40
  }
  y += 12
  if (opts.keyword === false) return y

  // 올해의 키워드 — 카페24 클래식타입(행사 제목 글꼴) · 브랜드 빨강
  ctx.fillStyle = MUTE; ctx.font = `22px ${MYEONGJO}`; ctx.fillText('올해의 키워드', x, y + 22)
  y += 30
  // 한 줄에 들면 한 줄(줄여서라도 52px 까지), 안 되면 두 줄을 고르게 — 한두 글자만 아랫줄에 남는 외톨이 줄을 막는다(검토 T6)
  const kw = story.keyword
  let size = 72
  ctx.font = `${size}px ${TITLE}`
  while (size > 52 && ctx.measureText(kw).width > w) { size -= 4; ctx.font = `${size}px ${TITLE}` }
  let kl = [kw]
  if (ctx.measureText(kw).width > w) {
    size = 64; ctx.font = `${size}px ${TITLE}`
    const words = kw.split(' ')
    let best: string[] | null = null
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ')
      const diff = Math.abs(ctx.measureText(a).width - ctx.measureText(b).width)
      if (ctx.measureText(a).width <= w && ctx.measureText(b).width <= w && (!best || diff < Math.abs(ctx.measureText(best[0]).width - ctx.measureText(best[1]).width))) best = [a, b]
    }
    kl = best ?? wrap(ctx, kw, w).slice(0, 2)
  }
  ctx.fillStyle = RED
  kl.forEach((l, i) => ctx.fillText(l, x, y + size * (0.9 + i * 1.02)))
  y += size * (0.9 + (kl.length - 1) * 1.02) + 18
  para(ctx, story.title, `28px ${MYEONGJO}`, BODY, 38, x, y, w, true, Math.max(1, Math.floor((bottom - y) / 38)))
  return bottom
}

// ───────── 가운데 아래 — 손금 ─────────

function palmBlock(ctx: Ctx, palm: NonNullable<SajuPalmPrintInput['palm']>, x: number, y: number, w: number, h: number) {
  const r = palm.report
  const handW = 236
  // 오린 손(손금 빛) — 금줄 두른 크림 칸 위에
  ctx.save()
  ctx.fillStyle = '#fffaf2'; roundRect(ctx, x, y, handW, h, 18); ctx.fill()
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, x, y, handW, h, 18); ctx.stroke()
  ctx.strokeStyle = 'rgba(189, 155, 106, 0.5)'; ctx.lineWidth = 1; roundRect(ctx, x + 7, y + 7, handW - 14, h - 14, 13); ctx.stroke()
  ctx.beginPath(); roundRect(ctx, x + 8, y + 8, handW - 16, h - 16, 12); ctx.clip()
  drawHand(ctx, { report: r, scan: palm.scan, cut: palm.cut }, x + 8, y + 10, handW - 16, h - 20, true)
  ctx.restore()
  const tx = x + handW + 34, tw = w - handW - 34
  let cy = y + 2
  ctx.textAlign = 'left'
  ctx.fillStyle = RED; ctx.font = `34px ${TITLE}`; ctx.fillText('손금', tx, cy + 34)
  const lw = ctx.measureText('손금').width
  ctx.fillStyle = MUTE; ctx.font = `24px ${MYEONGJO}`; ctx.fillText(`· ${r.shape.ko}`, tx + lw + 14, cy + 32, tw - lw - 14)
  cy += 48
  const kw = keywordOf(r.hero.key) || r.hero.type
  ctx.fillStyle = INK; ctx.font = `58px ${TITLE}`
  const kwW = Math.min(tw * 0.5, ctx.measureText(kw).width)
  ctx.fillText(kw, tx, cy + 54, tw * 0.5)
  ctx.fillStyle = RED; ctx.font = `25px ${MYEONGJO}`; ctx.fillText(plainTitle(r.hero.title), tx + kwW + 22, cy + 50, tw - kwW - 22)
  cy += 76
  cy += para(ctx, meaning(r.hero.reading), `25px ${MYEONGJO}`, BODY, 36, tx, cy, tw, true, 2)
  cy += 6
  // 남은 높이만큼만(풀이가 두 줄이면 한마디는 한 줄) — 아래 금줄 · 엽서 칸을 넘지 않게
  const room = Math.floor((y + h - cy + 6) / 34)
  if (room > 0) para(ctx, r.hero.tip, `24px ${MYEONGJO}`, RED, 34, tx, cy, tw, true, Math.min(2, room))
}

/** 손을 못 잰 손님(손바닥이 안 보였는데 「이 사진으로」) — 손금 칸에는 손 모양 대신 짧은 안내 */
function palmMissing(ctx: Ctx, x: number, y: number, w: number) {
  ctx.textAlign = 'left'
  ctx.fillStyle = RED; ctx.font = `34px ${TITLE}`; ctx.fillText('손금', x, y + 36)
  para(ctx, '손바닥이 잘 보이지 않아 이번에는 손금을 긋지 못했어요. 다음에 손가락을 활짝 펴고 다시 들러 주세요.', `25px ${MYEONGJO}`, BODY, 36, x, y + 56, w, true, 3)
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

// ───────── 맨 아래 — 행사 띠 ─────────

function band(ctx: Ctx) {
  const y = READING_H - PRINT_BAND_H, b = LOTTE_PRINT_BAND
  if (art.band) { cover(ctx, art.band, null, 0, y, READING_W, PRINT_BAND_H); return }
  ctx.fillStyle = b.bg; ctx.fillRect(0, y, READING_W, PRINT_BAND_H)
  // 위 금줄 두 가닥
  ctx.fillStyle = GOLD; ctx.fillRect(0, y, READING_W, 3); ctx.fillRect(0, y + 8, READING_W, 1)
  // 롯데시네마 로고(로고 제안서 1쪽, 크림) + 행사 한 줄(2026-12-26 사용자 「둘 다 넣고」) — 로고를 못 받으면 글자로
  if (art.lotte) {
    const lh = 40, lw = lh * (art.lotte.naturalWidth / art.lotte.naturalHeight)
    ctx.drawImage(art.lotte, (READING_W - lw) / 2, y + 34, lw, lh)
  } else {
    ctx.fillStyle = b.ink; ctx.font = `30px ${TITLE}`
    spaced(ctx, b.line1, READING_W / 2, y + 72, 6, 'center')
  }
  ctx.fillStyle = b.ink; ctx.globalAlpha = 0.85; ctx.font = `500 23px ${SANS}`; ctx.textAlign = 'center'
  ctx.fillText(b.line2, READING_W / 2, y + 114)
  ctx.globalAlpha = 1
}

// ───────── 35mm 필름 스트립(2026-12-26 사용자 「시네필들이 좋아할 만한 결과물」 → 필름 스트립) ─────────

const FILM = '#17110e'
const HOLE = '#efe3cf'
const EDGE = '#d99a3e'
const CREAM = '#f3e6cf'
const PERF_W = 46, PERF_H = 30, PERF_STEP = 62, PERF_X = 30

/** 필름 구멍(양옆) — 종이 빛이 비치는 둥근 네모 */
function perforations(ctx: Ctx, h: number) {
  ctx.fillStyle = HOLE
  for (let y = 20; y + PERF_H < h - 10; y += PERF_STEP) {
    roundRect(ctx, PERF_X, y, PERF_W, PERF_H, 7); ctx.fill()
    roundRect(ctx, READING_W - PERF_X - PERF_W, y, PERF_W, PERF_H, 7); ctx.fill()
  }
}

/** 가장자리 글씨(필름 가장자리에 찍힌 이름 · 번호) — 세로로 */
function edgeText(ctx: Ctx, text: string, x: number, y: number, rot: number, color = EDGE, size = 19) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.fillStyle = color; ctx.font = `600 ${size}px ${SANS}`; ctx.textAlign = 'left'
  spaced(ctx, text, 0, 0, 3)
  ctx.restore()
}

/** 필름 칸(프레임) 길 — 35mm 칸처럼 모서리가 살짝 둥글다 */
function frame(ctx: Ctx, x: number, y: number, w: number, h: number) { roundRect(ctx, x, y, w, h, 16) }

/** 자막 — 흰 글자 · 검은 테두리(영화 자막 결) */
function subtitle(ctx: Ctx, text: string, cx: number, y: number, w: number) {
  ctx.font = `600 38px ${SANS}`; ctx.textAlign = 'center'
  const lines = wrap(ctx, text, w).slice(0, 2)
  lines.forEach((l, i) => {
    const ly = y - (lines.length - 1 - i) * 50
    ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)'; ctx.strokeText(l, cx, ly, w)
    ctx.fillStyle = '#fffbe9'; ctx.fillText(l, cx, ly, w)
  })
}

/** 무성영화 자막 카드 — 크림 종이 · 금줄 두 겹 · 모서리 마름모 */
function intertitle(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save()
  frame(ctx, x, y, w, h); ctx.clip()
  ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h)
  const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 40, x + w / 2, y + h / 2, w * 0.7)
  g.addColorStop(0, 'rgba(255, 252, 244, 0.75)'); g.addColorStop(1, 'rgba(214, 190, 160, 0.35)')
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h)
  grain(ctx, x, y, w, h, 500, 0.05)
  ctx.restore()
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; roundRect(ctx, x + 14, y + 14, w - 28, h - 28, 10); ctx.stroke()
  ctx.lineWidth = 1; roundRect(ctx, x + 21, y + 21, w - 42, h - 42, 7); ctx.stroke()
  ctx.fillStyle = GOLD
  for (const [dx, dy] of [[x + 21, y + 21], [x + w - 21, y + 21], [x + 21, y + h - 21], [x + w - 21, y + h - 21]]) {
    ctx.beginPath(); ctx.moveTo(dx, dy - 8); ctx.lineTo(dx + 8, dy); ctx.lineTo(dx, dy + 8); ctx.lineTo(dx - 8, dy); ctx.closePath(); ctx.fill()
  }
}

/** 키워드 — 한 줄(줄여서 48px 까지), 안 되면 낱말 사이를 고르게 두 줄. 그린 높이를 돌려준다 */
function keywordLines(ctx: Ctx, kw: string, x: number, y: number, w: number, max = 76): number {
  let size = max
  ctx.font = `${size}px ${TITLE}`
  while (size > 48 && ctx.measureText(kw).width > w) { size -= 4; ctx.font = `${size}px ${TITLE}` }
  let kl = [kw]
  if (ctx.measureText(kw).width > w) {
    size = 60; ctx.font = `${size}px ${TITLE}`
    const words = kw.split(' ')
    let best: string[] | null = null
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ')
      const ok = ctx.measureText(a).width <= w && ctx.measureText(b).width <= w
      if (ok && (!best || Math.abs(ctx.measureText(a).width - ctx.measureText(b).width) < Math.abs(ctx.measureText(best[0]).width - ctx.measureText(best[1]).width))) best = [a, b]
    }
    kl = best ?? wrap(ctx, kw, w).slice(0, 2)
  }
  ctx.fillStyle = RED; ctx.textAlign = 'left'
  kl.forEach((l, i) => ctx.fillText(l, x, y + size * (0.9 + i * 1.02), w))
  return size * (0.9 + (kl.length - 1) * 1.02) + 16
}

/** 맨 아래 입장권 — 왼쪽 본표(행운 · 덕담 · 안내) | 점선 | 오른쪽 반쪽표(QR 또는 인장). 양 끝은 반달 홈 */
function ticket(ctx: Ctx, input: SajuPalmPrintInput, x: number, y: number, w: number, h: number) {
  const notch = 16, stubW = 250, sx = x + w - stubW
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x + 10, y); ctx.lineTo(x + w - 10, y); ctx.arcTo(x + w, y, x + w, y + 10, 10)
  ctx.lineTo(x + w, y + h / 2 - notch); ctx.arc(x + w, y + h / 2, notch, -Math.PI / 2, Math.PI / 2, true)
  ctx.lineTo(x + w, y + h - 10); ctx.arcTo(x + w, y + h, x + w - 10, y + h, 10)
  ctx.lineTo(x + 10, y + h); ctx.arcTo(x, y + h, x, y + h - 10, 10)
  ctx.lineTo(x, y + h / 2 + notch); ctx.arc(x, y + h / 2, notch, Math.PI / 2, -Math.PI / 2, true)
  ctx.lineTo(x, y + 10); ctx.arcTo(x, y, x + 10, y, 10); ctx.closePath()
  ctx.fillStyle = PAPER; ctx.fill()
  ctx.clip(); grain(ctx, x, y, w, h, 300, 0.05)
  ctx.restore()
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; roundRect(ctx, x + 12, y + 12, sx - x - 24, h - 24, 6); ctx.stroke()
  // 점선(뜯는 곳) · 반달 홈 위아래
  ctx.save(); ctx.setLineDash([3, 9]); ctx.lineCap = 'round'; ctx.strokeStyle = MUTE; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(sx, y + 18); ctx.lineTo(sx, y + h - 18); ctx.stroke(); ctx.restore()
  ctx.fillStyle = FILM; ctx.beginPath(); ctx.arc(sx, y, 12, 0, Math.PI); ctx.fill(); ctx.beginPath(); ctx.arc(sx, y + h, 12, Math.PI, 0); ctx.fill()

  // 본표
  const tx = x + 40, tw = sx - x - 80
  ctx.textAlign = 'left'; ctx.fillStyle = RED; ctx.font = `34px ${TITLE}`
  const aw = spaced(ctx, 'ADMIT ONE', tx, y + 60, 6)
  ctx.fillStyle = MUTE; ctx.font = `400 20px ${SANS}`; ctx.fillText(SAJU_PALM_NOTICE, tx + aw + 22, y + 57, tw - aw - 22)
  rule(ctx, tx, y + 80, tw)
  ctx.font = `24px ${MYEONGJO}`; ctx.fillStyle = BODY
  ctx.fillText(`행운의 색 ${input.story.lucky.color} · 행운의 물건 ${input.story.lucky.item}`, tx, y + 114, tw)
  const rowH = h >= 230 ? 66 : 0
  para(ctx, `“${input.story.wish}”`, `25px ${MYEONGJO}`, INK, 34, tx, y + 126, tw, true, Math.max(1, Math.floor((h - 140 - rowH) / 34)))
  // 영화표 칸 — 상영관 · 상영일 · 상영시간(입장권 높이가 될 때만)
  if (rowH) {
    const cells: [string, string][] = [['상영관', '씨네살롱'], ['개봉', '2027. 1. 1'], ['상영시간', '365일']]
    const cw = tw / cells.length, ry = y + h - 26 - rowH + 14
    cells.forEach(([k, v], i) => {
      const cx0 = tx + i * cw
      if (i) { ctx.fillStyle = RULE; ctx.fillRect(cx0 - 1, ry + 4, 1.5, rowH - 16) }
      ctx.textAlign = 'left'; ctx.fillStyle = MUTE; ctx.font = `500 18px ${SANS}`; ctx.fillText(k, cx0 + (i ? 18 : 0), ry + 18)
      ctx.fillStyle = RED; ctx.font = `28px ${TITLE}`; ctx.fillText(v, cx0 + (i ? 18 : 0), ry + 52, cw - 24)
    })
    rule(ctx, tx, ry - 6, tw, true)
  }

  // 반쪽표 — QR(인쇄본) 또는 살롱 인장
  const cx = sx + stubW / 2
  if (input.qr) {
    // QR 약 13~16mm — 반쪽표 높이에 맞춰 크게(휴대폰으로 멀리서도 읽히게)
    const q = Math.min(176, h - 52)
    ctx.drawImage(input.qr, cx - q / 2, y + 12, q, q)
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `600 21px ${SANS}`
    ctx.fillText(input.more ? `풀이 ${input.more}장 더 보기` : '풀이 더 보기', cx, y + h - 14, stubW - 24)
  } else if (art.seal) {
    const s = 150; ctx.drawImage(art.seal, cx - s / 2, y + (h - s) / 2, s, s)
  } else {
    ctx.textAlign = 'center'; ctx.fillStyle = RED; ctx.font = `italic 44px ${SCRIPT}`; ctx.fillText('Salon', cx, y + h / 2 + 16)
  }
}

export function renderSajuPalmPrint(program: ProgramDef, input: SajuPalmPrintInput): string {
  void program
  const W = READING_W, H = READING_H
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const filmH = H - PRINT_BAND_H
  // 필름 바탕(따뜻한 검정) · 구멍 · 결
  ctx.fillStyle = FILM; ctx.fillRect(0, 0, W, filmH)
  const sheen = ctx.createLinearGradient(0, 0, W, 0)
  sheen.addColorStop(0, 'rgba(255, 220, 170, 0.05)'); sheen.addColorStop(0.5, 'rgba(255, 220, 170, 0)'); sheen.addColorStop(1, 'rgba(255, 220, 170, 0.05)')
  ctx.fillStyle = sheen; ctx.fillRect(0, 0, W, filmH)
  perforations(ctx, filmH)

  const FX = 128, FW = W - FX * 2
  // 맨 위 — 리더(로고 · 2027 신년운세)
  if (art.logoCream) {
    const lw = 250, lh = lw * (art.logoCream.naturalHeight / art.logoCream.naturalWidth)
    ctx.drawImage(art.logoCream, (W - lw) / 2, 22, lw, lh)
  } else {
    ctx.fillStyle = CREAM; ctx.font = `44px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', W / 2, 62)
  }

  // ① 스틸 컷 — 주인공(얼굴) · 와이드 화면 · 아래 자막
  const f1 = { x: FX, y: 92, w: FW, h: 470 }
  ctx.save(); frame(ctx, f1.x, f1.y, f1.w, f1.h); ctx.clip()
  ctx.fillStyle = '#2a1214'; ctx.fillRect(f1.x, f1.y, f1.w, f1.h)
  cover(ctx, input.photo, input.portrait ? null : input.focus, f1.x, f1.y, f1.w, f1.h)
  // 필름 색(살짝 따뜻하게) · 가장자리 어둡게 · 결
  ctx.fillStyle = 'rgba(120, 70, 30, 0.10)'; ctx.fillRect(f1.x, f1.y, f1.w, f1.h)
  const v = ctx.createRadialGradient(f1.x + f1.w / 2, f1.y + f1.h * 0.45, f1.h * 0.38, f1.x + f1.w / 2, f1.y + f1.h * 0.45, f1.w * 0.62)
  v.addColorStop(0, 'rgba(10, 4, 2, 0)'); v.addColorStop(1, 'rgba(10, 4, 2, 0.6)')
  ctx.fillStyle = v; ctx.fillRect(f1.x, f1.y, f1.w, f1.h)
  grain(ctx, f1.x, f1.y, f1.w, f1.h, 900, 0.07)
  subtitle(ctx, input.story.title, W / 2, f1.y + f1.h - 34, f1.w - 120)
  ctx.restore()

  // ② 자막 카드 — 왼쪽: 올해의 키워드 · 풀이 · 새해 한 줄 | 오른쪽: 2027 丁未年 · 원국 여덟 칸 · 오행
  const f2 = { x: FX, y: f1.y + f1.h + 22, w: FW, h: 452 }
  intertitle(ctx, f2.x, f2.y, f2.w, f2.h)
  const pad = 46, colGap = 40
  const rw = 404, rx = f2.x + f2.w - pad - rw
  const lx = f2.x + pad, lw = rx - colGap - lx
  let ly = f2.y + pad + 4
  ctx.textAlign = 'left'; ctx.fillStyle = MUTE; ctx.font = `22px ${MYEONGJO}`; ctx.fillText('올해의 키워드', lx, ly + 22)
  ly += 30
  ly += keywordLines(ctx, input.story.keyword, lx, ly, lw)
  const zodiacHanja = input.saju.pillars.find((p) => p.label === '년주')?.hanja?.[1] ?? ''
  const nature = sajuNatureOf(input.saju.dayMaster.gan)
  ctx.fillStyle = BODY; ctx.font = `24px ${MYEONGJO}`
  // 일간 그림말이 키워드와 같으면(「단단한 바위」 등) 겹치지 않게 한자만
  const dm = `${input.saju.dayMaster.hanja}${ELEMENT_HANJA[input.saju.dayMaster.element]}${nature.image === input.story.keyword ? '' : ` ${nature.image}`}`
  ctx.fillText(`${input.saju.zodiac}띠${zodiacHanja ? ` ${zodiacHanja}` : ''} · ${dm}`, lx, ly + 22, lw)
  ly += 42
  rule(ctx, lx, ly, lw, true)
  ly += 18
  ctx.fillStyle = RED; ctx.font = `30px ${TITLE}`; ctx.fillText('새해', lx, ly + 32)
  ly += 46
  const line = input.story.lines[1] || input.story.lines[0]
  para(ctx, line, `26px ${MYEONGJO}`, INK, 38, lx, ly, lw, true, Math.max(1, Math.floor((f2.y + f2.h - pad - ly) / 38)))
  ctx.fillStyle = RULE; ctx.fillRect(rx - colGap / 2, f2.y + pad, 1.5, f2.h - pad * 2)
  sajuColumn(ctx, input, rx, f2.y + pad - 2, rw, f2.y + f2.h - pad, { rows: false, keyword: false })

  // ③ 손금 카드
  const f3 = { x: FX, y: f2.y + f2.h + 22, w: FW, h: 292 }
  intertitle(ctx, f3.x, f3.y, f3.w, f3.h)
  if (input.palm) palmBlock(ctx, input.palm, f3.x + 40, f3.y + 34, f3.w - 80, f3.h - 68)
  else palmMissing(ctx, f3.x + 52, f3.y + 40, f3.w - 104)

  // 가장자리 글씨 — 왼쪽은 필름 이름, 오른쪽은 칸 번호
  const stock = 'CINE SALON 2027  ◆  SAFETY FILM  ◆  '
  const ty = f3.y + f3.h + 24
  ctx.font = `600 19px ${SANS}`
  const stockLen = [...stock].reduce((a, ch) => a + ctx.measureText(ch).width + 3, 0)
  for (let y = 120; y + stockLen < ty - 10; y += 560) edgeText(ctx, stock, 98, y, Math.PI / 2)
  ;[f1, f2, f3].forEach((f, i) => {
    edgeText(ctx, `▸ ${i + 1}`, W - 104, f.y + 10, Math.PI / 2)
    edgeText(ctx, `${i + 1}A`, W - 104, f.y + f.h / 2 + 10, Math.PI / 2)
  })

  // 맨 아래 — 입장권
  ticket(ctx, input, FX - 30, ty, FW + 60, filmH - ty - 18)

  // 맨 아래 — 롯데시네마 행사 띠
  band(ctx)

  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
