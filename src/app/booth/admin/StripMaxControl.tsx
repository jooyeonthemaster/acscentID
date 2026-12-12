'use client'

// 네 컷(strip) 프로그램(ANSAN · LATER! 등) 인화 장수 — 이 부스에 저장(strip-count.ts). 관리자 「프로그램 설정」에서 연다(2026-12-09 전엔 설정 화면 맨 위)
import { useState } from 'react'
import { STRIP_MAX_CHOICES, readStripAuto, readStripMax, writeStripAuto, writeStripMax } from '../programs/strip-count'
import '@/components/screen/kiosk-mode-controls.css'

export function StripMaxControl() {
  const [max, setMax] = useState(() => readStripMax())
  const [auto, setAuto] = useState(() => readStripAuto())
  const [failed, setFailed] = useState(false)
  const pickMax = (n: number) => { if (writeStripMax(n)) { setMax(n); setFailed(false) } else setFailed(true) }
  const pickAuto = (on: boolean) => { if (writeStripAuto(on)) { setAuto(on); setFailed(false) } else setFailed(true) }
  return (
    <section className="kmc" aria-label="사진 인화 장수">
      <div className="kmc-head">
        <b>사진 인화 장수</b>
        <span>이 부스만 · 다음 손님부터 · 인화지 한 장에서 같은 사진 2장(2장 단위)</span>
      </div>
      <div className="kmc-row kmc-row--wide">
        <span>최대 장수</span>
        <div className="kmc-seg" role="group" aria-label="최대 장수">
          {STRIP_MAX_CHOICES.map((n) => (
            <button key={n} type="button" aria-pressed={max === n} onClick={() => pickMax(n)}>{n}장</button>
          ))}
        </div>
      </div>
      <div className="kmc-row kmc-row--wide">
        <span>자동 인화수</span>
        <div className="kmc-seg" role="group" aria-label="자동 인화수">
          <button type="button" aria-pressed={!auto} onClick={() => pickAuto(false)}>끔</button>
          <button type="button" aria-pressed={auto} onClick={() => pickAuto(true)}>인원수에 맞춰</button>
        </div>
      </div>
      <p className="kmc-note">{auto ? `찍힌 인원수를 2장 단위로 올린 장수까지 고를 수 있고 처음 값도 그 장수예요(3명이면 4장, 혼자나 둘이면 2장 고정). 최대 ${max}장은 넘지 않아요.` : `손님은 2장부터 ${max}장까지 2장 단위로 골라요.`}</p>
      {failed && <p className="kmc-error" role="alert">이 부스에 저장하지 못했어요.</p>}
    </section>
  )
}
