// 키오스크 관리자 창에 보일 운영 모드 정보 — 워드마크 · 이름 · 한 줄 설명 · 견본 그림 · 종류(탭).
// 포토부스 관리자 창(src/app/booth/admin/mode-info.ts)과 같은 모양으로 쓰려고 만든 키오스크 판(2026-12-13).
// 견본 그림은 영업 데모 랜딩 카드(src/lib/kiosk/demo.ts)의 첫 화면 견본을 빌려 쓴다. 영상판 운영 모드(「… · 영상판」)는 영상판 카드 견본.

import { KIOSK_DEMOS, type KioskDemo } from '@/lib/kiosk/demo'
import { EXPERIENCE_META } from '@/lib/kiosk/experience'
import { DEFAULT_KIOSK_MODE, KIOSK_MODES, findKioskMode, type KioskMode } from '@/lib/kiosk/modes'
import { kioskVideoBase } from '@/lib/kiosk/video-modes'

export type KioskModeGroup = 'store' | KioskDemo['group']

/** 프로그램 고르기 탭 — 랜딩의 구역과 같은 차례. 「영상판」은 종류와 상관없이 영상판만 모아 보는 탭 */
export const KIOSK_MODE_GROUPS: { id: KioskModeGroup; label: string }[] = [
  { id: 'store', label: '매장 · 향' },
  { id: 'reading', label: 'AI 리딩' },
  { id: 'studio', label: '체험 스튜디오' },
  { id: 'preferences', label: '취향' },
  { id: 'social', label: '함께' },
  { id: 'interactive', label: '전시' },
  { id: 'housing', label: '주거복지 · 공공' },
]

export interface KioskModeInfo {
  id: string
  mode: KioskMode
  wordmark: string
  name: string
  note: string
  group: KioskModeGroup
  video: boolean
  /** 세로(600×1067) 첫 화면 견본 — 없으면 대표색 바탕에 워드마크 */
  thumb: string | null
  color: string
}

/** 데모 카드의 첫 화면 견본(없으면 /assets/kiosk-demo/screen-<mode>.webp) */
const demoScreen = (demo: KioskDemo) => demo.screen ?? `/assets/kiosk-demo/screen-${demo.mode}.webp`

function cardFor(mode: KioskMode): KioskDemo | undefined {
  const live = KIOSK_DEMOS.filter((d) => !d.soon)
  const base = kioskVideoBase(mode.id)
  if (base) return live.find((d) => d.mode === base && d.lab === 'video')
  return live.find((d) => d.id === mode.id) ?? live.find((d) => d.mode === mode.id && !d.lab)
    // 행사판(NH 시상식 소믈리에 studio-sommelier-nh)은 랜딩에 기본판 카드가 없다 — 원래 프로그램 카드의 그림 · 종류를 빌린다
    ?? live.find((d) => d.mode === mode.id.replace(/-nh$/, '') && !d.lab)
}

/** 'ROOM! · 영상판' → 'ROOM!' (영상판은 뱃지로 따로 보인다) */
const plainTag = (tag: string) => tag.replace(/\s*·\s*(영상판|하린 루트)$/, '')

function build(mode: KioskMode): KioskModeInfo {
  const card = cardFor(mode)
  const video = Boolean(mode.videoOf) || mode.id === 'ai-perfumer-video'
  const experience = mode.experience ? EXPERIENCE_META[mode.experience] : undefined
  const isStore = mode.id === DEFAULT_KIOSK_MODE.id
  /** 다른 프로그램 카드의 그림만 빌렸다(NH 소믈리에) — 이름은 그 모드 것 */
  const borrowed = Boolean(card && card.id !== mode.id && card.mode !== (kioskVideoBase(mode.id) ?? mode.id))
  return {
    id: mode.id,
    mode,
    video,
    // 매장 기본과 AI 조향사(기본 · 영상판 · 하린 루트)는 「매장 · 향」 — 그 밖은 랜딩 구역을 따른다
    group: isStore || mode.id.startsWith('ai-perfumer') ? 'store' : card?.group ?? (experience ? 'studio' : 'store'),
    wordmark: isStore ? 'STORE' : card ? plainTag(card.tag) : experience?.tag ?? mode.attract.ko?.wordmark ?? mode.label,
    name: isStore ? '매장 기본' : card && !borrowed ? card.name.split(' — ')[0] : experience?.name ?? mode.label,
    note: video && card ? card.name.split(' — ')[1] ?? mode.note : mode.note,
    thumb: isStore ? null : card ? demoScreen(card) : null,
    color: card?.color ?? experience?.color ?? '#3a3f4b',
  }
}

export const KIOSK_MODE_INFOS: KioskModeInfo[] = KIOSK_MODES.map(build)

export function kioskModeInfo(id: string | null | undefined): KioskModeInfo {
  return KIOSK_MODE_INFOS.find((m) => m.id === id) ?? build(findKioskMode(id))
}

/** 「프로그램 설정」이 있는 모드 — 사주(한자 글꼴 · 영수증 양식) · 운세 뽑기(스킨 · 등급 비율 · 경품…) */
export function hasKioskProgramSettings(id: string): boolean {
  const mode = findKioskMode(id)
  return mode.programs.includes('saju') || mode.experience === 'fortune'
}

// ── 최근에 돌린 프로그램 — 이 키오스크에만(포토부스 admin/recent.ts 와 같은 방식) ──
const RECENT_KEY = 'acscent-kiosk-admin-recent-v1'

export function readRecentKioskModes(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []
  } catch { return [] }
}
export function pushRecentKioskMode(id: string) {
  try {
    const next = [id, ...readRecentKioskModes().filter((x) => x !== id)].slice(0, 8)
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch { /* 기기 저장소를 못 쓰면 최근 목록만 빠진다 */ }
}
