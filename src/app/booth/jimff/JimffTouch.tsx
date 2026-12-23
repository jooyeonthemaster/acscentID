'use client'

// 「JIMFFLEX」 터치 화면(2026-12-18 사용자 지시) — 무대에 오르기 전에 무엇을 할지 고른다. 주소 /booth?screen=touch(데모는 &demo=1&mode=jimff-cinema).
//   1 고르기 — 레드카펫 사진 · 사주 · 관상   2 사주는 생년월일, 관상은 먼저 볼 궁 하나   3 「무대로 올라가세요」
// 예약은 무대 화면(JimffApp)이 들고 있고 이 화면은 무대가 알려 준 대로 보여 준다(src/lib/booth/jimff/link.ts). 카메라 · 프린터 · 인터넷을 쓰지 않는다.
// 리모컨 신호가 이 창으로 들어오면(이 창을 마지막에 만졌을 때) 무대로 넘긴다. 가로 · 세로 모니터 모두 — 짧은 변에 맞춰 키운다.
// 2026-12-18 저녁(사용자 현장 시험 뒤): 고른 뒤 「무대로 올라가세요」에 무대 쪽으로 밀려 나가는 화살표(설정 stageSide) · 리모컨 누르는 몸짓(Cues.tsx) ·
//   안내 목소리(jimff-sound.ts — 고르기 · 무대로 올라가기는 이 화면이, 리모컨을 누른 뒤부터는 무대 TV 가 말한다).
// 2026-12-20 사용자 「무대 · 사주 · 관상을 하나의 체험으로」: 레드카펫이 켜져 있으면 첫 화면은 「혼자 찍을래요 · 여러 명이 찍을래요」 둘 —
//   여러 명이면 1~4명을 고르고, 사람마다 생년월일(건너뛰기 가능)을 받은 뒤 예약한다. 무대는 네 컷을 찍고 그 얼굴로 관상 · 생년월일로 사주를 풀어
//   인화본 아래 QR 하나(사주 · 관상 한 페이지)로 보낸다(jimff-guests.ts). 레드카펫을 꺼 두면 예전처럼 사주 · 관상 카드.
// 오른쪽 위 모서리를 2초 누르고 운영자 번호 네 자리를 넣으면 무대의 운영자 화면(F2 와 같은 것) — 앱이면 연 동안 그 화면이 이 터치 모니터로 온다(2026-12-18).
//   예전엔 오른쪽 끝 세로 띠 전체 2초만으로 열려 손님 · 아이도 열 수 있었다(1차 점검 S-1 · G-6).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PALACES, type PalaceId } from '@/lib/booth/programs/face-reading'
import { sajuViewOf } from '@/lib/booth/programs/reading'
import { FG_HOURS, type FgBirth } from '@/lib/funground/saju-reading'
import { readJimffSettings, useJimffSettings, type JimffStageSide } from '@/lib/booth/jimff/settings'
import { StageRunway } from './Cues'
import { say, sfx, wakeJimffSound } from './jimff-sound'
import { HoldRing, JimffAppAdmin, usePinLock } from './JimffAppAdmin'
import { JimffSettingsPopup } from './JimffOperator'
import { pinLockLeft, pinRight, pinWrong } from './pin-lock'
import { useOps } from './use-ops'
import { BEAT_MS, LOST_MS, newerStage, newTicketId, openJimffLink, PROGRAM_INFO, type JimffLink, type JimffProgram, type JimffTicket, type StageBeat, type StageId } from '@/lib/booth/jimff/link'
import { FlapBoard, HostMark, RedFilm, type Burst } from './Flap'
import './jimff.css'
import './jimff-touch.css'

