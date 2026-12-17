'use client'
/* eslint-disable @next/next/no-img-element -- 방금 찍은 사진(data:)과 기기 안에서 그린 천 */

// COLOR!(행사판) 메이크업숍 거울 — 영상 장면(video-stage.tsx COLOR, 거울 옆 유채)의 거울 유리 자리에 카메라 화면 · 찍은 사진을 넣는다(2026-12-16 사용자:
// 「메이크업샵 의자에 앉아 거울에 비친 게 카메라 화면이 되게, 유채가 내 목에 여러 색 천을 대 보는 연출」).
// 진단 중에는 찍은 사진 위에 목둘레 천(드레이프)을 색마다 그려 아래에서 올라오듯 바꿔 대 본다 — 얼굴 점(FaceLandmarker)으로 턱 · 얼굴 폭을 재서 자리를 잡는다.
// 자리는 장면 그림 1920×1080 기준(COLOR_MIRROR) — 영상이 실제 그려진 자리와 부스 화면 확대 배율을 재서 픽셀로 놓고, 사다리꼴 유리 모양으로 자른다.

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { COLOR_MIRROR } from './video-stage'

const M = COLOR_MIRROR

/**
 * 장면 그림(1920×1080) 좌표의 칸을 화면에 — 영상(.vs, object-fit: cover)이 실제로 그려진 자리를 재서 픽셀로 놓는다.
 * 흐름 화면은 머리띠 아래에서 시작해 비율로 두면 어긋났다(2026-12-16 실측: 거울보다 60px 아래)
 */
