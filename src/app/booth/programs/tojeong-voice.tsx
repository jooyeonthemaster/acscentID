'use client'

// 주거복지 AI 토정비결 — 로봇 안내 목소리 + 작은 자막(2026-12-15 사용자 지시: 「SBS 프로그램과 같은 음성으로 간략하게 설명」).
// 단계마다 한두 문장. 원고는 tojeong-voice.json(자막과 같은 글, 「」 만 읽지 않는다), 녹음은 design-review/tojeong-voice/make.py
// (SBS 로봇 쇼 「사주 로봇」 목소리를 Fish Audio 로 본뜬 것) → public/assets/booth-programs/housing-tojeong/voice/<열쇠>.mp3.
// 한 손님에게 같은 말은 한 번만(앞뒤로 오가도 되풀이하지 않는다). 소리 크기는 기기 설정(device-audio)이 모든 소리에 곱한다.
import { useEffect, useRef, useState } from 'react'
import LINES from './tojeong-voice.json'

export type TojeongVoiceKey = keyof typeof LINES
const BASE = '/assets/booth-programs/housing-tojeong/voice'

/** key 가 바뀔 때마다 그 말을 한 번 — 돌려주는 값은 지금 자막(말이 끝나면 null) */
export function useTojeongVoice(key: TojeongVoiceKey | null): string | null {
  const [line, setLine] = useState<string | null>(null)
  const said = useRef(new Set<string>())
  const timer = useRef(0)
  const player = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => { player.current?.pause(); window.clearTimeout(timer.current) }, [])
  useEffect(() => {
    if (!key || typeof Audio === 'undefined' || said.current.has(key)) return
    const audio = (player.current ??= new Audio())
    said.current.add(key)
    const text = LINES[key]
    const later = (ms: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setLine((l) => (l === text ? null : l)), ms) }
    // 소리를 못 내면(자동재생 막힘 등) 자막만 읽을 만큼
    const silent = () => later(Math.max(2200, text.length * 120))
    window.clearTimeout(timer.current)
    setLine(text)
    audio.pause()
    audio.src = `${BASE}/${key}.mp3`
    audio.onended = () => later(600)
    audio.onerror = silent
    audio.play().catch(silent)
  }, [key])
  return line
}

/** high — 촬영 화면: 가운데 아래 찍기 단추 위로 */
export function TojeongCaption({ text, high = false }: { text: string | null; high?: boolean }) {
  if (!text) return null
  return <p key={text} className="tj-voice-cap" data-high={high ? '' : undefined} aria-live="polite">{text}</p>
}
