'use client'
/* eslint-disable @next/next/no-img-element -- 합성한 data: 원판 */

// FACE! 관상 — 결과를 책장 넘기듯 여섯 쪽으로 푼다(2026-12-08 사용자 지시: 얼굴의 어느 부분이 어때서 이런 관상이 나왔는지 · 풀이를 훨씬 자세히).
//   一. 얼굴 바탕 — 십자면 · 오행 · 삼정
//   二. 눈썹과 미간 · 三. 눈과 귀 · 四. 코와 인중 · 五. 입과 턱
//      부위마다 잰 값 → 풀이 세 문장(생김새 → 뜻 → 그래서) → 잘 맞는 일 · 새해 한마디
//   六. 종합 — 주인공 관 · 고른 궁 · 유년 · 기색 → 인쇄하기
// 쪽마다 새 Split(key) — 영상판에서는 같은 장면 안에서 표지가 덮였다 열리며 쪽이 넘어간다(ui.tsx BookCover data-still).

import { ChevronLeft, ChevronRight, Home, Printer } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { OFFICES, type FaceReport, type OfficeId, type Verdict } from '@/lib/booth/programs/face-reading'
import type { ChartGeometry } from './face-chart'
import { FaceZoom, type ZoomPart } from './FaceChart'
import { sayKey } from './robot-say'
import { PanelHead, Split } from './ui'

export interface FaceResultData {
  report: FaceReport
  chart: ChartGeometry
  width: number
  height: number
  photo: string
  /** 영상판 — 족자에 건 그림에서 다시 찾은 얼굴(그림 픽셀). 있으면 잰 부위를 족자 위에 그리고(ScrollMarks) 패널 확대는 뺀다 */
  scroll?: { chart: ChartGeometry; width: number; height: number }
}

/** 문장마다 한 줄씩 — 온점(. ? !) 뒤에서 줄을 바꾼다(2026-12-08 사용자 지시: 읽기 쉽게). 숫자 속 점(1.66)은 뒤에 빈칸이 없어 그대로 */
function Lines({ text }: { text: string }) {
  return <>{text.split(/(?<=[.?!])\s+/).filter(Boolean).map((line, i) => <span key={i} className="pg-face-line" data-say={sayKey(line)}>{line}</span>)}</>
}

const NUM = ['一', '二', '三', '四', '五', '六'] as const
export const FACE_RESULT_PAGES = 6
/** 쪽마다 족자 · 확대 그림에 그릴 부위(ReadingFlow 가 같은 표를 쓴다) */
export const FACE_PAGE_PART = ['face', 'brow', 'eye', 'nose', 'mouth', 'all'] as const

/** 잘 맞는 일 · 아쉬운 점 · 새해 한마디(아쉬운 점은 2026-12-09 사용자 지시: 좋은 말만 하지 말고 객관적으로) */
function More({ plus, minus, tip }: { plus?: string; minus?: string; tip?: string }) {
  if (!plus && !minus && !tip) return null
  return (
    <dl className="pg-face-more">
      {plus && <div><dt>잘 맞는 일</dt><dd>{plus}</dd></div>}
      {minus && <div data-minus=""><dt>아쉬운 점</dt><dd data-say={sayKey(minus)}>{minus}</dd></div>}
      {tip && <div><dt>새해 한마디</dt><dd>{tip}</dd></div>}
    </dl>
  )
}

/** 부위 한 칸 — 부위 · 관 이름 | 유형 | 풀이(앞 문장이 잰 생김새, 뒤 문장이 뜻 — 까닭 뱃지는 2026-12-08 사용자 지시로 뺐다) */
const EXTRA = { yintang: { partHanja: '印堂', hanja: '命宮', part: '미간' }, philtrum: { partHanja: '人中', hanja: '溝洫', part: '인중' }, chin: { partHanja: '地閣', hanja: '田宅 · 奴僕', part: '턱' } } as const
function Part({ office, v, hero, classic = false }: { office: OfficeId | keyof typeof EXTRA; v: Verdict; hero?: boolean; classic?: boolean }) {
  const head = office in EXTRA ? EXTRA[office as keyof typeof EXTRA] : OFFICES[office as OfficeId]
  const name = v.type?.hanja ?? v.short
  return (
    <section className="pg-face-part" data-hero={hero || undefined}>
      <header>
        <i>{head.partHanja}</i>
        <span>{head.part} · {head.hanja}</span>
        <b>{name && name !== '—' ? name : ''}<small>{v.type?.ko ?? v.label}</small></b>
      </header>
      {v.observe && <p className="pg-face-observe">잰 값 · {v.observe}</p>}
      {classic && v.classic && <p className="pg-face-classic">「{v.classic.text}」</p>}
      <p className="pg-face-read"><Lines text={v.reading} /></p>
      <More plus={v.plus} minus={v.minus} tip={v.tip} />
    </section>
  )
}

