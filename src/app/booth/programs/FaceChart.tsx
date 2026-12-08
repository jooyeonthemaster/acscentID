'use client'

// FACE! 관상 — 만드는 중 쪽: 「정밀 분석」(2026-12-08 사용자 지시: 펜으로 그리는 단계를 의도적으로 길게, 정밀 분석이 진행되는 것처럼).
// 찍은 사진을 옅게 깔고 단계마다 하나씩 — 윤곽 → 얼굴 그물 점 → 눈썹 · 눈 재기 → 코 · 입 재기 → 삼정 나누기 → 원전 대조 → 감정서 쓰기.
// 화면의 숫자는 모두 실제로 잰 값(face-measure.ts)이고 점 · 선도 손님 얼굴의 실제 자리다. 시간만 일부러 늘린다(ReadingFlow Generate 가 FACE_ANALYSIS_MS 동안 기다린다).

import { useEffect, useState } from 'react'
import type { FaceReport } from '@/lib/booth/programs/face-reading'
import type { Measures, Pt } from '@/lib/booth/programs/face-measure'
import { chartLabelText, pathOf, type ChartGeometry } from './face-chart'

const ORDER = ['oval', 'browR', 'browL', 'eyeR', 'eyeL', 'bridge', 'noseBase', 'lips', 'lipLine'] as const

/** 분석 단계 — [이름, 시작(초)]. 마지막 「감정서 쓰기」는 초상 · 인화가 끝날 때까지 */
export const FACE_ANALYSIS: [string, number][] = [
  ['얼굴 윤곽 잡기', 0], ['얼굴 그물 점 찍기', 2.2], ['눈썹 · 눈 재기', 4.8], ['코 · 입 재기', 7.6], ['삼정 나누기', 10.2], ['『신상전편』과 대조', 12.6], ['감정서 쓰기', 15.4],
]
/** 분석을 다 보여 주는 최소 시간 — 이보다 빨리 끝나도 결과로 넘어가지 않는다 */
export const FACE_ANALYSIS_MS = 16_500

