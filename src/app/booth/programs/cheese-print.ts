// CHEESE! 스튜디오 인화물 — 4×6 세로(1200×1800, 300dpi) 한 장에 찍은 네 컷을 2×2 로. AI 없이 기기 안에서 그린다.
// 배치(2026-11-25): 흔한 셀프사진관 2×2 4×6(my4cut 프레임 템플릿 1080×1620 — 칸 2:3 세로 · 좌우 여백 약 6% · 칸 사이 약 2% · 아래 글자 띠 약 9%)을 바탕으로,
// 칸은 3:4 세로(카메라가 가로라 여럿이 찍혀도 덜 잘리게), 아래 띠는 폰 저장 QR 까지 들어가게 조금 높게.
// 여백은 ANSAN 실물 시험(strip-print.ts 머리말 — 드라이버가 원판을 3~4% 키워 찍어 위아래 약 6~7mm · 좌우 약 4mm 가 잘린다)에 맞췄다.
// 프레임 8종(CHEESE_FRAMES)은 그림 파일 없이 색 · 선 · 글자로만 그린다(행사장 인터넷이 약해도 바로).

import { bricolage, jetbrains } from './fonts'
import { photoClip, rect, text, today, type Pic } from './print-designs'
import { qrKeepLabel, type StripQr } from './strip-print'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'

export const CHEESE_W = 1200
export const CHEESE_H = 1800
/** 칸 — 3:4 세로 두 줄 두 칸 */
const SIDE = 60
const TOP = 72
const GAP = 24
const CELL_W = (CHEESE_W - SIDE * 2 - GAP) / 2
const CELL_H = Math.round((CELL_W * 4) / 3)
const BAND_Y = TOP + CELL_H * 2 + GAP
/** 아래 띠 글자 · QR 의 아래 끝(용지 여분 확대에 잘리지 않게) */
const FOOT = 1716
/** 찍은 사진 비율(가로/세로) — 촬영 화면 · 칸 모두 3:4 */
export const CHEESE_SHOT_RATIO = 3 / 4

export interface CheeseFrame {
  id: string
  name: string
  /** 바탕 — 색 하나 또는 [위, 아래] 그라데이션 */
  paper: string | [string, string]
  /** 글자 */
  ink: string
  /** 작은 글자(날짜 · 안내) */
  sub: string
  /** 칸 둘레 가는 선(없으면 선 없음) */
  line?: string
  /** 고르는 화면 타일 이름 아래 작은 점 색 */
  dot: string
  /** 펀그라운드 별내 프레임 — 아래 띠에 펀그라운드 로고 · 받기 QR 자리(FG_CHEESE_FRAMES) */
  brand?: 'funground'
  /** 펀그라운드 프레임 강조색(굵은 선 · 작은 표지) */
  accent?: string
}

/** 프레임 8종 — 현대 스튜디오 톤(레트로 아님). 캐릭터 · 무늬 없이 바탕색과 글자색만 */
export const CHEESE_FRAMES: CheeseFrame[] = [
  { id: 'white', name: '퓨어 화이트', paper: '#ffffff', ink: '#111111', sub: '#6b6b6b', line: '#e6e6e6', dot: '#ffffff' },
  { id: 'black', name: '잉크 블랙', paper: '#0d0d0f', ink: '#f6f6f6', sub: '#9a9a9f', dot: '#0d0d0f' },
  { id: 'greige', name: '웜 그레이지', paper: '#e9e3da', ink: '#2a2520', sub: '#7d7368', dot: '#e9e3da' },
  { id: 'butter', name: '버터 크림', paper: '#fbf0cf', ink: '#3a2f12', sub: '#8d7a45', dot: '#fbf0cf' },
  { id: 'sage', name: '세이지 그린', paper: '#dbe4da', ink: '#1f3127', sub: '#5f7566', dot: '#dbe4da' },
  { id: 'sky', name: '더스티 블루', paper: '#dbe6f3', ink: '#1b2a44', sub: '#5e7090', dot: '#dbe6f3' },
  { id: 'blush', name: '블러시 핑크', paper: '#f6e0e2', ink: '#4a2229', sub: '#9a6a71', dot: '#f6e0e2' },
  { id: 'chrome', name: '실버 크롬', paper: ['#f4f5f7', '#c3c7ce'], ink: '#15171b', sub: '#5b6069', line: 'rgba(255,255,255,0.7)', dot: '#d6d9de' },
]

