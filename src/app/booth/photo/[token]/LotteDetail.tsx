// 롯데시네마 cine SALON 「자세한 결과지」(?v=l, 2026-12-30 사용자 — 인화지 QR 아래 「자세히 보기」로 들어오면 사주 · 손금 보고서).
// 부스가 올린 풀이 데이터(사진 토큰-r1, src/lib/booth/programs/lotte-report.ts)를 펼친다. 인화지에 쓴 한 줄은 굵게, 그 근거와 더 자세한 말을 아래에.
// 크림 엽서 바탕 · 브랜드 빨강(#992B2F) · 금줄(#BD9B6A) — ReportList look 'salon' 과 같은 결.
import { FG_ELEMENT_HANJA, FG_ELEMENT_WORD } from '@/lib/funground/saju-reading'
import { LINE_NAMES, type Classic } from '@/lib/booth/programs/palm-reading'
import { DAY_MASTER } from '@/lib/booth/programs/reading'
import { LOTTE_NATURE, LOTTE_YEAR, lotteLuckyOf } from '@/lib/booth/programs/lotte-saju-lines'
import { ELEMENT_PLAIN, PALM_LINE_ORDER, PALM_LINE_PLAIN, SIPSEONG_PLAIN, YONGSIN_PLAIN, type LotteReport } from '@/lib/booth/programs/lotte-report'

const RED = 'text-[#992b2f]'

function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="w-full max-w-md scroll-mt-6 text-left">
      <p className="text-xs font-bold tracking-[0.3em] text-[#bd9b6a]">{kicker}</p>
      <h2 className={`mt-1 text-2xl font-black break-keep ${RED}`}>{title}</h2>
      <div className="mt-2 h-px w-16 bg-[#bd9b6a]" />
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  )
}

function Card({ label, head, children, hot = false }: { label: string; head?: string; children: React.ReactNode; hot?: boolean }) {
  return (
    <article className={`rounded-2xl border px-5 py-5 shadow-[0_2px_10px_rgba(80,40,30,0.06)] ${hot ? 'border-[#992b2f]/40 bg-[#fff8ef]' : 'border-[#e6d6bd] bg-[#fffaf3]'}`}>
      <p className="text-sm font-bold text-[#bd9b6a]">{label}</p>
      {head && <p className="mt-1 text-xl font-black leading-snug text-[#3b2622] break-keep">{head}</p>}
      <div className="mt-3 flex flex-col gap-3 text-[17px] leading-relaxed text-[#4a332c] break-keep">{children}</div>
    </article>
  )
}

/** 인화지에 쓴 한 줄 — 굵게, 금빛 왼쪽 선 */
function Printed({ text }: { text: string }) {
  return <p className="border-l-4 border-[#bd9b6a] pl-3 font-bold text-[#3b2622]">{text}</p>
}

function Chips({ items }: { items: string[] }) {
  if (!items.length) return null
  return (
    <ul className="flex flex-wrap gap-2" aria-label="잰 것">
      {items.map((t) => <li key={t} className="rounded-full bg-[#f1e3cc] px-3 py-1 text-sm font-semibold text-[#6b4f44]">{t}</li>)}
    </ul>
  )
}

function Quote({ c }: { c?: Classic }) {
  if (!c) return null
  return (
    <figure className="rounded-xl bg-[#f6ead7] px-4 py-3">
      <blockquote className="text-lg tracking-wide text-[#3b2622]" lang="zh-Hant">{c.text}</blockquote>
      <figcaption className="mt-1 text-sm text-[#6b4f44]">「{c.ko}」 — {c.src}</figcaption>
    </figure>
  )
}

const others = (all: readonly string[], shown: string) => all.filter((x) => x !== shown)

