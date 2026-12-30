'use client'

// IDOL! 수아 · ERA! 레트 · FAMILY! 다정(2026-12-31) 영상판 — 길잡이의 말 자막. 화면 흐름은 PhotoFlow 그대로이고, 단계(ctx.report)에 맞춰 한 줄씩 바꾼다.
// 모양 · 나타나는 때(영상이 장면에 도착한 뒤)는 idol.css(.id-say). 결과 · 받기 말은 손님 사진 위가 아니라 영상 아래 자막 자리.
// 녹음은 voice-lines/idol-makeup.json 의 글과 같아야 나온다(booth-voice.ts) — 여기 글을 고치면 JSON · 녹음도 같이.
// 2026-12-23 어사이드 점검 B1 · B2: 찍은 뒤(사진 확인) · 자동 촬영 끔 · 만들기 실패 줄을 따로 — PhotoFlow 는 단계만 알려 주므로 화면의
//   .pg-capture-step--done · .pg-generating--error 를 보고 고른다.
// 2026-12-23 화면 점검: 카메라가 안 잡히면 그 말로 · 인쇄가 안 되면 「나오고 있어요」를 거둔다(말풍선 없음).

import { useEffect, useState } from 'react'
import { useFgSettings } from '@/lib/funground/device-settings'
import { stopFgVoice } from '@/components/funground/fg-sound'
import IDOL_LINES from './voice-lines/idol-makeup.json'
import ERA_LINES from './voice-lines/fashion-time.json'
import FAMILY_LINES from './voice-lines/future-family.json'
import './idol.css'

const CAM_OFF = '앗, 카메라가 응답이 없네요.\n「다시 연결하기」를 눌러 주세요.'
/** 길잡이마다 이름표 · 말 — 녹음(voice-lines/<프로그램>.json → 영상 폴더 voice/<열쇠>.m4a)과 같은 글을 한곳에서.
 *  cam-off 는 아직 녹음이 없는 말이라 글만 나온다. 녹음을 만들면 voice-lines 로 옮긴다 */
const GUIDES: Record<string, { who: string; lines: Record<string, string> }> = {
  'idol-makeup': { who: '수아 · 메이크업 디렉터', lines: { ...IDOL_LINES, 'cam-off': CAM_OFF } },
  'fashion-time': { who: '레트 · 패션 타임 스타일리스트', lines: { ...ERA_LINES, 'cam-off': CAM_OFF } },
  'future-family': { who: '다정 · 가족 사진관 주인', lines: { ...FAMILY_LINES, 'cam-off': CAM_OFF } },
}
/** PhotoFlow 화면에 길잡이 영상을 까는 프로그램(ProgramApp data-idol · PhotoFlow) */
export const GUIDED_PHOTO: ReadonlySet<string> = new Set(Object.keys(GUIDES))

type Sub = 'captured' | 'second' | 'error' | 'kept' | 'cam-off' | 'print-failed'
/** 단계마다 보는 화면 조각 — 앞에 있는 것부터 */
const SUBS: Record<string, [selector: string, sub: Sub][]> = {
  capture: [['.pg-capture-step--done', 'captured'], ['.pg-capture-step .pg-cam--off', 'cam-off'], ['.pg-capture-step .pg-cam-turn[data-turn="2"]', 'second']],
  // kept = 두 번째가 실패했지만 앞서 만든 사진이 있다 — 「다시 해 볼까요?」라고 하지 않는다(더 만들 수 없다)
  generating: [['.pg-generating--keep', 'kept'], ['.pg-generating--error', 'error']],
  save: [['.pg-print .pg-error-text', 'print-failed']],
}

/** 단계 안의 갈래 — 촬영 뒤 사진 확인 · 카메라 없음 · 만들기 실패 · 인쇄 실패(화면을 보고) */
function useSub(step: string): Sub | null {
  const [seen, setSeen] = useState<{ step: string; sub: Sub | null }>({ step, sub: null })
  useEffect(() => {
    const watch = SUBS[step]
    if (!watch) return
    const look = () => {
      const sub = watch.find(([selector]) => document.querySelector(selector))?.[1] ?? null
      setSeen((was) => (was.step === step && was.sub === sub ? was : { step, sub }))
    }
    look()
    const t = window.setInterval(look, 200)
    return () => window.clearInterval(t)
  }, [step])
  return seen.step === step ? seen.sub : null
}

export function IdolSay({ program, step }: { program: string; step: string }) {
  const guide = GUIDES[program] ?? GUIDES['idol-makeup']
  const auto = useFgSettings().autoShot
  const sub = useSub(step)
  const quiet = sub === 'print-failed' || sub === 'kept'
  useEffect(() => { if (quiet) stopFgVoice() }, [quiet])
  if (quiet) return null
  const key = sub ?? (step === 'capture' && !auto ? 'capture-manual' : step)
  const line = guide.lines[key] ?? guide.lines.start
  return <p className="id-say" aria-live="polite"><span>{guide.who}</span><b key={key}>{line}</b></p>
}
