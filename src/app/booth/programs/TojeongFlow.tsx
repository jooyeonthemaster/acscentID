'use client'
/* eslint-disable @next/next/no-img-element -- 찍은 사진 · 합성한 data: 원판 · 선택지 그림(최적화할 원격 그림이 아니다) */

// 주거복지 AI 토정비결(주거복지대전 로봇 부스, kind 'tojeong') — HOME FIT!(PolicyFlow)과 같은 뼈대, 겉은 「2027 정미년 우리 집 토정비결」.
//   질문 5개(띠 · 나이대 · 함께 사는 사람 · 주거 고민 · 살고 싶은 명당, 한 화면에 하나 · 오른쪽 아래 「다음」) → 촬영(PhotoFlow CaptureStep, 「동의하고 촬영」)
//   → 생성(「이 사진으로」를 누르면 명당 우리 집 합성 사진 /api/photobooth/tojeong-scene + 집 운 풀이 · 새해 덕담 /api/photobooth/housing-tojeong 10초 상한)
//   → 결과(괘사 · 집 운 · 띠 칸 · 디자인 2종) → 저장(SaveStep — 다른 포토부스처럼 고른 인화 원판을 폰 저장 QR 로 · 4×6 인화).
// 2026-12-07(최종 견적 16판) 사용자 결정: 주거복지 정책 이야기는 전부 뺐다 — 정책 고르기 · 정책 목록 · 폰 정책 안내(hp=) · 인화물 QR 없음.
// 합성 사진을 못 받으면 찍은 사진으로 — 손님을 막지 않는다. 답은 결과를 만드는 데만 쓰고 저장하지 않는다.

import { AlertTriangle, ArrowLeft, Armchair, Briefcase, Building2, Camera, Check, Hammer, KeyRound, RefreshCw, RotateCcw, ShieldCheck, Sprout, Wallet, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  SITES, TOJEONG_QUESTIONS, localTojeongText, luckyOf, verseOf, ZODIACS, zodiacArt,
  type TojeongAnswers, type TojeongKey, type TojeongText,
} from '@/lib/booth/programs/housing-tojeong'
import { PHOTO_PLANS } from '@/lib/kiosk/expansion/photo'
import { readPhoto } from '@/app/kiosk/experience/expansion/read-photo'
import { preloadVision } from '@/app/kiosk/experience/kx-vision'
import { toRequestJpeg, type FlowCtx } from './flow'
import { CaptureStep, SaveStep } from './PhotoFlow'
import { loadTojeongPrintAssets, renderTojeongPrint } from './tojeong-print'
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

function requestScene(ctx: FlowCtx, answers: TojeongAnswers, shot: Shot, reading: Promise<Read>): Promise<string | null> {
  const late = new Promise<null>((resolve) => window.setTimeout(() => { console.warn('[tojeong-scene] 화면 대기 상한'); resolve(null) }, SCENE_WAIT_MS))
  return Promise.race([fetchScene(ctx, answers, shot, reading), late])
}
async function fetchScene(ctx: FlowCtx, answers: TojeongAnswers, shot: Shot, reading: Promise<Read>): Promise<string | null> {
  try {
    const [ticket, read] = await Promise.all([ctx.getTicket(), reading.catch(() => null)])
    const res = await fetch('/api/photobooth/tojeong-scene', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, answers, photo: toRequestJpeg(shot, 1024), people: read?.people }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || typeof data.image !== 'string') { console.warn('[tojeong-scene]', res.status, data.error); return null }
    return data.image as string
  } catch (error) {
    console.warn('[tojeong-scene]', error instanceof Error ? error.message : error)
    return null
  }
}

interface Made {
  prints: [string, string]
  text: TojeongText
  engine: 'ai' | 'local'
  composed: boolean
}

