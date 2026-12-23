'use client'

// 관리자 창 「통계」 — 이 부스 손님 수 · 결과 완성 · 인화지 장수(2026-12-09 사용자 요청). 기록은 src/lib/booth/stats.ts(이 기기, 최근 90일).
//   기간: 오늘 · 어제 · 최근 7일 · 최근 30일. 그래프는 한 가지(손님 시작 수)만 — 오늘 · 어제는 시간대별, 7 · 30일은 날짜별.
//   막대를 누르면 그 칸의 수가 위에 뜬다(처음엔 가장 많은 칸). 프로그램별 표가 그래프의 표 보기 역할도 한다.

import { useMemo, useState } from 'react'
import { BarChart3, Trash2 } from 'lucide-react'
import { clearStats, rangeDays, summarize, useBoothStats, type StatRange } from '@/lib/booth/stats'
import { modeInfo } from './mode-info'
import { Thumb } from './AdminViews'

const RANGES: { id: StatRange; label: string }[] = [
  { id: 'today', label: '오늘' },
  { id: 'yesterday', label: '어제' },
  { id: '7d', label: '최근 7일' },
  { id: '30d', label: '최근 30일' },
]

export interface Bar { key: string; label: string; tip: string; value: number; tick: boolean }

export function BarChart({ bars, unit }: { bars: Bar[]; unit: string }) {
  const max = Math.max(1, ...bars.map((b) => b.value))
  const peak = bars.reduce((best, b) => (b.value > (best?.value ?? 0) ? b : best), null as Bar | null)
  const [picked, setPicked] = useState<string | null>(null)
  const shown = bars.find((b) => b.key === picked) ?? peak
  return (
    <div className="bad-chart" role="group" aria-label={`손님 시작 수 · ${unit}`}>
      <div className="bad-chart-plot">
        {[0.5, 1].map((f) => <span key={f} className="bad-chart-grid" style={{ bottom: `${f * 100}%` }} aria-hidden="true" />)}
        {bars.map((b) => (
          <button
            key={b.key} type="button" className="bad-chart-bar" data-on={shown?.key === b.key || undefined}
            aria-label={`${b.tip} ${b.value}명`} onClick={() => setPicked(b.key)}
          >
            {shown?.key === b.key && b.value > 0 && <span className="bad-chart-tip">{b.tip} · {b.value}명</span>}
            <i style={{ height: `${(b.value / max) * 100}%` }} />
          </button>
        ))}
      </div>
      <div className="bad-chart-axis" aria-hidden="true">
        {bars.map((b) => <span key={b.key}>{b.tick ? b.label : ''}</span>)}
      </div>
    </div>
  )
}

