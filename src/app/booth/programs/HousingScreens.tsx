'use client'

// 주거복지대전 MOVE IN! · FAMILY! 촬영 · 인화 화면(2026-12-08 2차, 목업 「4_부스화면UI_개선안」).
//   촬영 — 카메라가 무대(1280×720) 전체를 거울처럼 채운다. 위 워드마크 · 단계 알약 3개(지금만 흰색) · 처음으로, 왼쪽 위 큰 안내(사람 수로 바뀜),
//          얼굴마다 상자와 초록 「인식됨」(촬영 화면 실시간 얼굴 — face-detect liveFaceBoxes, 새 모델 없이 같은 MediaPipe), 가운데 흰 원 셔터 · 화면 가득 3초 숫자,
//          오른쪽 아래 「최대 4명 / 지금 N명」, 왼쪽 아래 휴대폰 사진. 찍은 뒤 「이 사진으로 →」는 주거복지대전 고정 자리(x 971 · y 611 · 260×64).
//   인화 — 크림 바탕, 왼쪽 실제 인화 원판 크게 · 오른쪽 「사진이 나오고 있어요」 · 진행 막대(남은 초) · 휴대폰 QR · 처음 화면으로.
// MOVE IN!(PhotoFlow, program.id 'housing-movein' 일 때만) · FAMILY!(FamilyFlow) 두 곳만 쓴다 — 다른 프로그램 화면은 그대로.
// 겉모양은 housing-screens.css(.hzs-*), 프로그램 색은 data-program 으로(MOVE IN! #1E2D4A · FAMILY! #1C3FA8).

import { AlertTriangle, CameraOff, ImagePlus, Loader2, Printer, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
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

const WORD: Record<string, string> = { 'housing-movein': 'MOVE IN', 'housing-family': 'FAMILY' }
const COUNT_WORD = ['', '한 분', '두 분', '세 분', '네 분']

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

function TopRow({ ctx, step, dark }: { ctx: FlowCtx; step: 1 | 2 | 3; dark?: boolean }) {
  const { program } = ctx
  return (
    <header className="hzs-top" data-dark={dark ? '' : undefined}>
      <span className="hzs-word">{WORD[program.id] ?? program.wordmark}</span>
      <ol className="hzs-pills" aria-label={`${step} / 3 단계`}>
        {program.steps.map((label, i) => <li key={label} data-on={i + 1 === step ? '' : undefined}>{i + 1} {label}</li>)}
      </ol>
      <button type="button" className="hzs-home" onClick={ctx.requestHome}>처음으로</button>
    </header>
  )
}

// ───────────────────────── 촬영 ─────────────────────────

export function HousingCapture({ ctx, shot, shotUrl, setShot, onNext }: {
  ctx: FlowCtx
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
        <TopRow ctx={ctx} step={1} dark />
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

      <TopRow ctx={ctx} step={1} />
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
