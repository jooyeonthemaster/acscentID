// 펀그라운드 4×6 결과 카드(1200×1800) 공통 틀 — FORTUNE! 포춘 카드(saju-card.ts, 2026-11-16 「FUN GROUND Editorial」)의 모양을
// 다른 프로그램 카드도 같이 쓴다(2026-11-26 사용자 지시: 「별내 신문을 빼고 모두 이 출력물 디자인 기조로, 아바타 캐릭터가 스티커처럼 앞에」).
//   머리: FUN GROUND · 별내 · 날짜 / 굵은 선 / 강조색 라벨 띠 + 가는 선 / 영문 큰 제목(Anton) / 한 줄
//   몸: 왼쪽 사진(+ 아래 왼쪽 라벨) · 오른쪽은 카드마다 / 01 02 03 … 번호 줄(가는 선) / 한 줄(행운 등)
//   끝: 굵은 선 / 강조색 라벨(「재미로 보는 …」) · FUN GROUND
//   앞: 아바타 스티커(fg-sticker.ts) — 오른쪽 아래에 살짝 기울여 붙이고, 그 자리를 지나는 줄 글은 스티커 앞에서 끝낸다.
// 토큰: 흰 바탕 #FFF · 글자 #111 · 보조 #6B6B6B, 강조색은 프로그램마다 하나(FgStage FG_ACCENT). 라임 · 주황 위엔 검정 글자, 파랑 · 보라 위엔 흰 글자.
// 글꼴: 영문 Anton(next/font) · 한글 머리말 Black Han Sans · 본문 Pretendard — 화면 CSS 가 없는 페이지(노트북판 · 부스)도 있어 여기서 직접 받는다.
// 브라우저 전용(document · canvas).
// 인쇄 QR(2026-12-08 사용자 지시 「모든 결과물 한 쪽 코너에는 큐알코드가 인쇄되어 들어가게」): 결과를 먼저 올려 받기 주소를 얻은 뒤
//   fgWithPrintQr(주소, 그리기) 로 다시 그리면 끝 띠 왼쪽 아래 모서리에 QR(+ 「휴대폰으로 받기 · 24시간」)이 들어가고 라벨은 그 오른쪽으로 밀린다.
//   휴대폰으로 받는 그림은 QR 없는 처음 그림 그대로.

import QRCode from 'qrcode'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'
import { anton } from '@/app/booth/programs/fonts'

export const FG_CARD_W = 1200
export const FG_CARD_H = 1800
/** 테두리 없는 인쇄에서 가장자리가 조금 잘려도 되게 비우는 바깥 여백 */
export const FG_CARD_M = 64
export const FG_INK = '#111111'
export const FG_SOFT = '#6b6b6b'
export const FG_PAPER = '#ffffff'

const W = FG_CARD_W
const H = FG_CARD_H
const M = FG_CARD_M

// ───────── 인쇄 QR ─────────
let printQrUrl: string | null = null

/** 그리는 동안(카드를 만드는 동안) 끝 띠에 이 주소의 QR 을 넣는다 — 그리기가 끝나면 원래대로 */
export async function fgWithPrintQr<T>(url: string, draw: () => Promise<T> | T): Promise<T> {
  const prev = printQrUrl
  printQrUrl = url
  try { return await draw() } finally { printQrUrl = prev }
}

/** 인쇄 QR 판 크기(px) — 모든 인화물 같은 크기(src/lib/print-qr.ts) */
export const FG_PRINT_QR = PRINT_QR_BOX

/** 인쇄 QR — 판의 왼쪽 아래 모서리를 (x, bottom)에. 판 한 변(px)을 돌려준다 */
export function fgDrawPrintQr(ctx: CanvasRenderingContext2D, url: string, x: number, bottom: number): number {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' })
  return drawPrintQr(ctx, { size: modules.size, dark: (r, c) => !!modules.get(r, c) }, x, bottom - PRINT_QR_BOX)
}

/** QR 아래 끝(카드 아래에서 50px) */
const QR_BOTTOM = H - 50

