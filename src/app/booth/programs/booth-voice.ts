'use client'

// TONE! · SKIN! · IDOL! 영상판 길잡이 목소리(2026-12-23 사용자 「3개 다 사운드도 넣자. 배경음악과 대사 넣어」) — 입 모양은 맞추지 않는다(별내와 같음).
//   화면 자막(.tn-say · .sk-say · .id-say)에 뜬 글을 그대로 읽은 녹음을 튼다. 자막 글 → 열쇠는 voice-lines/<프로그램>.json(이 글과 화면 글이 같아야 소리가 난다).
//   흐름 파일(ToneFlow 등)을 건드리지 않고 ProgramApp 에서 자막을 지켜본다 — 영상이 장면에 도착해(.pg[data-arrived]) 자막이 0.25초 그대로 있으면 그 말을 한 번.
//   같은 말은 한 손님에게 세 번까지(시작 화면으로 돌아오면 새 손님). 말하는 동안 배경음악(VideoPlan.bgm)은 작게. 재생 · 크기는 별내 fg-sound.ts 그대로.
//   녹음 · 음악 만들기: design-review/booth-sound/tools(voice.mjs · bgm.mjs · bgm-loop.sh). 끄기: 주소 &sound=0
import { useEffect, useMemo, useState } from 'react'
import { preloadFgVoice, useFgVoice } from '@/components/funground/fg-sound'
import TONE_LINES from './voice-lines/tone.json'
import SKIN_LINES from './voice-lines/skin.json'
import IDOL_LINES from './voice-lines/idol-makeup.json'
import ERA_LINES from './voice-lines/fashion-time.json'
import FAMILY_LINES from './voice-lines/future-family.json'

/** 프로그램 → 녹음 폴더(그 아래 voice/<열쇠>.m4a) · 자막 글. TONE! 은 동결된 tone-video 폴더 대신 tone-sound */
export const BOOTH_VOICE: Record<string, { dir: string; lines: Record<string, string> }> = {
  tone: { dir: '/assets/booth-programs/tone-sound', lines: TONE_LINES },
  skin: { dir: '/assets/booth-programs/skin-video', lines: SKIN_LINES },
  'idol-makeup': { dir: '/assets/booth-programs/idol-video', lines: IDOL_LINES },
  'fashion-time': { dir: '/assets/booth-programs/era-video', lines: ERA_LINES },
  'future-family': { dir: '/assets/booth-programs/family-video', lines: FAMILY_LINES },
}

/** 이 프로그램의 녹음 파일 주소들 */
export const voiceFiles = (programId: string) => { const v = BOOTH_VOICE[programId]; return v ? Object.keys(v.lines).map((k) => `${v.dir}/voice/${k}.m4a`) : [] }

const norm = (t: string) => t.replace(/\s+/g, ' ').trim()
/** 자막이 이만큼 그대로 있어야 말한다(셋둘하나처럼 잠깐 스치는 글 · 도착 순간 바뀌는 글에 말이 끊기지 않게) */
const STEADY_MS = 250

/** on 이면 programId 길잡이 목소리 — home(시작 화면)이면 새 손님 */
export function useBoothVoice(programId: string, on: boolean, home: boolean) {
  const v = on ? BOOTH_VOICE[programId] : undefined
  const keyOf = useMemo(() => (v ? new Map(Object.entries(v.lines).map(([k, t]) => [norm(t), k])) : null), [v])
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => { if (v) preloadFgVoice(v.dir, Object.keys(v.lines)) }, [v])
  useEffect(() => {
    if (!keyOf) return
    let seen: string | null = null, since = 0
    const t = window.setInterval(() => {
      const el = document.querySelector('.pg[data-arrived] :is(.tn-say, .sk-say, .id-say) b')
      const k = el ? keyOf.get(norm(el.textContent ?? '')) ?? null : null
      if (k !== seen) { seen = k; since = Date.now(); return }
      if (Date.now() - since >= STEADY_MS) setKey(k)
    }, 100)
    return () => window.clearInterval(t)
  }, [keyOf])
  useFgVoice(v?.dir ?? '', v ? key : null, Boolean(v), home, 3)
}
