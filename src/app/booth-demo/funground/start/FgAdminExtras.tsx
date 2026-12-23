'use client'

// 별내 체험기 관리자 창에 더한 것(2026-12-21 사용자 지시) — 이 기기에서 정한 것은 이 기기에만(다른 포토부스 · 키오스크와 따로).
//   FgPinChange: 「이 기기 설정」 맨 아래 — 이 기기 전용 관리자 비밀번호(서버 device-config, 설치 기기 키로 묶임 · src/lib/screen-backgrounds/device-pin.ts)
//   FgAutoSettings: 「이 기기 설정」 맨 위 — 자동 촬영 · 자동 인쇄(초) · 인쇄 뒤 처음으로 · 시작 화면 음악(이 기기 localStorage · src/lib/funground/device-settings.ts, 원격 관리 화면에서도 바꾼다)
//   FgStatsView: 「이 기기 통계」 — 6종 시작 · 결과 완성 · 인화 · QR(이 기기 localStorage · src/lib/funground/stats.ts)

import { useCallback, useEffect, useMemo, useState } from 'react'
import { BarChart3, Camera, Home as HomeIcon, KeyRound, Mic, Music, Printer } from 'lucide-react'
import { adminCall, errorText } from '@/components/kiosk-admin/admin-ui'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import type { FungroundProgram } from '@/lib/funground/demo'
import { FG_STAT_PROGRAMS, rangeDays, summarizeFg, useFgStats, type StatRange } from '@/lib/funground/stats'
import { BarChart, type Bar } from '@/app/booth/admin/StatsView'
import { FG_AUTO_PRINT_CHOICES, FG_BGM_LEVELS, FG_HOME_AFTER_PRINT_S, FG_SHOT_COUNT_S, FG_VOICE_LEVELS, saveFgSettings, useFgSettings } from '@/lib/funground/device-settings'

const PIN_LENGTH = 6
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '지우기', '0', '취소'] as const
type PinStep = 'current' | 'next' | 'again'
const STEP_TEXT: Record<PinStep, string> = { current: '지금 비밀번호 6자리', next: '새 비밀번호 6자리', again: '새 비밀번호를 한 번 더' }
const when = (at: number) => new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at))

/** 크기 칸 글 — 0 은 끔, 1 은 기본 */
const levelText = (v: number) => (v === 0 ? '끔' : v === 1 ? '100%(기본)' : `${Math.round(v * 100)}%`)
/** 목소리 크기를 고르면 그 크기로 한마디(COLOR! 서하 「이 사진으로 할까요?」) — 들어 보고 고르게 */
const VOICE_SAMPLE = '/assets/funground-video/color/voice/photo-ok.m4a'
let sample: HTMLAudioElement | null = null
function playVoiceSample(level: number) {
  if (typeof Audio === 'undefined' || level <= 0) return
  sample?.pause()
  sample = new Audio(VOICE_SAMPLE)
  sample.volume = level
  void sample.play().catch(() => undefined)
}

