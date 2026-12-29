'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import catalog from './catalog.json'
import { DEFAULT_DEVICE_SETTINGS, isFontId, isScreenUi, neutralBackground, resolveSelected, type BackgroundSnapshot, type DeviceSettings, type ScreenBackground, type ScreenTarget } from './types'
import { validateBackground } from './validation'
import { kstToday, type LiveEventOverride } from '@/lib/screen-events/types'
import { findKioskMode } from '@/lib/kiosk/modes'
import { useDeviceKioskMode, writeDeviceKioskMode } from '@/lib/kiosk/device-mode'
import { findBoothMode } from '@/lib/booth/modes'
import { readDeviceBoothMode, subscribeDeviceBoothMode } from '@/lib/booth/device-mode'
import { lockedDeviceKey } from '@/lib/booth/locked-app'
import { parsePassSettings } from '@/lib/booth/pass-policy'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { currentBoothModeId, useProgramLook, writeProgramLook } from '@/lib/booth/device-look'

const POLL_MS = 15000
function initialSnapshot(target: ScreenTarget): BackgroundSnapshot {
  const backgrounds = (catalog as ScreenBackground[]).filter(item => item.target === target)
  return { backgrounds, selected: resolveSelected(backgrounds, {}), settings: { booth: DEFAULT_DEVICE_SETTINGS, kiosk: DEFAULT_DEVICE_SETTINGS } }
}
/** 예전 서버·캐시에는 settings 가 없다 — 없거나 이상하면 기본값(레트로·기본 글꼴) */
function parseSettings(value: unknown): DeviceSettings {
  const raw = (value ?? {}) as Partial<DeviceSettings>
  return {
    ui: isScreenUi(raw.ui) ? raw.ui : DEFAULT_DEVICE_SETTINGS.ui, font: isFontId(raw.font) ? raw.font : null, ...(isFontId(raw.mode) ? { mode: raw.mode } : {}),
    ...(raw.hanjaFont === 'kaishu' || raw.hanjaFont === 'gothic' ? { hanjaFont: raw.hanjaFont } : {}),
    ...(raw.receiptStyle === 'sheet' || raw.receiptStyle === 'prescription' ? { receiptStyle: raw.receiptStyle } : {}),
    ...(parsePassSettings(raw.pass) ? { pass: parsePassSettings(raw.pass)! } : {}),
  }
}
function parseSnapshot(value: unknown, target: ScreenTarget): BackgroundSnapshot {
  const snapshot = value as BackgroundSnapshot
  if (!snapshot || !Array.isArray(snapshot.backgrounds) || !snapshot.backgrounds.every(validateBackground) || !snapshot.selected) throw new Error('배경 설정을 읽지 못했습니다.')
  const backgrounds = snapshot.backgrounds.filter(item => item.target === target && item.is_active)
  const settings = snapshot.settings as Partial<Record<ScreenTarget, unknown>> | undefined
  return { backgrounds, selected: resolveSelected(backgrounds, snapshot.selected), settings: { booth: parseSettings(settings?.booth), kiosk: parseSettings(settings?.kiosk) } }
}
/** 이벤트 기간 배경·글꼴(서버가 계산) — 이상하면 없는 것으로 */
function parseLive(value: unknown, target: ScreenTarget): LiveEventOverride | null {
  const live = value as LiveEventOverride | null
  if (!live || typeof live !== 'object' || !validateBackground(live.background) || live.background.target !== target) return null
  if (typeof live.ends_on !== 'string' || typeof live.title !== 'string') return null
  return { event_id: String(live.event_id), title: live.title, ends_on: live.ends_on, background: live.background, font: isFontId(live.font) ? live.font : null }
}
async function readResponse(response: Response) {
  const result = await response.json().catch(() => null)
  // status 를 같이 싣는다 — 관리자 창이 인증 만료(403)·없어진 배경(409)·입력 제한(429)을 문구가 아닌 값으로 가린다
  if (!response.ok) throw Object.assign(new Error(result?.error || '서버에 연결하지 못했습니다.'), { status: response.status })
  return result
}

