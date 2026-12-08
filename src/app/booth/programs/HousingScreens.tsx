'use client'

// 주거복지대전 MOVE IN! · FAMILY! 촬영 · 인화 화면(2026-12-08 2차, 목업 「4_부스화면UI_개선안」).
//   촬영 — 카메라가 무대(1280×720) 전체를 거울처럼 채운다. 위 워드마크 · 단계 알약 3개(지금만 흰색) · 처음으로, 왼쪽 위 큰 안내(사람 수로 바뀜),
//          얼굴마다 상자와 초록 「인식됨」(촬영 화면 실시간 얼굴 — face-detect liveFaceBoxes, 새 모델 없이 같은 MediaPipe), 가운데 흰 원 셔터 · 화면 가득 3초 숫자,
//          오른쪽 아래 「최대 4명 / 지금 N명」, 왼쪽 아래 휴대폰 사진. 찍은 뒤 「이 사진으로 →」는 주거복지대전 고정 자리(x 971 · y 611 · 260×64).
//   인화 — 크림 바탕, 왼쪽 실제 인화 원판 크게 · 오른쪽 「사진이 나오고 있어요」 · 진행 막대(남은 초) · 휴대폰 QR · 처음 화면으로.
// MOVE IN!(PhotoFlow, program.id 'housing-movein' 일 때만) · FAMILY!(FamilyFlow) 두 곳만 쓴다 — 다른 프로그램 화면은 그대로.
// 겉모양은 housing-screens.css(.hzs-*), 프로그램 색은 data-program 으로(MOVE IN! #1E2D4A · FAMILY! #1C3FA8).