/** 촬영 · 인쇄 자동 — 누르는 대로 바로 적용(다음 손님부터가 아니라 지금 화면부터) */
export function FgAutoSettings() {
  const v = useFgSettings()
  const onOff = (on: boolean, set: (next: boolean) => void) => (
    <>
      <button type="button" className="rt-choice" aria-pressed={on} onClick={() => set(true)}>켜기</button>
      <button type="button" className="rt-choice" aria-pressed={!on} onClick={() => set(false)}>끄기</button>
    </>
  )
  return (
    <>
      <section className="bad-common-row">
        <b><Camera size={20} aria-hidden="true" /> 자동 촬영</b>
        <div className="bad-common-opts">{onOff(v.autoShot, (autoShot) => saveFgSettings({ autoShot }))}</div>
        <span className="bad-note">켜면 손님이 화면을 똑바로 보면 저절로 {FG_SHOT_COUNT_S}초를 세고 찍어요. 끄면 「촬영하기」 단추로만 찍어요(단추도 {FG_SHOT_COUNT_S}초).</span>
      </section>
      <section className="bad-common-row bad-common-row--wide">
        <b><Printer size={20} aria-hidden="true" /> 자동 인쇄</b>
        <div className="bad-common-opts bad-common-opts--wrap">
          {onOff(v.autoPrint, (autoPrint) => saveFgSettings({ autoPrint }))}
          <span className="fga-sep" aria-hidden="true" />
          {FG_AUTO_PRINT_CHOICES.map((sec) => (
            <button key={sec} type="button" className="rt-choice" aria-pressed={v.autoPrintSec === sec} disabled={!v.autoPrint} onClick={() => saveFgSettings({ autoPrintSec: sec })}>{sec}초 뒤</button>
          ))}
        </div>
        <span className="bad-note">결과가 나오고 {v.autoPrintSec}초 동안 손대지 않으면 인쇄해요. 손님이 화면을 만지면 처음부터 다시 세고, 위의 「인쇄 안 함」으로 멈출 수 있어요. 한 결과에 한 번만.</span>
      </section>
      <section className="bad-common-row">
        <b><HomeIcon size={20} aria-hidden="true" /> 인쇄 뒤 처음으로</b>
        <div className="bad-common-opts">{onOff(v.autoHome, (autoHome) => saveFgSettings({ autoHome }))}</div>
        <span className="bad-note">프린터로 보내고 {FG_HOME_AFTER_PRINT_S}초 뒤 시작 화면으로 돌아가요(남은 초가 화면에 보여요). 인쇄가 실패하면 돌아가지 않아요.</span>
      </section>
      <section className="bad-common-row">
        <b><Music size={20} aria-hidden="true" /> 시작 화면 음악</b>
        <div className="bad-common-opts">{onOff(v.lobbyBgm, (lobbyBgm) => saveFgSettings({ lobbyBgm }))}</div>
        <span className="bad-note">체험을 고르는 시작 화면에서 배경음악을 은은하게 틀어요. 체험에 들어가면 그 체험 음악으로 바뀌어요. 크기는 위의 「소리 크기」를 따라요.</span>
      </section>
      <section className="bad-common-row bad-common-row--wide">
        <b><Music size={20} aria-hidden="true" /> 배경음악 크기</b>
        <div className="bad-common-opts bad-common-opts--wrap">
          {FG_BGM_LEVELS.map((lv) => (
            <button key={lv} type="button" className="rt-choice" aria-pressed={v.bgmLevel === lv} onClick={() => saveFgSettings({ bgmLevel: lv })}>{levelText(lv)}</button>
          ))}
        </div>
        <span className="bad-note">시작 화면 · 6종 체험의 배경음악만 커지고 작아져요(지금 시작 화면 음악으로 바로 들어 볼 수 있어요). 길잡이가 말할 때는 음악이 저절로 작아져요.</span>
      </section>
      <section className="bad-common-row bad-common-row--wide">
        <b><Mic size={20} aria-hidden="true" /> 목소리 크기</b>
        <div className="bad-common-opts bad-common-opts--wrap">
          {FG_VOICE_LEVELS.map((lv) => (
            <button key={lv} type="button" className="rt-choice" aria-pressed={v.voiceLevel === lv} onClick={() => { saveFgSettings({ voiceLevel: lv }); playVoiceSample(lv) }}>{levelText(lv)}</button>
          ))}
        </div>
        <span className="bad-note">6종 길잡이 목소리(안내 · 인쇄 중 · 자동 촬영 안내)만 바뀌어요. 누르면 그 크기로 한마디 들려 드려요. 100%가 녹음 그대로 가장 큰 소리예요. 단추 · 셔터 효과음과 모든 소리는 위의 「소리 크기」가 함께 줄여요.</span>
      </section>
    </>
  )
}

