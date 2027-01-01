'use client'

// 얼굴값 — 고른 디자인을 연다(fv-design). 그래픽이 안 되는 기기는 무엇을 골라도 잉크판. 데모에서는 숫자 키 1~5 로 바꾼다

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { canFx } from './fx/can-fx'
import { useFit } from './fv-fit'
import './face-value.css'
import { FACE_DESIGNS, useFaceDesign, writeFaceDesign } from './fv-design'

const Ink = dynamic(() => import('./FaceValueMode'), { ssr: false })
const Fx = dynamic(() => import('./fx/FaceValueFx'), { ssr: false })

export default function FaceValueSwitch() {
  const design = useFaceDesign()
  const [able] = useState(canFx)
  const { box, fit } = useFit()
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('demo')) return
    // 관리자 창에서 비밀번호를 치는 동안은 바꾸지 않는다
    const press = (e: KeyboardEvent) => { const d = FACE_DESIGNS[Number(e.key) - 1]; if (d && !document.querySelector('[role="dialog"]') && !e.metaKey && !e.ctrlKey && !e.altKey) writeFaceDesign(d.id) }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  return <div className="fv-fit" ref={box}>{!design || !fit ? null : design === 'ink' || !able ? <Ink fit={fit} /> : <Fx key={design} look={design} fit={fit} />}</div>
}
