'use client'

// 데스크의 「부스 원격」 창(2026-12-18 사용자 「관리자용 프로그램에서 포토부스쪽 프로그램을 원격으로 조정하고 업데이트도」).
//   부스 두 화면(무대 TV · 터치)은 「화면 보기」를 누를 때만 한 번 사진으로(4차 점검 D-3 — 데스크 앞 손님에게 무대 손님 · 생년월일 입력이 보이지 않게) · 지금 상태(단계 · 오늘 촬영 · 카메라) · 앱 · 화면 버전
//   2026-12-23 사용자 「데스크에서도 기기의 모든 것을 조정」: 운영(다시 찍기 · 레드카펫 바로 · 대기 화면 · 카메라 다시 연결 · 고른 팀 지우기 · 1장 더 / 두 화면 바꾸기)
//   · 「설정 전부」(부스 운영자 화면 설정 장과 같은 팝업 — 바꾸면 바로 부스로) · 앱(새로고침 · 다시 시작 · 업데이트).
//   부스와 같은 와이파이 · 같은 부스 번호면 된다(gallery-server.js /remote/…). 손님이 쓰는 중이면 한 번 묻는다.
//   2026-12-24 사용자 「부스 원격 누르면 나오는 화면을 설정창 같은 형태로」: 아이패드 설정창(SettingsShell) — 지금 부스 · 설정 여섯 칸 · 앱 · 업데이트. 3분 손 안 대면 닫힌다.

import { useCallback, useEffect, useState } from 'react'
import { Activity, ArrowLeftRight, Camera, Download, Eye, Gamepad2, House, MonitorCog, Printer, RefreshCw, RotateCcw, Search, UserX, Video, type LucideIcon } from 'lucide-react'
import { remoteCommand, remoteShotUrl, remoteStatus, type BoothRemoteStatus, type DeskBooth, type RemoteAct, type RemoteCommand } from '@/lib/booth/jimff/desk'
import { normalizeJimffSettings, withCuts, withFrame, type JimffSettings } from '@/lib/booth/jimff/settings'
import { SettingsShell, settingsTabs, type ShellTab } from './JimffOperator'
import { buildLabel } from './JimffAppAdmin'

const PHASE: Record<string, string> = { idle: '대기 중', shoot: '촬영 중', review: '사진 확인', result: '결과 보는 중' }
const CAMERA: Record<string, string> = { ready: '정상', starting: '켜는 중', error: '오류', idle: '대기 중' }
/** 화면 사진은 누르고 이만큼만 보인다 */
const PEEK_MS = 15_000
const uptime = (sec: number) => (sec < 3600 ? `${Math.max(1, Math.round(sec / 60))}분` : `${Math.floor(sec / 3600)}시간 ${Math.round((sec % 3600) / 60)}분`)