/** 한 쪽의 머리 · 몸 — FaceResultPages(한 쪽씩) · 로봇판 책(robot-book.tsx, 두 쪽 펼침)이 같이 쓴다.
 *  zoom: 잰 부위 확대 그림을 쪽에 넣는다(영상판은 족자에 그리므로 data.scroll 이 있으면 뺀다 — 로봇판 책은 늘 넣는다) */
export function facePage(data: FaceResultData, page: number, { zoom: withZoom = !data.scroll, portrait, only }: {
  zoom?: boolean
  /** 로봇판 책 — 부위가 둘인 쪽(一 얼굴 바탕 · 삼정, 二 눈썹 · 미간, 三 눈 · 귀, 四 코 · 인중, 五 입 · 턱)을 하나씩: 0 = 앞 부위, 1 = 뒤 부위(서서 읽기 좋게 글을 크게, 2026-12-09 검토 R1-11 · 아쉬운 점이 들어가 四 · 五도 나눔) */
  only?: 0 | 1
  /** 로봇판 책 — 합성한 동양풍 초상. 그 그림에서 얼굴을 찾았으면(data.scroll) 확대 그림을 초상에서 잘라 보인다(못 찾으면 찍은 사진) */
  portrait?: string
} = {}) {
  const r = data.report
  const art = portrait && data.scroll ? { ...data.scroll, photo: portrait } : null
  const zoom = (part: ZoomPart) => !withZoom ? null : art
    ? <FaceZoom chart={art.chart} photo={art.photo} width={art.width} height={art.height} part={part} report={r} art={{ aspect: part === 'face' || part === 'all' ? 3 : 5 }} />
    : <FaceZoom chart={data.chart} photo={data.photo} width={data.width} height={data.height} part={part} report={r} />
  const titles = ['얼굴 바탕과 삼정', '눈썹과 미간', '눈과 귀', '코와 인중', '입과 턱', '종합 — 그대의 관상']
  const P = (office: OfficeId) => <Part office={office} v={r.offices[office]} hero={r.hero.office === office} classic={r.hero.office === office} />
  const body = <>
      {page === 0 && <>
        {zoom('face')}
        {only !== 1 && <section className="pg-face-part">
          <header><i>{r.shape.zi}字面</i><span>얼굴 바탕 · 五行</span><b>{r.shape.wx}形<small>{r.shape.ko}</small></b></header>
          <p className="pg-face-read"><Lines text={r.shape.reading} /></p>
          <More plus={r.shape.plus} minus={r.shape.minus} tip={r.shape.tip} />
        </section>}
        {only !== 0 && <section className="pg-face-part">
          <header><i>三停</i><span>하늘 · 사람 · 땅</span><b>{r.sanTing.upper != null ? `${r.sanTing.upper} : ` : ''}{r.sanTing.middle} : {r.sanTing.lower}</b></header>
          <p className="pg-face-read"><Lines text={r.sanTing.reading} /></p>
        </section>}
      </>}
      {page === 1 && <>
        {zoom('brow')}
        {only !== 1 && P('brow')}
        {only !== 0 && <Part office="yintang" v={r.yintang} />}
      </>}
      {page === 2 && <>
        {zoom('eye')}
        {only !== 1 && P('eye')}
        {only !== 0 && <Part office="ear" v={r.offices.ear} />}
      </>}
      {page === 3 && <>
        {zoom('nose')}
        {only !== 1 && P('nose')}
        {only !== 0 && r.philtrum && <Part office="philtrum" v={r.philtrum} />}
      </>}
      {page === 4 && <>
        {zoom('mouth')}
        {only !== 1 && P('mouth')}
        {only !== 0 && r.chin && <Part office="chin" v={r.chin} />}
      </>}
      {page === 5 && <>
        <div className="pg-reading-story">
          <b>{r.hero.type?.hanja ?? r.hero.label}</b>
          <span>{r.hero.title}</span>
        </div>
        {/* 주인공 관의 풀이 세 문장은 제 쪽에 이미 있어 — 종합에는 맺는 문장(그래서 …)만, 「그래서」는 떼고 */}
        <p className="pg-face-sum"><Lines text={r.hero.reading.split(/(?<=[.?!])\s+/).filter(Boolean).slice(-1)[0]?.replace(/^그래서\s+/, '') ?? r.hero.reading} /></p>
        <dl className="pg-face-rows">
          <div><dt>{r.palace.hanja}</dt><dd><Lines text={r.palace.reading} /><em className="pg-face-line">{r.palace.advice}</em></dd></div>
          {r.weak && <div data-minus=""><dt>短處</dt><dd><span className="pg-face-line">아쉬운 자리 · {r.weak.part} — {r.weak.name}</span><span className="pg-face-line" data-say={sayKey(r.weak.minus)}>{r.weak.minus}</span></dd></div>}
          {r.liuNian && <div><dt>流年</dt><dd><Lines text={r.liuNian.line} /></dd></div>}
          {r.qiSe && <div><dt>{r.qiSe.hanja}</dt><dd><Lines text={r.qiSe.reading} /><em className="pg-face-line">{r.qiSe.advice}</em></dd></div>}
          <div><dt>行運</dt><dd>행운의 색 {r.lucky.color} · 행운의 물건 {r.lucky.item}</dd></div>
        </dl>
      </>}
  </>
  return {
    className: `pg-result pg-reading-result pg-reading-simple pg-face-result pg-face-page pg-face-page--${page}`,
    title: `${NUM[page]}. ${only != null && page <= 4 ? [['얼굴 바탕', '삼정'], ['눈썹', '미간'], ['눈', '귀'], ['코', '인중'], ['입', '턱']][page][only] : titles[page]}`,
    eyebrow: `관상 풀이 ${page + 1} / ${FACE_RESULT_PAGES} · 얼굴 ${r.measured}곳을 재어 봤어요`,
    body,
  }
}

