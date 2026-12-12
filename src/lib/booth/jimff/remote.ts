// 「JIMFFLEX」 포토부스 — 리모컨 입력을 한 곳으로 모은다(2026-12-12 초안).
//
// 손님 · 직원이 무선 리모컨 버튼을 한 번 누르면 화면(JimffApp)이 onPress 하나만 받는다. 어떤 키가 리모컨인지는 여기서만 정한다:
//   · 기본 묶음 셋(운영자 설정에서 켜고 끔) — 스페이스바 / 발표용 클리커 / 블루투스 셔터 리모컨
//   · 「키 배우기」로 저장한 키(운영자 화면 [키 배우기] → 리모컨을 한 번 누르면 그 키가 저장된다)
//   · 키보드가 아닌 리모컨(시리얼 · HID · 웹소켓 다리 등)은 pressRemote('이름') 을 부르면 같은 길로 들어온다
// 손이 떨려 두 번 눌리는 것은 0.8초 안이면 무시한다(DOUBLE_PRESS_MS). 꾹 누르고 있을 때 반복되는 keydown 도 무시한다.

import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { JimffRemoteSettings } from './settings'

export const DOUBLE_PRESS_MS = 800

export type RemotePreset = 'space' | 'clicker' | 'shutter'

/** 흔한 무선 리모컨이 보내는 키(KeyboardEvent.code 기준, 볼륨 키는 브라우저마다 이름이 달라 둘 다) */
export const REMOTE_PRESETS: Record<RemotePreset, { label: string; keys: string[]; note: string }> = {
  space: { label: '스페이스바', keys: ['Space'], note: '컴퓨터 키보드 · 지금 리모컨 대신' },
  clicker: { label: '발표용 클리커', keys: ['PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft', 'KeyB', 'Period'], note: 'PageDown · PageUp · →/← · B · .' },
  shutter: { label: '블루투스 셔터 리모컨', keys: ['AudioVolumeUp', 'VolumeUp', 'Enter', 'NumpadEnter'], note: '볼륨 업 · Enter' },
}

export interface KeyLike { code?: string; key?: string }

/** 키 하나의 이름 — 자판 배열과 무관한 code 가 있으면 code, 없으면 key(볼륨 키 등) */
export function keyIdOf(e: KeyLike): string {
  return e.code || e.key || ''
}

/** 지금 설정에서 리모컨으로 받는 키 목록 */
export function remoteKeySet(remote: JimffRemoteSettings): Set<string> {
  const keys = new Set<string>(remote.learned)
  ;(Object.keys(REMOTE_PRESETS) as RemotePreset[]).forEach((p) => { if (remote[p]) REMOTE_PRESETS[p].keys.forEach((k) => keys.add(k)) })
  return keys
}

/** 이 키가 리모컨인가 — code · key 둘 중 하나라도 목록에 있으면 */
export function matchesRemote(e: KeyLike, remote: JimffRemoteSettings): boolean {
  const keys = remoteKeySet(remote)
  return Boolean((e.code && keys.has(e.code)) || (e.key && keys.has(e.key)))
}

const LABELS: Record<string, string> = {
  Space: 'SPACE', ' ': 'SPACE', Period: '.', KeyB: 'B', ArrowRight: '→', ArrowLeft: '←', ArrowUp: '↑', ArrowDown: '↓',
  AudioVolumeUp: '볼륨 업', VolumeUp: '볼륨 업', AudioVolumeDown: '볼륨 다운', VolumeDown: '볼륨 다운', NumpadEnter: 'Enter', Escape: 'Esc',
}

/** 화면에 보일 키 이름 — 'KeyB' → 'B', 'Digit5' → '5', 'Space' → 'SPACE' */
export function keyLabel(id: string): string {
  if (LABELS[id]) return LABELS[id]
  if (/^Key[A-Z]$/.test(id)) return id.slice(3)
  if (/^Digit\d$/.test(id)) return id.slice(5)
  if (/^Numpad\d$/.test(id)) return `숫자판 ${id.slice(6)}`
  return id
}