/**
 * 펀그라운드 별내 프레임(2026-12-08 사용자 지시 — 「심플하고 모던 · 로고 · 다운로드 QR 은 한 쪽에 꼭」). 펀그라운드 사이트에서는 이 넷만 보인다.
 * 아래 띠: 굵은 선 위 왼쪽 펀그라운드 로고(public/assets/booth-demo/funground/logo.png) · 그 아래 작은 글자 줄, 오른쪽 받기 QR.
 * QR 은 받기 주소를 얻은 뒤 다시 그릴 때 들어간다(FgPrintOverlay withQr · 부스 SaveStep). 고르는 화면에는 같은 자리에 「QR」 자리 표시.
 * 휴대폰으로 받는 그림은 QR 없는 처음 그림(다른 펀그라운드 카드와 같게).
 */
export const FG_CHEESE_FRAMES: CheeseFrame[] = [
  { id: 'fg-white', name: '펀그라운드 화이트', paper: '#ffffff', ink: '#111111', sub: '#6b6b6b', line: '#111111', dot: '#ffffff', brand: 'funground', accent: '#FFC21A' },
  { id: 'fg-black', name: '펀그라운드 블랙', paper: '#111111', ink: '#ffffff', sub: '#a3a3a3', line: '#ffffff', dot: '#111111', brand: 'funground', accent: '#FFC21A' },
  { id: 'fg-yellow', name: '펀그라운드 옐로', paper: '#FFC21A', ink: '#111111', sub: '#5c4708', line: '#111111', dot: '#FFC21A', brand: 'funground', accent: '#111111' },
  // 그레이를 빼고 블루(2026-12-21 사용자 지시) — NEXT! 강조색과 같은 펀그라운드 파랑, 흰 글자 · 노란 강조선. 어두운 바탕이라 로고는 흰색으로 뒤집힌다(isDark)
  { id: 'fg-blue', name: '펀그라운드 블루', paper: '#2E6BFF', ink: '#ffffff', sub: '#d3e0ff', line: '#ffffff', dot: '#2E6BFF', brand: 'funground', accent: '#FFC21A' },
]

/** 사이트에 맞는 프레임 목록 */
export const cheeseFrames = (funground: boolean): CheeseFrame[] => (funground ? FG_CHEESE_FRAMES : CHEESE_FRAMES)

/** 펀그라운드 로고(검정 글자 · 투명 바탕) — 그리기 전에 한 번 받아 둔다. 못 받으면 글자로 대신 */
const FG_LOGO_SRC = '/assets/booth-demo/funground/logo.png'
let fgLogo: HTMLImageElement | null = null
let fgLogoJob: Promise<void> | null = null
export function loadCheeseLogo(): Promise<void> {
  fgLogoJob ??= new Promise<void>((resolve) => {
    const img = new Image()
    img.onload = () => { fgLogo = img; resolve() }
    img.onerror = () => { fgLogoJob = null; resolve() }
    img.src = FG_LOGO_SRC
  })
  return fgLogoJob
}

const D = () => bricolage.style.fontFamily
const M = () => jetbrains.style.fontFamily
const K = 'Pretendard, sans-serif'

const cellX = (i: number) => SIDE + (i % 2) * (CELL_W + GAP)
const cellY = (i: number) => TOP + Math.floor(i / 2) * (CELL_H + GAP)

/** 네 컷 한 장(1200×1800) — qr 이 있으면 오른쪽 아래에 폰 저장 QR(인쇄본).
 *  qrSlot: 펀그라운드 프레임을 고르는 화면 — QR 이 들어갈 자리를 보여 준다(인쇄본에는 진짜 QR) */
