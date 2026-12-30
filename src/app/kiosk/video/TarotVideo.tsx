'use client'

// TAROT! 영상판(/kiosk?mode=ai-tarot&lab=video, 2026-12-31) — 타로 리더 「루나」의 등나무 찻집 영상 위에서 AI 타로를 그대로 한다.
// 카드 섞기 · 뽑기(TarotCardSelection) · 풀이 요청(/api/kiosk/analyze/tarot)은 기본 화면(KioskClient)과 같다. 기본 화면은 그대로.
// 장면: start 찻집 입구 → topic · question 달빛 테이블 → cards 펼친 카드 → analyzing 달빛 아래 → result 카드의 이야기(영수증).
// 체험 화면 틀(ExperienceApp) 밖이라 ColorVideo 처럼 문맥 · 관리자 창을 여기서 채운다. 영상 · 계획: plans.ts 의 tarot, 원본 design-review/four-video/tarot.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Printer } from 'lucide-react'
import { kioskText, type KioskLang } from '@/lib/kiosk/i18n'
import { programText } from '@/lib/kiosk/program-i18n'
import { TAROT_DECK, TAROT_TOPICS, preloadTarotArt } from '@/lib/kiosk/tarot-deck'
import type { TarotAnalysisResult } from '@/types/analysis'
import { KX_COMMON } from '@/app/kiosk/experience/kx-i18n'
import { KxContext, KxKeyboard, KxLang, KxReceiptSheet, KxSaveSheet, type KxContextValue } from '@/app/kiosk/experience/kx'
import { uploadShare, type KxShare, type KxShareFile } from '@/app/kiosk/experience/kx-share'
import { useExperienceSwitch } from '@/app/kiosk/experience/useExperienceSwitch'
import { usePerfumerSwitch } from '@/app/kiosk/perfumer/usePerfumerSwitch'
import { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { getKioskBridge } from '@/lib/kiosk/kiosk-bridge'
import { KioskAdminPanel } from '@/components/kiosk-admin/KioskAdminPanel'
import { TOPIC_ICONS, TarotCardSelection, useTarotSession } from '../TarotSteps'
import { KIOSK_FONT_CLASS } from '../fonts'
import { KxVideoStage, preloadPlan, type KxRect } from './stage'
import { VIDEO_PROGRAMS } from './plans'
import { VideoSlip } from './slip'
import { drawTarotShare, tarotStamp } from './tarot-card'
import { TITLE_TAG, VideoArrive, VideoTalk, VideoTitle, VideoTop, useVideoSettle } from './ui'
import { videoReceipt } from './video-receipt'
import '@/app/kiosk/experience/experience.css'
import './stage.css'
import './tarot-video.css'

const PROGRAM = VIDEO_PROGRAMS.tarot
type Step = 'start' | 'topic' | 'question' | 'cards' | 'analyzing' | 'result'
const SCENE: Record<Step, string> = { start: 'gate', topic: 'table', question: 'table', cards: 'spread', analyzing: 'moon', result: 'reveal' }
/** 결과 영수증 자리 — 루나 오른쪽(720×1280 기준) */
const SLIP: KxRect = { x: 322, y: 118, w: 380, h: 780 }
/** 아무도 누르지 않으면 처음으로(초) */
const IDLE_S: Partial<Record<Step, number>> = { topic: 60, question: 90, cards: 90, analyzing: 150, result: 120 }

const SAY: Record<KioskLang, { hi: string; start: string; prev: string }> = {
  ko: { hi: '어서 와요, 루나예요. 오늘은 어떤 이야기가 궁금해요?', start: '시작하기', prev: '이전' },
  en: { hi: "Come in, I'm Luna. What story are you curious about today?", start: 'Start', prev: 'Back' },
  ja: { hi: 'いらっしゃい、ルナです。今日はどんな物語が気になりますか？', start: 'はじめる', prev: '前へ' },
  'zh-Hans': { hi: '欢迎，我是露娜。今天想听什么样的故事？', start: '开始', prev: '上一步' },
  'zh-Hant': { hi: '歡迎，我是露娜。今天想聽什麼樣的故事？', start: '開始', prev: '上一步' },
}

/** 화면 틀 — 언어 · 처음으로(새로 시작) · 결과 올리기 · 관리자 창(ColorVideo 와 같은 규칙) */
export default function TarotVideo() {
  const [lang, setLang] = useState<KioskLang>('ko')
  const [session, setSession] = useState(0)
  const [shares] = useState(() => new Map<string, KxShare>())
  const home = useCallback(() => { shares.clear(); setLang('ko'); setSession((n) => n + 1) }, [shares])
  const share = useCallback(async (cacheKey: string, build: () => Promise<KxShareFile[]>) => {
    const kept = shares.get(cacheKey)
    if (kept && kept.expiresAt > Date.now() + 60000) return kept
    const made = await uploadShare('tarot', lang, await build())
    shares.set(cacheKey, made)
    return made
  }, [lang, shares])
  const context = useMemo<KxContextValue>(() => ({
    // 체험 id 는 받기 · 영수증 부품에 쓰이지 않는다(ColorVideo 와 같다)
    id: 'card', lang, setLang, t: kioskText(lang), c: KX_COMMON[lang], home, setScreen: () => {}, pc: false, share,
  }), [lang, home, share])
  const screen = useScreenBackgrounds('kiosk')
  const kiosk = typeof window !== 'undefined' ? getKioskBridge() : undefined
  const [adminOpen, setAdminOpen] = useState(false)
  const [atStart, setAtStart] = useState(true)
  const onStep = useCallback((s: Step) => setAtStart(s === 'start'), [])
  const openAdmin = useCallback(() => { setAdminOpen(true); void screen.refresh() }, [screen])
  useExperienceSwitch(null, screen.baseSettings.mode, screen.synced, atStart, adminOpen)
  usePerfumerSwitch(false, screen.baseSettings.mode, screen.synced, atStart, adminOpen)
  return (
    <KxContext.Provider value={context}>
      <TarotFlow key={session} lang={lang} home={home} onStep={onStep} />
      <KioskAdminPanel open={adminOpen} onOpen={openAdmin} onClose={() => setAdminOpen(false)} screen={screen} kiosk={kiosk} />
    </KxContext.Provider>
  )
}

function TarotFlow({ lang, home, onStep }: { lang: KioskLang; home: () => void; onStep: (step: Step) => void }) {
  const t = kioskText(lang)
  const c = KX_COMMON[lang]
  const px = programText(lang)
  const tx = px.tarot
  const say = SAY[lang]
  const session = useTarotSession()
  const [step, setStep] = useState<Step>('start')
  const [titled, setTitled] = useState(false)
  const [result, setResult] = useState<TarotAnalysisResult | null>(null)
  const [error, setError] = useState<'network' | 'timeout' | 'server' | null>(null)
  const [status, setStatus] = useState(0)
  const [saving, setSaving] = useState(false)
  const [printing, setPrinting] = useState(false)
  const scene = SCENE[step]
  const { moving, said, onSettle } = useVideoSettle(scene, step)
  const request = useRef<AbortController | null>(null)
  const who = lang === 'ko' ? PROGRAM.guideName : 'Luna'

  useEffect(() => { onStep(step) }, [step, onStep])
  useEffect(() => { preloadPlan(PROGRAM.plan); preloadTarotArt() }, [])
  useEffect(() => () => request.current?.abort(), [])
  const { deck, shuffle, reset } = session
  useEffect(() => { if (step === 'cards' && !deck.length) shuffle() }, [step, deck.length, shuffle])

  useEffect(() => {
    if (step !== 'analyzing' || error) return
    const timer = window.setInterval(() => setStatus((n) => (n + 1) % tx.statusLines.length), 3200)
    return () => window.clearInterval(timer)
  }, [step, error, tx.statusLines.length])

  /** 처음으로 — 결과에서는 루나가 찻집 입구로 걸어 돌아간다(이어지는 영상). 다른 단계는 새로 시작 */
  const restart = useCallback(() => {
    if (step !== 'result') { home(); return }
    setPrinting(false); setSaving(false); setResult(null); reset(); setStep('start'); setTitled(false)
  }, [step, home, reset])

  useEffect(() => {
    const s = IDLE_S[step]
    if (!s || printing || saving) return
    let last = Date.now()
    const bump = () => { last = Date.now() }
    window.addEventListener('pointerdown', bump, true)
    const timer = window.setInterval(() => { if (Date.now() - last > s * 1000) restart() }, 1000)
    return () => { window.removeEventListener('pointerdown', bump, true); window.clearInterval(timer) }
  }, [step, printing, saving, restart])

  const { topic, question, draws } = session
  const analyze = useCallback(async () => {
    request.current?.abort()
    const ctrl = new AbortController()
    request.current = ctrl
    setError(null); setStatus(0); setStep('analyzing')
    try {
      const res = await fetch('/api/kiosk/analyze/tarot', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(110_000)]),
        body: JSON.stringify({ name: t.guest, topic, ...(question.trim() ? { question: question.trim() } : {}), cards: draws, lang, mock: new URLSearchParams(window.location.search).get('mock') === '1' }),
      })
      const json = await res.json().catch(() => ({})) as { success?: boolean; data?: unknown }
      if (ctrl.signal.aborted) return
      if (!res.ok || !json.success || !json.data) { setError('server'); return }
      setResult(json.data as TarotAnalysisResult)
      setStep('result')
    } catch (e) {
      if (ctrl.signal.aborted) return
      setError(e instanceof DOMException && e.name === 'TimeoutError' ? 'timeout' : 'network')
    }
  }, [topic, question, draws, lang, t.guest])

  const receipt = useCallback(async () => {
    if (!result) throw new Error('결과가 없습니다')
    const { tarotSpread: spread, tarotReading: reading } = result
    return videoReceipt({
      program: 'tarot', lang, stamp: await tarotStamp(result), sections: [
        { kind: 'big', label: 'YOUR READING', title: reading.headline, sub: spread.question ? `“${spread.question}”` : undefined, pill: tx.topics[spread.topic].label },
        { kind: 'rows', label: 'THREE CARDS', rows: spread.cards.map((card, i) => [
          tx.positions[card.position].label,
          `${TAROT_DECK[card.id].names[lang]} (${card.reversed ? tx.reversed : tx.upright}) — ${reading.cards[i]?.title ?? ''}. ${reading.cards[i]?.reading ?? ''}`,
        ] as [string, string]) },
        { kind: 'note', label: "LUNA'S NOTE", text: reading.flow },
        { kind: 'rows', label: 'ADVICE', rows: reading.advice.map((line, i) => [String(i + 1), line] as [string, string]) },
      ],
    })
  }, [result, lang, tx])
  const build = useCallback(async (): Promise<KxShareFile[]> => {
    if (!result) throw new Error('결과가 없습니다')
    return [{ name: 'tarot-reading.jpg', type: 'image/jpeg', label: tx.receipt.title, blob: await drawTarotShare(result, px, lang) }]
  }, [result, px, lang, tx.receipt.title])
  const shareKey = result ? `tarot|${lang}|${result.tarotSpread.cards.map((card) => `${card.id}${card.reversed ? 'R' : ''}`).join()}|${result.tarotReading.headline}` : ''

  const view = moving ? said : step
  const line = view === 'start' ? say.hi : view === 'topic' ? tx.topicTitle : view === 'question' ? tx.questionTitle
    : view === 'analyzing' ? (error ? t.analyzeError[`${error}Title`] : tx.statusLines[status]) : view === 'result' && result ? result.tarotReading.headline : ''
  const note = view === 'topic' ? tx.topicDesc : view === 'question' ? tx.questionDesc : view === 'analyzing' ? (error ? t.analyzeError[`${error}Desc`] : tx.eta) : view === 'result' ? tx.disclaimer : undefined

  const body = () => {
    if (view === 'start') return <button type="button" className="kv-go" onClick={() => setStep('topic')}>{say.start}<ArrowRight size={24} aria-hidden="true" /></button>
    // 주제 — 누르면 바로 질문으로
    if (view === 'topic') return (
      <div className="kv-choices kv-pick tv-topics" data-cols="2" role="group" aria-label={tx.topicTitle}>
        {TAROT_TOPICS.map((id) => {
          const Icon = TOPIC_ICONS[id]
          return <button key={id} type="button" data-on={topic === id || undefined} onClick={() => { session.setTopic(id); setStep('question') }}><Icon size={24} strokeWidth={1.7} aria-hidden="true" />{tx.topics[id].label}</button>
        })}
      </div>
    )
    if (view === 'question' && session.questionOpen) return <KxKeyboard value={question} onChange={session.setQuestion} onClose={() => session.setQuestionOpen(false)} maxLength={40} hint={tx.questionHint} />
    if (view === 'question') return <>
      <button type="button" className="kv-field" onClick={() => session.setQuestionOpen(true)}><small>{tx.questionHint}</small>{question || <i>{tx.questionPh}</i>}</button>
      <div className="kv-row">
        <button type="button" className="kv-ghost" onClick={() => setStep('topic')}><ArrowLeft size={20} aria-hidden="true" />{say.prev}</button>
        <button type="button" className="kv-go" onClick={() => setStep('cards')}>{question.trim() ? t.next : tx.skip}<ArrowRight size={22} aria-hidden="true" /></button>
      </div>
    </>
    if (view === 'analyzing' && error) return (
      <div className="kv-row">
        <button type="button" className="kv-ghost" onClick={home}>{c.home}</button>
        <button type="button" className="kv-go" onClick={() => void analyze()}>{t.analyzeError.retry}</button>
      </div>
    )
    if (view === 'result') return (
      <div className="kv-row">
        <button type="button" className="kv-ghost" onClick={() => setSaving(true)}>{c.saveTitle}</button>
        <button type="button" className="kv-go" onClick={() => setPrinting(true)}><Printer size={22} aria-hidden="true" />{c.receipt}</button>
      </div>
    )
    return null
  }

  return (
    <div className={`kx-root ${KIOSK_FONT_CLASS}`} style={{ background: '#000' }}>
      <div className="kv kv--page" data-program="tarot" style={{ '--kv-tone': PROGRAM.tone, '--kv-tone-light': PROGRAM.toneLight, '--kx-accent': PROGRAM.tone } as CSSProperties}>
        <KxVideoStage plan={PROGRAM.plan} scene={scene} onSettle={onSettle} />
        {step === 'result' && !moving && result && <VideoSlip rect={SLIP} of={shareKey} lang={lang} label={c.receipt} make={receipt} />}
        <i className="kv-shade" aria-hidden="true" />
        {!titled && <VideoTitle mark="TAROT!" tag={TITLE_TAG.tarot[lang]} lang={lang} onStart={() => setTitled(true)} corner={<KxLang />} />}
        {titled && <>
          <VideoTop mark="TAROT!" place={moving ? null : (lang === 'ko' ? PROGRAM.placesKo : PROGRAM.places)[scene]} onHome={restart} homeLabel={c.home} start={step === 'start' ? <KxLang /> : undefined} />
          {!moving && scene !== 'reveal' && scene !== 'spread' && <VideoArrive key={`a-${scene}`} en={PROGRAM.places[scene]} ko={PROGRAM.placesKo[scene]} />}
          {/* 카드 뽑기 — 기본 화면의 섞기 · 고르기 · 펼치기를 유리판 안에 그대로(색 · 크기는 tarot-video.css). 제목이 루나의 말 자리 */}
          {step === 'cards' && !moving && (
            <section className="tv-cards ksk-root" data-program-theme="tarot">
              <p className="kv-who"><b>{who}</b><small>{PROGRAM.guideRole}</small></p>
              <TarotCardSelection session={session} tx={tx} labels={{ prev: say.prev, next: t.next }} lang={lang} pill={() => 'TAROT'} onPrev={() => setStep('question')} onNext={() => void analyze()} />
            </section>
          )}
          {view && view !== 'cards' && line && (
            <VideoTalk key={moving ? `leave-${said}` : `${step}-${error ?? ''}`} who={who} role={PROGRAM.guideRole} line={line} note={note} leave={moving} wait={view === 'analyzing' && !error}>
              {body()}
            </VideoTalk>
          )}
        </>}
        {result && <>
          <KxSaveSheet open={saving} cacheKey={shareKey} build={build} onClose={() => setSaving(false)} />
          <KxReceiptSheet open={printing} cacheKey={shareKey} build={build} receipt={receipt} onClose={() => setPrinting(false)} />
        </>}
      </div>
    </div>
  )
}
