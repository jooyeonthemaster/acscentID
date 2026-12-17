'use client'

// 키오스크 AI 퍼스널 컬러 결과 — 한 장 스크롤(목업 C08 → C09 → C10, 옷 색 미리보기 C18 · C19).
// ① 유형 · 웜/쿨 · 한 줄  ② 옷 색 미리보기(촬영한 사람의 상의만 고른 색으로) — 안 되면 얼굴 옆 드레이프
// ③ 추천 8색 · 피할 4색  ④ 톤 분석 · AI가 본 것  ⑤ 스타일 가이드.
// 팔레트는 유형별 고정값(color-types.ts), 문장은 서버가 손님 언어로 쓴 것. 향 추천은 없다.
// 진단에는 원본 사진만 쓴다 — 옷 색 미리보기는 화면에서만 원본 위에 덧그린다(garment-recolor.ts).

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowDown, ArrowLeft, Columns2, Eye, Gem, Paintbrush, RefreshCw, Scissors, Shirt, Smile, Snowflake, Sun, Waves } from 'lucide-react'
import { personalColorType, readableInk } from '@/lib/kiosk/color-types'
import { prepareGarment, releaseGarment, type GarmentPrep, type GarmentStatus } from '@/lib/kiosk/garment-recolor'
import type { ColorGaugeKey, ProgramText } from '@/lib/kiosk/program-i18n'
import type { ProgramUiText } from '@/lib/kiosk/program-ui-i18n'
import type { ColorAnalysisResult } from '@/types/analysis'
import { Brief } from './SajuReport'
import { useReveal } from './useReveal'
import { isFungroundSite } from '@/lib/funground/demo'
import { composeOutfit, setFgOutfitShown } from '@/lib/funground/color-outfit'
import './saju-report.css'
import './programs.css'
import './color-archive.css'
import './program-motion.css'

const GAUGE_KEYS: ColorGaugeKey[] = ['warmth', 'brightness', 'clarity', 'contrast']
/** 글을 접지 않고 처음부터 다 보여 준다('자세히 보기' 버튼 없음) */
const FULL = Number.POSITIVE_INFINITY
/** 스타일 가이드 견본 — 머리색·금속은 진단 데이터에 없어 웜/쿨로 나눈 고정 견본 */
const HAIR_CHIPS = { warm: ['#B07A52', '#8A5A3B'], cool: ['#5A4A48', '#2F2A2B'] } as const
const METAL_CHIPS = { gold: '#C9A45C', silver: '#B8BCC4', 'rose-gold': '#D4A08C' } as const

