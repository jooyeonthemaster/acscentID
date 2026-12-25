'use client'

import { useState } from 'react'
import './boothtest.css'

type Got = { url: string; filename: string; version: string; builtAt: string; size: number }

export function BoothTestDownload() {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [got, setGot] = useState<Got | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/booth-app-test/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.url) throw new Error(j.error || `받지 못했어요 (${res.status})`)
      setGot(j)
      window.location.href = j.url
    } catch (err) {
      setError(err instanceof Error ? err.message : '받지 못했어요')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="bt">
      <div className="bt-card">
        <h1>포토부스 테스트 설치</h1>
        <p className="bt-sub">중고 포토부스 PC 에 깔아 카메라 · 프린터가 되는지 보는 앱이에요.</p>

        {!got ? (
          <form onSubmit={submit}>
            <label htmlFor="bt-pin">관리자 비밀번호</label>
            <input
              id="bt-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))}
            />
            <button type="submit" disabled={busy || pin.length < 4}>{busy ? '확인하는 중…' : '설치 파일 받기'}</button>
            {error && <p className="bt-err">{error}</p>}
          </form>
        ) : (
          <div className="bt-done">
            <p className="bt-ok">받는 중이에요 — {got.filename}{got.version ? ` · ${got.version}` : ''}{got.size ? ` · ${(got.size / 1048576).toFixed(1)}MB` : ''}</p>
            <p>안 받아지면 <a href={got.url}>여기를 누르세요</a> (10분 동안 열려요).</p>
          </div>
        )}

        <ol className="bt-steps">
          <li>받은 파일(<b>다운로드</b> 폴더)을 더블클릭해요.</li>
          <li>브라우저가 「일반적으로 다운로드되지 않는 파일」이라 하면 <b>…</b> › <b>유지</b> 를 눌러요.</li>
          <li>「Windows의 PC 보호」 창이 뜨면 <b>추가 정보</b> › <b>실행</b> 을 눌러요.</li>
          <li>설치가 끝나면 「기기 점검」 화면이 떠요. 카메라 · 프린터를 거기서 확인해요.</li>
        </ol>
        <p className="bt-note">
          32비트 윈도우에서도 깔려요 — 웹캠 · 사진 프린터만 시험되고, 캐논 DSLR 은 64비트 윈도우에서만 돼요.
          신포니아 프린터 드라이버는 기기 점검 화면의 「공식 다운로드 페이지」에서 받은 뒤 「드라이버 설치」를 누르면 다운로드 폴더에서 찾아 깔아요.
        </p>
      </div>
    </main>
  )
}
