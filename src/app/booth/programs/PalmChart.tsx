'use client'

// PALM! 손금 — 만드는 중 쪽: 「정밀 분석」(2026-12-08 사용자 지시: 관상처럼 실제 손금 읽기를 단계마다 보여 준다).
// 찍은 손을 옅게 깔고 손금 보는 이가 보는 차례대로 — 손 윤곽 → 손 21점 → 손바닥 · 손가락 재기 → 세 큰 손금 긋기 → 운명선 찾기 → 원전 대조 → 감정서 쓰기.
// 점 · 선은 손님 손의 실제 자리(palm-scan.ts), 숫자는 실제로 잰 값(palm-measure.ts)이다. 시간만 일부러 늘린다(ReadingFlow Generate 가 PALM_ANALYSIS_MS 동안 기다린다).

import { useEffect, useState } from 'react'
import { LINE_NAMES, type PalmReport } from '@/lib/booth/programs/palm-reading'
import type { PalmScan } from './palm-scan'

/** 분석 단계 — [이름, 시작(초)]. 마지막 「감정서 쓰기」는 인화가 끝날 때까지 */
export const PALM_ANALYSIS: [string, number][] = [
  ['손 편 채 잠시 — 少待片時', 0], ['손 21점 찍기', 1.8], ['손바닥 · 손가락 재기', 4.0], ['三才紋 세 줄 긋기', 7.0], ['玉柱紋(운명선) 찾기', 10.4], ['『神相全編』 · 수상학 대조', 12.6], ['감정서 쓰기', 15.0],
]
export const PALM_ANALYSIS_MS = 16_500

const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]]
const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')