/** 쪽 하나에 들게 — 줄 간격 · 여백부터 data-tight 1~3 으로 좁히고, 그래도 넘치면(영상판은 글씨가 커서) 단추 줄만 빼고 0.8 까지 줄인다. 자르지 않는다(손금도 쓴다) */
export function fitPanel(panel: HTMLElement) {
  const kids = [...panel.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.classList.contains('pg-actions'))
  delete panel.dataset.tight
  kids.forEach((k) => k.style.removeProperty('zoom'))
  for (let level = 1; level <= 3 && panel.scrollHeight > panel.clientHeight + 1; level++) panel.dataset.tight = String(level)
  let zoom = 1
  for (let i = 0; i < 6 && panel.scrollHeight > panel.clientHeight + 1 && zoom > 0.8; i++) {
    zoom = Math.max(0.8, zoom * (panel.clientHeight / panel.scrollHeight) - 0.01)
    kids.forEach((k) => k.style.setProperty('zoom', zoom.toFixed(3)))
  }
}

export function FaceResultPages({ data, page, setPage, preview, onHome, onPrint }: {
  data: FaceResultData
  page: number
  setPage: (n: number) => void
  /** 왼쪽 그림 칸(영상판은 숨는다) — 인화될 감정서 */
  preview: string
  onHome: () => void
  onPrint: () => void
}) {
  // 한 쪽에 들게 — 얼굴마다 글 길이가 달라 넘치면 줄 간격 · 여백부터 단계로 좁히고, 마지막에만 글씨를 조금 줄인다(data-tight 1~3, face.css)
  const navRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const panel = navRef.current?.closest<HTMLElement>('.pg-panel')
    if (!panel) return
    const fit = () => fitPanel(panel)
    fit()
    document.fonts?.ready.then(fit)
  }, [page, data])
  const view = facePage(data, page)
  const nav = page < FACE_RESULT_PAGES - 1 ? (
    <div className="pg-actions" ref={navRef}>
      <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={page ? () => setPage(page - 1) : onHome}>{page ? <><ChevronLeft size={20} />이전</> : <><Home size={20} />처음으로</>}</button>
      <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setPage(page + 1)}>다음 쪽<ChevronRight size={20} /></button>
    </div>
  ) : (
    <div className="pg-actions" ref={navRef}>
      <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={() => setPage(page - 1)}><ChevronLeft size={20} />이전</button>
      <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={onPrint}><Printer size={20} />인쇄하기</button>
    </div>
  )
  return (
    <Split key={page} className={view.className}
      visual={<div className="pg-print-preview"><img src={preview} alt="인화될 관상 감정서" width={600} height={900} /></div>}>
      <PanelHead title={view.title} eyebrow={view.eyebrow} />
      {view.body}
      {nav}
    </Split>
  )
}