/** 이 기기 전용 관리자 비밀번호 — 지금 → 새 것 → 한 번 더. 숫자판으로(터치 화면이라 글자판이 뜨지 않는다) */
export function FgPinChange({ deviceKey, offline }: { deviceKey: string | undefined; offline: boolean }) {
  const [state, setState] = useState<{ own: boolean; updatedAt: number | null } | null>(null)
  const [loadError, setLoadError] = useState('')
  const [step, setStep] = useState<PinStep | null>(null)
  const [reset, setReset] = useState(false)
  const [entered, setEntered] = useState<{ current: string; next: string }>({ current: '', next: '' })
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)

  const load = useCallback(async () => {
    if (!deviceKey || offline) return
    try {
      setState(await adminCall<{ own: boolean; updatedAt: number | null }>(`/api/screen-backgrounds/device-pin?device=${encodeURIComponent(deviceKey)}`))
      setLoadError('')
    } catch (error) { setLoadError(errorText(error, '기기 설정을 읽지 못했어요.')) }
  }, [deviceKey, offline])
  useEffect(() => { const t = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(t) }, [load])

  const begin = (withReset: boolean) => { setReset(withReset); setStep('current'); setPin(''); setEntered({ current: '', next: '' }); setMessage(null) }
  const cancel = () => { setStep(null); setPin('') }

  const submit = async (current: string, next: string | null) => {
    setBusy(true)
    try {
      const result = await adminCall<{ own: boolean }>('/api/screen-backgrounds/device-pin', 'POST', next === null ? { device: deviceKey, current, reset: true } : { device: deviceKey, current, next })
      // 인터넷이 끊겼을 때 앱이 확인하는 비밀번호도 바꾼다(공통으로 되돌리면 다음에 공통 비밀번호로 열 때 앱이 새로 기억한다)
      if (next) await getBoothShell()?.rememberPin?.(next).catch(() => undefined)
      setStep(null)
      setMessage({ tone: 'ok', text: next ? '이 기기 비밀번호를 바꿨어요. 다음부터 새 비밀번호로 열어요.' : '공통 비밀번호로 되돌렸어요.' })
      setState({ own: result.own, updatedAt: result.own ? Date.now() : null })
    } catch (error) {
      setMessage({ tone: 'bad', text: errorText(error, '바꾸지 못했어요.') })
      setStep('current'); setEntered({ current: '', next: '' })
    } finally { setBusy(false); setPin('') }
  }

  const press = (key: typeof KEYS[number]) => {
    if (busy || !step) return
    if (key === '취소') return cancel()
    if (key === '지우기') return setPin((p) => p.slice(0, -1))
    const value = (pin + key).slice(0, PIN_LENGTH)
    setPin(value)
    if (value.length < PIN_LENGTH) return
    window.setTimeout(() => {
      setPin('')
      setMessage(null)
      if (step === 'current') {
        if (reset) { void submit(value, null); return }
        setEntered({ current: value, next: '' }); setStep('next')
      } else if (step === 'next') {
        if (value === entered.current) { setMessage({ tone: 'bad', text: '지금 비밀번호와 달라야 해요.' }); return }
        setEntered((e) => ({ ...e, next: value })); setStep('again')
      } else if (value !== entered.next) {
        setMessage({ tone: 'bad', text: '두 번 누른 새 비밀번호가 달라요. 새 비밀번호부터 다시 눌러 주세요.' }); setStep('next')
      } else void submit(entered.current, value)
    }, 120)
  }

  const blocked = !deviceKey ? '이 기기의 설치 키를 찾지 못했어요(별내 체험기 앱에서만 바꿀 수 있어요).' : offline ? '인터넷이 연결되면 바꿀 수 있어요.' : null
  return (
    <section className="bad-common-row fga-pin">
      <b><KeyRound size={20} aria-hidden="true" /> 관리자 비밀번호</b>
      {!step && (
        <div className="bad-common-opts">
          <button type="button" className="rt-btn rt-btn--primary" disabled={!!blocked} onClick={() => begin(false)}>비밀번호 바꾸기</button>
          {state?.own && <button type="button" className="rt-btn" disabled={!!blocked} onClick={() => begin(true)}>공통 비밀번호로 되돌리기</button>}
        </div>
      )}
      {step && (
        <div className="fga-pin-pad">
          <p className="fga-pin-step">{reset && step === 'current' ? '되돌리려면 지금 비밀번호 6자리' : STEP_TEXT[step]}</p>
          <div className="dpin-dots" role="img" aria-label={`${pin.length}자리 입력됨`}>
            {Array.from({ length: PIN_LENGTH }, (_, i) => <i key={i} data-on={i < pin.length || undefined} />)}
          </div>
          <div className="dpin-pad">
            {KEYS.map((key) => <button key={key} type="button" className="rt-btn" data-word={key.length > 1 || undefined} disabled={busy} onClick={() => press(key)}>{key}</button>)}
          </div>
        </div>
      )}
      {message && <p className="fga-pin-msg" data-tone={message.tone} role={message.tone === 'bad' ? 'alert' : 'status'}>{message.text}</p>}
      <span className="bad-note">
        {blocked ?? loadError ?? ''}
        {!blocked && !loadError && (state === null ? '확인하는 중…'
          : state.own ? `이 기기 전용 비밀번호를 쓰는 중${state.updatedAt ? ` · ${when(state.updatedAt)}에 바꿈` : ''}. 다른 포토부스 · 키오스크 비밀번호와 따로예요.`
            : '지금은 다른 기기와 같은 공통 비밀번호예요. 바꾸면 이 기기만 새 비밀번호로 열려요.')}
        {' '}잊으면 에이센트에 알려 주세요(공통 비밀번호로 되돌려 드려요).
      </span>
    </section>
  )
}

