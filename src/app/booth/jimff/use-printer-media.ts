'use client'

// 사진 프린터(DS620)에 남은 인화 장수 — 앱이 USB 로 직접 묻는다(tools/booth-app/app/dnp-media.ps1, 2026-12-24 사용자 「가능한 인화 장수만 표시」).
// 1분마다 다시 묻는다(앱이 인쇄 중 · 인쇄 뒤 60초는 묻지 않고 마지막 값을 준다). 못 물으면 left 는 null, why 에 이유
// (2026-12-24 사용자 「인화 가능 — 만 나오는데 왜?」 — 이유를 화면 · 상황판에서 보이게).

import { useCallback, useEffect, useRef, useState } from 'react'
import { getBoothShell } from '@/lib/photobooth/booth-shell'

/** 이만큼 아래면 빨갛게 — 롤 갈 준비 */
export const PAPER_LOW = 50

export interface PrinterPaper {
  left: number | null
  /** 장수를 모를 때 이유(확인 중이면 '확인 중') */
  why: string | null
  /** 지금 바로 다시 묻기 */
  recheck: () => void
}

export function usePrinterPaper(enabled = true): PrinterPaper {
  const [left, setLeft] = useState<number | null>(null)
  const [why, setWhy] = useState<string | null>('확인 중')
  const askRef = useRef<(force?: boolean) => void>(() => undefined)
  useEffect(() => {
    if (!enabled) return
    const shell = getBoothShell()
    let alive = true
    if (!shell) { askRef.current = () => undefined; queueMicrotask(() => alive && setWhy('브라우저에서는 프린터에 물을 수 없어요(앱에서만 보여요).')); return () => { alive = false } }
    if (!shell.printerMedia) { askRef.current = () => undefined; queueMicrotask(() => alive && setWhy('앱이 예전 버전이에요. 앱을 업데이트해 주세요.')); return () => { alive = false } }
    const ask = (force = false) => {
      shell.printerMedia?.(force).then((m) => {
        if (!alive || !m) return
        if (m.ok && typeof m.left === 'number') { setLeft(m.left); setWhy(null) }
        else if (!m.busy) { setLeft(null); setWhy(m.error || '프린터가 대답하지 않았어요.') } // 인쇄 중이라 못 물었으면 보이던 값을 그대로 둔다
      }).catch((e: unknown) => { if (alive) { setLeft(null); setWhy(e instanceof Error ? e.message : '앱에 묻지 못했어요.') } })
    }
    askRef.current = ask
    ask()
    const timer = window.setInterval(() => ask(), 60_000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [enabled])
  const recheck = useCallback(() => askRef.current(true), [])
  return { left, why: left === null ? why : null, recheck }
}

export function usePrinterLeft(enabled = true): number | null {
  return usePrinterPaper(enabled).left
}
