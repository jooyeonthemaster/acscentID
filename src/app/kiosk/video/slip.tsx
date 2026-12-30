'use client'
/* eslint-disable @next/next/no-img-element -- 화면에서 그린 영수증(data: 그림) */

// 결과 장면 영수증 — 길잡이 옆 프린터 입구(검은 띠)에서 종이가 내려온다(COLOR! 의 결과와 같은 모양, stage.css .kv-slip). NEXT! · TAROT! 가 같이 쓴다.
// 화면 것은 QR 없이 한 번만 그리고, QR 은 「영수증 출력」을 누를 때 KxReceiptSheet 가 붙인다. 길면 손으로 올려 본다.

import { useEffect, useState } from 'react'
import { KIOSK_LANGS, type KioskLang } from '@/lib/kiosk/i18n'
import { renderKxReceipt, type KxReceipt } from '@/app/kiosk/experience/kx-receipt'
import { rectStyle, type KxRect } from './stage'

/** of: 결과가 바뀌면 달라지는 값 — 같으면 다시 그리지 않는다 */
export function VideoSlip({ rect, of, lang, label, make }: { rect: KxRect; of: string; lang: KioskLang; label: string; make: () => KxReceipt | Promise<KxReceipt> }) {
  const [slip, setSlip] = useState<{ of: string; url: string } | null>(null)
  const ready = slip?.of === of
  useEffect(() => {
    if (ready) return
    let alive = true
    void (async () => {
      const locale = KIOSK_LANGS.find((l) => l.id === lang)?.htmlLang ?? 'ko'
      const when = new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
      const image = await renderKxReceipt(await make(), null, when)
      if (alive) setSlip({ of, url: image.dataUrl })
    })().catch((error) => console.error('[kiosk] 영수증을 그리지 못했습니다:', error))
    return () => { alive = false }
  }, [ready, of, lang, make])
  return (
    <figure className="kv-slip" style={rectStyle(rect)} aria-label={label}>
      <i className="kv-slip-slot" aria-hidden="true" />
      <div className="kv-slip-paper">
        {ready ? <div className="kv-slip-roll"><img src={slip.url} alt="" draggable={false} /></div> : <span className="kv-slip-wait" aria-hidden="true"><i /><i /><i /></span>}
      </div>
    </figure>
  )
}
