// SKIN! AI 스킨케어 분석 — 4×6 세로 결과지(1200×1800, 300dpi) 한 장. 기기 안에서 그린다(AI 그림 없음).
//   찍은 얼굴 사진 · 종합 점수 고리 · 피부 타입 · 한 줄 진단 · 두 문장 풀이 · 다섯 항목 막대 · 아침 / 저녁 루틴 · 오늘부터 한 가지 · 받기 QR(인쇄본만)
// 여백 · QR 자리는 다른 인화물과 같다(strip-print.ts 머리말 — 드라이버가 원판을 3~4% 키워 위아래 6~7mm · 좌우 4mm 가 잘린다).

import { SKIN_METRICS, SKIN_STEPS, scoreWord, type SkinReport } from '@/lib/booth/programs/skin'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'
import { cover, rect, text, today } from './print-designs'
import { qrKeepLabel, type StripQr } from './strip-print'

const W = 1200, H = 1800, SIDE = 64, FOOT = 1716
const K = 'Pretendard, sans-serif'
const INK = '#1f2a24', SUB = '#6d7a72', PAPER = '#f6f4ee', SAGE = '#4f7a62', LIGHT = '#dfe8e0', LINE = 'rgba(31,42,36,0.12)'

/** 어절 단위 줄바꿈 — maxLines 를 넘으면 글자를 줄인다. 마지막 줄 바탕선 y 를 돌려준다 */
function paragraph(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, maxW: number, px: number, color: string, { weight = 500, lines: maxLines = 3, lead = 1.5 } = {}): number {
  let size = px, lines: string[] = []
  for (; size >= 18; size -= 1) {
    ctx.font = `${weight} ${size}px ${K}`
    lines = []
    let line = ''
    for (const word of value.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = word } else line = next
    }
    if (line) lines.push(line)
    if (lines.length <= maxLines) break
  }
  lines.slice(0, maxLines).forEach((l, i) => text(ctx, l, x, y + i * size * lead, `${weight} ${size}px ${K}`, color, 'left'))
  return y + (Math.min(lines.length, maxLines) - 1) * size * lead
}

