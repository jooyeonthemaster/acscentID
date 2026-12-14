'use client'

// 로봇 쇼 ↔ 원격 조종 사이의 다리 — 화면 조각(촬영 · 만드는 중 · 결과)이 「지금 할 수 있는 일」과 「지금 상태」를 여기에 걸어 두고,
//   부스 쪽 원격(RemoteBooth.tsx)이 노트북 단추를 그 일로 바꿔 부른다. 원격을 켜지 않으면 이 다리는 아무 일도 하지 않는다(설정이 모두 기본값).
import { useEffect, useRef, useSyncExternalStore } from 'react'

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
  capture: { camera: 'starting' | 'ready' | 'error'; error: string | null; source: string | null; face: string | null; good: boolean; count: number | null; checking: boolean } | null
  making: { sec: number; error: string | null; waiting: boolean } | null
  result: { title: string; slides: string[]; shown: number; played: boolean; printing: string; printErr: string | null; again: boolean } | null
  history: { id: number; kind: 'face' | 'palm' | 'idol' | 'later'; title: string; at: number }[]
  ctl: ShowCtl
  device: { hidden: boolean; online: boolean; shell: boolean; version: string | null; w: number; h: number; desks: number }
}

let raw: ShowCtl = CTL_DEFAULT
let alive = false
let shown: ShowCtl = CTL_DEFAULT
const listeners = new Set<() => void>()
/** 노트북이 끊기면 기다림 · 잠금 · 가리기 · 음소거 · 글은 풀고(부스 혼자 돌아가게) 소리 크기만 둔다. 다시 붙으면 고른 대로 */
const settle = () => {
  shown = alive ? raw : { ...CTL_DEFAULT, voice: raw.voice, bgm: raw.bgm }
  listeners.forEach((f) => f())
}
export const getCtl = () => shown
export const setCtl = (patch: Partial<ShowCtl>) => { raw = { ...raw, ...patch }; settle() }
export const setDeskAlive = (on: boolean) => { if (on !== alive) { alive = on; settle() } }
export const resetCtl = () => { raw = CTL_DEFAULT; settle() }
export const subscribeCtl = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useShowCtl = () => useSyncExternalStore(subscribeCtl, getCtl, () => CTL_DEFAULT)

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
const watchers = new Set<() => void>()
export const readReport = () => report as Partial<ShowState>
export const onReport = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f) } }
/** 값이 바뀔 때마다 알린다. 조각이 사라지면 비운다 */
export function useShowReport<K extends keyof ShowState>(key: K, value: ShowState[K]) {
  const text = JSON.stringify(value)
  useEffect(() => { report[key] = JSON.parse(text); watchers.forEach((f) => f()) }, [key, text])
  useEffect(() => () => { report[key] = null; watchers.forEach((f) => f()) }, [key])
}
