'use client'

// 「놀이」 — 얼굴 놀이 다섯 중 이 키오스크에서 열 것. 누르면 뒤의 손님 화면이 바로 바뀐다.

import { useState } from 'react'
import { FACE_PLAYS } from '@/lib/kiosk/expansion/face-play/common'
import { useFacePlay, writeFacePlay } from '@/app/kiosk/experience/expansion/face-play/fp-game'
import './face-design-row.css'

export function FacePlayRow() {
  const now = useFacePlay()
  const [kept, setKept] = useState(true)
  return (
    <section className="upd-row fdr" aria-label="놀이">
      <div>
        <b>놀이</b>
        {!kept && <span role="alert">이 기기에 저장하지 못했어요. 앱을 다시 켜면 전 놀이로 돌아가요.</span>}
      </div>
      <div className="fdr-list">
        {FACE_PLAYS.map((p) => <button key={p.id} type="button" className="rt-btn" aria-pressed={now === p.id} onClick={() => setKept(writeFacePlay(p.id))}>{p.name}</button>)}
      </div>
    </section>
  )
}
