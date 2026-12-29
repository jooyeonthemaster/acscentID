// 이 부스 소리 크기(「이 기기 설정」 → 소리) — 화면마다 따로 트는 소리를 한 곳에서 줄인다(2026-12-09).
//   · <video> · <audio>(길잡이 대사 · 로봇 목소리 등): volume 에 기기 값을 곱해 넣는다. 화면 코드가 읽는 volume 은 화면이 넣은 값 그대로.
//   · Web Audio(배경음악 · 효과음): 소리 장치(AudioContext.destination)로 가는 연결 사이에 기기 소리 크기 노드를 하나 끼운다.
//     녹음 · 영상 만들기(OfflineAudioContext · MediaStreamDestination)는 건드리지 않는다.
// 부스 화면(/booth, 데모 아님)에서만 켠다 — BoothAdminLayer 가 모듈을 불러올 때 한 번.
// 2026-12-29 「배경음악 · 목소리 크기를 밀대로 따로」: 배경음악 소리 장치(markMusicContext — stage-bgm.ts)는 volume × musicVolume,
//   나머지(목소리 · 대사 영상 · 효과음)는 volume × voiceVolume.

import { readDevicePrefs, subscribeDevicePrefs } from './device-prefs'

let installed = false
let factor = 1
let musicFactor = 1
const gains = new Set<GainNode>()
/** 배경음악만 트는 소리 장치 */
const musicContexts = new WeakSet<BaseAudioContext>()
const factorOf = (c: BaseAudioContext) => (musicContexts.has(c) ? musicFactor : factor)

/** 이 소리 장치는 배경음악만 튼다 — 「배경음악 크기」를 따른다(만들자마자, 소리 장치에 잇기 전에 부른다) */
export function markMusicContext(c: BaseAudioContext) {
  musicContexts.add(c)
  const g = gainOf.get(c)
  if (g) g.gain.value = musicFactor
}

const factorsOf = () => {
  const p = readDevicePrefs()
  return { voice: p.volume * p.voiceVolume, music: p.volume * p.musicVolume }
}
const gainOf = new WeakMap<BaseAudioContext, GainNode>()
const wants = new WeakMap<HTMLMediaElement, number>()
let setRaw: ((el: HTMLMediaElement, v: number) => void) | null = null

const clamp = (v: number) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 1))

function applyMedia(el: HTMLMediaElement) {
  setRaw?.(el, clamp((wants.get(el) ?? 1) * factor))
}

function applyAll() {
  gains.forEach((g) => { const f = factorOf(g.context); try { g.gain.setTargetAtTime(f, g.context.currentTime, 0.05) } catch { g.gain.value = f } })
  document.querySelectorAll<HTMLMediaElement>('audio, video').forEach(applyMedia)
}

export function installDeviceAudio() {
  if (installed || typeof window === 'undefined') return
  installed = true
  ;({ voice: factor, music: musicFactor } = factorsOf())

  // ── <video> · <audio>
  const mediaProto = HTMLMediaElement.prototype
  const desc = Object.getOwnPropertyDescriptor(mediaProto, 'volume')
  if (desc?.get && desc.set) {
    const rawSet = desc.set
    setRaw = (el, v) => rawSet.call(el, v)
    Object.defineProperty(mediaProto, 'volume', {
      configurable: true,
      enumerable: desc.enumerable,
      get(this: HTMLMediaElement) { return wants.get(this) ?? 1 },
      set(this: HTMLMediaElement, v: number) { wants.set(this, clamp(v)); rawSet.call(this, clamp(clamp(v) * factor)) },
    })
    const play = mediaProto.play
    mediaProto.play = function (this: HTMLMediaElement) { applyMedia(this); return play.call(this) }
  }

  // ── Web Audio
  if (typeof AudioNode !== 'undefined' && typeof AudioDestinationNode !== 'undefined') {
    const nodeProto = AudioNode.prototype
    const connect = nodeProto.connect as (this: AudioNode, ...args: unknown[]) => unknown
    const disconnect = nodeProto.disconnect as (this: AudioNode, ...args: unknown[]) => unknown
    const outFor = (dest: AudioDestinationNode): GainNode | null => {
      const c = dest.context
      if (typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext) return null
      let g = gainOf.get(c)
      if (!g) {
        g = c.createGain()
        g.gain.value = factorOf(c)
        connect.call(g, dest)
        gainOf.set(c, g)
        gains.add(g)
      }
      return g
    }
    nodeProto.connect = function (this: AudioNode, ...args: unknown[]) {
      const dest = args[0]
      if (dest instanceof AudioDestinationNode) {
        const g = outFor(dest)
        if (g && g !== this) { connect.call(this, g, ...args.slice(1)); return dest }
      }
      return connect.apply(this, args)
    } as typeof nodeProto.connect
    nodeProto.disconnect = function (this: AudioNode, ...args: unknown[]) {
      const dest = args[0]
      if (dest instanceof AudioDestinationNode) {
        const g = gainOf.get(dest.context)
        if (g && g !== this) args = [g, ...args.slice(1)]
      }
      return disconnect.apply(this, args)
    } as typeof nodeProto.disconnect
  }

  subscribeDevicePrefs(() => {
    const next = factorsOf()
    if (next.voice === factor && next.music === musicFactor) return
    factor = next.voice
    musicFactor = next.music
    applyAll()
  })
}

/** 점검용 — 지금 곱하는 값 · 소리 장치마다 크기(배경음악 장치인지) */
export function deviceAudioState() {
  return { installed, voice: factor, music: musicFactor, outs: [...gains].map((g) => ({ music: musicContexts.has(g.context), gain: Number(g.gain.value.toFixed(2)) })) }
}
if (typeof window !== 'undefined') (window as unknown as { __deviceAudio?: typeof deviceAudioState }).__deviceAudio = deviceAudioState

/** 소리 크기 시험 — 짧은 「띵」(Web Audio, 기기 소리 크기가 곱해진다) */
export function playTestTone() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ac = new Ctx()
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.frequency.value = 880
    g.gain.setValueAtTime(0.0001, ac.currentTime)
    g.gain.exponentialRampToValueAtTime(0.4, ac.currentTime + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.6)
    osc.connect(g).connect(ac.destination)
    osc.start()
    osc.stop(ac.currentTime + 0.65)
    osc.onended = () => { void ac.close() }
  } catch { /* 소리 장치 없음 */ }
}
