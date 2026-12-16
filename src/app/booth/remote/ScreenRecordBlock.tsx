'use client'

// 원격 조종 노트북 「화면 녹화」 칸 — 부스가 직접 녹화해 저장소로 올리고(booth-record.ts), 이 노트북은 목록 · 보기 · 받기 · 지우기 · 폴더 자동 저장(desk-record.ts).
// 2026-12-16 사용자: 「윈도우 포토부스 앱 화면을 맥에서 녹화 켜고 끄고, 파일도 거기서 보게」 → 「직접 연결이 끊겨 녹화가 끊긴다 — 기기에 저장해 올려서 맥에서 보게」.

import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Circle, CloudUpload, Download, FolderCheck, FolderOpen, Play, Square, Trash2, X } from 'lucide-react'
import type { ShowState } from '@/lib/booth/remote/show-bus'
import {
  allowFolder, deleteRecording, folderSupported, pickFolder, recComplete, recLength, recordingBlob, recordingName, refresh, setKey, startDeskRec, useDeskRec,
  type CloudRec,
} from './desk-record'
import './screen-record.css'

const mb = (n: number) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)}GB` : `${Math.max(0.1, n / 1e6).toFixed(n < 1e7 ? 1 : 0)}MB`)
const clock = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(r).padStart(2, '0')}` }
const when = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}` }

export function ScreenRecordBlock({ s, live, cmd }: {
  s: ShowState | null
  /** 부스와 이어져 있나(직접이든 중계든 — 녹화 켜고 끄기는 짧은 명령이라 중계로도 된다) */
  live: boolean
  cmd: (name: string, arg?: unknown) => void
}) {
  const { recs, saved, saving, error, folder, key } = useDeskRec()
  const rec = s?.rec
  useEffect(() => { startDeskRec() }, [])
  useEffect(() => { setKey(rec?.key) }, [rec?.key])
  // 녹화를 켜고 끄면 목록을 바로 새로
  useEffect(() => { void refresh() }, [rec?.on, rec?.rec])
  const [, tick] = useState(0)
  useEffect(() => { if (!rec?.on) return; const id = window.setInterval(() => tick((n) => n + 1), 1000); return () => window.clearInterval(id) }, [rec?.on])

  const [playing, setPlaying] = useState<{ rec: CloudRec; url: string } | null>(null)
  const [busy, setBusy] = useState<{ id: string; ratio: number } | null>(null)
  const [note, setNote] = useState('')
  const [armed, setArmed] = useState<string | null>(null)
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(null), 3000); return () => window.clearTimeout(t) }, [armed])
  useEffect(() => () => { if (playing) URL.revokeObjectURL(playing.url) }, [playing])

  const fetchBlob = useCallback(async (r: CloudRec) => {
    setBusy({ id: r.id, ratio: 0 })
    setNote('')
    try { return await recordingBlob(r, (ratio) => setBusy({ id: r.id, ratio })) } finally { setBusy(null) }
  }, [])
  const open = useCallback(async (r: CloudRec) => {
    try { setPlaying({ rec: r, url: URL.createObjectURL(await fetchBlob(r)) }) } catch (cause) { setNote(cause instanceof Error ? cause.message : '녹화를 열지 못했어요.') }
  }, [fetchBlob])
  const save = useCallback(async (r: CloudRec) => {
    try {
      const url = URL.createObjectURL(await fetchBlob(r))
      const a = document.createElement('a'); a.href = url; a.download = recordingName(r); document.body.appendChild(a); a.click(); a.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (cause) { setNote(cause instanceof Error ? cause.message : '파일을 받지 못했어요.') }
  }, [fetchBlob])
  const remove = useCallback(async (r: CloudRec) => {
    if (armed !== r.id) { setArmed(r.id); return }
    setArmed(null)
    if (playing?.rec.id === r.id) setPlaying(null)
    try { await deleteRecording(r) } catch (cause) { setNote(cause instanceof Error ? cause.message : '지우지 못했어요.') }
  }, [armed, playing])

  const on = () => { cmd('rec', true); if (folder && !folder.ok) void allowFolder() }
  const off = () => cmd('rec', false)

  const status = !live ? (rec?.on ? '부스와 끊겼지만 부스는 계속 녹화하고 있어요' : '부스와 이어지면 녹화를 켤 수 있어요')
    : rec?.error ? rec.error
      : rec?.on ? `부스가 녹화하는 중${rec.audio ? ' · 소리 있음' : ' · 소리 없음'}`
        : '꺼져 있어요'
  const pending = rec?.pending ?? 0

  return (
    <div className="srec">
      {rec?.on ? (
        <div className="srec-top" data-on="">
          <p className="srec-live"><i aria-hidden="true" /> 녹화 중 <b>{clock(Date.now() - rec.startedAt)}</b> <span>{mb(rec.bytes)}</span></p>
          <button type="button" className="rd-btn" data-tone="warn" disabled={!live} onClick={off}><Square size={18} aria-hidden="true" /> 녹화 끄기</button>
        </div>
      ) : (
        <button type="button" className="rd-btn rd-wide" data-tone="main" disabled={!live} onClick={on}><Circle size={18} aria-hidden="true" /> 녹화 시작</button>
      )}
      <p className="srec-status" data-warn={(live && !!rec?.error) || undefined}>{status}</p>
      {rec && (pending > 0 || rec.stuck) && (
        <p className="srec-status" data-warn={rec.stuck || undefined}><CloudUpload size={15} aria-hidden="true" /> {rec.stuck ? `인터넷이 안 돼 부스에 쌓아 두는 중 ${mb(pending)} — 되면 저절로 올려요` : rec.held ? `손님 체험 중이라 올리기를 쉬는 중 ${mb(pending)} — 소리가 끊기지 않게, 첫 화면 · 대기화면에서 올려요` : `올릴 차례 ${mb(pending)}`}</p>
      )}
      {(error || note) && <p className="srec-warn" role="alert">{note || error}</p>}

      {folderSupported() ? (
        <div className="srec-folder" data-ok={folder?.ok || undefined}>
          {folder?.ok ? <FolderCheck size={18} aria-hidden="true" /> : <FolderOpen size={18} aria-hidden="true" />}
          <p>{!folder ? '저장 폴더를 고르면 끝난 녹화가 저절로 그 폴더에 mp4 로 내려받아져요'
            : folder.ok ? <>저장 폴더 <b>{folder.name}</b>{saving ? ' · 내려받는 중' : ''}</>
              : <>저장 폴더 <b>{folder.name}</b> — 크롬 허락이 필요해요</>}</p>
          {folder && !folder.ok
            ? <button type="button" className="rd-btn" data-tone="warn" onClick={() => void allowFolder()}>다시 허용</button>
            : <button type="button" className="rd-btn" onClick={() => void pickFolder()}>{folder ? '바꾸기' : '폴더 고르기'}</button>}
        </div>
      ) : <p className="srec-warn">이 브라우저는 폴더 저장을 못 해요 — 크롬으로 열면 돼요. 지금은 「받기」로 받아 주세요.</p>}
      <p className="srec-note">부스가 직접 녹화해서 30초마다 비공개 저장소로 올려요. 연결이 끊겨도 녹화는 이어지고, 30일 지나면 저장소에서 지워져요(폴더 파일은 그대로).</p>

      {!key && <p className="srec-note">부스와 한 번 이어지면 녹화 목록이 보여요.</p>}
      {recs && !recs.length && <p className="srec-note">아직 녹화한 것이 없어요.</p>}
      {recs && recs.length > 0 && (
        <ul className="srec-list" aria-label="녹화한 파일">
          {recs.map((r) => {
            const done = recComplete(r), now = !!rec?.on && rec.rec === r.id
            const where = saved[r.id] ? `폴더에 저장됨 · ${saved[r.id]}` : saving === r.id ? '폴더에 내려받는 중' : now ? '녹화 중 · 30초마다 올라와요' : !r.end ? '부스에서 마저 올리는 중' : !done ? '토막이 덜 왔어요' : folder?.ok ? '폴더 저장 대기' : '저장소에만'
            return (
              <li key={r.id} data-live={now || undefined}>
                <span className="srec-when">{when(r.startedAt)}</span>
                <span className="srec-len">{clock(recLength(r))} · {mb(r.bytes)}</span>
                <span className="srec-where" data-saved={saved[r.id] ? '' : undefined}>{busy?.id === r.id ? `받는 중 ${Math.round(busy.ratio * 100)}%` : where}</span>
                <span className="srec-acts">
                  <button type="button" className="rd-btn" disabled={!!busy || !r.parts.length} onClick={() => void open(r)} aria-label="보기"><Play size={16} aria-hidden="true" />보기</button>
                  <button type="button" className="rd-btn" disabled={!!busy || !r.parts.length} onClick={() => void save(r)} aria-label="내려받기"><Download size={16} aria-hidden="true" />받기</button>
                  {!now && <button type="button" className="rd-btn" data-armed={armed === r.id || undefined} onClick={() => void remove(r)} aria-label="저장소에서 지우기"><Trash2 size={16} aria-hidden="true" />{armed === r.id ? '한 번 더' : '지우기'}</button>}
                </span>
              </li>
            )
          })}
        </ul>
      )}

      {playing && createPortal(
        <div className="srec-modal" role="dialog" aria-modal="true" aria-label="녹화 보기" onClick={() => setPlaying(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <header><b>{when(playing.rec.startedAt)} · {clock(recLength(playing.rec))}</b><button type="button" className="rd-btn" onClick={() => setPlaying(null)}><X size={18} aria-hidden="true" />닫기</button></header>
            <video
              src={playing.url} controls autoPlay playsInline
              // 조각을 이은 파일은 길이가 비어(Infinity) 있을 수 있다 — 끝으로 한 번 보내 길이를 알게 한다
              onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.duration === Infinity) { v.currentTime = 1e9; v.addEventListener('timeupdate', () => { v.currentTime = 0 }, { once: true }) } }}
            />
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}
