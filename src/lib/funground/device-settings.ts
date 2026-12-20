'use client'

// 별내 체험기 「촬영 · 인쇄 자동」 설정(2026-12-21 사용자 지시) — 이 기기에만(localStorage). 6종은 시작 화면 위 iframe(같은 사이트)이라 같은 값을 읽는다.
//   자동 촬영(정면을 보면 셋을 세고 찍기) 켜기 · 끄기 — 끄면 촬영하기 단추로만 찍는다
//   자동 인쇄 — 결과가 나오고 N초(기본 10초) 손대지 않으면 인쇄하기를 누른 것과 같이. 손님이 화면을 만지면 다시 N초
//   인쇄 뒤 처음으로 — 프린터로 보낸 뒤 FG_HOME_AFTER_PRINT_S 초 지나 시작 화면으로
// 관리자 창(FgAdminExtras 「촬영 · 인쇄 자동」)과 원격 관리 화면(/device-remote — lib/funground/device-beat 이 받아 여기 쓴다)이 바꾼다.
// 자동 인쇄 · 처음으로는 프린터가 있는 설치 기기(부스 앱)에서만 — 노트북 · 폰으로 여는 데모는 그대로(인쇄 미리보기 창이 저절로 뜨지 않게).

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { cleanFgSettings, FG_DEFAULT_SETTINGS, FG_HOME_AFTER_PRINT_S, type FgDeviceSettings } from './device-settings-core'

export const FG_SETTINGS_KEY = 'acscent-fg-device-settings-v1'
/** 이 창에서 바꿨을 때 — 시작 화면의 신호(device-beat)가 곧바로 알린다 */
export const FG_SETTINGS_EVENT = 'fg-settings-changed'

export * from './device-settings-core'

let cachedRaw: string | null | undefined
let cached: FgDeviceSettings = FG_DEFAULT_SETTINGS
const listeners = new Set<() => void>()

export function readFgSettings(): FgDeviceSettings {
  if (typeof window === 'undefined') return FG_DEFAULT_SETTINGS
  let raw: string | null
  try { raw = window.localStorage.getItem(FG_SETTINGS_KEY) } catch { return cached }
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  let parsed: unknown
  try { parsed = raw ? JSON.parse(raw) : undefined } catch { parsed = undefined }
  cached = Object.freeze(cleanFgSettings(parsed))
  return cached
}

