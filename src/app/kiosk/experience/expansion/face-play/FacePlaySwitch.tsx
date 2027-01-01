'use client'

// 얼굴 놀이 — 고른 놀이를 연다(주소 game= · 관리자 창, fp-game.ts). 데모에서는 숫자 키 1~5 로 바꾼다

import dynamic from 'next/dynamic'
import { useEffect } from 'react'
import { FACE_PLAYS } from '@/lib/kiosk/expansion/face-play/common'
import { useFit } from '../face-value/fv-fit'
import { useFacePlay, writeFacePlay } from './fp-game'
import './face-play.css'

const Act = dynamic(() => import('./PlayAct'), { ssr: false })
const Duo = dynamic(() => import('./PlayDuo'), { ssr: false })
const Yeom = dynamic(() => import('./PlayYeom'), { ssr: false })
const Smile = dynamic(() => import('./PlaySmile'), { ssr: false })
const Lie = dynamic(() => import('./PlayLie'), { ssr: false })
const SCREENS = { act: Act, duo: Duo, yeom: Yeom, smile: Smile, lie: Lie }

export default function FacePlaySwitch() {
  const game = useFacePlay()
  const { box, fit } = useFit()
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('demo')) return
    const press = (e: KeyboardEvent) => {
      const p = FACE_PLAYS[Number(e.key) - 1]
      if (!p || document.querySelector('[role="dialog"]') || e.metaKey || e.ctrlKey || e.altKey) return
      writeFacePlay(p.id, false)
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  const Screen = SCREENS[game ?? 'act']
  return <div className="fp-fit" ref={box}>{fit && game && <Screen key={game} fit={fit} />}</div>
}
