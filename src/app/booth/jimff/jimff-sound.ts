'use client'

// 「JIMFFLEX」 안내 소리(2026-12-18 사용자 「안내 사운드도 넣어줘. 글만 읽고 하기에는 헷갈릴 것 같아」).
//   · 목소리 — 미리 만든 mp3(public/assets/booth-programs/jimff/voice, ElevenLabs Yooni · eleven_multilingual_v2, 받아쓰기로 발음 확인).
//     새 말을 틀면 앞 말은 멈춘다(한 화면에 한 목소리). 무대 TV 와 터치 화면은 같은 PC 의 다른 창이라 서로 겹치지 않게 차례를 나눠 말한다
//     (터치 = 고르기 · 무대로 올라가기, 무대 = 리모컨 누른 뒤부터).
//   · 효과음 — Web Audio 로 합성(파일 없음): 카운트다운 삑 · 마지막 삑 · 셔터 · 완성 차임 · 누름.
// 켜고 끄기 · 크기는 운영자 설정(sound · soundVol, src/lib/booth/jimff/settings.ts). 부스 앱은 자동 재생 제한이 꺼져 있다(main.js autoplay-policy).
// 브라우저에서는 첫 누름(리모컨 키 · 터치) 뒤에야 소리가 난다.

import { readJimffSettings } from '@/lib/booth/jimff/settings'

export type JimffVoice =
  | 't-go' | 't-wait' | 't-saju' | 't-face'
  | 's-press' | 's-pick-first' | 's-start' | 's-read-saju' | 's-read-face' | 's-next'
  | 'p-v' | 'p-heart' | 'p-cheek' | 'p-free'
  | 's-done' | 's-reading' | 's-again' | 's-result' | 's-result-read'
  // 2026-12-20 지금 흐름에 맞춘 말 — 다 찍으면 내려가기(인화 받는 곳에 따라 둘) · 부스에서 인화할 때 결과 · 첫 컷 포즈(「다음」이 아니라 「첫」)
  | 's-leave' | 's-leave-booth' | 's-result-booth' | 's-result-read-booth'
  | 'p1-v' | 'p1-heart' | 'p1-cheek' | 'p1-free' | 's-first'
  // 2026-12-20 레드카펫 + 사주 · 관상 — 인원 고르기 · 생년월일(사람마다)
  | 't-count' | 't-birth' | 't-birth-next'
  // 2026-12-22 번호를 못 받았을 때 「촬영 끝! 티켓 박스로 가서 사진을 찾아가 주세요」
  | 's-leave-ticket'
  // 2026-12-24 셔터 「컷마다 리모컨」 — 첫 컷은 누르면 숫자를 센다는 것까지, 다음 컷부터 짧게
  | 's-ready-first' | 's-ready'

const VOICE_DIR = '/assets/booth-programs/jimff/voice/'
/** 기본 포즈 이름 → 그 포즈를 부르는 목소리. 운영자가 바꾼 포즈는 「다음 포즈로 바꿔 주세요」 */
const POSE_VOICE: Record<string, JimffVoice> = { 브이: 'p-v', 손하트: 'p-heart', 볼하트: 'p-cheek', '자유 포즈': 'p-free' }
const FIRST_VOICE: Record<string, JimffVoice> = { 브이: 'p1-v', 손하트: 'p1-heart', 볼하트: 'p1-cheek', '자유 포즈': 'p1-free' }
/** first: 첫 컷 — 「첫 포즈는 브이!」(운영자가 바꾼 포즈면 「첫 포즈를 잡아 주세요!」) */
export const poseVoice = (pose: string, first = false): JimffVoice => (first ? FIRST_VOICE[pose.trim()] ?? 's-first' : POSE_VOICE[pose.trim()] ?? 's-next')

let player: HTMLAudioElement | null = null
let speakingUntil = 0
let ctx: AudioContext | null = null

const on = () => typeof window !== 'undefined' && readJimffSettings().sound
const level = () => readJimffSettings().soundVol / 100

/** 우리가 멈추는 목소리(끊김 되살리기에서 뺀다) */
const stopping = new WeakSet<HTMLAudioElement>()
/** 앞 말을 끊을 때 0.15초 동안 소리를 줄이고 멈춘다 — 문장 한가운데서 뚝 끊기지 않게(2026-12-22 점검) */
function fadeStop(a: HTMLAudioElement | null, ms = 150) {
  if (!a || a.paused || a.ended) return
  stopping.add(a)
  const from = a.volume, t0 = performance.now()
  const step = () => {
    const k = (performance.now() - t0) / ms
    if (k >= 1) { a.pause(); return }
    a.volume = Math.max(0, from * (1 - k))
    window.setTimeout(step, 16)
  }
  step()
}

/** 소리 장치를 깨워 둔다 — HDMI TV · 모니터 스피커는 조용하면 잠들어 다음 말의 첫 음절(0.1~0.3초)을 먹는다.
 *  들리지 않는 아주 작은 소리(약 -80dB)를 계속 흘린다(2026-12-22 점검: 목소리 대부분이 0초에 바로 말을 시작) */
let keepAlive = false
function keepAwake() {
  const c = audio()
  if (!c || keepAlive) return
  try {
    const osc = c.createOscillator(), g = c.createGain()
    osc.frequency.value = 40; g.gain.value = 0.0001
    osc.connect(g).connect(c.destination); osc.start()
    keepAlive = true
  } catch { /* */ }
}

