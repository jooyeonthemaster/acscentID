'use client'
/* eslint-disable @next/next/no-img-element -- 찍은 사진 · 합성한 data: 원판(최적화할 원격 그림이 아니다) */

// 주거복지대전 「미래가족 상상」(kind 'family', 운영계획(안) 2026-11-27) — 가족이 함께 한 컷 → 10년 뒤 우리 집 거실 가족사진 → 4×6 · QR.
//   촬영(HousingCapture — 화면 가득 거울 카메라 · 1~4명) → 생성 → 결과(디자인 2종) → 인화(HousingSave — 진행 막대 · QR · 4×6 인화). 촬영 · 인화 화면은 2026-12-08 2차(HousingScreens.tsx)
// 생성 = ANSAN · LATER! 의 나이 들기 엔진(/api/photobooth/timecapsule — 사람 읽기 · 사람마다 얼굴 참고 · 모두 같은 햇수만큼)에
//   program 'housing-family' · years [10] 을 보내 우리 집 거실 장면 한 장(timecapsule-prompt.ts HOME_SCENE). 못 받으면 같은 표로 한 번 더.
// 5명 이상 · 얼굴을 나눌 수 없으면 서버가 422 로 다시 찍기 이유를 준다(표를 쓰지 않는다).

import { AlertTriangle, Camera, Check, RefreshCw, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { stripRetakeCopy, type StripResponse, type StripRetake } from '@/lib/booth/programs/timecapsule-strip'
import { toRequestJpeg, type FlowCtx } from './flow'
import { HousingCapture, HousingSave } from './HousingScreens'
import { FAMILY_LATER_YEAR, FAMILY_NOW_YEAR, loadFamilyPrintAssets, renderFamilyPrint } from './family-print'
import { Modal, PanelHead, Split, Stages, useElapsed } from './ui'
import { loadImage } from './video'
import { FACE_BLEND_ON, blendAdultFaces, preloadFaceBlend } from './family-faceblend'
import { faceLandmarks } from '@/lib/booth/face-detect'

/** 얼굴 특징점 → 얼굴 상자(0~1) */
function faceBoxes(marks: { x: number; y: number }[][], img: HTMLImageElement) {
  const W = img.naturalWidth, H = img.naturalHeight
  return marks.map((f) => ({ x0: Math.min(...f.map((p) => p.x)) / W, y0: Math.min(...f.map((p) => p.y)) / H, x1: Math.max(...f.map((p) => p.x)) / W, y1: Math.max(...f.map((p) => p.y)) / H }))
}

type Step = 'capture' | 'generating' | 'result' | 'save'
type Shot = HTMLCanvasElement | HTMLImageElement
const shotUrl = (shot: Shot) => (shot instanceof HTMLCanvasElement ? shot.toDataURL('image/jpeg', 0.88) : shot.src)

interface Made { prints: [string, string]; future: string }
class Retake extends Error { constructor(public title: string, public tip?: string) { super(title) } }

export function FamilyFlow({ ctx }: { ctx: FlowCtx }) {
  const { program } = ctx
  const [step, setStep] = useState<Step>('capture')
  const [shots, setShots] = useState<(Shot | null)[]>([null])
  const [shotUrls, setShotUrls] = useState<(string | null)[]>([null])
  const [made, setMade] = useState<Made | null>(null)
  const [design, setDesign] = useState<0 | 1>(0)
  const [retake, setRetake] = useState<{ title: string; tip?: string } | null>(null)
  // 인화 글꼴 · 원본 얼굴 섞기 모델(얼굴 특징점 · SFace)을 촬영 화면에서 미리
  useEffect(() => { void loadFamilyPrintAssets(); if (FACE_BLEND_ON) preloadFaceBlend() }, [])

  const { setStep: showStep, setDirty } = ctx
  useEffect(() => { showStep(step === 'capture' ? 1 : step === 'generating' ? 2 : 3) }, [step, showStep])
  useEffect(() => { setDirty(step === 'capture' ? shots.some(Boolean) : step !== 'save') }, [step, shots, setDirty])

  const setShot = (i: number, shot: Shot | null) => {
    setShots((list) => list.map((s, j) => (j === i ? shot : s)))
    setShotUrls((list) => list.map((s, j) => (j === i ? (shot ? shotUrl(shot) : null) : s)))
  }

  return (
    <>
      {step === 'capture' && (
        <>
          <HousingCapture ctx={ctx} shot={shots[0]} shotUrl={shotUrls[0]} setShot={(s) => setShot(0, s)} onNext={() => setStep('generating')} />
          {retake && (
            <Modal label="다시 찍어 주세요" onClose={() => setRetake(null)}>
              <h3>{retake.title}</h3>
              {retake.tip && <p>{retake.tip}</p>}
              <div className="pg-actions">
                <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setRetake(null)}><RotateCcw size={20} />다시 찍기</button>
              </div>
            </Modal>
          )}
        </>
      )}
      {step === 'generating' && shots[0] && (
        <Generate
          ctx={ctx} shot={shots[0]} shotUrl={shotUrls[0]!}
          onDone={(m) => { setMade(m); setDesign(0); setStep('result'); ctx.onResult() }}
          onRetake={(r) => { setShot(0, null); setRetake(r); setStep('capture') }}
          onBack={() => { setShot(0, null); setStep('capture') }}
        />
      )}
      {step === 'result' && made && (
        // 결과 — 왼쪽 종이 한 쪽(10년 뒤 큰 사진 · 오늘 작은 사진 · 한 줄 · 창작 안내), 오른쪽 디자인 두 장(앨범 · 표지) — 2026-12-07 A안
        <Split
          className="pg-result hf-result"
          visual={
            <div className="hf-album">
              <div className="hf-book">
                <figure className="hf-photo hf-photo--future"><img src={made.future} alt="10년 뒤 우리 가족" /><figcaption>10년 뒤 우리 가족, {FAMILY_LATER_YEAR}</figcaption></figure>
                {shotUrls[0] && <figure className="hf-photo hf-photo--now"><img src={shotUrls[0]} alt="오늘 찍은 사진" /><figcaption>오늘의 우리, {FAMILY_NOW_YEAR}</figcaption></figure>}
                <p className="hf-note">10년 뒤에도<br />우리 집에서 함께해요<b>{FAMILY_NOW_YEAR} → {FAMILY_LATER_YEAR}</b></p>
              </div>
              {program.creative && <p className="hf-notice">{program.creative}</p>}
            </div>
          }
        >
          <PanelHead title={program.result.title} />
          <div className="pg-designs" role="radiogroup" aria-label="디자인">
            {made.prints.map((src, i) => (
              <button key={i} type="button" role="radio" aria-checked={design === i} className="pg-design" onClick={() => setDesign(i as 0 | 1)}>
                <img src={src} alt="" width={152} height={228} />
                <span>{program.designs[i]}</span>
                {design === i && <i aria-hidden="true"><Check size={20} strokeWidth={3} /></i>}
              </button>
            ))}
          </div>
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={ctx.requestHome}><Camera size={20} />처음부터</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}>저장하고 인쇄하기<span aria-hidden="true">→</span></button>
          </div>
        </Split>
      )}
      {step === 'save' && made && <HousingSave ctx={ctx} image={made.prints[design]} />}
    </>
  )
}

