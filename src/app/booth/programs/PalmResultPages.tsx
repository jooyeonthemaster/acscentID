'use client'

// PALM! 손금 — 결과를 책장 넘기듯 아홉 쪽으로 푼다(2026-12-08 사용자 지시: 관상처럼 내 손금 분석을 적어도 세 단계로 화면에서
// → 「쪽수를 늘려서라도 읽기 편안하게」 → 「관상(FaceResultPages)을 참고해 서로 통일감 있게」).
//   一 손 모양 · 二 엄지 · 三 검지와 약지 · 四 새끼손가락 · 五 생명선 · 六 두뇌선 · 七 감정선 · 八 운명선 · 九 종합
//   쪽마다 관상 부위 칸과 같은 차례 — 머리줄(한자 · 이름 · 유형) → 잰 값(옅은 한 줄) → 옛 책 한 줄 → 풀이 세 문장(생김새 → 뜻 → 그래서)
//   → 잘 맞는 일 · 새해 한마디(붉은 띠 상자) → 서양 수상학 한 줄. 손금은 그 자리만 그은 내 손 사진을 머리줄 옆에 둔다.
//   문장이 끝난 줄에 남은 자리가 적으면 다음 문장은 새 줄에서 시작한다(Sentences, 사용자 지시: 줄넘김이 자연스럽게).
//   종합 → 「새해 손금 카드」(영상판은 족자, 기본판은 카드 고르기)
// 글은 「…」로 자르지 않는다 · 뱃지 · 영어를 쓰지 않는다(사용자 지시) — 넘치면 줄 간격부터 단계로 좁힌다(data-tight, 관상과 같다).
// 쪽마다 새 Split(key) — 영상판에서는 같은 장면 안에서 표지가 덮였다 열리며 쪽이 넘어간다(관상 FaceResultPages 와 같다).

import { Fragment, useLayoutEffect, useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Home } from 'lucide-react'
import { keywordOf, LINE_NAMES, type LineKey, type PalmReport, type PalmVerdict } from '@/lib/booth/programs/palm-reading'
import { fitPanel } from './FaceResultPages'
import { PalmZoom } from './PalmChart'
import type { PalmScan } from './palm-scan'
import { sayKey } from './robot-say'
import { PanelHead, Split } from './ui'

export interface PalmResultData { report: PalmReport; scan: PalmScan; photo: string }

type Hot = Parameters<typeof PalmZoom>[0]['hot']

/** 쪽 차례 — 제목 · 어디를 보는지(손금 쪽만 — 손 모양 · 손가락은 풀이 둘째 문장이 말한다) · 사진에 그을 자리 */
const PAGES: { num: string; title: string; about?: string; hot?: Hot }[] = [
  { num: '一', title: '손 모양', hot: ['hand'] },
  { num: '二', title: '엄지', hot: ['hand'] },
  { num: '三', title: '검지와 약지', hot: ['hand'] },
  { num: '四', title: '새끼손가락', hot: ['hand'] },
  { num: '五', title: '생명선', about: '엄지두덩을 감싸고 내려가는 선이에요. 길이로 수명을 보지 않아요.', hot: ['life'] },
  { num: '六', title: '두뇌선', about: '손바닥 가운데를 가로지르는 선이에요.', hot: ['head'] },
  { num: '七', title: '감정선', about: '손가락 바로 아래를 가로지르는 선이에요.', hot: ['heart'] },
  { num: '八', title: '운명선', about: '손목에서 가운뎃손가락 쪽으로 오르는 세로 선이에요. 옅은 사람도 많아요.', hot: ['fate'] },
  { num: '九', title: '종합 — 그대의 손금' },
]
export const PALM_RESULT_PAGES = PAGES.length

/** 「인용」과 바로 붙은 토씨는 한 덩어리로 — 」 뒤에서 줄이 갈려 「…」 / 로 처럼 토씨만 다음 줄로 가지 않게 */
function quoted(text: string): ReactNode {
  const bits = text.split(/(「[^」]*」[^\s.,]*)/)
  return bits.length === 1 ? text : bits.map((b, i) => (i % 2 ? <span key={i} className="pg-palm-nobr">{b}</span> : b))
}

/** 문장마다 끊어 두고, 앞 문장이 끝난 줄에 남은 자리가 적으면(줄 너비의 35% 미만) 다음 문장을 새 줄에서 시작한다.
 *  책 표지가 열리는 동안(3D 회전)은 잰 값이 틀어지니 글꼴이 들어온 뒤 · 표지가 다 열린 뒤에 다시 잰다. */
