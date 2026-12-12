'use client'

// 포토부스 운영 안내 화면(휴식 · 점검 · 식사 · 운영 종료) — 손님 화면을 통째로 가린다. 미리보기(관리자 창)도 같은 그림.
import { useEffect, useState } from 'react'
import { Coffee, DoorClosed, MessageSquareText, UtensilsCrossed, Wrench } from 'lucide-react'
import { remainText, resumeClock, type BoothNotice, type BoothNoticeKind } from '@/lib/booth/notice'
import './notice.css'

const ICONS: Record<BoothNoticeKind, typeof Coffee> = { break: Coffee, check: Wrench, meal: UtensilsCrossed, closed: DoorClosed, custom: MessageSquareText }
const EYEBROW: Record<BoothNoticeKind, string> = { break: 'BREAK TIME', check: 'MAINTENANCE', meal: 'LUNCH BREAK', closed: 'CLOSED', custom: 'NOTICE' }

/** 1초마다 지금 시각 — 재개 시각이 있을 때만 돈다 */
export function useNow(on: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!on) return
    // 켜지는 순간도 바로 맞춘다(타이머 첫 틱을 0초로)
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    const first = window.setTimeout(() => setNow(Date.now()), 0)
    return () => { window.clearInterval(timer); window.clearTimeout(first) }
  }, [on])
  return now
}

export function NoticeCard({ notice, preview = false }: { notice: BoothNotice; preview?: boolean }) {
  const now = useNow(notice.resumeAt !== null)
  const Icon = ICONS[notice.kind]
  const left = notice.resumeAt !== null ? notice.resumeAt - now : null
  return (
    <div className="bnt-card" data-kind={notice.kind} data-preview={preview || undefined}>
      <p className="bnt-eyebrow">{EYEBROW[notice.kind]}</p>
      <span className="bnt-icon" aria-hidden="true"><Icon strokeWidth={1.4} /></span>
      <h1 className="bnt-title">{notice.title}</h1>
      {notice.message && <p className="bnt-message">{notice.message}</p>}
      {left !== null && (
        left > 0 ? (
          <div className="bnt-timer" role="timer" aria-live="off">
            <b>{remainText(left)}</b>
            <span>후 다시 시작해요 · {resumeClock(notice.resumeAt!)} 재개</span>
          </div>
        ) : (
          <div className="bnt-timer bnt-timer--soon"><span>곧 다시 시작해요</span></div>
        )
      )}
    </div>
  )
}

export function NoticeScreen({ notice }: { notice: BoothNotice }) {
  return (
    <div className="bnt-screen" role="dialog" aria-modal="true" aria-label={notice.title}
      onPointerDown={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
      <NoticeCard notice={notice} />
    </div>
  )
}