export function useScreenBackgrounds(target: ScreenTarget) {
  const [snapshot, setSnapshot] = useState<BackgroundSnapshot>(() => initialSnapshot(target))
  const [loading, setLoading] = useState(true)
  /** 서버에서 한 번이라도 받았는가 — 화면 디자인 전환은 서버 값으로만 한다 */
  const [synced, setSynced] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sequence = useRef(0)
  const alive = useRef(false)
  const cacheKey = `acscent-shared-backgrounds-v1-${target}`
  const liveKey = `acscent-screen-event-live-v1-${target}`
  const [live, setLive] = useState<LiveEventOverride | null>(null)

  const refresh = useCallback(async () => {
    const current = ++sequence.current
    try {
      const response = await fetch(`/api/screen-backgrounds?target=${target}`, { cache: 'no-store', signal: AbortSignal.timeout(12000) })
      const raw = await readResponse(response)
      const next = parseSnapshot(raw, target)
      const nextLive = parseLive(raw?.live, target)
      if (!alive.current || current !== sequence.current) return
      setSnapshot(next)
      setLive(nextLive)
      try { localStorage.setItem(liveKey, JSON.stringify(nextLive)) } catch { /* optional */ }
      setSynced(true)
      setError(null)
      try { localStorage.setItem(cacheKey, JSON.stringify(next)) } catch { /* offline cache is optional */ }
    } catch (cause) {
      if (alive.current && current === sequence.current) setError(cause instanceof Error ? cause.message : '배경을 새로고침하지 못했습니다.')
      // Keep last successful snapshot. Never restore deleted bundled presets on network error.
    } finally {
      if (alive.current && current === sequence.current) setLoading(false)
    }
  }, [target, cacheKey, liveKey])

  useEffect(() => {
    alive.current = true
    try {
      const cached = localStorage.getItem(cacheKey)
      if (cached) setSnapshot(parseSnapshot(JSON.parse(cached), target))
      // 인터넷이 끊긴 채 켜져도 이벤트 기간이면 이벤트 화면으로(끝난 이벤트는 아래에서 날짜로 거른다)
      const cachedLive = localStorage.getItem(liveKey)
      if (cachedLive) setLive(parseLive(JSON.parse(cachedLive), target))
    } catch { /* invalid caches are replaced by the server snapshot */ }
    void refresh()
    const interval = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, POLL_MS)
    const onFocus = () => { if (document.visibilityState === 'visible') void refresh() }
    window.addEventListener('focus', onFocus)
    window.addEventListener('online', onFocus)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      alive.current = false
      // Invalidate the latest request, not the generation captured when this effect mounted.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      sequence.current++
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('online', onFocus)
      document.removeEventListener('visibilitychange', onFocus)
    }
  }, [cacheKey, liveKey, target, refresh])

  const unlock = useCallback(async (pin: string) => {
    const response = await fetch('/api/screen-backgrounds/unlock', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin, device: lockedDeviceKey() ?? undefined }),
      signal: AbortSignal.timeout(12000),
    })
    if (response.status === 401) return false
    await readResponse(response)
    // 윈도우 앱이 기억해 두면 인터넷이 끊겨도 이 비밀번호로 앱을 종료할 수 있다
    void getBoothShell()?.rememberPin?.(pin).catch(() => undefined)
    await refresh()
    return true
  }, [refresh])

  const selectBackground = useCallback(async (id: string) => {
    // 포토부스 배경은 이 기기 · 지금 모드에만(2026-12-09, src/lib/booth/device-look.ts) — 추천 글꼴이 있으면 글꼴도 함께
    if (target === 'booth') {
      const background = snapshot.backgrounds.find(item => item.id === id)
      if (!background) throw Object.assign(new Error('선택할 수 없는 배경입니다. 목록을 새로고침해주세요.'), { status: 409 })
      writeProgramLook(currentBoothModeId(snapshot.settings.booth.mode), { background: id, ...(isFontId(background.font) ? { font: background.font } : {}) })
      return
    }
    sequence.current++ // Discard a GET started before this write.
    try {
      await readResponse(await fetch('/api/screen-backgrounds', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, id }),
        signal: AbortSignal.timeout(12000),
      }))
      // Read the same authoritative view used by the admin page (also resolves deletions).
      await refresh()
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : '배경을 저장하지 못했습니다.')
      throw cause
    }
  }, [target, refresh, snapshot.backgrounds, snapshot.settings.booth.mode])

  const saveSettings = useCallback(async (patch: Partial<DeviceSettings>) => {
    // 포토부스 화면 디자인 · 글꼴은 이 기기 · 지금 모드에만(device-look.ts). 그 밖(운영 모드 등)은 예전처럼 서버
    if (target === 'booth' && Object.keys(patch).every(key => key === 'ui' || key === 'font')) {
      writeProgramLook(currentBoothModeId(snapshot.settings.booth.mode), { ...(patch.ui ? { ui: patch.ui } : {}), ...(Object.hasOwn(patch, 'font') ? { font: patch.font ?? null } : {}) })
      return
    }
    sequence.current++
    try {
      await readResponse(await fetch('/api/screen-backgrounds', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, ...patch }),
        signal: AbortSignal.timeout(12000),
      }))
      await refresh()
    } catch (cause) {
      if (alive.current) setError(cause instanceof Error ? cause.message : '화면 설정을 저장하지 못했습니다.')
      throw cause
    }
  }, [target, refresh, snapshot.settings.booth.mode])

  const serverSettings = snapshot.settings[target]
  // 키오스크 체험 모드·포토부스 '이 부스만' 운영 모드는 고른 그 기기에만 저장된다(kiosk/device-mode.ts · booth/device-mode.ts)
  // — 있으면 모든 기기가 함께 쓰는 운영 모드(서버 값)보다 먼저다
  const storedKioskMode = useDeviceKioskMode()
  const storedBoothMode = useSyncExternalStore(subscribeDeviceBoothMode, readDeviceBoothMode, () => null)
  const deviceMode = target === 'kiosk' ? storedKioskMode : storedBoothMode
  // 포토부스는 지금 모드(기본 포토부스 · IDOL! 등)의 이 기기 설정이 먼저(device-look.ts) — 디자인 · 글꼴 · 배경. 없으면 서버 값
  const programLook = useProgramLook(target === 'booth' ? findBoothMode(deviceMode ?? serverSettings.mode).id : null)
  const boothLook = target === 'booth' ? programLook : null
  const lookBackground = boothLook?.background && snapshot.backgrounds.some(item => item.id === boothLook.background) ? boothLook.background : null
  const selectedId = lookBackground || snapshot.selected[target] || ''
  const sharedSettings = useMemo(() => (boothLook && (boothLook.ui || boothLook.font !== undefined)
    ? { ...serverSettings, ...(boothLook.ui ? { ui: boothLook.ui } : {}), ...(boothLook.font !== undefined ? { font: boothLook.font } : {}) }
    : serverSettings), [serverSettings, boothLook])
  const baseSettings = useMemo(() => (deviceMode ? { ...sharedSettings, mode: deviceMode } : sharedSettings), [sharedSettings, deviceMode])
  // 이벤트 기간이면 이벤트 배경·글꼴이 평소 선택보다 우선한다(docs/screen-events.md). 끝나면 저절로 평소 설정.
  // 매장 이벤트는 매장 운영 모드에서만 — 키오스크·포토부스가 외부 행사(K-WAVE 등) 모드면 와우 생카 배경·글꼴을 띄우지 않는다
  const kioskMode = target === 'kiosk' ? findKioskMode(baseSettings.mode) : null
  const storeEvents = kioskMode ? kioskMode.storeEvents : findBoothMode(baseSettings.mode).storeEvents
  const liveEvent = storeEvents && live && kstToday() <= live.ends_on ? live : null
  // 체험 모드의 전용 배경(K-WAVE)도 그 기기에서만 깐다 — 함께 쓰는 '평소 배경' 선택은 건드리지 않아, 매장 기본으로 돌아가면 원래 배경이 나온다
  const modeBackgroundId = deviceMode ? (kioskMode ? kioskMode.defaultBackground : findBoothMode(deviceMode).defaultBackground) : undefined
  const modeBackground = useMemo(() => (modeBackgroundId ? snapshot.backgrounds.find(item => item.id === modeBackgroundId) ?? null : null), [snapshot.backgrounds, modeBackgroundId])
  // 이 기기에서 그 모드에 고른 배경이 모드 전용 배경(K-WAVE 등)보다 먼저
  const selectedBackground = useMemo(() => (lookBackground ? snapshot.backgrounds.find(item => item.id === lookBackground) : null) || modeBackground || snapshot.backgrounds.find(item => item.id === selectedId) || neutralBackground(target), [snapshot.backgrounds, lookBackground, modeBackground, selectedId, target])
  const activeBackground = liveEvent?.background ?? selectedBackground
  const modeFont = modeBackground?.font
  const ownFont = !!boothLook && (boothLook.font !== undefined || !!lookBackground)
  const shownFont = liveEvent?.font ?? (!ownFont && isFontId(modeFont) ? modeFont : null)
  const settings = useMemo(() => (shownFont ? { ...baseSettings, font: shownFont } : baseSettings), [baseSettings, shownFont])
  // settings = 화면에 쓰는 값(이벤트·전용 배경 글꼴 우선), baseSettings = 저장된 기기 설정(관리자 창에서 고르는 값, 운영 모드는 이 기기의 체험 모드가 먼저)
  return {
    backgrounds: snapshot.backgrounds, activeBackground, selectedId, settings, baseSettings, liveEvent, synced, loading, error, refresh, selectBackground, saveSettings, unlock,
    /** 모든 기기가 함께 쓰는 운영 모드(서버 값) · 이 기기에만 켠 모드 · 키오스크 체험 모드를 바꾸는 함수(부스는 booth/device-mode.ts 의 writeDeviceBoothMode) · 기기 모드가 깐 전용 배경 */
    sharedMode: serverSettings.mode ?? null, deviceMode, setDeviceMode: writeDeviceKioskMode, modeBackground,
    /** 서버 기기 설정(이 기기 설정을 덮기 전) · 모든 부스가 함께 고른 배경 — 포토부스 관리자 「프로그램 설정」이 기본값으로 보인다 */
    snapshotSettings: serverSettings, sharedBackgroundId: snapshot.selected[target] || '',
  }
}