function Generate({ ctx, shot, shotUrl, onDone, onRetake, onBack }: {
  ctx: FlowCtx
  shot: Shot
  shotUrl: string
  onDone: (m: Made) => void
  onRetake: (r: { title: string; tip?: string }) => void
  onBack: () => void
}) {
  const { program } = ctx
  const [stage, setStage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const elapsed = useElapsed(!error)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const retakeRef = useRef(onRetake)
  retakeRef.current = onRetake

  useEffect(() => {
    const abort = new AbortController()
    ctx.setBusy(true)
    setError(null); setStage(0)
    // 받은 10년 뒤 사진 + 사람 읽기의 머리 상자 · 나이(어른 얼굴에 원본 얼굴을 섞을 때 짝짓기용)
    let heads: StripResponse['heads']
    const ask = async (photo: string): Promise<string | null> => {
      const ticket = await ctx.getTicket()
      const res = await fetch('/api/photobooth/timecapsule', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
        body: JSON.stringify({ ticket, photo, years: [10], program: program.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.status === 422) {
        const reason = (data as { retake?: StripRetake }).retake
        const copy = reason?.reason ? stripRetakeCopy(reason) : { title: data.error || '다시 찍어 주세요.' }
        throw new Retake(copy.title, 'tip' in copy ? (copy as { tip?: string }).tip : undefined)
      }
      if (!res.ok || !Array.isArray(data.images)) throw new Error(data.error || `AI 사진을 만들지 못했어요 (${res.status}).`)
      heads = (data as StripResponse).heads
      return (data as StripResponse).images[0]?.image ?? null
    }
    ;(async () => {
      try {
        const photo = toRequestJpeg(shot, 2048)
        const t = window.setTimeout(() => setStage(1), 4500)
        // 못 받으면 같은 표로 한 번 더(표 하나로 2번)
        const made = (await ask(photo).finally(() => window.clearTimeout(t))) ?? (await ask(photo))
        if (!made) throw new Error('AI 사진을 만들지 못했어요. 다시 만들어 볼까요?')
        if (abort.signal.aborted) return
        setStage(2)
        const [aiImg, nowImg] = await Promise.all([loadImage(made), loadImage(shotUrl), loadFamilyPrintAssets()])
        // 어른 얼굴에 찍은 원본 얼굴 75% 섞기(2026-12-07 사용자 결정 — family-faceblend.ts). 못 하면 AI 사진 그대로.
        //   2026-12-08 사용자 지시로 꺼 둠(FACE_BLEND_ON — 얼굴이 흐리고 눈이 겹쳐 보였다) → AI 사진 그대로
        const blended = FACE_BLEND_ON ? await blendAdultFaces(aiImg, nowImg, heads) : null
        const future = blended ? blended.toDataURL('image/jpeg', 0.92) : made
        const futureImg = blended ? await loadImage(future) : aiImg
        // 두 사진의 얼굴 상자(기기 안 얼굴 특징점) — 인화 두 칸의 얼굴 크기 · 눈높이를 맞춘다(2026-12-08 2차). 못 읽으면 heads(사람 읽기)로
        const [nowMarks, futureMarks] = await Promise.all([faceLandmarks(nowImg), faceLandmarks(futureImg)])
        const faces = { now: faceBoxes(nowMarks, nowImg), future: faceBoxes(futureMarks, futureImg) }
        const input = { future: futureImg, now: nowImg, notice: program.creative ?? '', heads, faces: faces.now.length ? faces : undefined }
        const prints: [string, string] = [renderFamilyPrint(program, 0, input), renderFamilyPrint(program, 1, input)]
        if (!abort.signal.aborted) doneRef.current({ prints, future })
      } catch (cause) {
        if (abort.signal.aborted) return
        if (cause instanceof Retake) { retakeRef.current({ title: cause.title, tip: cause.tip }); return }
        setError(cause instanceof Error ? cause.message : 'AI 사진을 만들지 못했어요.')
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
        <PanelHead title="잠시 문제가 생겼어요" />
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
      <PanelHead title={program.generating.title} />
      <div className="hp-wait" role="status" aria-live="polite">
        <p className="hp-elapsed">{elapsed}<span>초</span></p>
        <p className="hf-gen-years">{FAMILY_NOW_YEAR} → {FAMILY_LATER_YEAR}, 우리 가족을 만나러 가요</p>
      </div>
      <Stages labels={program.generating.stages} active={stage} />
    </Split>
  )
}