function sentences(text: string): string[] {
  return (text.match(/[^.!?。！？]+[.!?。！？]+["'”」)]*|[^.!?。！？]+$/g) ?? [text]).map((s) => s.trim()).filter(Boolean)
}

type TryOnState = 'loading' | GarmentStatus

/**
 * 사진 한 장의 옷 마스크를 한 번 만들고(prepareGarment — 첫 화면에서 미리 받아 둔 모델로만) 색마다 덧그림을 받는다.
 * 고른 색이 바뀌면 그 색만 계산하고, 준비가 끝나면 나머지 색도 뒤에서 미리 만들어 둔다.
 */
function useGarmentTryOn(photo: string | null, hex: string, palette: string[]) {
  const [state, setState] = useState<TryOnState>(photo ? 'loading' : 'failed')
  const [prep, setPrep] = useState<GarmentPrep | null>(null)
  const [overlays, setOverlays] = useState<Record<string, string>>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!photo) return
    let alive = true
    setState('loading')
    setPrep(null)
    setOverlays({})
    prepareGarment(photo).then((p) => {
      if (!alive) return
      setPrep(p)
      setState(p.status)
    })
    return () => { alive = false }
  }, [photo, attempt])

  useEffect(() => {
    if (!prep || prep.status !== 'ready') return
    let alive = true
    prep.render(hex)
      .then((url) => { if (alive) setOverlays((o) => ({ ...o, [hex]: url })) })
      .catch(() => { if (alive) setState('failed') })
    return () => { alive = false }
  }, [prep, hex])

  // 나머지 색 미리 만들기 — 화면을 막지 않게 한 색씩 띄엄띄엄
  const paletteKey = palette.join(',')
  useEffect(() => {
    if (!prep || prep.status !== 'ready') return
    let alive = true
    let i = 0
    const list = paletteKey.split(',')
    const step = () => {
      if (!alive || i >= list.length) return
      const color = list[i++]
      prep.render(color)
        .then((url) => { if (alive) setOverlays((o) => (o[color] ? o : { ...o, [color]: url })) })
        .catch(() => {})
        .finally(() => { if (alive) window.setTimeout(step, 90) })
    }
    const timer = window.setTimeout(step, 300)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [prep, paletteKey])

  const retry = () => {
    releaseGarment()
    setAttempt((a) => a + 1)
  }
  return { state, overlay: overlays[hex] ?? null, overlays, retry }
}

interface OutfitRun { photo: string | null; set: Set<string>; urls: string[]; tries: number; busy: boolean; next: string | null }
const newOutfitRun = (photo: string | null): OutfitRun => ({ photo, set: new Set(), urls: [], tries: 0, busy: false, next: null })
type OutfitItem = { status: 'loading' | 'ready' | 'failed' | 'full'; url?: string }
/** 한 손님이 옷을 입혀 볼 수 있는 색 수(2026-12-17 사용자 결정 — 한 벌마다 AI 비용이 든다) · 실패해 다시 하는 것까지 친 요청 수 */
const OUTFIT_MAX = 4
const OUTFIT_TRIES = 6

/**
 * 펀그라운드 「옷 입혀 보기」(2026-12-08 사용자 결정: 1등 색 자동 + 누르면 추가) — 결과가 뜨면 잘 어울리는 1등 색 한 벌을 바로 만들고,
 * 다른 색은 누를 때 만든다(색마다 한 번 · 실패한 색은 다시 누르면 다시). AI 사진 위에 원본 얼굴을 다시 얹는다(color-outfit.ts).
 * 한 번에 한 벌만 만든다 — 만드는 중에 다른 색을 누르면 마지막에 누른 색 하나만 기다린다. 한 손님 네 벌까지(OUTFIT_MAX).
 * 사진 · 결과는 이 화면 메모리(blob:)에만 — 사진이 바뀌거나 화면을 떠나면 버린다.
 */
function useFgOutfit(photo: string | null, on: boolean, hex: string, first: string, nameOf: (hex: string) => string | null) {
  const [items, setItems] = useState<{ photo: string | null; map: Record<string, OutfitItem> }>({ photo, map: {} })
  const started = useRef<OutfitRun>(newOutfitRun(photo))
  const nameRef = useRef(nameOf)
  useEffect(() => { nameRef.current = nameOf })
  // 사진이 바뀌면 처음부터 — 지난 사진의 결과는 버린다
  if (items.photo !== photo) setItems({ photo, map: {} })

  const start = useCallback((color: string) => {
    if (!photo) return
    const run = started.current.photo === photo ? started.current : (started.current = newOutfitRun(photo))
    const put = (key: string, item: OutfitItem | null) => {
      if (started.current !== run) return
      setItems((o) => {
        if (o.photo !== photo) return o
        const map = { ...o.map }
        if (item) map[key] = item
        else delete map[key]
        return { photo, map }
      })
    }
    // 기다리던 색은 마지막에 누른 것 하나만 — 앞에 누른 색 · 이미 만든 색으로 돌아갔으면 비운다
    if (run.next && run.next !== color) { put(run.next, null); run.next = null }
    if (run.set.has(color)) return
    if (run.set.size >= OUTFIT_MAX || run.tries >= OUTFIT_TRIES) { put(color, { status: 'full' }); return }
    put(color, { status: 'loading' })
    if (run.busy) { run.next = color; return }
    run.set.add(color)
    run.tries += 1
    run.busy = true
    void (async () => {
      try {
        const res = await fetch('/api/funground/outfit', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ photo, hex: color, name: nameRef.current(color) }), signal: AbortSignal.timeout(85_000),
        })
        const data = await res.json().catch(() => null)
        if (!res.ok || typeof data?.image !== 'string') throw new Error(data?.error || `HTTP ${res.status}`)
        // 얼굴 자리는 옷 색 미리보기가 이미 계산해 둔 같은 사진의 분리 결과(같은 사진이면 다시 계산하지 않는다)
        const prep = await prepareGarment(photo).catch(() => null)
        const made = await composeOutfit(photo, data.image, prep?.faceMask)
        run.urls.push(made.url)
        put(color, { status: 'ready', url: made.url })
      } catch (error) {
        console.warn('[funground] 옷 입혀 보기 실패:', error)
        run.set.delete(color)
        put(color, { status: 'failed' })
      } finally {
        run.busy = false
        const waiting = run.next
        run.next = null
        if (waiting && started.current === run) startRef.current(waiting)
      }
    })()
  }, [photo])
  const startRef = useRef(start)
  useEffect(() => { startRef.current = start })

  useEffect(() => {
    if (on) start(first)
  }, [on, first, start])
  useEffect(() => {
    if (on) start(hex)
  }, [on, hex, start])
  // 화면을 떠나면 만든 그림을 지운다
  useEffect(() => () => { for (const url of started.current.urls) URL.revokeObjectURL(url) }, [])

  return { item: items.photo === photo ? items.map[hex] ?? null : null, start }
}