export function renderCheese(frame: CheeseFrame, shots: Pic[], qr: StripQr | null = null, { qrSlot = false }: { qrSlot?: boolean } = {}): HTMLCanvasElement {
  if (frame.brand === 'funground') return renderFgCheese(frame, shots, qr, qrSlot)
  const canvas = document.createElement('canvas')
  canvas.width = CHEESE_W; canvas.height = CHEESE_H
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  if (Array.isArray(frame.paper)) {
    const g = ctx.createLinearGradient(0, 0, CHEESE_W * 0.4, CHEESE_H)
    g.addColorStop(0, frame.paper[0]); g.addColorStop(1, frame.paper[1])
    ctx.fillStyle = g; ctx.fillRect(0, 0, CHEESE_W, CHEESE_H)
  } else rect(ctx, 0, 0, CHEESE_W, CHEESE_H, frame.paper)

  for (let i = 0; i < 4; i++) {
    const x = cellX(i), y = cellY(i), pic = shots[i]
    if (pic) photoClip(ctx, pic, x, y, CELL_W, CELL_H, 8, 0.4)
    else rect(ctx, x, y, CELL_W, CELL_H, frame.sub, 8)
    if (frame.line) {
      ctx.save(); ctx.strokeStyle = frame.line; ctx.lineWidth = 2
      ctx.beginPath(); ctx.roundRect(x - 1, y - 1, CELL_W + 2, CELL_H + 2, 9); ctx.stroke(); ctx.restore()
    }
  }

  // 아래 띠 — 왼쪽 워드마크 · 스튜디오 · 날짜, 오른쪽 QR(없으면 날짜만 오른쪽에)
  const left = SIDE + 4
  text(ctx, 'CHEESE!', left, BAND_Y + 104, `800 84px ${D()}`, frame.ink, 'left', (c) => { c.fontStretch = 'condensed'; c.letterSpacing = '-1px' })
  text(ctx, `PHOTO STUDIO  ·  ${today()}`, left + 2, BAND_Y + 150, `500 22px ${M()}`, frame.sub, 'left', (c) => { c.letterSpacing = '3px' })
  if (qr) {
    // 판 크기는 모든 인화물 같게(src/lib/print-qr.ts, 2026-12-08) — 판 오른쪽 · 아래 끝은 예전 자리
    const size = drawPrintQr(ctx, qr, CHEESE_W - SIDE - 2 - PRINT_QR_BOX, FOOT + 6 - PRINT_QR_BOX, { radius: 6, ink: '#0b0d10' })
    const box = { x: CHEESE_W - SIDE - 2 - size, y: FOOT + 6 - size, size }
    text(ctx, '휴대폰으로 사진 받기', box.x - 18, box.y + box.size / 2 - 4, `700 21px ${K}`, frame.ink, 'right')
    text(ctx, `${qrKeepLabel(qr)} 보관 →`, box.x - 18, box.y + box.size / 2 + 26, `500 19px ${K}`, frame.sub, 'right')
  } else {
    text(ctx, 'Say cheese!', CHEESE_W - SIDE - 4, BAND_Y + 104, `italic 600 34px ${D()}`, frame.sub, 'right')
  }
  return canvas
}