/** 결과지 한 장 — qr 이 있으면 오른쪽 아래에 휴대폰 받기 QR(인쇄본) */
export function renderSkin(photo: HTMLCanvasElement, report: SkinReport, qr: StripQr | null = null): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const ctx = c.getContext('2d')!
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H)

  // 머리 — 표지 · 날짜
  text(ctx, 'SKIN!', SIDE, 112, `900 56px ${K}`, SAGE, 'left')
  text(ctx, 'AI SKIN CARE REPORT', SIDE + 170, 108, `700 22px ${K}`, SUB, 'left', (g) => { g.letterSpacing = '4px' })
  text(ctx, today(), W - SIDE, 108, `600 24px ${K}`, SUB, 'right')
  rect(ctx, SIDE, 136, W - SIDE * 2, 2, LINE)

  // 사진(3:4) — 둥근 모서리
  const px = SIDE, py = 170, pw = 420, ph = 560
  ctx.save(); ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 28); ctx.clip()
  cover(ctx, photo, px, py, pw, ph, 0.38)
  ctx.restore()

  // 종합 점수 고리
  const cx = px + pw + (W - SIDE - px - pw) / 2, cy = 330, r = 130
  ctx.save()
  ctx.lineWidth = 22; ctx.lineCap = 'round'
  ctx.strokeStyle = LIGHT; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke()
  ctx.strokeStyle = SAGE; ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * report.score) / 100); ctx.stroke()
  ctx.restore()
  text(ctx, String(report.score), cx, cy + 34, `800 104px ${K}`, INK)
  text(ctx, 'SKIN SCORE', cx, cy + 78, `700 20px ${K}`, SUB, 'center', (g) => { g.letterSpacing = '3px' })
  // 피부 타입 · 한 줄 진단
  const rx = px + pw + 44, rw = W - SIDE - rx
  text(ctx, report.skinType, cx, 548, `800 46px ${K}`, INK)
  const hl = paragraph(ctx, report.headline, rx, 612, rw, 34, SAGE, { weight: 700, lines: 2, lead: 1.3 })
  void hl

  // 풀이 두 문장
  const sy = paragraph(ctx, report.summary, SIDE, py + ph + 70, W - SIDE * 2, 30, INK, { weight: 500, lines: 3, lead: 1.5 })

  // 다섯 항목 막대
  let y = sy + 70
  text(ctx, 'SKIN CONDITION', SIDE, y, `800 22px ${K}`, SUB, 'left', (g) => { g.letterSpacing = '3px' })
  y += 22
  const barX = SIDE + 270, barW = W - SIDE - barX - 210
  for (const m of SKIN_METRICS) {
    y += 48
    const v = report.metrics[m.id].score
    text(ctx, m.label, SIDE, y, `700 30px ${K}`, INK, 'left')
    rect(ctx, barX, y - 20, barW, 16, LIGHT, 8)
    rect(ctx, barX, y - 20, Math.max(16, (barW * v) / 100), 16, SAGE, 8)
    text(ctx, String(v), barX + barW + 24, y, `800 30px ${K}`, INK, 'left')
    text(ctx, scoreWord(v), W - SIDE, y, `600 22px ${K}`, SUB, 'right')
  }

  // 아침 · 저녁 루틴 — 두 칸
  y += 70
  rect(ctx, SIDE, y - 38, W - SIDE * 2, 2, LINE)
  const colW = (W - SIDE * 2 - 32) / 2
  // 다섯 단계까지 「오늘부터」 칸(FOOT - 150) 위에 들어가게 줄 간격을 맞춘다
  const most = Math.max(report.am.length, report.pm.length)
  const gap = Math.min(44, (FOOT - 150 - 26 - (y + 62)) / Math.max(1, most - 1))
  ;([['am', '아침 루틴', 'MORNING'], ['pm', '저녁 루틴', 'NIGHT']] as const).forEach(([when, ko, en], i) => {
    const x = SIDE + i * (colW + 32)
    text(ctx, ko, x, y + 10, `800 32px ${K}`, INK, 'left')
    text(ctx, en, x + colW, y + 8, `700 18px ${K}`, SUB, 'right', (g) => { g.letterSpacing = '3px' })
    report[when].forEach((s, j) => {
      const ly = y + 62 + j * gap
      ctx.save(); ctx.fillStyle = SAGE; ctx.beginPath(); ctx.arc(x + 15, ly - 10, 15, 0, Math.PI * 2); ctx.fill(); ctx.restore()
      text(ctx, String(j + 1), x + 15, ly - 1, `800 18px ${K}`, '#ffffff')
      text(ctx, SKIN_STEPS[s.id], x + 44, ly, `600 28px ${K}`, INK, 'left')
    })
  })

  // 오늘부터 한 가지 · 안내 · QR
  const qrX = W - SIDE - PRINT_QR_BOX, qrY = FOOT - PRINT_QR_BOX
  const tipW = (qr ? qrX - 40 : W - SIDE) - SIDE
  rect(ctx, SIDE, FOOT - 150, tipW, 92, LIGHT, 18)
  text(ctx, '오늘부터', SIDE + 26, FOOT - 94, `800 26px ${K}`, SAGE, 'left')
  paragraph(ctx, report.tip, SIDE + 150, FOOT - 94, tipW - 176, 26, INK, { weight: 600, lines: 1 })
  text(ctx, report.photo ? '사진과 답으로 본 뷰티 체험이에요 · 의학적 진단이 아니에요' : '답으로 정리한 뷰티 체험이에요 · 의학적 진단이 아니에요', SIDE, FOOT - 14, `500 20px ${K}`, SUB, 'left')
  if (qr) {
    drawPrintQr(ctx, qr, qrX, qrY, { radius: 6, ink: '#111111' })
    text(ctx, `${qrKeepLabel(qr)} 보관`, qrX + PRINT_QR_BOX / 2, qrY - 12, `600 18px ${K}`, SUB)
  }
  return c
}
