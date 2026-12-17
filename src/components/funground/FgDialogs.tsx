'use client'

// 펀그라운드 별내 6종 공통 대화창(2026-12-07) — 무입력 안내 · 「처음으로」 확인. 모양은 부스 프로그램(ProgramApp IdlePrompt · 체험을 마칠까요?)의
// 펀그라운드 에디토리얼 판과 같다(흰 카드 · 2px 검정 테 · 모서리 4px · 남은 초 링 · 강조색). role=alertdialog|dialog + aria-modal 이라
// 떠 있는 동안 길잡이 영상 층이 숨는다(fg-video.css). 시간 규칙은 키오스크(src/lib/kiosk/idle.ts)와 같다 — 30초 조용 → 10초 안내 → 처음으로, 결과 화면 80초 · 촬영 화면 90초.
// 크기는 1920×1080 무대 기준 px — 노트북판(1280 기준 zoom)은 scale 로 줄인다.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import './fg-dialogs.css'

export const FG_IDLE_SILENT_MS = 30_000
export const FG_IDLE_RESULT_MS = 80_000
/** 촬영 화면 — 카메라 앞에 서서 자세를 잡는 동안은 손이 화면에서 떨어져 있다(2026-12-17 UX 점검 2차 #3) */
export const FG_IDLE_CAPTURE_MS = 90_000
export const FG_IDLE_WARN_S = 10

/**
 * 무입력 — active 동안 silentMs 손이 없으면 prompt(안내창)를 띄운다. 누르기 · 휠 · 키가 오면 다시 센다.
 * stay(): 안내창 닫고 다시 세기
 */
export function useFgIdle(active: boolean, silentMs: number) {
  const [prompt, setPrompt] = useState(false)
  const timer = useRef(0)
  const arm = useCallback(() => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPrompt(true), silentMs)
  }, [silentMs])
  useEffect(() => {
    if (!active || prompt) return
    arm()
    const poke = () => arm()
    window.addEventListener('pointerdown', poke)
    window.addEventListener('keydown', poke)
    window.addEventListener('wheel', poke, { passive: true })
    return () => {
      window.clearTimeout(timer.current)
      window.removeEventListener('pointerdown', poke)
      window.removeEventListener('keydown', poke)
      window.removeEventListener('wheel', poke)
    }
  }, [active, prompt, arm])
  const stay = useCallback(() => setPrompt(false), [])
  return { prompt: prompt && active, stay }
}

/** 무입력 안내 — 10초 세다가 끝나면 onHome */
export function FgIdleDialog({ onStay, onHome, scale = 1, fixed = false }: { onStay: () => void; onHome: () => void; scale?: number; fixed?: boolean }) {
  const [left, setLeft] = useState(FG_IDLE_WARN_S)
  const home = useRef(onHome)
  useEffect(() => { home.current = onHome })
  useEffect(() => {
    const started = Date.now()
    const t = window.setInterval(() => {
      const next = FG_IDLE_WARN_S - Math.floor((Date.now() - started) / 1000)
      setLeft(next)
      if (next <= 0) { window.clearInterval(t); home.current() }
    }, 250)
    return () => window.clearInterval(t)
  }, [])
  const n = Math.max(0, left)
  return (
    <div className="fgd" data-fixed={fixed || undefined} role="alertdialog" aria-modal="true" aria-label="계속 이용하고 계신가요?">
      <div className="fgd-card" style={{ zoom: scale } as CSSProperties}>
        <h3>계속 이용하고 계신가요?</h3>
        <div className="fgd-ring" style={{ '--left': left / FG_IDLE_WARN_S } as CSSProperties}><b>{n}</b></div>
        <p>{n}초 뒤 처음 화면으로 돌아가요.</p>
        <div className="fgd-actions fgd-actions--stack">
          <button type="button" className="fgd-btn fgd-btn--main" onClick={onStay}>계속 이용하기</button>
          <button type="button" className="fgd-btn" onClick={onHome}>처음으로</button>
        </div>
      </div>
    </div>
  )
}

/** 「처음으로」 확인 — 첫 화면이 아닌 곳에서 처음으로를 누르면 */
export function FgConfirmHome({ onStay, onHome, busy = false, scale = 1, fixed = false }: { onStay: () => void; onHome: () => void; busy?: boolean; scale?: number; fixed?: boolean }) {
  return (
    <div className="fgd" data-fixed={fixed || undefined} role="dialog" aria-modal="true" aria-label="체험을 마칠까요?" onPointerDown={(e) => { if (e.target === e.currentTarget) onStay() }}>
      <div className="fgd-card" style={{ zoom: scale } as CSSProperties}>
        <h3>체험을 마칠까요?</h3>
        <p>{busy ? '지금 만드는 중이에요. 마치면 진행 중인 결과는 사라져요.' : '저장하지 않은 결과는 다시 볼 수 없어요.'}</p>
        <div className="fgd-actions">
          <button type="button" className="fgd-btn" onClick={onStay}>계속 체험하기</button>
          <button type="button" className="fgd-btn fgd-btn--main" onClick={onHome}>체험 마치기</button>
        </div>
      </div>
    </div>
  )
}
