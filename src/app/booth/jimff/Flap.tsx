'use client'

// 플랩 전광판(split-flap) — JIMFFLEX 로고 시안 「05_상영시간표」(2026-12-13 사용자 지시)의 움직임.
// 같은 날 「이미지 실사와 같은 질감 · 진짜 플립 카드가 넘어가는 느낌」 지시로 칸 전체를 사진 판으로 바꿨다(public/assets/booth-programs/jimff/flap).
//  · 바탕(-base)은 빈 판이 걸린 기계 사진, 판(-plate)은 같은 사진에서 위 · 아래 판만 오린 것. 넘어가는 장도 같은 사진이라 이음매가 없다.
//  · 글자는 캔버스에서 인쇄 질감(print) × 판이 받는 빛(-light)으로 찍어 판 위에 얹는다. 글자마다 한 번만 그려 두고 다시 쓴다.
//  · 넘어가는 동안 앞장은 어두워지고(빛을 등진다) 뒷장은 밝았다가 가라앉으며, 아래 판에 그림자가 진다. 마지막 장은 살짝 튕긴다.
// 넘기는 동안 React 를 다시 그리지 않는다 — DOM 을 직접 바꾸고 WAAPI 로 돌린다(부스 PC 가 라이브뷰를 같이 그린다).

import { useEffect, useRef, type CSSProperties } from 'react'

const DRUM = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789%!'
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** 글자판이 도는 길 — 목표 바로 앞 spin 장을 차례로 지나 목표에 선다. 글자판에 없는 말(한글)은 한 번에 */
function route(from: string, to: string, spin: number): string[] {
  if (from === to && spin === 0) return []
  const at = DRUM.indexOf(to)
  if (at < 0 || spin === 0) return [to]
  return Array.from({ length: spin + 1 }, (_, i) => DRUM[(at - spin + i + DRUM.length * 2) % DRUM.length])
}

// ───────── 사진 판 ─────────
const ART = '/assets/booth-programs/jimff/flap/'
type Tone = 'ink' | 'red'
/** 사진에서 잰 자리(사진 크기에 대한 비율) — axis 는 경첩 높이(jimff.css 의 --flap-axis 와 같은 값), cap 은 글자 크기 */
const PLATE = {
  tile: { w: 616, h: 768, axis: 0.4883, size: 0.844, font: '900', family: 'JIMFF Flap', probe: 'H' },
  wide: { w: 2400, h: 600, axis: 0.5, size: 0.42, font: '400', family: 'JIMFF Text', probe: '가' },
} as const
type Art = Record<'ink-plate' | 'red-plate' | 'wide-plate' | 'ink-light' | 'wide-light' | 'print', HTMLImageElement | null>
let artLoad: Promise<Art> | null = null
/** 판 사진을 한 번에 받아 둔다 — 행사 중 망이 끊겨도 뒤 화면이 비지 않게. 못 받은 사진은 null(단색 판으로 그린다) */
function loadArt(): Promise<Art> {
  const names = ['ink-plate', 'red-plate', 'wide-plate', 'ink-light', 'wide-light', 'print'] as const
  artLoad ??= Promise.all(names.map(async (name) => {
    const img = new Image()
    img.src = `${ART}${name}.webp`
    const ok = await img.decode().then(() => true, () => false)
    return [name, ok ? img : null] as const
  })).then((pairs) => {
    if (pairs.some(([, img]) => !img)) artLoad = null // 다음 칸이 다시 받아 본다
    return Object.fromEntries(pairs) as Art
  })
  return artLoad
}

