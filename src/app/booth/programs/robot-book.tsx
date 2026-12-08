'use client'

// 로봇판 결과 — 화면 가득 펼친 옛 책 한 권(2026-12-09 사용자 지시: 오른쪽에 한정하지 말고, 로봇 얼굴이 안 보여도 되니
// 책처럼 펼쳐 장을 넘기며 본다 · 넘어갈 때 넘어가는 애니메이션). 관상 · 사주 · 손금 셋 다 같은 책.
//   두 쪽씩 펼친다(왼쪽 = 짝수 쪽, 오른쪽 = 홀수 쪽). 다음 장: 오른쪽 장이 책등을 축으로 왼쪽으로 넘어가고(앞면 = 지금 오른쪽 쪽, 뒷면 = 다음 왼쪽 쪽),
//   그 아래 다음 오른쪽 쪽이 드러난다. 이전 장은 거꾸로. 쪽 몸은 관상 · 손금 풀이 쪽(facePage · palmPage)을 그대로 쓴다(.pg-split > .pg-panel 모양 그대로).
//   책장을 누르면(오른쪽 → 다음, 왼쪽 → 이전) 넘어가고, 아래 줄에 처음으로 · 이전 · 쪽수 · 다음 장(마지막 장은 인쇄하기).
// 모양은 robot.css(rb-book).
import { ChevronLeft, ChevronRight, Home, Printer } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type AnimationEvent, type ReactNode } from 'react'
import { PanelHead } from './ui'

export interface BookPage {
  key: string
  /** 쪽 칸(.pg-split)에 붙일 이름 — 관상 · 손금 풀이 쪽은 그쪽 CSS 를 그대로 받는다 */
  className?: string
  title?: string
  eyebrow?: string
  body: ReactNode
}

/** 한 쪽 — 넘치면 줄 간격부터 좁히고(data-tight 1~3, face.css · palm.css), 그래도 넘치면 통째로 줄인다(자르지 않는다) */
function Sheet({ page, side, no }: { page: BookPage | undefined; side: 'left' | 'right'; no: number }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = ref.current
    if (!panel) return
    const fit = () => {
      delete panel.dataset.tight
      panel.style.removeProperty('zoom')
      for (let level = 1; level <= 3 && panel.scrollHeight > panel.clientHeight + 1; level++) panel.dataset.tight = String(level)
      if (panel.scrollHeight > panel.clientHeight + 1) panel.style.setProperty('zoom', String(Math.max(0.72, panel.clientHeight / panel.scrollHeight)))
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
      <span className="rb-sheet-no" aria-hidden="true">{no + 1}</span>
    </div>
  )
}

export function RobotBook({ pages, label, onHome, onPrint }: {
  pages: BookPage[]
  /** 책 이름(읽기 도구용) */
  label: string
  onHome: () => void
  onPrint: () => void
}) {
  const spreads = Math.ceil(pages.length / 2)
  const [spread, setSpread] = useState(0)
  /** 넘기는 중인 장 — 1 다음, -1 이전 */
  const [flip, setFlip] = useState<1 | -1 | null>(null)
  const go = (dir: 1 | -1) => {
    if (flip) return
    const next = spread + dir
    if (next < 0 || next >= spreads) return
    setFlip(dir)
  }
  // 장 자체의 넘김이 끝났을 때만 — 그늘(::after) 애니메이션의 끝도 이 장으로 올라와, 한 번 넘길 때 여러 장이 넘어갔다
  const landed = (e: AnimationEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !flip) return
    setSpread((n) => n + flip); setFlip(null)
  }
  const at = (i: number, side: 'left' | 'right') => <Sheet key={pages[i]?.key ?? `blank-${i}`} page={pages[i]} side={side} no={i} />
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
      <nav className="rb-book-nav">
        <button type="button" className="pg-btn pg-btn--line" onClick={onHome}><Home size={20} />처음으로</button>
        <div className="rb-book-turn">
          <button type="button" className="pg-btn pg-btn--line" onClick={() => go(-1)} disabled={s === 0 || Boolean(flip)}><ChevronLeft size={20} />이전 장</button>
          <span className="rb-book-count">{s + 1} / {spreads}</span>
          {last
            ? <button type="button" className="pg-btn pg-btn--accent" onClick={onPrint} disabled={Boolean(flip)}><Printer size={20} />인쇄하기</button>
            : <button type="button" className="pg-btn pg-btn--accent" onClick={() => go(1)} disabled={Boolean(flip)}>다음 장<ChevronRight size={20} /></button>}
        </div>
      </nav>
    </div>
  )
}
