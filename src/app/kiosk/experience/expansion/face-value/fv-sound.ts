// 얼굴값 소리 — 기기 안에서 만든다(파일 없음). 재는 똑딱 · 셔터 · 인쇄 드르륵
let ctx: AudioContext | null = null
/** 효과음이 모이는 길 — 사람이 말하는 동안 줄인다 */
let bus: GainNode | null = null
function open() { try { if (!ctx) { ctx = new AudioContext(); bus = ctx.createGain(); bus.connect(ctx.destination) } } catch { /* 소리 없는 기기 */ } return ctx }
export function unlockSound() { void open()?.resume().catch(() => {}) }

function noise(at: number, len: number, freq: number, gain: number) {
  if (!ctx) return
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4; g.gain.value = gain
  s.connect(f).connect(g).connect(bus!); s.start(at)
}
function beep(at: number, len: number, freq: number, gain: number) {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'square'; o.frequency.value = freq
  g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(bus!); o.start(at); o.stop(at + len)
}
const now = () => ctx?.currentTime ?? 0
/** 훑는 바람 소리 — 잡음의 높이가 from → to 로 미끄러진다 */
function sweep(at: number, len: number, from: number, to: number, gain: number) {
  if (!ctx) return
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / d.length)
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
  s.buffer = buf; f.type = 'bandpass'; f.Q.value = 2.2; g.gain.value = gain
  f.frequency.setValueAtTime(from, at); f.frequency.exponentialRampToValueAtTime(to, at + len)
  s.connect(f).connect(g).connect(bus!); s.start(at)
}
/** 낮게 떨어지는 울림 */
function drop(at: number, len: number, from: number, to: number, gain: number) {
  if (!ctx) return
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'; o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + len)
  g.gain.setValueAtTime(gain, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(bus!); o.start(at); o.stop(at + len)
}
export const fvSound = {
  tick: () => beep(now(), 0.05, 880, 0.05),
  count: () => beep(now(), 0.09, 660, 0.07),
  shutter: () => { noise(now(), 0.05, 3200, 0.5); noise(now() + 0.07, 0.08, 1800, 0.4) },
  ok: () => { beep(now(), 0.08, 660, 0.06); beep(now() + 0.09, 0.14, 990, 0.06) },
  // 효과판(fx)
  boom: () => drop(now(), 0.9, 150, 38, 0.5),
  whoosh: () => sweep(now(), 0.7, 300, 3800, 0.35),
  fall: () => sweep(now(), 0.8, 3600, 220, 0.3),
  part: (i: number) => { sweep(now(), 0.35, 900, 3000, 0.16); for (let k = 0; k < 5; k++) beep(now() + 0.05 + k * 0.045, 0.03, 700 + ((i * 7 + k * 5) % 9) * 130, 0.025) },
  slam: () => { drop(now(), 0.28, 190, 55, 0.45); noise(now(), 0.05, 1500, 0.35) },
  /** 인쇄 — 줄마다 드르륵. 멈추는 함수를 돌려준다 */
  print: () => {
    const run = () => { for (let i = 0; i < 6; i++) noise(now() + i * 0.034, 0.024, 2300 + (i % 3) * 260, 0.13) }
    run()
    const t = window.setInterval(run, 240)
    return () => window.clearInterval(t)
  },
}

// ───── 세 사람의 목소리 — 녹음 파일(public/assets/kiosk-expansion/face-value/voice/<사람>-<줄>.mp3). 한 번에 한 마디만
export const VOICE_LINES = ['hello', 'none', 'far', 'turn', 'smile', 'hold', 'scan', 'offer', 'right', 'left', 'ok', 'print'] as const
export type VoiceLine = (typeof VOICE_LINES)[number]
const clips = new Map<string, AudioBuffer>()
/** 미리 받아 둔다. 못 받은 줄은 소리 없이 글만 나온다 */
export function loadVoices(ids: readonly string[]) {
  const c = open()
  if (!c || !bus) return
  level = 0.7; bus.gain.value = level
  for (const id of ids) for (const line of VOICE_LINES) {
    const key = `${id}-${line}`
    if (clips.has(key)) continue
    void fetch(`/assets/kiosk-expansion/face-value/voice/${key}.mp3`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); clips.set(key, await c.decodeAudioData(await r.arrayBuffer())) })
      .catch((error) => console.error('[face-value] 목소리를 받지 못했습니다:', key, error))
  }
}
/** 말이 있는 화면의 효과음 크기 — 겹칠 때 찢어지지 않게 낮춘다 */
let level = 1
let talking: { source: AudioBufferSourceNode; gain: GainNode; until: number } | null = null
function duck(to: number, len: number) {
  if (!ctx) return
  // 말하는 동안 효과음 · 음악을 같이 낮춘다
  for (const [node, v] of [[bus, to], [music?.under, to < level ? 0.4 : 1]] as const) if (node) { node.gain.cancelScheduledValues(now()); node.gain.setTargetAtTime(v, now(), len) }
}
/** 하던 말이 끝나기까지 남은 시간(ms) */
export const talkLeft = () => (talking ? Math.max(0, (talking.until - now()) * 1000) : 0)
/** 하던 말을 부드럽게 멈춘다 */
export function hush() {
  if (!ctx || !talking) return
  const { source, gain } = talking
  talking = null
  gain.gain.setTargetAtTime(0, now(), 0.04); source.stop(now() + 0.25); duck(level, 0.12)
}
/** 한 마디 — 걸리는 시간(ms). 소리를 낼 수 없으면 0 */
export function speak(id: string, line: VoiceLine): number {
  const clip = clips.get(`${id}-${line}`)
  hush()
  if (!ctx || !clip || ctx.state !== 'running') return 0
  const source = ctx.createBufferSource(), gain = ctx.createGain(), mine = { source, gain, until: now() + clip.duration }
  source.buffer = clip; source.connect(gain).connect(ctx.destination)
  source.onended = () => { if (talking === mine) { talking = null; duck(level, 0.12) } }
  talking = mine; duck(0.3, 0.04); source.start()
  if (process.env.NODE_ENV !== 'production') ((window as unknown as { __said?: string[] }).__said ??= []).push(`${id}-${line}`)
  return clip.duration * 1000
}

