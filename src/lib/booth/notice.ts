'use client'

// 포토부스 운영 안내 화면 — 휴식 · 점검 · 식사 · 운영 종료(2026-12-09 사용자 지시 「휴게중 · 점검중 · 00분 후 재개(타이머)」).
// 관리자 창 「운영 안내」에서 띄우면 손님 화면을 통째로 가린다(BoothAdminLayer). 이 부스에만 저장한다(localStorage) —
// 행사장에서 부스마다 쉬는 때가 달라서. 키오스크 휴식 공지(src/lib/kiosk/break-notice.ts)와 같은 생각이지만,
// 부스는 「몇 분 후 재개」를 시각 대신 끝나는 순간(resumeAt)으로 들고 화면에 남은 시간을 센다. 다 세면 저절로 내릴 수 있다(autoResume).

import { useSyncExternalStore } from 'react'

export type BoothNoticeKind = 'break' | 'check' | 'meal' | 'closed' | 'custom'

export interface BoothNotice {
  active: boolean
  kind: BoothNoticeKind
  title: string
  message: string
  /** 다시 시작하는 순간(ms) — 없으면 시간을 보이지 않는다 */
  resumeAt: number | null
  /** 시간이 다 되면 안내를 저절로 내린다 */
  autoResume: boolean
}

export const BOOTH_NOTICE_PRESETS: Record<BoothNoticeKind, { label: string; title: string; message: string }> = {
  break: { label: '휴식 중', title: '잠시 쉬어 가요', message: '더 좋은 체험을 위해 잠깐 쉬고 있어요.\n조금 뒤에 다시 만나요.' },
  check: { label: '점검 중', title: '기기 점검 중이에요', message: '카메라와 프린터를 살펴보고 있어요.\n잠시만 기다려 주세요.' },
  meal: { label: '식사 시간', title: '식사 시간이에요', message: '운영 스태프가 식사 중이에요.\n조금 뒤에 다시 시작해요.' },
  closed: { label: '운영 종료', title: '오늘 운영을 마쳤어요', message: '함께해 주셔서 고마워요.\n다음에 또 만나요.' },
  custom: { label: '직접 쓰기', title: '잠시 멈춤', message: '' },
}

export const BOOTH_NOTICE_KINDS = Object.keys(BOOTH_NOTICE_PRESETS) as BoothNoticeKind[]

const OFF: BoothNotice = Object.freeze({ active: false, kind: 'break', title: BOOTH_NOTICE_PRESETS.break.title, message: BOOTH_NOTICE_PRESETS.break.message, resumeAt: null, autoResume: true })
const KEY = 'acscent-booth-notice-v1'
const listeners = new Set<() => void>()

function text(raw: unknown, max: number, fallback: string) {
  return typeof raw === 'string' ? raw.trim().slice(0, max) : fallback
}

export function normalizeBoothNotice(raw: unknown): BoothNotice {
  const v = raw && typeof raw === 'object' ? raw as Partial<BoothNotice> : {}
  const kind = BOOTH_NOTICE_KINDS.includes(v.kind as BoothNoticeKind) ? v.kind as BoothNoticeKind : 'break'
  const preset = BOOTH_NOTICE_PRESETS[kind]
  const resumeAt = typeof v.resumeAt === 'number' && Number.isFinite(v.resumeAt) && kind !== 'closed' ? v.resumeAt : null
  return {
    active: v.active === true,
    kind,
    title: text(v.title, 40, preset.title) || preset.title,
    message: text(v.message, 200, preset.message),
    resumeAt,
    autoResume: v.autoResume !== false,
  }
}

let cachedRaw: string | null | undefined
let cached: BoothNotice = OFF

export function readBoothNotice(): BoothNotice {
  if (typeof window === 'undefined') return OFF
  let raw: string | null
  try { raw = localStorage.getItem(KEY) } catch { return cached }
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  let parsed: unknown
  try { parsed = raw ? JSON.parse(raw) : undefined } catch { parsed = undefined }
  cached = Object.freeze(normalizeBoothNotice(parsed))
  return cached
}

/** 이 부스에 저장 — 실패하면 false(화면은 그대로) */
export function saveBoothNotice(value: BoothNotice): boolean {
  if (typeof window === 'undefined') return false
  const serialized = JSON.stringify(normalizeBoothNotice(value))
  try {
    localStorage.setItem(KEY, serialized)
    if (localStorage.getItem(KEY) !== serialized) return false
  } catch { return false }
  listeners.forEach((fn) => fn())
  return true
}

/** 안내 내리기(운영 재개) — 문구는 남겨 다음에 다시 띄울 때 쓴다 */
export function endBoothNotice(): boolean {
  const now = readBoothNotice()
  return now.active ? saveBoothNotice({ ...now, active: false }) : true
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useBoothNotice(): BoothNotice {
  return useSyncExternalStore(subscribe, readBoothNotice, () => OFF)
}

/** 남은 시간 글자 — 1시간 넘으면 「1시간 5분」, 아니면 「12:34」 */
export function remainText(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h}시간 ${m}분`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** 재개 시각(한국 시간 HH:MM) */
export function resumeClock(at: number): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(at))
}
