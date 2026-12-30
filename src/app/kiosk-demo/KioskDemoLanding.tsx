import { ArrowDown, ArrowUpRight, Languages, LayoutGrid, Printer, Smartphone, Sparkles, WandSparkles } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { DemoCleanLinkMaker } from '@/components/demo/DemoCleanLinkMaker'
import { DemoEn, DemoHead, DemoLabel, no2 } from '@/components/demo/DemoHead'
import { DemoSet, DemoVersion } from '@/components/demo/DemoSet'
import { DemoTabs } from '@/components/demo/DemoTabs'
import { DemoStamp } from '@/components/demo/DemoStamp'
import { withVariants } from '@/components/demo/variants'
import { KIOSK_DEMOS, KIOSK_DEMO_NEEDS, kioskDemoCardHref, type KioskDemo } from '@/lib/kiosk/demo'
import './kiosk-demo.css'

// 영업용 데모 랜딩 — 키오스크에서 도는 프로그램을 골라 웹브라우저로 직접 눌러 볼 수 있게 한다.
// 고른 프로그램은 운영 모드 미리보기 주소에 demo=1 을 붙여 새 창으로 연다: 화면에 DEMO 워터마크가 깔린다(KioskWatermark).
// /kiosk-demo/clean?k=… 은 같은 랜딩의 워터마크 없는 판 — 관리자 비밀번호로 만든 기간 있는 서명(k)이 맞을 때만 demo=clean&k=… 로 연다.
// 서명이 없거나 지났으면 기본판(워터마크)으로 보여 주고 알린다. 링크는 바닥글 '관리자 · 워터마크 없는 링크'에서 만든다(src/lib/demo-clean.ts).
// 로케일 라우팅 밖(middleware.ts), 검색 노출 금지 — 링크를 받은 사람만 본다. 설명: docs/kiosk-modes.md '영업용 데모'

/** 주거복지 묶음은 제안서(2026-10-26) 순서 — 전시 둘(TOUCH! · VISION!) 다음 AI 체험 둘(NEXT! · ROOM!) */
const HOUSING_ORDER = ['studio-product', 'studio-vision-wall', 'studio-career', 'studio-housing-scent']
const order = (mode: string) => { const i = HOUSING_ORDER.indexOf(mode); return i < 0 ? 99 : i }

const BASE_COUNT = KIOSK_DEMOS.filter((demo) => !demo.variantOf).length

/** 그 프로그램의 첫 화면(560×996 CSS 크기로 찍어 600×1067 로 줄인 것) */
const screenShot = (mode: string) => `/assets/kiosk-demo/screen-${mode}.webp`
// label · en — 네안데르 사이트처럼 구역마다 번호 라벨과 영어 큰 제목(2026-11-25)
const GROUPS: { id: KioskDemo['group']; label: string; en: string[]; title: string; note: string }[] = [
  { id: 'reading', label: 'AI Reading', en: ['Read me.'], title: 'AI 분석 · 리딩', note: '사진이나 생년월일로 나를 읽어 주는 프로그램' },
  { id: 'studio', label: 'Studio', en: ['Make it yours.'], title: '체험 스튜디오', note: '직접 만들고 꾸며 보는 프로그램' },
  { id: 'preferences', label: 'Taste', en: ['Find your taste.'], title: '취향을 발견하는 시간', note: '음료 · 패션 · 여행 · 향 — 사진 한 장과 내 선택으로 만드는 가이드' },
  { id: 'social', label: 'Together', en: ['You & us.'], title: '나와 우리를 위한 이야기', note: '카메라 체험과 사람별 답변으로 즐기는 케미' },
  { id: 'interactive', label: 'Interactive', en: ['Touch the show.'], title: '터치로 움직이는 전시', note: '빛의 실험 · 문화유산 탐색' },
  { id: 'housing', label: 'Public events', en: ['For the public.'], title: '주거복지 · 공공 행사', note: '2026 대한민국 주거복지대전 AI 체험존 — 제품 인터랙티브 체험관(TOUCH!) · 비전 월(VISION!) · 미래 직업 탐색(NEXT!) · 우리 집 향 처방(ROOM!)' },
]
const FEATURES = [
  { Icon: LayoutGrid, title: '프로그램 전환', text: '관리자 화면에서 키오스크마다 다른 프로그램을 골라 운영합니다.' },
  { Icon: Languages, title: '언어 안내', text: '사주 · 컬러 · 타로 등 기존 10종과 AI 조향사는 5개 언어, 그 밖의 체험은 한국어로 제공합니다.' },
  { Icon: Smartphone, title: '휴대폰으로 받기', text: '체험 스튜디오의 결과는 QR을 찍어 휴대폰에 저장합니다.' },
  { Icon: WandSparkles, title: 'AI 분석 · 합성', text: '새 체험 17종은 사진과 답변을 AI가 함께 보고 풀이하고, 그중 6종은 사진으로 화보 · 오라 · 타임머신 · 포스터 · 룩북을 새로 만듭니다.' },
  { Icon: Printer, title: '영수증 출력', text: '사주 · 컬러 · 타로 · 스킨케어 · 캐리커처 · 명함은 영수증으로도 뽑고, AI 조향사 · 소믈리에는 레시피 · 와인 번호를, 그 밖의 체험은 결과 화면의 인쇄하기 한 번이면 바로 나옵니다.' },
  { Icon: Sparkles, title: '행사 맞춤', text: '첫 화면 문구와 배경, 영수증 문구를 행사에 맞춰 바꿀 수 있습니다.' },
]
const NOTES = [
  '카메라나 마이크를 쓰는 프로그램은 브라우저가 권한을 물을 때 허용해 주세요.',
  'AI가 분석하는 데 3~7초, 사진으로 그림을 새로 만드는 프로그램은 10~20초쯤 걸립니다.',
  '영수증 출력은 프린터가 달린 실제 키오스크에서 동작합니다. 브라우저에서는 미리보기로 보여 줍니다.',
  '영상판은 촬영 · AI · 결과가 기본판과 같고 화면 겉모습만 다릅니다. 영상을 처음 받는 동안(프로그램마다 15~37MB) 잠시 그림으로 보일 수 있습니다.',
  '데모 화면에는 DEMO 워터마크가 표시됩니다. 실제 매장 키오스크에는 표시되지 않습니다.',
]
/** 머리말의 키오스크 한 대 — 화면이 이 차례로 3초마다 바뀐다(움직임 줄이기를 켠 브라우저는 첫 화면에 머문다) */
// 새 체험 다섯(스타 무드 · 코디 · 오라 · 문화유산 · 칵테일)과 기존 다섯을 번갈아 — 칸 수는 kiosk-demo.css 의 30초 순환(10칸)에 맞춘다
const HERO = ['studio-lookalike', 'ai-tarot', 'studio-coord', 'studio-draw', 'studio-aura', 'studio-card', 'studio-heritage', 'ai-color', 'studio-cocktail', 'kwave-2026']
  .map((mode) => KIOSK_DEMOS.find((demo) => demo.mode === mode)!)

