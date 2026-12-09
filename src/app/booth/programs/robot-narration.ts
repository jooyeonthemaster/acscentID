// 로봇판 결과 책 읽어 주기(2026-12-09 사용자 지시: 결과를 펼쳐 볼 때 음성으로 설명) — 펼침마다 왼쪽 쪽 → 오른쪽 쪽.
// 같은 날 두 번 고침: 「좋은 말만 하지 말고 객관적으로」 → 강점과 아쉬운 점을 함께, 「읽어 주는 말과 화면 글이 달라 이상하다」 → 책에 적힌 문장을 그대로(robot-say.ts).
// 쪽마다 읽는 것: 풀이의 첫 문장(생김새) · 「그래서 …」(뜻) · 「다만 …」, 그리고 「아쉬운 점」 줄. 말하는 동안 그 문장을 책에서 칠한다.
// 녹음은 미리(robot-narration.json = 녹음 원고, public/assets/booth-programs/robot/voice/<열쇠>.mp3) — 녹음이 없는 문장(AI 가 쓴 이야기 · 한자 이름이 낀 문장)은 건너뛴다.

import type { FaceReport, Verdict } from '@/lib/booth/programs/face-reading'
import type { PalmReport } from '@/lib/booth/programs/palm-reading'
import { sajuNatureOf, sajuYearOf, type SajuView } from '@/lib/booth/programs/reading'
import NARRATION from './robot-narration.json'
import { readOf, sayKey, sayList } from './robot-say'

/** 녹음 열쇠 → 말(녹음 원고) */
export const NARRATION_LINES: Record<string, string> = NARRATION

/** 쪽 열쇠(ReadingFlow bookPages 의 key) → 그 쪽에서 읽을 문장(화면에 적힌 그대로) */
export type PageSay = Record<string, string[]>

/** 문장들 → 녹음이 있는 열쇠만 */
export const sayKeys = (texts: string[] | undefined) => (texts ?? []).map(sayKey).filter((k) => k in NARRATION_LINES)

/** 부위 한 칸 — 풀이(첫 문장 · 그래서 · 다만) + 아쉬운 점 */
const part = (v: Pick<Verdict, 'reading' | 'minus'> | null | undefined) => (v ? sayList(readOf(v.reading), v.minus) : [])

/** 사주 책 — 二 타고난 기운(강점 · 약점) · 三 새해(올해의 흐름 · 조심할 점). 一 원국은 표라 읽지 않는다 */
export function sajuSay(v: SajuView): PageSay {
  const nature = sajuNatureOf(v.dayMaster.gan), year = sajuYearOf(v.sipseong)
  return {
    nature: sayList(nature.good, nature.weak),
    story: sayList(year.line, year.caution.replace(/^다만\s*/, '')),
  }
}

/** 관상 책 — 쪽 열쇠는 face-<쪽>-<0 | 1 | all>(부위가 둘인 쪽은 부위 하나에 한 쪽). 종합은 맺는 문장 · 고른 궁 · 아쉬운 자리 */
export function faceSay(r: FaceReport): PageSay {
  const sum = r.hero.reading.split(/(?<=[.?!])\s+/).filter(Boolean).slice(-1)[0]?.replace(/^그래서\s+/, '')
  return {
    'face-0-0': sayList(readOf(r.shape.reading), r.shape.minus),
    'face-0-1': readOf(r.sanTing.reading),
    'face-1-0': part(r.offices.brow), 'face-1-1': part(r.yintang),
    'face-2-0': part(r.offices.eye), 'face-2-1': part(r.offices.ear),
    'face-3-0': part(r.offices.nose), 'face-3-all': part(r.offices.nose), 'face-3-1': part(r.philtrum),
    'face-4-0': part(r.offices.mouth), 'face-4-all': part(r.offices.mouth), 'face-4-1': part(r.chin),
    'face-5-all': sayList(sum, readOf(r.palace.reading), r.weak?.minus),
  }
}

/** 손금 책 — palm-0 손 모양 … palm-7 운명선(풀이 + 아쉬운 점) · palm-8 종합(맺는 문장 · 아쉬운 자리) */
export function palmSay(r: PalmReport): PageSay {
  const hero = r.hero.reading.split(/(?<=[.!?])\s+/).filter(Boolean)
  const sum = (hero[r.hero.line === 'head' ? 2 : hero.length - 1] ?? r.hero.reading).replace(/^그래서\s+/, '')
  return {
    'palm-0': part(r.shape), 'palm-1': part(r.fingers.thumb), 'palm-2': part(r.fingers.indexRing), 'palm-3': part(r.fingers.little),
    'palm-4': part(r.lines.life), 'palm-5': part(r.lines.head), 'palm-6': part(r.lines.heart), 'palm-7': part(r.lines.fate),
    'palm-8': sayList(sum, r.weak.minus),
  }
}