/** 카드 강조색(FgStage FG_ACCENT 와 같은 값)과 그 위 글자색 */
export const FG_CARD_ACCENT = {
  color: { accent: '#C8FF2E', on: FG_INK },
  next: { accent: '#2E6BFF', on: '#ffffff' },
  fortune: { accent: '#FF7A1A', on: FG_INK },
  dream: { accent: '#8B5CF6', on: '#ffffff' },
} as const
export type FgCardProgram = keyof typeof FG_CARD_ACCENT

/** 카드가 쓰는 글꼴 — 직접 받는 이름(화면 CSS 와 겹치지 않게 따로) */
const CARD_SANS = 'FG Card Pretendard'
const CARD_HEAD = 'FG Card Head'
const FACES: [family: string, url: string, weight: string][] = [
  [CARD_SANS, '/fonts/pretendard/PretendardVariable.woff2', '100 900'],
  [CARD_HEAD, '/fonts/ui/black-han-sans/400.woff2', '400'],
]
let facesAdded: Promise<void> | null = null
function addFaces(): Promise<void> {
  facesAdded ??= Promise.all(FACES.map(async ([family, url, weight]) => {
    try {
      const face = new FontFace(family, `url(${url})`, { weight })
      await face.load()
      document.fonts.add(face)
    } catch { /* 아래 대체 글꼴로 그린다 */ }
  })).then(() => undefined)
  return facesAdded
}

export interface FgCardFonts { sans: string; head: string; display: string; serif: string }

export function fgCardFonts(): FgCardFonts {
  const sans = `'${CARD_SANS}', 'FG Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`
  const head = `'${CARD_HEAD}', 'FG Black Han Sans', ${sans}`
  const display = `${anton.style.fontFamily}, Impact, 'Arial Narrow', sans-serif`
  const serifVar = getComputedStyle(document.body).getPropertyValue('--font-noto-serif-kr').trim()
  const serif = `${serifVar ? `${serifVar}, ` : ''}'Noto Serif KR', 'Apple SD Gothic Neo', serif`
  return { sans, head, display, serif }
}

/** 펀그라운드 별내 로고 그림(화면 위 막대와 같은 것 — FgStage FG_LOGO_SRC). 카드 머리 · 끝의 「FUN GROUND」 글자 대신(2026-12-08 사용자 지시) */
export const FG_CARD_LOGO_SRC = '/assets/booth-demo/funground/logo.png'
let logoJob: Promise<HTMLImageElement | null> | null = null
let logoImage: HTMLImageElement | null = null
/** 로고를 받아 둔다 — 못 받으면 글자 로고로 그린다 */
export function fgLoadCardLogo(): Promise<HTMLImageElement | null> {
  if (typeof window === 'undefined') return Promise.resolve(null)
  logoJob ??= fgLoadImage(FG_CARD_LOGO_SRC).then((img) => (logoImage = img)).catch(() => { logoJob = null; return null })
  return logoJob
}
/** 받아 둔 로고(없으면 null) */
export const fgCardLogo = (): HTMLImageElement | null => logoImage

/** 쓸 글자로 글꼴을 받아 둔다(한자 글꼴은 글자 범위마다 나뉘어 있어 쓸 글자를 넘겨야 받는다) · 로고 그림도 */
export async function fgLoadCardFonts(f: FgCardFonts, sample: string, hanja = '') {
  try {
    await addFaces()
    await Promise.all([
      fgLoadCardLogo(),
      ...[600, 700, 800, 900].map((w) => document.fonts.load(`${w} 32px ${f.sans}`, sample)),
      document.fonts.load(`400 72px ${f.head}`, sample),
      document.fonts.load(`400 72px ${f.display}`, 'FUNGROUNDFORTUNECOLORNEXTDREAM!0123456789'),
      ...(hanja ? [document.fonts.load(`900 60px ${f.serif}`, hanja)] : []),
    ])
    await document.fonts.ready
  } catch { /* 기본 글꼴로 그린다 */ }
}