/** 찍어 둔 글자판 — (판 · 좌우 · 크기 · 글자)마다 한 장. 오래 안 쓴 것부터 버린다 */
const sprites = new Map<string, HTMLCanvasElement>()
const SPRITE_MAX = 180
function sprite(art: Art, text: string, tone: Tone, wide: boolean, mirror: boolean, h: number, glyph: number): HTMLCanvasElement {
  const key = [text, tone, wide, mirror, h, glyph].join('|')
  const hit = sprites.get(key)
  if (hit) { sprites.delete(key); sprites.set(key, hit); return hit }
  const p = wide ? PLATE.wide : PLATE.tile
  const w = Math.round((h * p.w) / p.h)
  const layer = () => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const g = c.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    return [c, g] as const
  }
  const photo = (g: CanvasRenderingContext2D, img: HTMLImageElement) => {
    g.save()
    if (mirror) { g.translate(w, 0); g.scale(-1, 1) }
    g.drawImage(img, 0, 0, w, h)
    g.restore()
  }
  const [out, o] = layer()
  const plate = art[wide ? 'wide-plate' : tone === 'red' ? 'red-plate' : 'ink-plate']
  if (plate) photo(o, plate)
  else { o.fillStyle = tone === 'red' ? '#c5161c' : '#333334'; o.fillRect(w * 0.04, h * 0.05, w * 0.92, h * (p.axis - 0.057)); o.fillRect(w * 0.04, h * (p.axis + 0.007), w * 0.92, h * (0.905 - p.axis)) }
  if (text.trim()) {
    const write = (g: CanvasRenderingContext2D, dy = 0) => {
      g.font = `${p.font} ${h * glyph}px "${p.family}", "JIMFF Wanted", sans-serif`
      g.textAlign = 'center'
      if (wide) g.wordSpacing = `${-0.06 * h * glyph}px`
      const box = g.measureText(p.probe)
      g.fillText(text, w / 2, h * p.axis + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2 + dy)
    }
    const [ink, g] = layer()
    g.fillStyle = '#ece7db'
    g.fillRect(0, 0, w, h)
    // 글자마다 잉크의 다른 자리를 쓴다 — 같은 닳은 자국이 되풀이되지 않게
    const n = Math.max(w, h * 1.7), c = text.charCodeAt(0)
    const inkAt = [-(((c * 37) % 100) / 100) * (n - w), -(((c * 61) % 100) / 100) * (n - h), n, n] as const
    if (art.print) g.drawImage(art.print, ...inkAt)
    const light = art[wide ? 'wide-light' : 'ink-light']
    if (light) { g.globalCompositeOperation = 'multiply'; photo(g, light) }
    g.globalCompositeOperation = 'destination-in'
    if (art.print) g.drawImage(art.print, ...inkAt) // 닳아 벗겨진 자리는 비운다
    write(g)
    // 판 안에만 — 틈과 핀 홈에는 글자가 없다. 실크 인쇄 두께만큼 아래에 옅은 그림자
    o.globalCompositeOperation = 'source-atop'
    o.fillStyle = 'rgba(0,0,0,0.5)'
    write(o, h * 0.0045)
    o.drawImage(ink, 0, 0)
  }
  sprites.set(key, out)
  if (sprites.size > SPRITE_MAX) sprites.delete(sprites.keys().next().value as string)
  return out
}

interface TileProps {
  value: string
  tone?: Tone
  /** 목표 앞에 지나는 글자판 수 — 0 이면 한 장만 넘긴다(숫자 세기) */
  spin?: number
  /** 이만큼 기다렸다가 돌기 시작(ms) */
  delay?: number
  /** 마지막 한 장이 넘어가는 시간(ms) */
  settle?: number
  /** 값이 그대로여도 이 수가 바뀌면 글자판을 다시 돌려 같은 글자로 돌아온다(spin 이 있을 때) */
  turn?: number
  /** 가로로 긴 판 한 장(포즈 이름) */
  wide?: boolean
  /** 글자 크기 — 칸 높이에 대한 비율 */
  glyph?: number
  /** 판 사진 좌우 뒤집기 · 어둡기 — 이웃 칸이 같은 사진으로 보이지 않게 */
  mirror?: boolean
  dim?: number
  className?: string
}

