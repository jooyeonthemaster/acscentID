// 펀그라운드 B안 퍼스널 컬러 — 4×6 사진 인쇄용 「퍼스널 컬러 카드」(세로 1200×1800 JPEG, 300dpi 4×6).
// 결과 화면의 「인쇄하기 · QR로 받기」가 만든다 → FgResultButtons(미리보기 · QR). 설치 기기에서는 같은 그림을 포토 프린터로 보낸다.
// 모양(2026-11-26 사용자 지시): FORTUNE! 포춘 카드와 같은 틀(src/lib/funground/fg-card.ts) — 라임 강조색:
//   머리(FUN GROUND · 날짜 / 라임 라벨 「퍼스널 컬러 카드」 / COLOR! / 별명 · 웜쿨) /
//   왼쪽 찍은 사진(지금 고른 색으로 칠한 옷, 옷을 못 찾았으면 얼굴 아래 천 + 「고른 색」 라벨) · 오른쪽 유형 이름(+ 라임 밑줄) · 어울리는 색 12(3 × 4, 고른 색은 굵은 테두리) /
//   입는 법 01 · 02 · 03 번호 줄(들어가는 만큼) / 소품 금속 한 줄 / 「재미로 보는 결과예요」 + 앞에 오린 사진 스티커(fg-sticker.ts, 기기 안).
// 글은 color-texts.ts 표 그대로(AI 가 쓴 글이 아니다). 점수 · 순위는 넣지 않는다(9~19세 체험).

import { FG_CARD_M, FG_CARD_W, FG_INK, FG_SOFT, FgCard, fgCardFonts, fgLoadCardFonts, fgLoadImage } from '@/lib/funground/fg-card'
import { FG_COLOR_DISCLAIMER, UNDERTONE_LABEL, type FgColorText } from '@/lib/funground/color-texts'

const W = FG_CARD_W
const M = FG_CARD_M
/** 사진 칸(세로 3:4 — 찍은 사진과 같은 비율) */
const PHOTO_W = 500
const PHOTO_H = 667

export async function drawColorPrint({ text, photo, overlay, picked, date, sticker = null }: {
  text: FgColorText
  /** 찍은 사진(data: JPEG, 세로 3:4) */
  photo: string
  /** 고른 색으로 칠한 옷만 담은 투명 PNG(blob:) — 없으면 얼굴 아래에 고른 색 천을 두른다(화면과 같다) */
  overlay: string | null
  /** 지금 고른 색 */
  picked: { hex: string; name: string }
  /** 예전 인자(강조색) — 이제 fg-card 의 COLOR! 강조색을 쓴다 */
  tone?: string
  date: Date
  /** 앞에 붙는 오린 사진 스티커(흰 테두리 포함) — 없으면 스티커 없이 */
  sticker?: HTMLCanvasElement | null
}): Promise<string> {
  const fonts = fgCardFonts()
  const caution = FG_COLOR_DISCLAIMER.split(' · ').slice(1).join(' · ')
  const sample = [text.name, text.nickname, UNDERTONE_LABEL[text.undertone], ...text.colors.map((c) => c.name), ...text.tips, text.metal, caution, picked.name,
    '퍼스널 컬러 카드 나의 퍼스널 컬러 어울리는 색 고른 색 소품 재미로 보는 결과예요 별내 0123456789.·“”—…'].join(' ')
  const [picture, clothes] = await Promise.all([
    fgLoadImage(photo).catch(() => null),
    overlay ? fgLoadImage(overlay).catch(() => null) : Promise.resolve(null),
    fgLoadCardFonts(fonts, sample),
  ])
  const card = new FgCard('color', fonts)
  const { ctx } = card
  card.place(sticker)

  const TOP = card.head({ label: '퍼스널 컬러 카드', title: 'COLOR!', sub: `“${text.nickname}” · ${UNDERTONE_LABEL[text.undertone]}`, date })

  // ── 왼쪽 사진(3:4) — 결과 화면과 같은 옷 색 ──
  card.photo(picture, M, TOP, PHOTO_W, PHOTO_H, { focusY: 0.5 })
  ctx.save()
  ctx.beginPath(); ctx.rect(M, TOP, PHOTO_W, PHOTO_H); ctx.clip()
  if (clothes) {
    const scale = Math.max(PHOTO_W / clothes.naturalWidth, PHOTO_H / clothes.naturalHeight)
    const dw = clothes.naturalWidth * scale
    const dh = clothes.naturalHeight * scale
    ctx.drawImage(clothes, M + (PHOTO_W - dw) / 2, TOP + (PHOTO_H - dh) / 2, dw, dh)
  } else {
    // 화면의 .fcl-cape 와 같은 모양 — 사진 폭보다 넓은 둥근 천을 아래 36% 에
    const top = TOP + PHOTO_H * 0.74
    const rx = PHOTO_W * 0.62
    const ry = PHOTO_H * 0.36 * 0.7
    ctx.fillStyle = picked.hex
    ctx.beginPath()
    ctx.ellipse(M + PHOTO_W / 2, top + ry, rx, ry, 0, Math.PI, 0)
    ctx.lineTo(M + PHOTO_W / 2 + rx, TOP + PHOTO_H)
    ctx.lineTo(M + PHOTO_W / 2 - rx, TOP + PHOTO_H)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
  card.label(`고른 색 · ${picked.name}`, M + 20, TOP + PHOTO_H - 20 - 62, 32, 18, 62)

  // ── 오른쪽: 유형 이름 · 어울리는 색 12(3 × 4) ──
  const RX = M + PHOTO_W + 40
  const RW = W - M - RX
  const gridTop = card.sideTitle('나의 퍼스널 컬러', text.name, RX, TOP, RW, { size: 92, min: 60, maxLines: 1 })
  {
    const bottom = TOP + PHOTO_H
    const cols = 3
    const rowsN = Math.ceil(text.colors.length / cols)
    const gap = 16
    const cellW = (RW - gap * (cols - 1)) / cols
    const cellH = (bottom - gridTop) / rowsN
    const chipH = cellH - 40
    text.colors.forEach((c, i) => {
      const x = RX + (i % cols) * (cellW + gap)
      const y = gridTop + Math.floor(i / cols) * cellH
      const on = c.hex === picked.hex
      ctx.fillStyle = c.hex
      ctx.fillRect(x, y, cellW, chipH)
      ctx.strokeStyle = on ? FG_INK : 'rgba(17, 17, 17, 0.18)'
      ctx.lineWidth = on ? 6 : 1.5
      ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, cellW - ctx.lineWidth, chipH - ctx.lineWidth)
      card.fitLine(c.name, x, y + chipH + 8, cellW, 22, on ? 900 : 700, { min: 16, color: on ? FG_INK : FG_SOFT })
    })
  }

  // ── 입는 법 01 · 02 · 03 — 들어가는 만큼 ──
  const y = card.rows(text.tips.map((tip) => ({ text: tip })), TOP + PHOTO_H + 32, { size: 30, min: 24, maxLines: 3, bottom: 1560 })
  card.note('소품', `머리핀 · 시계 · 단추는 ${text.metal}이 잘 어울려요\n${caution}`, y)
  card.foot('재미로 보는 결과예요')
  return card.finish()
}