type View = 'home' | 'saju' | 'face' | 'count' | 'births'
/** 레드필름 불꽃 — 백월처럼 로고 양옆에 큰 것 둘, 아래 모서리에 작은 것 */
const WIDE_BURSTS: Burst[] = [['a', 470, 250, 230, 0], ['b', 1450, 250, 200, 1.6], ['d', 250, 1000, 90, 2.4], ['c', 1680, 990, 100, 3.2]]
/** 첫 화면 제목 — 「AI PHOTOBOOTH」 만 금색(글자 차례 번호, 줄을 넘어 이어 셈) */
const TITLE_GOLD = [9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
const TITLE_GOLD_TALL = TITLE_GOLD.map((n) => n - 1)
/** 카드 썸네일 — 결과물 예시(시험 인화본에 AI 로 만든 가상 인물을 넣은 것 — 실제 손님 아님) */
const THUMBS: Record<JimffProgram, string> = {
  photo: '/assets/booth-programs/jimff/thumbs/star.webp?v=3',
  face: '/assets/booth-programs/jimff/thumbs/face.webp?v=2',
  saju: '/assets/booth-programs/jimff/thumbs/saju.webp?v=2',
}
/** 혼자 · 여러 명 카드 썸네일 — 혼자는 한 사람, 여럿은 네 사람이 찍힌 지금 인화본(가상 인물, 2026-12-21 사용자) */
const PEOPLE_THUMBS = { solo: '/assets/booth-programs/jimff/thumbs/solo.webp?v=1', group: '/assets/booth-programs/jimff/thumbs/group.webp?v=1' } as const
const TALL_BURSTS: Burst[] = [['b', 190, 545, 110, 0], ['c', 890, 545, 110, 1.6], ['d', 100, 1880, 80, 2.4], ['c', 985, 1875, 84, 3.2]]
/** 고르다 말고 가면 처음으로 */
const LEAVE_MS = 45_000
const STAFF_HOLD_MS = 2000
/** 운영자 번호 창 — 이만큼 아무것도 안 넣으면 닫는다 */
const PIN_IDLE_MS = 15_000
/** 무대가 예약을 받지 않았을 때 보이는 안내 시간 */
const REFUSED_MS = 6000

/** 가로 1920×1080 · 세로 1080×1920 무대를 화면에 맞춘다 */
function useFit() {
  const [fit, setFit] = useState({ scale: 1, tall: false })
  useEffect(() => {
    const measure = () => {
      const w = window.innerWidth, h = window.innerHeight, tall = h > w
      setFit({ tall, scale: tall ? Math.min(w / 1080, h / 1920) : Math.min(w / 1920, h / 1080) })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return fit
}

export function JimffTouch({ demo }: { demo: boolean }) {
  const { scale, tall } = useFit()
  const [view, setView] = useState<View>('home')
  const [stage, setStage] = useState<StageBeat | null>(null)
  /** 보냈지만 무대가 아직 받았다고 하지 않은 표 */
  const [sending, setSending] = useState<JimffTicket | null>(null)
  /** 무대가 예약을 받지 않았다(그 사이 프로그램을 껐거나 다른 팀이 먼저 예약) — 잠깐 알리고 처음으로(점검 G-9) */
  const [refused, setRefused] = useState(false)
  const linkRef = useRef<JimffLink | null>(null)
  const heardRef = useRef(0)
  const followRef = useRef<(StageId & { at: number }) | null>(null)
  const sendingRef = useRef<string | null>(null)

  useEffect(() => { document.title = 'JIMFFLEX 고르기' }, [])
  useEffect(() => wakeJimffSound(), [])
  const { stageSide } = useJimffSettings()
  useEffect(() => {
    const link = openJimffLink(demo, (message) => {
      if (message.t === 'stage-bye') {
        if (followRef.current?.id === message.from) { followRef.current = null; heardRef.current = 0; setStage(null) }
        return
      }
      if (message.t !== 'stage') return
      // 무대 화면이 여러 개면 가장 늦게 연 것 하나만 따른다(따르던 것이 끊기면 다른 것으로)
      const now = performance.now(), f = followRef.current
      if (f && f.id !== message.from && now - f.at < LOST_MS && !newerStage(message, f)) return
      followRef.current = { id: message.from, since: message.since, at: now }
      heardRef.current = now
      // 무대가 받았다고 하면(next · current) 보내기 끝
      const id = sendingRef.current
      if (id && (message.next?.id === id || message.current?.id === id)) { sendingRef.current = null; setSending(null); setView('home') }
      setStage((old) => (old && JSON.stringify(old) === JSON.stringify(message) ? old : message))
    })
    linkRef.current = link
    const hello = () => {
      link.send({ t: 'touch' })
      if (heardRef.current && performance.now() - heardRef.current > LOST_MS) { heardRef.current = 0; setStage(null) }
    }
    hello()
    const timer = window.setInterval(hello, BEAT_MS)
    const bye = () => link.send({ t: 'bye' })
    window.addEventListener('pagehide', bye)
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', bye); bye(); link.close(); linkRef.current = null }
  }, [demo])

  // 리모컨 키를 무대로 — 이 화면에는 글자를 넣는 칸이 없어 모든 키를 넘긴다(어느 키가 리모컨인지는 무대가 안다)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      e.preventDefault()
      if (!e.repeat) linkRef.current?.send({ t: 'key', code: e.code, key: e.key })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  const next = stage?.next ?? null
  // 안내 목소리 — 사주 · 관상 입력 화면에 들어올 때, 예약이 받아졌을 때(무대가 비었으면 「무대로」, 앞 팀이 있으면 「기다려」), 기다리다 무대가 비었을 때
  useEffect(() => { if (view === 'saju') say('t-saju'); else if (view === 'face') say('t-face'); else if (view === 'count') say('t-count'); else if (view === 'births') say('t-birth') }, [view])
  const readyOpen = Boolean(next) && stage?.phase === 'idle'
  const nextId = next?.id ?? null
  // 무대가 앞 팀에게 「내려와 주세요」를 말하는 중이면 그 뒤에(두 창 목소리가 겹치지 않게)
  const quietRef = useRef(0)
  const quiet = stage?.quiet ?? 0
  useEffect(() => { quietRef.current = quiet }, [quiet]) // 아래 목소리 효과보다 먼저(같은 커밋에서 선언 순서대로 돈다)
  useEffect(() => {
    if (!nextId) return
    const line = readyOpen ? 't-go' : 't-wait'
    const delay = quietRef.current - Date.now()
    if (delay <= 0) { say(line); return }
    const t = window.setTimeout(() => say(line), delay + 300)
    return () => window.clearTimeout(t)
  }, [nextId, readyOpen])
  // 무대가 받았다고 할 때까지 0.5초마다 다시 보낸다(무대 창이 막 새로 열렸을 때)
  useEffect(() => {
    if (!sending) return
    sendingRef.current = sending.id
    linkRef.current?.send({ t: 'reserve', ticket: sending })
    const again = window.setInterval(() => linkRef.current?.send({ t: 'reserve', ticket: sending }), 500)
    const stop = window.setTimeout(() => {
      // 4초 안에 무대가 받았다고 하지 않았다 — 손님이 반응 없는 화면에 남지 않게 알리고 처음으로
      if (sendingRef.current === sending.id) { sendingRef.current = null; setRefused(true); setView('home') }
      setSending(null)
    }, 4000)
    return () => { window.clearInterval(again); window.clearTimeout(stop) }
  }, [sending])
  useEffect(() => {
    if (!refused) return
    const t = window.setTimeout(() => setRefused(false), REFUSED_MS)
    return () => window.clearTimeout(t)
  }, [refused])

  const reserve = useCallback((ticket: Omit<JimffTicket, 'id'>) => setSending({ ...ticket, id: newTicketId() }), [])
  /** 레드카펫 + 사주 · 관상 — 몇 명 · 지금 몇 번째 분 생년월일 · 받은 생년월일 */
  const [people, setPeople] = useState(1)
  const [births, setBirths] = useState<(FgBirth | null)[]>([])
  const startPeople = (n: number) => { sfx('tap'); setPeople(n); setBirths([]); setView('births') }
  const takeBirth = (birth: FgBirth | null) => {
    const got = [...births, birth]
    if (got.length >= people) { reserve({ program: 'photo', people, births: got }); return }
    setBirths(got)
    say('t-birth-next')
  }

  // 고르다 말고 가면 처음으로
  const [touched, setTouched] = useState(0)
  useEffect(() => {
    if (view === 'home') return
    const timer = window.setTimeout(() => setView('home'), LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [view, touched])

  /** 앞 팀이 무대에 있으면 터치 화면은 「대기 중」만 — 미리 고르기(예약)는 없다. 무대가 비어야 다음 팀이 고른다
   *  (2026-12-21 사용자 「예약 기능 싹 다 필요 없어. 그냥 무조건 다음 사람은 기다리게 해. 터치스크린 앞에서」) */
  const stageBusy = Boolean(stage && stage.phase !== 'idle')
  const programs = stage?.programs ?? []
  const pick = (p: JimffProgram) => { sfx('tap'); if (p === 'photo') reserve({ program: 'photo' }); else setView(p) }
  /** 레드카펫이 켜져 있으면 사주 · 관상은 그 안에서 같이 — 첫 화면은 인원 고르기 */
  const merged = programs.includes('photo')
  // 통합 관리자(jimfflex.vercel.app/admin) — 지금 화면을 알리고, 「처음 화면으로」를 받는다
  useOps('touch', !demo, () => ({ view: !stage ? 'wait-stage' : stageBusy ? 'wait' : next ? 'ready' : view, linked: Boolean(stage) }),
    (c) => (c.cmd === 'idle' ? (setView('home'), { ok: true }) : { ok: false, note: '터치 화면이 모르는 명령' }))

  let body: ReactNode
  if (!stage) {
    body = <Message board={['WAIT']} title="잠시 준비하고 있어요" sub="무대 화면이 켜지면 바로 시작돼요" />
  } else if (stageBusy) {
    body = <Waiting shooting={stage.phase === 'shoot'} />
  } else if (next) {
    body = <Ready program={next.program} side={stageSide} />
  } else if (view === 'count') {
    body = <Count busy={Boolean(sending)} onBack={() => setView('home')} onPick={startPeople} />
  } else if (view === 'births') {
    const at = births.length
    body = (
      <Birth
        key={at} busy={Boolean(sending)} onBack={() => setView('home')} onDone={takeBirth} onSkip={() => takeBirth(null)}
        title={people > 1 ? `${at + 1}번째 분의 생년월일` : '생년월일을 눌러 주세요'}
        sub={`사주를 풀어 휴대폰으로 보내 드려요 · 안 보려면 [건너뛰기]${people > 1 ? ` · ${at + 1} / ${people}` : ''}`}
        goLabel={at + 1 < people ? '다음 분' : '이걸로 볼게요'}
      />
    )
  } else if (view === 'saju') {
    body = <Birth busy={Boolean(sending)} onBack={() => setView('home')} onDone={(birth) => { if (birth) reserve({ program: 'saju', birth }) }} />
  } else if (view === 'face') {
    body = <Topic busy={Boolean(sending)} onBack={() => setView('home')} onPick={(topic) => reserve({ program: 'face', topic })} />
  } else {
    body = (
      <>
        <header className="jt-head">
          <FlapBoard rows={tall ? ['JIMFFLEX', 'AI PHOTOBOOTH'] : ['JIMFFLEX AI PHOTOBOOTH']} tile={tall ? 118 : 92} spin={5} red={tall ? TITLE_GOLD_TALL : TITLE_GOLD} label="JIMFFLEX AI PHOTOBOOTH" />
          <p className="rf-latin">Jecheon International Music &amp; Film Festival</p>
          <h1>{merged ? '몇 명이 찍을까요?' : '무엇을 해 볼까요?'}</h1>
          <p data-refused={refused || undefined}>{refused ? '지금은 그 프로그램을 할 수 없어요 · 다시 골라 주세요' : merged ? '레드카펫 사진 + 얼굴로 보는 관상 · 생년월일로 보는 사주' : '하나를 고르고 무대로 올라가세요'}</p>
        </header>
        {merged ? (
          <ul className="jt-cards" data-count={2}>
            {([['solo', '혼자 찍을래요', '1명'], ['group', '여러 명이 찍을래요', '2~4명']] as const).map(([id, name, note]) => (
              <li key={id}>
                <button type="button" onClick={() => { if (id === 'solo') startPeople(1); else { sfx('tap'); setView('count') } }} disabled={Boolean(sending)} data-program="photo">
                  <span className="jt-thumb">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={PEOPLE_THUMBS[id]} alt="" draggable={false} />
                  </span>
                  <b>{name}</b>
                  <small>{note}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
        <ul className="jt-cards" data-count={programs.length}>
          {programs.map((p) => (
            <li key={p}>
              <button type="button" onClick={() => pick(p)} disabled={Boolean(sending)} data-program={p}>
                <span className="jt-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={THUMBS[p]} alt="" draggable={false} />
                </span>
                <b>{PROGRAM_INFO[p].name}</b>
                <span className="jt-desc">{PROGRAM_INFO[p].desc}</span>
                <small>{PROGRAM_INFO[p].note}</small>
              </button>
            </li>
          ))}
        </ul>
        )}
        <footer className="jt-foot">
          {/* 보관 · 동의 안내 글은 없앰(2026-12-21 사용자 「이런 안내 싹 없애」) */}
          <HostMark />
        </footer>
      </>
    )
  }

  return (
    <div className="jc jt" data-tall={tall || undefined} onPointerDownCapture={() => setTouched((n) => n + 1)} onContextMenu={(e) => e.preventDefault()}>
      <div className="jt-stage" style={{ '--jc-scale': scale } as CSSProperties}>
        <RedFilm bursts={view === 'home' && !next ? (tall ? TALL_BURSTS : WIDE_BURSTS) : []} />
        {body}
      </div>
      {/* 오른쪽 위 모서리 2초 + 운영자 번호 — 운영자 화면(F2 와 같은 것). 앱이면 연 동안 그 화면이 이 터치 모니터로 온다(2026-12-18 사용자) */}
      <StaffHold onOpen={() => linkRef.current?.send({ t: 'command', name: 'operator' })} />
      {/* 오른쪽 아래 모서리 2초 + 운영자 번호 — 앱 관리(버전 · 업데이트 · 다시 시작, 2026-12-18 사용자) */}
      <JimffAppAdmin pin={() => readJimffSettings().operatorPin} label="포토부스 · 터치 화면" settings={(close) => <JimffSettingsPopup onClose={close} />} />
    </div>
  )
}

function Message({ board, title, sub }: { board: string[]; title: string; sub: string }) {
  return (
    <section className="jt-center">
      <FlapBoard rows={board} tile={260} red={[]} />
      <h1>{title}</h1>
      <p>{sub}</p>
    </section>
  )
}

/** 앞 팀이 무대에 있다 — 크게 「대기 중」. 기다리는 동안 미리 골라 둘 수 있다(예약은 한 팀만) */
function Waiting({ shooting }: { shooting: boolean }) {
  return (
    <section className="jt-center jt-waiting" aria-live="polite">
      <FlapBoard rows={['WAIT']} tile={260} red={[]} label="대기 중" />
      <h1>{shooting ? '앞 팀이 촬영 중이에요' : '앞 팀이 무대에 있어요'}</h1>
      <p>터치스크린 앞에서 잠시만 기다려 주세요 · 끝나면 바로 고를 수 있어요</p>
    </section>
  )
}

/** 골랐다 — 무대로 올라가라고(무대가 빈 때만 고를 수 있다 — 예약 없음, 2026-12-21).
 *  리모컨 카드 · 받는 곳 · 동의 · 다음 손님 안내 · 다시 고르기는 뺐다(2026-12-21 사용자 「여기 화면에 보이는 기능은 싹 다 필요 없을 것 같아」) — 동의 안내는 첫 화면 아래로 */
function Ready({ program, side }: { program: JimffProgram; side: JimffStageSide }) {
  const info = PROGRAM_INFO[program]
  return (
    <section className="jt-center jt-ready" aria-live="polite" data-open>
      <FlapBoard rows={[info.flap, ' GO ']} tile={120} red={[4, 5, 6, 7]} label={info.name} />
      {/* 화면을 가로지르는 화살표 띠 — 무대 쪽으로 흐르고 끝에 「무대」 문(2026-12-18 사용자 「동선 유도」 · 밤 「화살표 어딨어?」 → 크게) */}
      <StageRunway side={side}><h1>무대로 올라가세요</h1></StageRunway>
    </section>
  )
}

function Step({ title, sub, onBack, children }: { title: string; sub: string; onBack: () => void; children: ReactNode }) {
  return (
    <section className="jt-step">
      <header>
        <button type="button" className="jt-btn jt-back" onClick={onBack}>← 처음으로</button>
        <div><h1>{title}</h1><p>{sub}</p></div>
      </header>
      {children}
    </section>
  )
}

function Topic({ busy, onBack, onPick }: { busy: boolean; onBack: () => void; onPick: (id: PalaceId) => void }) {
  return (
    <Step title="무엇이 가장 궁금하세요?" sub="얼굴에서 그 자리를 먼저 봐 드려요" onBack={onBack}>
      <ul className="jt-topics">
        {PALACES.map((p) => (
          <li key={p.id}><button type="button" disabled={busy} onClick={() => onPick(p.id)}><b>{p.label}</b><span>{p.ko} <i>{p.hanja}</i></span></button></li>
        ))}
      </ul>
    </Step>
  )
}

/** 여러 명 — 2~4명(2026-12-20 사용자 「1-4명의 버튼 중 고르고」 · 「여러 명」을 고른 뒤라 1명은 뺌, 5차 점검 G-16) */
function Count({ busy, onBack, onPick }: { busy: boolean; onBack: () => void; onPick: (n: number) => void }) {
  return (
    <Step title="몇 명이 함께 찍으세요?" sub="한 분 한 분 사주 · 관상을 모두 풀어 드려요" onBack={onBack}>
      <ul className="jt-topics jt-count">
        {(['둘이', '셋이', '넷이'] as const).map((word, i) => (
          <li key={word}><button type="button" disabled={busy} onClick={() => onPick(i + 2)}><b>{i + 2}명</b><span>{word} 찍어요</span></button></li>
        ))}
      </ul>
    </Step>
  )
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const

/** 생년월일 여덟 자리 + 양력 · 음력(윤달) + 태어난 시간(모르면 그대로) */
function Birth({ busy, onBack, onDone, onSkip, title = '생년월일을 눌러 주세요', sub = '예) 1990년 3월 5일 → 19900305', goLabel = '이걸로 볼게요' }: { busy: boolean; onBack: () => void; onDone: (birth: FgBirth) => void; onSkip?: () => void; title?: string; sub?: string; goLabel?: string }) {
  const [digits, setDigits] = useState('')
  const [calendar, setCalendar] = useState<'solar' | 'lunar'>('solar')
  const [leap, setLeap] = useState(false)
  const [hour, setHour] = useState<number | null>(null)
  const [hourOpen, setHourOpen] = useState(false)
  const full = digits.length === 8

  const checked = useMemo<{ birth: FgBirth; animal: string } | { error: string } | null>(() => {
    if (digits.length !== 8) return null
    const birth: FgBirth = { year: Number(digits.slice(0, 4)), month: Number(digits.slice(4, 6)), day: Number(digits.slice(6)), calendar, isLeapMonth: calendar === 'lunar' && leap, hourIndex: hour }
    const now = new Date()
    if (birth.year < 1930) return { error: birth.year >= 1900 ? '1930년 생부터 볼 수 있어요' : '태어난 해를 다시 확인해 주세요' }
    if (new Date(birth.year, birth.month - 1, birth.day) > now) return { error: '아직 오지 않은 날이에요. 다시 확인해 주세요' }
    try { return { birth, animal: sajuViewOf(birth).zodiac } } catch { return { error: calendar === 'lunar' && leap ? '그 해에는 그 윤달이 없어요' : '없는 날짜예요. 다시 확인해 주세요' } }
  }, [digits, calendar, leap, hour])
  const error = checked && 'error' in checked ? checked.error : null

  const press = (key: (typeof KEYS)[number]) => setDigits((d) => (key === 'clear' ? '' : key === 'back' ? d.slice(0, -1) : (d + key).slice(0, 8)))
  const part = (from: number, to: number, unit: string) => {
    const typed = digits.slice(from, to)
    return <span data-active={(!full && digits.length >= from && digits.length < to) || undefined}><b>{typed}<i>{'0'.repeat(to - from - typed.length)}</i></b><small>{unit}</small></span>
  }

  return (
    <Step title={title} sub={sub} onBack={onBack}>
      <div className="jt-birth">
        <div className="jt-birth-left">
          <p className="jt-birth-date" aria-live="polite">{part(0, 4, '년')}{part(4, 6, '월')}{part(6, 8, '일')}</p>
          <p className="jt-birth-note" data-error={error ? '' : undefined}>{error ?? (checked && 'animal' in checked ? `${checked.animal}띠 · 맞으면 아래를 눌러 주세요` : ' ')}</p>
          <div className="jt-toggle">
            {(['solar', 'lunar'] as const).map((c) => <button key={c} type="button" data-on={calendar === c || undefined} onClick={() => setCalendar(c)}>{c === 'solar' ? '양력' : '음력'}</button>)}
            {calendar === 'lunar' && <button type="button" data-on={leap || undefined} onClick={() => setLeap((v) => !v)}>윤달</button>}
          </div>
          <button type="button" className="jt-hour" onClick={() => setHourOpen(true)}><span>태어난 시간</span><b>{hour === null ? '모름' : `${FG_HOURS[hour].label} ${FG_HOURS[hour].range}`}</b></button>
          <div className="jt-birth-acts">
            <button type="button" className="jt-btn jt-btn--red jt-go" disabled={busy || !checked || 'error' in checked} onClick={() => { if (checked && 'birth' in checked) { sfx('tap'); onDone(checked.birth) } }}>{goLabel}</button>
            {onSkip && <button type="button" className="jt-btn jt-skip" disabled={busy} onClick={() => { sfx('tap'); onSkip() }}>건너뛰기</button>}
          </div>
        </div>
        <div className="jt-keys">
          {KEYS.map((k) => <button key={k} type="button" data-key={k} onClick={() => press(k)} aria-label={k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k}>{k === 'back' ? '←' : k === 'clear' ? '지움' : k}</button>)}
        </div>
      </div>
      {hourOpen && (
        <div className="jt-sheet" onClick={() => setHourOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="태어난 시간">
            <h2>태어난 시간</h2>
            <ul>
              {FG_HOURS.map((h, i) => <li key={h.label}><button type="button" data-on={hour === i || undefined} onClick={() => { setHour(i); setHourOpen(false) }}><b>{h.range}</b><span>{h.label}</span></button></li>)}
            </ul>
            <button type="button" className="jt-btn" onClick={() => { setHour(null); setHourOpen(false) }}>잘 몰라요</button>
          </div>
        </div>
      )}
    </Step>
  )
}

/** 오른쪽 위 모서리 2초 → 운영자 번호 네 자리 → 운영자 화면. 손가락이 모서리를 벗어나면 멈춘다(예전엔 띠 밖으로 미끄러져도 열렸다) */
function StaffHold({ onOpen }: { onOpen: () => void }) {
  const timer = useRef<number | undefined>(undefined)
  const [pin, setPin] = useState(false)
  const [hold, setHold] = useState<{ x: number; y: number; n: number } | null>(null)
  const holdNo = useRef(0)
  const stop = () => { window.clearTimeout(timer.current); setHold(null) }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <>
      <button
        type="button" className="jt-hold" aria-label="운영자 화면(오른쪽 위 모서리 2초 누르기)" tabIndex={-1}
        onPointerDown={(e) => {
          stop()
          setHold({ x: e.clientX, y: e.clientY, n: ++holdNo.current })
          timer.current = window.setTimeout(() => { setHold(null); setPin(true) }, STAFF_HOLD_MS)
        }}
        onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
        onContextMenu={(e) => e.preventDefault()}
      />
      {hold && !pin && <HoldRing key={hold.n} x={hold.x} y={hold.y} ms={STAFF_HOLD_MS} />}
      {pin && <PinPad onClose={() => setPin(false)} onOk={() => { setPin(false); onOpen() }} />}
    </>
  )
}

function PinPad({ onClose, onOk }: { onClose: () => void; onOk: () => void }) {
  const [digits, setDigits] = useState('')
  const [wrong, setWrong] = useState(0)
  const [touched, setTouched] = useState(0)
  useEffect(() => {
    const t = window.setTimeout(onClose, PIN_IDLE_MS)
    return () => window.clearTimeout(t)
  }, [touched, onClose])
  const [lockLeft, lockRefresh] = usePinLock()
  const press = (key: (typeof KEYS)[number]) => {
    setTouched((n) => n + 1)
    if (pinLockLeft()) return
    if (key === 'clear') return setDigits('')
    if (key === 'back') return setDigits((d) => d.slice(0, -1))
    const next = (digits + key).slice(0, 4)
    setDigits(next)
    if (next.length < 4) return
    if (next === readJimffSettings().operatorPin) { pinRight(); onOk(); return }
    // 세 번 틀리면 1분 막는다(5차 점검 O-2 — 예전엔 창만 닫혀 바로 다시 넣을 수 있었다)
    if (pinWrong()) lockRefresh()
    setWrong((n) => n + 1)
    window.setTimeout(() => setDigits(''), 350)
  }
  return (
    <div className="jt-pin" role="dialog" aria-label="운영자 번호" onClick={onClose}>
      <div className="jt-pin-box" onClick={(e) => e.stopPropagation()} data-wrong={wrong || undefined}>
        <h2>운영자 번호</h2>
        <p className="jt-pin-dots" aria-live="polite">{[0, 1, 2, 3].map((i) => <i key={i} data-on={i < digits.length || undefined} />)}</p>
        <p className="jt-pin-note">{lockLeft ? `여러 번 틀려 막았어요 · ${Math.ceil(lockLeft / 1000)}초 뒤 다시` : wrong ? '번호가 달라요' : '직원만 눌러 주세요'}</p>
        <div className="jt-keys jt-pin-keys">
          {KEYS.map((k) => <button key={k} type="button" data-key={k} onClick={() => press(k)} aria-label={k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k}>{k === 'back' ? '←' : k === 'clear' ? '지움' : k}</button>)}
        </div>
        <button type="button" className="jt-btn" onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}

