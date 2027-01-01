// 얼굴 놀이 소리 — 목소리(녹음 파일) · 배경음악(이음매 없이 반복) · 효과음(기기 안에서 만든다). 말하는 동안 나머지를 낮춘다.
import { LOOPS } from './fp-loops'
import type { FacePlayId } from '@/lib/kiosk/expansion/face-play/common'

const BASE = '/assets/kiosk-expansion/face-play'
let ctx: AudioContext | null = null, fx: GainNode | null = null, tune: GainNode | null = null
const clips = new Map<string, Promise<AudioBuffer | null>>()
let talking: { source: AudioBufferSourceNode; gain: GainNode } | null = null
let music: { id: FacePlayId; source: AudioBufferSourceNode; gain: GainNode; tone: BiquadFilterNode } | null = null
/** 도는 길이(초) — 파일은 앞뒤로 0.1초씩 여분이 있다(design-review/face-play/tools/music-loop.py) */

function open() {
  try { if (!ctx) { ctx = new AudioContext(); fx = ctx.createGain(); tune = ctx.createGain(); fx.connect(ctx.destination); tune.connect(ctx.destination) } } catch { /* 소리 없는 기기 */ }
  return ctx
}
const now = () => ctx?.currentTime ?? 0
export const unlock = () => { void open()?.resume().catch(() => {}) }
function get(path: string) {
  const c = open(); if (!c) return Promise.resolve(null)
  if (!clips.has(path)) clips.set(path, (async () => {
    // 끊겼으면 세 번까지 다시 받는다
    for (let n = 0; ; n++) try { const r = await fetch(`${BASE}/${path}`, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(String(r.status)); return await c.decodeAudioData(await r.arrayBuffer()) }
    catch (e) { if (n < 3) { await new Promise((r) => setTimeout(r, 700 * 2 ** n)); continue } console.error('[face-play] 소리를 받지 못했습니다:', path, e); clips.delete(path); return null }
  })())
  return clips.get(path)!
}
export const loadVoices = (id: FacePlayId, lines: string[]) => { for (const l of lines) void get(`voice/${id}-${l}.mp3`) }
const duck = (on: boolean) => { if (!ctx) return; fx!.gain.setTargetAtTime(on ? 0.45 : 1, now(), 0.06); tune!.gain.setTargetAtTime(on ? 0.4 : 1, now(), 0.1) }
export function hush() { if (!talking) return; const t = talking; talking = null; t.gain.gain.setTargetAtTime(0, now(), 0.04); t.source.stop(now() + 0.25); duck(false) }
/** 한 마디 — 끝나는 데 걸리는 시간(ms). 소리를 못 내면 읽을 시간으로 대신한다 */
export async function speak(id: FacePlayId, line: string, read = 1400): Promise<number> {
  const clip = await Promise.race([get(`voice/${id}-${line}.mp3`), new Promise<null>((r) => setTimeout(() => r(null), 1200))])
  hush()
  if (process.env.NODE_ENV !== 'production') ((window as unknown as { __said?: string[] }).__said ??= []).push(`${id}-${line}`)
  if (!ctx || !clip || ctx.state !== 'running') return read
  const source = ctx.createBufferSource(), gain = ctx.createGain(), mine = { source, gain }
  source.buffer = clip; source.connect(gain).connect(ctx.destination); source.onended = () => { if (talking === mine) { talking = null; duck(false) } }
  talking = mine; duck(true); source.start(); return clip.duration * 1000
}
export async function play(id: FacePlayId, volume: number, bright = 1, ease = 0.5) {
  const c = open(); if (!c) return
  if (music && music.id !== id) { music.source.stop(); music = null }
  const clip = await get(`music/${id}.m4a`); if (!clip) return
  if (!music) {
    const source = c.createBufferSource(), gain = c.createGain(), tone = c.createBiquadFilter(); source.buffer = clip; source.loop = true; source.loopStart = 0.1; source.loopEnd = 0.1 + LOOPS[id]; tone.type = 'lowpass'; gain.gain.value = 0
    source.connect(tone).connect(gain).connect(tune!); source.start(0, 0.1); music = { id, source, gain, tone }
  }
  music.gain.gain.setTargetAtTime(volume, now(), ease); music.tone.frequency.setTargetAtTime(300 + bright ** 2 * 17000, now(), ease)
}
export function stopAll() { hush(); if (music) { const m = music; music = null; m.gain.gain.setTargetAtTime(0, now(), 0.15); m.source.stop(now() + 0.8) } }

// ───── 효과음
function noise(at: number, len: number, freq: number, gain: number, q = 1.4, rise = false) {
  if (!ctx) return
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (rise ? Math.sin((Math.PI * i) / d.length) : 1 - i / d.length)
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain; s.connect(f).connect(g).connect(fx!); s.start(at)
}
function tone(at: number, len: number, from: number, to: number, gain: number, type: OscillatorType = 'sine') {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + len); g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); o.connect(g).connect(fx!); o.start(at); o.stop(at + len)
}
const bell = (at: number, f: number, gain: number, len = 1.4) => { for (const [k, v] of [[1, 1], [2.01, 0.5], [2.99, 0.35], [4.2, 0.2]]) tone(at, len / Math.sqrt(k), f * k, f * k, gain * v) }
export const sfx = {
  tap: () => tone(now(), 0.07, 700, 500, 0.12, 'triangle'),
  tick: () => tone(now(), 0.05, 1100, 1000, 0.07, 'square'),
  /** 슬레이트 딱 */
  clap: () => { noise(now(), 0.05, 2400, 0.9, 0.7); noise(now() + 0.012, 0.09, 1100, 0.6, 0.8) },
  shutter: () => { noise(now(), 0.05, 3200, 0.5); noise(now() + 0.07, 0.08, 1800, 0.4) },
  /** 화투 패 내리치기 */
  slap: () => { noise(now(), 0.06, 1700, 1.1, 0.6); tone(now(), 0.16, 170, 60, 0.5) },
  boom: () => { tone(now(), 0.9, 120, 34, 0.7); noise(now(), 0.2, 220, 0.6, 0.6) },
  drum: () => { tone(now(), 0.5, 105, 52, 0.8); noise(now(), 0.06, 420, 0.5) },
  gong: () => { bell(now(), 146, 0.16, 3.2); bell(now() + 0.01, 151, 0.12, 3.2) },
  /** 경기 종 */
  ring: (n = 1) => { for (let i = 0; i < n; i++) bell(now() + i * 0.24, 1180, 0.2, 0.9) },
  hit: () => { noise(now(), 0.07, 900, 0.7, 0.7); tone(now(), 0.12, 240, 90, 0.4, 'square') },
  whoosh: () => noise(now(), 0.5, 1400, 0.5, 0.9, true),
  stamp: () => { tone(now(), 0.16, 130, 48, 0.9); noise(now(), 0.04, 700, 0.7) },
  good: () => [523, 659, 784, 1046].forEach((f, i) => tone(now() + i * 0.07, 0.25, f, f, 0.09, 'triangle')),
  bad: () => { tone(now(), 0.5, 220, 82, 0.16, 'sawtooth') },
  /** 만화 튕김 */
  boing: () => { tone(now(), 0.32, 180, 720, 0.18, 'triangle'); tone(now() + 0.14, 0.3, 620, 240, 0.12, 'triangle') },
  needle: () => noise(now(), 0.05, 5200, 0.14, 4),
  print: () => { const run = () => { for (let i = 0; i < 6; i++) noise(now() + i * 0.034, 0.024, 2300 + (i % 3) * 260, 0.13) }; run(); const t = window.setInterval(run, 240); return () => window.clearInterval(t) },
}