export function FlapTile({ value, tone = 'ink', spin = 0, delay = 0, settle = 300, turn = 0, wide = false, glyph, mirror = false, dim = 0, className = '' }: TileProps) {
  const root = useRef<HTMLSpanElement>(null)
  const shown = useRef(' ')
  /** 앞 동작이 끝난 뒤에 다음 값으로 — 겹쳐 돌지 않게 */
  const chain = useRef<Promise<void>>(Promise.resolve())
  useEffect(() => {
    let dead = false
    const p = wide ? PLATE.wide : PLATE.tile
    const size = glyph ?? p.size
    const flip = async (art: Art, next: string, ms: number, last: boolean) => {
      const el = root.current
      const half = (name: string) => el?.querySelector<HTMLCanvasElement>(`[data-half="${name}"]`) ?? null
      const top = half('top'), bottom = half('bottom'), front = half('front'), back = half('back')
      const shadeTop = el?.querySelector<HTMLElement>('[data-shade="top"]'), shadeBottom = el?.querySelector<HTMLElement>('[data-shade="bottom"]')
      if (!el || !top || !bottom || !front || !back || !shadeTop || !shadeBottom) return
      // 화면에 실제로 보이는 픽셀 크기로 찍는다(사진 크기까지만)
      const h = Math.min(p.h, Math.max(48, Math.ceil((el.getBoundingClientRect().height * window.devicePixelRatio) / 8) * 8))
      const cut = Math.round(h * p.axis)
      const put = (canvas: HTMLCanvasElement, text: string) => {
        const src = sprite(art, text, tone, wide, mirror, h, size)
        const upper = canvas === top || canvas === front
        const y = upper ? 0 : cut, sh = upper ? cut : h - cut
        if (canvas.width !== src.width || canvas.height !== sh) { canvas.width = src.width; canvas.height = sh }
        const g = canvas.getContext('2d')!
        g.globalCompositeOperation = 'copy'
        g.drawImage(src, 0, y, src.width, sh, 0, 0, src.width, sh)
      }
      put(front, shown.current); put(back, next); put(bottom, shown.current)
      front.style.visibility = back.style.visibility = 'visible'
      put(top, next)
      // 떨어지는 판은 점점 빨라진다 — 앞장(수직까지)이 길고 뒷장(바닥까지)이 짧다. 마지막 장만 바닥에 닿아 한 번 튕긴다
      const d1 = ms * 0.58, d2 = ms * 0.42, bounce = last ? 150 : 0
      const far = `perspective(${(el.offsetHeight || 100) * 7}px)`
      const at = (deg: number, light: number) => ({ transform: `${far} rotateX(${deg}deg)`, filter: `brightness(${light})` })
      const runs = [
        front.animate([at(0, 1), { ...at(-38, 0.8), offset: 0.62 }, at(-90, 0.38)], { duration: d1, easing: 'cubic-bezier(.5,0,.85,.75)', fill: 'both' }),
        back.animate(last
          ? [{ ...at(90, 1.28), easing: 'cubic-bezier(.35,.35,.75,.85)' }, { ...at(0, 1), offset: d2 / (d2 + bounce), easing: 'ease-out' }, { ...at(8, 1.05), offset: (d2 + bounce * 0.42) / (d2 + bounce), easing: 'ease-in' }, at(0, 1)]
          : [at(90, 1.28), at(0, 1)], { duration: d2 + bounce, delay: d1, easing: last ? 'linear' : 'cubic-bezier(.35,.35,.75,.85)', fill: 'both' }),
        shadeTop.animate([{ opacity: 0.8 }, { opacity: 0 }], { duration: ms * 0.8, easing: 'ease-out', fill: 'both' }),
        shadeBottom.animate([{ opacity: 0, transform: 'scaleY(.15)' }, { opacity: 0.9, transform: 'scaleY(1)', offset: 0.58 }, { opacity: 0.5, transform: 'scaleY(1)' }], { duration: ms, fill: 'both' }),
      ]
      await Promise.all(runs.map((r) => r.finished.catch(() => undefined)))
      put(bottom, next)
      front.style.visibility = back.style.visibility = 'hidden'
      for (const r of runs) r.cancel()
      shown.current = next
      el.dataset.shown = next // 지금 서 있는 글자(화면 검사용)
    }
    chain.current = chain.current.then(async () => {
      if (dead) return
      const [art] = await Promise.all([loadArt(), document.fonts.load(`${p.font} 40px "${p.family}"`, `${value}A1`).catch(() => undefined), delay ? wait(delay) : undefined])
      const path = route(shown.current, value, spin)
      for (const [i, c] of path.entries()) {
        if (dead) return
        const last = i === path.length - 1
        await flip(art, c, last ? settle : 88, last)
      }
    })
    return () => { dead = true }
  }, [value, turn, spin, delay, settle, tone, wide, glyph, mirror])
  return (
    <span ref={root} className={`jc-flap ${className}`} data-tone={tone} data-wide={wide || undefined} data-mirror={mirror || undefined} aria-hidden="true">
      <i data-base="" />
      <canvas data-half="top" width={1} height={1} />
      <i data-shade="top" />
      <canvas data-half="bottom" width={1} height={1} />
      <i data-shade="bottom" />
      <canvas data-half="front" width={1} height={1} />
      <canvas data-half="back" width={1} height={1} />
      {dim > 0 && <i data-dim="" style={{ opacity: dim }} />}
    </span>
  )
}

/** 칸마다 조금씩 다른 밝기 — 한 줄에서 이웃끼리 겹치지 않게 */
const DIMS = [0.02, 0.09, 0, 0.06, 0.11, 0.03, 0.07]

/**
 * 전광판 — rows 는 같은 길이의 줄. 왼쪽 위부터 차례로 돌기 시작해 오른쪽 아래가 마지막에 선다.
 * red: 빨간 칸 번호(0부터). 기본은 로고처럼 뒤 세 칸
 */
export function FlapBoard({ rows, tile, spin = 5, turn = 0, red, className = '', label }: { rows: string[]; tile: number; spin?: number; turn?: number; red?: number[]; className?: string; label?: string }) {
  const cols = rows[0]?.length ?? 0
  const cells = rows.join('').split('')
  const reds = red ?? [cells.length - 3, cells.length - 2, cells.length - 1]
  return (
    <div className={`jc-board ${className}`} role="img" aria-label={label ?? rows.join(' ').trim()} style={{ '--flap-h': `${tile}px`, gridTemplateColumns: `repeat(${cols}, max-content)` } as CSSProperties}>
      {cells.map((c, i) => (
        <FlapTile key={i} value={c} tone={reds.includes(i) ? 'red' : 'ink'} spin={spin ? spin + (i % 3) : 0} delay={spin ? i * 55 : 0} turn={turn} mirror={(i + Math.floor(i / cols)) % 2 === 1} dim={DIMS[(i * 3) % DIMS.length]} />
      ))}
    </div>
  )
}

/** 로고 두 줄(4칸씩) */
export const LOGO_ROWS = ['JIMF', 'FLEX']