/** 폭에 맞게 줄을 나눈다 — 띄어쓰기에서만 나누고, 한 낱말이 폭을 넘을 때만 글자 단위로 자른다 */
export function wrapKeepAll(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/(\s+)/)) {
      if (!word) continue
      if (ctx.measureText(line + word).width <= maxWidth) { line += word; continue }
      if (line.trim()) { lines.push(line.trimEnd()); line = '' }
      if (/^\s+$/.test(word)) continue
      for (const ch of word) {
        if (line && ctx.measureText(line + ch).width > maxWidth) { lines.push(line); line = '' }
        line += ch
      }
    }
    lines.push(line.trimEnd())
  }
  return lines
}

export function fgLoadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('사진을 읽지 못했습니다'))
    image.src = src
  })
}

const pad2 = (n: number) => String(n).padStart(2, '0')
export const fgCardDate = (d: Date) => `${d.getFullYear()}.${pad2(d.getMonth() + 1)}.${pad2(d.getDate())}`

type Pic = HTMLImageElement | HTMLCanvasElement
const sizeOf = (p: Pic) => (p instanceof HTMLImageElement ? { w: p.naturalWidth, h: p.naturalHeight } : { w: p.width, h: p.height })

export interface FgRow {
  /** 번호 옆 짧은 머리말(「공부」) — 없으면 글이 번호 바로 옆에서 시작한다 */
  label?: string
  text: string
}

/** 스티커를 붙일 자리 — 기본은 오른쪽 아래(번호 줄 · 끝 줄 위) */
export interface FgStickerPlace {
  /** 스티커 오른쪽 끝 · 아래 끝(회전 전 상자 기준) */
  right?: number
  bottom?: number
  maxW?: number
  maxH?: number
  /** 기울기(도, 시계 방향 +) */
  tilt?: number
}

/**
 * 카드 한 장을 그리는 붓 — 머리 · 사진 · 번호 줄 · 끝 · 스티커.
 * 스티커는 먼저 자리(place)를 정하고 → 글을 그릴 때 limit(y0, y1)로 오른쪽 끝을 받아 → 마지막에 finish 로 맨 앞에 붙인다.
 */
export class FgCard {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D
  readonly f: FgCardFonts
  readonly accent: string
  readonly on: string
  private layer: HTMLCanvasElement | null = null
  /** 줄마다 스티커가 시작하는 왼쪽 x(없으면 W) */
  private edge: Float32Array | null = null
  /** 끝 띠에 넣을 인쇄 QR 주소(fgWithPrintQr 안에서 만든 카드만) */
  readonly qrUrl: string | null = printQrUrl
  /** 인쇄 QR 한 변(없으면 0) */
  readonly qrSide: number = printQrUrl ? PRINT_QR_BOX : 0
  /** 글이 내려갈 수 있는 끝 — QR 을 넣으면 그 위까지(번호 줄 · 한 줄 메모가 QR 을 덮지 않게) */
  get floor(): number { return this.qrUrl ? QR_BOTTOM - this.qrSide - 16 : H }