export function StatsView({ boothName }: { boothName: string }) {
  const file = useBoothStats()
  const [range, setRange] = useState<StatRange>('today')
  const [now] = useState(() => Date.now())
  const [confirmClear, setConfirmClear] = useState(false)
  const days = useMemo(() => rangeDays(range, now), [range, now])
  const sum = useMemo(() => summarize(file, days), [file, days])
  const t = sum.total
  const rate = t.start ? Math.round((t.done / t.start) * 100) : null
  const oneDay = range === 'today' || range === 'yesterday'

  const bars = useMemo<Bar[]>(() => {
    if (oneDay) {
      // 9시~21시를 기본으로, 그 밖에 손님이 있었으면 넓힌다
      const used = t.hours.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0)
      const from = Math.min(9, ...used), to = Math.max(21, ...used)
      return Array.from({ length: to - from + 1 }, (_, i) => {
        const h = from + i
        return { key: `h${h}`, label: `${h}`, tip: `${h}시`, value: t.hours[h], tick: h % 3 === 0 }
      })
    }
    const list = [...sum.byDay].reverse()
    return list.map((d, i) => {
      const [, m, dd] = d.day.split('-')
      return { key: d.day, label: `${Number(m)}/${Number(dd)}`, tip: `${Number(m)}월 ${Number(dd)}일`, value: d.cell.start, tick: list.length <= 7 || i % 5 === 0 || i === list.length - 1 }
    })
  }, [oneDay, t.hours, sum.byDay])

  const peakHour = t.hours.reduce((best, v, h) => (v > t.hours[best] ? h : best), 0)
  const maxStart = Math.max(1, ...sum.byMode.map((r) => r.cell.start))

  return (
    <div className="bad-stats">
      <div className="bad-stats-head">
        <div className="bad-common-opts" role="radiogroup" aria-label="기간">
          {RANGES.map((r) => (
            <button key={r.id} type="button" role="radio" className="rt-choice" aria-checked={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>
          ))}
        </div>
        <span className="bad-note">{boothName ? `「${boothName}」 ` : '이 부스 '}기록 · 데모는 세지 않아요</span>
      </div>

      {t.start + t.done + t.print === 0 ? (
        <div className="bad-stats-empty">
          <BarChart3 size={40} aria-hidden="true" />
          <b>이 기간에는 기록이 없어요</b>
          <span>손님이 시작을 누르면 이 부스에 기록돼요. 최근 90일까지 남아요.</span>
        </div>
      ) : (
        <div className="bad-stats-body rt-scroll">
          <div className="bad-stats-tiles">
            <div className="bad-stat"><span>손님</span><b>{t.start}<small>명</small></b><em>시작을 누른 손님</em></div>
            <div className="bad-stat"><span>결과 완성</span><b>{t.done}<small>명</small></b><em>{rate === null ? '—' : `시작한 손님의 ${rate}%`}</em></div>
            <div className="bad-stat"><span>인화</span><b>{t.print}<small>장</small></b><em>인화지 장수</em></div>
            <div className="bad-stat">
              {oneDay
                ? <><span>가장 붐빈 때</span><b>{t.start ? `${peakHour}시` : '—'}</b><em>{t.start ? `${t.hours[peakHour]}명 시작` : ''}</em></>
                : <><span>하루 평균</span><b>{Math.round((t.start / days.length) * 10) / 10}<small>명</small></b><em>{days.length}일 기준</em></>}
            </div>
          </div>

          <section className="bad-stats-section">
            <h4>{oneDay ? '시간대별 손님' : '날짜별 손님'}</h4>
            <BarChart key={range} bars={bars} unit={oneDay ? '시간대별' : '날짜별'} />
          </section>

          <section className="bad-stats-section">
            <h4>프로그램별</h4>
            <table className="bad-stats-table">
              <thead><tr><th scope="col">프로그램</th><th scope="col">손님</th><th scope="col">완성</th><th scope="col">인화</th></tr></thead>
              <tbody>
                {sum.byMode.map(({ mode, cell }) => {
                  const info = modeInfo(mode)
                  return (
                    <tr key={mode}>
                      <th scope="row">
                        <Thumb info={info} size="sm" />
                        <span><em>{info.wordmark}</em>{info.name}</span>
                      </th>
                      <td><span className="bad-stats-num">{cell.start}</span><i className="bad-stats-bar" style={{ width: `${(cell.start / maxStart) * 100}%` }} aria-hidden="true" /></td>
                      <td>{cell.done}</td>
                      <td>{cell.print}장</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>

          <div className="bad-stats-foot">
            {confirmClear ? (
              <>
                <span className="bad-note">이 부스의 통계를 모두 지울까요? 되돌릴 수 없어요.</span>
                <button type="button" className="rt-btn" onClick={() => setConfirmClear(false)}>취소</button>
                <button type="button" className="rt-btn bad-danger" onClick={() => { clearStats(); setConfirmClear(false) }}>모두 지우기</button>
              </>
            ) : (
              <button type="button" className="rt-btn" onClick={() => setConfirmClear(true)}><Trash2 size={18} aria-hidden="true" /> 통계 지우기</button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