export function PalmChart({ scan, photo, report, bare = false }: {
  scan: PalmScan; photo: string; report: PalmReport | null
  /** 이름표 · 잰 값 칸 없이 손만 가운데에(롯데시네마 사주 + 손금 — 2026-12-29 「손금 줄 긋는 그림이 가운데가 안 맞아」: 숨긴 양옆 칸 너비가 달라 손이 왼쪽으로 쏠렸다) */
  bare?: boolean
}) {
  const [phase, setPhase] = useState(0)
  useEffect(() => {
    const timers = PALM_ANALYSIS.slice(1).map(([, at], i) => window.setTimeout(() => setPhase(i + 1), at * 1000))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [])
  const m = scan.marks
  const xs = m.map((p) => p.x), ys = m.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const size = Math.max(x1 - x0, y1 - y0)
  const unit = size / 100
  // 왼쪽 이름표 칸 + 손 둘레 + 오른쪽 숫자 칸
  const vb = bare
    ? { x: x0 - unit * 8, y: y0 - unit * 6, w: x1 - x0 + unit * 16, h: y1 - y0 + unit * 14 }
    : { x: x0 - unit * 44, y: y0 - unit * 6, w: x1 - x0 + unit * 104, h: y1 - y0 + unit * 14 }
  const v = scan.measure.values
  const line = (id: string) => scan.lines.find((l) => l.id === id)
  // 이름표 — 왼쪽 칸에 위에서부터, 선의 한 점까지 가는 줄(관상 상도와 같은 꼴)
  const ALONG = { heart: 0.3, head: 0.25, life: 0.6, fate: 0.45 } as const
  const tags = (['heart', 'head', 'life', 'fate'] as const).map((id) => {
    const l = line(id)
    return l ? { id, at: l.pts[Math.min(l.end, Math.floor(l.end * ALONG[id]))] } : null
  }).filter((t): t is { id: 'heart' | 'head' | 'life' | 'fate'; at: { x: number; y: number } } => Boolean(t)).sort((a, b) => a.at.y - b.at.y)
  const slots: number[] = []
  tags.forEach((t, i) => slots.push(i ? Math.max(t.at.y, slots[i - 1] + unit * 13) : t.at.y))
  const lx = vb.x + unit * 2
  const rx = x1 + unit * 11
  const callouts: { text: string; phase: number }[] = [
    { text: v.palmRatio != null ? `손바닥 세로 ÷ 가로 ${v.palmRatio.toFixed(2)}` : '손바닥 비', phase: 2 },
    { text: v.fingerRatio != null ? `중지 ÷ 손바닥 ${v.fingerRatio.toFixed(2)}` : '손가락 길이', phase: 2 },
    { text: v.digitRatio != null ? `검지 ÷ 약지 ${v.digitRatio.toFixed(2)}` : '검지 · 약지', phase: 2 },
    { text: v.thumbAngle != null ? `엄지 벌림 ${Math.round(v.thumbAngle)}°` : '엄지 벌림', phase: 2 },
    { text: v.headSlope != null ? `두뇌선 기울기 ${Math.round(v.headSlope)}°` : '두뇌선', phase: 3 },
    { text: v.lifeArc != null ? `생명선 활 너비 ${v.lifeArc.toFixed(2)}` : '생명선', phase: 3 },
    { text: `운명선 ${line('fate')?.present ? `뚜렷함 ${Math.round((v.fateClear ?? 0) * 100)}%` : '옅음'}`, phase: 4 },
  ]
  const order: ('life' | 'head' | 'heart')[] = ['life', 'head', 'heart']
  const scanning = phase < 6
  return (
    <figure className="pg-palm-chart" data-phase={phase}>
      <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="손을 재어 손금을 긋는 그림">
        <clipPath id="pg-palm-chart-clip"><rect x={x0 - unit * 8} y={vb.y} width={x1 - x0 + unit * 16} height={vb.h} rx={unit * 2} /></clipPath>
        <g clipPath="url(#pg-palm-chart-clip)">
          <image href={photo} x={0} y={0} width={scan.width} height={scan.height} className="pg-palm-chart-photo" preserveAspectRatio="none" />
          <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} className="pg-palm-chart-veil" />
          {scanning && <rect x={x0 - unit * 8} width={x1 - x0 + unit * 16} height={unit * 1.1} y={vb.y} className="pg-palm-chart-beam" style={{ ['--sweep' as string]: `${vb.h}px` }} />}
        </g>
        {/* ① 손 윤곽 — 뼈대 */}
        {BONES.map((b, i) => <path key={i} d={path(b.map((k) => m[k]))} pathLength={1} className="pg-palm-chart-bone" style={{ strokeWidth: unit * 0.45, animationDelay: `${0.2 + i * 0.22}s` }} />)}
        {/* ② 21점 */}
        {phase >= 1 && m.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={unit * 0.9} className="pg-palm-chart-dot" style={{ animationDelay: `${i * 0.07}s` }} />)}
        {/* ③ 재는 선 — 손바닥 세로 · 가로 */}
        {phase >= 2 && <>
          <line x1={m[0].x} y1={m[0].y} x2={m[9].x} y2={m[9].y} className="pg-palm-chart-measure" style={{ strokeWidth: unit * 0.4, strokeDasharray: `${unit * 1.6} ${unit * 1.2}` }} />
          <line x1={m[5].x} y1={m[5].y} x2={m[17].x} y2={m[17].y} className="pg-palm-chart-measure" style={{ strokeWidth: unit * 0.4, strokeDasharray: `${unit * 1.6} ${unit * 1.2}`, animationDelay: '.4s' }} />
        </>}
        {/* ④ 세 큰 손금 · ⑤ 운명선 */}
        {phase >= 3 && order.map((id, i) => {
          const l = line(id)
          return l && <path key={id} d={path(l.pts.slice(0, l.end + 1))} pathLength={1} className={`pg-palm-chart-line pg-palm-chart-line--${id}`} style={{ strokeWidth: unit * (0.6 + l.clarity * 0.5), animationDelay: `${i * 0.9}s` }} />
        })}
        {phase >= 4 && line('fate') && (() => {
          const l = line('fate')!
          return <path d={path(l.pts.slice(0, l.end + 1))} pathLength={1} className={`pg-palm-chart-line pg-palm-chart-line--fate${l.present ? '' : ' pg-palm-chart-line--faint'}`} style={{ strokeWidth: unit * (l.present ? 0.8 : 0.5) }} />
        })()}
        {/* 손금 이름표 — 왼쪽 칸, 원전과 대조하면 유형 이름이 붙는다 */}
        {!bare && phase >= 3 && tags.map((t, i) => {
          if (t.id === 'fate' && phase < 4) return null
          const type = phase >= 5 && report ? report.lines[t.id].type : null
          return (
            <g key={t.id} className="pg-palm-chart-tag" style={{ animationDelay: `${(t.id === 'fate' ? 0 : ['life', 'head', 'heart'].indexOf(t.id) * 0.9) + 0.6}s` }}>
              <line x1={lx + unit * 34} y1={slots[i]} x2={t.at.x} y2={t.at.y} strokeWidth={unit * 0.3} />
              <circle cx={t.at.x} cy={t.at.y} r={unit * 1.1} />
              <text x={lx} y={slots[i] - unit * 1} fontSize={unit * 5.2} className={`pg-palm-chart-tag-name pg-palm-chart-tag-name--${t.id}`}>{LINE_NAMES[t.id].hanja}</text>
              {type && <text key={type} x={lx} y={slots[i] + unit * 4.6} fontSize={unit * 3.4} className="pg-palm-chart-tag-type">{type}</text>}
            </g>
          )
        })}
        {/* 잰 값 — 오른쪽 칸 */}
        {!bare && callouts.map((c, i) => phase >= c.phase && (
          <text key={c.text} x={rx} y={y0 + unit * (6 + i * 9)} fontSize={unit * 4} className="pg-palm-chart-value" style={{ animationDelay: `${(i % 4) * 0.35}s` }}>{c.text}</text>
        ))}
      </svg>
      <figcaption className="pg-palm-chart-steps" aria-live="polite">
        {PALM_ANALYSIS.map(([name], i) => (
          <span key={name} data-state={i < phase ? 'done' : i === phase ? 'now' : 'wait'}>{i < phase ? '✓' : i === phase ? '◉' : '·'} {name}</span>
        ))}
      </figcaption>
    </figure>
  )
}