  constructor(program: FgCardProgram, fonts: FgCardFonts) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = W
    this.canvas.height = H
    const ctx = this.canvas.getContext('2d')
    if (!ctx) throw new Error('canvas 2d 를 쓸 수 없습니다')
    this.ctx = ctx
    this.f = fonts
    this.accent = FG_CARD_ACCENT[program].accent
    this.on = FG_CARD_ACCENT[program].on
    ctx.textBaseline = 'top'
    ctx.fillStyle = FG_PAPER
    ctx.fillRect(0, 0, W, H)
  }

  font(weight: number | string, size: number, family = this.f.sans) { this.ctx.font = `${weight} ${size}px ${family}` }
  fill(color: string) { this.ctx.fillStyle = color }
  rule(x: number, y: number, w: number, h = 1, color = FG_INK) { this.fill(color); this.ctx.fillRect(x, y, w, h) }

  /** 폭에 들어가게 글자 크기를 줄여 쓴다(최소 크기에서도 넘치면 줄을 나눈다) — 쓴 높이 · 크기 · 폭을 돌려준다 */
  fitLine(text: string, x: number, y: number, maxW: number, size: number, weight: number | string, { min = Math.round(size * 0.78), color = FG_INK, lead = 1.22, maxLines = 1, family = this.f.sans } = {}) {
    const { ctx } = this
    let s = size
    this.font(weight, s, family)
    // 줄바꿈(\n)으로 나눈 문단 중 가장 긴 것을 폭에 맞춘다
    const widest = () => Math.max(...text.split('\n').map((p) => ctx.measureText(p).width))
    while (s > min && widest() > maxW) { s -= 1; this.font(weight, s, family) }
    const all = wrapKeepAll(ctx, text, maxW)
    const lines = all.slice(0, maxLines)
    if (all.length > maxLines && lines.length) {
      // 넘치는 글은 마지막 줄 끝을 「…」로
      let last = lines[lines.length - 1]
      while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
      lines[lines.length - 1] = `${last.trimEnd()}…`
    }
    this.fill(color)
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * Math.round(s * lead)))
    return { height: lines.length * Math.round(s * lead), size: s, width: Math.max(0, ...lines.map((l) => ctx.measureText(l).width)) }
  }

  /** 강조색 라벨 띠 — 쓴 폭을 돌려준다 */
  label(text: string, x: number, y: number, size: number, padX = 20, h = Math.round(size * 1.6), { bg = this.accent, color = this.on } = {}) {
    const { ctx } = this
    this.font(900, size)
    const w = ctx.measureText(text).width + padX * 2
    this.fill(bg); ctx.fillRect(x, y, w, h)
    this.fill(color); ctx.fillText(text, x + padX, y + (h - size) / 2 + 1)
    return w
  }

  /** 머리 — FUN GROUND · 별내 · 날짜 / 라벨 띠 / 큰 제목 / 한 줄. 다음 칸이 시작할 y(528)를 돌려준다 */
  head({ label, title, sub, date }: { label: string; title: string; sub: string; date: Date }): number {
    const { ctx, f } = this
    const logo = fgCardLogo()
    if (logo) {
      // 로고 그림 — 위 56(약 4.7mm): 테두리 없는 인쇄가 위를 1.5~2mm 잘라 24 에선 로고가 종이 끝에 붙었다(2026-12-21 별내 실물 — 사용자 지시 「로고 위로 3mm」).
      // 높이 76(가로 약 345), 아래 굵은 선(146)
      const lh = 76
      ctx.drawImage(logo, M, 56, Math.round((lh * logo.naturalWidth) / logo.naturalHeight), lh)
    } else {
      this.font(400, 56, f.display)
      this.fill(FG_INK)
      ctx.fillText('FUN GROUND', M, 66)
    }
    this.font(700, 28)
    this.fill(FG_SOFT)
    ctx.textAlign = 'right'
    ctx.fillText(`별내 · ${fgCardDate(date)}`, W - M, 80)
    ctx.textAlign = 'left'
    this.rule(M, 146, W - M * 2, 2)

    const bandW = this.label(label, M, 168, 34)
    this.rule(M + bandW + 24, 168 + 27, W - M * 2 - bandW - 24)

    // 영문 큰 제목 — 폭에 맞춰(긴 쪽이 넘치지 않게)
    let s = 248
    this.font(400, s, f.display)
    while (s > 160 && ctx.measureText(title).width > W - M * 2) { s -= 4; this.font(400, s, f.display) }
    ctx.textBaseline = 'alphabetic'
    this.fill(FG_INK)
    ctx.fillText(title, M - 4, 440)
    ctx.textBaseline = 'top'
    this.fitLine(sub, M, 462, W - M * 2, 32, 700, { min: 24 })
    return 528
  }

  /** 사진 칸 — 가운데 기준으로 꽉 채운다(focusY: 위아래로 넘칠 때 남길 쪽, 0 = 위). 사진이 없으면 empty 로 칸을 채운다 */
  photo(pic: Pic | null, x: number, y: number, w: number, h: number, { focusY = 0.5, empty }: { focusY?: number; empty?: () => void } = {}) {
    const { ctx } = this
    ctx.save()
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
    if (pic) {
      const { w: sw, h: sh } = sizeOf(pic)
      const scale = Math.max(w / sw, h / sh)
      const dw = sw * scale
      const dh = sh * scale
      ctx.drawImage(pic, x + (w - dw) / 2, y + (h - dh) * focusY, dw, dh)
    } else {
      this.fill(FG_INK)
      ctx.fillRect(x, y, w, h)
      empty?.()
    }
    ctx.restore()
  }

  /** 오른쪽 칸 머리 — 작은 회색 머리말 · 굵은 한글 제목(+ 강조색 밑줄). 다음 y 를 돌려준다 */
  sideTitle(kicker: string, title: string, x: number, y: number, w: number, { size = 76, min = 52, maxLines = 2 } = {}) {
    this.font(800, 28)
    this.fill(FG_SOFT)
    this.fitLine(kicker, x, y, w, 28, 800, { min: 22, color: FG_SOFT })
    const t = this.fitLine(title, x, y + 46, w, size, 400, { min, lead: 1.12, maxLines, family: this.f.head })
    this.rule(x, y + 46 + t.height + 4, Math.min(w, t.width), 12, this.accent)
    return y + 46 + t.height + 44
  }

  /**
   * 01 02 03 … 번호 줄 — 위아래 선, 줄마다 가는 선. 글이 길면 작게 · 여러 줄(maxLines)까지. 스티커가 지나가는 줄은 그 앞에서 끝낸다. 끝 y 를 돌려준다.
   * stack: 머리말을 굵게 한 줄 쓰고 글은 그 아래(직업 이름 — 한 줄 설명처럼 머리말이 긴 줄)
   */
  rows(rows: FgRow[], y: number, { rowH = 66, size = 32, min = 24, maxLines = 2, bottom, reserve = 0, stack = false }: {
    rowH?: number; size?: number; min?: number; maxLines?: number; bottom?: number
    /** 번호 줄 아래에 남길 높이(뒤에 note 를 쓰면 약 76) — bottom 을 안 주면 floor 에서 뺀다 */
    reserve?: number; stack?: boolean
  } = {}) {
    const { ctx, f } = this
    const end = bottom ?? this.floor - reserve
    const inline = !stack && rows.some((r) => r.label)
    const textX = inline ? M + 304 : M + 92
    /** 줄 높이 rh 로 줄마다 글 · 높이를 정한다(그리지 않음) */
    const layout = (rh: number) => {
      let ry = y
      return rows.map((r) => {
        const headH = stack && r.label ? 50 : 0
        // 이 줄의 오른쪽 끝(스티커 앞) — 여러 줄이 될 수 있는 높이까지 본다
        const right = this.limit(ry, ry + headH + rh + 40)
        const maxW = right - textX
        // 한 줄로 들어가면 한 줄, 안 되면 작은 글자로 여러 줄(줄 높이를 늘린다)
        // 한 줄은 조금(86%까지)만 줄이고, 그래도 넘치면 거의 같은 크기로 줄을 나눈다(줄마다 글자 크기가 들쭉날쭉하지 않게)
        this.font(600, size)
        let s = size
        const oneMin = Math.max(min, Math.round(size * 0.86))
        while (s > oneMin && ctx.measureText(r.text).width > maxW) { s -= 1; this.font(600, s) }
        const one = ctx.measureText(r.text).width <= maxW
        if (!one) { s = Math.max(min, Math.round(size * 0.94)); this.font(600, s) }
        const lead = Math.round(s * 1.3)
        let lines = one ? [r.text] : wrapKeepAll(ctx, r.text, maxW)
        if (lines.length > maxLines) {
          lines = lines.slice(0, maxLines)
          let last = lines[maxLines - 1]
          while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1)
          lines[maxLines - 1] = `${last.trimEnd()}…`
        }
        const pad = Math.max(16, 28 - (rowH - rh))
        const h = headH + (lines.length > 1 ? Math.max(rh, lines.length * lead + pad) : rh)
        const row = { r, ry, h, headH, s, lead, lines, maxW, shift: Math.round((rh - rowH) / 2) }
        ry += h
        return row
      })
    }
    // 아래 끝을 넘으면 줄 높이를 조금씩(52까지) 줄여 본다 — 그래도 넘치는 줄은 뺀다
    let rh = rowH
    let laid = layout(rh)
    const over = () => laid.length > 0 && laid[laid.length - 1].ry + laid[laid.length - 1].h > end
    while (over() && rh > 52) { rh -= 2; laid = layout(rh) }
    this.rule(M, y, W - M * 2, 2)
    let ry = y
    for (const [i, { r, h, headH, s, lead, lines, maxW, shift }] of laid.entries()) {
      if (ry + h > end) break
      if (i) this.rule(M, ry, W - M * 2)
      this.font(400, 40, f.display)
      this.fill(FG_INK)
      ctx.fillText(pad2(i + 1), M, ry + 12 + shift)
      if (r.label && inline) {
        this.fitLine(r.label, M + 92, ry + 18 + shift, 150, 32, 900, { min: 24 })
        this.font(600, 32)
        this.fill(FG_INK)
        ctx.fillText('—', M + 250, ry + 18 + shift)
      } else if (r.label) {
        this.fitLine(r.label, textX, ry + 14 + shift, maxW, 36, 900, { min: 28 })
      }
      this.font(600, s)
      this.fill(stack ? FG_SOFT : FG_INK)
      const ty = ry + headH + (lines.length > 1 ? 15 : 18) + (size - s) / 2 + (lines.length > 1 ? Math.min(0, shift) : shift)
      lines.forEach((line, n) => ctx.fillText(line, textX, ty + n * lead))
      ry += h
    }
    this.rule(M, ry, W - M * 2)
    return ry
  }

  /** 번호 줄 아래 한 줄(행운 · 첫 도전) — 굵은 머리말 + (색 칸) + 글(두 줄까지). 다음 y 를 돌려준다 */
  note(head: string, text: string, y: number, { swatch }: { swatch?: string } = {}) {
    const { ctx } = this
    const top = y + 22
    if (top + 48 > this.floor) return y
    this.font(900, 30)
    this.fill(FG_INK)
    ctx.fillText(head, M, top + 8)
    let x = Math.max(M + 92, M + ctx.measureText(head).width + 24)
    if (swatch) {
      this.fill(swatch); ctx.fillRect(x, top + 6, 36, 36)
      ctx.strokeStyle = FG_INK; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, top + 6.5, 35, 35)
      x += 56
    }
    const t = this.fitLine(text, x, top + 8, this.limit(top, top + 90) - x, 30, 700, { min: 22, maxLines: 2, lead: 1.3 })
    return top + Math.max(48, t.height + 12)
  }

  /** 오른쪽 칸 문단 — bottom 을 넘기 전까지 줄을 쓴다(넘치면 마지막 줄 끝 「…」). 다음 y 를 돌려준다 */
  para(text: string, x: number, y: number, w: number, bottom: number, { size = 30, weight = 500, color = FG_INK, lead = 1.5 } = {}) {
    const { ctx } = this
    this.font(weight, size)
    const step = Math.round(size * lead)
    const room = Math.max(0, Math.floor((bottom - y) / step))
    if (!room) return y
    const all = wrapKeepAll(ctx, text, w)
    const lines = all.slice(0, room)
    if (all.length > room) {
      let last = lines[room - 1]
      while (last && ctx.measureText(`${last}…`).width > w) last = last.slice(0, -1)
      lines[room - 1] = `${last.trimEnd()}…`
    }
    this.fill(color)
    lines.forEach((line, i) => ctx.fillText(line, x, y + i * step))
    return y + lines.length * step
  }

  /** 끝 — 굵은 선 · 강조색 라벨(「재미로 보는 …」) · FUN GROUND(스티커가 그 자리를 가리면 뺀다) */
  foot(note: string) {
    const { ctx, f } = this
    let fy = H - 60 - 50
    // 인쇄 QR — 왼쪽 아래 모서리. 그 오른쪽에 선 · 「휴대폰으로 받기 · 24시간」 · 라벨(QR 위 끝 ~ 아래 끝 안에)
    let lx = M
    if (this.qrUrl) {
      const side = fgDrawPrintQr(ctx, this.qrUrl, M - 8, QR_BOTTOM)
      const top = QR_BOTTOM - side
      lx = M - 8 + side + 22
      this.rule(lx, top, W - M - lx, 2)
      this.font(900, 26)
      this.fill(FG_INK)
      ctx.fillText('휴대폰으로 받기', lx, top + 14)
      this.font(700, 22)
      this.fill(FG_SOFT)
      ctx.fillText('QR을 찍으면 24시간 동안 받을 수 있어요', lx, top + 48)
      fy = QR_BOTTOM - 50
    } else {
      this.rule(lx, fy - 24, W - M - lx, 2)
    }
    const noteW = this.label(note, lx, fy, 30, 18, 50) + (lx - M)
    const logo = fgCardLogo()
    this.font(400, 34, f.display)
    const markH = 50
    const markW = logo ? Math.round((markH * logo.naturalWidth) / logo.naturalHeight) : ctx.measureText('FUN GROUND').width
    // 스티커가 제자리(오른쪽 끝)를 가리면 뺀다 — 머리에 로고가 있다
    if (this.limit(fy, fy + 50) >= W - M && W - M - markW > M + noteW + 24) {
      const right = W - M
      if (logo) ctx.drawImage(logo, right - markW, fy, markW, markH)
      else {
        this.fill(FG_INK)
        ctx.textAlign = 'right'
        ctx.fillText('FUN GROUND', right, fy + 8)
        ctx.textAlign = 'left'
      }
    }
  }

  /** 스티커 자리를 정한다 — 이후 limit 가 스티커 앞까지만 돌려준다. art 는 테두리를 두른 스티커(fgStickerSheet) */
  place(art: HTMLCanvasElement | null, { right = W - 40, bottom = H - 62, maxW = 350, maxH = 450, tilt = 6 }: FgStickerPlace = {}) {
    if (!art) return
    const scale = Math.min(maxW / art.width, maxH / art.height, 1.6)
    const w = art.width * scale
    const h = art.height * scale
    const layer = document.createElement('canvas')
    layer.width = W
    layer.height = H
    const lx = layer.getContext('2d')
    if (!lx) return
    lx.translate(right - w / 2, bottom - h / 2)
    lx.rotate((tilt * Math.PI) / 180)
    lx.drawImage(art, -w / 2, -h / 2, w, h)
    // 줄마다 스티커의 왼쪽 끝
    const { data } = lx.getImageData(0, 0, W, H)
    const edge = new Float32Array(H).fill(W)
    for (let y = 0; y < H; y += 1) {
      const row = y * W * 4
      for (let x = 0; x < W; x += 2) {
        if (data[row + x * 4 + 3] > 40) { edge[y] = x; break }
      }
    }
    this.layer = layer
    this.edge = edge
  }

  /** y0~y1 사이 글의 오른쪽 끝 — 스티커가 있으면 그 앞 28px, 없으면 오른쪽 여백 */
  limit(y0: number, y1: number): number {
    let right = W - M
    if (!this.edge) return right
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, Math.ceil(y1)); y += 1) right = Math.min(right, this.edge[y] - 28)
    return right
  }

  /** 스티커를 맨 앞에 붙이고(옅은 그림자) JPEG data URL 로 */
  finish(quality = 0.92): string {
    if (this.layer) {
      const { ctx } = this
      ctx.save()
      ctx.shadowColor = 'rgba(0, 0, 0, 0.26)'
      ctx.shadowBlur = 22
      ctx.shadowOffsetX = 4
      ctx.shadowOffsetY = 10
      ctx.drawImage(this.layer, 0, 0)
      ctx.restore()
      this.layer.width = 0
    }
    const out = this.canvas.toDataURL('image/jpeg', quality)
    this.canvas.width = 0
    return out
  }
}
