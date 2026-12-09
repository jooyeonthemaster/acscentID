'use client'
/* eslint-disable @next/next/no-img-element -- 선택지 그림(작은 정적 그림) */

// ROOM! 영상판(/kiosk?mode=studio-housing-scent&lab=video, 2026-12-09 사용자 지시: 「ROOM! 은 그대로, 조향사 하린을 데려와 주거복지 행사에 맞게 영상판으로」).
// 하린이 새 집(단지 입구 → 현관 → 거실 → 창가 → 주방 → 침실 → 베란다 정원 → 향료 선반 → 블렌딩 테이블 → 소파 앞)을 돌며 묻고, 블렌딩하고, 레시피를 건넨다.
// 문항 · AI 요청 · 결과 · 영수증 · 휴대폰 받기는 기본 ROOM!(HousingModes ScentMode)과 같다(room-scent.tsx · TakeActions). 블렌딩은 기본과 같이 일부러 30초.
// 영상 · 계획: room-plan.ts(원본 design-review/room-art), 재생기 · 대사판: src/app/kiosk/video(stage.tsx · ui.tsx), 원리: .claude/skills/kiosk-video-flow

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Answers } from '@/lib/kiosk/expansion/housing'
import { choiceArt } from '@/lib/kiosk/expansion/housing-art'
import { KX_IDLE, useKx, useKxScreen } from '../../kx'
import { KxVideoStage, preloadPlan } from '@/app/kiosk/video/stage'
import { VideoArrive, VideoTalk, VideoTitle, VideoTop, useVideoSettle } from '@/app/kiosk/video/ui'
import '@/app/kiosk/video/stage.css'
import { useAiJob } from '../ai-client'
import { TakeActions } from '../shared'
import { answered, pickNext, ROOM_QUESTIONS, ROOM_WAIT_MS, ROOM_WAIT_STEPS, RoomRecipe, roomBuild, roomRequest } from '../room-scent'
import { LEAD, PLACE, QUESTION_SCENE, ROOM_PLAN, type RoomScene } from './room-plan'
import '../housing-room.css'
import './room-video.css'

const TONE = '#48654f', TONE_LIGHT = '#dfe8dc'
const WHO = '하린', ROLE = 'HOME PERFUMER'

type Page = 'start' | 'quiz' | 'ai' | 'result'
/** 화면 단계 — 문항이면 문항 key */
type View = 'start' | 'ai' | 'result' | `q:${string}`

