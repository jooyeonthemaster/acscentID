'use client'

// NEXT! 영상판(/kiosk?mode=studio-career&lab=video, 2026-12-31) — 진로 탐험가 「나래」의 탐험소 영상 위에서 미래 직업 탐색을 그대로 한다.
// 질문 · 직업 고르기(data.ts) · 관상(face.ts) · AI 풀이(/api/kiosk/experience/career) · 저장 그림(drawGuideCard)은 기본 화면(CareerMode)과 같다. 기본 화면은 그대로.
// 장면: start 탐험소 입구 → ask 지도 탁자(활동 · MBTI · 상황 질문 다섯) → face 촬영실 → ai 전망대 망원경 → result 첫 도전의 문(영수증).
// 영상 · 계획: src/app/kiosk/video/plans.ts 의 next. 원본 design-review/four-video/next.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Check, Printer, ScanFace } from 'lucide-react'
import type { KioskLang } from '@/lib/kiosk/i18n'
import type { CareerAiAnalysis } from '@/lib/kiosk/career-ai'
import { KX_IDLE, KxCamView, KxLang, KxReceiptSheet, KxSaveSheet, useKx, useKxCamera, useKxScreen, type KxShareFile } from '../kx'
import { kxText } from '../kx-i18n'
import { loadVision, photoCanvas, preloadVision } from '../kx-vision'
import { KxVideoStage, preloadPlan, type KxRect } from '@/app/kiosk/video/stage'
import { VIDEO_PROGRAMS } from '@/app/kiosk/video/plans'
import { TITLE_TAG, VideoArrive, VideoTalk, VideoTitle, VideoTop, useVideoSettle } from '@/app/kiosk/video/ui'
import { VideoSlip } from '@/app/kiosk/video/slip'
import { videoReceipt } from '@/app/kiosk/video/video-receipt'
import '@/app/kiosk/video/stage.css'
import { CAREERS, CAREER_INTERESTS, CAREER_QUESTIONS, CAREER_TOTAL, MBTI_TYPES, exploreCareers, mbtiLetters, type CareerInterest, type FaceTrait, type MbtiType } from './data'
import { FACE_EDGE, FaceScan, drawGuideCard } from './CareerMode'
import { readFace, type FaceReading } from './face'
import { CAREER_TEXT } from './text'

const PROGRAM = VIDEO_PROGRAMS.next
type Step = 'start' | 'ask' | 'face' | 'ai' | 'result'
const SCENE: Record<Step, string> = { start: 'gate', ask: 'map', face: 'photo', ai: 'scope', result: 'badge' }
/** 결과 영수증 자리 — 나래 오른쪽(720×1280 기준) */
const SLIP: KxRect = { x: 322, y: 118, w: 380, h: 780 }
/** 활동 고르기 0 · MBTI 1 · 상황 질문 2~6 */
const QUESTIONS_FROM = 2
const LAST_ASK = QUESTIONS_FROM + CAREER_QUESTIONS.length - 1

/** 나래의 말 — 질문 · 안내는 기본 화면 문구(CAREER_TEXT)를 쓰고, 인사 · 기다림 · 결과만 따로 */
const SAY: Record<KioskLang, { hi: string; start: string; ai: string[]; result: (name: string) => string; prev: string }> = {
  ko: {
    hi: '반가워요, 나래예요! 어떤 내일이 어울릴지 같이 찾아볼까요?', start: '시작하기', prev: '이전',
    ai: ['고른 답을 지도 위에 이어 보고 있어요…', '멀리 보이는 길을 살펴보고 있어요…', '가장 가까운 첫걸음을 찾고 있어요…'],
    result: (name) => `찾았어요! 「${name}」, 이 문부터 열어 보면 어때요?`,
  },
  en: {
    hi: "Hi, I'm Narae! Shall we look for a tomorrow that suits you?", start: 'Start', prev: 'Back',
    ai: ['Connecting your answers on the map…', 'Looking at the paths far ahead…', 'Finding the closest first step…'],
    result: (name) => `Found it! How about opening this door first — ${name}?`,
  },
  ja: {
    hi: 'こんにちは、ナレです！どんな明日が似合うか、一緒に探してみませんか？', start: 'はじめる', prev: '前へ',
    ai: ['選んだ答えを地図の上でつないでいます…', '遠くに見える道を眺めています…', 'いちばん近い第一歩を探しています…'],
    result: (name) => `見つけました！「${name}」、この扉から開けてみませんか？`,
  },
  'zh-Hans': {
    hi: '你好，我是娜莱！一起找找适合你的明天吧？', start: '开始', prev: '上一步',
    ai: ['正在把你的答案连到地图上…', '正在眺望远处的路…', '正在寻找最近的第一步…'],
    result: (name) => `找到了！先打开「${name}」这扇门怎么样？`,
  },
  'zh-Hant': {
    hi: '你好，我是娜萊！一起找找適合你的明天吧？', start: '開始', prev: '上一步',
    ai: ['正在把你的答案連到地圖上…', '正在眺望遠處的路…', '正在尋找最近的第一步…'],
    result: (name) => `找到了！先打開「${name}」這扇門怎麼樣？`,
  },
}