/** 바꿔 저장 — 됐으면 true */
export function saveFgSettings(patch: Partial<FgDeviceSettings>): boolean {
  if (typeof window === 'undefined') return false
  const next = cleanFgSettings({ ...readFgSettings(), ...patch })
  try { window.localStorage.setItem(FG_SETTINGS_KEY, JSON.stringify(next)) } catch { return false }
  listeners.forEach((fn) => fn())
  window.dispatchEvent(new Event(FG_SETTINGS_EVENT))
  return true
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  // 다른 iframe(시작 화면 · 관리자 창)에서 바꾼 것
  const onStorage = (event: StorageEvent) => { if (event.key === FG_SETTINGS_KEY || event.key === null) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useFgSettings(): FgDeviceSettings {
  return useSyncExternalStore(subscribe, readFgSettings, () => FG_DEFAULT_SETTINGS)
}

/** 자동 인쇄 · 처음으로를 쓰는 기기인가 — 프린터가 있는 부스 앱 */
export const fgCanAutoPrint = () => typeof window !== 'undefined' && getBoothShell() !== null

/**
 * 결과 화면의 자동 인쇄 — ready 인 동안 settings.autoPrintSec 초를 세고 onPrint 를 한 번 부른다.
 * 손님이 화면을 만지면 처음부터 다시 센다(프레임 · 디자인을 고르는 중에 나가지 않게). paused(인쇄 · QR 창이 열림) 동안은 멈춘다.
 * resultKey 가 같은 결과는 한 번만 — 손님이 직접 인쇄하기를 눌렀으면 stop() 으로 끝낸다. 돌려주는 left 는 안내 줄(FgAutoPrintBar)용
 */
export function useFgAutoPrint({ ready, paused = false, resultKey, onPrint }: {
  ready: boolean
  paused?: boolean
  /** 결과마다 다른 값(그림 주소 등) */
  resultKey: string | null
  onPrint: () => void
}): { left: number | null; stop: () => void; now: () => void } {
  const settings = useFgSettings()
  const [device] = useState(fgCanAutoPrint)
  const [doneKey, setDoneKey] = useState<string | null>(null)
  const [left, setLeft] = useState<number | null>(null)
  const active = device && settings.autoPrint && ready && !!resultKey && doneKey !== resultKey
  const total = settings.autoPrintSec
  const printRef = useOnPrintRef(onPrint)

  useEffect(() => {
    if (!active || paused) return
    let until = Date.now() + total * 1000
    const tick = () => {
      // 길잡이 영상이 결과 장면으로 옮기는 중 · 결과 칸이 아직 안 떴으면 세지 않는다(결과를 보기도 전에 줄어들지 않게)
      if (sceneMoving()) { until = Date.now() + total * 1000; setLeft(null); return }
      const ms = until - Date.now()
      if (ms <= 0) {
        window.clearInterval(timer)
        setLeft(null)
        setDoneKey(resultKey)
        printRef.current()
        return
      }
      setLeft(Math.ceil(ms / 1000))
    }
    const timer = window.setInterval(tick, 250)
    const first = window.setTimeout(tick, 0)
    const touched = () => { until = Date.now() + total * 1000; tick() }
    window.addEventListener('pointerdown', touched, true)
    window.addEventListener('keydown', touched, true)
    return () => { window.clearInterval(timer); window.clearTimeout(first); setLeftLater(setLeft); window.removeEventListener('pointerdown', touched, true); window.removeEventListener('keydown', touched, true) }
  }, [active, paused, total, resultKey, printRef])

  return {
    left: active && !paused ? left : null,
    stop: () => setDoneKey(resultKey),
    now: () => { setDoneKey(resultKey); setLeft(null); printRef.current() },
  }
}

/** 영상판 장면이 옮겨 가는 중인가 — FgAutoShot onScreen 과 같은 표시(별내 FgVideo html[data-fgv-moving], 부스 영상판 .pg[data-video] 도착 전) */
function sceneMoving(): boolean {
  if (document.hidden || document.documentElement.hasAttribute('data-fgv-moving')) return true
  return !!document.querySelector('.pg[data-video]:not([data-arrived]), .pg[data-cheese]:not([data-arrived])')
}

/** 세기를 멈추면 남은 초를 지운다(다음에 다시 켜질 때 옛 숫자가 잠깐 보이지 않게) */
const setLeftLater = (set: (v: number | null) => void) => { void Promise.resolve().then(() => set(null)) }

function useOnPrintRef(onPrint: () => void) {
  const ref = useRef(onPrint)
  useEffect(() => { ref.current = onPrint })
  return ref
}

/**
 * 인쇄를 보낸 뒤 시작 화면으로 — sent 가 참이 되면 FG_HOME_AFTER_PRINT_S 초를 세고 home 을 부른다(설정 「인쇄 뒤 처음으로」가 켜진 설치 기기에서만).
 * 남은 초를 돌려준다(단추 · 안내 글에 보인다). cancel 로 멈춘다(손님이 「더 볼래요」)
 */
export function useFgHomeAfterPrint(sent: boolean, home: () => void): { left: number | null; cancel: () => void } {
  const settings = useFgSettings()
  const [device] = useState(fgCanAutoPrint)
  const [cancelled, setCancelled] = useState(false)
  const [left, setLeft] = useState<number | null>(null)
  const homeRef = useOnPrintRef(home)
  const active = device && settings.autoHome && sent && !cancelled
  useEffect(() => {
    if (!active) return
    const until = Date.now() + FG_HOME_AFTER_PRINT_S * 1000
    const tick = () => {
      const ms = until - Date.now()
      if (ms <= 0) { window.clearInterval(timer); setLeft(null); homeRef.current(); return }
      setLeft(Math.ceil(ms / 1000))
    }
    const timer = window.setInterval(tick, 250)
    const first = window.setTimeout(tick, 0)
    return () => { window.clearInterval(timer); window.clearTimeout(first); setLeftLater(setLeft) }
  }, [active, homeRef])
  return { left: active ? left : null, cancel: () => setCancelled(true) }
}
