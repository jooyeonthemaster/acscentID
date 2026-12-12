// 포토부스 프로그램 묶음(폴더) — 2026-12-09 사용자 지시 「기기에서 프로그램별로 묶음을 만들어 폴더처럼 관리,
// 특정 데모일에 보여 주기 쉽게. 한 기기에서 만들면 다른 기기에도」.
// 묶음 = 이름 + 운영 모드 id 목록(src/lib/booth/modes.ts). 모든 부스가 함께 쓰는 서버 파일 하나(folders-store.ts)에 저장하고,
// 관리자 창 「내 묶음」을 열 때마다 새로 받는다. 묶음에서 프로그램을 누르면 그 부스만 그 모드로 바뀐다(device-mode.ts).
// 이 파일은 서버 · 화면이 함께 싣는다(검사 규칙이 같아야 해서) — React 를 싣지 않는다.

import { BOOTH_MODE_IDS } from './modes'

export interface BoothFolder {
  id: string
  name: string
  modes: string[]
  updatedAt: string
}

export interface BoothFolderList {
  folders: BoothFolder[]
  /** 저장할 때마다 바뀐다 — 두 기기가 동시에 고치면 늦게 온 쪽을 막는다 */
  version: string
}

export const FOLDER_LIMIT = 40
export const FOLDER_ITEM_LIMIT = 40
export const FOLDER_NAME_MAX = 30

/** 이름 · 목록을 다듬는다 — 없어진 모드는 뺀다(목록에서 사라진 프로그램이 남아 있으면 누를 수 없으니) */
export function cleanFolders(raw: unknown): BoothFolder[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: BoothFolder[] = []
  for (const item of raw.slice(0, FOLDER_LIMIT)) {
    if (!item || typeof item !== 'object') continue
    const f = item as Partial<BoothFolder>
    if (typeof f.id !== 'string' || !/^[a-z0-9-]{4,40}$/.test(f.id) || seen.has(f.id)) continue
    const name = typeof f.name === 'string' ? f.name.trim().slice(0, FOLDER_NAME_MAX) : ''
    if (!name) continue
    const modes = Array.isArray(f.modes)
      ? [...new Set(f.modes.filter((m): m is string => typeof m === 'string' && BOOTH_MODE_IDS.includes(m)))].slice(0, FOLDER_ITEM_LIMIT)
      : []
    seen.add(f.id)
    out.push({ id: f.id, name, modes, updatedAt: typeof f.updatedAt === 'string' ? f.updatedAt.slice(0, 40) : '' })
  }
  return out
}

/** 새 묶음 id — 시각 + 난수(서버 · 화면 어디서 만들어도 겹치지 않게) */
export function newFolderId(): string {
  return `f-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 새 묶음 기본 이름 — 터치 부스엔 자판이 없을 수 있어 이름을 안 써도 만들어지게(예: 12.09 데모) */
export function defaultFolderName(now = new Date()): string {
  const [m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit' }).format(now).split('-')
  return `${m}.${d} 데모`
}
