'use client'

// 데스크의 「부스 원격」 창(2026-12-18 사용자 「관리자용 프로그램에서 포토부스쪽 프로그램을 원격으로 조정하고 업데이트도」).
//   부스 두 화면(무대 TV · 터치)은 「화면 보기」를 누를 때만 한 번 사진으로(4차 점검 D-3 — 데스크 앞 손님에게 무대 손님 · 생년월일 입력이 보이지 않게) · 지금 상태(단계 · 오늘 촬영 · 카메라) · 앱 · 화면 버전
//   명령: 대기 화면 · 운영자 화면 열기 · 화면 새로고침 · 앱 다시 시작 · 업데이트 확인 · 최신으로 업데이트 / 설정: 인화하는 곳 · AI 사진 · AI 화질 · 사주 · 관상 AI 초상 · 장수
//   부스와 같은 와이파이 · 같은 부스 번호면 된다(gallery-server.js /remote/…). 손님이 쓰는 중이면 한 번 묻는다.
//   1분 동안 손대지 않으면 저절로 닫는다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, Eye, Gamepad2, House, RefreshCw, RotateCcw, Search, Settings2, X } from 'lucide-react'
import { remoteCommand, remoteShotUrl, remoteStatus, type BoothRemoteStatus, type DeskBooth, type RemoteCommand } from '@/lib/booth/jimff/desk'
import { PROGRAM_INFO } from '@/lib/booth/jimff/link'
import { buildLabel } from './JimffAppAdmin'

const PHASE: Record<string, string> = { idle: '대기 중', shoot: '촬영 중', review: '찍은 사진 확인 중', result: '결과 보는 중' }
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
  useEffect(() => {
    const timer = window.setTimeout(() => closeRef.current(), IDLE_CLOSE_MS)
    return () => window.clearTimeout(timer)
  }, [touchedAt])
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
  const set = (patch: Record<string, unknown>) => void send('set', patch)
  const s = stage?.settings
  const p = st?.progress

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

          {s && (
            <div className="jr-sets">
              <Row label="인화하는 곳" value={s.printAt} options={[['desk', '안내데스크'], ['booth', '이 부스']]} onPick={(v) => set({ printAt: v })} />
              <Row label="AI 레드카펫" value={s.ai ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onPick={(v) => set({ ai: v === 'on' })} />
              <Row label="AI 화질" value={s.aiModel} options={[['best', '고급'], ['mid', '중간'], ['fast', '빠름']]} onPick={(v) => set({ aiModel: v })} />
              <Row label="사주 · 관상 AI 초상" value={s.readingAi ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onPick={(v) => set({ readingAi: v === 'on' })} />
              {s.orientation && <Row label="카메라 모양" value={s.orientation} options={[['portrait', '세로'], ['landscape', '가로']]} onPick={(v) => set({ orientation: v })} />}
              {s.sound !== undefined && <Row label="안내 소리" value={s.sound ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onPick={(v) => set({ sound: v === 'on' })} />}
              <Row label="레드카펫 장수" value={String(s.copies)} options={[['1', '1장'], ['2', '2장'], ['3', '3장']]} onPick={(v) => set({ copies: Number(v) })} />
              <p className="jr-progs">고르기 화면: {s.programs.map((x) => PROGRAM_INFO[x]?.name ?? x).join(' · ')}</p>
            </div>
          )}

          {updating && p && (
            <div className="jr-progress">
              <p>{p.phase === 'install' ? '부스가 까는 중…' : p.phase === 'check' ? '확인하는 중…' : `부스가 받는 중 ${p.done} / ${p.total}`}{p.fetched ? ` · 새 파일 ${p.fetched}개 ${(p.bytes / 1048576).toFixed(1)}MB` : ''}</p>
              <span><i style={{ width: `${p.total ? Math.round((p.done / p.total) * 100) : 5}%` }} /></span>
            </div>
          )}
          {(note || (p?.phase === 'failed' && p.error) || st?.checkError) && <p className="jr-note">{note ?? (p?.phase === 'failed' ? `업데이트 실패 — ${p.error}` : st?.checkError)}</p>}

          <div className="jr-actions">
            <button type="button" className="jd-btn" disabled={!st || busy !== null} onClick={() => void send('idle', null, '부스를 대기 화면으로 돌릴까요?')}><House aria-hidden="true" />대기 화면으로</button>
            <button type="button" className="jd-btn" disabled={!st || busy !== null} onClick={() => void send('operator')}><Settings2 aria-hidden="true" />운영자 화면 열기</button>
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
    </div>
  )
}

function Row({ label, value, options, onPick }: { label: string; value: string; options: [string, string][]; onPick: (v: string) => void }) {
  return (
    <div className="jr-row">
      <span>{label}</span>
      <div>{options.map(([v, t]) => <button type="button" key={v} data-on={v === value || undefined} onClick={() => { if (v !== value) onPick(v) }}>{t}</button>)}</div>
    </div>
  )
}
