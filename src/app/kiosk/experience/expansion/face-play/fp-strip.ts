// 얼굴 놀이 결과지 — 감열지 한 줄(폭 512점 = 64mm, 1mm = 8점). 순흑 · 순백만 쓴다. 놀이마다 머리와 글꼴이 다르고, 그리는 연장은 여기 하나.
import { ditherForThermal } from '@/lib/kiosk/receipt-canvas'
import { loadImage, wrapLines } from '../../kx-canvas'

export const W = 512, L = 16, R = 496, INNER = R - L
export const BODY = "'fv-body'"
export const FONTS = { han: "'fp-han'", brush: "'fp-brush'", myung: "'fp-myung'", song: "'fp-song'", hyeon: "'fp-hyeon'", pix: "'fv-pixel'" } as const
type Opt = { weight?: number; font?: string; x?: number; width?: number; lh?: number; gap?: number; align?: CanvasTextAlign; color?: string }
export interface Qr { dataUrl: string; until: string }

export class Paper {
  private tall = document.createElement('canvas')
  g: CanvasRenderingContext2D
  y = 22
  constructor() { this.tall.width = W; this.tall.height = 9000; this.g = this.tall.getContext('2d', { willReadFrequently: true })!; this.g.fillStyle = '#fff'; this.g.fillRect(0, 0, W, 9000); this.g.fillStyle = '#000'; this.g.textBaseline = 'top' }
  text(s: string, size: number, { weight = 500, font = BODY, x = L, width = INNER, lh = 1.42, gap = 0, align = 'left', color = '#000' }: Opt = {}) {
    const g = this.g; g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align
    for (const line of wrapLines(g, s, width)) { g.fillText(line, align === 'center' ? x + width / 2 : align === 'right' ? x + width : x, this.y); this.y += Math.round(size * lh) }
    this.y += gap; g.fillStyle = '#000'; g.textAlign = 'left'; return this
  }
  /** 폭에 꽉 차게 늘인 제목 */
  mark(s: string, size: number, font: string, { x = L, width = INNER, gap = 10, color = '#000' } = {}) {
    const g = this.g; g.font = `400 ${size}px ${font}`; g.fillStyle = color; g.textBaseline = 'alphabetic'; const m = g.measureText(s), up = m.actualBoundingBoxAscent, left = m.actualBoundingBoxLeft, full = left + m.actualBoundingBoxRight
    g.save(); g.translate(x, this.y + up); g.scale(width / full, 1); g.fillText(s, left, 0); g.restore(); g.textBaseline = 'top'; this.y += Math.round(up + m.actualBoundingBoxDescent) + gap; g.fillStyle = '#000'; return this
  }
  rule(h = 4, gap = 12) { this.g.fillRect(L, this.y, INNER, h); this.y += h + gap; return this }
  dash(gap = 12) { for (let x = L; x < R; x += 12) this.g.fillRect(x, this.y, 7, 2); this.y += 2 + gap; return this }
  /** 잘라 내는 줄 */
  snip(label: string, gap = 20) { const g = this.g; for (let x = 0; x < W; x += 16) g.fillRect(x, this.y + 12, 9, 3); g.font = `800 20px ${BODY}`; const w = g.measureText(label).width + 24; g.fillStyle = '#fff'; g.fillRect((W - w) / 2, this.y, w, 28); g.fillStyle = '#000'; g.textAlign = 'center'; g.fillText(label, W / 2, this.y + 2); g.textAlign = 'left'; this.y += 28 + gap; return this }
  pic(c: HTMLCanvasElement, { x = L, width = INNER, tone = 165, gap = 14, frame = 0 } = {}) { const h = Math.round((c.height * width) / c.width); this.g.drawImage(ditherForThermal(c, Math.round(width), h, tone), x, this.y); if (frame) { this.g.lineWidth = frame; this.g.strokeRect(x + frame / 2, this.y + frame / 2, width - frame, h - frame) } this.y += h + gap; return this }
  row(a: string, b: string, size = 24, { weight = 700, gap = 8, font = BODY } = {}) { const g = this.g; g.font = `500 ${size}px ${font}`; g.fillText(a, L, this.y); g.font = `${weight} ${size}px ${font}`; g.textAlign = 'right'; g.fillText(b, R, this.y); g.textAlign = 'left'; this.y += Math.round(size * 1.4) + gap; return this }
  /** 검은 바탕 흰 글 — 글자가 실제로 차지한 높이로 위아래를 맞춘다 */
  box(s: string, size: number, { font = BODY, weight = 800, pad = 16, gap = 16, align = 'left' as CanvasTextAlign } = {}) {
    const g = this.g, lh = 1.36; g.font = `${weight} ${size}px ${font}`; const lines = wrapLines(g, s, INNER - pad * 2), up = Math.min(...lines.map((l) => -g.measureText(l).actualBoundingBoxAscent)), down = (lines.length - 1) * Math.round(size * lh) + g.measureText(lines[lines.length - 1]).actualBoundingBoxDescent, h = Math.round(down - up + pad * 2)
    g.fillRect(L, this.y, INNER, h); const y = this.y; this.y = y + pad - up; this.text(s, size, { weight, font, x: L + pad, width: INNER - pad * 2, lh, align, color: '#fff' }); this.y = y + h + gap; return this
  }
  /** 막대 — 0~1 */
  bar(v: number, { x = L, width = INNER, h = 18, gap = 12 } = {}) { const g = this.g; g.lineWidth = 3; g.strokeRect(x + 1.5, this.y + 1.5, width - 3, h - 3); g.fillRect(x, this.y, Math.round(width * Math.max(0, Math.min(1, v))), h); this.y += h + gap; return this }
  stamp(s: string, x: number, y: number, { size = 46, font = FONTS.han as string, tilt = -0.14, round = false, fill = false } = {}) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(tilt); g.font = `400 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(s).width + size * 0.9, h = size * 1.75; g.lineWidth = 7; g.beginPath(); if (round) g.ellipse(0, 0, w / 2, w / 2, 0, 0, 7); else g.rect(-w / 2, -h / 2, w, h); g.fillStyle = fill ? '#000' : '#fff'; g.fill(); g.stroke(); g.fillStyle = fill ? '#fff' : '#000'; g.fillText(s, 0, 2); g.restore(); g.textBaseline = 'top'; return this
  }
  async qr(qr: Qr | null | undefined, note: string) {
    this.rule(4, 14)
    if (qr) { const img = await loadImage(qr.dataUrl), y = this.y; this.g.imageSmoothingEnabled = false; this.g.drawImage(img, L - 6, y, 190, 190); this.g.imageSmoothingEnabled = true; this.y += 44; this.text('휴대폰으로 받기', 27, { weight: 800, x: L + 200, width: INNER - 200, gap: 2 }); this.text(qr.until, 21, { x: L + 200, width: INNER - 200 }); this.y = y + 200 }
    return this.text(note, 21, { gap: 26 })
  }
  done() { const c = document.createElement('canvas'); c.width = W; c.height = this.y; c.getContext('2d')!.drawImage(this.tall, 0, 0); this.tall.width = this.tall.height = 0; return c }
}
export const today = () => new Intl.DateTimeFormat('ko', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
export const loadFonts = () => Promise.all([...Object.values(FONTS).map((f) => `400 40px ${f}`), `800 30px ${BODY}`, `500 22px ${BODY}`].map((f) => document.fonts.load(f, '가나다 123'))).catch(() => [])
