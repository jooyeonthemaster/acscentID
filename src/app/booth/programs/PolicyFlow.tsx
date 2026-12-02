'use client'
/* eslint-disable @next/next/no-img-element -- 찍은 사진 · 합성한 data: 원판 · 선택지 그림(최적화할 원격 그림이 아니다) */

// HOME FIT! 나의 주거 처방전(주거복지대전 로봇 부스, kind 'policy') — 「2027 새해 이야기」(ReadingFlow)의 사주 흐름에서 생년월일 단계를 문항 4개로 바꾼 모양.
//   질문 4개(한 화면에 하나, 누르면 다음) → 촬영(PhotoFlow CaptureStep) → 생성 → 결과(디자인 2종) → 저장(SaveStep — QR · 4×6 인화)
// 생성 = 「이 사진으로」를 누르면 「미래의 내 집」 합성 사진을 만들기 시작(/api/photobooth/home-scene, 보통 15~30초 · 다시 찍을 때마다 보내지 않는다) + 규칙이 고른 정책 · AI 글 두 줄(/api/photobooth/housing-policy, 10초 상한)
//   → 사진을 폰 저장소에 올려 QR 주소(사진 + 정책별 공식 안내 버튼, /booth/photo/<token>?plain=1&hp=…)를 받고 → 기기 안에서 4×6 두 가지 합성(policy-print.ts).
// 합성 사진을 못 받으면 찍은 사진으로, 올리기를 못 하면 QR 대신 마이홈포털 주소로 — 손님을 막지 않는다.
// 답은 결과를 만드는 데만 쓰고 저장하지 않는다(폰 주소에는 정책 id 만 들어간다).

import { AlertTriangle, ArrowLeft, Armchair, Briefcase, Building2, Camera, Check, Hammer, KeyRound, RefreshCw, RotateCcw, ShieldCheck, Sprout, Wallet, type LucideIcon } from 'lucide-react'
import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HOME_TYPES, POLICY_QUESTIONS, findPolicy, localPolicyText, prescribe,
  type HousingPolicy, type PolicyAnswers, type PolicyText, type QuestionKey,
} from '@/lib/booth/programs/housing-policy'
import { PHOTO_PLANS } from '@/lib/kiosk/expansion/photo'
import { readPhoto } from '@/app/kiosk/experience/expansion/read-photo'
import { preloadVision } from '@/app/kiosk/experience/kx-vision'
import { toRequestJpeg, type FlowCtx } from './flow'
import { CaptureStep, SaveStep } from './PhotoFlow'
import { loadPolicyPrintAssets, renderPolicyPrint } from './policy-print'
import { makeScreenQr, savePhoto, type SavedLink } from './save'
import { Creative, PanelHead, Split, Stages, useElapsed } from './ui'
import { loadImage } from './video'

type Step = 'ask' | 'capture' | 'generating' | 'result' | 'save'
type Shot = HTMLCanvasElement | HTMLImageElement
const shotUrl = (shot: Shot) => (shot instanceof HTMLCanvasElement ? shot.toDataURL('image/jpeg', 0.88) : shot.src)

const ICONS: Record<string, LucideIcon> = { sprout: Sprout, briefcase: Briefcase, armchair: Armchair, shield: ShieldCheck, wallet: Wallet, hammer: Hammer, key: KeyRound, building: Building2 }

/** 기기에서 센 얼굴 수 · 얼굴 가운데 — 못 읽어도 흐름은 멈추지 않는다 */
interface Read { people?: number; focus: { x: number; y: number } | null }
async function readShot(url: string): Promise<Read> {
  try {
    const made = await readPhoto(url, { ...PHOTO_PLANS.face, outfit: false })
    const f = made.faces[0]
    return { people: made.faces.length || undefined, focus: f ? { x: f.x, y: f.y } : null }
  } catch { return { focus: null } }
}

/** 합성 사진을 기다리는 화면 쪽 상한 — 서버 시도(30초 + 25초)보다 조금 길게. 넘으면 찍은 사진으로 */
const SCENE_WAIT_MS = 62_000

/** 「미래의 내 집」 합성 사진 — 실패 · 시간 초과면 null(찍은 사진으로 카드를 만든다) */
function requestScene(ctx: FlowCtx, answers: PolicyAnswers, shot: Shot, reading: Promise<Read>): Promise<string | null> {
  const late = new Promise<null>((resolve) => window.setTimeout(() => { console.warn('[home-scene] 화면 대기 상한'); resolve(null) }, SCENE_WAIT_MS))
  return Promise.race([fetchScene(ctx, answers, shot, reading), late])
}
async function fetchScene(ctx: FlowCtx, answers: PolicyAnswers, shot: Shot, reading: Promise<Read>): Promise<string | null> {
  try {
    const [ticket, read] = await Promise.all([ctx.getTicket(), reading.catch(() => null)])
    const res = await fetch('/api/photobooth/home-scene', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, answers, photo: toRequestJpeg(shot, 1024), people: read?.people }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || typeof data.image !== 'string') { console.warn('[home-scene]', res.status, data.error); return null }
    return data.image as string
  } catch (error) {
    console.warn('[home-scene]', error instanceof Error ? error.message : error)
    return null
  }
}