function useStageBox(ref: RefObject<HTMLDivElement | null>, box: { x: number; y: number; w: number; h?: number }): CSSProperties {
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const { x, y, w, h } = box
  useLayoutEffect(() => {
    const el = ref.current
    const stage = el?.closest('.pg')?.querySelector<HTMLElement>('.vs') ?? el?.closest<HTMLElement>('.pg')
    if (!el || !stage) return
    const place = () => {
      const parent = el.offsetParent as HTMLElement | null
      if (!parent) return
      const s = stage.getBoundingClientRect(), p = parent.getBoundingClientRect()
      // 부스 화면은 .pg-stage 가 transform: scale 로 통째로 키운다 — 잰 값(화면 픽셀)을 CSS 픽셀로 되돌린다(2026-12-16: 큰 창에서 거울 밖으로 나갔다)
      const zoom = parent.offsetWidth ? p.width / parent.offsetWidth : 1
      const k = Math.max(s.width / 1920, s.height / 1080)
      const ox = s.left + (s.width - 1920 * k) / 2 - p.left, oy = s.top + (s.height - 1080 * k) / 2 - p.top
      setStyle({ left: (ox + x * k) / zoom, top: (oy + y * k) / zoom, width: (w * k) / zoom, ...(h ? { height: (h * k) / zoom } : null) })
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [ref, x, y, w, h])
  return style
}

/** 거울 유리 — show 가 아니면 숨는다(이동 영상 동안). 정면 판정은 MirrorBulbs. 찍은 사진 · 천은 이미 거울 방향이라 그대로 보인다 */
export function ColorMirror({ show, children }: { show: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const style = useStageBox(ref, M)
  const poly = M.clip.map(([x, y]) => `${x}% ${y}%`).join(', ')
  return (
    <div ref={ref} className="cm-mirror" data-show={show || undefined} style={{ ...style, clipPath: `polygon(${poly})` }}>
      {children}
    </div>
  )
}

/** 거울 둘레 전구 9개(장면 그림 1920×1080 에서 잰 가운데, 왼쪽 아래부터 시계 방향) — 반지름 약 21px */
const BULBS: [number, number][] = [[958, 726], [958, 487], [958, 247], [1078, 103], [1257, 97], [1443, 90], [1575, 235], [1574, 487], [1574, 740]]
const BULB_R = 21

/**
 * 정면 판정을 거울 전구로(2026-12-16 사용자 「빨간 선 · 초록 선 대신 거울 둘레 전구로, 빨간 등에서 초록 등으로」) — 화장대 장면은 카메라가 서 있어 전구 자리가 늘 같다.
 * 그 위에 빛 난 색 전구를 겹친다: wait 빨강, ok 초록(왼쪽 아래부터 차례로 켜진다). 상태가 없으면 원래 전구(따뜻한 흰빛)
 */
export function MirrorBulbs({ state }: { state?: 'ok' | 'wait' }) {
  const ref = useRef<HTMLDivElement>(null)
  const style = useStageBox(ref, { x: 0, y: 0, w: 1920, h: 1080 })
  return (
    <div ref={ref} className="cm-bulbs" data-state={state} style={style} aria-hidden="true">
      {BULBS.map(([x, y], i) => (
        <i key={i} style={{ left: `${(x / 1920) * 100}%`, top: `${(y / 1080) * 100}%`, width: `${((BULB_R * 2) / 1920) * 100}%`, '--d': `${i * 60}ms` } as CSSProperties}><b /><u /></i>
      ))}
    </div>
  )
}

/** 거울 아래 화장대 위 — 단추 · 진행 표시 */
export function MirrorBar({ show, className = '', children }: { show: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const style = useStageBox(ref, { x: M.x - 40, y: M.y + M.h + 30, w: M.w + 80 })
  return <div ref={ref} className={`cm-bar ${className}`} data-show={show || undefined} style={style}>{children}</div>
}

/** 대 보는 천 색 이름(ToneFlow DRAPES 차례) */
export const DRAPE_NAMES = ['코랄 오렌지', '스카이 블루', '시에나 브라운', '마젠타', '피치', '쿨 그레이', '올리브', '미드나잇 네이비']

/** 찍은 사진 + 목둘레 천 — 천이 준비되면 period 마다 다음 색이 아래에서 올라온다 */
export function MirrorDrapes({ shot, colors, names, period = 1500 }: { shot: HTMLCanvasElement; colors: string[]; names: string[]; period?: number }) {
  const [photo] = useState(() => shot.toDataURL('image/jpeg', 0.92))
  const [layers, setLayers] = useState<string[] | null>(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    void drapeLayers(shot, colors).then((l) => { if (alive) setLayers(l) }).catch((cause) => console.warn('[color] 천을 그리지 못했어요:', cause))
    return () => { alive = false }
  }, [shot, colors])
  useEffect(() => {
    if (!layers) return
    const t = window.setInterval(() => setN((x) => x + 1), period)
    return () => window.clearInterval(t)
  }, [layers, period])
  const cur = n % colors.length, prev = (n + colors.length - 1) % colors.length
  return (
    <>
      <img className="cm-photo" src={photo} alt="찍은 사진" />
      {layers?.map((src, i) => <img key={i} className="cm-drape" src={src} alt="" data-on={i === cur || undefined} data-prev={(n > 0 && i === prev) || undefined} />)}
      {layers && <span className="cm-tag" style={{ '--c': colors[cur] } as CSSProperties}><i />{names[cur]}</span>}
    </>
  )
}

type Pt = { x: number; y: number }

/** 사진에서 턱 끝 · 얼굴 폭 · 가운데 — 못 찾으면 보통 자리 */
async function neckOf(shot: HTMLCanvasElement): Promise<{ chin: Pt; fw: number; cx: number; tilt: number }> {
  const W = shot.width, H = shot.height
  const guess = { chin: { x: W / 2, y: H * 0.6 }, fw: W * 0.36, cx: W / 2, tilt: 0 }
  try {
    const engine = await loadVision('faces')
    const k = Math.min(1, 640 / Math.max(W, H))
    const work = document.createElement('canvas'); work.width = Math.round(W * k); work.height = Math.round(H * k)
    work.getContext('2d')!.drawImage(shot, 0, 0, work.width, work.height)
    const faces = engine.detect(work).faceLandmarks
    let best: { x: number; y: number }[] | null = null, size = 0
    for (const f of faces) { const s = Math.abs(f[454].x - f[234].x); if (s > size) { size = s; best = f } }
    if (!best) return guess
    const p = (i: number) => ({ x: best![i].x * W, y: best![i].y * H })
    const l = p(234), r = p(454), chin = p(152)
    return { chin, fw: Math.hypot(r.x - l.x, r.y - l.y), cx: (l.x + r.x) / 2, tilt: Math.atan2(r.y - l.y, r.x - l.x) }
  } catch {
    return guess
  }
}

/** 색마다 천 한 장(사진과 같은 크기의 투명 PNG) — 실사 공단 천 원판을 물들여 쓰고, 원판을 못 읽으면 그려 만든 천 */
export async function drapeLayers(shot: HTMLCanvasElement, colors: string[]): Promise<string[]> {
  const [neck, art] = await Promise.all([neckOf(shot), drapeArt().catch((cause) => { console.warn('[color] 천 원판을 못 읽었어요:', cause); return null })])
  return colors.map((hex) => (art ? drawArtDrape(shot.width, shot.height, neck, art, hex) : drawDrape(shot.width, shot.height, neck, hex)).toDataURL('image/png'))
}

// 천 원판(2026-12-17 사용자 「천 대는 효과 너무 단순해」) — 회색 공단 미용 케이프를 보이지 않는 마네킹에 입힌 사진(GPT Image 2.6, APRO 키 · $0.05,
// 원본 design-review/tone-event-art/drape-art/gpt-cape2.png). 검은 바탕 · 목 구멍 · 뒤 깃을 지워 회색 + 투명(drape.webp)으로 두고 색마다 물들인다.
// neck* = 앞 깃 가운데(목 구멍 아래 끝) · 목 구멍 너비(가장 넓은 곳), mid = 천 밝기 가운데 값(이 밝기에서 정확히 그 색)
const DRAPE_ART = { src: '/assets/booth-programs/color-video/drape.webp', neckX: 640, neckY: 70, neckW: 237, mid: 0.58 }
let artLoad: Promise<ImageData> | null = null
function drapeArt(): Promise<ImageData> {
  artLoad ??= new Promise<ImageData>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
      const g = c.getContext('2d', { willReadFrequently: true })!
      g.drawImage(img, 0, 0)
      resolve(g.getImageData(0, 0, c.width, c.height))
    }
    img.onerror = () => reject(new Error('drape.webp'))
    img.src = DRAPE_ART.src
  }).catch((cause) => { artLoad = null; throw cause })
  return artLoad
}