export default function RoomVideo() {
  const { home } = useKx()
  const [titled, setTitled] = useState(false)
  const [page, setPage] = useState<Page>('start')
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Answers>({})
  const [limit, setLimit] = useState(false)
  const ai = useAiJob()
  const q = ROOM_QUESTIONS[step]

  const view: View = page === 'quiz' ? `q:${q.key}` : page
  const scene: RoomScene = page === 'start' ? 'gate' : page === 'quiz' ? QUESTION_SCENE[q.key] : page === 'ai' ? 'blend' : 'sofa'
  const { moving, said, onSettle } = useVideoSettle(scene, view)
  useEffect(() => { preloadPlan(ROOM_PLAN) }, [])
  // 문항 그림을 미리 — 문항을 넘길 때 그림이 늦게 뜨지 않게
  useEffect(() => {
    if (page !== 'quiz') return
    for (const question of ROOM_QUESTIONS) for (const option of question.options ?? []) { const img = new Image(); img.src = choiceArt('scent', question.key, option.id) }
  }, [page])
  useKxScreen(!titled || page === 'start' ? 'start' : page === 'ai' ? 'busy' : page === 'result' ? 120 : KX_IDLE.step)

  // 블렌딩 — 일부러 30초(기본 ROOM! 과 같다). AI 가 늦으면 97%에서 기다리고, 실패하면 규칙 기본 레시피로
  const [aiStart, setAiStart] = useState(0)
  const [now, setNow] = useState(0)
  const ready = ai.state.phase === 'done' || ai.state.phase === 'error'
  const readyRef = useRef(ready)
  useEffect(() => { readyRef.current = ready }, [ready])
  useEffect(() => {
    if (page !== 'ai') return
    const t = window.setInterval(() => {
      const at = Date.now()
      setNow(at)
      if (readyRef.current && at - aiStart >= ROOM_WAIT_MS) setPage('result')
    }, 200)
    return () => window.clearInterval(t)
  }, [page, aiStart])
  const elapsed = page === 'ai' ? Math.max(0, now - aiStart) : 0
  const finished = elapsed >= ROOM_WAIT_MS

  const begin = () => { setAnswers({}); setStep(0); ai.reset(); setLimit(false); setPage('quiz') }
  const analyze = () => {
    const t = Date.now()
    setAiStart(t); setNow(t); setPage('ai')
    void ai.run({ analysis: { id: 'housing-scent', photo: null, facts: '', ...roomRequest(answers) } })
  }
  const restart = () => {
    if (page !== 'result') { home(); return }
    ai.reset(); setAnswers({}); setStep(0); setPage('start'); setTitled(false)
  }

  const done = ai.state.phase === 'done' ? ai.state : null
  const result = useMemo(() => (page === 'result' ? roomBuild(answers, done?.analysis ?? null) : null), [page, answers, done])

  // 떠나는 동안 그 전 단계 대사판을 가라앉히며 지운다
  const shownView = moving ? said : view
  const talk = useMemo(() => {
    if (!shownView) return null
    if (shownView === 'start') return { line: '안녕하세요, 조향사 하린이에요. 오늘은 우리 집에 꼭 맞는 향을 처방해 드릴게요.', note: '질문 일곱 개에 답하면 향료 30종 중 두 가지를 골라 룸스프레이 레시피를 짜 드려요. 사진은 찍지 않아요.' }
    if (shownView === 'ai') return { line: '좋아요, 이제 우리 집 향을 블렌딩할게요. 잠시만 기다려 주세요.', wait: true }
    if (shownView === 'result') return { line: result ? `완성했어요! 우리 집 향, 「${result.title}」이에요.` : '완성했어요!', note: result?.subtitle }
    const question = ROOM_QUESTIONS.find((x) => `q:${x.key}` === shownView)!
    return { line: `${LEAD[question.key] ?? ''} ${question.title}`.trim(), note: question.note }
  }, [shownView, result])

  const body = () => {
    if (shownView === 'start') return <button type="button" className="kv-go" onClick={begin}>우리 집으로 가요<ArrowRight size={24} aria-hidden="true" /></button>
    if (shownView?.startsWith('q:')) {
      const question = ROOM_QUESTIONS.find((x) => `q:${x.key}` === shownView)!
      const value = answers[question.key]
      const selected = Array.isArray(value) ? value : []
      const last = step === ROOM_QUESTIONS.length - 1
      const options = question.options ?? []
      return <>
        <p className="rv-count" aria-hidden="true">{step + 1} / {ROOM_QUESTIONS.length}</p>
        <div className="kv-cards rv-cards" data-n={options.length} role={question.type === 'multi' ? 'group' : 'radiogroup'} aria-label={question.title}>
          {options.map((option) => {
            const on = question.type === 'multi' ? selected.includes(option.id) : value === option.id
            return <button key={option.id} type="button" role={question.type === 'multi' ? 'checkbox' : 'radio'} aria-checked={on} data-on={on || undefined}
              onClick={() => { const next = pickNext(question, value, option.id); setLimit(next === null); if (next !== null) { setAnswers((a) => ({ ...a, [question.key]: next })); ai.reset() } }}>
              <img src={choiceArt('scent', question.key, option.id)} alt="" draggable={false} />
              <b>{option.label}</b>
            </button>
          })}
        </div>
        {limit && <p className="kv-fine" role="alert">{question.max}개까지 고를 수 있어요. 고른 카드를 다시 누르면 해제돼요.</p>}
        <div className="kv-row rv-nav">
          <button type="button" className="kv-ghost" onClick={() => { setLimit(false); if (step) setStep(step - 1); else setPage('start') }}><ArrowLeft size={20} aria-hidden="true" />이전</button>
          <button type="button" className="kv-go" disabled={!answered(question, value)} onClick={() => { setLimit(false); if (last) analyze(); else setStep(step + 1) }}>{last ? '블렌딩하기' : '다음'}<ArrowRight size={22} aria-hidden="true" /></button>
        </div>
      </>
    }
    if (shownView === 'ai') {
      const ratio = Math.min(ready ? 1 : 0.97, elapsed / ROOM_WAIT_MS)
      const label = finished && !ready ? '거의 다 됐어요' : [...ROOM_WAIT_STEPS].reverse().find(([at]) => elapsed >= at)![1]
      const left = Math.ceil((ROOM_WAIT_MS - elapsed) / 1000)
      return <>
        <div className="rv-bar" aria-label={`${label} · ${Math.round(ratio * 100)}%`}>
          <i style={{ width: `${Math.round(ratio * 100)}%` }} />
          <span>{label}</span><span>{left > 0 ? `약 ${left}초` : ''}</span>
        </div>
        <button type="button" className="kv-ghost" onClick={() => { if (!ready) ai.skip(); setPage('result') }}>{ready ? '바로 레시피 보기' : '기다리지 않고 기본 레시피 보기'}</button>
      </>
    }
    if (shownView === 'result' && result) return <>
      {result.recipe && <div className="rv-rx"><RoomRecipe recipe={result.recipe} /></div>}
      <div className="kv-row rv-take"><TakeActions result={result} /></div>
    </>
    return null
  }

  const [en, ko] = PLACE[scene]
  return (
    <div className="kv rv" data-view={view} style={{ '--kv-tone': TONE, '--kv-tone-light': TONE_LIGHT } as CSSProperties}>
      <KxVideoStage plan={ROOM_PLAN} scene={scene} onSettle={onSettle} />
      <i className="kv-shade" aria-hidden="true" />
      {!titled && <VideoTitle mark="ROOM!" tag="조향사 하린과 함께, 우리 집 향 처방" lang="ko" onStart={() => setTitled(true)} />}
      {titled && <>
        <VideoTop mark="ROOM!" place={moving ? null : ko} onHome={restart} homeLabel="처음으로" />
        {!moving && <VideoArrive key={`a-${scene}`} en={en} ko={ko} />}
        {talk && (
          <VideoTalk key={moving ? `leave-${said}` : view} who={WHO} role={ROLE} line={talk.line} note={talk.note} wait={talk.wait} leave={moving} wide={shownView === 'result'}>
            {body()}
          </VideoTalk>
        )}
      </>}
    </div>
  )
}
