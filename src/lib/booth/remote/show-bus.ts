'use client'

// 로봇 쇼 ↔ 원격 조종 사이의 다리 — 화면 조각(촬영 · 만드는 중 · 결과)이 「지금 할 수 있는 일」과 「지금 상태」를 여기에 걸어 두고,
//   부스 쪽 원격(RemoteBooth.tsx)이 노트북 단추를 그 일로 바꿔 부른다. 원격을 켜지 않으면 이 다리는 아무 일도 하지 않는다(설정이 모두 기본값).
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { ScreenSendState } from './screen-send'

/** 노트북에서 고르는 진행 방식. 기본값 = 원격이 없을 때의 부스 그대로 */
export interface ShowCtl {
  /** 얼굴 · 손이 좋으면 저절로 찍기 */
  autoShoot: boolean
  /** 풀이가 다 되면 저절로 결과로 */
  autoReveal: boolean
  /** 다 읽으면 저절로 인쇄 */
  autoPrint: boolean
  /** 손이 멈추면 저절로 대기화면 */
  autoStandby: boolean
  /** 부스 앞 사람의 터치 막기 */
  lock: boolean
  /** 화면 가리기 — 로봇 얼굴만 */
  cover: boolean
  mute: boolean
  voice: number
  bgm: number
  /** 화면에 띄운 글 */
  note: string
}
export const CTL_DEFAULT: ShowCtl = { autoShoot: true, autoReveal: true, autoPrint: true, autoStandby: true, lock: false, cover: false, mute: false, voice: 1, bgm: 1, note: '' }

/** 노트북에 보내는 부스 상태 */
export interface ShowState {
  step: 'lobby' | 'born' | 'capture' | 'making' | 'result'
  kind: 'face' | 'palm' | 'idol' | 'later' | null
  standby: boolean
  admin: boolean
  /** 이 단계에 들어온 때(부스 시계) · 지금(부스 시계) */
  since: number
  now: number
  voice: { key: string | null; text: string | null; talking: boolean; paused: boolean; blocked: boolean }
  capture: { camera: 'starting' | 'ready' | 'error'; error: string | null; source: string | null; face: string | null; good: boolean; count: number | null; checking: boolean; /** 세다가 멈췄다 */ halted?: boolean } | null
  making: { sec: number; error: string | null; waiting: boolean } | null
  result: { title: string; slides: string[]; shown: number; played: boolean; printing: string; printErr: string | null; again: boolean; /** 이 판에서 나간 장 수 */ prints: number } | null
  history: { id: number; kind: 'face' | 'palm' | 'idol' | 'later'; title: string; at: number }[]
  ctl: ShowCtl
  /** 노트북이 끊긴 동안 풀린 것 — 다시 켤지 노트북에서 고른다 */
  dropped: Partial<ShowCtl> | null
  /** 부스에 코드 창이 떠 있나 */
  panel: boolean
  /** 부스에서 일어난 일 — 노트북이 기록에 옮긴다 */
  events: ShowEvent[]
  /** born = 이 부스 화면을 연 때 */
  device: { born: number;  hidden: boolean; online: boolean; shell: boolean; version: string | null; w: number; h: number; desks: number }
  /** 실제 화면 영상 보내기(screen-send.ts) — 노트북 녹화용 */
  screen?: ScreenSendState
}

export interface ShowEvent { id: string; at: number; text: string; warn?: boolean }

/** 노트북이 조용해지고 이만큼 지나면 부스 앞을 막는 것(잠금 · 가림 · 음소거 · 글)을 푼다 */
const FREE_MS = 20_000
/** 신호를 기다리는 것(찍기 · 공개 · 인쇄 · 대기화면)은 더 오래 — 망이 잠깐 흔들린 사이 MC 말 도중에 결과가 공개되지 않게(검토 S5 의견) */
const CUE_MS = 75_000
/** 고른 진행 방식을 이어받는 시간 — 다음 날 붙은 노트북에 어제 것이 되살아나지 않게 */
const KEEP_MS = 3 * 3600_000
const SAVE_KEY = 'robot-show-remote-ctl'
const CUES = ['autoShoot', 'autoReveal', 'autoPrint', 'autoStandby'] as const
const BLOCKS = ['lock', 'cover', 'mute', 'note'] as const

/** raw = 노트북에서 고른 것, shown = 지금 부스에 먹히는 것 */
let raw: ShowCtl = CTL_DEFAULT
let shown: ShowCtl = CTL_DEFAULT
let dropped: Partial<ShowCtl> | null = null
/** 노트북이 붙어 있나 · 신호 기다림이 살아 있나(끊긴 뒤 75초까지) */
let alive = false, cues = false
let freeT = 0, cueT = 0, lastSeen = 0
const listeners = new Set<() => void>()
const watchers = new Set<() => void>()
const settle = () => {
  shown = cues ? raw : { ...raw, ...pick(CTL_DEFAULT, CUES) }
  listeners.forEach((f) => f())
}
const pick = <K extends keyof ShowCtl>(c: ShowCtl, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, c[k]])) as Pick<ShowCtl, K>
const save = (seen = Date.now()) => { try { window.sessionStorage.setItem(SAVE_KEY, JSON.stringify({ raw, dropped, seen })) } catch { /* 저장 못 하는 브라우저 */ } }