/** 폰 결과 페이지 주소 = 사진 + 정책별 공식 안내(?hp=정책 id) — 인화물 QR 과 저장 화면 QR 이 같은 주소 */
async function savePolicyPhoto(ticket: string, jpeg: string, policies: string[]): Promise<SavedLink> {
  const saved = await savePhoto(ticket, jpeg)
  const url = `${saved.url}&hp=${policies.join(',')}`
  return { ...saved, url, qr: await makeScreenQr(url) }
}

interface Made {
  prints: [string, string]
  text: PolicyText
  engine: 'ai' | 'local'
  policies: HousingPolicy[]
  /** 합성 사진을 받았나 */
  composed: boolean
  /** 폰 저장 주소(올리지 못했으면 null — 저장 화면이 다시 올린다) */
  link: SavedLink | null
  /** 폰에 올릴 사진(합성 사진 또는 찍은 사진) */
  photo: string
}

export function PolicyFlow({ ctx }: { ctx: FlowCtx }) {
  const { program } = ctx
  const [step, setStep] = useState<Step>('ask')
  const [q, setQ] = useState(0)
  const [answers, setAnswers] = useState<Partial<PolicyAnswers>>({})
  const [shots, setShots] = useState<(Shot | null)[]>([null])
  const [shotUrls, setShotUrls] = useState<(string | null)[]>([null])
  const [reading, setReading] = useState<Promise<Read> | null>(null)
  const [scene, setScene] = useState<Promise<string | null> | null>(null)
  const [made, setMade] = useState<Made | null>(null)
  const [design, setDesign] = useState<0 | 1>(0)
  const advance = useRef<number | null>(null)
  useEffect(() => () => { if (advance.current) window.clearTimeout(advance.current) }, [])

  // 사진 읽는 도구 · 글꼴 · 그림을 미리 받아 둔다(첫 손님도 기다리지 않게)
  useEffect(() => {
    const stop = preloadVision('faces')
    void loadPolicyPrintAssets()
    for (const t of Object.values(HOME_TYPES)) { const img = new Image(); img.src = t.image }
    return stop
  }, [])

  const { setStep: showStep, setDirty } = ctx
  useEffect(() => { showStep(step === 'ask' ? 1 : step === 'capture' ? 2 : 3) }, [step, showStep])
  useEffect(() => { setDirty(step === 'ask' ? Object.keys(answers).length > 0 : step === 'capture' ? true : step !== 'save') }, [step, answers, setDirty])

  const complete = (a: Partial<PolicyAnswers>): a is PolicyAnswers => POLICY_QUESTIONS.every((x) => typeof a[x.key] === 'string')
  const choose = (key: QuestionKey, id: string) => {
    const next = { ...answers, [key]: id }
    setAnswers(next)
    // 누른 것이 보이게 잠깐(체크) 두었다가 다음 질문으로
    if (advance.current) window.clearTimeout(advance.current)
    advance.current = window.setTimeout(() => {
      advance.current = null
      if (q < POLICY_QUESTIONS.length - 1) setQ(q + 1)
      else if (complete(next)) setStep('capture')
    }, 260)
  }
  const setShot = (i: number, shot: Shot | null) => {
    setShots((list) => list.map((s, j) => (j === i ? shot : s)))
    const url = shot ? shotUrl(shot) : null
    setShotUrls((list) => list.map((s, j) => (j === i ? url : s)))
    setReading(url ? readShot(url) : null)
    setScene(null)
  }
  /** 「이 사진으로」 — 이때 합성 사진을 만들기 시작한다(다시 찍을 때마다 보내면 표의 사진 횟수 · 비용만 쓴다) */
  const confirmShot = () => {
    const shot = shots[0]
    if (shot && complete(answers)) setScene(requestScene(ctx, answers, shot, reading ?? readShot(shotUrls[0]!)))
    setStep('generating')
  }
  /** 이전 질문 · 처음으로 — 누른 뒤 다음 질문으로 넘어가려던 타이머를 먼저 지운다(빨리 누르면 앞 질문으로 다시 넘어가던 것) */
  const back = () => {
    if (advance.current) { window.clearTimeout(advance.current); advance.current = null }
    if (q === 0) ctx.requestHome()
    else setQ(q - 1)
  }

  return (
    <>
      {step === 'ask' && (
        <AskStep
          index={q} answers={answers} onChoose={choose}
          onBack={back}
        />
      )}
      {step === 'capture' && (
        <CaptureStep ctx={ctx} shots={shots} shotUrls={shotUrls} setShot={setShot} onNext={confirmShot} />
      )}
      {step === 'generating' && shots[0] && complete(answers) && (
        <Generate
          ctx={ctx} answers={answers} shot={shots[0]} shotUrl={shotUrls[0]!} reading={reading ?? readShot(shotUrls[0]!)} scene={scene ?? Promise.resolve(null)}
          onDone={(m) => { setMade(m); setDesign(0); setStep('result'); ctx.onResult() }}
          onBack={() => { setShot(0, null); setStep('capture') }}
        />
      )}
      {step === 'result' && made && (
        <Split className="pg-result hp-result" visual={<div className="pg-print-preview"><img src={made.prints[design]} alt="인화될 주거 처방전" width={600} height={900} /></div>}>
          <PanelHead title={program.result.title} />
          {/* 처방 한마디를 제목(AI가 쓴 · 미리 써 둔) 바로 아래에 그대로(2026-12-02 검토) */}
          <section className="hp-advice" aria-label="처방 한마디">
            <small>{made.engine === 'ai' ? 'AI가 쓴 처방 한마디' : '미리 써 둔 처방 한마디'}</small>
            <p>{made.text.advice}</p>
          </section>
          <div className="hp-type">
            <img src={HOME_TYPES[answers.style!].image} alt="" />
            <p><b>{HOME_TYPES[answers.style!].name}</b><span>{made.text.typeLine}</span></p>
          </div>
          <ol className="hp-policies">
            {made.policies.map((p) => <li key={p.id}><b>{p.name}</b></li>)}
          </ol>
          <div className="pg-designs" role="radiogroup" aria-label="디자인">
            {made.prints.map((src, i) => (
              <button key={i} type="button" role="radio" aria-checked={design === i} className="pg-design" onClick={() => setDesign(i as 0 | 1)}>
                <img src={src} alt="" width={120} height={180} />
                <span>{program.designs[i]}</span>
                {design === i && <i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>}
              </button>
            ))}
          </div>
          <div className="pg-actions">
            {/* 처음부터 = 다음 손님 — 표(이용권)를 새로 받는다(ctx.home). 같은 표로 이어 하면 횟수가 모자랐다 */}
            <button type="button" className="pg-btn pg-btn--line" onClick={ctx.requestHome}><Camera size={20} />처음부터</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}>저장하고 인쇄하기<span aria-hidden="true">→</span></button>
          </div>
        </Split>
      )}
      {step === 'save' && made && (
        <SavePolicy ctx={ctx} made={made} image={made.prints[design]} />
      )}
    </>
  )
}

