'use client'

// 펀그라운드 별내 6종 소리(2026-12-22 사용자 지시: 「모든 프로그램에 사운드, 영상과 입 모양 싱크는 안 맞춰도 됨」) — 세 겹.
//   ① 배경음악: 프로그램마다 한 곡(VideoPlan.bgm → stage-bgm.ts). 손님이 있을 때만 — 마지막 터치 · 단계 바뀜에서 FG_ACTIVE_MS 안이거나,
//      시작 화면에서 눌러 열었을 때(from=start). 아무도 없으면 1.5초에 걸쳐 끈다(상설 매장 — 하루 종일 같은 곡이 돌지 않게).
//   ② 길잡이 목소리: 화면 대사판 글을 그대로 읽은 녹음(public/assets/funground-video/<프로그램>/voice/<열쇠>.m4a). 장면에 도착해 대사판이 뜰 때 한 번,
//      말하는 동안 배경음악을 작게. 한 손님에게 같은 말은 한 번(처음 장면으로 돌아오면 새 손님). 원본 · 도구 design-review/funground-video/tools/voice.mjs
//   ③ 효과음: 파일 없이 Web Audio 로 그 자리에서 — 단추(tap) · 셋둘하나(tick) · 찰칵(shutter) · 결과 나옴(done). 6종이 같은 소리.
// 소리 크기는 기기 설정(device-audio — 시작 화면 앱 안에서만 건다)이 모든 소리에 곱한다. 끄기: 주소 &sound=0(셋 다) · &bgm=0(음악만).

import { useEffect, useRef, useState } from 'react'
import { keptUrl } from '@/app/booth/programs/kept-files'
import { duckStageBgm, setStageBgmLevel } from '@/app/booth/programs/stage-bgm'
import { readFgSettings, useFgSettings } from '@/lib/funground/device-settings'

/** 손님이 있다고 보는 시간 — 마지막 터치 · 단계 바뀜 뒤 */
export const FG_ACTIVE_MS = 120_000

const soundOff = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('sound') === '0'

// ── 손님이 있나 ─────────────────────────────────────────────
let lastTouch = 0
let listening = false
const subs = new Set<() => void>()
function touched() {
  lastTouch = Date.now()
  subs.forEach((f) => f())
}
function listen() {
  if (listening || typeof window === 'undefined') return
  listening = true
  // 시작 화면에서 눌러 열었다 — 열린 때를 첫 터치로
  if (new URLSearchParams(window.location.search).get('from') === 'start') lastTouch = Date.now()
  window.addEventListener('pointerdown', touched, { capture: true, passive: true })
  window.addEventListener('keydown', touched, { capture: true })
}

/** 손님이 있나 — 터치 · 키 · bump(단계 바뀜)에서 FG_ACTIVE_MS 동안 true */
export function useFgActive(bump: unknown): boolean {
  const [active, setActive] = useState(false)
  const seen = useRef<{ v: unknown } | null>(null)
  useEffect(() => {
    listen()
    // 처음 연 때는 손님으로 치지 않는다(빈 방) — 값이 실제로 바뀐 때만
    if (seen.current && !Object.is(seen.current.v, bump)) lastTouch = Date.now()
    seen.current = { v: bump }
    let t = 0
    const check = () => {
      const left = lastTouch + FG_ACTIVE_MS - Date.now()
      setActive(left > 0)
      window.clearTimeout(t)
      if (left > 0) t = window.setTimeout(check, left + 50)
    }
    check()
    subs.add(check)
    return () => { subs.delete(check); window.clearTimeout(t) }
  }, [bump])
  return active
}

// ── 길잡이 목소리 ───────────────────────────────────────────
let voice: HTMLAudioElement | null = null
/** 지금 말하는 열쇠(프로그램/열쇠) */
let speaking: string | null = null
/** 지금 화면의 길잡이(소리를 켠 프로그램) — 장면 밖 한마디(fgSay)를 누구 목소리로 할지 */
let voiceProgram: string | null = null
let lastSayAt = 0

/** 장면과 상관없는 공통 한마디 — 프로그램마다 그 길잡이 목소리로 녹음(tools/voice.mjs COMMON 이 글의 기준) */
export const FG_COMMON_SAY = ['printing', 'photo-ok', 'auto-shot'] as const
export type FgCommonSay = (typeof FG_COMMON_SAY)[number]

/** 지금 말이 끝나면 할 말(fgSay after) */
let queued: { program: string; key: string } | null = null
/** 이 손님에게 이미 한 공통 한마디(fgSay once) — 첫 장면으로 돌아오면 비운다(resetFgCustomer) */
const customerSaid = new Set<string>()
/** 장면 대사를 이 손님에게 몇 번 했나(useFgVoice again 이 수일 때 — CHEESE! 같은 말 반복 막기) */
const customerTimes = new Map<string, number>()
export function resetFgCustomer() { customerSaid.clear(); customerTimes.clear(); queued = null }