/** 대기 화면 · 촬영 화면 아래에 보일 대표 키 — 스페이스바가 켜져 있으면 SPACE, 아니면 배운 키 · 켜 둔 묶음의 첫 키 */
export function primaryKeyLabel(remote: JimffRemoteSettings): string {
  if (remote.space) return 'SPACE'
  if (remote.learned[0]) return keyLabel(remote.learned[0])
  if (remote.clicker) return 'PageDown'
  if (remote.shutter) return 'Enter'
  return '리모컨'
}

/** 0.8초 안의 두 번째 누름을 막는 문 — 눌림을 받아도 되면 true */
export function createPressGate(ms = DOUBLE_PRESS_MS) {
  let last = -Infinity
  return (now: number) => {
    if (now - last < ms) return false
    last = now
    return true
  }
}

// ───────────── 실행 중 상태(이 화면 하나) ─────────────

type Listener = (source: string) => void
const listeners = new Set<Listener>()
const statusListeners = new Set<() => void>()
const gate = createPressGate()
let learner: ((id: string | null) => void) | null = null
let last: { at: number; key: string } | null = null

function setLast(key: string) {
  last = { at: Date.now(), key }
  statusListeners.forEach((fn) => fn())
}

/** 리모컨 한 번 — 키보드가 아닌 입력(시리얼 · HID 다리 등)도 이걸 부르면 된다. 0.8초 문을 지났으면 true */
export function pressRemote(source: string): boolean {
  setLast(source)
  if (!gate(performance.now())) return false
  listeners.forEach((fn) => fn(source))
  return true
}

/** 「키 배우기」 — 다음에 누르는 키 하나를 돌려준다(Esc · 취소면 null). 배우는 동안은 화면으로 넘기지 않는다 */
export function learnRemoteKey(): { promise: Promise<string | null>; cancel: () => void } {
  learner?.(null)
  let done: (id: string | null) => void = () => {}
  const promise = new Promise<string | null>((resolve) => { done = resolve })
  const finish = (id: string | null) => { if (learner === finish) learner = null; done(id) }
  learner = finish
  return { promise, cancel: () => finish(null) }
}

/** 마지막으로 받은 리모컨 입력(운영자 화면의 「리모컨」 상태) */
export function useRemoteLast(): { at: number; key: string } | null {
  return useSyncExternalStore(
    (fn) => { statusListeners.add(fn); return () => { statusListeners.delete(fn) } },
    () => last,
    () => null,
  )
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn'])

function typingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || typeof el.closest !== 'function') return false
  return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'))
}

/**
 * 리모컨 입력 훅 — 화면은 이것 하나만 쓴다. enabled 가 false 면(운영자 화면이 떠 있을 때 등) 흐름으로 넘기지 않는다.
 * 키 배우기는 enabled 와 상관없이 다음 키를 가져간다.
 */
export function useRemoteInput({ remote, enabled, onPress }: { remote: JimffRemoteSettings; enabled: boolean; onPress: (source: string) => void }) {
  const ref = useRef({ remote, enabled, onPress })
  useEffect(() => { ref.current = { remote, enabled, onPress } })

  useEffect(() => {
    const listener: Listener = (source) => { if (ref.current.enabled) ref.current.onPress(source) }
    listeners.add(listener)
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || MODIFIER_KEYS.has(e.key)) return
      if (learner) {
        e.preventDefault(); e.stopPropagation()
        if (e.repeat) return
        learner(e.key === 'Escape' ? null : keyIdOf(e))
        return
      }
      // 단축키(Ctrl · Cmd · Alt 조합)와 운영자 화면의 글자 입력은 리모컨이 아니다
      if (e.ctrlKey || e.metaKey || e.altKey || typingTarget(e.target)) return
      if (!matchesRemote(e, ref.current.remote)) return
      // 스페이스 · Enter 가 화면의 단추를 누르거나 쪽을 넘기지 않게
      e.preventDefault()
      if (e.repeat) return
      if (!ref.current.enabled) { setLast(keyIdOf(e)); return }
      pressRemote(keyIdOf(e))
    }
    window.addEventListener('keydown', onKey, true)
    return () => { listeners.delete(listener); window.removeEventListener('keydown', onKey, true) }
  }, [])
}
