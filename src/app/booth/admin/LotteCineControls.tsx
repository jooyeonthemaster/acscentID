'use client'

// 롯데시네마 사주 + 손금(lotte-cine-saju-palm) 이 부스 설정 — 관리자 「이 프로그램 설정」. 이 기기에만 저장(src/lib/booth/lotte-cine/settings.ts), 다음 손님부터
import { useState } from 'react'
import { readLotteStored, writeLotteSettings, type LotteSettings } from '@/lib/booth/lotte-cine/settings'
import '@/components/screen/kiosk-mode-controls.css'

export function LotteCineControls() {
  const [value, setValue] = useState<LotteSettings>(() => readLotteStored())
  const [failed, setFailed] = useState(false)
  const set = (patch: Partial<LotteSettings>) => { if (writeLotteSettings(patch)) { setValue((v) => ({ ...v, ...patch })); setFailed(false) } else setFailed(true) }
  return (
    <section className="kmc" aria-label="사주 · 손금 설정">
      <div className="kmc-head">
        <b>사주 · 손금 카드</b>
        <span>이 부스만 · 다음 손님부터</span>
      </div>
      <div className="kmc-row kmc-row--wide">
        <span>카드 얼굴</span>
        <div className="kmc-seg" role="group" aria-label="카드 얼굴">
          <button type="button" aria-pressed={value.face === 'ai'} onClick={() => set({ face: 'ai' })}>AI 사주 초상</button>
          <button type="button" aria-pressed={value.face === 'photo'} onClick={() => set({ face: 'photo' })}>찍은 사진 그대로</button>
        </div>
      </div>
      <div className="kmc-row kmc-row--wide">
        <span>인화지 QR</span>
        <div className="kmc-seg" role="group" aria-label="인화지 QR">
          <button type="button" aria-pressed={value.printQr} onClick={() => set({ printQr: true })}>켬</button>
          <button type="button" aria-pressed={!value.printQr} onClick={() => set({ printQr: false })}>끔</button>
        </div>
      </div>
      <p className="kmc-note">{value.face === 'ai'
        ? 'AI가 후광 · 구름 · 한복의 새해 초상을 그려요(손님당 한 장 · 기다림 15~20초). 뒤에 선 사람은 빼고 그려요. 초상을 못 받으면 찍은 사진으로 넣어요.'
        : '찍은 사진을 그대로 넣어요(AI 그림 없음). 뒤에 선 사람은 흐리게 해요.'} {value.printQr ? '인화지 오른쪽 아래에 자세한 풀이 QR을 찍어요.' : 'QR은 화면에만 보여요(인화지에는 낙관).'}</p>
      {failed && <p className="kmc-error" role="alert">이 부스에 저장하지 못했어요.</p>}
    </section>
  )
}