export default function CareerVideo() {
  const { lang, c, home } = useKx()
  const t = kxText(CAREER_TEXT, lang)
  const say = SAY[lang]
  const [step, setStep] = useState<Step>('start')
  const [titled, setTitled] = useState(false)
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<CareerInterest[]>([])
  const [mbti, setMbti] = useState<MbtiType | null>(null)
  const [answers, setAnswers] = useState<(number | null)[]>(() => CAREER_QUESTIONS.map(() => null))
  const [shot, setShot] = useState<string | null>(null)
  const [reading, setReading] = useState<FaceReading | null>(null)
  const [traits, setTraits] = useState<FaceTrait[]>([])
  const [noFace, setNoFace] = useState(false)
  const [analysis, setAnalysis] = useState<CareerAiAnalysis | null>(null)
  const [status, setStatus] = useState(0)
  const [saving, setSaving] = useState(false)
  const [printing, setPrinting] = useState(false)
  const aiRun = useRef(0)
  const scene = SCENE[step]
  const { moving, said, onSettle } = useVideoSettle(scene, step)
  const cam = useKxCamera(step === 'face' && !shot)
  const who = lang === 'ko' ? PROGRAM.guideName : 'Narae'
  const place = (lang === 'ko' ? PROGRAM.placesKo : PROGRAM.places)[scene]

  useKxScreen(step === 'start' ? 'start' : step === 'ai' || shot || cam.countdown !== null ? 'busy' : saving ? KX_IDLE.save : step === 'result' ? KX_IDLE.result : step === 'face' ? KX_IDLE.camera : KX_IDLE.step)
  useEffect(() => { preloadPlan(PROGRAM.plan) }, [])
  // 질문에 답하는 동안 얼굴 인식 도구를 받아 둔다
  useEffect(() => (step === 'ask' ? preloadVision('face') : undefined), [step])
  useEffect(() => { if (step === 'face') void loadVision('face').catch(() => {}) }, [step])
  useEffect(() => {
    if (step !== 'ai') return
    const timer = window.setInterval(() => setStatus((n) => Math.min(n + 1, say.ai.length - 1)), 4200)
    return () => window.clearInterval(timer)
  }, [step, say.ai.length])
  // 화면을 나가면 관상 뒤 넘어가기 · AI 답을 버린다
  const readTimer = useRef(0)
  useEffect(() => () => { aiRun.current++; window.clearTimeout(readTimer.current) }, [])

  const result = useMemo(() => (step === 'result' ? exploreCareers(picks, answers.map((a) => a ?? 0), mbti, traits) : null), [step, picks, answers, mbti, traits])
  const clues = useMemo(() => [...(mbti ? [mbti] : []), ...(traits[0] ? [t.traits[traits[0]][0]] : [])], [mbti, traits, t])

  const analyze = useCallback(async (photo: string | null, faceTraits: FaceTrait[]) => {
    const run = ++aiRun.current
    setAnalysis(null); setStatus(0); setStep('ai')
    const found = exploreCareers(picks, answers.map((a) => a ?? 0), mbti, faceTraits)
    try {
      const small = photo ? (await photoCanvas(photo, 768)).toDataURL('image/jpeg', 0.85) : null
      const res = await fetch('/api/kiosk/experience/career', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(100_000),
        body: JSON.stringify({
          lang, photo: small, mbti,
          interests: picks.map((id) => t.interests[id]),
          answers: CAREER_QUESTIONS.map((_, i) => ({ label: t.questions[i].title.join(' '), value: answers[i] === null ? '' : t.questions[i].options[answers[i]!] })),
          careers: found.careers.map((id) => ({ name: t.careers[id].name, desc: t.careers[id].desc })),
          traits: faceTraits.map((trait) => t.traits[trait][0]),
        }),
      })
      const data = await res.json().catch(() => null)
      if (run === aiRun.current && res.ok && data?.analysis) setAnalysis(data.analysis as CareerAiAnalysis)
    } catch (error) {
      console.error('[kiosk] 직업 탐색 AI 분석 실패:', error)
    }
    if (run === aiRun.current) setStep('result')
  }, [picks, answers, mbti, lang, t])

  /** 관상 — 찍은 사진에서 인상을 읽고, 특징점이 찍히는 것을 잠깐 보여 준 뒤 AI 풀이로 */
  const read = useCallback(async (photo: string) => {
    setShot(photo); setReading(null)
    try {
      const found = await readFace(await photoCanvas(photo, FACE_EDGE))
      if (!found) { setNoFace(true); setShot(null); return }
      setNoFace(false); setReading(found); setTraits(found.traits)
      readTimer.current = window.setTimeout(() => { setShot(null); void analyze(photo, found.traits) }, 2400)
    } catch (error) {
      console.error('[kiosk] 얼굴을 읽지 못했습니다:', error)
      setNoFace(true); setShot(null)
    }
  }, [analyze])

  /** 처음으로 — 결과에서는 나래가 입구로 걸어 돌아간다(이어지는 영상). 다른 단계는 화면 틀의 처음으로 */
  const restart = () => {
    if (step !== 'result') { home(); return }
    setStep('start'); setTitled(false); setIndex(0); setPicks([]); setMbti(null); setAnswers(CAREER_QUESTIONS.map(() => null)); setTraits([]); setAnalysis(null); setNoFace(false)
  }
  const goNext = () => { if (index >= LAST_ASK) { setNoFace(false); setStep('face') } else setIndex(index + 1) }
  const goBack = () => setIndex(Math.max(0, index - 1))

  const receipt = useCallback(() => {
    if (!result) throw new Error('결과가 없습니다')
    const first = result.careers[0]
    return videoReceipt({
      program: 'next', lang, stamp: `/assets/kiosk-video/receipt/stamp-next-${CAREERS[first].primary}.png`, sections: [
        { kind: 'big', label: 'YOUR NEXT', title: t.careers[first].name, sub: t.careers[first].desc, pill: result.axes.slice(0, 2).map((axis) => t.axes[axis]).join(' × ') },
        { kind: 'rows', label: 'MORE PATHS', rows: result.careers.slice(1).map((id) => [t.careers[id].name, t.careers[id].desc] as [string, string]) },
        ...(analysis ? [{ kind: 'note' as const, label: "NARAE'S NOTE", text: `${analysis.headline} — ${analysis.insight}` }] : []),
        { kind: 'rows', label: 'FIRST STEP', rows: [[t.firstLabel, t.careers[first].first], ...t.guides[CAREERS[first].primary].map((line, i) => [String(i + 1), line] as [string, string])] },
      ],
    })
  }, [result, analysis, lang, t])
  const build = useCallback(async (): Promise<KxShareFile[]> => {
    if (!result) throw new Error('결과가 없습니다')
    return [{ name: 'career-guide.jpg', type: 'image/jpeg', label: t.cardLabel, blob: await drawGuideCard(t, result, clues, analysis, null) }]
  }, [result, t, clues, analysis])
  const shareKey = result ? `${lang}|${result.careers.join()}|${clues.join()}|${analysis?.headline ?? ''}` : ''

  const view = moving ? said : step
  const at = index - QUESTIONS_FROM
  const talk = useMemo((): { line: string; note?: string; wait?: boolean } | null => {
    if (view === 'start') return { line: say.hi }
    if (view === 'ask') return {
      line: index === 0 ? t.q1Title : index === 1 ? t.mbtiTitle : t.questions[at].title.join(' '),
      note: index === 0 ? t.q1Sub : index === 1 ? (mbti ? mbtiLetters(mbti).slice(0, 2).map((letter) => t.mbtiLetters[letter]).join(' · ') : t.mbtiSub) : undefined,
    }
    if (view === 'face') return shot ? { line: t.faceReading, wait: true } : noFace ? { line: t.faceFail.join(' '), note: t.facePrivacy } : { line: t.faceTitle.join(' '), note: `${t.faceSub} · ${t.facePrivacy}` }
    if (view === 'ai') return { line: say.ai[status], note: t.aiWaitSub, wait: true }
    if (view === 'result' && result) return { line: say.result(t.careers[result.careers[0]].name), note: t.resultFoot }
    return null
  }, [view, say, t, index, at, mbti, shot, noFace, status, result])

  const body = () => {
    if (view === 'start') return <button type="button" className="kv-go" onClick={() => { setIndex(0); setStep('ask') }}>{say.start}<ArrowRight size={24} aria-hidden="true" /></button>
    if (view === 'ask') {
      const back = <button type="button" className="kv-ghost" onClick={goBack}><ArrowLeft size={20} aria-hidden="true" />{say.prev}</button>
      if (index === 0) return <>
        <div className="kv-choices kv-pick" data-cols="2" role="group" aria-label={t.q1Title}>
          {CAREER_INTERESTS.map(({ id }) => {
            const on = picks.includes(id)
            return <button key={id} type="button" aria-pressed={on} data-on={on || undefined} onClick={() => setPicks((list) => (on ? list.filter((a) => a !== id) : [...list, id]))}>{on && <Check size={20} strokeWidth={3} aria-hidden="true" />}{t.interests[id]}</button>
          })}
        </div>
        <button type="button" className="kv-go" disabled={!picks.length} onClick={goNext}>{t.nextQ}<ArrowRight size={22} aria-hidden="true" /></button>
      </>
      if (index === 1) return <>
        <div className="kv-choices kv-pick kv-pick--mbti" role="radiogroup" aria-label={t.mbtiTitle}>
          {MBTI_TYPES.map((type) => <button key={type} type="button" role="radio" aria-checked={mbti === type} data-on={mbti === type || undefined} onClick={() => setMbti(mbti === type ? null : type)}>{type}</button>)}
        </div>
        <div className="kv-row">{back}<button type="button" className="kv-go" onClick={goNext}>{mbti ? t.nextQ : t.mbtiSkip}<ArrowRight size={22} aria-hidden="true" /></button></div>
      </>
      // 상황 질문 — 하나를 고르고 다음을 누른다(기본 화면과 같게 — 누르자마자 넘어가면 고친 답을 볼 새가 없다)
      return <>
        <div className="kv-choices kv-pick" role="radiogroup" aria-label={t.questions[at].title.join(' ')}>
          {t.questions[at].options.map((label, i) => {
            const on = answers[at] === i
            return <button key={i} type="button" role="radio" aria-checked={on} data-on={on || undefined} onClick={() => setAnswers((list) => list.map((value, n) => (n === at ? i : value)))}>{on && <Check size={20} strokeWidth={3} aria-hidden="true" />}{label}</button>
          })}
        </div>
        <div className="kv-row">{back}<button type="button" className="kv-go" disabled={answers[at] === null} onClick={goNext}>{t.nextQ}<ArrowRight size={22} aria-hidden="true" /></button></div>
      </>
    }
    if (view === 'face' && !shot) return (
      <div className="kv-row">
        <button type="button" className="kv-ghost" disabled={cam.countdown !== null} onClick={() => { setTraits([]); void analyze(null, []) }}>{t.faceSkip}</button>
        <button type="button" className="kv-go" disabled={cam.state !== 'ready' || cam.countdown !== null} onClick={() => cam.shoot((photo) => void read(photo))}><ScanFace size={24} aria-hidden="true" />{t.faceShoot}</button>
      </div>
    )
    if (view === 'ai') return <button type="button" className="kv-ghost" onClick={() => { aiRun.current++; setStep('result') }}>{t.aiSkip}</button>
    if (view === 'result') return (
      <div className="kv-row">
        <button type="button" className="kv-ghost" onClick={() => setSaving(true)}>{t.save}</button>
        <button type="button" className="kv-go" onClick={() => setPrinting(true)}><Printer size={22} aria-hidden="true" />{c.receipt}</button>
      </div>
    )
    return null
  }

  return (
    <div className="kv" data-program="next" style={{ '--kv-tone': PROGRAM.tone, '--kv-tone-light': PROGRAM.toneLight } as CSSProperties}>
      <KxVideoStage plan={PROGRAM.plan} scene={scene} onSettle={onSettle} />
      {step === 'result' && !moving && result && <VideoSlip rect={SLIP} of={shareKey} lang={lang} label={c.receipt} make={receipt} />}
      {step === 'face' && !moving && (
        <figure className="kv-cam-card kv-cam-card--right">{shot ? <FaceScan photo={shot} reading={reading} /> : <KxCamView cam={cam} />}</figure>
      )}
      <i className="kv-shade" aria-hidden="true" />
      {!titled && <VideoTitle mark="NEXT!" tag={TITLE_TAG.next[lang]} lang={lang} onStart={() => setTitled(true)} corner={<KxLang />} />}
      {titled && <>
        <VideoTop mark="NEXT!" place={moving ? null : view === 'ask' ? `${place} ${index + 1} / ${CAREER_TOTAL}` : place} onHome={restart} homeLabel={c.home} start={step === 'start' ? <KxLang /> : undefined} />
        {!moving && scene !== 'badge' && <VideoArrive key={`a-${scene}`} en={PROGRAM.places[scene]} ko={PROGRAM.placesKo[scene]} />}
        {talk && (
          <VideoTalk key={moving ? `leave-${said}` : `${step}-${step === 'ask' ? index : ''}${shot ? 'read' : noFace ? 'miss' : ''}`} who={who} role={PROGRAM.guideRole} line={talk.line} note={talk.note} wait={talk.wait} leave={moving}>
            {body()}
          </VideoTalk>
        )}
      </>}
      {result && <>
        <KxSaveSheet open={saving} cacheKey={shareKey} build={build} onClose={() => setSaving(false)} title={t.saveTitle} />
        <KxReceiptSheet open={printing} cacheKey={shareKey} build={build} receipt={receipt} onClose={() => setPrinting(false)} />
      </>}
    </div>
  )
}
