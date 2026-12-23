'use client'

// IDOL! 아이돌 메이크업 영상판 — 수아(메이크업 디렉터)의 말 자막. 화면 흐름은 PhotoFlow 그대로이고, 단계(ctx.report)에 맞춰 한 줄씩 바꾼다.
// 모양 · 나타나는 때(영상이 장면에 도착한 뒤)는 idol.css(.id-say). 결과 · 받기 말은 손님 사진 위가 아니라 영상 아래 자막 자리.
// 녹음은 voice-lines/idol-makeup.json 의 글과 같아야 나온다(booth-voice.ts) — 여기 글을 고치면 JSON · 녹음도 같이.
// 2026-12-23 어사이드 점검 B1 · B2: 찍은 뒤(사진 확인) · 자동 촬영 끔 · 만들기 실패 줄을 따로 — PhotoFlow 는 단계만 알려 주므로 화면의
//   .pg-capture-step--done · .pg-generating--error 를 보고 고른다.

import { useEffect, useState } from 'react'
import { useFgSettings } from '@/lib/funground/device-settings'
import VOICE_LINES from './voice-lines/idol-makeup.json'
import './idol.css'

/** 수아의 말 — 녹음(voice-lines/idol-makeup.json → idol-video/voice/<열쇠>.m4a)과 같은 글을 한곳에서 */
const LINES: Record<string, string> = VOICE_LINES

/** 단계 안의 갈래 — 촬영 뒤 사진 확인 · 만들기 실패(화면을 보고) */
function useSub(step: string): 'captured' | 'error' | null {
  const [sub, setSub] = useState<'captured' | 'error' | null>(null)
  const watch = step === 'capture' || step === 'generating'
  useEffect(() => {
    if (!watch) return
    const look = () => setSub(document.querySelector('.pg-capture-step--done') ? 'captured' : document.querySelector('.pg-generating--error') ? 'error' : null)
    look()
    const t = window.setInterval(look, 200)
    return () => window.clearInterval(t)
  }, [watch])
  return watch ? sub : null
}

export function IdolSay({ step }: { step: string }) {
  const auto = useFgSettings().autoShot
  const sub = useSub(step)
  const key = sub ?? (step === 'capture' && !auto ? 'capture-manual' : step)
  const line = LINES[key] ?? LINES.start
  return <p className="id-say" aria-live="polite"><span>수아 · 메이크업 디렉터</span><b key={key}>{line}</b></p>
}
