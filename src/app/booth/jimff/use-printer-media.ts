'use client'

// 사진 프린터(DS620)에 남은 인화 장수 — 앱이 USB 로 직접 묻는다(tools/booth-app/app/dnp-media.ps1, 2026-12-24 사용자 「가능한 인화 장수만 표시」).
// 1분마다 다시 묻는다(앱이 인쇄 중 · 인쇄 뒤 60초는 묻지 않고 마지막 값을 준다). 브라우저 · 예전 앱 · 프린터를 못 찾으면 null.

import { useEffect, useState } from 'react'
import { getBoothShell } from '@/lib/photobooth/booth-shell'

/** 이만큼 아래면 빨갛게 — 롤 갈 준비 */
export const PAPER_LOW = 50

export function usePrinterLeft(enabled = true): number | null {
  const [left, setLeft] = useState<number | null>(null)
  useEffect(() => {
    const shell = getBoothShell()
    if (!enabled || !shell?.printerMedia) return
    let alive = true
    const ask = () => {
      shell.printerMedia?.().then((m) => {
        if (!alive || !m) return
        if (m.ok && typeof m.left === 'number') setLeft(m.left)
        else if (!m.busy) setLeft(null) // 인쇄 중이라 못 물었으면 보이던 값을 그대로 둔다
      }).catch(() => undefined)
    }
    ask()
    const timer = window.setInterval(ask, 60_000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [enabled])
  return left
}
