// MOVE IN! 입주 기념사진 인화 2종(1200×1800) — print-designs.ts 에서 떼어 냄(2026-12-03).
// 2026-12-07 A안 「에디토리얼」로 통일(화면 housing-theme.css · 공통 도구 housing-print-kit.ts): 종이 #F6F1E7 · 흰 매트 액자 · 먹 글씨,
//   프로그램 색 쪽빛 #2E6A96 은 띠 하나와 「!」에만. 예전 흰 나뭇결 · 참나무 액자 · 손으로 그린 집/문/열쇠 · Syne 워드마크는 뺐다.
//   ① 입주 기념 액자 — 머리줄(02 — 입주 기념사진 · 날짜) · 가운데 MOVE IN! · 큰 매트 사진 · 「입주를 축하합니다」 · 한 줄 · 아래 쪽빛 띠(집 이름 · 날짜)
//   ② Welcome Home — 위 쪽빛 띠에 종이색 워드마크 · 큰 매트 사진 · 왼쪽 맞춤 Welcome Home · 한 줄 · 우리 집 첫날 · 날짜
// 사진 칸은 합성 원판(1200×1500, movein-composite.ts)에 맞춘 가로:세로 0.8(①) · 0.89(②), 위 30% 기준. 글자는 칸 폭에 맞춰 줄고 넘치면 두 줄.
import { PRINT_H, PRINT_W, type Design } from './print-designs'
import { KIT, band, block, latinI, masthead, matted, paper, rule, sans, serif, stamp, wordmark } from './housing-print-kit'

const ACCENT = '#2e6a96'
const PAPER_HI = '#fbf8f1'

export const MOVEIN_DESIGNS: [Design, Design] = [
  (ctx, { result, labels, comment }) => {
    paper(ctx, PRINT_W, PRINT_H)
    masthead(ctx, PRINT_W, '02 — 입주 기념사진', stamp(), ACCENT)
    wordmark(ctx, 'MOVE IN!', PRINT_W / 2, 262, 150, 900, KIT.ink, ACCENT)
    // 큰 매트 사진(안쪽 852×1065 = 4:5)
    const mx = 150, my = 310, mw = PRINT_W - mx * 2, pad = 24
    const mh = Math.round((mw - pad * 2) * 1.25) + pad * 2
    matted(ctx, result, mx, my, mw, mh, pad, 0.3)
    // 아래 글 — 제목 · 한 줄 · 쪽빛 띠(집 이름 · 날짜)
    const bandY = 1696
    const textTop = my + mh
    const titleY = comment ? textTop + 92 : textTop + (bandY - textTop) / 2 + 22
    block(ctx, '입주를 축하합니다', PRINT_W / 2, titleY, 900, (px) => serif(px, 700), 58, KIT.ink, 'center', 44)
    if (comment) block(ctx, comment, PRINT_W / 2, titleY + 76, 960, (px) => serif(px, 600), 34, KIT.muted, 'center', 28, 1.4)
    const home = labels.home ?? ''
    band(ctx, PRINT_W, bandY, PRINT_H - bandY, ACCENT, home ? `${home}  ·  우리 집 첫날` : '우리 집 첫날')
  },
  (ctx, { result, comment }) => {
    paper(ctx, PRINT_W, PRINT_H)
    // 위 쪽빛 띠 — 종이색 워드마크(왼쪽) · 체험 이름과 날짜(오른쪽)
    const top = 214
    ctx.fillStyle = ACCENT; ctx.fillRect(0, 0, PRINT_W, top)
    wordmark(ctx, 'MOVE IN!', 80, 160, 132, 640, PAPER_HI, PAPER_HI, 'left')
    ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'
    ctx.font = sans(25, 700); ctx.fillStyle = 'rgba(251, 248, 241, 0.82)'
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '3px'
    ctx.fillText('02 — 입주 기념사진', PRINT_W - 80, 112)
    ;(ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '0px'
    ctx.font = latinI(40); ctx.fillStyle = PAPER_HI
    ctx.fillText(stamp(), PRINT_W - 80, 162)
    ctx.textAlign = 'left'
    // 큰 매트 사진(안쪽 996×1116 ≈ 0.89 — 합성 원판 위 3% · 아래 7%(가슴 아래)가 잘린다)
    const mx = 80, my = top + 50, mw = PRINT_W - mx * 2, pad = 22
    const mh = Math.round((mw - pad * 2) * 1.12) + pad * 2
    matted(ctx, result, mx, my, mw, mh, pad, 0.3)
    // 아래 — 짧은 쪽빛 막대 · Welcome Home · 한 줄 · 머리줄과 같은 아래줄
    const y0 = my + mh
    ctx.fillStyle = ACCENT; ctx.fillRect(80, y0 + 40, 72, 6)
    const headY = y0 + (comment ? 128 : 150)
    block(ctx, 'Welcome Home', 80, headY, 1040, (px) => latinI(px, 500), comment ? 92 : 104, KIT.ink, 'left', 64)
    if (comment) block(ctx, comment, 80, headY + 64, 1040, (px) => serif(px, 600), 32, KIT.muted, 'left', 26, 1.4)
    const metaY = PRINT_H - 44
    rule(ctx, 80, PRINT_W - 80, metaY - 46)
    ctx.textAlign = 'left'; ctx.font = sans(26, 600); ctx.fillStyle = KIT.muted
    ctx.fillText('우리 집 첫날', 80, metaY)
    ctx.textAlign = 'right'; ctx.font = latinI(38); ctx.fillStyle = ACCENT
    ctx.fillText(stamp(), PRINT_W - 80, metaY + 2)
    ctx.textAlign = 'left'
  },
]
