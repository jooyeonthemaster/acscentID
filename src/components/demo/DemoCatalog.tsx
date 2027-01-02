import { ArrowUpRight } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Booth } from '@/app/booth-demo/BoothDemoLanding'
import { Kiosk } from '@/app/kiosk-demo/KioskDemoLanding'
import '@/app/booth-demo/booth-demo.css'
import '@/app/kiosk-demo/kiosk-demo.css'
import { CASES, DEMO_GROUPS, DEV, FEATURED, MORE, updatedOn, type DemoCard, type DemoCase, type DemoOpen, type DemoProgram } from './catalog'
import { DemoCatalogTabs } from './DemoCatalogTabs'
import { DemoCleanLinkMaker } from './DemoCleanLinkMaker'
import './demo-catalog.css'

// 데모 모음집 본문(2026-12-31) — /booth-demo · /kiosk-demo 어느 주소로 들어와도 같은 한 벌. 분류는 catalog.ts.
// 서명(cleanKey)이 맞으면 워터마크 없는 데모 주소로 연다(src/lib/demo-clean.ts).

const DEVICE = { booth: '포토부스', kiosk: '키오스크' } as const
const NOTES = [
  '카메라나 마이크를 쓰는 데모는 브라우저가 권한을 물을 때 허용해 주세요.',
  '포토부스는 가로 화면, 키오스크는 세로 화면에 맞춘 프로그램이에요. 컴퓨터에서 보는 것이 가장 정확해요.',
  'AI 사진은 20~40초쯤 걸려요. 포토부스 데모의 AI 사진은 모두 합쳐 하루에 만들 수 있는 수가 정해져 있어요.',
  '인쇄는 실제 기기에서 나와요. 브라우저에서는 미리보기로 보여 드려요.',
  '데모 화면에는 DEMO 워터마크가 표시돼요. 실제 기기와 인화물에는 없어요.',
]

/** 기기 그림 안의 첫 화면 */
function Device({ card }: { card: DemoCard }) {
  const booth = card.device === 'booth'
  // eslint-disable-next-line @next/next/no-img-element
  const img = <img src={card.screen} alt="" width={booth ? 960 : 600} height={booth ? 540 : 1067} loading="lazy" decoding="async" />
  return <span className={`dc-device dc-device--${card.device}`}>{booth ? <Booth>{img}</Booth> : <Kiosk>{img}</Kiosk>}</span>
}

const openName = (o: DemoOpen) => `${DEVICE[o.device]} ${o.label === '열기' ? '' : o.label}`.trim()

function Featured({ item, cleanKey, nameOf = openName }: { item: DemoProgram; cleanKey?: string; nameOf?: (o: DemoOpen) => string }) {
  const [main, ...rest] = item.opens
  return (
    <li className="dc-card" data-g={item.group} style={{ '--dc-tone': main.color } as CSSProperties}>
      <a className="dc-main" href={main.href(cleanKey)} target="_blank" rel="noopener" aria-label={`${item.name} ${openName(main)} 데모 열기`}>
        <Device card={main} />
        <span className="dc-name">{item.name}</span>
        <span className="dc-desc">{item.desc}</span>
      </a>
      <span className="dc-opens">
        <a className="dc-open dc-open--main" href={main.href(cleanKey)} target="_blank" rel="noopener">{nameOf(main)}<ArrowUpRight size={15} strokeWidth={2.2} aria-hidden="true" /></a>
        {rest.map((o) => <a key={o.ref} className="dc-open" href={o.href(cleanKey)} target="_blank" rel="noopener">{nameOf(o)}</a>)}
      </span>
      <small className="dc-date">업데이트 {updatedOn(item.opens)}</small>
    </li>
  )
}

function Small({ item, cleanKey }: { item: DemoProgram; cleanKey?: string }) {
  const [main, ...rest] = item.opens
  return (
    <li className="dc-small" data-g={item.group} title={item.desc}>
      <a className="dc-small-main" href={main.href(cleanKey)} target="_blank" rel="noopener">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <span className={`dc-thumb dc-thumb--${main.device}`}><img src={main.screen} alt="" width={96} height={96} loading="lazy" decoding="async" /></span>
        <span className="dc-small-text"><b>{item.name}</b><small>{DEVICE[main.device]}</small></span>
      </a>
      {rest.map((o) => <a key={o.ref} className="dc-open" href={o.href(cleanKey)} target="_blank" rel="noopener">{o.label}</a>)}
    </li>
  )
}

