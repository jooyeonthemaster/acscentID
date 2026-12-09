'use client'

// 로봇판 결과 — 화면 가득 펼친 옛 책 한 권(2026-12-09 사용자 지시: 오른쪽에 한정하지 말고, 로봇 얼굴이 안 보여도 되니
// 책처럼 펼쳐 장을 넘기며 본다 · 넘어갈 때 넘어가는 애니메이션). 관상 · 사주 · 손금 셋 다 같은 책.
//   두 쪽씩 펼친다(왼쪽 = 짝수 쪽, 오른쪽 = 홀수 쪽). 다음 장: 오른쪽 장이 책등을 축으로 왼쪽으로 넘어가고(앞면 = 지금 오른쪽 쪽, 뒷면 = 다음 왼쪽 쪽),
//   그 아래 다음 오른쪽 쪽이 드러난다. 이전 장은 거꾸로. 쪽 몸은 관상 · 손금 풀이 쪽(facePage · palmPage)을 그대로 쓴다(.pg-split > .pg-panel 모양 그대로).
//   책장을 누르면(오른쪽 → 다음, 왼쪽 → 이전) 넘어가고, 아래 줄에 처음으로 · 이전 · 쪽수 · 다음 장(마지막 장은 인쇄하기).
// 모양은 robot.css(rb-book).
import { ChevronLeft, ChevronRight, Home, Printer } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type AnimationEvent, type ReactNode } from 'react'
import { PanelHead } from './ui'

export interface BookPage {
  key: string
  /** 쪽 칸(.pg-split)에 붙일 이름 — 관상 · 손금 풀이 쪽은 그쪽 CSS 를 그대로 받는다 */
  className?: string
  title?: string
  eyebrow?: string
  body: ReactNode
  /** 이 쪽을 펼쳤을 때 로봇이 읽을 문장 — 쪽에 적힌 그대로(robot-narration.ts · robot-say.ts) */
  say?: string[]
}

/** 한 쪽 — 넘치면 줄 간격부터 좁히고(data-tight 1~3, face.css · palm.css), 그래도 넘치면 통째로 줄인다(자르지 않는다) */
function Sheet({ page, side, no, hint = false }: { page: BookPage | undefined; side: 'left' | 'right'; no: number; /** 쪽 번호 자리에 「눌러서 넘기기 ›」(첫 펼침 오른쪽, 한 번 넘기기 전까지) */ hint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = ref.current
    if (!panel) return
    const fit = () => {
      delete panel.dataset.tight
      panel.style.removeProperty('zoom')
      for (let level = 1; level <= 3 && panel.scrollHeight > panel.clientHeight + 1; level++) panel.dataset.tight = String(level)
      // 통째로 줄이기 — 줄인 뒤 다시 재서 몇 번 더(글이 줄어들며 줄바꿈이 바뀐다). 0.9 에서 멈추던 것이 관상 五(입과 턱)를 아래로 자르고 있었다(12/09 실기)
      let zoom = 1
      for (let i = 0; i < 5 && panel.scrollHeight > panel.clientHeight + 1 && zoom > 0.7; i++) {
        zoom = Math.max(0.7, zoom * (panel.clientHeight / panel.scrollHeight) - 0.005)
        panel.style.setProperty('zoom', zoom.toFixed(3))
      }
    }
    fit()
    const timers = [300, 1000].map((ms) => window.setTimeout(fit, ms))
    void document.fonts?.ready.then(fit)
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [page])
  return (
    <div className="rb-sheet" data-side={side}>
      {page ? (
        <div className={`pg-split ${page.className ?? ''}`}>
          <div className="pg-panel" ref={ref}>
            {page.title && <PanelHead title={page.title} eyebrow={page.eyebrow} />}
            {page.body}
          </div>
        </div>
      ) : <div className="rb-sheet-blank" aria-hidden="true">福</div>}
      {hint ? <span className="rb-sheet-turn" aria-hidden="true">눌러서 넘기기 ›</span> : <span className="rb-sheet-no" aria-hidden="true">{no + 1}</span>}
    </div>
  )
}

