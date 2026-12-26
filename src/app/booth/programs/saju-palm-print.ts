'use client'

// cine SALON 「AI 신년운세」(롯데시네마 lotte-cine-saju-palm · 사주 + 손금) 4×6 세로 한 장(1200×1800) — 「살롱 포스트카드」(CARTE POSTALE)의 결(2026-12-25, 고객 행사 자료):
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
const DRED = '#81292b'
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

/** 꾸밈줄 — 가는 금줄 둘 사이 마름모(행사 페이지 「꾸밈라인」) */
function ornament(ctx: Ctx, cx: number, y: number, half: number) {
  ctx.save()
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx - 16, y); ctx.moveTo(cx + 16, y); ctx.lineTo(cx + half, y); ctx.stroke()
  ctx.fillStyle = GOLD; ctx.beginPath(); ctx.moveTo(cx, y - 7); ctx.lineTo(cx + 7, y); ctx.lineTo(cx, y + 7); ctx.lineTo(cx - 7, y); ctx.closePath(); ctx.fill()
  ctx.beginPath(); ctx.arc(cx - 24, y, 2.5, 0, Math.PI * 2); ctx.arc(cx + 24, y, 2.5, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

/** 아치(위가 반원인 문) 길 */
function arch(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const r = w / 2
  ctx.beginPath()
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.arc(x + r, y + r, r, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath()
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

function sajuColumn(ctx: Ctx, input: SajuPalmPrintInput, x: number, y0: number, w: number, bottom: number) {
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

// ───────── 엽서 뒷면 칸 — CARTE POSTALE · 우표(TIMBRE) ─────────

/** 글자마다 띄워 쓴다(캔버스 letterSpacing 이 없는 브라우저도 같게) — 그린 너비를 돌려준다 */
function spaced(ctx: Ctx, text: string, x: number, y: number, gap: number, align: 'left' | 'center' = 'left'): number {
  const chars = [...text]
  const total = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + gap * (chars.length - 1)
  let px = align === 'center' ? x - total / 2 : x
  ctx.textAlign = 'left'
  for (const ch of chars) { ctx.fillText(ch, px, y); px += ctx.measureText(ch).width + gap }
  return total
}

/** 우표 — 톱니(구멍) 테두리 흰 종이 */
function stamp(ctx: Ctx, x: number, y: number, w: number, h: number) {
  const r = 6, step = 18
  ctx.save()
  ctx.shadowColor = 'rgba(80, 40, 30, 0.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3
  ctx.fillStyle = '#fffdf8'; ctx.fillRect(x, y, w, h)
  ctx.restore()
  // 가장자리 반원 구멍 — 종이색으로 덮어 톱니처럼
  ctx.fillStyle = PAPER
  for (let px = x + step / 2; px < x + w; px += step) { ctx.beginPath(); ctx.arc(px, y, r, 0, Math.PI * 2); ctx.arc(px, y + h, r, 0, Math.PI * 2); ctx.fill() }
  for (let py = y + step / 2; py < y + h; py += step) { ctx.beginPath(); ctx.arc(x, py, r, 0, Math.PI * 2); ctx.arc(x + w, py, r, 0, Math.PI * 2); ctx.fill() }
  ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; ctx.strokeRect(x + 12, y + 12, w - 24, h - 24)
}

function postcard(ctx: Ctx, input: SajuPalmPrintInput, x: number, y: number, w: number, h: number) {
  // 우표 칸 · QR 을 키웠다(QR 150 → 186px = 약 16mm, 휴대폰으로 멀리서도 읽히게 — 2026-12-26 어사이드 2차 D5)
  const sw = 236, sh = 282, sx = x + w - sw, sy = y + 4
  const textW = sx - x - 46
  // 제목 줄
  ctx.fillStyle = RED; ctx.font = `30px ${TITLE}`
  spaced(ctx, 'CARTE POSTALE', x, y + 34, 6)
  // 가운데 세로 금줄(엽서 뒷면 가름줄)
  ctx.fillStyle = RULE; ctx.fillRect(sx - 24, y + 4, 1.5, h - 8)
  // 줄 위에 — 행운 · 덕담
  let ly = y + 58
  const lineH = 50
  const write = (text: string, font: string, color: string) => {
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'left'
    const lines = wrap(ctx, text, textW)
    for (const l of lines.slice(0, 2)) { ctx.fillText(l, x + 4, ly + lineH - 14, textW); rule(ctx, x, ly + lineH, textW + 8); ly += lineH }
  }
  write(`행운의 색 ${input.story.lucky.color} · 행운의 물건 ${input.story.lucky.item}`, `24px ${MYEONGJO}`, BODY)
  write(`“${input.story.wish}”`, `26px ${MYEONGJO}`, INK)
  ly += 12
  para(ctx, SAJU_PALM_NOTICE, `400 22px ${SANS}`, MUTE, 30, x, ly, textW, true, 1)

  // 우표 칸 — QR(인쇄본) 또는 살롱 인장
  stamp(ctx, sx, sy, sw, sh)
  ctx.textAlign = 'center'; ctx.fillStyle = GOLD; ctx.font = `15px ${TITLE}`
  spaced(ctx, 'TIMBRE', sx + sw / 2, sy + 34, 4, 'center')
  if (input.qr) {
    const q = 186, qx = sx + (sw - q) / 2, qy = sy + 44
    ctx.drawImage(input.qr, qx, qy, q, q)
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `600 21px ${SANS}`
    ctx.fillText(input.more ? `풀이 ${input.more}장 더 보기` : '풀이 더 보기', sx + sw / 2, sy + sh - 22, sw - 28)
  } else if (art.seal) {
    const s = 160
    ctx.drawImage(art.seal, sx + (sw - s) / 2, sy + 60, s, s)
  } else {
    ctx.fillStyle = RED; ctx.font = `italic 44px ${SCRIPT}`; ctx.fillText('Salon', sx + sw / 2, sy + sh / 2 + 16)
  }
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

export function renderSajuPalmPrint(program: ProgramDef, input: SajuPalmPrintInput): string {
  void program
  const W = READING_W, H = READING_H, M = 70
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const paperH = H - PRINT_BAND_H
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.28, 80, W * 0.5, H * 0.28, W * 0.95)
  glow.addColorStop(0, 'rgba(255, 252, 244, 0.7)'); glow.addColorStop(1, 'rgba(240, 226, 208, 0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, paperH)
  grain(ctx, 0, 0, W, paperH, 1100, 0.05)

  // 초대장 테두리 — 금줄 두 겹(둥근 모서리)
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; roundRect(ctx, 26, 26, W - 52, paperH - 44, 26); ctx.stroke()
  ctx.lineWidth = 1; roundRect(ctx, 36, 36, W - 72, paperH - 64, 20); ctx.stroke()

  // 맨 위 — 리본(오른쪽 위) · 로고 · 살롱 데스티니
  if (art.ribbon) ctx.drawImage(art.ribbon, W - 400, 0, 400, 400 * (art.ribbon.naturalHeight / art.ribbon.naturalWidth))
  if (art.logoRed) {
    const lw = 300, lh = lw * (art.logoRed.naturalHeight / art.logoRed.naturalWidth)
    ctx.drawImage(art.logoRed, (W - lw) / 2, 66, lw, lh)
  } else {
    ctx.fillStyle = RED; ctx.font = `60px ${TITLE}`; ctx.textAlign = 'center'; ctx.fillText('cine SALON', W / 2, 120)
  }
  ornament(ctx, W / 2, 190, 200)

  // 왼쪽 — 붉은 아치 문 안의 얼굴
  const top = 236
  // 아치 높이 740 → 708 — 아래 우표 칸(QR)을 키운 만큼(2026-12-26 어사이드 2차 D5)
  const px = M + 10, pw = 500, ph = 708, py = top
  ctx.save()
  ctx.shadowColor = 'rgba(80, 30, 30, 0.3)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8
  ctx.fillStyle = DRED; arch(ctx, px - 14, py - 14, pw + 28, ph + 28); ctx.fill()
  ctx.restore()
  ctx.fillStyle = RED; arch(ctx, px - 10, py - 10, pw + 20, ph + 20); ctx.fill()
  ctx.save(); arch(ctx, px, py, pw, ph); ctx.clip()
  ctx.fillStyle = '#2a1214'; ctx.fillRect(px, py, pw, ph)
  cover(ctx, input.photo, input.portrait ? null : input.focus, px, py, pw, ph)
  // 찍은 사진(행사장 바탕이 그대로)은 가장자리를 와인빛으로 눌러 아치 문 안처럼(검토 O3)
  if (!input.portrait) {
    const v = ctx.createRadialGradient(px + pw / 2, py + ph * 0.42, pw * 0.32, px + pw / 2, py + ph * 0.42, ph * 0.72)
    v.addColorStop(0, 'rgba(79, 18, 22, 0)'); v.addColorStop(1, 'rgba(79, 18, 22, 0.62)')
    ctx.fillStyle = v; ctx.fillRect(px, py, pw, ph)
  }
  ctx.restore()
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; arch(ctx, px + 6, py + 6, pw - 12, ph - 12); ctx.stroke()
  ctx.strokeStyle = 'rgba(227, 203, 156, 0.9)'; ctx.lineWidth = 2; arch(ctx, px - 4, py - 4, pw + 8, ph + 8); ctx.stroke()

  // 오른쪽 — 사주
  const sx = px + pw + 48, sw = W - M - sx
  sajuColumn(ctx, input, sx, top - 4, sw, py + ph)

  // 가운데 — 정미년 새해 한 줄(AI 가 쓴 둘째 줄 — 2027 의 좋은 흐름)
  let y = py + ph + 32
  rule(ctx, M, y, W - M * 2)
  y += 14
  ctx.textAlign = 'left'; ctx.fillStyle = RED; ctx.font = `30px ${TITLE}`; ctx.fillText('새해', M, y + 36)
  const nw = ctx.measureText('새해').width + 24
  const line = input.story.lines[1] || input.story.lines[0]
  const lh = para(ctx, line, `27px ${MYEONGJO}`, BODY, 38, M + nw, y + 6, W - M * 2 - nw, true, 2)
  y += Math.max(52, lh + 12)
  rule(ctx, M, y, W - M * 2, true)
  y += 18

  // 아래 — 손금
  const footTop = paperH - 44 - 312
  if (input.palm) palmBlock(ctx, input.palm, M, y, W - M * 2, footTop - y - 22)
  else palmMissing(ctx, M, y, W - M * 2)

  // 엽서 뒷면 — CARTE POSTALE · 행운 · 덕담 · 안내 | 우표(QR 또는 인장)
  ornament(ctx, W / 2, footTop - 4, W / 2 - M)
  postcard(ctx, input, M, footTop + 16, W - M * 2, 292)

  // 맨 아래 — 롯데시네마 행사 띠
  band(ctx)

  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
