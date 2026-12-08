'use client'

// 펀그라운드 데모(주소 site=funground)로 연 노트북 가로판 — 「FUN GROUND Editorial」 위 막대(FUN GROUND · 01 02 03 · 처음으로)와
// 에디토리얼 테마 CSS(funground-editorial.css, html[data-site='funground'] 아래에만 걸린다)를 싣는다.
// 행사용 같은 링크(site 표시 없음)는 이 파일을 싣지 않는다(PcScreen 이 펀그라운드일 때만 동적으로 부른다) — 화면 · CSS 가 예전 그대로다.
// 프로그램 화면(KioskClassic · ExperienceApp)은 고치지 않는다 — 단계는 화면의 표시(data-program-step · data-page)를 읽어 01 · 02 · 03 으로 묶는다.

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { FG_ACCENT, FgTopBar, fgReturnToStart, type FgStep } from '@/components/funground/FgStage'
import { anton } from '@/app/booth/programs/fonts'
import { FgVideo, useFgVideoOn } from '@/components/funground/FgVideo'
import { FgConfirmHome, FgIdleDialog } from '@/components/funground/FgDialogs'
import { usePcFit } from './usePcFit'
import './funground-editorial.css'

export type FgPcProgram = 'color' | 'next'

/** 지금 화면 → 위 막대 단계(1 시작 · 2 하기 · 3 결과) */
function readStep(program: FgPcProgram): FgStep {
  if (program === 'color') {
    const step = document.querySelector('.ksk-root[data-layout="pc"]')?.getAttribute('data-program-step')
    return !step || step === 'attract' ? 1 : step === 'result' ? 3 : 2
  }
  if (!document.querySelector('.kx-root[data-layout="pc"] .kx-page')) return 1
  return document.querySelector('.kx-root[data-layout="pc"] [data-page="career-result"]') ? 3 : 2
}

/** 영상판 장면을 고를 자세한 단계 — COLOR! 는 KioskClassic 의 data-program-step, NEXT! 는 CareerMode 의 data-page(없으면 start) */
function readDetail(program: FgPcProgram): string {
  // 분석 오류 상자(ProgramAnalyzeError)가 떠 있으면 'error' — 길잡이 대사를 오류에 맞게(FgVideo stepLines)
  if (program === 'color' && document.querySelector('.ksk-root[data-layout="pc"] .pg-error-wrap')) return 'error'
  if (program === 'color') return document.querySelector('.ksk-root[data-layout="pc"]')?.getAttribute('data-program-step') ?? 'attract'
  return document.querySelector('.kx-root[data-layout="pc"] .kx-page')?.getAttribute('data-page') ?? 'start'
}

/** NEXT! 결과 화면 왼쪽 사진 칸 — 영상 층 폭을 맞출 칸 */
const NEXT_PHOTO_COLUMN = '.kx-root[data-layout="pc"] [data-page="career-result"] .crr-fg-photo'