const RANGES: { id: StatRange; label: string }[] = [
  { id: 'today', label: '오늘' }, { id: 'yesterday', label: '어제' }, { id: '7d', label: '최근 7일' }, { id: '30d', label: '최근 30일' },
]
const TILE = (key: string) => `/assets/funground-video/tiles/${key}.webp`

/** 이 기기 통계 — 6종 손님(시작) · 결과 완성 · 인화 · QR */
export function FgStatsView({ programs }: { programs: readonly FungroundProgram[] }) {
  const file = useFgStats()
  const [range, setRange] = useState<StatRange>('today')
  const [now] = useState(() => Date.now())
  const days = useMemo(() => rangeDays(range, now), [range, now])
  const sum = useMemo(() => summarizeFg(file, days), [file, days])
  const t = sum.total
  const rate = t.start ? Math.round((t.done / t.start) * 100) : null
  const oneDay = range === 'today' || range === 'yesterday'
  const bars = useMemo<Bar[]>(() => {
    if (oneDay) {
      const used = t.hours.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0)
      const from = Math.min(10, ...used), to = Math.max(21, ...used)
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
  const nameOf = new Map(programs.map((p) => [p.key.split('-')[1], p]))
  const rows = FG_STAT_PROGRAMS.map((key) => ({ key, cell: sum.byProgram[key] }))
  const maxStart = Math.max(1, ...rows.map((r) => r.cell?.start ?? 0))

  return (
    <div className="bad-stats">
      <div className="bad-stats-head">
        <div className="bad-common-opts" role="radiogroup" aria-label="기간">
          {RANGES.map((r) => <button key={r.id} type="button" role="radio" className="rt-choice" aria-checked={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>)}
        </div>
        <span className="bad-note">최근 90일 · 서버에도 모아 둬요(원격 관리 화면) · 가상 손님 시험 · 데모 링크는 세지 않아요</span>
      </div>
      {t.start + t.done + t.print + t.qr === 0 ? (
        <div className="bad-stats-empty">
          <BarChart3 size={40} aria-hidden="true" />
          <b>이 기간에는 기록이 없어요</b>
          <span>손님이 시작 화면에서 체험을 누르면 쌓여요.</span>
        </div>
      ) : (
        <div className="bad-stats-body rt-scroll">
          <div className="bad-stats-tiles">
            <div className="bad-stat"><span>손님</span><b>{t.start}<small>명</small></b><em>체험을 누른 수</em></div>
            <div className="bad-stat"><span>결과 완성</span><b>{t.done}<small>명</small></b><em>{rate === null ? '—' : `시작한 손님의 ${rate}%`}</em></div>
            <div className="bad-stat"><span>인화 · QR</span><b>{t.print}<small>장</small> · {t.qr}<small>번</small></b><em>4×6 인화 · 휴대폰 받기</em></div>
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
            <h4>체험별</h4>
            <table className="bad-stats-table">
              <thead><tr><th scope="col">체험</th><th scope="col">손님</th><th scope="col">완성</th><th scope="col">인화</th><th scope="col">QR</th></tr></thead>
              <tbody>
                {rows.map(({ key, cell }) => {
                  const p = nameOf.get(key)
                  return (
                    <tr key={key}>
                      <th scope="row">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="fga-stat-thumb" src={TILE(key)} alt="" />
                        <span><em>{p?.tag ?? key.toUpperCase()}</em>{p?.name ?? ''}</span>
                      </th>
                      <td><span className="bad-stats-num">{cell?.start ?? 0}</span><i className="bad-stats-bar" style={{ width: `${((cell?.start ?? 0) / maxStart) * 100}%` }} aria-hidden="true" /></td>
                      <td>{cell?.done ?? 0}</td>
                      <td>{cell?.print ?? 0}장</td>
                      <td>{cell?.qr ?? 0}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </div>
  )
}