// ───── 배경음악 — 한 곡을 이음매 없이 돌리고, 장면마다 크기와 먹먹함(cutoff)만 바꾼다
/** 곡마다 도는 길이(초). 파일은 앞뒤로 0.1초씩 여분이 있다 */
const SONGS = { gaya: 41.29, daegeum: 34.909375, funk: 38.4 } as const
export type Song = keyof typeof SONGS
export const isSong = (v: unknown): v is Song => typeof v === 'string' && v in SONGS
const songs = new Map<Song, Promise<AudioBuffer | null>>()
let music: { song: Song; source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode; under: GainNode } | null = null
let want: { song: Song; volume: number; cutoff: number; ease: number } | null = null
let fading = 0
function steer() {
  if (!ctx || !music || !want) return
  const { gain, filter } = music
  gain.gain.cancelScheduledValues(now()); gain.gain.setTargetAtTime(want.volume, now(), want.ease)
  filter.frequency.cancelScheduledValues(now()); filter.frequency.setTargetAtTime(want.cutoff, now(), want.ease)
}
/** 음악을 이 크기(0~1) · 이 먹먹함(Hz)으로. ease 는 옮겨 가는 빠르기(초) */
export function playMusic(song: Song, volume: number, cutoff: number, ease = 0.5) {
  const c = open()
  if (!c) return
  window.clearTimeout(fading)
  want = { song, volume, cutoff, ease }
  if (!songs.has(song)) songs.set(song, fetch(`/assets/kiosk-expansion/face-value/music/${song}.m4a`).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return c.decodeAudioData(await r.arrayBuffer()) })
    .catch((error) => { console.error('[face-value] 음악을 받지 못했습니다:', error); songs.delete(song); return null }))
  void songs.get(song)!.then((clip) => {
    if (!clip || want?.song !== song) return
    if (!music) {
      const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain(), under = c.createGain()
      source.buffer = clip; source.loop = true; source.loopStart = 0.1; source.loopEnd = 0.1 + SONGS[song]
      filter.type = 'lowpass'; filter.Q.value = 0.9; filter.frequency.value = want.cutoff; gain.gain.value = 0
      source.connect(filter).connect(gain).connect(under).connect(c.destination); source.start(0, 0.1)
      music = { song, source, filter, gain, under }
      if (talking) duck(0.3, 0.04)
    }
    steer()
  })
}
/** 음악을 줄여 끈다 — 다음에는 처음부터 */
export function stopMusic(ease = 0.5) {
  if (want) want = { ...want, volume: 0, ease }
  steer(); window.clearTimeout(fading)
  fading = window.setTimeout(() => { music?.source.stop(); music = null; want = null }, ease * 5000)
}