/** 회색 원판을 그 색으로 — 가운데 밝기에서 정확히 그 색, 그늘은 곱해 어둡게, 광택은 흰빛 쪽으로(색 진단이라 중간 톤 색이 틀리면 안 된다) */
function tintArt(art: ImageData, hex: string): HTMLCanvasElement {
  const n = parseInt(hex.replace('#', ''), 16), R = (n >> 16) & 255, G = (n >> 8) & 255, B = n & 255
  const out = new ImageData(art.width, art.height), s = art.data, d = out.data
  const mid = DRAPE_ART.mid, top = 1 / mid - 1
  for (let i = 0; i < s.length; i += 4) {
    const a = s[i + 3]
    if (!a) continue
    const l = 1 + (s[i] / 255 / mid - 1) * 1.5 // 주름 대비를 조금 키움
    if (l <= 1) { d[i] = R * l; d[i + 1] = G * l; d[i + 2] = B * l }
    else { const t = Math.min(1, (l - 1) / top) * 0.62; d[i] = R + (255 - R) * t; d[i + 1] = G + (255 - G) * t; d[i + 2] = B + (255 - B) * t }
    d[i + 3] = a
  }
  const c = document.createElement('canvas'); c.width = art.width; c.height = art.height
  c.getContext('2d')!.putImageData(out, 0, 0)
  return c
}