export function ColorReportView({ result, photo, px, ui, name, pc = false }: {
  result: ColorAnalysisResult
  /** 원본 사진(진단에 쓴 그것) — 없으면 드레이프만 */
  photo: string | null
  px: ProgramText
  ui: ProgramUiText
  name: string
  /** 예전 호출 호환 — 이 화면은 '더 보기' 버튼으로 스크롤한다 */
  scrollMore?: string
  /** 노트북 가로 화면(/kiosk/pc/color) — 두 칸 */
  pc?: boolean
}) {
  const tx = px.color
  // 펀그라운드(청소년 체험기)는 화면 말투가 해요체 — 이 안내만 펀그라운드에서 해요체로(2026-12-07 검토). 결과 화면은 손님이 찍은 뒤라 브라우저에서만 그린다
  const disclaimer = typeof window !== 'undefined' && isFungroundSite() ? 'AI가 사진 한 장으로 본 참고용 진단이에요. 조명과 화장에 따라 달라질 수 있어요.' : tx.disclaimer
  const u = ui.color
  const d = result.colorDiagnosis
  const type = personalColorType(d.typeId)
  const [selected, setSelected] = useState(type.best[0])
  const [view, setView] = useState<'preview' | 'original' | 'compare'>('preview')
  const tryOn = useGarmentTryOn(photo, selected, [...type.best, ...type.avoid])
  const toneRef = useRef<HTMLDivElement>(null)
  const styleRef = useRef<HTMLDivElement>(null)
  // 아래쪽(톤 분석 · 스타일 가이드)은 스크롤해 화면에 들어올 때 차례로 나타난다
  const rootRef = useReveal<HTMLDivElement>()

  // 팔레트와 이름 개수가 일치할 때만 견본마다 이름을 붙인다. 다르면 HEX 를 손님에게 보이지 않고 이름 목록으로만
  const avoiding = type.avoid.includes(selected)
  const namesMatch = (avoid: boolean) => (avoid ? d.avoidColorNames.length === type.avoid.length : d.bestColorNames.length === type.best.length)
  const colorName = (hex: string, avoid: boolean): string | null => {
    if (!namesMatch(avoid)) return null
    const names = avoid ? d.avoidColorNames : d.bestColorNames
    return names[(avoid ? type.avoid : type.best).indexOf(hex)]?.trim() || null
  }
  const selectedName = colorName(selected, avoiding)
  const groupLabel = avoiding ? tx.avoid : tx.best
  // 펀그라운드 노트북판 — 기기 안 옷 색 칠하기 대신 AI 「옷 입혀 보기」(2026-12-08). 결과 화면은 손님이 찍은 뒤라 브라우저에서만 그린다
  const fgOutfitOn = typeof window !== 'undefined' && isFungroundSite() && pc && Boolean(photo)
  const { item: outfit, start: startOutfit } = useFgOutfit(photo, fgOutfitOn, selected, type.best[0], (hex) => colorName(hex, type.avoid.includes(hex)))
  // 인쇄 카드에도 지금 보이는 옷 입힌 사진을(color-outfit.ts)
  useEffect(() => { if (fgOutfitOn && photo && outfit?.status === 'ready' && outfit.url) setFgOutfitShown(photo, outfit.url) }, [fgOutfitOn, photo, outfit])
  const nameList = (avoid: boolean) => {
    const names = avoid ? d.avoidColorNames : d.bestColorNames
    // 펀그라운드 — 조각 수와 안 맞는 이름 줄은 다른 색 이야기로 읽힌다 → 아예 빼고, 맞을 때만 고른 색 이름을 사진 위에(2026-12-17 UX 점검 2차 #9)
    if (fgOutfitOn) return null
    return !namesMatch(avoid) && names.length > 0 ? <p className="clr-names">{names.join(' · ')}</p> : null
  }
  const pick = (hex: string) => {
    setSelected(hex)
    if (view === 'original') setView('preview')
    // 옷 입히기에 실패한 색을 다시 누르면 한 번 더(이미 만든 색은 그대로)
    if (fgOutfitOn) startOutfit(hex)
  }

  const garment = tryOn.state === 'ready' && Boolean(photo) && !fgOutfitOn
  // 옷 색을 바꿀 때 — 앞의 색을 밑에 깔아 두고 새 색이 그 위로 스며든다. 새 색을 계산하는 동안에도 앞의 색을 그대로 보여 준다
  // (사이에 원본 옷이 비쳐 깜박이지 않게). 미리보기를 못 쓰게 되면 비운다(지워진 그림 주소를 붙들지 않는다)
  const [layers, setLayers] = useState<{ current: string | null; prev: string | null }>({ current: null, prev: null })
  if (garment && tryOn.overlay && tryOn.overlay !== layers.current) setLayers({ current: tryOn.overlay, prev: layers.current })
  if (!garment && (layers.current || layers.prev)) setLayers({ current: null, prev: null })
  const swatches = (colors: string[], avoid: boolean) => (
    <div className="clr-swatches" data-avoid={avoid || undefined} role="group" aria-label={avoid ? tx.avoid : tx.best}>
      {colors.map((hex, index) => {
        const label = colorName(hex, avoid)
        return (
          <button
            key={hex}
            type="button"
            className="clr-swatch"
            data-on={selected === hex || undefined}
            aria-label={`${avoid ? tx.avoid : tx.best} · ${label ?? hex}`}
            aria-pressed={selected === hex}
            // --i: 차례로 나타나는 순서(추천 색 다음에 피할 색이 이어진다)
            style={{ background: hex, color: readableInk(hex), '--i': index + (avoid ? type.best.length : 0) } as CSSProperties}
            onClick={() => pick(hex)}
          >
            {selected === hex && (
              <svg className="clr-swatch-check" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="m5 12 4 4L19 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </button>
        )
      })}
    </div>
  )
  const frame = (overlay: string | null, caption: string, key: string) => (
    <figure className="clr2-frame" key={key}>
      <div className="clr2-photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo ?? ''} alt="" />
        {/* 덧그림은 옷 부분만 담긴 투명 이미지 — 얼굴·피부·배경은 아래 원본이 그대로 보인다 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {overlay && layers.prev && layers.prev !== overlay && <img key="prev" className="clr2-overlay clr2-overlay--prev" src={layers.prev} alt="" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {overlay && <img key={overlay} className="clr2-overlay" src={overlay} alt="" />}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  )
  const [first, ...rest] = sentences(d.summary)

  const head = (
    <header className="clr2-head">
      <p className="clr2-kicker">{u.resultKicker(name)}</p>
      <div className="clr2-type">
        <h2>{tx.typeNames[d.typeId]}</h2>
        <span className="clr2-badge" data-tone={d.undertone}>{tx.undertone[d.undertone]}</span>
      </div>
      <p className="clr2-tagline">{d.title}</p>
    </header>
  )
  const look = (
    <>
      {garment ? (
        <section className="clr2-try" data-view={view}>
          <h3 className="clr2-h3">{view === 'compare' ? u.compareTitle : u.tryOnTitle}</h3>
          <p className="clr2-sub">{view === 'compare' ? u.compareDesc : u.tryOnDesc}</p>
          {view === 'compare' ? (
            <>
              <div className="clr2-compare">
                {frame(null, u.captionOriginal, 'orig')}
                {frame(layers.current, u.captionPreview(selectedName ?? groupLabel), 'prev')}
              </div>
              <p className="clr2-selected">
                <span>{u.selectedColor}</span>
                <i style={{ background: selected }} aria-hidden="true" />
                <b>{selectedName ?? groupLabel}</b>
              </p>
              <button type="button" className="ksk-btn ksk-btn-primary clr2-back" onClick={() => setView('preview')}>
                <ArrowLeft size={22} strokeWidth={2} aria-hidden="true" /><span>{u.backToPreview}</span>
              </button>
            </>
          ) : (
            <>
              <div className="clr2-tabs" role="tablist">
                <button type="button" role="tab" aria-selected={view === 'preview'} data-on={view === 'preview' || undefined} onClick={() => setView('preview')}>{u.tabPreview}</button>
                <button type="button" role="tab" aria-selected={view === 'original'} data-on={view === 'original' || undefined} onClick={() => setView('original')}>{u.tabOriginal}</button>
              </div>
              {frame(view === 'preview' ? layers.current : null, view === 'preview' ? `${u.selectedColor} · ${selectedName ?? groupLabel}` : u.captionOriginal, view)}
              <button type="button" className="ksk-alt clr2-compare-btn" onClick={() => setView('compare')}>
                <Columns2 size={20} strokeWidth={1.7} aria-hidden="true" /><span>{u.compare}</span>
              </button>
            </>
          )}
        </section>
      ) : (
        <section className="clr-drape clr2-drape" data-outfit={fgOutfitOn ? outfit?.status ?? 'loading' : undefined} style={{ '--clr-drape': selected, '--clr-ink': readableInk(selected) } as CSSProperties}>
          <div className="clr-portrait" data-photo={Boolean(photo) || undefined}>
            {photo && (
              <div className="clr-face">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo} alt="" />
                {/* 펀그라운드 — 그 색 옷을 입힌 사진(원본 얼굴 그대로)이 원본 위로 스며든다 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {outfit?.url && <img key={outfit.url} className="clr2-outfit" src={outfit.url} alt="" />}
              </div>
            )}
            {(fgOutfitOn ? outfit?.status === 'loading' : tryOn.state === 'loading') && photo && <span className="clr2-scan" aria-hidden="true" />}
          </div>
          <p key={selected} className="clr-drape-color" data-avoid={avoiding || undefined} aria-live="polite" aria-atomic="true">
            <span>{groupLabel}</span>
            {selectedName && <strong>{selectedName}</strong>}
          </p>
          {fgOutfitOn && outfit?.status === 'loading' && <p className="clr2-status clr2-status--outfit" role="status"><RefreshCw className="pg-spin" size={18} strokeWidth={1.8} aria-hidden="true" />AI가 이 색 옷을 입히는 중이에요</p>}
          {fgOutfitOn && outfit?.status === 'failed' && <p className="clr2-status clr2-status--outfit">이 색은 옷을 입히지 못했어요 · 다시 누르면 한 번 더 해요</p>}
          {fgOutfitOn && outfit?.status === 'full' && <p className="clr2-status clr2-status--outfit">옷 입혀 보기는 {OUTFIT_MAX}가지 색까지예요 · 입혀 본 색을 다시 눌러 보세요</p>}
          {!fgOutfitOn && photo && tryOn.state === 'loading' && <p className="clr2-status" role="status"><RefreshCw className="pg-spin" size={18} strokeWidth={1.8} aria-hidden="true" />{u.tryOnPreparing}</p>}
          {!fgOutfitOn && photo && tryOn.state === 'no-garment' && <p className="clr2-status">{u.tryOnNoGarment}</p>}
          {!fgOutfitOn && photo && tryOn.state === 'failed' && (
            <p className="clr2-status">
              <span>{u.tryOnFailed}</span>
              <button type="button" className="clr2-retry" onClick={tryOn.retry}><RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />{u.retryTryOn}</button>
            </p>
          )}
        </section>
      )}
    </>
  )
  const palette = (
    <section className="sjr-card clr-palette">
      {!garment && <p className="sjr-kicker">{tx.drapeTitle}</p>}
      <p className="clr-hint">{garment ? u.paletteHint : u.drapeHint}</p>
      <p className="clr-swatch-label">{tx.best}</p>
      {swatches(type.best, false)}
      {nameList(false)}
      <p className="clr-swatch-label">{tx.avoid}</p>
      {swatches(type.avoid, true)}
      {nameList(true)}
    </section>
  )
  const more = (
    <button type="button" className="clr2-more" onClick={() => toneRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
      <span>{u.moreTone}</span><ArrowDown size={18} strokeWidth={1.8} aria-hidden="true" />
    </button>
  )
  const tone = (
    <div className="clr2-section" ref={toneRef}>
      <p className="clr2-mini" data-reveal="">{u.resultKicker(name)} · <b>{tx.typeNames[d.typeId]} · {tx.undertone[d.undertone]}</b></p>
      <h3 className="clr2-h2" data-reveal="">{tx.gaugeTitle}</h3>
      <div className="clr2-callout" data-reveal="">
        {d.undertone === 'warm' ? <Sun size={34} strokeWidth={1.4} aria-hidden="true" /> : <Snowflake size={34} strokeWidth={1.4} aria-hidden="true" />}
        <p>{first}</p>
      </div>
      {rest.length > 0 && <div data-reveal=""><Brief text={rest.join(' ')} n={FULL} tx={px} /></div>}
      {d.confidence === 'low' && <p className="xpr-note xpr-note--warn" data-reveal="">{tx.lowConfidence}</p>}
      <div className="clr-gauges">
        {GAUGE_KEYS.map((key) => (
          <div key={key} className="clr-gauge" data-reveal="">
            <b>{tx.gauges[key].label}</b>
            <span>{tx.gauges[key].low}</span>
            {/* --v: 화면에 들어올 때 가운데에서 제 자리(점수)로 미끄러져 가는 거리를 재는 데 쓴다(program-motion.css) */}
            <span className="clr-gauge-track"><i style={{ left: `${d.scores[key]}%`, '--v': d.scores[key] } as CSSProperties} /></span>
            <span>{tx.gauges[key].high}</span>
          </div>
        ))}
      </div>
      <h3 className="clr2-h2" data-reveal="">{tx.observeTitle}</h3>
      <ul className="clr2-observe" data-reveal="">
        {([['skin', Smile], ['hair', Waves], ['eyes', Eye]] as const).map(([key, Icon]) => (
          <li key={key}><Icon size={22} strokeWidth={1.5} aria-hidden="true" /><b>{tx.observe[key]}</b><span>{d.observation[key]}</span></li>
        ))}
      </ul>
      <p className="xpr-note">{disclaimer}</p>
      <button type="button" className="clr2-more clr2-more--box" onClick={() => styleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
        <span>{u.moreStyle}</span><ArrowDown size={18} strokeWidth={1.8} aria-hidden="true" />
      </button>
    </div>
  )
  const styleGuide = (
    <div className="clr2-section" ref={styleRef}>
      <h3 className="clr2-h2" data-reveal="">{tx.stylingTitle}</h3>
      <p className="clr2-sub" data-reveal="">{u.styleSub}</p>
      <div className="clr2-styles">
        {([
          ['makeup', Paintbrush, type.best.slice(1, 3), 'round'],
          ['hair', Scissors, [...HAIR_CHIPS[d.undertone]], 'round'],
          ['fashion', Shirt, type.best.slice(3, 7), 'square'],
          ['accessory', Gem, [METAL_CHIPS[d.metal]], 'round'],
        ] as const).map(([key, Icon, chips, shape]) => (
          <section key={key} className="clr2-style" data-reveal="">
            <div>
              <p className="clr2-style-title">{tx.styling[key]}{key === 'accessory' ? ` · ${tx.metal[d.metal]}` : ''}</p>
              <Brief text={d.styling[key]} n={FULL} tx={px} />
              <div className="clr2-chips" data-shape={shape}>{chips.map((hex) => <i key={hex} style={{ background: hex }} />)}</div>
            </div>
            <Icon className="clr2-style-icon" size={56} strokeWidth={1} aria-hidden="true" />
          </section>
        ))}
      </div>
      {result.keywords.length > 0 && (
        <div className="sjr-chips clr-keywords" data-reveal="">
          {result.keywords.map((k) => <span key={k} className="sjr-chip">#{k}</span>)}
        </div>
      )}
      <p className="xpr-note">{disclaimer}</p>
    </div>
  )

  // 노트북 가로 화면 — 왼쪽은 옷 색 미리보기(사진)를 붙박아 두고, 오른쪽(유형·색·톤·스타일)만 넘겨 본다 — 색을 누르며 왼쪽 사진을 본다
  if (pc) {
    return (
      <div className="sjr clr clr2" data-pc="" ref={rootRef}>
        <div className="clr2-pc-side">{look}</div>
        <div className="clr2-pc-main">{head}{palette}{more}{tone}{styleGuide}</div>
      </div>
    )
  }
  return (
    <div className="sjr clr clr2" ref={rootRef}>
      {head}{look}{palette}{more}{tone}{styleGuide}
    </div>
  )
}