function Sentences({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const parts = text.split(/(?<=[.!?])\s+/)
  useLayoutEffect(() => {
    const box = ref.current
    const host = box?.parentElement
    if (!box || !host) return
    const fit = () => {
      const brs = Array.from(box.querySelectorAll<HTMLElement>(':scope > br'))
      brs.forEach((b) => b.removeAttribute('data-on'))
      const spans = Array.from(box.querySelectorAll<HTMLElement>(':scope > span'))
      spans.slice(0, -1).forEach((sp, i) => {
        const hr = host.getBoundingClientRect()
        const rects = sp.getClientRects()
        const end = rects[rects.length - 1]
        if (!end || hr.width <= 0) return
        if ((hr.right - end.right) / hr.width < 0.35) brs[i]?.setAttribute('data-on', '')
      })
    }
    fit()
    const timers = [400, 1200].map((ms) => window.setTimeout(fit, ms))
    void document.fonts?.ready.then(fit)
    const ro = new ResizeObserver(fit)
    ro.observe(host)
    return () => { timers.forEach((t) => window.clearTimeout(t)); ro.disconnect() }
  }, [text])
  return (
    <span ref={ref} className="pg-palm-sentences">
      {parts.map((p, i) => <Fragment key={i}>{i > 0 && <br />}<span data-say={sayKey(p)}>{quoted(p)}{i < parts.length - 1 ? ' ' : ''}</span></Fragment>)}
    </span>
  )
}

/** 한 쪽에 들게 — 손마다 글 길이가 달라 넘치면 줄 간격 · 여백부터 단계로 좁히고, 마지막에만 글씨를 조금 줄인다(관상과 같은 data-tight 1~3, palm.css). 자르지 않는다 */
function FitGuard({ page }: { page: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    const panel = ref.current?.closest<HTMLElement>('.pg-panel')
    if (!panel) return
    const fit = () => fitPanel(panel)
    fit()
    const timers = [500, 1300].map((ms) => window.setTimeout(fit, ms))
    void document.fonts?.ready.then(fit)
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [page])
  return <span ref={ref} hidden />
}

/** 잘 맞는 일 · 아쉬운 점 · 새해 한마디(관상 More 와 같은 붉은 띠 상자 · 아쉬운 점은 2026-12-09 객관적인 풀이) */
function More({ plus, minus, tip }: { plus?: string; minus?: string; tip?: string }) {
  if (!plus && !minus && !tip) return null
  return (
    <dl className="pg-palm-more">
      {plus && <div><dt>잘 맞는 일</dt><dd>{plus}</dd></div>}
      {minus && <div data-minus=""><dt>아쉬운 점</dt><dd data-say={sayKey(minus)}>{minus}</dd></div>}
      {tip && <div><dt>새해 한마디</dt><dd><Sentences text={tip} /></dd></div>}
    </dl>
  )
}

type Reading = Pick<PalmVerdict, 'type' | 'why' | 'classic' | 'western' | 'reading' | 'plus' | 'tip' | 'minus'>

/** 한 칸 — 관상 부위 칸과 같은 차례: [사진 | 머리줄 · 어디 · 잰 값] → 옛 책 → 풀이 → 잘 맞는 일 · 새해 한마디 → 서양 수상학 */
function Part({ mark, markClass, sub, v, hero = false, photo, about }: { mark: string; markClass?: string; sub: string; v: Reading; hero?: boolean; photo?: ReactNode; about?: string }) {
  return (
    <section className="pg-palm-part" data-hero={hero || undefined}>
      <div className="pg-palm-head">
        {photo}
        <div className="pg-palm-headtext">
          <header>
            <i className={markClass}>{mark}</i>
            <span>{sub}</span>
            <b>{v.type}</b>
          </header>
          {about && <p className="pg-palm-about">{about}</p>}
          {v.why.length > 0 && <p className="pg-palm-observe">{v.why.map((w, i) => <Fragment key={w}>{i > 0 && ' '}<span>{i === 0 ? '잰 값 · ' : ''}{w}{i < v.why.length - 1 ? ' ·' : ''}</span></Fragment>)}</p>}
        </div>
      </div>
      {v.classic && <p className="pg-palm-classic"><q>{v.classic.text}</q> <span>{v.classic.ko}</span></p>}
      <p className="pg-palm-read"><Sentences text={v.reading} /></p>
      <More plus={v.plus} minus={v.minus} tip={v.tip} />
      {v.western && <p className="pg-palm-west"><b>서양 수상학</b> <Sentences text={v.western} /></p>}
    </section>
  )
}

/** 한 쪽의 머리 · 몸 — PalmResultPages(한 쪽씩) · 로봇판 책(robot-book.tsx, 두 쪽 펼침)이 같이 쓴다 */
export function palmPage(data: PalmResultData, page: number) {
  const r = data.report
  const def = PAGES[page] ?? PAGES[0]
  const handName = r.hand === 'left' ? '왼손' : r.hand === 'right' ? '오른손' : '손'
  /** 쪽마다 [사진 옆에 놓일 첫 칸, 그 아래 칸] */
  const photo = def.hot ? <PalmZoom scan={data.scan} photo={data.photo} hot={def.hot} /> : null
  const line = (id: LineKey) => <Part key={id} mark={LINE_NAMES[id].hanja} markClass={`pg-palm-mark--${id}`} sub={`${LINE_NAMES[id].ko} · ${LINE_NAMES[id].sancai}`} v={r.lines[id]} hero={r.hero.line === id} photo={photo} about={def.about} />
  // 종합 — 관상 六 쪽과 같은 차례: 큰 글자(주인공 손금의 한 낱말) · 주인공 → 맺는 문장 → 줄마다 한 줄 → 행운 → 맺음
  const heroLast = r.hero.reading.split(/(?<=[.?!])\s+/).filter(Boolean)
  const heroSum = (heroLast[r.hero.line === 'head' ? 2 : heroLast.length - 1] ?? r.hero.reading).replace(/^그래서\s+/, '')
  const body: ReactNode[] = [
    <Part key="shape" mark={r.shape.hanja} sub="손 모양" v={{ ...r.shape, type: r.shape.ko }} photo={photo} about={def.about} />,
    <Part key="thumb" mark="拇" sub="엄지" v={r.fingers.thumb} photo={photo} about={def.about} />,
    <Part key="index" mark="食" sub="검지 · 약지" v={r.fingers.indexRing} photo={photo} about={def.about} />,
    <Part key="little" mark="小" sub="새끼손가락" v={r.fingers.little} photo={photo} about={def.about} />,
    line('life'), line('head'), line('heart'), line('fate'),
    <Fragment key="sum">
      <div className="pg-reading-story pg-palm-story">
        <b>{keywordOf(r.hero.key) || r.hero.type}</b>
        <span>{r.hero.title}</span>
      </div>
      <p className="pg-palm-sum"><Sentences text={heroSum} /></p>
      <dl className="pg-palm-rows">
        <div><dt>{r.shape.hanja}</dt><dd><b>{r.shape.ko}</b><span>{keywordOf(r.shape.key)}</span></dd></div>
        {(['life', 'head', 'heart', 'fate'] as const).filter((id) => id !== r.hero.line).map((id) => (
          <div key={id}><dt>{LINE_NAMES[id].hanja}</dt><dd><b>{r.lines[id].type}</b><span>{keywordOf(r.lines[id].key)}</span></dd></div>
        ))}
        <div data-minus=""><dt>短處</dt><dd><b>아쉬운 자리 · {r.weak.part}</b><span data-say={sayKey(r.weak.minus)}>{r.weak.minus}</span></dd></div>
        <div><dt>行運</dt><dd>행운의 색 {r.lucky.color} · 행운의 물건 {r.lucky.item}</dd></div>
      </dl>
      <p className="pg-palm-closing"><Sentences text={r.closing} /><small><q>{r.closingClassic.text}</q> {r.closingClassic.ko}</small></p>
      <p className="pg-palm-note">세 큰 줄은 태어나기 전에 생겨요 · 생명선 길이는 수명과 관계없어요 · 건강 · 인연은 보지 않았어요</p>
    </Fragment>,
  ]
  return {
    className: `pg-result pg-reading-result pg-palm-result pg-palm-page pg-palm-page--${page}${def.hot ? ' pg-palm-page--one' : ''}`,
    title: `${def.num}. ${def.title}`,
    eyebrow: `손금 풀이 ${page + 1} / ${PALM_RESULT_PAGES} · ${handName} ${r.measured}곳을 재어 봤어요`,
    body: body[page] ?? body[0],
  }
}

export function PalmResultPages({ data, page, setPage, onHome, onCard }: {
  data: PalmResultData
  page: number
  setPage: (n: number) => void
  onHome: () => void
  /** 마지막 쪽 다음 — 새해 손금 카드(족자 · 카드 고르기) */
  onCard: () => void
}) {
  const last = page >= PALM_RESULT_PAGES - 1
  const view = palmPage(data, page)
  return (
    <Split key={page} className={view.className} visual={<div />}>
      <PanelHead title={view.title} eyebrow={view.eyebrow} />
      {view.body}
      <FitGuard page={page} />
      <div className="pg-actions">
        <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={page ? () => setPage(page - 1) : onHome}>{page ? <><ChevronLeft size={20} />이전</> : <><Home size={20} />처음으로</>}</button>
        <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={last ? onCard : () => setPage(page + 1)}>{last ? '손금 감정서 보기' : '다음 쪽'}<ChevronRight size={20} /></button>
      </div>
    </Split>
  )
}
