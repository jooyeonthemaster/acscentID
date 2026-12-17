'use client'

// 펀그라운드 별내 COLOR! 결과(2026-12-17 사용자 지시 — 「한 개의 퍼스널 컬러를 추천해 주는 걸로, 수원 행사용처럼」).
// 왼쪽: 추천 색 옷을 입은 내 사진 한 장(진단하는 동안 만들어 둔다 — KioskClassic → color-outfit.ts). 오른쪽: 유형 · 추천 색 하나 · 까닭 · 함께 어울리는 색.
// 색은 눌러 바꾸지 않는다(색마다 AI 사진을 새로 만들던 「옷 입혀 보기」는 없앴다). 인쇄하기 · QR로 받기 단추는 KioskClassic 의 공통 자리.

import { RefreshCw } from 'lucide-react'
import { useEffect, useState, type CSSProperties } from 'react'
import { storyFrom } from '@/lib/booth/programs/tone'
import { fgBestColor, type FgColorChip } from '@/lib/funground/color-best'
import { startFgOutfit } from '@/lib/funground/color-outfit'
import { readableInk } from '@/lib/kiosk/color-types'
import type { ColorGaugeKey, ProgramText } from '@/lib/kiosk/program-i18n'
import type { ColorAnalysisResult } from '@/types/analysis'
import './fg-color-result.css'

const GAUGES: ColorGaugeKey[] = ['warmth', 'brightness', 'clarity', 'contrast']

function Chips({ title, list }: { title: string; list: FgColorChip[] }) {
  return (
    <section className="fgcr-chips">
      <h3>{title}</h3>
      <ul>{list.map((c) => <li key={c.hex} role="img" aria-label={c.name} title={c.name} style={{ background: c.hex }} />)}</ul>
    </section>
  )
}

export function FgColorResult({ result, photo, px }: { result: ColorAnalysisResult; photo: string | null; px: ProgramText }) {
  const d = result.colorDiagnosis
  const best = fgBestColor(d.typeId)
  const story = storyFrom(result)
  const [outfit, setOutfit] = useState<{ state: 'loading' | 'done'; url: string | null }>({ state: photo ? 'loading' : 'done', url: null })
  const { hex, name } = best
  useEffect(() => {
    if (!photo) return
    let alive = true
    void startFgOutfit(photo, { hex, name }).then((url) => { if (alive) setOutfit({ state: 'done', url }) })
    return () => { alive = false }
  }, [photo, hex, name])

  return (
    <div className="fgcr">
      <section className="fgcr-photo">
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="내 사진" />
        )}
        {outfit.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={outfit.url} className="fgcr-outfit" src={outfit.url} alt={`${name} 옷을 입은 내 사진`} />
        )}
        {outfit.state === 'loading' && <p className="fgcr-status" role="status"><RefreshCw className="pg-spin" size={18} strokeWidth={1.8} aria-hidden="true" />추천 색 옷을 입히는 중이에요</p>}
        {outfit.url && <p className="fgcr-status">AI가 {name} 옷을 입힌 사진이에요</p>}
      </section>
      <section className="fgcr-main">
        <header className="fgcr-head">
          <p className="fgcr-kicker">나의 퍼스널 컬러</p>
          <div><h2>{px.color.typeNames[d.typeId]}</h2><span>{px.color.undertone[d.undertone]}</span></div>
        </header>
        <div className="fgcr-best" style={{ '--c': hex, '--ink': readableInk(hex) } as CSSProperties}>
          <span>나에게 추천하는 색</span>
          <strong>{name}</strong>
          <p>{best.line}</p>
        </div>
        <div className="fgcr-why">
          <section>
            <h3>왜 이 색일까요?</h3>
            <p>{story.summary}</p>
          </section>
          <ul className="fgcr-gauges">
            {GAUGES.map((key) => (
              <li key={key}><b>{px.color.gauges[key].label}</b><span>{px.color.gauges[key].low}</span><i><u style={{ left: `${d.scores[key]}%` }} /></i><span>{px.color.gauges[key].high}</span></li>
            ))}
          </ul>
        </div>
        <div className="fgcr-more">
          <Chips title="함께 어울리는 색" list={best.others} />
          <Chips title="피하면 좋은 색" list={best.avoid} />
        </div>
        <p className="fgcr-note">AI가 사진 한 장으로 본 참고용 진단이에요. 조명과 화장에 따라 달라질 수 있어요.</p>
      </section>
    </div>
  )
}
