'use client'

// 원격 조종 노트북 「화면 녹화」 칸 — 부스 실제 화면을 받아(screen-send → link) 이 노트북에서 녹화 · 녹화한 파일 보기 · 내려받기 · 지우기(desk-record.ts).
// 2026-12-16 사용자: 「윈도우 포토부스 앱 화면을, 맥에서 연 관리자 페이지에서 녹화 켜고 끄고, 녹화된 파일도 거기서 보게」.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Circle, Download, FolderCheck, FolderOpen, Play, Square, Trash2, X } from 'lucide-react'
import type { ShowState } from '@/lib/booth/remote/show-bus'
import {
  allowFolder, closeLeftovers, deleteRecording, folderSupported, pickFolder, saveWaiting, splitRecording, listRecordings, recordingBlob, recordingName, recordSupported, setRecordSource, startRecording, stopRecording, storageLeft,
  useScreenRecorder, type Recording,
} from './desk-record'
import './screen-record.css'

const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}GB` : `${Math.max(0.1, n / 1e6).toFixed(n < 1e7 ? 1 : 0)}MB`)
const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}` }
const when = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}` }
const lengthOf = (r: Recording) => (r.endedAt ?? r.lastAt) - r.startedAt

export function ScreenRecordBlock({ s, live, direct, stream, cmd }: {
  s: ShowState | null
  /** 부스와 이어져 있나 · 직접 연결인가(중계로는 영상이 오지 않는다) */
  live: boolean
  direct: boolean
  /** 받고 있는 부스 화면(없으면 null) */
  stream: MediaStream | null
  cmd: (name: string, arg?: unknown) => void
}) {
  const { want, current, error, version, folder, saving } = useScreenRecorder()
  const [, tick] = useState(0)
  useEffect(() => { if (!current) return; const id = window.setInterval(() => tick((n) => n + 1), 1000); return () => window.clearInterval(id) }, [current])
  const sc = s?.screen
  // 받는 영상을 녹화기에 — 바뀌면 녹화기가 편을 나눈다
  useEffect(() => { setRecordSource(stream) }, [stream])
  // 녹화를 켜 두었는데 부스가 화면을 안 보내면(부스 새로고침 · 다시 연결) 다시 부탁한다
  const sending = !!sc?.on, starting = !!sc?.starting, failed = sc?.error ?? ''
  useEffect(() => {
    if (!want || !live || sending || starting || failed) return
    cmd('screen', true)
    const id = window.setInterval(() => cmd('screen', true), 6000)
    return () => window.clearInterval(id)
  }, [want, live, sending, starting, failed, cmd])

  const preview = useRef<HTMLVideoElement | null>(null)
  const [dims, setDims] = useState('')
  useEffect(() => { const v = preview.current; if (v && v.srcObject !== stream) { v.srcObject = stream; if (stream) void v.play().catch(() => {}) } }, [stream])
  // 받는 영상 크기가 바뀌면(부스 창 크기 · 망) 녹화 편을 새로 — 처음 크기를 알게 되는 것은 빼고
  useEffect(() => {
    const v = preview.current
    if (!v || !stream) return
    let size = ''
    const resize = () => { const next = `${v.videoWidth}×${v.videoHeight}`; if (size && next !== size && v.videoWidth) splitRecording(); if (v.videoWidth) { size = next; setDims(next) } }
    v.addEventListener('resize', resize)
    return () => v.removeEventListener('resize', resize)
  }, [stream])

  const [list, setList] = useState<Recording[] | null>(null)
  const [listError, setListError] = useState('')
  const [space, setSpace] = useState<{ used: number; quota: number } | null>(null)
  const [playing, setPlaying] = useState<{ rec: Recording; url: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(null), 3000); return () => window.clearTimeout(t) }, [armed])
  useEffect(() => { void closeLeftovers() }, [])
  useEffect(() => {
    let alive = true
    listRecordings().then((l) => { if (alive) { setList(l); setListError('') } }).catch(() => { if (alive) setListError('저장된 녹화를 읽지 못했어요.') })
    storageLeft().then((x) => { if (alive) setSpace(x) })
    return () => { alive = false }
  }, [version])
  useEffect(() => () => { if (playing) URL.revokeObjectURL(playing.url) }, [playing])

  const open = useCallback(async (r: Recording) => {
    setBusy(r.id)
    try { setPlaying({ rec: r, url: URL.createObjectURL(await recordingBlob(r)) }) } catch { setListError('녹화를 열지 못했어요.') } finally { setBusy(null) }
  }, [])
  const save = useCallback(async (r: Recording) => {
    setBusy(r.id)
    try {
      const url = URL.createObjectURL(await recordingBlob(r))
      const a = document.createElement('a'); a.href = url; a.download = recordingName(r, 'robot-show'); document.body.appendChild(a); a.click(); a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch { setListError('파일을 만들지 못했어요.') } finally { setBusy(null) }
  }, [])
  const remove = useCallback(async (r: Recording) => {
    if (armed !== r.id) { setArmed(r.id); return }
    setArmed(null)
    if (playing?.rec.id === r.id) setPlaying(null)
    try { await deleteRecording(r.id) } catch (cause) { setListError(cause instanceof Error ? cause.message : '지우지 못했어요.') }
  }, [armed, playing])

  // 녹화 시작 단추를 누른 김에 폴더 허락도(크롬은 창을 새로 열면 한 번 더 묻는다)
  const on = () => { cmd('screen', true); void startRecording(); if (folder && !folder.ok) void allowFolder() }
  const off = () => { void stopRecording(); cmd('screen', false) }

  if (!recordSupported()) return <p className="srec-warn">이 브라우저는 녹화를 못 해요. 크롬으로 열어 주세요.</p>

  const status = !live ? '부스와 이어지면 녹화할 수 있어요'
    : failed ? failed
      : !direct ? '부스와 직접 연결이 아니에요(중계) — 화면 영상은 직접 연결일 때만 와요. 같은 와이파이인지 확인해 주세요'
        : stream ? `부스 화면을 받는 중${dims ? ` · ${dims}` : ''}${sc?.audio ? ' · 소리 있음' : ' · 소리 없음'}`
          : sending ? '부스가 화면을 보냈어요 · 연결을 새로 거는 중'
            : starting || want ? '부스 화면을 켜는 중' : '꺼져 있어요'

  return (
    <div className="srec">
      <div className="srec-screen" data-on={stream ? '' : undefined}>
        <video ref={preview} muted playsInline aria-label="부스 실제 화면" />
        {!stream && <span>부스 실제 화면</span>}
      </div>
      <p className="srec-status" data-warn={(live && (!!failed || !direct)) || undefined}>{status}</p>
      {want ? (
        <div className="srec-top" data-on="">
          <p className="srec-live">{current ? <><i aria-hidden="true" /> 녹화 중 <b>{clock(Date.now() - current.startedAt)}</b> <span>{mb(current.bytes)}</span></> : <>녹화 켜짐 · 화면을 기다리는 중</>}</p>
          <button type="button" className="rd-btn" data-tone="warn" onClick={off}><Square size={18} aria-hidden="true" /> 녹화 끄기</button>
        </div>
      ) : (
        <button type="button" className="rd-btn rd-wide" data-tone="main" disabled={!live} onClick={on}><Circle size={18} aria-hidden="true" /> 녹화 시작</button>
      )}
      {error && <p className="srec-warn" role="alert">{error}</p>}
      {folderSupported() ? (
        <div className="srec-folder" data-ok={folder?.ok || undefined}>
          {folder ? (folder.ok ? <FolderCheck size={18} aria-hidden="true" /> : <FolderOpen size={18} aria-hidden="true" />) : <FolderOpen size={18} aria-hidden="true" />}
          <p>{!folder ? '저장 폴더를 고르면 녹화가 끝날 때마다(길면 30분마다) 그 폴더에 mp4 로 저장돼요'
            : folder.ok ? <>저장 폴더 <b>{folder.name}</b>{saving ? ' · 저장하는 중' : ''}</>
              : <>저장 폴더 <b>{folder.name}</b> — 크롬 허락이 필요해요</>}</p>
          {folder && !folder.ok
            ? <button type="button" className="rd-btn" data-tone="warn" onClick={() => void allowFolder()}>다시 허용</button>
            : <button type="button" className="rd-btn" onClick={() => void pickFolder()}>{folder ? '바꾸기' : '폴더 고르기'}</button>}
        </div>
      ) : <p className="srec-warn">이 브라우저는 폴더 저장을 못 해요 — 크롬으로 열면 돼요. 지금은 「받기」로 받아 주세요.</p>}
      <p className="srec-note">서버로는 보내지 않아요. 폴더에 저장되면 브라우저 사본은 지워요(폴더 파일은 그대로).{space && <> 브라우저 남은 공간 약 {mb(Math.max(0, space.quota - space.used))}.</>}</p>

      {listError && <p className="srec-warn" role="alert">{listError}</p>}
      {list && !list.length && <p className="srec-note">아직 녹화한 파일이 없어요.</p>}
      {list && list.length > 0 && (
        <ul className="srec-list" aria-label="녹화한 파일">
          {list.map((r) => {
            const rec = current?.id === r.id
            return (
              <li key={r.id} data-live={rec || undefined}>
                <span className="srec-when">{when(r.startedAt)}</span>
                <span className="srec-len">{rec ? '녹화 중' : clock(lengthOf(r))} · {mb(rec ? current!.bytes : r.bytes)}</span>
                {!rec && <span className="srec-where" data-saved={r.saved ? '' : undefined}>{r.saved ? `폴더에 저장됨 · ${r.saved}` : saving === r.id ? '폴더에 저장하는 중' : folder?.ok && r.endedAt != null ? '폴더 저장 대기' : '이 브라우저에만'}</span>}
                {!rec && (
                  <span className="srec-acts">
                    <button type="button" className="rd-btn" disabled={busy === r.id} onClick={() => void open(r)} aria-label="보기"><Play size={16} aria-hidden="true" />보기</button>
                    <button type="button" className="rd-btn" disabled={busy === r.id} onClick={() => void save(r)} aria-label="내려받기"><Download size={16} aria-hidden="true" />받기</button>
                    {!r.saved && folder?.ok && saving !== r.id && <button type="button" className="rd-btn" onClick={() => void saveWaiting()} aria-label="폴더에 저장"><FolderCheck size={16} aria-hidden="true" />폴더에</button>}
                    <button type="button" className="rd-btn" data-armed={armed === r.id || undefined} onClick={() => void remove(r)} aria-label={r.saved ? '목록에서 빼기' : '지우기'}><Trash2 size={16} aria-hidden="true" />{armed === r.id ? '한 번 더' : r.saved ? '목록에서 빼기' : '지우기'}</button>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {playing && createPortal(
        <div className="srec-modal" role="dialog" aria-modal="true" aria-label="녹화 보기" onClick={() => setPlaying(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <header><b>{when(playing.rec.startedAt)} · {clock(lengthOf(playing.rec))}</b><button type="button" className="rd-btn" onClick={() => setPlaying(null)}><X size={18} aria-hidden="true" />닫기</button></header>
            <video
              src={playing.url} controls autoPlay playsInline
              // 2초 조각을 이은 파일은 길이가 비어(Infinity) 있을 수 있다 — 끝으로 한 번 보내 길이를 알게 한다
              onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.duration === Infinity) { v.currentTime = 1e9; v.addEventListener('timeupdate', () => { v.currentTime = 0 }, { once: true }) } }}
            />
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
