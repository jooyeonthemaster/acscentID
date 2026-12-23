'use client'

// 데스크의 「부스 원격」 창(2026-12-18 사용자 「관리자용 프로그램에서 포토부스쪽 프로그램을 원격으로 조정하고 업데이트도」).
//   부스 두 화면(무대 TV · 터치)은 「화면 보기」를 누를 때만 한 번 사진으로(4차 점검 D-3 — 데스크 앞 손님에게 무대 손님 · 생년월일 입력이 보이지 않게) · 지금 상태(단계 · 오늘 촬영 · 카메라) · 앱 · 화면 버전
//   2026-12-23 사용자 「데스크에서도 기기의 모든 것을 조정」: 운영(다시 찍기 · 레드카펫 바로 · 대기 화면 · 카메라 다시 연결 · 고른 팀 지우기 · 1장 더 / 두 화면 바꾸기)
//   · 「설정 전부」(부스 운영자 화면 설정 장과 같은 팝업 — 바꾸면 바로 부스로) · 앱(새로고침 · 다시 시작 · 업데이트).
//   부스와 같은 와이파이 · 같은 부스 번호면 된다(gallery-server.js /remote/…). 손님이 쓰는 중이면 한 번 묻는다.
//   1분 동안 손대지 않으면 저절로 닫는다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeftRight, Camera, Download, Eye, Gamepad2, House, Printer, RefreshCw, RotateCcw, Search, SlidersHorizontal, UserX, Video, X } from 'lucide-react'
import { remoteCommand, remoteShotUrl, remoteStatus, type BoothRemoteStatus, type DeskBooth, type RemoteAct, type RemoteCommand } from '@/lib/booth/jimff/desk'
import { effectiveFrame, FRAME_LABELS, normalizeJimffSettings, withCuts, withFrame, type JimffSettings } from '@/lib/booth/jimff/settings'
import { JimffSettingsPopup } from './JimffOperator'
import { buildLabel } from './JimffAppAdmin'

const PHASE: Record<string, string> = { idle: '대기 중', shoot: '촬영 중', review: '찍은 사진 확인 중', result: '결과 보는 중' }
const MODEL: Record<string, string> = { best: '고급', mid: '중간', fast: '빠름' }
const CAMERA: Record<string, string> = { ready: '연결됨', starting: '찾는 중', error: '안 됨', idle: '쉬는 중' }
/** 화면 사진은 누르고 이만큼만 보인다 */
const PEEK_MS = 15_000
/** 손대지 않으면 원격 창을 닫는다 */
const IDLE_CLOSE_MS = 60_000
const uptime = (sec: number) => (sec < 3600 ? `${Math.max(1, Math.round(sec / 60))}분` : `${Math.floor(sec / 3600)}시간 ${Math.round((sec % 3600) / 60)}분`)

