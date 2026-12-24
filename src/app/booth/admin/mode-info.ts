// 관리자 창에 보일 운영 모드 정보 — 이름 · 워드마크 · 견본 그림 · 묶음(탭).
// 견본 그림은 데모 랜딩 카드(src/lib/booth/demo.ts)의 화면 견본을 빌려 쓴다. 기기에서 영상판으로 도는 모드(BOOTH_VIDEO_MODE_IDS)는 영상판 견본.

import { BOOTH_MODES, BOOTH_VIDEO_MODE_IDS, findBoothMode, PICK_MODE, ROBOT_SHOW_MODE, type BoothMode } from '@/lib/booth/modes'
import { BOOTH_DEMOS } from '@/lib/booth/demo'
import { findProgram } from '@/lib/booth/programs/catalog'

export type ModeGroup = 'reading' | 'photo' | 'housing' | 'robotshow' | 'store' | 'video'

export const MODE_GROUPS: { id: ModeGroup; label: string }[] = [
  { id: 'reading', label: '사주 · 관상 · 손금' },
  { id: 'photo', label: 'AI 사진' },
  { id: 'housing', label: '주거복지' },
  { id: 'robotshow', label: 'SBS 로봇 쇼' },
  { id: 'video', label: '영상 · 네 컷' },
  { id: 'store', label: '매장 · 행사' },
]

export interface ModeInfo {
  id: string
  mode: BoothMode
  wordmark: string
  name: string
  note: string
  group: ModeGroup
  video: boolean
  thumb: string | null
  color: string
}

/** 프로그램 목록(catalog) · 데모 카드에 없는 모드 — 이름 · 그림 · 묶음을 여기서 정한다 */
const OWN: Record<string, Pick<ModeInfo, 'wordmark' | 'name' | 'group' | 'thumb' | 'color'>> = {
  [ROBOT_SHOW_MODE]: { wordmark: 'ROBOT SHOW', name: 'SBS 로봇 쇼', group: 'robotshow', thumb: '/assets/booth-programs/robot-show/og.jpg', color: '#17110d' },
  [PICK_MODE]: { wordmark: 'PICK!', name: 'TONE! · SKIN! · IDOL! 고르기', group: 'store', thumb: '/assets/booth-programs/tone-video/hall.webp', color: '#b9a7ff' },
}

const HOUSING = new Set(['policy', 'family', 'tojeong'])

function thumbFor(id: string, video: boolean): { thumb: string | null; color: string } {
  const cards = BOOTH_DEMOS.filter((d) => d.mode === id && !d.soon)
  const card = (video ? cards.find((d) => d.variantOf) : undefined) ?? cards.find((d) => !d.variantOf) ?? cards[0]
  return { thumb: card?.screen ?? null, color: card?.color ?? '#3a3f4b' }
}

function build(mode: BoothMode): ModeInfo {
  const program = findProgram(mode.program)
  const video = BOOTH_VIDEO_MODE_IDS.includes(mode.id)
  const group: ModeGroup = !program ? 'store'
    : program.kind === 'reading' ? 'reading'
    : HOUSING.has(program.kind) || program.id.startsWith('housing-') ? 'housing'
    : program.kind === 'photo' ? 'photo'
    : program.event ? 'store'
    : 'video'
  const info: ModeInfo = {
    id: mode.id, mode, video, group,
    wordmark: program?.wordmark ?? (mode.id === 'wow' ? 'STORE' : mode.attract?.wordmark ?? mode.label),
    // 로봇판(사주 로봇 포토부스)은 같은 프로그램이 둘 — 이름 끝에 표시
    name: program ? `${program.name}${mode.robot ? ' · 로봇판' : ''}` : mode.label,
    note: mode.note,
    ...thumbFor(mode.id, video),
  }
  return { ...info, ...OWN[mode.id] }
}

export const MODE_INFOS: ModeInfo[] = BOOTH_MODES.map(build)

export function modeInfo(id: string | null | undefined): ModeInfo {
  return MODE_INFOS.find((m) => m.id === id) ?? build(findBoothMode(id))
}