/** 끊긴 지 20초 — 앞을 막던 것을 풀고, 다시 붙어도 저절로 켜지지 않게 「풀린 것」에만 남긴다(검토 S5-03) */
const free = () => {
  const off = Object.fromEntries(BLOCKS.filter((k) => raw[k] !== CTL_DEFAULT[k]).map((k) => [k, raw[k]])) as Partial<ShowCtl>
  if (Object.keys(off).length) dropped = { ...dropped, ...off }
  raw = { ...raw, ...pick(CTL_DEFAULT, BLOCKS) }
  settle()
}
const freeCues = () => {
  if (cues && CUES.some((k) => !raw[k])) pushEvent('노트북이 75초 넘게 끊겨 부스가 저절로 진행하기 시작했어요', true)
  cues = false
  settle()
}
const leave = (seen: number) => {
  window.clearTimeout(freeT); window.clearTimeout(cueT)
  const past = Date.now() - seen
  freeT = window.setTimeout(free, Math.max(0, FREE_MS - past)); cueT = window.setTimeout(freeCues, Math.max(0, CUE_MS - past))
}
/** 원격을 켤 때 — 방금 새로고침한 부스면 고른 것을 이어받고, 노트북이 안 오면 위 시간대로 풀린다(검토 S5-04) */
export function startCtl() {
  try {
    const s = JSON.parse(window.sessionStorage.getItem(SAVE_KEY) ?? 'null') as { raw: ShowCtl; dropped: Partial<ShowCtl> | null; seen: number } | null
    if (s && Date.now() - s.seen < KEEP_MS) {
      const past = Date.now() - s.seen
      raw = { ...CTL_DEFAULT, ...s.raw }; dropped = s.dropped; lastSeen = s.seen; cues = past < CUE_MS
      if (past >= FREE_MS) free(); else settle()
      leave(s.seen)
    }
  } catch { /* 저장 못 하는 브라우저 */ }
}
/** 부스에서 원격을 껐다 — 바로 다 푼다 */
export function stopCtl() {
  window.clearTimeout(freeT); window.clearTimeout(cueT)
  alive = cues = false; raw = CTL_DEFAULT; dropped = null
  settle()
}
export const getCtl = () => shown
export const getDropped = () => dropped
export const setCtl = (patch: Partial<ShowCtl>) => {
  raw = { ...raw, ...patch }
  // 손으로 다시 켠 것은 「풀린 것」에서 뺀다
  if (dropped) { const left = Object.fromEntries(Object.entries(dropped).filter(([k]) => !(k in patch))); dropped = Object.keys(left).length ? left : null }
  save(); settle()
}
/** 풀린 것을 다시 켜거나(true) 그대로 둔다 */
export const restoreCtl = (again: boolean) => { const d = dropped; dropped = null; if (again && d) raw = { ...raw, ...d }; save(); settle() }
/** 노트북이 붙거나(on) 떠났다. seen = 마지막으로 본 때 */
export const setDeskAlive = (on: boolean, seen = Date.now()) => {
  if (on) {
    window.clearTimeout(freeT); window.clearTimeout(cueT)
    if (alive) return
    if (lastSeen && Date.now() - lastSeen > KEEP_MS) { raw = CTL_DEFAULT; dropped = null }
    alive = cues = true; save(); settle()
    return
  }
  if (!alive) return
  alive = false; lastSeen = seen; save(seen); leave(seen)
}
/** 붙어 있는 동안 「마지막으로 본 때」를 적어 둔다 */
export const beatCtl = () => { if (alive) save() }
export const subscribeCtl = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useShowCtl = () => useSyncExternalStore(subscribeCtl, getCtl, () => CTL_DEFAULT)

// ── 부스에서 일어난 일
const events: ShowEvent[] = []
export const readEvents = () => events
export function pushEvent(text: string, warn?: boolean) {
  events.push({ id: Math.random().toString(36).slice(2, 9), at: Date.now(), text, warn })
  if (events.length > 10) events.shift()
  watchers.forEach((f) => f())
}
/** 지난 결과의 작은 사진 — 상태와 따로 한 번씩만 보낸다 */
export const thumbs = new Map<number, string>()

// ── 할 수 있는 일
/** 못 하는 때면 까닭을 글로 돌려준다 */
export type ShowAction = (arg?: unknown) => string | void
const actions = new Map<string, { run: ShowAction }>()
export function runShowAction(name: string, arg?: unknown): { ok: boolean; note?: string } {
  const a = actions.get(name)
  if (!a) return { ok: false, note: '지금 화면에서는 할 수 없어요' }
  const note = a.run(arg)
  return typeof note === 'string' ? { ok: false, note } : { ok: true }
}
/** 이 조각이 떠 있는 동안만 걸린다. names 는 늘 같은 차례로 */
export function useShowActions(map: Record<string, ShowAction>) {
  const latest = useRef(map)
  useEffect(() => { latest.current = map })
  const names = Object.keys(map).join(' ')
  useEffect(() => {
    const mine = names.split(' ').map((n) => [n, { run: (arg?: unknown) => latest.current[n]?.(arg) }] as const)
    for (const [n, a] of mine) actions.set(n, a)
    return () => { for (const [n, a] of mine) if (actions.get(n) === a) actions.delete(n) }
  }, [names])
}

// ── 지금 상태
const report: Record<string, unknown> = {}
export const readReport = () => report as Partial<ShowState>
export const onReport = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }
/** 값이 바뀔 때마다 알린다. 조각이 사라지면 비운다 */
export function useShowReport<K extends keyof ShowState>(key: K, value: ShowState[K]) {
  const text = JSON.stringify(value)
  useEffect(() => { report[key] = JSON.parse(text); watchers.forEach((f) => f()) }, [key, text])
  useEffect(() => () => { report[key] = null; watchers.forEach((f) => f()) }, [key])
}