import { AlertTriangle, CameraOff, Check, ImagePlus, Loader2, Printer, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { countFaces, liveFaceBoxes } from '@/lib/booth/face-detect'
import { formatResultKeep, resultTokenTtlHours } from '@/lib/photobooth/result-photo'
import { useCamera } from './use-camera'
import type { FlowCtx } from './flow'
import { friendlyError, savePhoto } from './save'
import { usePrint, useSavedLink } from './SavePanel'
import { PhoneSheet } from './PhotoFlow'
import './housing-screens.css'

type Shot = HTMLCanvasElement | HTMLImageElement
type Box = { x0: number; y0: number; x1: number; y1: number }

const STAGE_W = 1280
const STAGE_H = 720
const COUNT_FROM = 3
const MAX_PEOPLE = 4
/** 얼굴 상자를 다시 찾는 간격(ms) — 한 번 찾는 데 20~40ms(640px 한 장) */
const FACE_EVERY = 400
/** 4×6 한 장이 출력구에 나오기까지(초) — 예전 안내 「1분쯤 뒤 출구에서 나와요」와 같은 값. 프린터가 끝을 알려 주지 않아 시간으로만 채운다 */
export const PRINT_SECONDS = 60

const WORD: Record<string, string> = { 'housing-movein': 'MOVE IN', 'housing-family': 'FAMILY', 'housing-tojeong': '土亭秘訣' }
const COUNT_WORD = ['', '한 분', '두 분', '세 분', '네 분']
/** 새 화면(시작부터 인화까지 모두)을 쓰는 프로그램 — ProgramApp · 각 흐름이 이걸로 고른다 */
export const HOUSING_SCREENS = new Set(['housing-movein', 'housing-family', 'housing-tojeong'])

function guide(faces: number | null): { title: string; sub: string } {
  const sub = '준비되면 가운데 버튼을 눌러 주세요 · 3초 뒤 찍혀요'
  if (faces === null) return { title: '모두 화면 안에 들어와 주세요', sub }
  if (faces === 0) return { title: '모두 화면 안에 들어와 주세요', sub: '얼굴이 보이면 초록 표시가 떠요 · 최대 4명' }
  if (faces > MAX_PEOPLE) return { title: '4명까지 가장 잘 나와요', sub: `지금 ${faces}명이 보여요 · 4명만 화면에 들어와 주세요` }
  return { title: faces === 1 ? '잘 보여요' : `${COUNT_WORD[faces]} 다 잘 보여요`, sub }
}

/** 카메라 화면 좌표(0~1) → 무대 좌표 — 화면을 덮는 크기(cover)로 그리고, 웹캠은 거울로 뒤집는다(DSLR 라이브뷰 캔버스는 이미 거울) */
function toStage(b: Box, vw: number, vh: number, mirror: boolean) {
  const s = Math.max(STAGE_W / vw, STAGE_H / vh)
  const w = vw * s, h = vh * s
  const ox = (STAGE_W - w) / 2, oy = (STAGE_H - h) / 2
  const x0 = mirror ? 1 - b.x1 : b.x0
  const x1 = mirror ? 1 - b.x0 : b.x1
  // 이마 · 턱까지 조금 넉넉하게(특징점은 눈썹 위에서 끝난다)
  const padY = (b.y1 - b.y0) * 0.18
  return { left: ox + x0 * w, top: oy + (b.y0 - padY) * h, width: (x1 - x0) * w, height: (b.y1 - b.y0 + padY * 1.3) * h }
}

/** 위 줄 — 워드마크 · 단계 알약(시작 화면은 없음) · 오른쪽 단추(흐름은 처음으로, 시작은 도움말). dark 는 카메라 · 만드는 중 위 */
function Top({ program, step, dark, right, onRight }: { program: ProgramDef; step: 0 | 1 | 2 | 3; dark?: boolean; right: string; onRight: () => void }) {
  return (
    <header className="hzs-top" data-dark={dark ? '' : undefined}>
      <span className="hzs-word" lang={program.id === 'housing-tojeong' ? 'zh-Hant' : undefined}>{WORD[program.id] ?? program.wordmark}</span>
      {step > 0 ? (
        <ol className="hzs-pills" aria-label={`${step} / 3 단계`}>
          {program.steps.map((label, i) => <li key={label} data-on={i + 1 === step ? '' : undefined}>{i + 1} {label}</li>)}
        </ol>
      ) : <span />}
      <button type="button" className="hzs-home" onClick={onRight}>{right}</button>
    </header>
  )
}
function TopRow({ ctx, step, dark }: { ctx: FlowCtx; step: 1 | 2 | 3; dark?: boolean }) {
  return <Top program={ctx.program} step={step} dark={dark} right="처음으로" onRight={ctx.requestHome} />
}

// ───────────────────────── 촬영 ─────────────────────────

export function HousingCapture({ ctx, shot, shotUrl, setShot, onNext, step = 1 }: {
  ctx: FlowCtx
  /** 위 단계 알약 — 토정비결은 질문 다음이라 2 */
  step?: 1 | 2
  shot: Shot | null
  shotUrl: string | null
  setShot: (shot: Shot | null) => void
  onNext: () => void
}) {
  const done = Boolean(shot)
  const camera = useCamera({ enabled: !done })
  const [count, setCount] = useState<number | null>(null)
  const [flash, setFlash] = useState(false)
  const [faces, setFaces] = useState<Box[] | null>(null)
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null)
  const [phone, setPhone] = useState(false)
  const [warning, setWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const { setBusy } = ctx
  useEffect(() => { setBusy(count !== null) }, [count, setBusy])

  // 실시간 얼굴 상자 — 카메라가 켜져 있고 아직 안 찍었을 때만
  const dslr = camera.source === 'dslr'
  useEffect(() => {
    if (done || camera.state !== 'ready') return
    let alive = true
    let timer = 0
    const tick = async () => {
      const src = dslr ? camera.liveRef.current : camera.videoRef.current
      const boxes = src ? await liveFaceBoxes(src) : null
      if (!alive) return
      if (src) {
        const w = src instanceof HTMLVideoElement ? src.videoWidth : src.width
        const h = src instanceof HTMLVideoElement ? src.videoHeight : src.height
        if (w && h) setFrame((f) => (f && f.w === w && f.h === h ? f : { w, h }))
      }
      setFaces(boxes)
      timer = window.setTimeout(() => void tick(), FACE_EVERY)
    }
    void tick()
    return () => { alive = false; window.clearTimeout(timer) }
  }, [done, camera.state, dslr, camera.liveRef, camera.videoRef])

  const shoot = useCallback(() => {
    if (count !== null || camera.state !== 'ready' || done) return
    setError(null)
    setCount(COUNT_FROM)
    for (let i = 1; i <= COUNT_FROM; i++) {
      timers.current.push(window.setTimeout(() => setCount(COUNT_FROM - i > 0 ? COUNT_FROM - i : 0), i * 1000))
    }
    timers.current.push(window.setTimeout(async () => {
      setFlash(true)
      timers.current.push(window.setTimeout(() => setFlash(false), 260))
      try {
        const still = await camera.still()
        setShot(still)
        const n = await countFaces(still)
        setWarning(n === 0 ? '얼굴이 보이지 않아요. 모두 화면에 들어오게 다시 찍는 걸 권해요.' : n > MAX_PEOPLE ? `얼굴이 ${n}명 보여요. 4명까지 가장 잘 나와요.` : null)
      } catch (cause) {
        setError(friendlyError(cause, '촬영하지 못했어요.'))
      } finally {
        setCount(null)
      }
    }, COUNT_FROM * 1000 + 50))
  }, [count, camera, done, setShot])

  const retake = () => { setShot(null); setWarning(null); setFaces(null) }
  const seen = faces?.length ?? 0
  const text = done ? { title: '이 사진으로 할까요?', sub: '마음에 들면 「이 사진으로」, 아니면 다시 찍을 수 있어요' } : guide(faces ? faces.length : null)
  const phoneSheet = phone && (
    <PhoneSheet ctx={ctx} need={1} onClose={() => setPhone(false)} onPhotos={(pics) => { if (pics[0]) setShot(pics[0]); setPhone(false) }} />
  )

  if (camera.state === 'error' && !done) {
    return (
      <div className="hzs-cap hzs-cap--off">
        <TopRow ctx={ctx} step={step} dark />
        <div className="hzs-off">
          <CameraOff size={88} aria-hidden="true" />
          <h2>카메라가 연결되지 않았어요</h2>
          <p>{camera.error ?? '연결을 확인한 뒤 다시 시도해 주세요'}</p>
          <div className="hzs-off-row">
            <button type="button" className="hzs-btn hzs-btn--solid" onClick={camera.retry}><RefreshCw size={22} />다시 연결하기</button>
            <button type="button" className="hzs-btn" onClick={() => setPhone(true)}><ImagePlus size={22} />휴대폰 사진으로 하기</button>
          </div>
          <p className="hzs-off-note">계속 안 되면 부스 운영 스태프에게 말씀해 주세요.</p>
        </div>
        {phoneSheet}
      </div>
    )
  }

  return (
    <div className="hzs-cap" data-done={done ? '' : undefined}>
      {!done && (
        <>
          <video ref={camera.videoRef} muted playsInline autoPlay className="hzs-cam hzs-cam--mirror" hidden={dslr} />
          <canvas ref={camera.liveRef} className="hzs-cam" hidden={!dslr} />
        </>
      )}
      {/* 찍은 사진은 이미 거울 방향(use-camera still) — 휴대폰 사진은 그대로 */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {done && shotUrl && <img className="hzs-cam" src={shotUrl} alt="찍은 사진" />}
      <div className="hzs-shade" aria-hidden="true" />

      {!done && frame && faces?.map((b, i) => {
        const r = toStage(b, frame.w, frame.h, !dslr)
        return (
          <div key={i} className="hzs-face" style={{ left: r.left, top: r.top, width: r.width, height: r.height }} aria-hidden="true">
            <span>인식됨</span>
          </div>
        )
      })}

      <TopRow ctx={ctx} step={step} />
      <div className="hzs-guide">
        <h2 aria-live="polite">{text.title}</h2>
        <p>{text.sub}</p>
        {warning && <p className="hzs-warn" role="alert"><AlertTriangle size={22} aria-hidden="true" />{warning}</p>}
        {error && <p className="hzs-warn" role="alert"><AlertTriangle size={22} aria-hidden="true" />{error}</p>}
      </div>
      {camera.state === 'starting' && !done && <p className="hzs-starting"><Loader2 className="pg-spin" size={30} aria-hidden="true" />카메라를 켜는 중…</p>}

      {!done ? (
        <>
          <button type="button" className="hzs-btn hzs-phone" onClick={() => setPhone(true)} disabled={count !== null}><ImagePlus size={22} />휴대폰 사진으로 하기</button>
          <button type="button" className="hzs-shutter" onClick={shoot} disabled={count !== null || camera.state !== 'ready'} aria-label="찍기">
            <span>{count !== null ? (count || '찰칵') : '찍기'}</span>
          </button>
          <p className="hzs-count-people" aria-live="polite"><small>최대 4명</small><b>{faces === null ? '—' : `${seen}명`}</b></p>
        </>
      ) : (
        <>
          <button type="button" className="hzs-btn hzs-retake" onClick={retake}><RotateCcw size={22} />다시 찍기</button>
          <button type="button" className="hzs-btn hzs-btn--solid hzs-next" onClick={onNext}>이 사진으로<span aria-hidden="true">→</span></button>
        </>
      )}
      {count !== null && count > 0 && <b className="hzs-count" aria-live="assertive">{count}</b>}
      {flash && <div className="hzs-flash" aria-hidden="true" />}
      {phoneSheet}
    </div>
  )
}

// ───────────────────────── 인화 ─────────────────────────

export function HousingSave({ ctx, image }: { ctx: FlowCtx; image: string }) {
  const make = useCallback(async () => savePhoto(await ctx.getTicket(), image), [ctx, image])
  const saved = useSavedLink(make, true)
  const { markShot, setDirty } = ctx
  const printer = usePrint(image, () => markShot({ printed: true }))
  useEffect(() => { if (saved.link) { markShot({ downloaded: true }); setDirty(false) } }, [saved.link, markShot, setDirty])

  // 부스(프린터 연결)는 들어오자마자 한 번 인쇄 — 브라우저(데모)는 인쇄 창을 저절로 열지 않고 단추로
  const printed = useRef(false)
  useEffect(() => {
    if (printed.current || printer.browser) return
    printed.current = true
    void printer.print()
    // 화면에 들어올 때 한 번만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 진행 막대 — 인쇄를 보낸 때부터 PRINT_SECONDS 를 채운다(프린터가 끝을 알려 주지 않는다)
  const [startAt, setStartAt] = useState<number | null>(null)
  useEffect(() => { if (printer.state === 'sending' || printer.state === 'sent') setStartAt((t) => t ?? Date.now()) }, [printer.state])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (startAt === null) return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [startAt])
  const elapsed = startAt === null ? 0 : Math.max(0, (now - startAt) / 1000)
  const left = Math.max(0, Math.ceil(PRINT_SECONDS - elapsed))
  const ratio = startAt === null ? 0 : Math.min(1, elapsed / PRINT_SECONDS)
  const failed = printer.state === 'failed'
  const idle = printer.state === 'idle'
  const finished = !failed && startAt !== null && left === 0

  const title = failed ? '인화가 멈췄어요' : idle ? '사진이 준비됐어요' : finished ? '사진이 나왔어요' : '사진이 나오고 있어요'
  const sub = failed ? (printer.error ?? '프린터가 응답하지 않아요.') : idle ? '인화하기를 누르면 4×6 사진으로 나와요' : '부스 출력구에서 받아 가세요'

  return (
    <div className="hzs-save">
      <TopRow ctx={ctx} step={3} />
      <figure className="hzs-print">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="인화되는 사진" width={600} height={900} />
      </figure>
      <section className="hzs-side">
        <h2>{title}</h2>
        <p className="hzs-side-sub" role={failed ? 'alert' : undefined}>{sub}</p>
        {!idle && !failed && (
          <div className="hzs-bar" aria-label={finished ? '인화 끝' : `인화 중 · 약 ${left}초`}>
            <i style={{ width: `${Math.round(ratio * 100)}%` }} />
            <span>{finished ? '인화 끝' : '인화 중'}</span><span>{finished ? '' : `약 ${left}초`}</span>
          </div>
        )}
        {(idle || failed) && (
          <button type="button" className="hzs-btn hzs-btn--solid hzs-print-btn" onClick={() => void printer.print()} disabled={printer.state === 'sending'}>
            <Printer size={24} />{failed ? '다시 인화하기' : '인화하기'}
          </button>
        )}
        <div className="hzs-qr">
          <div className="hzs-qr-code">
            {saved.link ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={saved.link.qr} alt="휴대폰으로 받기 QR" width={176} height={176} />
            ) : saved.error ? (
              <AlertTriangle size={44} aria-hidden="true" />
            ) : (
              <Loader2 className="pg-spin" size={44} aria-hidden="true" />
            )}
          </div>
          <div className="hzs-qr-text">
            <b>휴대폰으로 받기</b>
            {saved.error ? (
              <>
                <p role="alert">{saved.error}</p>
                <button type="button" className="hzs-btn hzs-btn--small" onClick={() => void saved.retry()}><RotateCcw size={18} />다시 시도</button>
              </>
            ) : saved.link ? (
              <>
                <p>카메라로 찍으면 바로 저장돼요</p>
                <small>{formatResultKeep(resultTokenTtlHours(saved.link.token))} 동안 받을 수 있어요</small>
              </>
            ) : <p>QR을 만드는 중이에요…</p>}
          </div>
        </div>
        <button type="button" className="hzs-btn hzs-again" onClick={ctx.requestHome}>처음 화면으로</button>
      </section>
      <div className="pg-print-area" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="" />
      </div>
    </div>
  )
}

// ───────────────────────── 시작 ─────────────────────────
// 2026-12-08 3차(사용자: 「이 촬영 · 인화 화면 UI 가 마음에 든다 — 다른 단계도 모두 여기에 맞춰」, 목업 design-review/housing-screens-v4-20261208).
//   왼쪽 인화물 견본 두 장(살짝 기울임) · 오른쪽 머리말 · 제목 · 한 줄 · 세 단계 · 알약 · 앞으로 버튼(고정 자리). 위 줄 오른쪽은 도움말.

const startArt = (name: string) => `/assets/booth-programs/housing/booth-housing-start-${name}.webp`
const START: Record<string, { eyebrow: string; sub: string; chips: string[]; prints: [string, string]; small?: boolean }> = {
  'housing-movein': { eyebrow: '포토부스 1 · 입주 기념사진', sub: '혼자도, 가족 · 친구와 함께도 — 찍은 얼굴 그대로 새 집에 입주해요', chips: ['약 2분', '최대 4명', '4×6 인화 · QR'], prints: [startArt('movein-a'), startArt('movein-b')] },
  'housing-family': { eyebrow: '포토부스 2 · 미래가족 상상', sub: '함께 한 컷 찍으면 AI가 10년 뒤 우리 가족을 거실 사진으로 만들어요', chips: ['약 2분', '최대 4명 · 아기는 안고', '4×6 인화 · QR'], prints: [startArt('family-a'), startArt('family-b')] },
  'housing-tojeong': { eyebrow: '로봇 부스 · 주거복지 AI 토정비결', sub: '띠와 살고 싶은 명당을 고르고 한 컷 찍으면, 명당에 선 우리 집과 올해 괘를 4×6으로', chips: ['약 2~3분', '생년월일 묻지 않아요', '4×6 인화 · QR'], prints: [startArt('tojeong-a'), startArt('tojeong-b')], small: true },
}

export function HousingStart({ program, onStart, onHelp }: { program: ProgramDef; onStart: () => void; onHelp: () => void }) {
  const art = START[program.id]
  return (
    <div className="hzs-screen hzs-light hzs-start">
      <Top program={program} step={0} right="도움말" onRight={onHelp} />
      {art && (
        <div className="hzs-start-prints" aria-hidden="true">
          {art.prints.map((src, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <figure key={src} className="hzs-paper" data-i={i}><img src={src} alt="" /></figure>
          ))}
        </div>
      )}
      <section className="hzs-start-text" data-small={art?.small ? '' : undefined}>
        {art && <p className="hzs-eyebrow">{art.eyebrow}</p>}
        <h1>{program.headline.split('\n').map((l, i) => <span key={i}>{l}</span>)}</h1>
        <p className="hzs-start-sub">{art?.sub ?? program.lead}</p>
        <ol className="hzs-how">
          {program.steps.map((s, i) => <li key={s}><b>{i + 1}</b>{s}</li>)}
        </ol>
        {art && <ul className="hzs-chips">{art.chips.map((c) => <li key={c}>{c}</li>)}</ul>}
      </section>
      <button type="button" className="hzs-btn hzs-btn--solid hzs-next" onClick={onStart}>{program.startCta}<span aria-hidden="true">→</span></button>
    </div>
  )
}

// ───────────────────────── 고르기(토정비결 질문 · MOVE IN! 우리 집) ─────────────────────────

export interface AskItem { id: string; label: string; sub?: string; image?: string; glyph?: string; icon?: ReactNode }

/** 한 화면에 한 질문 — 위 「1 / 5」 · 제목 · 오른쪽 한 줄, 아래 칸들(look: glyph 한자 6칸 × 2 · tile 그림 3칸 · card 글 3칸, 남는 줄은 가운데) */
export function HousingAsk({ ctx, step, count, title, sub, items, look, picked, onPick, back, onBack, next, onNext }: {
  ctx: FlowCtx
  step: 1 | 2 | 3
  count?: string
  title: string
  sub?: string
  items: AskItem[]
  look: 'glyph' | 'tile' | 'card'
  picked: string | undefined
  onPick: (id: string) => void
  back: string
  onBack: () => void
  next: string
  onNext: () => void
}) {
  return (
    <div className="hzs-screen hzs-light hzs-ask">
      <TopRow ctx={ctx} step={step} />
      <header className="hzs-ask-head">
        {count && <span className="hzs-ask-count">{count}</span>}
        <h2>{title.replace(/\n/g, ' ')}</h2>
        {sub && <p>{sub}</p>}
      </header>
      <div className="hzs-grid" data-look={look} data-count={items.length} role="radiogroup" aria-label={title.replace(/\n/g, ' ')}>
        {items.map((c, i) => {
          const on = picked === c.id
          return (
            <button key={c.id} type="button" role="radio" aria-checked={on} className="hzs-choice" onClick={() => onPick(c.id)}>
              {look === 'glyph' ? (
                <><span className="hzs-glyph" lang="zh-Hant" aria-hidden="true">{c.glyph}</span><b>{c.label}</b></>
              ) : look === 'tile' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <><img src={c.image} alt="" aria-hidden="true" /><span className="hzs-choice-lab"><b>{c.label}</b>{c.sub && <small>{c.sub}</small>}</span></>
              ) : (
                <>{c.icon ? <span className="hzs-choice-icon" aria-hidden="true">{c.icon}</span> : <span className="hzs-choice-no" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>}<b>{c.label}</b>{c.sub && <small>{c.sub}</small>}</>
              )}
              {on && <span className="hzs-check" aria-hidden="true"><Check size={22} strokeWidth={3.2} /></span>}
            </button>
          )
        })}
      </div>
      <button type="button" className="hzs-btn hzs-back" onClick={onBack}>{back}</button>
      <button type="button" className="hzs-btn hzs-btn--solid hzs-next" disabled={!picked} onClick={onNext}>{next}<span aria-hidden="true">→</span></button>
    </div>
  )
}

// ───────────────────────── 만드는 중 ─────────────────────────

/** 어두운 화면 — 찍은 사진을 흐리게 깔고, 왼쪽 사진 한 장(지나가는 빛 줄) · 제목 · 진행 막대(보통 걸리는 시간으로 채움) · 단계 알약.
 *  error 면 같은 자리에 「잠시 문제가 생겼어요」 · 다시 만들기(앞으로 자리) · 다시 촬영 */
export function HousingMaking({ ctx, step = 2, bg, thumb, title, sub, stages, active, expect, notice, error, onRetry, onRetake, retakeLabel = '다시 촬영' }: {
  ctx: FlowCtx
  step?: 1 | 2 | 3
  /** 흐리게 깔 사진(찍은 사진) */
  bg: string
  /** 왼쪽 사진 — 없으면 bg */
  thumb?: string
  title: string
  sub?: string
  stages: [string, string, string]
  active: number
  /** 보통 걸리는 시간(초) — 막대 · 남은 초 어림 */
  expect: number
  notice?: string
  error?: string | null
  onRetry: () => void
  onRetake: () => void
  retakeLabel?: string
}) {
  const [started] = useState(() => Date.now())
  const [now, setNow] = useState(started)
  useEffect(() => {
    if (error) return
    const t = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(t)
  }, [error])
  const elapsed = (now - started) / 1000
  // 시간으로 채우되 끝(95%)에서 멈춘다 — 단계가 넘어가면 그 단계 몫까지는 채운다
  const ratio = Math.max(Math.min(0.95, elapsed / expect), Math.min(0.95, active / 3))
  const left = Math.ceil(expect - elapsed)
  return (
    <div className="hzs-screen hzs-dark hzs-making">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="hzs-making-bg" src={bg} alt="" aria-hidden="true" />
      <div className="hzs-making-shade" aria-hidden="true" />
      <TopRow ctx={ctx} step={step} dark />
      <figure className="hzs-paper hzs-making-thumb" data-scan={error ? undefined : ''}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={thumb ?? bg} alt="촬영한 사진" />
        {!error && <i aria-hidden="true" />}
      </figure>
      <section className="hzs-making-text" role="status" aria-live="polite">
        {error ? (
          <>
            <h2>잠시 문제가 생겼어요</h2>
            <p className="hzs-making-sub" role="alert"><AlertTriangle size={24} aria-hidden="true" />{error}</p>
            <p className="hzs-making-note">찍은 사진과 고른 답은 그대로예요</p>
          </>
        ) : (
          <>
            <h2>{title.split('\n').map((l, i) => <span key={i}>{l}</span>)}</h2>
            {sub && <p className="hzs-making-sub">{sub}</p>}
            <div className="hzs-bar hzs-bar--dark">
              <i style={{ width: `${Math.round(ratio * 100)}%` }} />
              <span>{stages[Math.min(active, 2)]}</span><span>{left > 0 ? `약 ${left}초` : '거의 다 됐어요'}</span>
            </div>
            <ol className="hzs-stages">
              {stages.map((s, i) => <li key={s} data-state={i < active ? 'done' : i === active ? 'on' : undefined}>{i < active && <Check size={18} strokeWidth={3.2} aria-hidden="true" />}{s}</li>)}
            </ol>
          </>
        )}
      </section>
      {notice && !error && <p className="hzs-making-notice">{notice}</p>}
      {error ? (
        <>
          <button type="button" className="hzs-btn hzs-back" onClick={onRetake}><RotateCcw size={22} />{retakeLabel}</button>
          <button type="button" className="hzs-btn hzs-btn--solid hzs-next" onClick={onRetry}><RefreshCw size={22} />다시 만들기</button>
        </>
      ) : (
        <button type="button" className="hzs-btn hzs-back" onClick={ctx.requestHome}>처음으로</button>
      )}
    </div>
  )
}

// ───────────────────────── 결과 ─────────────────────────

/** 크림 화면 — 왼쪽 인화 원판 크게, 오른쪽 제목 · 한 줄 · (안내) · 디자인 카드 또는 children, 아래 뒤로(테 단추) · 앞으로(고정 자리) */
export function HousingResult({ ctx, image, title, sub, note, designs, design, onDesign, back, onBack, next, onNext, children }: {
  ctx: FlowCtx
  image: string
  title: string
  sub?: string
  /** 카드 위 작은 안내(FAMILY! 상상 사진 · MOVE IN! 축하 한 줄) */
  note?: ReactNode
  designs?: { src: string; label: string }[]
  design?: number
  onDesign?: (i: number) => void
  back: string
  onBack: () => void
  next: string
  onNext: () => void
  children?: ReactNode
}) {
  return (
    <div className="hzs-screen hzs-light hzs-result">
      <TopRow ctx={ctx} step={3} />
      <figure className="hzs-print">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={image} alt="인화될 사진" width={600} height={900} />
      </figure>
      <section className="hzs-result-text">
        <h2>{title}</h2>
        {sub && <p className="hzs-side-sub">{sub}</p>}
        {note && <p className="hzs-result-note">{note}</p>}
      </section>
      {designs && designs.length > 1 && (
        <div className="hzs-designs" role="radiogroup" aria-label="디자인">
          {designs.map((d, i) => (
            <button key={i} type="button" role="radio" aria-checked={design === i} className="hzs-design" onClick={() => onDesign?.(i)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={d.src} alt="" width={150} height={225} />
              <b>{d.label}</b>
              {design === i && <span className="hzs-check" aria-hidden="true"><Check size={22} strokeWidth={3.2} /></span>}
            </button>
          ))}
        </div>
      )}
      {children}
      <button type="button" className="hzs-btn hzs-back hzs-back--side" onClick={onBack}>{back}</button>
      <button type="button" className="hzs-btn hzs-btn--solid hzs-next" onClick={onNext}>{next}<span aria-hidden="true">→</span></button>
    </div>
  )
}