/** 저장 — 인화물 QR 과 같은 주소(이미 올렸으면 그대로, 못 올렸으면 다시) */
function SavePolicy({ ctx, made, image }: { ctx: FlowCtx; made: Made; image: string }) {
  const link = useCallback(async () => made.link ?? savePolicyPhoto(await ctx.getTicket(), made.photo, made.policies.map((p) => p.id)), [ctx, made])
  return <SaveStep ctx={ctx} image={image} link={link} />
}

// ───────────────────────── 질문(한 화면에 하나) ─────────────────────────

function AskStep({ index, answers, onChoose, onBack }: {
  index: number
  answers: Partial<PolicyAnswers>
  onChoose: (key: QuestionKey, id: string) => void
  onBack: () => void
}) {
  const question = POLICY_QUESTIONS[index]
  const picked = answers[question.key]
  return (
    <Split
      className="hp-ask"
      visual={
        <div className="hp-choices" data-count={question.choices.length} role="radiogroup" aria-label={question.title.replace('\n', ' ')}>
          {question.choices.map((c) => {
            const Icon = c.icon ? ICONS[c.icon] : null
            const on = picked === c.id
            return (
              <button key={c.id} type="button" role="radio" aria-checked={on} className={`hp-choice${c.image ? ' hp-choice--art' : ''}`} onClick={() => onChoose(question.key, c.id)}>
                {c.image ? <img src={c.image} alt="" aria-hidden="true" /> : Icon ? <span className="hp-choice-icon" aria-hidden="true"><Icon size={56} strokeWidth={1.8} /></span> : null}
                <span className="hp-choice-label">{c.label}{c.sub && <small>{c.sub}</small>}</span>
                {on && <span className="hp-choice-check" aria-hidden="true"><Check size={22} strokeWidth={3} /></span>}
              </button>
            )
          })}
        </div>
      }
    >
      <p className="hp-count"><b>{index + 1}</b><span>/ {POLICY_QUESTIONS.length}</span></p>
      <PanelHead title={question.title} sub={question.sub} />
      <ol className="hp-progress" aria-hidden="true">
        {POLICY_QUESTIONS.map((x, i) => <li key={x.key} data-state={i < index ? 'done' : i === index ? 'active' : 'todo'} />)}
      </ol>
      <div className="pg-actions">
        <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={onBack}><ArrowLeft size={20} />{index === 0 ? '처음으로' : '이전 질문'}</button>
      </div>
    </Split>
  )
}