/**
 * 매장 키오스크를 정면에서 본 모양 — 그림 파일 없이 코드로 그린다(kiosk-demo.css 의 .kd-kiosk).
 * 실물(2026-09 매장 설치)의 특징만 옮겼다: 검은 몸체 · 크게 둥근 윗모서리 · 가운데 위에 집게로 꽂은 웹캠 · 9:16 화면 · 화면 아래 영수증 구멍이 난 패널(아래로 흐려진다).
 */
export function Kiosk({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={`kd-kiosk${className ? ` ${className}` : ''}`}>
      <span className="kd-kiosk-cam" aria-hidden="true"><i /></span>
      <span className="kd-kiosk-body">
        <span className="kd-kiosk-screen">{children}</span>
        <span className="kd-kiosk-panel" aria-hidden="true"><i /></span>
      </span>
    </span>
  )
}

const demoKey = (demo: KioskDemo) => demo.id ?? demo.mode

/** 프로그램 카드 한 장 — 영상판(lab=video)은 첫 장면 그림, 그 밖은 첫 화면 캡처 */
// 카드는 키오스크 기기 그림 안에 첫 화면(2026-11-25 사용자 지시: 기기 안에 썸네일이 든 형식은 유지)
function KioskCard({ demo, cleanKey, paired = false, no }: { demo: KioskDemo; cleanKey?: string; paired?: boolean; no?: string }) {
  const body = (
    <>
      {paired && <DemoVersion video={Boolean(demo.variantOf)} version={demo.version} />}
      <Kiosk>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={demo.screen ?? screenShot(demo.mode)} alt={`${demo.name} 첫 화면`} width={600} height={1067} loading="lazy" decoding="async" />
        {demo.soon && <span className="demo-soon">준비 중</span>}
      </Kiosk>
      <span className="kd-card-body">
        <span className="kd-tag">{no && <em>{no}</em>}{demo.tag}</span>
        <b>{demo.name}</b>
        <span className="kd-desc">{demo.desc}</span>
        {!demo.soon && <span className="kd-needs">{demo.needs.map((need) => <i key={need}>{KIOSK_DEMO_NEEDS[need]}</i>)}{demo.lab === 'video' && <i>영상 안내</i>}</span>}
        {!demo.soon && <DemoStamp stampKey={`kiosk:${demoKey(demo)}`} />}
        {demo.soon
          ? <span className="kd-open kd-open--soon">영상판 준비 중</span>
          : <span className="kd-open">데모 열기<ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" /></span>}
      </span>
    </>
  )
  // 준비 중 영상판은 누를 수 없다 — 설명은 src/lib/demo-video-soon.ts
  if (demo.soon) return <div className="kd-card kd-card--soon" style={{ '--kd-tone': demo.color } as CSSProperties}>{body}</div>
  return <a className="kd-card" href={kioskDemoCardHref(demo, cleanKey)} target="_blank" rel="noopener" style={{ '--kd-tone': demo.color } as CSSProperties}>{body}</a>
}

/** 랜딩 본문 — 서명(cleanKey)이 맞으면 워터마크 없는 데모 주소(demo=clean&k=…)로 열고 안내 문구에서 워터마크 줄을 뺀다 */
export function KioskDemoLanding({ cleanKey, cleanRejected = false }: { cleanKey?: string; cleanRejected?: boolean }) {
  const clean = Boolean(cleanKey)
  return (
    <div className="kd">
      <DemoTabs current="kiosk" cleanKey={cleanKey} />
      {cleanRejected && (
        <p className="kd-notice" role="status">워터마크 없는 링크가 아니거나 사용 기간이 지났어요. 워터마크가 있는 데모로 보여 드려요 — 새 링크는 담당자에게 요청해 주세요.</p>
      )}
      <header className="kd-top">
        <span className="kd-brand">NEANDER</span>
        <span className="kd-pill">KIOSK DEMO</span>
      </header>

      <main>
        <section className="kd-hero">
          <div className="kd-hero-copy">
            <DemoLabel no="KIOSK">Vertical touch · 1080 × 1920</DemoLabel>
            <DemoEn size="giant" lines={['One kiosk,', `${BASE_COUNT} programs.`]} />
            <h1>키오스크 한 대, 체험 프로그램 {BASE_COUNT}가지</h1>
            <p className="kd-lead">매장과 행사장에 세우는 키오스크에서 그대로 도는 프로그램입니다. 길잡이 인물이 영상 속에서 안내하는 영상판은 기본판 바로 옆에 있어요. 아래에서 골라 직접 눌러 보세요.</p>
            <a className="kd-button" href="#demos">데모 고르기<ArrowDown size={20} strokeWidth={2.2} aria-hidden="true" /></a>
          </div>
          <figure className="kd-hero-stage" aria-label="매장 키오스크에서 프로그램이 바뀌며 도는 모습">
            <Kiosk className="kd-kiosk--hero">
              <span className="kd-cycle" aria-hidden="true">
                {HERO.map((demo, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={demo.mode} src={screenShot(demo.mode)} alt="" width={600} height={1067} decoding="async" fetchPriority={i ? 'low' : 'high'} style={{ '--i': i } as CSSProperties} />
                ))}
              </span>
            </Kiosk>
            <figcaption className="kd-now" aria-hidden="true">
              {HERO.map((demo, i) => <span key={demo.mode} style={{ '--i': i, '--kd-tone': demo.color } as CSSProperties}><b>{demo.tag}</b>{demo.name}</span>)}
            </figcaption>
          </figure>
        </section>

        <div id="demos" className="kd-demos">
          {GROUPS.map((group, gi) => {
            const demos = KIOSK_DEMOS.filter((demo) => demo.group === group.id).sort((a, b) => order(a.mode) - order(b.mode))
            return (
              <section key={group.id} className="kd-group" aria-labelledby={`kd-${group.id}`}>
                <DemoHead id={`kd-${group.id}`} no={no2(gi + 1)} label={group.label} en={group.en} ko={group.title} count={demos.filter((demo) => !demo.variantOf).length} aside={group.note} />
                <ul className="kd-grid">
                  {withVariants(demos, demoKey).map((unit, i) => unit.length === 1
                    ? <li key={demoKey(unit[0])}><KioskCard demo={unit[0]} cleanKey={cleanKey} no={no2(i + 1)} /></li>
                    : (
                      <DemoSet key={demoKey(unit[0])} className="kd-set" no={no2(i + 1)} tag={unit[0].tag} name={unit[0].name} tone={unit[0].color} count={unit.length} soon={unit.slice(1).every((demo) => demo.soon)}>
                        {unit.map((demo) => <KioskCard key={demoKey(demo)} demo={demo} cleanKey={cleanKey} paired />)}
                      </DemoSet>
                    ))}
                </ul>
              </section>
            )
          })}
        </div>

        <section className="kd-features" aria-labelledby="kd-common">
          <DemoHead id="kd-common" no={no2(GROUPS.length + 1)} label="Features" en={['Built in.']} ko="키오스크가 갖춘 기능" />
          <ul>
            {FEATURES.map(({ Icon, title, text }) => (
              <li key={title}>
                <Icon size={26} strokeWidth={1.7} aria-hidden="true" />
                <b>{title}</b>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="kd-notes" aria-labelledby="kd-notes">
          <DemoHead id="kd-notes" no={no2(GROUPS.length + 2)} label="Notes" en={['Before you play.']} ko="데모 이용 안내" />
          <ul>{(clean ? NOTES.filter((note) => !note.includes('워터마크')) : NOTES).map((note) => <li key={note}>{note}</li>)}</ul>
        </section>
      </main>

      <footer className="kd-foot">
        <b>주식회사 네안데르</b>
        {/* 휴대폰에서 누르면 바로 전화가 걸린다 */}
        <a href="tel:02-336-3368">Tel. 02-336-3368</a>
        <a href="tel:010-8507-5121">Mobile. 010-8507-5121</a>
        <span>neander@neander.co.kr</span>
        <DemoCleanLinkMaker />
      </footer>
    </div>
  )
}
