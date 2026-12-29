'use client'

// 사진 프린터(DS620)에 남은 인화 장수 — 앱이 USB 로 직접 묻는다(tools/booth-app/app/dnp-media.ps1, 2026-12-24 사용자 「가능한 인화 장수만 표시」).
// 1분마다 다시 묻는다(앱이 인쇄 중 · 인쇄 뒤 60초는 묻지 않고 마지막 값을 준다). 못 물으면 left 는 null, why 에 이유
// (2026-12-24 사용자 「인화 가능 — 만 나오는데 왜?」 — 이유를 화면 · 상황판에서 보이게).
//
// 화면의 장수는 4x6 기준이다(2026-12-25 사용자 확인). 짐플렉스 롤은 6x8(새 롤 200)이고 프린터는 6x8 한 칸을 1로 센다 —
// 4x6 는 한 칸에 두 장(반 칸씩)이라 프린터 숫자 × 2 가 실제로 뽑을 수 있는 장수다.
// 근거: 12/24 17:45 쯤 새 롤(200) → 그 뒤 4x6 136장 → 12/25 0시 프린터 133(= 200 − 136/2).
// 4x6 롤(새 롤 400)이면 프린터 숫자가 곧 장수라 그대로 둔다.
// 숫자가 바뀔 때마다 상황판 기록(인화지)에 남기고, 크게 오르면 「롤 교체」로 적는다 — 다음엔 기록만으로 맞는지 볼 수 있게.

import { useCallback, useEffect, useRef, useState } from 'react'
import { getBoothShell, type PrinterMedia } from '@/lib/photobooth/booth-shell'
import { noteAct } from '@/lib/ops-monitor/acts-client'

/** 이만큼 아래면 빨갛게 — 롤 갈 준비(4x6 장수) */
export const PAPER_LOW = 50

/** 프린터가 센 숫자 하나가 4x6 몇 장인가 — 4x6 롤(새 롤 DS620 400 · DS-RX1 700)이면 1, 6x8 롤(200 · 350) · 모르면 2 */
export function sheetsPerCount(full: number | null | undefined): 1 | 2 {
  return full === 400 || full === 700 ? 1 : 2
}

/** 프린터 대답 → 4x6 로 뽑을 수 있는 장수 */
export function printableSheets(m: Pick<PrinterMedia, 'left' | 'full'>): number | null {
  return typeof m.left === 'number' ? m.left * sheetsPerCount(m.full) : null
}

export interface PrinterPaper {
  left: number | null
  /** 프린터가 말한 그대로 — 남은 숫자 · 새 롤 숫자(모르면 null) */
  raw: { count: number; full: number | null } | null
  /** 장수를 모를 때 이유(확인 중이면 '확인 중') */
  why: string | null
  /** 지금 바로 다시 묻기 */
  recheck: () => void
}

export function usePrinterPaper(enabled = true): PrinterPaper {
  const [left, setLeft] = useState<number | null>(null)
  const [why, setWhy] = useState<string | null>('확인 중')
  const [raw, setRaw] = useState<PrinterPaper['raw']>(null)
  const askRef = useRef<(force?: boolean) => void>(() => undefined)
  /** 지난번 프린터 숫자 — 바뀐 때만 기록에 적는다 */
  const lastRaw = useRef<number | null>(null)
  useEffect(() => {
    if (!enabled) return
    const shell = getBoothShell()
    let alive = true
    if (!shell) { askRef.current = () => undefined; queueMicrotask(() => alive && setWhy('브라우저에서는 프린터에 물을 수 없어요(앱에서만 보여요).')); return () => { alive = false } }
    if (!shell.printerMedia) { askRef.current = () => undefined; queueMicrotask(() => alive && setWhy('앱이 예전 버전이에요. 앱을 업데이트해 주세요.')); return () => { alive = false } }
    const ask = (force = false) => {
      shell.printerMedia?.(force).then((m) => {
        if (!alive || !m) return
        if (m.ok && typeof m.left === 'number') {
          const sheets = printableSheets(m) as number
          const prev = lastRaw.current
          if (prev !== m.left) {
            const per = sheetsPerCount(m.full)
            const raw = `프린터 ${m.left}${m.full ? ` / 새 롤 ${m.full}` : ''}${per === 2 ? ' · 6x8 한 칸에 4x6 두 장' : ''}`
            if (prev !== null && m.left - prev >= 20) noteAct('paper', true, `롤 교체 — 인화 가능 ${prev * per} → ${sheets}장(${raw})`)
            else noteAct('paper', true, `인화 가능 ${sheets}장(${raw})`)
            lastRaw.current = m.left
          }
          setLeft(sheets); setWhy(null); setRaw({ count: m.left, full: m.full })
        }
        else if (!m.busy) { setLeft(null); setWhy(m.error || '프린터가 대답하지 않았어요.') } // 인쇄 중이라 못 물었으면 보이던 값을 그대로 둔다
      }).catch((e: unknown) => { if (alive) { setLeft(null); setWhy(e instanceof Error ? e.message : '앱에 묻지 못했어요.') } })
    }
    askRef.current = ask
    ask()
    const timer = window.setInterval(() => ask(), 60_000)
    return () => { alive = false; window.clearInterval(timer) }
  }, [enabled])
  const recheck = useCallback(() => askRef.current(true), [])
  return { left, raw: left === null ? null : raw, why: left === null ? why : null, recheck }
}

export function usePrinterLeft(enabled = true): number | null {
  return usePrinterPaper(enabled).left
}