export default function LotteDetail({ report }: { report: LotteReport }) {
  const s = report.saju
  const dm = DAY_MASTER[s.dayMaster.gan]
  const year = LOTTE_YEAR[s.sipseong]
  const el = s.dayMaster.element
  const lucky = lotteLuckyOf(s.yongsin)
  const [nature, yearLine, caution] = s.story.lines
  const palm = report.palm
  const r = palm?.report
  return (
    <div className="flex w-full flex-col items-center gap-12">
      {/* 한눈에 — 인화지 큰 글씨 두 개 */}
      <div className="w-full max-w-md rounded-2xl bg-[#81292b] px-5 py-6 text-left text-[#f8efe4] shadow-xl">
        <p className="text-xs font-bold tracking-[0.3em] text-[#e3cb9c]">한눈에 보기</p>
        <p className="mt-3 text-sm text-[#e3cb9c]">2027 정미년 사주</p>
        <p className="text-2xl font-black break-keep">{s.story.keyword}</p>
        <p className="text-base text-[#f8efe4]/85 break-keep">{s.story.title}</p>
        {palm && <>
          <p className="mt-4 text-sm text-[#e3cb9c]">손금</p>
          <p className="text-2xl font-black break-keep">{palm.keyword}</p>
          <p className="text-base text-[#f8efe4]/85 break-keep">{palm.title}</p>
        </>}
      </div>

      <Section id="saju" kicker="SAJU · 2027 丁未年" title="사주 풀이">
        <Card label="사주란">
          <p>태어난 해 · 달 · 날 · 시를 하늘의 기운(천간)과 땅의 기운(지지) 두 글자씩으로 적은 것이에요. 그중 <b>태어난 날의 위 글자(일간)</b>가 「나」를 뜻해요.</p>
          <div className="flex justify-center gap-3 py-1" role="table" aria-label="사주 기둥">
            {s.pillars.filter((p) => p.hanja).map((p) => {
              const hot = p.label === '일주'
              return (
                <div key={p.label} className="flex flex-col items-center gap-1" role="cell">
                  <span className={`flex h-[104px] w-14 flex-col items-center justify-center rounded-lg text-3xl leading-tight ${hot ? 'bg-[#e8c480] text-[#2a160f]' : 'bg-[#efe2cc] text-[#3b2622]'}`} style={{ fontFamily: 'serif' }}>
                    <span>{p.hanja![0]}</span><span>{p.hanja![1]}</span>
                  </span>
                  <span className="text-sm font-semibold text-[#6b4f44]">{p.label}</span>
                </div>
              )
            })}
          </div>
          <p className="text-sm text-[#6b4f44]">{s.isThreePillar ? '태어난 시간을 몰라 세 기둥으로 봤어요. ' : ''}{s.zodiac}띠 · 일간 {s.dayMaster.hanja}({FG_ELEMENT_WORD[el]})</p>
        </Card>

        <Card label="나의 기운 · 성향" head={`${s.dayMaster.hanja} ${FG_ELEMENT_WORD[el]}(${FG_ELEMENT_HANJA[el]}) — ${dm.image}`} hot>
          {nature && <Printed text={nature} />}
          <p>{ELEMENT_PLAIN[el]}</p>
          <p><b className={RED}>강점</b> {dm.good}</p>
          <p><b className={RED}>약점</b> {dm.weak}</p>
          <p className="text-[15px] text-[#6b4f44]">같은 기운을 이렇게도 말해요 · {others(LOTTE_NATURE[s.dayMaster.gan], nature ?? '').slice(0, 2).join(' ')}</p>
        </Card>

        <Card label={`2027년 흐름 · ${s.sipseong}(${year.hanja})`} head={`${s.story.keyword} · ${year.title}`} hot>
          {yearLine && <Printed text={yearLine} />}
          <p>2027년은 정미년(丁未年)이에요. 해의 위 글자 丁(불)이 내 일간에게 어떤 관계인지로 한 해를 봐요.</p>
          <p>{SIPSEONG_PLAIN[s.sipseong]}</p>
          <ul className="list-disc pl-5">
            {others(year.year, yearLine ?? '').map((t) => <li key={t}>{t}</li>)}
          </ul>
        </Card>

        <Card label="조심할 점">
          {caution && <Printed text={caution} />}
          <ul className="list-disc pl-5">
            {others(year.caution, caution ?? '').map((t) => <li key={t}>{t}</li>)}
          </ul>
        </Card>

        <Card label="힘이 되는 기운 · 행운" head={`${FG_ELEMENT_WORD[s.yongsin]}(${FG_ELEMENT_HANJA[s.yongsin]}) · ${lucky.color} · ${lucky.item}`}>
          <p>내 사주에서 모자라 채워 주면 좋은 기운이에요. {YONGSIN_PLAIN[s.yongsin]}</p>
          {s.story.wish && <p className="font-bold text-[#3b2622]">새해 한마디 · {s.story.wish}</p>}
        </Card>
      </Section>

      <Section id="palm" kicker="PALMISTRY" title="손금 풀이">
        {!palm || !r ? (
          <Card label="손금"><p>이번에는 손금을 읽지 못했어요. 인화한 결과지에 손바닥 사진이 들어 있어요.</p></Card>
        ) : <>
          <Card label="한눈에" head={`${palm.keyword} · ${palm.title}`} hot>
            {palm.said.map((x) => <p key={x.label}><b className={RED}>{x.label}</b> {x.text}</p>)}
            {palm.random && <p className="text-[15px] text-[#6b4f44]">손바닥 선을 다 재지 못해, 손 모양에 맞는 일반 풀이로 채웠어요.</p>}
          </Card>
          {PALM_LINE_ORDER.map((id) => {
            const v = r.lines[id]
            const hero = r.hero.line === id
            return (
              <Card key={id} label={`${LINE_NAMES[id].ko} ${LINE_NAMES[id].hanja}${hero ? ' · 가장 뚜렷' : ''}`} head={v.type} hot={hero}>
                <p className="text-[15px] text-[#6b4f44]">{PALM_LINE_PLAIN[id]}</p>
                <Chips items={v.why} />
                <p>{v.reading}</p>
                {v.plus && <p><b className={RED}>잘 맞는 일</b> {v.plus}</p>}
                {v.tip && <p><b className={RED}>새해</b> {v.tip}</p>}
                <Quote c={v.classic} />
              </Card>
            )
          })}
          <Card label={`손 모양 · ${r.shape.hanja}`} head={r.shape.ko}>
            <Chips items={r.shape.why} />
            <p>{r.shape.reading}</p>
            {r.shape.plus && <p><b className={RED}>잘 맞는 일</b> {r.shape.plus}</p>}
            {r.shape.tip && <p><b className={RED}>새해</b> {r.shape.tip}</p>}
            <Quote c={r.shape.classic} />
          </Card>
          <Card label="손가락">
            {([['엄지', r.fingers.thumb], ['검지 · 약지', r.fingers.indexRing], ['새끼손가락', r.fingers.little]] as const).map(([name, v]) => (
              <div key={name}>
                <p className="font-bold text-[#3b2622]">{name} · {v.type}</p>
                <p>{v.reading}</p>
              </div>
            ))}
          </Card>
          <Card label="아쉬운 자리" head={`${r.weak.part} · ${r.weak.name}`}>
            <p>{r.weak.minus}</p>
          </Card>
          <Card label="맺음" head={`행운 · ${r.lucky.color} · ${r.lucky.item}`}>
            <p>{r.closing}</p>
            <Quote c={r.closingClassic} />
          </Card>
        </>}
      </Section>

      <p className="max-w-md px-2 text-sm leading-relaxed text-[#8a6d5f] break-keep">
        사주 · 손금 풀이는 전통 명리 · 수상학의 일반적인 해석을 쉬운 말로 옮긴 것이에요. 새해를 즐겁게 시작하는 재미로 봐 주세요.
      </p>
    </div>
  )
}
