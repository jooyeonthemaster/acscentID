'use client'

// 부스 영상판 배경음악(2026-12-09 사용자 지시: 사주 · 관상 · 손금 영상판에 은은한 배경음악) — VideoPlan.bgm.
//   곡은 ElevenLabs Music 으로 프로그램마다 하나(원본 · 도구 design-review/nh-booth-bgm). 앞뒤 페이드를 잘라 내고 끝 4초를 처음과 겹쳐 섞은 반복 파일이라
//   Web Audio 로 이음매 없이 돈다(<audio loop> 는 돌 때 틈이 난다 — 하린 루트 harin-bgm.ts 와 같은 방식).
//   길잡이가 말하는 동안(talk 조각)은 작게(0.7초쯤에 걸쳐 내리고 끝나면 1.5초쯤에 걸쳐 올림), 대기화면(한복 로봇)이 덮으면 1.5초에 걸쳐 끄고 깨면 다시 켠다.
//   부스 앱은 소리 자동재생이 허용돼 켜자마자 나오고, 보통 브라우저(데모)는 손님의 첫 터치에서 소리 장치를 깨운다.
//   끄기: 주소에 &bgm=0(음악만) · &sound=0(소리 모두)

import { useEffect } from 'react'
import { keptUrl } from './kept-files'
import { markMusicContext } from '@/lib/booth/device-audio'

const BASE = 0.3
const DUCK = 0.1
const IN_S = 2.5
const OFF_S = 1.5
const RELEASE_MS = 300

/** 원격 조종(SBS 로봇 쇼)에서 고른 음악 크기 — 기본 1(그대로) */
let level = 1
let ducked = false
export function setStageBgmLevel(v: number) {
  if (v === level) return
  level = v
  if (!ac || !master) return
  const t = ac.currentTime
  master.gain.cancelScheduledValues(t)
  master.gain.setTargetAtTime((ducked ? DUCK : BASE) * level, t, 0.12)
}

let ac: AudioContext | null = null
let master: GainNode | null = null
const buffers = new Map<string, Promise<AudioBuffer | null>>()
let playing: { src: string; node: AudioBufferSourceNode; gain: GainNode } | null = null
/** 마지막으로 바란 곡 — 곡을 받는 사이 바뀌었으면 받은 곡을 틀지 않는다 */
let want: string | null = null

function ctx() {
  if (ac) return ac
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    ac = new Ctx()
    // 이 소리 장치는 배경음악만 — 「이 기기 설정」 배경음악 밀대를 따른다(device-audio.ts)
    markMusicContext(ac)
    master = ac.createGain()
    master.gain.value = BASE * level
    master.connect(ac.destination)
    // 자동재생이 막힌 브라우저 — 첫 터치 · 키에서 깨운다
    const wake = () => { void ac?.resume() }
    window.addEventListener('pointerdown', wake, { capture: true })
    window.addEventListener('keydown', wake, { capture: true })
  } catch { ac = null }
  return ac
}

function load(src: string) {
  const c = ctx()
  if (!c) return Promise.resolve(null)
  let p = buffers.get(src)
  if (!p) {
    p = fetch(keptUrl(src)).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).catch(() => { buffers.delete(src); return null }) // 못 받았으면 다음 손님 때 다시
    buffers.set(src, p)
  }
  return p
}

function fadeOut(p: NonNullable<typeof playing>, secs: number) {
  if (!ac) return
  const t = ac.currentTime
  p.gain.gain.cancelScheduledValues(t)
  p.gain.gain.setValueAtTime(p.gain.gain.value, t)
  p.gain.gain.linearRampToValueAtTime(0, t + secs)
  try { p.node.stop(t + secs + 0.05) } catch { /* 이미 멈춤 */ }
}

async function play(src: string | null) {
  want = src
  if (playing?.src === src) return
  if (playing) { fadeOut(playing, OFF_S); playing = null }
  if (!src) return
  const buf = await load(src)
  if (!buf || !ac || !master || playing || want !== src) return
  void ac.resume()
  const node = ac.createBufferSource()
  node.buffer = buf
  node.loop = true
  // AAC 앞뒤 여백(수십 ms)을 건너 돌게
  node.loopStart = Math.min(0.03, buf.duration / 4)
  node.loopEnd = buf.duration - 0.03
  const gain = ac.createGain()
  gain.gain.value = 0
  node.connect(gain).connect(master)
  const t = ac.currentTime
  node.start(t, node.loopStart)
  gain.gain.setValueAtTime(0, t)
  gain.gain.linearRampToValueAtTime(1, t + IN_S)
  playing = { src, node, gain }
}

/** 점검용 — 지금 소리 장치 상태 · 곡 · 크기 */
export function stageBgmState() {
  return { state: ac?.state ?? 'none', src: playing?.src ?? null, master: master ? Number(master.gain.value.toFixed(2)) : null, time: ac ? Number(ac.currentTime.toFixed(1)) : 0 }
}
if (typeof window !== 'undefined') (window as unknown as { __stageBgm?: typeof stageBgmState }).__stageBgm = stageBgmState

/** 음악을 작게 하는 까닭들(talk: 말하는 조각 · 별내 길잡이 목소리 등) — 하나라도 있으면 작게 */
const duckers = new Set<string>()
let releaseT = 0
function applyDuck() {
  const duck = duckers.size > 0
  const set = () => {
    ducked = duck
    if (!ac || !master) return
    const t = ac.currentTime
    master.gain.cancelScheduledValues(t)
    // 내릴 때도 대사가 들어오는 빠르기(0.7초)에 맞춰 천천히 — 음악이 뚝 꺼지지 않게
    master.gain.setTargetAtTime((duck ? DUCK : BASE) * level, t, duck ? 0.25 : 0.6)
  }
  window.clearTimeout(releaseT)
  // 대사가 끝나고 바로 다음 대사가 올 때 음악이 들쭉날쭉하지 않게, 다시 키우는 것은 조금 기다렸다가
  if (duck) set()
  else releaseT = window.setTimeout(set, RELEASE_MS)
}
/** 음악 작게 하기 — why 마다 켜고 끈다(별내 길잡이 목소리가 말하는 동안 등, 2026-12-22) */
export function duckStageBgm(why: string, on: boolean) {
  if (typeof window === 'undefined') return
  const had = duckers.has(why)
  if (on === had) return
  if (on) duckers.add(why)
  else duckers.delete(why)
  applyDuck()
}

/** 배경음악 — src 가 null 이면 끈다 · duck 이면(길잡이가 말하는 중) 작게 */
export function useStageBgm(src: string | null, duck: boolean) {
  useEffect(() => {
    // &bgm=0 음악만 · &sound=0 소리 모두(목소리 · 효과음과 같이 — 2026-12-23 어사이드 점검 B21)
    const q = new URLSearchParams(window.location.search)
    const off = q.get('bgm') === '0' || q.get('sound') === '0'
    void play(off ? null : src)
  }, [src])
  useEffect(() => duckStageBgm('talk', duck), [duck])
  // 화면을 떠나면 끈다
  useEffect(() => () => { void play(null) }, [])
}
