'use client'

// 운세 뽑기 효과음 — 파일 없이 Web Audio 로 합성한다(POST! 우체통 src/app/booth/post/sound.ts 와 같은 방식).
//   clack: 통 안에서 산가지가 부딪는 달그락(짧은 나무 소리 두세 개) · pop: 막대가 쑥 올라오는 소리 · glow: 뽑힐 때 반짝이는 종소리 · tap: 단추
// 브라우저 자동 재생 제한 때문에 첫 터치 · 첫 키에서 unlock() 을 부른다. 소리를 낼 수 없는 기기면 조용히 넘어간다.

let ctx: AudioContext | null = null
let master: GainNode | null = null

export function unlockFortuneAudio() {
  if (typeof window === 'undefined') return
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = 0.9
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
  } catch { ctx = null }
}

function noise(duration: number, freq: number, q: number, gain: number, at = 0, type: BiquadFilterType = 'bandpass') {
  if (!ctx || !master) return
  const t = ctx.currentTime + at
  const len = Math.max(1, Math.floor(ctx.sampleRate * duration))
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = type; f.frequency.value = freq; f.Q.value = q
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(master)
  src.start(t)
}

function tone(freq: number, duration: number, gain: number, at = 0, type: OscillatorType = 'sine', glideTo?: number) {
  if (!ctx || !master) return
  const t = ctx.currentTime + at
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + duration)
  const g = ctx.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  o.connect(g).connect(master)
  o.start(t)
  o.stop(t + duration + 0.05)
}

/** 나무 막대 한 번 — 높은 띠의 짧은 잡음 + 나무 울림(삼각파, 높이를 조금씩 바꿔 같은 소리가 반복되지 않게) */
function wood(at: number, strength: number) {
  const f = 900 + Math.random() * 900
  noise(0.035, 2600 + Math.random() * 1800, 3.5, 0.55 * strength, at)
  tone(f, 0.06, 0.16 * strength, at, 'triangle')
  tone(f * 2.7, 0.03, 0.05 * strength, at, 'sine')
}

let lastClack = 0
export const fortuneSfx = {
  /** 달그락 — 흔들 때마다. 너무 잦으면(80ms 안) 건너뛴다 */
  clack: (strength = 1) => {
    if (!ctx) return
    const now = performance.now()
    if (now - lastClack < 80) return
    lastClack = now
    const n = 2 + Math.floor(Math.random() * 2)
    for (let i = 0; i < n; i++) wood(i * (0.018 + Math.random() * 0.03), Math.min(1.2, strength) * (1 - i * 0.2))
    noise(0.12, 380, 0.8, 0.12 * strength, 0, 'lowpass') // 통 울림
  },
  /** 막대가 쑥 — 올라가는 바람 소리 + 나무 한 번 */
  pop: () => { noise(0.35, 1400, 0.7, 0.35); tone(320, 0.32, 0.12, 0, 'triangle', 760); wood(0.28, 1.3) },
  /** 반짝 — 맑은 종 셋(뽑힌 순간) */
  glow: () => { [1318.5, 1760, 2637].forEach((f, i) => { tone(f, 1.5 - i * 0.3, 0.13 - i * 0.03, 0.05 + i * 0.09); tone(f * 2.01, 0.6, 0.03, 0.05 + i * 0.09) }) },
  /** 대길 · 경품 — 종을 한 번 더 */
  fanfare: () => { [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, 0.9, 0.11, i * 0.11, 'triangle')) },
  tap: () => tone(700, 0.07, 0.1, 0, 'triangle'),
  /** 막대 잡기 — 막대가 쏙 올라옴(나무 한 번 + 짧은 바람) */
  rise: () => { noise(0.09, 1800, 1.2, 0.16); wood(0.02, 0.55) },
  /** 막대 잡기 — 금빛 막대가 올라옴(레버로 하는 사람도 귀로 알 수 있게 맑은 '띵') */
  cue: () => { tone(1975.5, 0.35, 0.12, 0); tone(2637, 0.25, 0.05, 0.04) },
  /** 막대 잡기 — 헛손질(낮은 '퉁') */
  miss: () => { tone(160, 0.18, 0.2, 0, 'sine', 90); noise(0.06, 500, 1, 0.15, 0, 'lowpass') },
  /** 액막이 — 먹구름이 낄 때 낮은 우르릉 */
  rumble: () => { noise(1.1, 90, 0.7, 0.5, 0, 'lowpass'); noise(0.6, 160, 0.9, 0.25, 0.35, 'lowpass') },
  /** 액막이 — 바람 한 줄기(구름이 날아감) */
  gust: () => { noise(0.45, 900, 0.6, 0.35); tone(420, 0.35, 0.04, 0, 'sine', 900) },
  /** 막대 잡기 — 잡았다(별 수만큼 올라가는 음) */
  catch: (stars: number) => { [784, 1046.5, 1318.5, 1568].slice(0, stars + 1).forEach((f, i) => tone(f, 0.28, 0.12, i * 0.07, 'triangle')) },
}