export function RobotBook({ pages, label, onHome, onPrint, onSpread }: {
  pages: BookPage[]
  /** 펼침이 바뀔 때(처음 열릴 때 0 포함) — 로봇이 그 펼침을 읽어 준다(robot-narration.ts) */
  onSpread?: (spread: number) => void
  /** 책 이름(읽기 도구용) */
  label: string
  onHome: () => void
  onPrint: () => void
}) {
  const spreads = Math.ceil(pages.length / 2)
  const [spread, setSpread] = useState(0)
  /** 넘기는 중인 장 — 1 다음, -1 이전 */
  const [flip, setFlip] = useState<1 | -1 | null>(null)
  /** 손님이 한 번이라도 넘겼나 — 그 전까지 첫 펼침 오른쪽 아래에 「눌러서 넘기기 ›」(2026-12-09 검토 R1-12) */
  const [turned, setTurned] = useState(false)
  /** 마지막 펼침에서 오른쪽 장을 누르면 「인쇄하기」가 커졌다 돌아온다(검토 R1-21 — 아무 반응이 없어 고장인지 헷갈렸다) */
  const [nudge, setNudge] = useState(0)
  useEffect(() => {
    if (!nudge) return
    const t = window.setTimeout(() => setNudge(0), 700)
    return () => window.clearTimeout(t)
  }, [nudge])
  const spreadSeen = useRef(onSpread)
  useEffect(() => { spreadSeen.current = onSpread })
  useEffect(() => { spreadSeen.current?.(spread) }, [spread])
  const go = (dir: 1 | -1) => {
    if (flip) return
    const next = spread + dir
    if (dir === 1 && next >= spreads) { setNudge((n) => n + 1); return }
    if (next < 0 || next >= spreads) return
    if (dir === 1) setTurned(true)
    setFlip(dir)
  }
  // 장 자체의 넘김이 끝났을 때만 — 그늘(::after) 애니메이션의 끝도 이 장으로 올라와, 한 번 넘길 때 여러 장이 넘어갔다
  const landed = (e: AnimationEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !flip) return
    setSpread((n) => n + flip); setFlip(null)
  }
  const at = (i: number, side: 'left' | 'right') => <Sheet key={pages[i]?.key ?? `blank-${i}`} page={pages[i]} side={side} no={i} hint={!turned && i === 1 && spreads > 1} />
  const s = spread
  // 넘기는 동안 바닥에 깔린 쪽 — 다음: 왼쪽은 그대로 · 오른쪽은 다음 장의 오른쪽 / 이전: 왼쪽은 앞 장의 왼쪽 · 오른쪽은 그대로
  const left = flip === -1 ? at(2 * (s - 1), 'left') : at(2 * s, 'left')
  const right = flip === 1 ? at(2 * (s + 1) + 1, 'right') : at(2 * s + 1, 'right')
  const last = s >= spreads - 1
  return (
    <div className="rb-book" role="region" aria-label={label} data-flipping={flip ? '' : undefined}>
      <div className="rb-book-body">
        <div className="rb-book-half rb-book-half--left" onClick={() => go(-1)}>{left}</div>
        <div className="rb-book-half rb-book-half--right" onClick={() => go(1)}>{right}</div>
        {flip && (
          <div key={`${s}-${flip}`} className={`rb-leaf rb-leaf--${flip === 1 ? 'next' : 'prev'}`} onAnimationEnd={landed}>
            <div className="rb-leaf-face rb-leaf-front">{flip === 1 ? at(2 * s + 1, 'right') : at(2 * s, 'left')}</div>
            <div className="rb-leaf-face rb-leaf-back">{flip === 1 ? at(2 * s + 2, 'left') : at(2 * s - 1, 'right')}</div>
          </div>
        )}
        <i className="rb-book-spine" aria-hidden="true" />
      </div>
      {/* 이전 장은 왼쪽 끝, 처음으로는 가운데, 다음 장(마지막은 인쇄하기)은 오른쪽 끝 — 넘기는 방향대로(2026-12-09 사용자 지시, 세 프로그램 공통) */}
      <nav className="rb-book-nav">
        <button type="button" className="pg-btn pg-btn--line rb-book-prev" onClick={() => go(-1)} disabled={s === 0 || Boolean(flip)}><ChevronLeft size={20} />이전 장</button>
        <button type="button" className="pg-btn pg-btn--line rb-book-home" onClick={onHome}><Home size={20} />처음으로</button>
        <div className="rb-book-turn">
          <span className="rb-book-count">{s + 1} / {spreads}</span>
          {last
            ? <button type="button" className="pg-btn pg-btn--accent" onClick={onPrint} disabled={Boolean(flip)} data-nudge={nudge ? nudge % 2 : undefined}><Printer size={20} />인쇄하기</button>
            : <button type="button" className="pg-btn pg-btn--accent" onClick={() => go(1)} disabled={Boolean(flip)}>다음 장<ChevronRight size={20} /></button>}
        </div>
      </nav>
    </div>
  )
}
