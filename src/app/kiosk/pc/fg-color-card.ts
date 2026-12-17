// 펀그라운드 A안 COLOR! — 노트북판 퍼스널 컬러(/kiosk/pc/color?site=funground)의 4×6 「AI 퍼스널 컬러 카드」(1200×1800 JPEG).
// 2026-11-26 사용자 지시: FORTUNE! 포춘 카드와 같은 틀(src/lib/funground/fg-card.ts) — 라임 강조색 · 앞에 AI 캐릭터 스티커(fg-sticker.ts).
//   머리(FUN GROUND · 날짜 / 「AI 퍼스널 컬러 카드」 / COLOR! / 한 줄 별명 · 웜쿨) /
//   왼쪽 추천 색 옷을 입은 사진(없으면 찍은 사진, + 어울리는 금속 라벨) · 오른쪽 유형 이름(+ 라임 밑줄) · 잘 어울리는 색 8(4 × 2, 이름) · 피할 색 4 /
//   (2026-12-17 — 추천 색 하나: 그 칸에 「추천」 딱지, 색 이름은 화면과 같은 고정 이름)
//   01 메이크업 · 02 헤어 · 03 패션 · 04 액세서리 / 키워드 한 줄 / 「재미로 보는 결과예요」.
// 다른 매장 · 행사 노트북판은 예전 카드(color-card.ts) 그대로 — 펀그라운드 주소일 때만 이 카드.
// 펀그라운드 데모는 한국어 화면이라 머리말은 한국어로 쓴다(색 이름 · 풀이는 AI 결과의 손님 언어).

import { storyFrom, TONE_TYPES } from '@/lib/booth/programs/tone'
import { fgBestColor } from '@/lib/funground/color-best'
import { personalColorType } from '@/lib/kiosk/color-types'
import type { ProgramText } from '@/lib/kiosk/program-i18n'
import type { ColorAnalysisResult } from '@/types/analysis'
import { FG_CARD_M, FG_CARD_W, FG_INK, FG_SOFT, FgCard, fgCardFonts, fgLoadCardFonts, fgLoadImage, type FgRow } from '@/lib/funground/fg-card'

const W = FG_CARD_W
const M = FG_CARD_M
const PHOTO_W = 500
const PHOTO_H = 667
const METAL = { gold: '골드', silver: '실버', 'rose-gold': '로즈 골드' } as const

export async function drawFgColorCard({ result, px, photo, date = new Date(), sticker = null }: {
  result: ColorAnalysisResult
  px: ProgramText
  /** 진단에 쓴 사진(data: 주소) — 없으면 검은 칸에 유형 이름 */
  photo: string | null
  date?: Date
  sticker?: HTMLCanvasElement | null
}): Promise<Blob> {
  const d = result.colorDiagnosis
  const type = personalColorType(d.typeId)
  const typeName = px.color.typeNames[d.typeId]
  const best = fgBestColor(d.typeId)
  const story = storyFrom(result)
  const { bestNames, avoidNames } = TONE_TYPES[d.typeId]
  const rows: FgRow[] = [
    { label: '메이크업', text: story.makeup },
    { label: '헤어', text: story.hair },
    { label: '패션', text: story.fashion },
    { label: '액세서리', text: story.accessory },
  ].filter((r) => r.text?.trim())
  const fonts = fgCardFonts()
  const sample = [typeName, story.title, ...bestNames, ...avoidNames, ...rows.flatMap((r) => [r.label, r.text]), ...result.keywords,
    'AI 퍼스널 컬러 카드 AI가 본 나의 퍼스널 컬러 추천 잘 어울리는 색 피할 색 어울리는 금속 골드 실버 로즈 키워드 재미로 보는 결과예요 웜톤 쿨톤 별내 0123456789.·“”—…'].join(' ')
  const [picture] = await Promise.all([photo ? fgLoadImage(photo).catch(() => null) : Promise.resolve(null), fgLoadCardFonts(fonts, sample)])

  const card = new FgCard('color', fonts)
  const { ctx } = card
  card.place(sticker)
  const TOP = card.head({ label: 'AI 퍼스널 컬러 카드', title: 'COLOR!', sub: `“${story.title}” · ${px.color.undertone[d.undertone]}`, date })

  card.photo(picture, M, TOP, PHOTO_W, PHOTO_H, {
    focusY: 0.3,
    empty: () => {
      card.fill('#ffffff')
      ctx.textAlign = 'center'
      card.font(400, 72, fonts.head)
      ctx.fillText(typeName, M + PHOTO_W / 2, TOP + PHOTO_H / 2 - 40)
      ctx.textAlign = 'left'
    },
  })
  card.label(`어울리는 금속 · ${METAL[d.metal] ?? '골드'}`, M + 20, TOP + PHOTO_H - 20 - 62, 32, 18, 62)

  // 오른쪽 — 유형 이름 · 잘 어울리는 색 8 · 피할 색 4
  const RX = M + PHOTO_W + 40
  const RW = W - M - RX
  let y = card.sideTitle('AI가 본 나의 퍼스널 컬러', typeName, RX, TOP, RW, { size: 80, min: 52, maxLines: 1 })
  const bottom = TOP + PHOTO_H
  const swatches = (colors: string[], names: string[], top: number, chipH: number, nameSize: number, pick = -1) => {
    const cols = 4
    const gap = 12
    const cellW = (RW - gap * (cols - 1)) / cols
    const rowH = chipH + nameSize + 22
    colors.forEach((hex, i) => {
      const x = RX + (i % cols) * (cellW + gap)
      const cy = top + Math.floor(i / cols) * rowH
      ctx.fillStyle = hex
      ctx.fillRect(x, cy, cellW, chipH)
      ctx.strokeStyle = 'rgba(17, 17, 17, 0.18)'
      ctx.lineWidth = 1.5
      ctx.strokeRect(x + 0.75, cy + 0.75, cellW - 1.5, chipH - 1.5)
      card.fitLine(names[i], x, cy + chipH + 6, cellW, nameSize, i === pick ? 900 : 700, { min: 15, color: i === pick ? FG_INK : FG_SOFT })
      if (i === pick) {
        ctx.strokeStyle = FG_INK
        ctx.lineWidth = 6
        ctx.strokeRect(x + 3, cy + 3, cellW - 6, chipH - 6)
        card.label('추천', x, cy, 22, 10, 34)
      }
    })
    return top + Math.ceil(colors.length / cols) * rowH
  }
  card.fitLine('잘 어울리는 색', RX, y - 8, RW, 26, 900)
  y = swatches(type.best, bestNames, y + 30, 86, 21, best.index) + 8
  card.fitLine('피할 색', RX, y, RW, 24, 900, { color: FG_INK })
  swatches(type.avoid, avoidNames, y + 34, Math.max(30, Math.min(56, bottom - (y + 34) - 44)), 19)

  const end = card.rows(rows, bottom + 32, { size: 27, min: 21, maxLines: 3, reserve: result.keywords.length && !card.qrUrl ? 76 : 0 })  // 인쇄 QR 이 있으면 키워드 줄보다 번호 줄(액세서리까지)을 남긴다
  if (result.keywords.length) card.note('키워드', result.keywords.slice(0, 4).join(' · '), end)
  card.foot('재미로 보는 결과예요')
  const url = card.finish()
  return (await fetch(url)).blob()
}