export function JimffRemote({ booth, onClose }: { booth: DeskBooth; onClose: () => void }) {
  const [st, setSt] = useState<BoothRemoteStatus | null>(null)
  const [err, setErr] = useState<string | null>(null)
  /** 화면 사진을 받은 때 — null 이면 사진을 받지 않는다(누를 때만) */
  const [bust, setBust] = useState<number | null>(null)
  const [touchedAt, setTouchedAt] = useState(() => Date.now())
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState<RemoteCommand | null>(null)

  const load = useCallback(async () => {
    try { setSt(await remoteStatus(booth)); setErr(null) } catch (e) { setErr(e instanceof Error ? e.message : '부스에 닿지 않아요') }
  }, [booth])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const a = window.setInterval(() => void load(), 2000)
    return () => { window.clearTimeout(first); window.clearInterval(a) }
  }, [load])
  // 화면 사진은 잠깐만
  useEffect(() => {
    if (bust === null) return
    const timer = window.setTimeout(() => setBust(null), PEEK_MS)
    return () => window.clearTimeout(timer)
  }, [bust])
  // 1분 손대지 않으면 닫기 — onClose 는 부모가 그릴 때마다 새로 오므로 ref 로(타이머가 3초마다 처음부터 세지 않게)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  /** 「설정 전부」 팝업 — 연 동안은 원격 창을 저절로 닫지 않는다(팝업이 3분 뒤 스스로 닫힌다) */
  const [setOpen, setSetOpen] = useState(false)
  useEffect(() => {
    if (setOpen) return
    const timer = window.setTimeout(() => closeRef.current(), IDLE_CLOSE_MS)
    return () => window.clearTimeout(timer)
  }, [touchedAt, setOpen])
  const touch = () => setTouchedAt(Date.now())

  const stage = st?.stage ?? null
  // 손님 일 — 앱이 판단한 것(촬영 · AI 만드는 중 · 예약 · 인화 중 …)을 먼저, 예전 앱이면 무대 단계로
  const guestWhy = st?.guest ?? (stage && stage.phase !== 'idle' && stage.ageSec < 15 ? (PHASE[stage.phase] ?? stage.phase) : '')
  const inUse = Boolean(guestWhy)
  const updating = Boolean(st?.progress && !['done', 'failed'].includes(st.progress.phase))
  const send = async (cmd: RemoteCommand, arg?: unknown, ask?: string) => {
    if (ask && !window.confirm(inUse ? `손님이 쓰는 중이에요(${guestWhy}).\n${ask}` : ask)) return
    setBusy(cmd); setNote(null)
    try {
      const r = await remoteCommand(booth, cmd, arg)
      if (!r.ok) setNote(`안 됐어요 — ${r.error ?? ''}`)
      else if (cmd === 'check') setNote(r.info?.newer ? `새 버전이 있어요(${buildLabel(r.info.latest?.build ?? '')}) — 「최신으로 업데이트」를 누르세요` : '부스가 최신이에요')
      else if (cmd === 'update') setNote('부스가 업데이트를 받는 중이에요 — 다 받으면 손님이 끝난 뒤 저절로 다시 켜져요')
      else if (cmd === 'restart') setNote(r.deferred ? `손님이 끝나면 다시 켜요(${r.why ?? '손님 일'})` : '부스 앱을 다시 켜는 중이에요(20~40초)')
      else setNote('보냈어요')
    } catch (e) { setNote(e instanceof Error ? e.message : '보내지 못했어요') }
    setBusy(null)
    window.setTimeout(() => void load(), 600)
  }
  const act = (what: RemoteAct, ask?: string) => void send('act', { do: what }, ask)
  const s = stage?.settings
  const can = stage?.can
  const p = st?.progress

  // 설정 팝업 — 보낸 칸은 부스가 알려 올 때까지 덮어서 보여 준다(+ 를 빨리 두 번 눌러도 두 칸 오르게). 8초 안에 안 바뀌면 부스 값으로
  const [over, setOver] = useState<{ patch: Partial<JimffSettings>; at: number }>({ patch: {}, at: 0 })
  useEffect(() => {
    if (!s) return
    const t = window.setTimeout(() => setOver((o) => {
      const left = Object.fromEntries(Object.entries(o.patch).filter(([k, v]) => JSON.stringify((s as Record<string, unknown>)[k]) !== JSON.stringify(v)))
      if (Date.now() - o.at > 8000 || !Object.keys(left).length) return Object.keys(o.patch).length ? { patch: {}, at: 0 } : o
      return Object.keys(left).length === Object.keys(o.patch).length ? o : { patch: left, at: o.at }
    }), 0)
    return () => window.clearTimeout(t)
  }, [s])
  const view = s ? normalizeJimffSettings({ ...s, ...over.patch }) : null
  /** 예전 부스(설정 일부만 알림) — 업데이트하면 전부 */
  const partial = Boolean(s && !('poses' in s))
  const sendSet = (patch: Partial<JimffSettings>) => {
    // 컷 수 ↔ 틀은 덮어 보일 때도 같이 맞춘다(부스가 같은 규칙으로 맞춘다)
    const shown = view ? ('cuts' in patch ? withCuts(view, Number(patch.cuts)) : 'frame' in patch && patch.frame ? withFrame(view, patch.frame) : { ...view, ...patch }) : null
    const keys = new Set([...Object.keys(patch), ...('cuts' in patch || 'frame' in patch ? ['cuts', 'frame'] : [])])
    setOver((o) => ({ patch: { ...o.patch, ...(shown ? Object.fromEntries([...keys].map((k) => [k, (shown as unknown as Record<string, unknown>)[k]])) : patch) }, at: Date.now() }))
    void remoteCommand(booth, 'set', patch).then((r) => { if (!r.ok) setNote(`설정을 보내지 못했어요 — ${r.error ?? ''}`) }, (e) => setNote(e instanceof Error ? e.message : '설정을 보내지 못했어요'))
  }

  return (
    <div className="jr" role="dialog" aria-label="부스 원격" onPointerDown={touch} onKeyDown={touch}>
      <header className="jr-head">
        <h2><Gamepad2 aria-hidden="true" />부스 원격 <small>{st?.name ?? booth.name ?? ''}</small></h2>
        <span className="jr-state" data-bad={err ? '' : undefined}>{err ? (busy === 'restart' || note?.includes('다시 켜') || updating ? '부스가 다시 켜지는 중…' : err) : stage ? (stage.ageSec > 15 ? `무대 화면이 ${stage.ageSec}초째 조용해요` : `● ${PHASE[stage.phase] ?? stage.phase}${stage.making ? ' · AI 만드는 중' : ''}${stage.operator ? ' · 운영자 화면 열림' : ''}`) : st ? '무대 화면 소식 없음' : '부스에 묻는 중…'}</span>
        <button type="button" className="jd-btn jd-btn--quiet" onClick={onClose}><X aria-hidden="true" />닫기</button>
      </header>

      <div className="jr-body">
        <section className="jr-shots">
          {(['stage', 'touch'] as const).map((w) => (
            <figure key={w} data-off={(w === 'touch' && st && !st.touch) || undefined}>
              {w === 'touch' && st && !st.touch
                ? <span>터치 모니터 없음</span>
                : !err && bust !== null
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={remoteShotUrl(booth, w, bust)} alt="" draggable={false} />
                  : <button type="button" className="jr-peek" disabled={Boolean(err) || !st} onClick={() => setBust(Date.now())}><Eye aria-hidden="true" />화면 보기<small>손님 화면이 비쳐요 · 15초만 보여요</small></button>}
              <figcaption>{w === 'stage' ? '무대 TV' : '터치 화면'}</figcaption>
            </figure>
          ))}
        </section>

        <section className="jr-side">
          <dl className="jr-facts">
            <div><dt>오늘 촬영</dt><dd>{stage?.todayShots ?? '—'}</dd></div>
            <div><dt>마지막 번호</dt><dd>{stage?.lastNo ?? '—'}</dd></div>
            <div><dt>카메라</dt><dd>{stage ? CAMERA[stage.camera] ?? stage.camera : '—'}</dd></div>
            <div><dt>사진 보관</dt><dd>{st ? `${st.gallery.count}장` : '—'}<small>{st?.gallery.freeMb != null ? `빈 자리 ${(st.gallery.freeMb / 1024).toFixed(1)}GB` : ''}</small></dd></div>
            <div><dt>앱 · 화면</dt><dd>{st ? buildLabel(st.build) : '—'}<small>{st ? `앱 ${st.appVersion}${st.uptimeSec ? ` · 켠 지 ${uptime(st.uptimeSec)}` : ''}` : ''}</small></dd></div>
            <div><dt>최신</dt><dd>{st?.latest ? buildLabel(st.latest.build) : st?.checkedAt ? '—' : '확인 전'}<small>{st?.latest ? (st.newer ? '새 버전 있음' : '최신') : ''}</small></dd></div>
          </dl>

          {/* 운영 — 부스 운영자 화면 「운영」 · 「두 화면」 장의 단추와 같은 일(2026-12-23 사용자 「데스크에서도 기기의 모든 것을」) */}
          <div className="jr-ops">
            <button type="button" className="jd-btn" disabled={!stage || busy !== null || !can?.retake} onClick={() => act('retake', '마지막 손님을 다시 찍을까요?')}><RotateCcw aria-hidden="true" />마지막 팀 다시 찍기</button>
            <button type="button" className="jd-btn" disabled={!stage || busy !== null} onClick={() => act('redcarpet', '터치에서 고르지 않고 레드카펫을 바로 찍을까요?')}><Camera aria-hidden="true" />레드카펫 바로 시작</button>
            <button type="button" className="jd-btn" disabled={!stage || busy !== null} onClick={() => void send('idle', null, '부스를 대기 화면으로 돌릴까요?')}><House aria-hidden="true" />대기 화면으로</button>
            <button type="button" className="jd-btn" data-warn={(stage && stage.camera !== 'ready') || undefined} disabled={!stage || busy !== null} onClick={() => act('camera')}><Video aria-hidden="true" />카메라 다시 연결</button>
            <button type="button" className="jd-btn" disabled={!stage || busy !== null || !can?.cancelNext} onClick={() => act('cancel-next', '터치에서 고른 팀을 지울까요?')}><UserX aria-hidden="true" />터치에서 고른 팀 지우기</button>
            {s?.printAt === 'booth'
              ? <button type="button" className="jd-btn" disabled={!stage || busy !== null || !can?.reprint} onClick={() => act('reprint')}><Printer aria-hidden="true" />부스에서 1장 더</button>
              : <button type="button" className="jd-btn" disabled={!stage || busy !== null || !can?.swap} onClick={() => act('swap', '부스 두 화면(무대 TV · 터치)을 서로 바꿀까요?')}><ArrowLeftRight aria-hidden="true" />두 화면 서로 바꾸기</button>}
          </div>

          {/* 설정 전부 — 부스 앱 관리 창 「설정」과 같은 팝업, 바꾸면 바로 부스로 */}
          <button type="button" className="jr-setbtn" disabled={!view || busy !== null} onClick={() => setSetOpen(true)}>
            <SlidersHorizontal aria-hidden="true" />
            <span><b>설정 전부</b><small>{view ? `${view.cuts}컷 · ${FRAME_LABELS[effectiveFrame(view)]} · 인화 ${view.copies}장(${view.printAt === 'desk' ? '안내데스크' : '부스'}) · AI ${view.ai ? MODEL[view.aiModel] ?? view.aiModel : '끔'} · 소리 ${view.sound ? view.soundVol : '끔'}` : '부스 소식을 기다리는 중'}</small></span>
          </button>

          {updating && p && (
            <div className="jr-progress">
              <p>{p.phase === 'install' ? '부스가 까는 중…' : p.phase === 'check' ? '확인하는 중…' : `부스가 받는 중 ${p.done} / ${p.total}`}{p.fetched ? ` · 새 파일 ${p.fetched}개 ${(p.bytes / 1048576).toFixed(1)}MB` : ''}</p>
              <span><i style={{ width: `${p.total ? Math.round((p.done / p.total) * 100) : 5}%` }} /></span>
            </div>
          )}
          {(note || (p?.phase === 'failed' && p.error) || st?.checkError) && <p className="jr-note">{note ?? (p?.phase === 'failed' ? `업데이트 실패 — ${p.error}` : st?.checkError)}</p>}

          <div className="jr-actions">
            <button type="button" className="jd-btn" disabled={!st || busy !== null} onClick={() => void send('reload', null, '부스 두 화면을 새로고침할까요?')}><RefreshCw aria-hidden="true" />화면 새로고침</button>
            <button type="button" className="jd-btn" disabled={!st || busy !== null || updating} onClick={() => void send('restart', null, '부스 앱을 다시 켤까요?(20~40초)')}><RotateCcw aria-hidden="true" />앱 다시 시작</button>
          </div>
          <div className="jr-actions">
            <button type="button" className="jd-btn" disabled={!st?.canUpdate || busy !== null || updating} onClick={() => void send('check')}><Search aria-hidden="true" />{busy === 'check' ? '확인하는 중…' : '업데이트 확인'}</button>
            <button type="button" className="jd-btn jd-btn--gold" disabled={!st?.canUpdate || busy !== null || updating} onClick={() => void send('update', null, '부스를 최신 버전으로 업데이트할까요?\n다 받아 두고, 손님이 끝나면 부스 앱이 저절로 다시 켜져요.')}><Download aria-hidden="true" />{updating ? '업데이트 중…' : '최신으로 업데이트'}</button>
          </div>
          {st && !st.canUpdate && <p className="jr-note">부스 앱에 업데이트 주소가 없어요 — 부스 PC 에 새 설치 파일을 한 번 깔아 주세요.</p>}
        </section>
      </div>
      {setOpen && view && (
        <JimffSettingsPopup
          onClose={() => { setSetOpen(false); touch() }}
          remote={{
            settings: view, onSet: sendSet, onTest: () => act('sound-test'), onLearn: () => act('learn'), learning: Boolean(can?.learning),
            note: partial ? '부스 앱이 예전 판이라 일부만 보여요 — 부스를 업데이트하면 전부' : `${st?.name ?? '부스'} 로 바로 보내요 · 몇 초 뒤 부스 값으로 다시 보여요`,
          }}
        />
      )}
    </div>
  )
}