export function JimffRemote({ booth, onClose }: { booth: DeskBooth; onClose: () => void }) {
  const [st, setSt] = useState<BoothRemoteStatus | null>(null)
  const [err, setErr] = useState<string | null>(null)
  /** 화면 사진을 받은 때 — null 이면 사진을 받지 않는다(누를 때만) */
  const [bust, setBust] = useState<number | null>(null)
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    if (!note) return
    const t = window.setTimeout(() => setNote(null), note === '보냈어요' ? 2500 : 10_000)
    return () => window.clearTimeout(t)
  }, [note])
  const [busy, setBusy] = useState<RemoteCommand | null>(null)

  const load = useCallback(async () => {
    try { setSt(await remoteStatus(booth)); setErr(null) } catch (e) { setErr(e instanceof Error ? e.message : '부스에 연결되지 않아요') }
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
      if (!r.ok) setNote(`실패: ${r.error ?? ''}`)
      else if (cmd === 'check') setNote(r.info?.newer ? `새 버전이 있어요(${buildLabel(r.info.latest?.build ?? '')}). 「업데이트」를 눌러 주세요.` : '부스 앱이 최신 버전이에요')
      else if (cmd === 'update') setNote('부스가 업데이트를 받는 중이에요. 다 받으면 손님이 끝난 뒤 앱이 자동으로 다시 시작해요.')
      else if (cmd === 'restart') setNote(r.deferred ? `손님이 끝나면 앱을 다시 시작해요(${r.why ?? '손님 진행 중'})` : '부스 앱을 다시 시작하는 중이에요(20~40초)')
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
    void remoteCommand(booth, 'set', patch).then((r) => { if (!r.ok) setNote(`설정을 보내지 못했어요. ${r.error ?? ''}`) }, (e) => setNote(e instanceof Error ? e.message : '설정을 보내지 못했어요'))
  }

  const peekShot = (w: 'stage' | 'touch') => (
    <figure className="jrp-shot" data-off={(w === 'touch' && st && !st.touch) || undefined}>
      {w === 'touch' && st && !st.touch
        ? <span>터치 모니터 없음</span>
        : !err && bust !== null
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={remoteShotUrl(booth, w, bust)} alt="" draggable={false} />
          : <button type="button" disabled={Boolean(err) || !st} onClick={() => setBust(Date.now())}><Eye aria-hidden="true" />현재 화면 보기<small>손님 화면이 보여요 · 15초 동안</small></button>}
      <figcaption>{w === 'stage' ? '무대 TV' : '터치 화면'}</figcaption>
    </figure>
  )
  const stateText = err
    ? (busy === 'restart' || note?.includes('다시 시작') || updating ? '부스 앱을 다시 시작하는 중…' : err)
    : stage ? (stage.ageSec > 15 ? `무대 TV ${stage.ageSec}초째 응답 없음` : `${PHASE[stage.phase] ?? stage.phase}${stage.making ? ' · AI 합성 중' : ''}${stage.operator ? ' · 부스 관리 창 열림' : ''}`) : st ? '무대 TV 응답 없음' : '부스에 연결하는 중…'
  const bad = Boolean(err) || Boolean(stage && stage.ageSec > 15)
  const opBtn = (what: RemoteAct, Icon: LucideIcon, label: string, opts: { ask?: string; off?: boolean; warn?: boolean } = {}) => (
    <button type="button" className="jrp-op" data-warn={opts.warn || undefined} disabled={!stage || busy !== null || opts.off} onClick={() => act(what, opts.ask)}><Icon aria-hidden="true" />{label}</button>
  )

  /** 지금 부스 — 상태 · 운영 단추 · 화면 보기 */
  const boothTab: ShellTab = {
    key: 'booth', label: '부스 상태', icon: Activity, sum: `${stateText} · 오늘 ${stage?.todayShots ?? '—'}팀`,
    body: () => (
      <div className="jrp">
        <p className="jrp-state" data-bad={bad || undefined}><i />{stateText}</p>
        <dl className="jrp-facts">
          <div><dt>오늘 촬영</dt><dd>{stage ? `${stage.todayShots}팀` : '—'}</dd></div>
          <div><dt>마지막 사진 번호</dt><dd>{stage?.lastNo ?? '—'}</dd></div>
          <div><dt>카메라</dt><dd data-bad={(stage && stage.camera !== 'ready') || undefined}>{stage ? CAMERA[stage.camera] ?? stage.camera : '—'}</dd></div>
          <div><dt>사진 보관</dt><dd>{st ? `${st.gallery.count}장` : '—'}<small>{st?.gallery.freeMb != null ? `남은 공간 ${(st.gallery.freeMb / 1024).toFixed(0)}GB` : ''}</small></dd></div>
        </dl>
        <h3>운영</h3>
        <div className="jrp-ops">
          {opBtn('retake', RotateCcw, '마지막 팀 다시 찍기', { ask: '마지막 손님을 다시 찍을까요?', off: !can?.retake })}
          {opBtn('redcarpet', Camera, '레드카펫 바로 시작', { ask: '터치에서 고르지 않고 레드카펫을 바로 찍을까요?' })}
          <button type="button" className="jrp-op" disabled={!stage || busy !== null} onClick={() => void send('idle', null, '부스를 시작 화면으로 돌릴까요?')}><House aria-hidden="true" />시작 화면으로</button>
          {opBtn('camera', Video, '카메라 다시 연결', { warn: Boolean(stage && stage.camera !== 'ready') })}
          {opBtn('cancel-next', UserX, '터치에서 고른 팀 지우기', { ask: '터치에서 고른 팀을 지울까요?', off: !can?.cancelNext })}
          {s?.printAt === 'booth'
            ? opBtn('reprint', Printer, '부스에서 1장 더', { off: !can?.reprint })
            : opBtn('swap', ArrowLeftRight, '두 화면 서로 바꾸기', { ask: '부스 두 화면(무대 TV · 터치)을 서로 바꿀까요?', off: !can?.swap })}
        </div>
        <h3>현재 화면</h3>
        <div className="jrp-shots">{peekShot('stage')}{peekShot('touch')}</div>
      </div>
    ),
  }
  /** 앱 · 업데이트 */
  const appTab: ShellTab = {
    key: 'app', label: '앱 · 업데이트', icon: MonitorCog, group: '부스 앱',
    sum: st ? `앱 ${st.appVersion}${st.newer ? ' · 새 버전 있음' : ''}` : '—',
    body: () => (
      <div className="jrp">
        <dl className="jrp-facts">
          <div><dt>앱 버전</dt><dd>{st?.appVersion ?? '—'}<small>{st?.uptimeSec ? `실행 시간 ${uptime(st.uptimeSec)}` : ''}</small></dd></div>
          <div><dt>화면 버전</dt><dd>{st ? buildLabel(st.build) : '—'}</dd></div>
          <div><dt>최신 버전</dt><dd>{st?.latest ? buildLabel(st.latest.build) : st?.checkedAt ? '—' : '확인 전'}<small>{st?.latest ? (st.newer ? '새 버전 있음' : '최신') : ''}</small></dd></div>
        </dl>
        {updating && p && (
          <div className="jrp-progress">
            <p>{p.phase === 'install' ? '부스에 설치하는 중…' : p.phase === 'check' ? '확인하는 중…' : `부스가 받는 중 ${p.done} / ${p.total}`}{p.fetched ? ` · 새 파일 ${p.fetched}개 ${(p.bytes / 1048576).toFixed(1)}MB` : ''}</p>
            <span><i style={{ width: `${p.total ? Math.round((p.done / p.total) * 100) : 5}%` }} /></span>
          </div>
        )}
        {((p?.phase === 'failed' && p.error) || st?.checkError) && <p className="jrp-note">{p?.phase === 'failed' ? `업데이트 실패: ${p.error}` : st?.checkError}</p>}
        {st && !st.canUpdate && <p className="jrp-note">부스 앱에 업데이트 주소가 없어요. 부스 PC 에 새 설치 파일로 한 번 다시 설치해 주세요.</p>}
        <div className="jrp-ops">
          <button type="button" className="jrp-op jrp-op--gold" disabled={!st?.canUpdate || busy !== null || updating} onClick={() => void send('update', null, '부스 앱을 업데이트할까요?\n새 버전을 받아 두고, 손님이 끝나면 부스 앱이 자동으로 다시 시작해요.')}><Download aria-hidden="true" />{updating ? '업데이트하는 중…' : '업데이트'}</button>
          <button type="button" className="jrp-op" disabled={!st?.canUpdate || busy !== null || updating} onClick={() => void send('check')}><Search aria-hidden="true" />{busy === 'check' ? '확인하는 중…' : '업데이트 확인'}</button>
          <button type="button" className="jrp-op" disabled={!st || busy !== null} onClick={() => void send('reload', null, '부스 두 화면을 새로고침할까요?')}><RefreshCw aria-hidden="true" />새로고침</button>
          <button type="button" className="jrp-op" disabled={!st || busy !== null || updating} onClick={() => void send('restart', null, '부스 앱을 다시 시작할까요? 20~40초 걸려요.')}><RotateCcw aria-hidden="true" />앱 다시 시작</button>
        </div>
      </div>
    ),
  }
  const tabs: ShellTab[] = [
    boothTab,
    ...(view ? settingsTabs({ settings: view, onSet: sendSet, onTest: () => act('sound-test'), onLearn: () => act('learn'), learnState: can?.learning ? 'on' : 'off', remote: true, group: '설정' }) : []),
    appTab,
  ]

  return (
    <SettingsShell
      title="부스 원격" icon={Gamepad2} onClose={onClose} tabs={tabs}
      banner={note ? <p className="jrp-banner">{note}</p> : partial ? <p className="jrp-banner">부스 앱이 예전 버전이라 설정이 일부만 보여요. 「앱 · 업데이트」에서 업데이트해 주세요.</p> : null}
      side={<p><b>{st?.name ?? booth.name ?? '부스'}</b><br />바꾸면 바로 부스로 보내요</p>}
    />
  )
}