export function TojeongFlow({ ctx }: { ctx: FlowCtx }) {
  const { program } = ctx
  const [step, setStep] = useState<Step>('ask')
  const [q, setQ] = useState(0)
  const [answers, setAnswers] = useState<Partial<TojeongAnswers>>({})
  const [shots, setShots] = useState<(Shot | null)[]>([null])
  const [shotUrls, setShotUrls] = useState<(string | null)[]>([null])
  const [reading, setReading] = useState<Promise<Read> | null>(null)
  const [scene, setScene] = useState<Promise<string | null> | null>(null)
  const [made, setMade] = useState<Made | null>(null)
  const [design, setDesign] = useState<0 | 1>(0)

  // 사진 읽는 도구 · 글꼴 · 명당 그림을 미리 받아 둔다(첫 손님도 기다리지 않게)
  useEffect(() => {
    const stop = preloadVision('faces')
    void loadTojeongPrintAssets()
    for (const src of [...TOJEONG_QUESTIONS.flatMap((x) => x.choices).map((c) => c.image), ...Object.keys(ZODIACS).map((z) => zodiacArt(z as keyof typeof ZODIACS))]) if (src) { const img = new Image(); img.src = src }
    return stop
  }, [])

  const { setStep: showStep, setDirty } = ctx
  useEffect(() => { showStep(step === 'ask' ? 1 : step === 'capture' ? 2 : 3) }, [step, showStep])
  useEffect(() => { setDirty(step === 'ask' ? Object.keys(answers).length > 0 : step === 'capture' ? true : step !== 'save') }, [step, answers, setDirty])

  const complete = (a: Partial<TojeongAnswers>): a is TojeongAnswers => TOJEONG_QUESTIONS.every((x) => typeof a[x.key] === 'string')
  const choose = (key: TojeongKey, id: string) => setAnswers((a) => ({ ...a, [key]: id }))
  const forward = () => {
    if (q < TOJEONG_QUESTIONS.length - 1) setQ(q + 1)
    else if (complete(answers)) setStep('capture')
  }
  const setShot = (i: number, shot: Shot | null) => {
    setShots((list) => list.map((s, j) => (j === i ? shot : s)))
    const url = shot ? shotUrl(shot) : null
    setShotUrls((list) => list.map((s, j) => (j === i ? url : s)))
    setReading(url ? readShot(url) : null)
    setScene(null)
  }
  /** 「이 사진으로」 — 이때 합성 사진을 만들기 시작한다(다시 찍을 때마다 보내지 않는다) */
  const confirmShot = () => {
    const shot = shots[0]
    if (shot && complete(answers)) setScene(requestScene(ctx, answers, shot, reading ?? readShot(shotUrls[0]!)))
    setStep('generating')
  }
  const back = () => {
    if (q === 0) ctx.requestHome()
    else setQ(q - 1)
  }

  return (
    <>
      {step === 'ask' && <AskStep index={q} answers={answers} onChoose={choose} onBack={back} onNext={forward} />}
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
      {step === 'result' && made && complete(answers) && (
        <Split className="pg-result hp-result tj-result" visual={<div className="pg-print-preview"><img src={made.prints[design]} alt="인화될 우리 집 토정비결" width={600} height={900} /></div>}>
          <PanelHead title={program.result.title} />
          <section className="tj-verse" aria-label="올해 우리 집 괘">
            <p className="tj-verse-hanja" lang="zh-Hant">{verseOf(answers).hanja}</p>
            <p className="tj-verse-reading">{verseOf(answers).reading.replace(' ', ' · ')}</p>
          </section>
          <section className="hp-advice" aria-label="올해 우리 집 운">
            <small>{made.engine === 'ai' ? 'AI가 푼 올해 우리 집 운' : '미리 써 둔 올해 우리 집 운'}</small>
            <p>{made.text.fortune}</p>
          </section>
          <section className="tj-zodiac" aria-label="올해 나의 띠">
            <img src={zodiacArt(answers.zodiac)} alt="" width={84} height={84} />
            <div>
              <small>올해 나의 띠</small>
              <strong><b lang="zh-Hant">{ZODIACS[answers.zodiac].hanja}</b>{ZODIACS[answers.zodiac].label}</strong>
              <p>{ZODIACS[answers.zodiac].line}</p>
            </div>
          </section>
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
            <button type="button" className="pg-btn pg-btn--line" onClick={ctx.requestHome}><Camera size={20} />처음부터</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}>저장하고 인쇄하기<span aria-hidden="true">→</span></button>
          </div>
        </Split>
      )}
      {/* 저장 — 다른 포토부스처럼 고른 인화 원판을 올려 폰 저장 QR(정책 안내 없음) */}
      {step === 'save' && made && <SaveStep ctx={ctx} image={made.prints[design]} />}
    </>
  )
}

// ───────────────────────── 질문(한 화면에 하나) ─────────────────────────