export function stopFgVoice() {
  if (voice) { voice.onended = null; voice.onerror = null; voice.pause() }
  speaking = null
  queued = null
  duckStageBgm('fg-voice', false)
}
const stopVoice = stopFgVoice

/** 녹음 파일 주소 — program 이 '/' 로 시작하면 그 폴더 아래 voice/(부스 TONE! · SKIN! · IDOL! 영상판, booth-voice.ts), 아니면 별내 funground-video/<프로그램> */
const voiceSrc = (program: string, key: string) => keptUrl(`${program.startsWith('/') ? program : `/assets/funground-video/${program}`}/voice/${key}.m4a`)

/** 녹음 하나를 지금 — 말하던 것은 끊는다 */
function playVoice(program: string, key: string) {
  const id = `${program}/${key}`
  stopVoice()
  // 관리자 창 「목소리 크기」(이 기기 설정 — 기기 「소리 크기」가 그 위에 또 곱한다). 끔이면 틀지 않는다(음악도 작아지지 않게)
  const level = readFgSettings().voiceLevel
  if (level <= 0) return
  const a = (voice ??= new Audio())
  a.preload = 'auto'
  a.src = voiceSrc(program, key)
  speaking = id
  const done = () => {
    if (speaking !== id) return
    const next = queued
    stopVoice()
    if (next) playVoice(next.program, next.key)
  }
  a.onended = done
  a.onerror = done
  a.volume = level
  duckStageBgm('fg-voice', true)
  a.play().catch(done)
}

/** 관리자 창 「배경음악 크기」를 이 화면의 배경음악에(시작 화면 · 6종 화면 각각 — iframe 마다 음악이 따로 돈다) */
export function useFgBgmLevel(on: boolean) {
  const { bgmLevel } = useFgSettings()
  useEffect(() => { if (on) setStageBgmLevel(bgmLevel) }, [on, bgmLevel])
}

/** 이 화면의 길잡이를 알린다(FgVideo — 소리를 켠 프로그램만) */
export function setFgVoiceProgram(program: string | null) { voiceProgram = program }

/**
 * 공통 한마디 — 지금 길잡이 목소리로(인쇄하기를 누르면 「사진을 인쇄 중이에요…」 등). 소리를 켠 프로그램이 아니면 조용히.
 * once: 한 손님에게 한 번만 · after: 말하는 중이면 끊지 않고 끝난 뒤에
 */
export function fgSay(key: FgCommonSay, opts: { once?: boolean; after?: boolean } = {}) {
  if (!voiceProgram || soundOff() || typeof Audio === 'undefined') return
  if (opts.once) {
    if (customerSaid.has(key)) return
    customerSaid.add(key)
  }
  if (opts.after && speaking) { queued = { program: voiceProgram, key }; return }
  // 같은 말을 막 시작했으면 그대로(개발 모드에서 효과가 두 번 도는 것 · 연타)
  if (speaking === `${voiceProgram}/${key}` && Date.now() - lastSayAt < 800) return
  lastSayAt = Date.now()
  playVoice(voiceProgram, key)
}

/**
 * 길잡이 목소리 — say 가 바뀔 때마다(도착해 대사판이 뜰 때) 그 녹음을 한 번. null 이면 조용히.
 * 같은 손님에게 같은 말은 한 번 — reset 이 true 가 되면(처음 장면) 들은 말을 잊는다.
 */
export function useFgVoice(program: string, say: string | null, active: boolean, reset: boolean, again: boolean | number = false) {
  const said = useRef(new Set<string>())
  useEffect(() => { if (reset) { said.current.clear(); resetFgCustomer() } }, [reset])
  useEffect(() => {
    if (!say || !active || soundOff() || typeof Audio === 'undefined') return
    const id = `${program}/${say}`
    if ((!again && said.current.has(say)) || speaking === id) return
    // again 이 수면 — 같은 말은 한 손님에게 그 횟수까지만(자막이 다시 떠도, 2026-12-23 「사진 진짜 잘 나왔어요」가 너무 자주 나옴)
    if (typeof again === 'number') {
      const times = customerTimes.get(id) ?? 0
      if (times >= again) return
      customerTimes.set(id, times + 1)
    }
    said.current.add(say)
    playVoice(program, say)
  }, [program, say, active, again])
  // 손님이 떠나면(활동 끝) 말을 멈춘다
  useEffect(() => { if (!active) stopVoice() }, [active])
  useEffect(() => () => stopVoice(), [])
}

