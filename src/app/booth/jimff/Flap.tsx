'use client'

// 큰 글자판 — 2026-12-18 레드필름 통일세트(B2B PJ-2612-16 · 05_디자인출력물_최종_v3)로 갈아엎었다.
// 예전 플랩 전광판(기계 사진 판이 넘어가는 것)과 같은 이름 · 같은 인자를 쓴다 — 무대 · 터치 화면이 그대로 부른다.
//  · 글자 하나는 크림색 종이 질감 면 + 짙은 빨강 입체 + 가는 크림 테두리(백월 「JIMFFLEX」 글자). red 칸은 금색 면.
//  · 값이 바뀌면 그 글자만 아래에서 튀어 오른다(spin 이 있으면 왼쪽부터 차례로). 값이 같으면 가만히 선다.
//  · turn 이 바뀌면 같은 글자로 한 번 더 튀어 오른다(작은 로고가 10초마다).
// React 로만 그린다 — 캔버스 · 사진 판을 쓰지 않아 부스 PC 가 가볍다.

import type { CSSProperties } from 'react'

type Tone = 'ink' | 'red'

interface TileProps {
  value: string
  tone?: Tone
  /** 0 이면 짧게 튄다(숫자 세기), 있으면 길게 튄다 */
  spin?: number
  /** 이만큼 기다렸다가 튀어 오른다(ms) */
  delay?: number
  /** 튀어 오르는 시간(ms) */
  settle?: number
  /** 값이 그대로여도 이 수가 바뀌면 다시 튀어 오른다 */
  turn?: number
  /** 가로로 긴 판 한 장(포즈 이름) */
  wide?: boolean
  /** 글자 크기 — 칸 높이에 대한 비율 */
  glyph?: number
  /** 예전 사진 판의 좌우 뒤집기 · 어둡기 — 이제 쓰지 않는다(부르는 쪽 호환) */
  mirror?: boolean
  dim?: number
  className?: string
}

export function FlapTile({ value, tone = 'ink', spin = 0, delay = 0, settle, turn = 0, wide = false, glyph, className = '' }: TileProps) {
  const ms = settle ?? (spin ? 620 : 340)
  const text = value === ' ' ? '\u00a0' : value
  const style = { '--g': glyph ?? (wide ? 0.5 : 0.8), '--pop-ms': `${ms}ms`, '--pop-delay': `${delay}ms` } as CSSProperties
  return (
    <span className={`jc-flap ${className}`} data-tone={tone} data-wide={wide || undefined} data-shown={value} aria-hidden="true" style={style}>
      {/* key 가 바뀌면 새로 그려져 애니메이션이 처음부터 돈다 */}
      <span key={`${value}|${turn}`} className="jc-glyph" data-c={text}><em>{text}</em></span>
    </span>
  )
}

/**
 * 글자판 — rows 는 줄마다의 글자. 왼쪽 위부터 차례로 튀어 오른다.
 * red: 금색 칸 번호(0부터, 줄을 이어 센다). 기본은 없음(백월 로고처럼 모두 크림)
 */
export function FlapBoard({ rows, tile, spin = 5, turn = 0, red, className = '', label }: { rows: string[]; tile: number; spin?: number; turn?: number; red?: number[]; className?: string; label?: string }) {
  const reds = red ?? []
  let at = 0
  return (
    <div className={`jc-board ${className}`} role="img" aria-label={label ?? rows.join(' ').trim()} style={{ '--flap-h': `${tile}px` } as CSSProperties}>
      {rows.map((row, r) => (
        <div className="jc-board-row" key={r}>
          {row.split('').map((c, i) => {
            const n = at++
            return <FlapTile key={i} value={c} tone={reds.includes(n) ? 'red' : 'ink'} spin={spin} delay={spin ? n * 55 : 0} turn={turn} />
          })}
        </div>
      ))}
    </div>
  )
}

/** 로고 두 줄(4칸씩) */
export const LOGO_ROWS = ['JIMF', 'FLEX']

const RF = '/assets/booth-programs/jimff/redfilm/'
/** 불꽃 하나 — 그림(a 큰 것 · b · c · d 작은 것), 가운데 자리(px), 폭(px), 반짝임 시작 늦춤(초) */
export type Burst = [kind: 'a' | 'b' | 'c' | 'd', x: number, y: number, size: number, delay: number]
/** 무대(1920×1080) — 가운데 내용을 피해 모서리 · 틈에만 */
export const STAGE_BURSTS: Burst[] = [
  ['b', 238, 1010, 120, 0], ['d', 1720, 176, 92, 1.4], ['c', 1700, 1012, 118, 2.3], ['d', 728, 168, 70, 3.1],
]

/**
 * 레드필름 틀 — 양옆 커튼 기둥 · 위 전구 장식 띠 · 금빛 불꽃(백월 D1 에서 오린 그림). 내용 위에 얹히고 누르는 것을 막지 않는다.
 * 그림을 못 받아도 바탕(붉은 벨벳)만으로 화면이 선다.
 */
export function RedFilm({ bursts = STAGE_BURSTS }: { bursts?: Burst[] }) {
  return (
    <div className="jc-decor" aria-hidden="true">
      {bursts.map(([kind, x, y, size, delay], i) => (
        <i key={i} className="rf-burst" data-b={kind} style={{ left: x, top: y, '--s': size, animationDelay: `${-delay}s` } as CSSProperties} />
      ))}
      <i className="rf-curtain" data-side="l" />
      <i className="rf-curtain" data-side="r" />
      <i className="rf-valance" />
    </div>
  )
}

/** 「주관 | 제천국제음악영화제」 — 백월 아래 로고(크림) */
export function HostMark({ className = '' }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`rf-host ${className}`} src={`${RF}host.webp`} alt="주관 제천국제음악영화제" draggable={false} />
}