const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`

export function FaceChart({ chart, photo, width, height, report, values }: {
  chart: ChartGeometry
  /** 찍은 사진 주소 — 점 좌표(width × height)와 같은 비율 */
  photo: string
  width: number
  height: number
  report: FaceReport | null
  /** 잰 비율 — 재는 단계에 숫자로 띄운다 */
  values: Measures
}) {
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const timers = FACE_ANALYSIS.slice(1).map(([, at], i) => window.setTimeout(() => setPhase(i + 1), at * 1000))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])
  const b = chart.box
  const faceW = b.x1 - b.x0
  const unit = faceW / 100
  // 얼굴 사진 양옆에 글자와 띄울 여백(2026-12-08 사용자 지시: 사진과 글이 너무 붙는다)
  const padL = faceW * 0.5, padR = faceW * 0.54, padY = (b.y1 - b.y0) * 0.06
  const vb = { x: b.x0 - padL, y: b.y0 - padY, w: faceW + padL + padR, h: b.y1 - b.y0 + padY * 2 }
  const line = (id: string) => chart.lines.find((l) => l.id === id)
  const pts = (id: string) => line(id)?.pts ?? []
  const draw = (ids: readonly string[], from: number, hot = false) => ids.map((id, i) => {
    const l = line(id)
    return l && <path key={id} d={pathOf(l.pts, l.closed)} pathLength={1} className={`pg-face-chart-line${hot ? ' pg-face-scan-hot' : ''}`}
      style={{ animationDelay: `${from + i * 0.35}s`, strokeWidth: unit * (id === 'oval' ? 0.9 : 0.75) }} />
  })
  const labels = chart.labels.filter((l) => l.side === 'left').sort((a, c) => a.at.y - c.at.y)
  const gap = unit * 15.5
  const slots: number[] = []
  labels.forEach((l, i) => slots.push(i ? Math.max(l.at.y, slots[i - 1] + gap) : l.at.y))
  const lx = vb.x + unit * 3
  const rx = b.x1 + unit * 12
  // 재는 값 — 오른쪽에 차례로(실제 값)
  const eyeL = pts('eyeL'), browL = pts('browL'), base = pts('noseBase'), lips = pts('lips')
  const right = (p: { x: number; y: number }[]) => (p.length ? p.reduce((m, q) => (q.x > m.x ? q : m)) : null)
  const callouts: { at: { x: number; y: number } | null; text: string; phase: number }[] = [
    { at: right(browL), text: values.browLen != null ? `눈썹 길이 ${values.browLen.toFixed(2)}` : '눈썹 길이', phase: 2 },
    { at: right(eyeL), text: values.eyeTilt != null ? `눈꼬리 ${signed(values.eyeTilt)}°` : '눈꼬리', phase: 2 },
    { at: right(eyeL) && { x: right(eyeL)!.x, y: right(eyeL)!.y + unit * 9 }, text: values.eyeOpen != null ? `눈 세로/가로 ${values.eyeOpen.toFixed(2)}` : '눈 크기', phase: 2 },
    { at: right(base), text: values.noseW != null ? `콧방울 ${values.noseW.toFixed(2)}` : '콧방울', phase: 3 },
    { at: right(lips), text: values.mouthW != null ? `입 너비 ${values.mouthW.toFixed(2)}` : '입 너비', phase: 3 },
    { at: right(lips) && { x: right(lips)!.x, y: right(lips)!.y + unit * 9 }, text: values.mouthCorner != null ? `입꼬리 ${values.mouthCorner > 0.012 ? '위로' : values.mouthCorner < -0.012 ? '아래로' : '수평'}` : '입꼬리', phase: 3 },
  ]
  const tingName: Record<string, string> = { top: '上停', brow: '中停', nose: '下停' }
  const tingPct: Record<string, number | undefined> = { top: report?.sanTing.upper, brow: report?.sanTing.middle, nose: report?.sanTing.lower }
  const scanning = phase < 6
  return (
    <figure className="pg-face-chart pg-face-scan" data-phase={phase}>
      <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="얼굴을 재어 그리는 상도">
        <clipPath id="pg-face-chart-clip"><rect x={b.x0 - unit * 6} y={vb.y} width={faceW + unit * 12} height={vb.h} rx={unit * 2} /></clipPath>
        <g clipPath="url(#pg-face-chart-clip)">
          <image href={photo} x={0} y={0} width={width} height={height} className="pg-face-chart-photo" preserveAspectRatio="none" />
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} className="pg-face-chart-veil" />
          {/* 훑는 선 — 분석이 끝날 때까지 위아래로 */}
          {scanning && <rect x={b.x0 - unit * 6} width={faceW + unit * 12} height={unit * 1.2} className="pg-face-scan-beam" style={{ ['--sweep' as string]: `${vb.h - unit * 1.2}px` }} y={vb.y} />}
        </g>
        {/* ① 윤곽 */}
        {draw(['oval'], 0.2)}
        {/* ② 얼굴 그물 점 */}
        {phase >= 1 && chart.dots.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={unit * 0.38} className="pg-face-scan-dot" style={{ animationDelay: `${(i % 117) * 0.018}s` }} />)}
        {/* ③ 눈썹 · 눈 */}
        {phase >= 2 && draw(['browR', 'browL', 'eyeR', 'eyeL'], 0, phase === 2)}
        {phase >= 2 && chart.irises.map((ir, i) => <circle key={i} cx={ir.c.x} cy={ir.c.y} r={ir.r * 0.5} className="pg-face-chart-iris" style={{ animationDelay: `${1.2 + i * 0.1}s` }} />)}
        {/* ④ 코 · 입 */}
        {phase >= 3 && draw(['bridge', 'noseBase', 'lips', 'lipLine'], 0, phase === 3)}
        {/* 잰 값 */}
        {callouts.map((c, i) => c.at && phase >= c.phase && (
          <g key={c.text} className="pg-face-scan-callout" style={{ animationDelay: `${0.6 + (i % 3) * 0.6}s` }}>
            <line x1={c.at.x + unit * 1.5} y1={c.at.y} x2={rx} y2={c.at.y} strokeWidth={unit * 0.25} />
            <text x={rx + unit * 1.5} y={c.at.y + unit * 1.8} fontSize={unit * 4.6}>{c.text}</text>
          </g>
        ))}
        {/* ⑤ 삼정 */}
        {phase >= 4 && chart.ting.map((t, i) => {
          const next = chart.ting[i + 1]
          return (
            <g key={t.id}>
              <line x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} className="pg-face-chart-ting" style={{ animationDelay: `${i * 0.35}s`, strokeWidth: unit * 0.5, strokeDasharray: `${unit * 2.4} ${unit * 1.8}` }} />
              {next && tingName[t.id] && (
                // 얼굴 안 왼쪽, 위 선 바로 아래(왼쪽 칸은 오관 이름표 자리)
                <text x={t.a.x + unit * 10} y={t.a.y + unit * 6.5} textAnchor="start" fontSize={unit * 5.2} className="pg-face-scan-ting" style={{ animationDelay: `${0.4 + i * 0.35}s` }}>
                  {tingName[t.id]}{tingPct[t.id] != null ? ` ${tingPct[t.id]}%` : ''}
                </text>
              )}
            </g>
          )
        })}
        {/* ⑥ 원전과 대조 — 오관 이름표(유형 이름) */}
        {phase >= 5 && labels.map((l, i) => {
          const [part, name] = chartLabelText(l.office, report)
          return (
            <g key={l.office} className="pg-face-chart-label" style={{ animationDelay: `${i * 0.4}s` }}>
              <line x1={lx + unit * 30} y1={slots[i]} x2={l.at.x} y2={l.at.y} strokeWidth={unit * 0.3} />
              <circle cx={l.at.x} cy={l.at.y} r={unit * 0.9} />
              <text x={lx} y={slots[i] - unit * 1.2} fontSize={unit * 8.5} className="pg-face-chart-part">{part}</text>
              <text key={name} x={lx} y={slots[i] + unit * 7} fontSize={unit * 6.2} className="pg-face-chart-name">{name}</text>
            </g>
          )
        })}
      </svg>
      <figcaption className="pg-face-scan-steps" aria-live="polite">
        {FACE_ANALYSIS.map(([name], i) => (
          <span key={name} data-state={i < phase ? 'done' : i === phase ? 'now' : 'wait'}>{i < phase ? '✓' : i === phase ? '◉' : '·'} {name}</span>
        ))}
      </figcaption>
    </figure>
  )
}

/** 풀이 쪽 확대 — 얼굴 전체(삼정) · 눈썹과 미간 · 눈과 귀 · 코와 인중 · 입과 턱. 고른 부위만 붉게, 짧은 이름표 · all: 종합(모든 선 · 오관 이름) */
export type ZoomPart = 'face' | 'brow' | 'eye' | 'nose' | 'mouth' | 'all'

const ZOOM_LINES: Record<ZoomPart, readonly string[]> = {
  face: ['oval'],
  brow: ['browR', 'browL'],
  eye: ['eyeR', 'eyeL'],
  nose: ['bridge', 'noseBase'],
  mouth: ['lips', 'lipLine', 'oval'],
  all: [],
}

/** 확대 · 족자에 같이 쓰는 선 · 이름표(점 좌표 그대로). tingSide: 삼정 이름을 얼굴 오른쪽(확대) · 왼쪽(족자 — 오른쪽 위는 화제 자리) */
function ZoomMarks({ chart, part, report, tingSide = 'right', delay = 0, k = 1 }: { chart: ChartGeometry; part: ZoomPart; report: FaceReport; tingSide?: 'left' | 'right'; delay?: number; /** 글자 · 선 굵기 배수(족자는 멀리서 보여 크게) */ k?: number }) {
  const a = chart.anchors
  const faceW = Math.hypot(a.cheekL.x - a.cheekR.x, a.cheekL.y - a.cheekR.y)
  const unit = faceW / 100
  const pts = (id: string) => chart.lines.find((l) => l.id === id)?.pts ?? []
  const hot = ZOOM_LINES[part]
  const lines = ORDER.map((id) => chart.lines.find((l) => l.id === id)).filter((l): l is ChartGeometry['lines'][number] => Boolean(l))
    .filter((l) => part !== 'face' || l.id === 'oval' || tingSide === 'right')
  const big = (part === 'nose' || part === 'mouth' || part === 'all' ? 10 : 8) * k
  const tag = (x: number, y: number, text: string, anchor: 'start' | 'end' | 'middle', i: number) => (
    <text key={text} x={x} y={y} textAnchor={anchor} fontSize={unit * big} className="pg-face-zoom-tag" style={{ animationDelay: `${delay + 0.9 + i * 0.25}s` }}>{text}</text>
  )
  const brow = pts('browR'), eye = pts('eyeR'), lips = pts('lips'), base = pts('noseBase')
  const minX = (p: Pt[]) => Math.min(...p.map((q) => q.x)), minY = (p: Pt[]) => Math.min(...p.map((q) => q.y)), maxY = (p: Pt[]) => Math.max(...p.map((q) => q.y))
  const sanTing = report.sanTing
  const tingName: Record<string, [string, number | undefined]> = { top: ['上停', sanTing.upper], brow: ['中停', sanTing.middle], nose: ['下停', sanTing.lower] }
  const ready = brow.length > 0 && eye.length > 0 && lips.length > 0 && base.length > 0
  return (
    <g>
      {lines.map((l, i) => (
        <path key={l.id} d={pathOf(l.pts, l.closed)} pathLength={1} className={`pg-face-chart-line${hot.includes(l.id) && part !== 'face' ? ' pg-face-zoom-hot' : ''}`}
          style={{ animationDelay: `${delay + 0.1 + i * 0.12}s`, strokeWidth: unit * k * (hot.includes(l.id) ? 0.9 : 0.55) }} />
      ))}
      {part === 'face' && chart.ting.map((t, i) => {
        const next = chart.ting[i + 1]
        const name = tingName[t.id]
        const left = tingSide === 'left'
        const x = left ? Math.min(t.a.x, next?.a.x ?? t.a.x) - unit * 3 * k : Math.max(t.b.x, next?.b.x ?? t.b.x) + unit * 3
        const y = next ? (left ? (t.a.y + next.a.y) / 2 : (t.b.y + next.b.y) / 2) : 0
        return (
          <g key={t.id}>
            <line x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} className="pg-face-chart-ting" style={{ animationDelay: `${delay + 0.8 + i * 0.2}s`, strokeWidth: unit * 0.6 * k, strokeDasharray: `${unit * 2.4 * k} ${unit * 1.8 * k}` }} />
            {next && name && (
              <g className="pg-face-chart-label" style={{ animationDelay: `${delay + 1.2 + i * 0.25}s` }}>
                <text x={x} y={y} textAnchor={left ? 'end' : 'start'} fontSize={unit * 8 * k} className="pg-face-chart-part">{name[0]}</text>
                {name[1] != null && <text x={x} y={y + unit * 9 * k} textAnchor={left ? 'end' : 'start'} fontSize={unit * 6.5 * k} className="pg-face-chart-name">{name[1]}%</text>}
              </g>
            )}
          </g>
        )
      })}
      {part === 'brow' && ready && [
        tag(minX(brow) - unit * 2, minY(brow) + unit * 2, '眉', 'end', 0),
        tag(a.glabella.x, minY(brow) - unit * 2, '印堂', 'middle', 1),
      ]}
      {part === 'eye' && ready && [
        tag(minX(eye) - unit * 2, maxY(eye) + unit * 1, '目', 'end', 0),
        tag(a.cheekR.x - unit * 4, a.cheekR.y + unit * 10, '耳', 'end', 1),
      ]}
      {part === 'nose' && ready && [
        tag(minX(base) - unit * 3, maxY(base), '鼻', 'end', 0),
        tag(minX(lips) - unit * 3, (maxY(base) + minY(lips)) / 2 + unit * 2.5, '人中', 'end', 1),
      ]}
      {part === 'mouth' && ready && [
        tag(minX(lips) - unit * 3, (minY(lips) + maxY(lips)) / 2 + unit * 2.5, '口', 'end', 0),
        tag(a.chin.x, a.chin.y + unit * big * 0.95, '地閣', 'middle', 1),
      ]}
      {part === 'all' && ready && (() => {
        // 종합 — 다섯 부위 이름을 얼굴 양옆에(왼쪽 眉 · 耳 · 口, 오른쪽 目 · 鼻), 가는 이끔선으로 그 자리에. 한쪽에서 겹치면 아래로 민다
        const eyeL = pts('eyeL')
        const rightEye = eyeL.reduce((p, q) => (q.x > p.x ? q : p), eyeL[0] ?? a.cheekL)
        const sides: [('left' | 'right'), [string, Pt][]][] = [
          ['left', [['眉', brow[0]], ['耳', a.cheekR], ['口', lips[0]]]],
          ['right', [['目', rightEye], ['鼻', base[base.length - 1]]]],
        ]
        const gap = unit * big * 1.25
        let n = 0
        return sides.flatMap(([side, spots]) => {
          const col = side === 'left' ? a.cheekR.x - unit * 9 * k : a.cheekL.x + unit * 9 * k
          let last = -Infinity
          return [...spots].sort((p, q) => p[1].y - q[1].y).map(([text, at]) => {
            const y = Math.max(at.y + unit * big * 0.35, last + gap); last = y
            const edge = side === 'left' ? col + unit * 1.5 * k : col - unit * 1.5 * k
            return (
              <g key={text} className="pg-face-chart-label" style={{ animationDelay: `${delay + 0.6 + n++ * 0.25}s` }}>
                <line x1={edge} y1={y - unit * big * 0.35} x2={at.x} y2={at.y} strokeWidth={unit * 0.3 * k} />
                <circle cx={at.x} cy={at.y} r={unit * 0.9 * k} />
                <text x={col} y={y} textAnchor={side === 'left' ? 'end' : 'start'} fontSize={unit * big} className="pg-face-chart-part">{text}</text>
              </g>
            )
          })
        })
      })()}
    </g>
  )
}

export function FaceZoom({ chart, photo, width, height, part, report, art }: {
  chart: ChartGeometry
  photo: string
  width: number
  height: number
  part: ZoomPart
  report: FaceReport
  /** 로봇판 책 — photo 가 합성한 동양풍 초상(chart 는 그 그림에서 다시 찾은 얼굴). 이 가로세로 비로 그림 안에서 넓혀 잘라 보이고, 세피아 · 베일을 뺀다(2026-12-09 사용자 지시) */
  art?: { aspect: number }
}) {
  const a = chart.anchors
  const faceW = Math.hypot(a.cheekL.x - a.cheekR.x, a.cheekL.y - a.cheekR.y)
  const unit = faceW / 100
  const pts = (id: string) => chart.lines.find((l) => l.id === id)?.pts ?? []
  const ys = (ids: string[]) => ids.flatMap((id) => pts(id).map((p) => p.y))
  // 보여 줄 상자
  let vb: { x: number; y: number; w: number; h: number }
  if (part === 'face' || part === 'all') {
    const b = chart.box
    const padX = (b.x1 - b.x0) * 0.3
    vb = { x: b.x0 - padX * 0.4, y: b.y0 - unit * 4, w: b.x1 - b.x0 + padX * 1.4, h: b.y1 - b.y0 + unit * 8 }
  } else if (part === 'brow' || part === 'eye') {
    // 눈 쪽은 귀(광대 옆) 이름표까지 들게 조금 더 아래로
    const y0 = Math.min(...ys(['browR', 'browL'])) - unit * 9, y1 = Math.max(...ys(['eyeR', 'eyeL']), part === 'eye' ? a.cheekR.y + unit * 14 : -Infinity) + unit * 9
    vb = { x: a.cheekR.x - unit * 14, y: y0, w: faceW + unit * 28, h: y1 - y0 }
  } else {
    // 입 쪽은 턱 아래 地閣 이름표까지
    const y0 = a.nasion.y - unit * 4, y1 = a.chin.y + unit * (part === 'mouth' ? 13 : 6)
    vb = { x: a.cheekR.x - unit * 22, y: y0, w: faceW + unit * 44, h: y1 - y0 }
  }
  if (art) vb = fitInside(vb, art.aspect, width, height)
  return (
    <figure className={`pg-face-zoom pg-face-zoom--${part}${art ? ' pg-face-zoom--art' : ''}`}>
      <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="잰 부위">
        <image href={photo} x={0} y={0} width={width} height={height} className="pg-face-chart-photo" preserveAspectRatio="none" />
        <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} className="pg-face-chart-veil" />
        <ZoomMarks chart={chart} part={part} report={report} />
      </svg>
    </figure>
  )
}

/** 그림 확대 상자 — 칸 비(aspect)만큼 가로로 넓히고(그림이 허락하는 만큼), 그림 밖으로 나가지 않게 밀어 넣는다 */
function fitInside(vb: { x: number; y: number; w: number; h: number }, aspect: number, width: number, height: number) {
  let { x, y, w, h } = vb
  if (h > height) { y += (h - height) / 2; h = height }
  if (w > width) { x += (w - width) / 2; w = width }
  const want = Math.min(width, h * aspect)
  if (want > w) { x -= (want - w) / 2; w = want }
  x = Math.max(0, Math.min(width - w, x))
  y = Math.max(0, Math.min(height - h, y))
  return { x, y, w, h }
}

/**
 * 영상판 족자 — 비단에 걸린 초상(AI 초상 · 세피아 사진) 위에 풀이 쪽마다 잰 부위를 먹선 · 붉은 선으로 그린다(2026-12-08 사용자 지시).
 * chart 는 족자에 건 그림에서 다시 찾은 얼굴 점(그림 픽셀), place 는 그림이 비단(w×h)에 놓인 자리(video-stage silkCover)
 */
export function ScrollMarks({ chart, part, report, w, h, place }: {
  chart: ChartGeometry; part: ZoomPart; report: FaceReport; w: number; h: number; place: { s: number; dx: number; dy: number }
}) {
  return (
    <svg className="pg-face-scroll-marks" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <g transform={`translate(${place.dx} ${place.dy}) scale(${place.s})`}>
        <ZoomMarks chart={chart} part={part} report={report} tingSide="left" delay={0.2} k={1.7} />
      </g>
    </svg>
  )
}