/** 풀이 쪽 그림 — 손 하나에 고른 선만 붉게(나머지는 옅게), 이름표 */
export function PalmZoom({ scan, photo, hot }: { scan: PalmScan; photo: string; hot: ('life' | 'head' | 'heart' | 'fate' | 'hand')[] }) {
  const m = scan.marks
  // 손 전체(손 바탕 쪽) · 손바닥만(손금 쪽) — 손금 쪽은 손가락 뿌리 조금 위까지
  const ids = hot.includes('hand') ? m.map((_, i) => i) : [0, 1, 2, 5, 6, 9, 10, 13, 14, 17, 18]
  const pts = [...ids.map((i) => m[i]), ...(hot.includes('hand') ? [] : scan.lines.flatMap((l) => l.pts.slice(0, l.end + 1)))]
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const unit = Math.max(x1 - x0, y1 - y0) / 100
  const vb = { x: x0 - unit * 5, y: y0 - unit * 4, w: x1 - x0 + unit * 10, h: y1 - y0 + unit * 8 }
  // 이름표 자리 — 감정선은 새끼 쪽 시작, 두뇌선은 끝, 생명선은 아래, 운명선은 위(서로 겹치지 않게)
  const tagAt = (l: PalmScan['lines'][number]) => l.pts[Math.min(l.end, Math.floor(l.end * ({ heart: 0.08, head: 0.92, life: 0.8, fate: 0.85 } as const)[l.id]))]
  return (
    <figure className="pg-palm-zoom">
      <svg viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="잰 손금">
        <clipPath id={`pg-palm-zoom-clip-${hot.join('')}`}><rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} rx={unit * 2} /></clipPath>
        <g clipPath={`url(#pg-palm-zoom-clip-${hot.join('')})`}>
        <image href={photo} x={0} y={0} width={scan.width} height={scan.height} className="pg-palm-chart-photo" preserveAspectRatio="none" />
        <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} className="pg-palm-chart-veil" />
        {hot.includes('hand') && BONES.map((b, i) => <path key={i} d={path(b.map((k) => m[k]))} pathLength={1} className="pg-palm-chart-bone pg-palm-zoom-hot" style={{ strokeWidth: unit * 0.6, animationDelay: `${i * 0.12}s` }} />)}
        {scan.lines.map((l, i) => {
          const on = hot.includes(l.id)
          if (l.id === 'fate' && !l.present && !on) return null
          return <path key={l.id} d={path(l.pts.slice(0, l.end + 1))} pathLength={1}
            className={`pg-palm-chart-line pg-palm-chart-line--${l.id}${on ? ' pg-palm-zoom-hot' : ' pg-palm-zoom-dim'}${l.id === 'fate' && !l.present ? ' pg-palm-chart-line--faint' : ''}`}
            style={{ strokeWidth: unit * (on ? 1.1 : 0.6), animationDelay: `${0.15 + i * 0.2}s` }} />
        })}
        </g>
        {scan.lines.filter((l) => hot.includes(l.id)).map((l, i) => {
          const at = tagAt(l)
          return <text key={l.id} x={at.x} y={at.y - unit * 2.5} textAnchor="middle" fontSize={unit * 7} className={`pg-palm-zoom-tag pg-palm-chart-tag-name--${l.id}`} style={{ animationDelay: `${0.8 + i * 0.25}s` }}>{LINE_NAMES[l.id].hanja}</text>
        })}
      </svg>
    </figure>
  )
}
