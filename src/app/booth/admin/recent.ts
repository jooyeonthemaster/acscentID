// 이 부스에서 최근에 돌린 운영 모드(관리자 창 홈 「최근」) — 이 기기에만, 6개까지
import { BOOTH_MODE_IDS } from '@/lib/booth/modes'

const KEY = 'acscent-booth-recent-modes-v1'

export function readRecentModes(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]') as unknown
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string' && BOOTH_MODE_IDS.includes(id)).slice(0, 6) : []
  } catch { return [] }
}

export function pushRecentMode(id: string) {
  try { localStorage.setItem(KEY, JSON.stringify([id, ...readRecentModes().filter((m) => m !== id)].slice(0, 6))) } catch { /* 없어도 동작 */ }
}