/** 영상이 지금 장면에 도착했나 — 부스 영상판(.pg[data-arrived], CHEESE! 등). 패널이 떠오른 뒤에 말하게 */
export function useStageArrived(on: boolean): boolean {
  const [arrived, setArrived] = useState(false)
  useEffect(() => {
    if (!on) return
    const check = () => setArrived(Boolean(document.querySelector('.pg[data-arrived]')))
    check()
    const t = window.setInterval(check, 200)
    return () => window.clearInterval(t)
  }, [on])
  return on && arrived
}

/** 첫 손님이 기다리지 않게 목소리 녹음을 미리 받아 둔다 */
export function preloadFgVoice(program: string, keys: string[]) {
  if (soundOff()) return
  for (const k of keys) void fetch(voiceSrc(program, k), { priority: 'low' }).catch(() => undefined)
}

// ── 효과음 ─────────────────────────────────────────────────
let ac: AudioContext | null = null
let out: GainNode | null = null
function sfxCtx(): AudioContext | null {
  if (soundOff() || typeof window === 'undefined') return null
  if (!ac) {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return null
      ac = new Ctx()
      out = ac.createGain()
      out.gain.value = 0.5
      out.connect(ac.destination)
    } catch { ac = null; return null }
  }
  if (ac.state === 'suspended') void ac.resume()
  return ac
}

/** 높이 f(Hz)의 짧은 소리 하나 — at 초 뒤, len 초 동안 */
function tone(c: AudioContext, f: number, at: number, len: number, gain: number, type: OscillatorType = 'sine', bend = 1) {
  const t = c.currentTime + at
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * bend, t + len)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(out!)
  o.start(t)
  o.stop(t + len + 0.02)
}

/** 잡음 한 줄기 — 찰칵 */
function noise(c: AudioContext, at: number, len: number, gain: number, freq: number, q = 1) {
  const t = c.currentTime + at
  const n = Math.max(1, Math.floor(c.sampleRate * len))
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 4
  const src = c.createBufferSource()
  src.buffer = buf
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = q
  const g = c.createGain()
  g.gain.value = gain
  src.connect(bp).connect(g).connect(out!)
  src.start(t)
}

export type FgSfx = 'tap' | 'tick' | 'shutter' | 'done'

/** 효과음 하나 — 소리 장치를 못 쓰면 조용히 넘어간다 */
export function fgSfx(kind: FgSfx) {
  const c = sfxCtx()
  if (!c || !out) return
  try {
    if (kind === 'tap') {
      // 말랑한 「뽁」 — 짧게 위로 휘는 사인
      tone(c, 620, 0, 0.09, 0.35, 'sine', 1.6)
    } else if (kind === 'tick') {
      // 셋둘하나 — 나무 블록처럼 짧고 또렷하게
      tone(c, 1320, 0, 0.07, 0.3, 'triangle')
      tone(c, 2640, 0, 0.03, 0.08, 'sine')
    } else if (kind === 'shutter') {
      // 찰-칵: 두 번 딸깍 + 짧은 쉭
      noise(c, 0, 0.035, 1.6, 3200, 1.2)
      noise(c, 0.07, 0.05, 1.2, 1800, 0.9)
      noise(c, 0.02, 0.16, 0.25, 6000, 0.6)
    } else if (kind === 'done') {
      // 결과 나옴 — 밝은 종소리 세 음(도 · 미 · 솔 위로)
      ;[1046.5, 1318.5, 1568].forEach((f, i) => { tone(c, f, i * 0.09, 0.9, 0.18, 'sine'); tone(c, f * 2, i * 0.09, 0.4, 0.04, 'sine') })
    }
  } catch { /* 소리 장치 오류 — 조용히 */ }
}

/** 단추 누름 소리 — 화면 안 단추(button · [role=button] · a)를 누르면 「뽁」. 꺼진 단추는 조용히 */
export function useFgTapSound(on: boolean) {
  useEffect(() => {
    if (!on) return
    const down = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('button, [role="button"], a[href]')
      if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return
      fgSfx('tap')
    }
    window.addEventListener('pointerdown', down, { capture: true, passive: true })
    return () => window.removeEventListener('pointerdown', down, { capture: true })
  }, [on])
}

/** 셋둘하나 소리 — 숫자가 1 이상으로 바뀔 때마다 똑, 0 이 되거나 1 에서 바로 끝나면(찍힘) 찰칵 */
export function useFgCountSound(count: number | null) {
  const prev = useRef<number | null>(null)
  useEffect(() => {
    const p = prev.current
    prev.current = count
    if (count === p) return
    if (count !== null && count >= 1) fgSfx('tick')
    else if (count === 0 || (count === null && p === 1)) fgSfx('shutter')
  }, [count])
}
