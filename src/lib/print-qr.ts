// 인화물(4×6 · 1200×1800 · 300dpi)에 넣는 받기 QR — 프로그램마다 크기가 다르지 않게 한 곳에서 그린다(2026-12-08 사용자 지시: 「인쇄되는 QR 모두 같은 크기」).
// 주소 길이에 따라 QR 칸 수(29 · 33 · 37…)가 달라도 판 크기는 늘 같다 — 칸 경계를 정수 픽셀에 맞춰(칸마다 3~4px) 번지지 않게 그린다.

/** 흰 판 한 변(px) — 4×6(300dpi)에서 약 12.2mm */
export const PRINT_QR_BOX = 144
/** 흰 판 안쪽 여백(px) */
export const PRINT_QR_QUIET = 8

export interface PrintQrModules {
  size: number
  dark: (row: number, col: number) => boolean
}

/** (x, y)에 PRINT_QR_BOX 크기 흰 판 + QR. 판 한 변을 돌려준다 */
export function drawPrintQr(
  ctx: CanvasRenderingContext2D,
  qr: PrintQrModules,
  x: number,
  y: number,
  { radius = 0, ink = '#111111', paper = '#ffffff' }: { radius?: number; ink?: string; paper?: string } = {},
): number {
  const box = PRINT_QR_BOX
  const code = box - PRINT_QR_QUIET * 2
  const x0 = Math.round(x) + PRINT_QR_QUIET
  const y0 = Math.round(y) + PRINT_QR_QUIET
  const edge = (i: number) => Math.round((i * code) / qr.size)
  ctx.save()
  ctx.fillStyle = paper
  ctx.beginPath()
  ctx.roundRect(Math.round(x), Math.round(y), box, box, radius)
  ctx.fill()
  ctx.fillStyle = ink
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (!qr.dark(r, c)) continue
      ctx.fillRect(x0 + edge(c), y0 + edge(r), edge(c + 1) - edge(c), edge(r + 1) - edge(r))
    }
  }
  ctx.restore()
  return box
}
