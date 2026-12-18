'use client'

// 짐플렉스 두 앱(부스 · 데스크)의 「앱 관리」 창(2026-12-18 사용자 「업데이트하면 화면 오른쪽 아래를 길게 눌러 관리자 창 — 앱 버전 확인 · 최신으로 업데이트」).
//   화면 오른쪽 아래 모서리를 2초 → 번호 네 자리(부스는 운영자 번호, 데스크는 2580) → 앱 버전 · 화면 빌드 · 업데이트 확인 · 지금 업데이트 · 새로고침 · 다시 시작 · 끄기.
//   업데이트는 짐플렉스 전용 채널(tools/booth-app/app/jimff-update.js) — 다른 부스 · 키오스크에는 가지 않는다. 깔면 앱이 저절로 다시 켜진다.
//   부스의 운영자 화면(오른쪽 위 2초)과 다른 것 — 이 창은 앱 자체를 다룬다.

import { useCallback, useEffect, useState } from 'react'
import { CircleCheck, Download, KeyRound, MonitorCog, Power, RefreshCw, RotateCcw, Search, TriangleAlert, X } from 'lucide-react'
import { getBoothShell, type JimffAppInfo } from '@/lib/photobooth/booth-shell'
import './jimff-admin.css'

const HOLD_MS = 2000
/** 오른쪽 아래 모서리 크기(화면 px) */
const CORNER = 120
const IDLE_MS = 120_000
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const

/** 20261218-183005 → 12/18 18:30 */
export function buildLabel(build: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(build)
  return m ? `${Number(m[2])}/${Number(m[3])} ${m[4]}:${m[5]}` : build || '—'
}

export function JimffAppAdmin({ pin, label }: { pin: () => string; label: string }) {
  const [step, setStep] = useState<'none' | 'pin' | 'open'>('none')
  // 덮개 단추 없이 창 전체에서 오른쪽 아래 모서리 길게 누르기만 알아챈다 — 그 자리의 「인화」 같은 단추를 짧게 누르는 것은 그대로 된다.
  useEffect(() => {
    let timer: number | undefined
    let id = -1
    let fired = false
    const corner = (e: PointerEvent) => e.clientX >= window.innerWidth - CORNER && e.clientY >= window.innerHeight - CORNER
    const stop = () => { window.clearTimeout(timer); timer = undefined; id = -1 }
    const down = (e: PointerEvent) => {
      stop(); fired = false
      if (!corner(e)) return
      id = e.pointerId
      timer = window.setTimeout(() => { fired = true; timer = undefined; setStep((s) => (s === 'none' ? 'pin' : s)) }, HOLD_MS)
    }
    const move = (e: PointerEvent) => { if (e.pointerId === id && !corner(e)) stop() }
    const up = (e: PointerEvent) => { if (e.pointerId === id || fired) stop() }
    // 길게 눌러 창이 열린 뒤 손을 떼면 밑의 단추가 눌리지 않게 그 클릭 한 번은 삼킨다
    const click = (e: MouseEvent) => { if (fired) { fired = false; e.preventDefault(); e.stopPropagation() } }
    const menu = (e: MouseEvent) => { if (corner(e as unknown as PointerEvent)) e.preventDefault() }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', stop, true)
    window.addEventListener('click', click, true)
    window.addEventListener('contextmenu', menu, true)
    return () => {
      stop()
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', stop, true)
      window.removeEventListener('click', click, true)
      window.removeEventListener('contextmenu', menu, true)
    }
  }, [])
  return (
    <>
      {step === 'pin' && <AdminPin title="앱 관리 번호" pin={pin} onClose={() => setStep('none')} onOk={() => setStep('open')} />}
      {step === 'open' && <AppPanel label={label} onClose={() => setStep('none')} />}
    </>
  )
}