export function FgPcFrame({ program, onHome }: { program: FgPcProgram; onHome: () => void }) {
  const fit = usePcFit(true)
  const [step, setStep] = useState<FgStep>(1)
  const [detail, setDetail] = useState(program === 'color' ? 'attract' : 'start')
  /** 키오스크 무입력 안내창(COLOR! ProgramIdleDialog .pg-idle · NEXT! KxIdleDialog .kx-idle)이 떠 있나 — 펀그라운드에서는 그 창을 숨기고 6종 공통 안내창(FgIdleDialog)을 대신 보인다.
   *  시간(30초 → 10초)과 닫힘(화면 어디를 눌러도) · 처음으로는 키오스크 쪽 로직이 그대로 맡는다(2026-12-07) */
  const [kioskIdle, setKioskIdle] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const videoOn = useFgVideoOn()

  // html 에 펀그라운드 표시 · 프로그램 · 단계 — 테마 CSS 가 이것만 본다. 강조색 변수와 Anton 글꼴 변수도 여기에
  useEffect(() => {
    const root = document.documentElement
    root.dataset.site = 'funground'
    root.dataset.fgProgram = program
    root.style.setProperty('--fg-accent', FG_ACCENT[program].accent)
    root.style.setProperty('--fg-on-accent', FG_ACCENT[program].on)
    root.classList.add(anton.variable)
    return () => {
      delete root.dataset.site
      delete root.dataset.fgProgram
      delete root.dataset.fgStep
      root.style.removeProperty('--fg-accent')
      root.style.removeProperty('--fg-on-accent')
      root.classList.remove(anton.variable)
    }
  }, [program])

  // 화면이 바뀔 때마다 단계를 다시 읽는다(프로그램 상태는 셸 안에 있어 DOM 표시로 본다)
  const detailRef = useRef('')
  useEffect(() => {
    const update = (sync = true) => {
      const next = readStep(program)
      setStep(next)
      // 단계 바뀜은 그리기 전에 바로 반영 — 영상 층이 「옮기는 중」을 달기 전에 다음 단계 화면이 한 프레임 비치던 것(2026-12-08)
      const d = readDetail(program)
      if (d !== detailRef.current) { detailRef.current = d; if (sync) flushSync(() => setDetail(d)); else setDetail(d) }
      setKioskIdle(Boolean(document.querySelector('.ksk-root[data-layout="pc"] .pg-idle, .kx-root[data-layout="pc"] .kx-idle')))
      document.documentElement.dataset.fgStep = String(next)
    }
    update(false)
    const observer = new MutationObserver(() => update())
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-program-step', 'data-page'] })
    return () => observer.disconnect()
  }, [program])

  // 시작 화면(/booth-demo/funground/start, 주소 from=start)에서 연 화면 — 프로그램이 제 첫 단계로 돌아오면(무입력 · 결과 뒤 처음으로 등) 시작 화면으로(2026-12-07)
  const firstStep = program === 'color' ? 'attract' : 'start'
  // 첫 단계를 한 번 본 뒤 → 다른 단계 → 다시 첫 단계일 때만(처음 그려질 때 잠깐 다른 단계 값이 와도 닫히지 않게)
  const seen = useRef<'none' | 'first' | 'left'>('none')
  useEffect(() => {
    if (detail === firstStep) {
      if (seen.current === 'left') fgReturnToStart()
      seen.current = 'first'
    } else if (seen.current === 'first') seen.current = 'left'
  }, [detail, firstStep])
  const doHome = () => { setConfirm(false); if (!fgReturnToStart()) onHome() }
  // 처음으로 — 첫 화면이 아니면 확인 창(6종 공통, 2026-12-07)
  const home = () => { if (step === 1) doHome(); else setConfirm(true) }

  // 영상판 표시 — 테마 CSS(funground-editorial.css)가 영상판일 때만 왼쪽 45% 칸을 영상 자리로 비운다(NEXT! 질문 화면 등)
  useEffect(() => {
    const root = document.documentElement
    if (videoOn) root.dataset.fgv = ''
    return () => { delete root.dataset.fgv }
  }, [videoOn])

  const zoom = typeof fit?.zoom === 'number' ? fit.zoom : 1
  return (
    <>
      <div className="fgpc-top" style={fit ? { zoom: fit.zoom, width: fit.width } : undefined}>
        <FgTopBar step={step} onHome={home} />
      </div>
      {confirm && <FgConfirmHome fixed scale={zoom / 1.5} onStay={() => setConfirm(false)} onHome={doHome} />}
      {kioskIdle && <FgIdleDialog fixed scale={zoom / 1.5} onStay={() => undefined} onHome={doHome} />}
      {/* 영상판(2026-12-05) — 위 막대(70px × zoom) 아래 왼쪽 45% 그림 칸에 길잡이 영상. 주소 &lab=basic 이면 없음 */}
      {/* NEXT! 결과는 사진 칸이 45% 보다 좁다(약 34%) — 영상 층을 그 칸 오른쪽 끝에 맞춘다. 안 맞추면 길잡이가 도착해 작은 창으로 줄기 전 1.8초 동안
          영상이 오른쪽 결과 앞쪽(「탐색해 볼 직업」 · 풀이 첫 글자)을 덮어 잘려 보였다(2026-12-08 사용자 지적). 다른 단계는 맞는 칸이 없어 45% 그대로 */}
      {videoOn && <FgVideo mode="fixed" program={program} step={detail} top={Math.round(70 * zoom)} match={program === 'next' ? NEXT_PHOTO_COLUMN : undefined} />}
    </>
  )
}