function Case({ item, cleanKey }: { item: DemoCase; cleanKey?: string }) {
  const [main] = item.opens
  return (
    <li className="dc-case">
      <a className="dc-case-shot" href={main.href(cleanKey)} target="_blank" rel="noopener" aria-label={`${item.name} 데모 열기`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={main.screen} alt="" width={960} height={540} loading="lazy" decoding="async" />
      </a>
      <div className="dc-case-body">
        <h3>{item.name}</h3>
        <p className="dc-case-meta">{item.meta}</p>
        <p className="dc-desc">{item.desc}</p>
        <span className="dc-opens">
          {item.opens.map((o, i) => <a key={o.ref} className={`dc-open${i ? '' : ' dc-open--main'}`} href={o.href(cleanKey)} target="_blank" rel="noopener">{o.label}</a>)}
        </span>
        <small className="dc-date">업데이트 {updatedOn(item.opens)}</small>
      </div>
    </li>
  )
}

export function DemoCatalog({ cleanKey, cleanRejected = false }: { cleanKey?: string; cleanRejected?: boolean }) {
  return (
    <div className="dc">
      {cleanRejected && <p className="dc-notice" role="status">워터마크 없는 링크가 아니거나 사용 기간이 지났어요. 워터마크가 있는 데모로 보여 드려요. 새 링크는 담당자에게 요청해 주세요.</p>}
      <header className="dc-top">
        <span className="dc-brand">NEANDER</span>
        <h1>AI 체험 데모</h1>
        <p>행사장과 매장에서 쓰는 포토부스 · 키오스크 프로그램이에요. 골라서 직접 눌러 보세요.</p>
      </header>
      <main>
        <DemoCatalogTabs
          filters={[{ id: 'all', label: '전체' }, ...DEMO_GROUPS]}
          counts={{ programs: FEATURED.length + MORE.length, cases: CASES.length, dev: DEV.length }}
          programs={(
            <>
              <section aria-labelledby="dc-featured">
                <div className="dc-head"><h2 id="dc-featured">대표 프로그램</h2><p>길잡이가 영상 속에서 안내하는 영상판이 있어요.</p></div>
                <ul className="dc-grid">{FEATURED.map((item) => <Featured key={item.id} item={item} cleanKey={cleanKey} />)}</ul>
              </section>
              <section className="dc-more" aria-labelledby="dc-more">
                <div className="dc-head"><h2 id="dc-more">더 많은 프로그램</h2><p>행사 성격에 맞춰 바로 고를 수 있어요.</p></div>
                {DEMO_GROUPS.map((g) => (
                  <div key={g.id} className="dc-row" data-g={g.id}>
                    <h3>{g.label}</h3>
                    <ul>{MORE.filter((item) => item.group === g.id).map((item) => <Small key={item.id} item={item} cleanKey={cleanKey} />)}</ul>
                  </div>
                ))}
              </section>
            </>
          )}
          cases={(
            <section aria-labelledby="dc-case-title">
              <div className="dc-head"><h2 id="dc-case-title">행사 사례</h2><p>행사와 브랜드에 맞춰 화면 · 이야기 · 인화물을 바꾼 버전이에요.</p></div>
              <ul className="dc-cases">{CASES.map((item) => <Case key={item.id} item={item} cleanKey={cleanKey} />)}</ul>
            </section>
          )}
          dev={(
            <section aria-labelledby="dc-dev-title">
              <div className="dc-head"><h2 id="dc-dev-title">개발중</h2><p>아직 만들고 있는 프로그램이에요. 이름과 화면이 바뀔 수 있어요.</p></div>
              <ul className="dc-grid">{DEV.map((item) => <Featured key={item.id} item={item} cleanKey={cleanKey} nameOf={(o) => o.label} />)}</ul>
            </section>
          )}
        />
        <section className="dc-notes" aria-labelledby="dc-notes">
          <h2 id="dc-notes">이용 안내</h2>
          <ul>{NOTES.filter((note) => !cleanKey || !note.includes('워터마크')).map((note) => <li key={note}>{note}</li>)}</ul>
        </section>
      </main>
      <footer className="dc-foot">
        <b>주식회사 네안데르</b>
        <a href="tel:02-336-3368">02-336-3368</a>
        <a href="tel:010-8507-5121">010-8507-5121</a>
        <span>neander@neander.co.kr</span>
        <DemoCleanLinkMaker />
      </footer>
    </div>
  )
}
