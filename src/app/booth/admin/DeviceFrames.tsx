'use client'

// 「프로그램 설정」(기본 포토부스 · IDOL!) 프레임 — 이 부스 · 이 모드에서 보일 프레임만 고른다(끈 것은 이 기기에만 저장, src/lib/booth/device-look.ts).
// 목록은 관리자 웹에 등록된 켜진 프레임(서버 is_active). 등록 · 삭제는 관리자 웹에서.
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { useProgramLook, writeProgramLook } from '@/lib/booth/device-look'

interface Frame { id: string; title: string; thumbnail_url: string; is_active: boolean; category: string }

export function DeviceFrames({ mode }: { mode: string }) {
  const look = useProgramLook(mode)
  const hidden = look.hiddenFrames ?? []
  const [frames, setFrames] = useState<Frame[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    fetch('/api/screen-backgrounds/frames', { cache: 'no-store', signal: AbortSignal.timeout(12000) })
      .then(async (response) => {
        const data = await response.json().catch(() => null) as { frames?: Frame[]; error?: string } | null
        if (!response.ok || !Array.isArray(data?.frames)) throw new Error(data?.error || '프레임 목록을 불러오지 못했어요.')
        if (alive) setFrames(data.frames.filter((f) => f.is_active))
      })
      .catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : '프레임 목록을 불러오지 못했어요.') })
    return () => { alive = false }
  }, [])

  const toggle = (id: string) => {
    try {
      writeProgramLook(mode, { hiddenFrames: hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id] })
      setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : '저장하지 못했어요.') }
  }

  return (
    <section className="bad-frames" aria-label="프레임">
      <div className="bad-frames-head">
        <b>프레임</b>
        <span>{frames ? `${frames.length - frames.filter((f) => hidden.includes(f.id)).length} / ${frames.length}개 보임 · 눌러서 켜고 끄기` : error ? '' : '불러오는 중…'}</span>
      </div>
      {error && <p className="bad-error" role="alert">{error}</p>}
      {frames && (
        <div className="bad-frames-grid">
          {frames.map((f) => {
            const on = !hidden.includes(f.id)
            return (
              <button key={f.id} type="button" aria-pressed={on} onClick={() => toggle(f.id)} title={f.title}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.thumbnail_url} alt="" loading="lazy" decoding="async" />
                <i aria-hidden="true">{on && <Check size={14} strokeWidth={3} />}</i>
                <span>{f.title}</span>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