function AskStep({ index, answers, onChoose, onBack, onNext }: {
  index: number
  answers: Partial<TojeongAnswers>
  onChoose: (key: TojeongKey, id: string) => void
  onBack: () => void
  onNext: () => void
}) {
  const question = TOJEONG_QUESTIONS[index]
  const picked = answers[question.key]
  return (
    <Split
      className="hp-ask tj-ask"
      visual={
        <div className="hp-choices" data-count={question.choices.length} data-key={question.key} role="radiogroup" aria-label={question.title.replace('\n', ' ')}>
          {question.choices.map((c) => {
            const Icon = c.icon ? ICONS[c.icon] : null
            const on = picked === c.id
            return (
              <button key={c.id} type="button" role="radio" aria-checked={on} className={`hp-choice${c.image ? ' hp-choice--art' : ''}${c.glyph ? ' tj-choice--glyph' : ''}`} onClick={() => onChoose(question.key, c.id)}>
                {c.glyph ? <span className="tj-glyph" lang="zh-Hant" aria-hidden="true">{c.glyph}</span>
                  : c.image ? <img src={c.image} alt="" aria-hidden="true" />
                  : Icon ? <span className="hp-choice-icon" aria-hidden="true"><Icon size={56} strokeWidth={1.8} /></span> : null}
                <span className="hp-choice-label">{c.label}{c.sub && <small>{c.sub}</small>}</span>
                {on && <span className="hp-choice-check" aria-hidden="true"><Check size={22} strokeWidth={3} /></span>}
              </button>
            )
          })}
        </div>
      }
    >
      <PanelHead title={question.title} sub={question.sub} />
      <div className="hp-progress-row">
        <ol className="hp-progress" aria-hidden="true">
          {TOJEONG_QUESTIONS.map((x, i) => <li key={x.key} data-state={i < index ? 'done' : i === index ? 'active' : 'todo'} />)}
        </ol>
        <p className="hp-count"><b>{index + 1}</b><span>/ {TOJEONG_QUESTIONS.length}</span></p>
      </div>
      <div className="pg-actions">
        <button type="button" className="pg-btn pg-btn--line" onClick={onBack}><ArrowLeft size={20} />{index === 0 ? '처음으로' : '이전'}</button>
        <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" disabled={!picked} onClick={onNext}>{index === TOJEONG_QUESTIONS.length - 1 ? '촬영하러 가기' : '다음'}<span aria-hidden="true">→</span></button>
      </div>
    </Split>
  )
}

// ───────────────────────── 생성 ─────────────────────────

function Generate({ ctx, answers, shot, shotUrl, reading, scene, onDone, onBack }: {
  ctx: FlowCtx
  answers: TojeongAnswers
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
        const res = await fetch('/api/photobooth/housing-tojeong', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
          body: JSON.stringify({ ticket, answers }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || `토정비결을 만들지 못했어요 (${res.status}).`)
        const text: TojeongText = data.text?.fortune && data.text?.advice ? data.text : localTojeongText(answers)
        setStage(1)
        const [sceneUrl, read] = await Promise.all([scene, reading.catch(() => ({ focus: null }) as Read)])
        if (abort.signal.aborted) return
        setStage(2)
        const composed = Boolean(sceneUrl)
        const photoUrl = sceneUrl ?? toRequestJpeg(shot, 1600)
        const [photo, art] = await Promise.all([
          loadImage(photoUrl),
          loadImage(zodiacArt(answers.zodiac)).catch(() => null), // 띠 그림을 못 받으면 글만
          loadTojeongPrintAssets(),
        ])
        const z = ZODIACS[answers.zodiac]
        const input = {
          photo, focus: read.focus, composed, verse: verseOf(answers), site: SITES[answers.site].label,
          zodiac: { label: z.label, hanja: z.hanja }, lucky: luckyOf(answers.zodiac), fortune: text.fortune, advice: text.advice,
          art, zodiacLine: z.line,
        }
        const prints: [string, string] = [renderTojeongPrint(program, 0, input), renderTojeongPrint(program, 1, input)]
        if (!abort.signal.aborted) doneRef.current({ prints, text, engine: data.engine === 'ai' ? 'ai' : 'local', composed })
      } catch (cause) {
        if (abort.signal.aborted) return
        setError(cause instanceof Error ? cause.message : '토정비결을 만들지 못했어요.')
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
