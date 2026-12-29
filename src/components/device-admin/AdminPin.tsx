'use client'

// 관리자 비밀번호 6자리(시네살롱 전용 앱은 4자리) — 포토부스 · 키오스크가 같은 키패드를 쓴다(앱의 끊김 화면 offline.html 도 같은 배열 · 같은 말).
// 자리가 다 차면 바로 확인한다. 실제 키보드 숫자 · Backspace 도 된다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { errorStatus, errorText } from '@/components/kiosk-admin/admin-ui'

/** 기기(앱)가 인터넷 없이 확인한 결과. known false = 이 기기가 아직 비밀번호를 모른다 */
export interface DevicePinCheck { known: boolean; ok: boolean; waitSec?: number }

type Outcome =
  /** 서버가 맞다고 했다 */
  | 'ok'
  /** 인터넷이 끊겨 기기가 맞다고 했다 — 기기 안의 기능만 */
  | 'offline'
  /** 인터넷도 없고 기기도 비밀번호를 모른다 — 앱 종료만 */
  | 'unknown'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '닫기', '0', '지우기'] as const

export function AdminPin({ unlock, checkOnDevice, reauth = false, length: LENGTH = 6, onDone, onClose }: {
  unlock: (pin: string) => Promise<boolean>
  /** 인터넷이 안 될 때 앱에 물어본다. 앱이 아니면 null */
  checkOnDevice: (pin: string) => Promise<DevicePinCheck | null>
  /** 인증 10분이 지나 다시 받는 중 */
  reauth?: boolean
  /** 자릿수 — 시네살롱 전용 앱은 4(locked-app.ts), 그 밖은 6 */
  length?: number
  onDone: (outcome: Outcome) => void
  onClose: () => void
}) {
  const [pin, setPin] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [waitSec, setWaitSec] = useState(0)
  const request = useRef(0)
  useEffect(() => { const r = request; return () => { r.current += 1 } }, [])
  useEffect(() => {
    if (waitSec <= 0) return
    const timer = window.setTimeout(() => setWaitSec((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [waitSec])

  const press = useCallback(async (key: string) => {
    if (key === '닫기') { onClose(); return }
    if (checking || waitSec > 0) return
    setError('')
    const next = key === '지우기' ? pin.slice(0, -1) : `${pin}${key}`.slice(0, LENGTH)
    setPin(next)
    if (next.length < LENGTH) return
    setChecking(true)
    const id = ++request.current
    const stale = () => id !== request.current
    const wrong = () => setError('비밀번호가 올바르지 않아요')
    /** 서버에 닿지 못했다 — 기기에 물어본다. 처리했으면 true */
    const onDevice = async () => {
      const result = await checkOnDevice(next).catch(() => null)
      if (stale()) return true
      if (!result) return false
      if (!result.known) onDone('unknown')
      else if (result.ok) onDone('offline')
      else if (result.waitSec) setWaitSec(result.waitSec)
      else wrong()
      return true
    }
    try {
      // 끊긴 게 확실하면 서버 응답(최대 12초)을 기다리지 않는다
      if (navigator.onLine === false && (await onDevice())) return
      const ok = await unlock(next)
      if (stale()) return
      if (ok) onDone('ok')
      else wrong()
    } catch (cause) {
      if (stale()) return
      // 429 = 너무 많이 틀려 서버가 1분 막은 것 — 인터넷은 된다
      if (errorStatus(cause) === 429) { setWaitSec(60); return }
      if (await onDevice()) return
      setError(errorText(cause, '확인하지 못했어요. 인터넷 연결을 확인해 주세요.'))
    } finally {
      if (!stale()) { setPin(''); setChecking(false) }
    }
  }, [pin, checking, waitSec, unlock, checkOnDevice, onDone, onClose, LENGTH])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!/^[0-9]$/.test(event.key) && event.key !== 'Backspace') return
      event.preventDefault()
      void press(event.key === 'Backspace' ? '지우기' : event.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press])

  return (
    <div className="dpin">
      <h2>관리자 비밀번호</h2>
      <p>{reauth ? `인증하고 10분이 지났어요. ${LENGTH}자리를 다시 눌러 주세요` : `${LENGTH}자리를 눌러 주세요`}</p>
      <div className="dpin-dots" role="img" aria-label={`${pin.length}자리 입력됨`}>
        {Array.from({ length: LENGTH }, (_, index) => <i key={index} data-on={index < pin.length || undefined} />)}
      </div>
      <p className="dpin-status" role="status" data-error={(!checking && (waitSec > 0 || error)) || undefined}>
        {checking ? '확인하는 중…' : waitSec > 0 ? `입력이 너무 많았어요. ${waitSec}초 뒤에 다시 눌러 주세요` : error}
      </p>
      <div className="dpin-pad">
        {KEYS.map((key) => (
          <button key={key} type="button" className="rt-btn" data-word={key.length > 1 || undefined} disabled={key !== '닫기' && (checking || waitSec > 0)} onClick={() => void press(key)}>{key}</button>
        ))}
      </div>
    </div>
  )
}
