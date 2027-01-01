'use client'

// 「화면 디자인」 — 얼굴값이 이 키오스크에서 쓸 디자인. 누르면 뒤의 손님 화면이 바로 바뀐다.

import { useState } from 'react'
import { FACE_DESIGNS, useFaceDesign, writeFaceDesign } from '@/app/kiosk/experience/expansion/face-value/fv-design'
import './face-design-row.css'

export function FaceDesignRow() {
  const now = useFaceDesign()
  const [kept, setKept] = useState(true)
  return (
    <section className="upd-row fdr" aria-label="화면 디자인">
      <div>
        <b>화면 디자인</b>
        {!kept && <span role="alert">이 기기에 저장하지 못했어요. 앱을 다시 켜면 전 디자인으로 돌아가요.</span>}
      </div>
      <div className="fdr-list">
        {FACE_DESIGNS.map((d) => <button key={d.id} type="button" className="rt-btn" aria-pressed={now === d.id} onClick={() => setKept(writeFaceDesign(d.id))}>{d.name}</button>)}
      </div>
    </section>
  )
}