/** 물들인 원판을 목에 — 목 구멍이 얼굴 폭보다 조금 좁게, 앞 깃이 턱 끝 조금 아래. 목에 지는 그림자 · 턱 밑에 비치는 천 색 */
function drawArtDrape(W: number, H: number, { chin, fw, cx, tilt }: { chin: Pt; fw: number; cx: number; tilt: number }, art: ImageData, hex: string): HTMLCanvasElement {
  const cloth = tintArt(art, hex)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const k = (fw * 0.86) / DRAPE_ART.neckW
  const front = chin.y + fw * 0.2
  // 턱 밑 · 목에 비치는 천 색(실제 드레이핑에서 얼굴빛이 달라 보이는 까닭) — 아주 옅게
  const glow = g.createRadialGradient(cx, chin.y + fw * 0.05, 0, cx, chin.y + fw * 0.05, fw * 0.5)
  glow.addColorStop(0, hexA(hex, 0.16)); glow.addColorStop(1, hexA(hex, 0))
  g.save(); g.translate(cx, chin.y); g.scale(1.35, 0.7); g.translate(-cx, -chin.y); g.fillStyle = glow; g.fillRect(0, 0, W, H); g.restore()
  g.save()
  g.translate(cx, front); g.rotate(tilt * 0.6); g.scale(k, k); g.translate(-DRAPE_ART.neckX, -DRAPE_ART.neckY)
  // 목에 지는 그림자 — 천 모양을 검게 흐려 위로 조금
  g.save()
  g.shadowColor = 'rgba(0,0,0,0.42)'; g.shadowBlur = fw * 0.08; g.shadowOffsetY = -fw * 0.012
  g.drawImage(cloth, 0, 0)
  g.restore()
  g.drawImage(cloth, 0, 0)
  g.restore()
  return c
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.replace('#', ''), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** 미용실 케이프처럼 목을 감싸 어깨로 흘러내리는 천 — 턱 바로 아래 둥근 깃, 주름 · 접힌 가장자리 빛 · 목에 지는 그림자 */
function drawDrape(W: number, H: number, { chin, fw, cx, tilt }: { chin: Pt; fw: number; cx: number; tilt: number }, hex: string): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const top = chin.y + fw * 0.2 // 깃 가운데(목 앞) — 턱 끝 조금 아래
  const side = chin.y + fw * 0.02 // 목 양옆 깃
  const shoulder = chin.y + fw * 0.5 // 사진 양끝에서 어깨선
  const half = fw * 0.46
  g.save()
  g.translate(cx, chin.y); g.rotate(tilt * 0.6); g.translate(-cx, -chin.y)
  const shape = () => {
    g.beginPath()
    g.moveTo(-W * 0.1, shoulder + fw * 0.12)
    g.bezierCurveTo(cx - fw * 1.1, shoulder - fw * 0.05, cx - half * 1.25, side + fw * 0.08, cx - half, side)
    g.bezierCurveTo(cx - half * 0.6, top + fw * 0.02, cx + half * 0.6, top + fw * 0.02, cx + half, side)
    g.bezierCurveTo(cx + half * 1.25, side + fw * 0.08, cx + fw * 1.1, shoulder - fw * 0.05, W * 1.1, shoulder + fw * 0.12)
    g.lineTo(W * 1.1, H * 1.2); g.lineTo(-W * 0.1, H * 1.2); g.closePath()
  }
  // 목에 지는 그림자(천 위쪽으로 번진다)
  g.save(); shape(); g.shadowColor = 'rgba(0,0,0,0.38)'; g.shadowBlur = fw * 0.09; g.shadowOffsetY = -fw * 0.015; g.fillStyle = hex; g.fill(); g.restore()
  g.save(); shape(); g.clip()
  g.fillStyle = hex; g.fillRect(0, 0, W, H)
  // 주름 — 깃에서 아래로 퍼지는 어둡고 밝은 결(굵기 · 세기를 조금씩 달리)
  const folds = 17
  for (let i = 0; i < folds; i++) {
    const t = i / (folds - 1) - 0.5
    const x0 = cx + t * half * 2.2, x1 = cx + t * W * 1.7
    const dark = i % 2 === 0, k = 0.75 + 0.5 * Math.abs(Math.sin(i * 2.3))
    const grad = g.createLinearGradient(x0, top, x1, H)
    grad.addColorStop(0, dark ? `rgba(0,0,0,${0.3 * k})` : `rgba(255,255,255,${0.26 * k})`)
    grad.addColorStop(0.6, dark ? `rgba(0,0,0,${0.2 * k})` : `rgba(255,255,255,${0.14 * k})`)
    grad.addColorStop(1, dark ? `rgba(0,0,0,${0.1 * k})` : 'rgba(255,255,255,0.04)')
    g.strokeStyle = grad
    g.lineWidth = fw * (dark ? 0.15 : 0.07) * k * (1 + Math.abs(t) * 1.4)
    g.filter = `blur(${Math.round(fw * (dark ? 0.045 : 0.03))}px)`
    g.beginPath(); g.moveTo(x0, side + fw * 0.04); g.quadraticCurveTo((x0 + x1) / 2 + t * fw * 0.4, (top + H) / 2, x1, H * 1.05); g.stroke()
  }
  g.filter = 'none'
  // 둥근 어깨 — 가운데는 밝고 양옆으로 갈수록 어둡게, 위는 조명 · 아래는 그늘
  const hz = g.createLinearGradient(cx - W * 0.6, 0, cx + W * 0.6, 0)
  hz.addColorStop(0, 'rgba(0,0,0,0.34)'); hz.addColorStop(0.3, 'rgba(0,0,0,0.06)'); hz.addColorStop(0.5, 'rgba(255,255,255,0.06)'); hz.addColorStop(0.7, 'rgba(0,0,0,0.06)'); hz.addColorStop(1, 'rgba(0,0,0,0.34)')
  g.fillStyle = hz; g.fillRect(0, 0, W, H)
  const v = g.createLinearGradient(0, side, 0, H)
  v.addColorStop(0, 'rgba(255,255,255,0.14)'); v.addColorStop(0.4, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.3)')
  g.fillStyle = v; g.fillRect(0, 0, W, H)
  // 비단 광택 — 왼쪽 어깨에 길게 한 줄, 오른쪽에 작게
  for (const [sx, r, a] of [[-0.75, 0.75, 0.3], [0.85, 0.45, 0.16]] as const) {
    const sheen = g.createRadialGradient(cx + fw * sx, shoulder + fw * 0.15, 0, cx + fw * sx, shoulder + fw * 0.15, fw * r)
    sheen.addColorStop(0, `rgba(255,255,255,${a})`); sheen.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = sheen; g.fillRect(0, 0, W, H)
  }
  g.restore()
  // 접힌 깃 — 밝은 가장자리 한 줄 + 바로 아래 어두운 줄
  g.save(); g.lineCap = 'round'
  const edge = (dy: number, color: string, width: number) => {
    g.beginPath()
    g.moveTo(cx - half * 1.6, side + fw * 0.2 + dy)
    g.bezierCurveTo(cx - half * 1.2, side + fw * 0.04 + dy, cx - half * 1.05, side + dy, cx - half, side + dy)
    g.bezierCurveTo(cx - half * 0.6, top + fw * 0.02 + dy, cx + half * 0.6, top + fw * 0.02 + dy, cx + half, side + dy)
    g.bezierCurveTo(cx + half * 1.05, side + dy, cx + half * 1.2, side + fw * 0.04 + dy, cx + half * 1.6, side + fw * 0.2 + dy)
    g.strokeStyle = color; g.lineWidth = width; g.stroke()
  }
  g.filter = `blur(${Math.max(1, Math.round(fw * 0.012))}px)`
  edge(fw * 0.035, 'rgba(0,0,0,0.18)', fw * 0.03)
  edge(fw * 0.008, 'rgba(255,255,255,0.35)', fw * 0.022)
  g.restore()
  g.restore()
  return c
}