/** 펀그라운드 별내 프레임 — 칸은 모서리 없이 가는 선, 아래 띠는 굵은 선 · 로고 · 글자 줄 · 오른쪽 QR */
function renderFgCheese(frame: CheeseFrame, shots: Pic[], qr: StripQr | null, qrSlot: boolean): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = CHEESE_W; canvas.height = CHEESE_H
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  rect(ctx, 0, 0, CHEESE_W, CHEESE_H, frame.paper as string)
  for (let i = 0; i < 4; i++) {
    const x = cellX(i), y = cellY(i), pic = shots[i]
    if (pic) photoClip(ctx, pic, x, y, CELL_W, CELL_H, 0, 0.4)
    else rect(ctx, x, y, CELL_W, CELL_H, frame.sub)
    ctx.save(); ctx.strokeStyle = frame.line ?? frame.ink; ctx.lineWidth = 2; ctx.strokeRect(x - 1, y - 1, CELL_W + 2, CELL_H + 2); ctx.restore()
  }
  // 칸 번호(01~04) — 칸 왼쪽 위 작은 표지
  for (let i = 0; i < 4; i++) {
    const x = cellX(i), y = cellY(i)
    rect(ctx, x, y, 58, 34, frame.ink)
    text(ctx, String(i + 1).padStart(2, '0'), x + 29, y + 26, `800 22px ${M()}`, frame.paper as string, 'center')
  }
  // 아래 띠 — 굵은 선(강조색 짧은 막대 + 글자색 긴 선)
  const left = SIDE
  const ruleY = BAND_Y + 6
  rect(ctx, left, ruleY, CHEESE_W - SIDE * 2, 4, frame.ink)
  rect(ctx, left, ruleY - 6, 120, 10, frame.accent ?? frame.ink)
  // 로고(검정 글자) — 어두운 바탕이면 뒤집어 흰 글자로
  const logoH = 86
  const logoY = ruleY + 34
  if (fgLogo) {
    const w = Math.round((fgLogo.naturalWidth * logoH) / fgLogo.naturalHeight)
    ctx.save()
    if (isDark(frame.paper as string)) ctx.filter = 'invert(1)'
    ctx.drawImage(fgLogo, left, logoY, w, logoH)
    ctx.restore()
  } else {
    text(ctx, 'FUN GROUND', left, logoY + 62, `900 64px ${D()}`, frame.ink, 'left', (c) => { c.fontStretch = 'condensed' })
  }
  text(ctx, `CHEESE! 4 CUTS  ·  ${today()}`, left + 2, FOOT - 6, `600 22px ${M()}`, frame.sub, 'left', (c) => { c.letterSpacing = '3px' })
  // 오른쪽 — 받기 QR(인쇄본) · 고르는 화면은 자리 표시 · 휴대폰 그림은 비움
  const boxX = CHEESE_W - SIDE - PRINT_QR_BOX, boxY = FOOT + 6 - PRINT_QR_BOX
  if (qr || qrSlot) {
    if (qr) drawPrintQr(ctx, qr, boxX, boxY, { radius: 0, ink: '#111111' })
    else {
      rect(ctx, boxX, boxY, PRINT_QR_BOX, PRINT_QR_BOX, '#ffffff')
      ctx.save(); ctx.strokeStyle = '#111111'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.strokeRect(boxX + 6, boxY + 6, PRINT_QR_BOX - 12, PRINT_QR_BOX - 12); ctx.restore()
      text(ctx, 'QR', boxX + PRINT_QR_BOX / 2, boxY + PRINT_QR_BOX / 2 + 14, `800 40px ${M()}`, '#111111', 'center')
    }
    const keep = qr ? qrKeepLabel(qr) : '24시간'
    text(ctx, '휴대폰으로 사진 받기', boxX - 20, boxY + PRINT_QR_BOX / 2 - 4, `800 24px ${K}`, frame.ink, 'right')
    text(ctx, `QR 찍기 · ${keep} 보관 →`, boxX - 20, boxY + PRINT_QR_BOX / 2 + 30, `500 20px ${K}`, frame.sub, 'right')
  }
  return canvas
}

function isDark(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) return false
  const n = parseInt(m[1], 16)
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 < 128
}

/** 고르는 화면 타일(240×360) */
export function cheeseThumb(sheet: HTMLCanvasElement): string {
  const c = document.createElement('canvas')
  c.width = 240; c.height = 360
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(sheet, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.85)
}

/** 찍은 사진을 3:4 세로로(가운데) — 촬영 미리보기 칸이 3:4 cover 라 손님이 본 그대로 */
export function crop34(src: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const cw = Math.min(w, h * CHEESE_SHOT_RATIO), ch = cw / CHEESE_SHOT_RATIO
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(cw); canvas.height = Math.round(ch)
  canvas.getContext('2d')!.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, canvas.width, canvas.height)
  return canvas
}