/** 첫 누름에 소리 장치를 깨운다(브라우저 자동 재생 제한) — 화면이 한 번 부른다 */
export function wakeJimffSound() {
  if (typeof window === 'undefined') return () => undefined
  // 자동 재생이 되는 앱이면 바로, 아니면 첫 누름에
  keepAwake()
  const wake = () => { keepAwake(); if (ctx?.state === 'suspended') void ctx.resume() }
  window.addEventListener('pointerdown', wake, true)
  window.addEventListener('keydown', wake, true)
  return () => { window.removeEventListener('pointerdown', wake, true); window.removeEventListener('keydown', wake, true) }
}

/** 목소리 — 앞 말은 끊는다 */
export function say(id: JimffVoice) { play(`${VOICE_DIR}${id}.mp3`) }

/** 「촬영 끝! 티켓 박스로 가서 ○ 번으로 사진을 찾아가 주세요」 — 번호마다 한 문장(voice/leave/1~300.mp3, 같은 목소리 · 받아쓰기로 확인, 약 3.7초).
 *  2026-12-22 사용자 「무대 티비 쪽은 본인의 번호를 음성으로」 → 「촬영 끝나고 멘트가 너무 길다」(예전 7초 + 번호 2.5초) → 이 한 문장으로 */
export const LEAVE_NUMBER_MAX = 300
export function sayLeaveNumber(no: number): boolean {
  if (!Number.isInteger(no) || no < 1 || no > LEAVE_NUMBER_MAX) return false
  play(`${VOICE_DIR}leave/${no}.mp3`)
  return true
}

function play(src: string) {
  if (!on()) return
  try {
    fadeStop(player)
    const audio = new Audio(src)
    audio.volume = level()
    player = audio
    speakingUntil = performance.now() + 4000
    audio.addEventListener('loadedmetadata', () => { if (player === audio && Number.isFinite(audio.duration)) speakingUntil = performance.now() + audio.duration * 1000 })
    audio.addEventListener('ended', () => { if (player === audio) speakingUntil = 0 })
    // 우리가 멈추지 않았는데 멈췄다(브라우저 · 소리 장치 사정) — 그 자리부터 다시, 세 번까지(2026-12-22 점검: 「내려와 주세요」가 중간에 멈춤)
    let again = 0
    audio.addEventListener('pause', () => {
      if (player !== audio || audio.ended || stopping.has(audio) || again >= 3) return
      again += 1
      void audio.play().catch(() => undefined)
    })
    void audio.play().catch(() => { if (player === audio) speakingUntil = 0 })
  } catch { /* 소리 없음 */ }
}

/** 지금 말이 끝나면 이어서 — 단 deadline(performance.now 기준) 전에 끝날 만할 때만(첫 컷 포즈 이름이 시작 안내에 묻히던 것, 4차 점검 G-7) */
export function sayAfter(id: JimffVoice, deadline: number) {
  const mine = player
  const tryNow = () => {
    if (player !== mine && player !== null) return // 그 사이 다른 말이 나왔다
    if (performance.now() < speakingUntil) { window.setTimeout(tryNow, Math.max(50, speakingUntil - performance.now() + 80)); return }
    // 포즈 이름(약 1.6초)이 다음 말에 잘리지 않을 만큼 남았을 때만 — 아니면 건너뛴다(화면에 포즈가 나온다, 2026-12-22 점검)
    if (performance.now() + 1_800 < deadline) say(id)
  }
  window.setTimeout(tryNow, 300)
}

/** 차례로 이어 말하기 — 앞 말이 끝나면 다음(그 사이 다른 말이 나오면 멈춘다). 「촬영 시작 → 첫 포즈는 V → 준비되면 리모컨을」 */
export function saySeq(ids: JimffVoice[]) {
  if (!ids.length) return
  say(ids[0])
  const a = player
  if (!a || ids.length < 2) return
  a.addEventListener('ended', () => { window.setTimeout(() => { if (player === a) saySeq(ids.slice(1)) }, 120) })
}

export function hush() {
  fadeStop(player)
  player = null
  speakingUntil = 0
}

/** 지금 목소리가 나오는 중인가 — 카운트다운 삑이 말을 덮지 않게 */
export const speaking = () => performance.now() < speakingUntil

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch { return null }
}

function tone(c: AudioContext, freq: number, at: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(c.destination)
  o.start(at); o.stop(at + dur + 0.02)
}

export type JimffSfx = 'tick' | 'go' | 'shutter' | 'chime' | 'tap'

/** 효과음 */
export function sfx(kind: JimffSfx) {
  if (!on()) return
  const c = audio()
  if (!c) return
  const t = c.currentTime + 0.01, v = level()
  if (kind === 'tick') tone(c, 880, t, 0.12, 0.25 * v)
  else if (kind === 'go') tone(c, 1320, t, 0.22, 0.3 * v)
  else if (kind === 'tap') tone(c, 660, t, 0.06, 0.12 * v, 'triangle')
  else if (kind === 'chime') [784, 988, 1175, 1568].forEach((f, i) => tone(c, f, t + i * 0.11, 0.5, 0.18 * v, 'triangle'))
  else {
    // 셔터 — 짧은 잡음 두 번(찰-칵)
    const len = Math.round(c.sampleRate * 0.05)
    const buf = c.createBuffer(1, len, c.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2
    for (const [k, at] of [[0.9, t], [0.6, t + 0.09]] as const) {
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
      src.buffer = buf; f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.8; g.gain.value = 0.9 * k * v
      src.connect(f).connect(g).connect(c.destination)
      src.start(at)
    }
  }
}