// ───────────────────────── 생성 ─────────────────────────

function Generate({ ctx, answers, shot, shotUrl, reading, scene, onDone, onBack }: {
  ctx: FlowCtx
  answers: PolicyAnswers
  shot: Shot
  shotUrl: string
  reading: Promise<Read>
  scene: Promise<string | null>
  onDone: (m: Made) => void
  onBack: () => void
}) {
  const { program } = ctx
  const [stage, setStage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const elapsed = useElapsed(!error)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    const abort = new AbortController()
    ctx.setBusy(true)
    setError(null); setStage(0)
    ;(async () => {
      try {
        const ticket = await ctx.getTicket()
        const res = await fetch('/api/photobooth/housing-policy', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
          body: JSON.stringify({ ticket, answers }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !Array.isArray(data.policies)) throw new Error(data.error || `주거 처방전을 만들지 못했어요 (${res.status}).`)
        // 정책은 서버 규칙이 고른 것 — 목록에 있는 것만(혹시 비면 기기 규칙으로)
        const ids = (data.policies as string[]).filter((id) => findPolicy(id))
        const policies = (ids.length >= 2 ? ids : prescribe(answers)).map((id) => findPolicy(id)!)
        const text: PolicyText = data.text?.typeLine && data.text?.advice ? data.text : localPolicyText(answers)
        setStage(1)
        const [sceneUrl, read] = await Promise.all([scene, reading.catch(() => ({ focus: null }) as Read)])
        if (abort.signal.aborted) return
        setStage(2)
        const composed = Boolean(sceneUrl)
        const photoUrl = sceneUrl ?? toRequestJpeg(shot, 1600)
        // 폰 주소(사진 + 정책 안내) → 인화물 QR. 못 올리면 QR 없이(마이홈포털 주소만) — 저장 화면이 다시 올린다
        const link = await savePolicyPhoto(ticket, photoUrl, policies.map((p) => p.id)).catch((e) => { console.warn('[home-fit] 올리기 실패', e); return null })
        const type = HOME_TYPES[answers.style]
        const [photo, art, qr] = await Promise.all([
          loadImage(photoUrl),
          loadImage(type.image).catch(() => null),
          link ? QRCode.toDataURL(link.url, { width: 600, margin: 1, errorCorrectionLevel: 'M' }).then(loadImage).catch(() => null) : null,
          loadPolicyPrintAssets(),
        ])
        const input = { photo, focus: read.focus, composed, type: { name: type.name, line: text.typeLine, art }, advice: text.advice, policies, qr }
        const prints: [string, string] = [renderPolicyPrint(program, 0, input), renderPolicyPrint(program, 1, input)]
        if (!abort.signal.aborted) doneRef.current({ prints, text, engine: data.engine === 'ai' ? 'ai' : 'local', policies, composed, link, photo: photoUrl })
      } catch (cause) {
        if (abort.signal.aborted) return
        setError(cause instanceof Error ? cause.message : '주거 처방전을 만들지 못했어요.')
      } finally {
        ctx.setBusy(false)
      }
    })()
    return () => { abort.abort(); ctx.setBusy(false) }
    // 다시 만들기(attempt)마다 새로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  if (error) {
    return (
      <Split className="pg-generating pg-generating--error" visual={<figure className="pg-photo-frame"><img src={shotUrl} alt="촬영한 사진" /></figure>}>
        <div className="pg-error-icon" aria-hidden="true"><AlertTriangle size={44} /></div>
        <PanelHead title="잠시 문제가 생겼어요" sub="촬영한 사진과 고른 답은 그대로예요" />
        <p className="pg-error-text" role="alert">{error}</p>
        <div className="pg-stack">
          <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={20} />다시 만들기</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={onBack}><RotateCcw size={20} />다시 촬영</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={ctx.home}>체험 마치기</button>
        </div>
      </Split>
    )
  }
  return (
    <Split className="pg-generating hp-generating" visual={<div className="pg-scan"><figure className="pg-photo-frame"><img src={shotUrl} alt="촬영한 사진" /></figure><i aria-hidden="true" /></div>}>
      <PanelHead title={program.generating.title} sub={program.generating.sub} />
      <div className="hp-wait" role="status" aria-live="polite">
        <p className="hp-elapsed">{elapsed}<span>초</span></p>
      </div>
      <Stages labels={program.generating.stages} active={stage} />
      <Creative text={program.creative} />
    </Split>
  )
}
