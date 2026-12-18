// 펀그라운드 COLOR! — 손님에게 추천하는 색 「하나」(2026-12-17 사용자 지시: 수원 행사 COLOR! 처럼 퍼스널 컬러 하나를 추천하는 흐름으로).
// 그 유형의 어울리는 색 가운데 이번 손님 몫 하나(color-looks.ts fgHeroOf — 손님마다 돌아간다. 대표 색은 수원 행사판 결과지의 BEST 와 같은 tone.ts four[0]). 색 이름은 AI 가 지은 것이 아니라 늘 같은 이름(tone.ts) — 화면 · 카드가 같은 색을 말한다.

import { TONE_TYPES } from '@/lib/booth/programs/tone'
import { TONE_CARD } from '@/lib/booth/programs/tone-event'
import { fgHeroOf } from './color-looks'
import { personalColorType } from '@/lib/kiosk/color-types'
import type { PersonalColorTypeId } from '@/types/analysis'

export interface FgColorChip { hex: string; name: string }

export interface FgBestColor extends FgColorChip {
  /** best 팔레트에서의 자리(카드가 BEST 딱지를 붙일 칸) */
  index: number
  /** 이 유형에 왜 이런 색인지 한 줄 */
  line: string
  /** 함께 어울리는 나머지 색 · 피하면 좋은 색 */
  others: FgColorChip[]
  avoid: FgColorChip[]
}

export function fgBestColor(typeId: PersonalColorTypeId, index = fgHeroOf(typeId)): FgBestColor {
  const tone = TONE_TYPES[typeId], palette = personalColorType(typeId)
  const best = palette.best.map((hex, i) => ({ hex, name: tone.bestNames[i] }))
  return {
    ...best[index], index, line: TONE_CARD[typeId].line,
    others: best.filter((_, i) => i !== index),
    avoid: palette.avoid.map((hex, i) => ({ hex, name: tone.avoidNames[i] })),
  }
}