/** 번호 네 자리 — 세 번 틀리면 닫힌다 · 30초 손 안 대면 닫힌다 */
export function AdminPin({ title, pin, onClose, onOk }: { title: string; pin: () => string; onClose: () => void; onOk: () => void }) {
  const [digits, setDigits] = useState('')
  const [wrong, setWrong] = useState(0)
  const [touched, setTouched] = useState(0)
  useEffect(() => {
    const t = window.setTimeout(onClose, 30_000)
    return () => window.clearTimeout(t)
  }, [touched, onClose])
  const press = (key: (typeof KEYS)[number]) => {
    setTouched((n) => n + 1)
    if (key === 'clear') return setDigits('')
    if (key === 'back') return setDigits((d) => d.slice(0, -1))
    const next = (digits + key).slice(0, 4)
    setDigits(next)
    if (next.length < 4) return
    if (next === pin()) { onOk(); return }
    if (wrong + 1 >= 3) { onClose(); return }
    setWrong((n) => n + 1)
    window.setTimeout(() => setDigits(''), 350)
  }
  return (
    <div className="ja-veil" role="dialog" aria-label={title} onClick={onClose}>
      <div className="ja-pin" onClick={(e) => e.stopPropagation()} data-wrong={wrong || undefined}>
        <h2><KeyRound aria-hidden="true" />{title}</h2>
        <p className="ja-dots" aria-live="polite">{[0, 1, 2, 3].map((i) => <i key={i} data-on={i < digits.length || undefined} />)}</p>
        <p className="ja-note">{wrong ? '번호가 달라요' : '직원만 눌러 주세요'}</p>
        <div className="ja-keys">
          {KEYS.map((k) => <button key={k} type="button" data-key={k} onClick={() => press(k)} aria-label={k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k}>{k === 'back' ? '←' : k === 'clear' ? '지움' : k}</button>)}
        </div>
        <button type="button" className="ja-btn" onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}

function AppPanel({ label, onClose }: { label: string; onClose: () => void }) {
  const shell = getBoothShell()
  const jimff = shell?.jimff ?? null
  const [info, setInfo] = useState<JimffAppInfo | null>(null)
  const [busy, setBusy] = useState<'' | 'check' | 'update'>('')
  const [note, setNote] = useState<string | null>(null)
  const [touched, setTouched] = useState(0)
  const updating = Boolean(info?.progress && !['done', 'failed'].includes(info.progress.phase)) || busy === 'update'

  const refresh = useCallback(async () => { if (jimff) setInfo(await jimff.info().catch(() => null)) }, [jimff])
  // 창을 열면 바로 새 버전을 물어본다 — 직원이 「업데이트 확인」을 찾지 않아도 되게(2026-12-18 밤 사용자 「지금 업데이트 버튼이 잘 안 보여」)
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(async () => {
      await refresh()
      if (!jimff) return
      const now = await jimff.info().catch(() => null)
      if (now?.canUpdate && !(now.progress && !['done', 'failed'].includes(now.progress.phase))) await check()
      setAsked(true)
    }, 0)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때 한 번
  }, [])
  // 업데이트 중에는 1초마다 진행을 본다
  useEffect(() => {
    if (!updating) return
    const t = window.setInterval(() => void refresh(), 1000)
    return () => window.clearInterval(t)
  }, [updating, refresh])
  // 손 안 대면 닫힌다(업데이트 중은 빼고)
  useEffect(() => {
    if (updating) return
    const t = window.setTimeout(onClose, IDLE_MS)
    return () => window.clearTimeout(t)
  }, [touched, updating, onClose])

  const check = async () => {
    if (!jimff) return
    setBusy('check'); setNote(null)
    const r = await jimff.check().catch((e) => ({ error: e instanceof Error ? e.message : '확인하지 못했어요' }) as Partial<JimffAppInfo>)
    if ('app' in r) setInfo(r as JimffAppInfo)
    setNote(r.error ? r.error : null)
    setBusy('')
  }
  const update = async () => {
    if (!jimff || !window.confirm('최신 버전으로 업데이트할까요?\n다 받으면 앱이 저절로 다시 켜져요(손님이 없을 때 누르세요).')) return
    setBusy('update'); setNote(null)
    const r = await jimff.update().catch((e) => ({ ok: false, error: e instanceof Error ? e.message : '업데이트하지 못했어요' }))
    if (!r.ok) { setNote(`업데이트 실패 — ${r.error ?? ''}`); setBusy(''); void refresh(); return }
    if ('already' in r && r.already) { setNote('이미 최신이에요'); setBusy(''); void refresh(); return }
    setNote('다 받았어요 — 앱이 다시 켜져요')
  }
  const p = info?.progress
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : 0

  return (
    <div className="ja-veil" role="dialog" aria-label="앱 관리" onPointerDown={() => setTouched((n) => n + 1)}>
      <div className="ja-panel">
        <header>
          <h2><MonitorCog aria-hidden="true" />앱 관리 <small>{label}</small></h2>
          {!updating && <button type="button" className="ja-btn ja-btn--quiet" onClick={onClose}><X aria-hidden="true" />닫기</button>}
        </header>
        {!jimff ? (
          <p className="ja-line">브라우저에서 보는 중이에요 — 버전 확인 · 업데이트는 설치한 앱에서만 돼요.</p>
        ) : (
          <>
            {/* 업데이트 — 맨 위에 크게. 새 버전이 있으면 화면 너비만 한 금색 단추가 깜빡인다 */}
            {(() => {
              const bad = (t?: string | null) => Boolean(t && /실패|못|않|달라요|없어요/.test(t))
              const failed = bad(note) || p?.phase === 'failed' || Boolean(info?.checkError)
              const state = updating ? 'updating' : !info ? 'loading' : !info.canUpdate ? 'cannot' : busy === 'check' || !asked ? 'checking' : failed ? 'failed' : info.newer ? 'newer' : 'latest'
              return (
                <section className="ja-update" data-state={state}>
                  <p className="ja-update-head">
                    {state === 'newer' ? <Download aria-hidden="true" /> : state === 'latest' ? <CircleCheck aria-hidden="true" /> : state === 'failed' || state === 'cannot' ? <TriangleAlert aria-hidden="true" /> : <RefreshCw aria-hidden="true" className="ja-spin" />}
                    <b>{state === 'newer' ? '새 버전이 있어요' : state === 'latest' ? '지금이 최신이에요' : state === 'updating' ? '업데이트하는 중이에요' : state === 'checking' || state === 'loading' ? '새 버전을 확인하는 중…' : state === 'cannot' ? '이 설치본은 업데이트할 수 없어요' : '확인하지 못했어요'}</b>
                    {state === 'newer' && info?.latest && <small>{buildLabel(info.latest.build)} 판 · 지금 {info ? buildLabel(info.build) : ''}</small>}
                    {state === 'latest' && info && <small>{buildLabel(info.build)} 판</small>}
                  </p>
                  {updating && (
                    <div className="ja-progress">
                      <p>{p?.phase === 'install' ? '까는 중…' : p?.phase === 'done' ? '다 됐어요 — 다시 켜는 중' : p?.phase === 'check' ? '확인하는 중…' : `받는 중 ${p?.done ?? 0} / ${p?.total ?? 0}`}{p?.fetched ? ` · 새 파일 ${p.fetched}개 ${(p.bytes / 1048576).toFixed(1)}MB` : ''}</p>
                      <span><i style={{ width: `${p?.phase === 'done' ? 100 : pct}%` }} /></span>
                    </div>
                  )}
                  {note && !bad(note) && <p className="ja-line">{note}</p>}
                  {state === 'failed' && <p className="ja-line" data-bad="">{bad(note) ? note : p?.phase === 'failed' ? `업데이트 실패 — ${p.error}` : info?.checkError}</p>}
                  {state === 'cannot' && <p className="ja-line">새 설치 파일(ACSCENT-Jimfflex-…-Setup.cmd)로 한 번 다시 깔아 주세요. 그다음부터는 여기서 업데이트돼요.</p>}
                  {state === 'newer' && (
                    <button type="button" className="ja-big" onClick={() => void update()}><Download aria-hidden="true" />지금 업데이트</button>
                  )}
                  {(state === 'latest' || state === 'failed') && (
                    <div className="ja-actions">
                      <button type="button" className="ja-btn" onClick={() => void check()}><Search aria-hidden="true" />다시 확인</button>
                      {state === 'latest' && <button type="button" className="ja-btn ja-btn--quiet" onClick={() => void update()}><Download aria-hidden="true" />그래도 다시 받기</button>}
                    </div>
                  )}
                </section>
              )
            })()}
            <dl className="ja-facts">
              <div><dt>앱 버전</dt><dd>{info?.appVersion ?? '…'}</dd></div>
              <div><dt>화면 버전</dt><dd>{info ? buildLabel(info.build) : '…'}<small>{info?.build}</small></dd></div>
              <div><dt>최신</dt><dd>{info?.latest ? buildLabel(info.latest.build) : info?.checkedAt ? '—' : '아직 확인 안 함'}{info?.latest && <small>{info.newer ? '새 버전 있음' : '지금이 최신'}</small>}</dd></div>
            </dl>
          </>
        )}
        <div className="ja-actions ja-actions--quiet">
          <button type="button" className="ja-btn ja-btn--quiet" disabled={updating} onClick={() => { if (jimff) void jimff.reload(); else window.location.reload() }}><RefreshCw aria-hidden="true" />화면 새로고침</button>
          {jimff && <button type="button" className="ja-btn ja-btn--quiet" disabled={updating} onClick={() => { if (window.confirm('앱을 다시 켤까요?')) void jimff.restart() }}><RotateCcw aria-hidden="true" />앱 다시 시작</button>}
          {shell && <button type="button" className="ja-btn ja-btn--quiet" disabled={updating} onClick={() => { if (window.confirm('앱을 끌까요?')) void shell.quit() }}><Power aria-hidden="true" />앱 끄기</button>}
        </div>
        <p className="ja-foot">업데이트는 인터넷이 필요해요 · 바뀐 파일만 받아요 · 다 받으면 앱이 저절로 다시 켜져요</p>
      </div>
    </div>
  )
}
