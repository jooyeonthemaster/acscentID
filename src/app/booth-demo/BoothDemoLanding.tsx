import { ArrowDown, ArrowUpRight, Camera, Clapperboard, Languages, Printer, QrCode, Sparkles, WandSparkles } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { DemoCleanLinkMaker } from '@/components/demo/DemoCleanLinkMaker'
import { DemoEn, DemoHead, DemoLabel, no2 } from '@/components/demo/DemoHead'
import { DemoSet, DemoVersion } from '@/components/demo/DemoSet'
import { DemoTabs } from '@/components/demo/DemoTabs'
import { DemoStamp } from '@/components/demo/DemoStamp'
import { withVariants } from '@/components/demo/variants'
import { BOOTH_DEMO_NEEDS, boothDemoCardHref, type BoothDemo } from '@/lib/booth/demo'
import { LANDING_DEMOS, type LandingDemo } from './landing-demos'
import './booth-demo.css'

// 영업용 포토부스 데모 랜딩 — 키오스크 데모(/kiosk-demo)와 같은 방식. 고른 프로그램을 /booth?mode=…&demo=1 로 새 창에 연다:
// 매장 기기 설정을 건드리지 않고, 이용권·촬영 기록·관리자 창 없이, 화면에 DEMO 워터마크(BoothWatermark).
// /booth-demo/clean?k=… 은 같은 랜딩의 워터마크 없는 판 — 관리자 비밀번호로 만든 기간 있는 서명(k)이 맞을 때만 demo=clean&k=… 로 연다.
// 서명이 없거나 지났으면 기본판(워터마크)으로 보여 주고 알린다. 링크는 바닥글 '관리자 · 워터마크 없는 링크'에서 만든다(src/lib/demo-clean.ts).
// AI 아이돌 사진은 진짜로 만든다(1분 3장·하루 40장 상한 — src/lib/booth/demo-server.ts).
// 로케일 라우팅 밖(middleware.ts), 검색 노출 금지 — 링크를 받은 사람만 본다. 설명: docs/photobooth-demo.md

/** 주거복지 묶음은 최종 견적(2026-12-07 16판) 셋 먼저 — 토정비결 · 입주 기념사진 · 미래가족, 그다음 HOME FIT! · 제안서(2026-10-26)의 2046 · 과거로의 여행.
 *  펀그라운드 묶음은 첫 화면 다음 견적 차례(COLOR! · NEXT! · FORTUNE! · FUTURE NEWS! · DREAM! · CHEESE!) — 목록 차례 그대로 */
const HOUSING_ORDER = ['housing-tojeong', 'housing-movein', 'housing-family', 'housing-policy', 'housing-2046', 'history']
/** AI 사진 묶음 맨 위 — 사주 · 관상 · 손금(2026-12-08 사용자 지시: 한 행사용으로 나누지 말고 AI 사진 프로그램 안 맨 위로) */
const READING_ORDER = ['nh-saju', 'nh-face', 'nh-palm']
const ORDER = [...READING_ORDER, ...HOUSING_ORDER]
const order = (mode: string) => { const i = ORDER.indexOf(mode); return i < 0 ? 99 : i }

// label · en — 네안데르 사이트처럼 구역마다 번호 라벨과 영어 큰 제목(2026-11-25)
const GROUPS: { id: BoothDemo['group']; label: string; en: string[]; title: string; short: string; note: string }[] = [
  { id: 'photo', label: 'AI Photo', en: ['One shot, new look.'], title: 'AI 사진 프로그램', short: 'AI 사진', note: '사주 · 관상 · 손금, 런웨이 · 패션 타임머신 · 졸업 · 한복 · 웨딩 · 초상화 · 캐리커처 — 한 컷을 찍으면 프로그램마다 다른 화면과 인화 디자인으로 AI 사진을 만들어 4×6 인화와 QR로 줍니다' },
  { id: 'housing', label: 'Public events', en: ['For the public.'], title: '주거복지 · 공공 행사', short: '주거복지', note: '2026 대한민국 주거복지대전 AI 체험존 — AI 토정비결(로봇 부스) · 입주 기념사진 · 미래가족 상상, 그리고 나의 주거 처방전 · 2046 미래 도시 주민 카드 · 과거로의 여행. 4×6으로 인화하고 QR로 받습니다' },
  { id: 'video', label: 'Video', en: ['Roll the film.'], title: '영상 프로그램', short: '영상', note: '15초 뮤직비디오와 사진 5~20장으로 만드는 추억 영상(부스에서 편집해 QR로 받는 편집 영상), 그리고 길잡이 인물이 영상 속에서 안내하는 영상판 포토 프로그램 — 나중 박사의 타임캡슐(LATER!) · 치즈 스튜디오(CHEESE!) · 퍼스널 컬러(TONE! · COLOR!) · 피부 분석(SKIN!)' },
  { id: 'idol', label: 'AI Idol', en: ['Be the idol.'], title: 'AI 아이돌 포토', short: 'AI 아이돌', note: '한 컷을 찍으면 내 얼굴 그대로 K-POP 아이돌 컨셉 사진을 만들어 4×6으로 인화합니다' },
  { id: 'event', label: 'Custom events', en: ['Made for one event.'], title: '행사 맞춤 프로그램', short: '행사 맞춤', note: '행사 하나를 위해 만든 프로그램 — 영화관 신년운세 · 영화제 레드카펫 · 로봇 관상가 · 뷰티 셋 중 고르기 · 과학축제 AI 포토존' },
  { id: 'funground', label: 'Permanent', en: ['Always on.'], title: '상설 체험기 · 펀그라운드 별내', short: '펀그라운드', note: '청소년 공공시설 32인치 가로 터치 체험기 — 첫 화면에서 퍼스널 컬러 · 미래 직업 · 포춘 · 미래 신문 · 꿈의 직업 · 네 컷 중 하나를 고르고, 길잡이 영상과 함께 진행합니다' },
]
const BASE_COUNT = LANDING_DEMOS.filter((demo) => !demo.variantOf).length

const FEATURES = [
  { Icon: WandSparkles, title: 'AI 사진 프로그램', text: '얼굴은 그대로 두고 의상 · 배경 · 화풍만 바꿉니다. 런웨이 · 한복 · 졸업 · 웨딩(2인) 등 프로그램마다 화면과 인화 디자인이 다릅니다.' },
  { Icon: Clapperboard, title: '영상 프로그램', text: '15초 뮤직비디오와 휴대폰 사진으로 만드는 추억 영상. 음악 · 색감을 고르면 부스에서 영상을 만들어 QR로 보냅니다.' },
  { Icon: Printer, title: '4×6 즉석 인화', text: '승화형 포토 프린터로 무테 인화. 디자인 4종을 고르면 그대로 뽑힙니다.' },
  { Icon: QrCode, title: '휴대폰으로 받기', text: '인화물 오른쪽 아래 QR을 찍으면 7일 동안 원본 사진을 휴대폰에 저장할 수 있습니다.' },
  { Icon: Camera, title: 'DSLR 연결', text: '캐논 DSLR을 USB로 연결해 라이브뷰와 고화질 촬영을 씁니다. 없으면 웹캠으로 동작합니다.' },
  { Icon: Languages, title: '5개 언어', text: '한국어 · English · 日本語 · 简体中文 · 繁體中文 — 화면 오른쪽 위에서 바꿉니다.' },
  { Icon: Sparkles, title: '행사 맞춤', text: '첫 화면 문구와 배경, 인화물 행사 표기, 프레임을 행사에 맞춰 바꿀 수 있습니다.' },
]
const NOTES = [
  '카메라를 쓰는 프로그램은 브라우저가 권한을 물을 때 허용해 주세요. 부스 화면은 가로 모니터(1280×720 이상) 기준입니다.',
  'AI 사진은 찍은 뒤 20~40초쯤 걸립니다. 데모의 AI 생성은 모든 프로그램을 합쳐 하루 이용 횟수가 정해져 있어, 넘으면 안내가 나옵니다.',
  '영상 프로그램은 영상 길이만큼 만드는 시간이 걸립니다. 뮤직비디오는 카메라와 마이크 권한이 필요합니다.',
  '타임캡슐 · 미래 가족 · 2046 미래 도시는 재미로 보는 창작 이미지, 역사 속 한 장면은 역사에서 영감을 받은 상상화입니다.',
  '인쇄는 프린터가 달린 실제 부스에서 바로 나옵니다. 브라우저에서는 인쇄 미리보기로 보여 드립니다.',
  '추억 무비와 \'휴대폰 사진 가져오기\'는 화면의 QR을 휴대폰으로 찍어 사진을 올립니다.',
  '영상판은 촬영 · AI · 인화가 기본판과 같고 화면 겉모습만 다릅니다. 영상을 처음 받는 동안 잠시 그림으로 보일 수 있습니다.',
  '데모 화면에는 DEMO 워터마크가 표시됩니다. 실제 매장 부스와 인화물에는 표시되지 않습니다.',
]
/** 머리말의 부스 화면 — 3초마다 바뀐다(칸 수는 booth-demo.css 의 15초 순환에 맞춘다) */
const HERO = ['idol-home', 'program-runway', 'program-hanbok', 'program-wedding', 'program-music-video']
const HERO_CAPTION: Record<string, { tag: string; name: string; color: string }> = {
  'idol-home': { tag: 'AI IDOL', name: '아이돌 컨셉 고르기', color: '#7a4fd0' },
  'program-runway': { tag: 'WALK!', name: '런웨이 포토부스', color: '#e8336d' },
  'program-hanbok': { tag: 'HANBOK!', name: '한복 포토부스', color: '#2f6b4f' },
  'program-wedding': { tag: 'VOW!', name: '웨딩 포토부스', color: '#7a5240' },
  'program-music-video': { tag: 'MV!', name: '뮤직비디오 메이커', color: '#6a3fe0' },
}

/**
 * 매장 포토부스를 정면에서 본 모양 — 그림 파일 없이 코드로 그린다(booth-demo.css 의 .bd-booth).
 * 실물(2026-10 사진)의 특징만 옮겼다: 흰 세로 몸체 · 위 가운데 둥근 구멍 안의 캐논 렌즈 · 가운데 가로 화면(16:9) ·
 * 그 아래 가로로 긴 인화물 출구(오른쪽에 회색 받침). 몸체는 바닥까지 이어지므로 아래로 흐려진다.
 * print 가 있으면 출구에서 인화물이 나오는 모습.
 */
export function Booth({ children, print, className }: { children: ReactNode; print?: string; className?: string }) {
  return (
    <span className={`bd-booth${className ? ` ${className}` : ''}`}>
      <span className="bd-booth-body">
        <span className="bd-booth-cam" aria-hidden="true"><i /></span>
        <span className="bd-booth-screen">{children}</span>
        <span className="bd-booth-slot" aria-hidden="true"><i /></span>
        {print && (
          <span className="bd-booth-print" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={print} alt="" width={600} height={900} loading="lazy" decoding="async" />
          </span>
        )}
      </span>
    </span>
  )
}

/** 프로그램 카드 한 장 */
// 카드는 포토부스 기기 그림 안에 화면, 인화물이 있으면 출구에서 나오는 모습(2026-11-25 사용자 지시: 기기 안에 썸네일이 든 형식은 유지)
function BoothCard({ demo, cleanKey, paired = false, no }: { demo: LandingDemo; cleanKey?: string; paired?: boolean; no?: string }) {
  const body = (
    <>
      {paired && <DemoVersion video={Boolean(demo.variantOf)} version={demo.version} />}
      <Booth print={demo.print}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={demo.screen} alt={`${demo.name} 화면`} width={960} height={540} loading="lazy" decoding="async" />
        {demo.soon && <span className="demo-soon">준비 중</span>}
      </Booth>
      <span className="bd-card-body">
        <span className="bd-tag">{no && <em>{no}</em>}{demo.tag}</span>
        <b>{demo.name}</b>
        <span className="bd-desc">{demo.desc}</span>
        {!demo.soon && <span className="bd-needs">{(demo.badges ?? demo.needs.map((need) => BOOTH_DEMO_NEEDS[need])).map((badge) => <i key={badge}>{badge}</i>)}</span>}
        {!demo.soon && <DemoStamp stampKey={`booth:${demo.id}`} />}
        {demo.soon
          ? <span className="bd-open bd-open--soon">영상판 준비 중</span>
          : <span className="bd-open">데모 열기<ArrowUpRight size={18} strokeWidth={2.2} aria-hidden="true" /></span>}
      </span>
    </>
  )
  // 준비 중 영상판은 누를 수 없다 — 설명은 src/lib/demo-video-soon.ts
  if (demo.soon) return <div className="bd-card bd-card--soon" style={{ '--bd-tone': demo.color } as CSSProperties}>{body}</div>
  return <a className="bd-card" href={boothDemoCardHref(demo, cleanKey)} target="_blank" rel="noopener" style={{ '--bd-tone': demo.color } as CSSProperties}>{body}</a>
}

/** 랜딩 본문 — 서명(cleanKey)이 맞으면 워터마크 없는 데모 주소(demo=clean&k=…)로 열고 안내 문구에서 워터마크 줄을 뺀다 */
export function BoothDemoLanding({ cleanKey, cleanRejected = false }: { cleanKey?: string; cleanRejected?: boolean }) {
  const clean = Boolean(cleanKey)
  return (
    <div className="bd">
      <DemoTabs current="booth" cleanKey={cleanKey} />
      {cleanRejected && (
        <p className="bd-notice" role="status">워터마크 없는 링크가 아니거나 사용 기간이 지났어요. 워터마크가 있는 데모로 보여 드려요 — 새 링크는 담당자에게 요청해 주세요.</p>
      )}
      <header className="bd-top">
        <span className="bd-brand">NEANDER</span>
        <span className="bd-pill">PHOTOBOOTH DEMO</span>
      </header>

      <main>
        <section className="bd-hero">
          <div className="bd-hero-copy">
            <DemoLabel no="PHOTO BOOTH">DSLR · 4×6 print · Video</DemoLabel>
            <DemoEn size="giant" lines={['One booth,', `${BASE_COUNT} programs.`]} />
            <h1>찍으면 바로, 화보 한 장 · 영상 한 편</h1>
            <p className="bd-lead">매장과 행사장에서 그대로 도는 포토부스 프로그램 {BASE_COUNT}가지입니다. 런웨이 · 한복 · 웨딩 같은 AI 사진, 뮤직비디오 · 추억 영상, AI 아이돌, 행사 · 상설 체험기 맞춤 프로그램까지 — 길잡이 인물이 영상 속에서 안내하는 영상판과 로봇이 풀어 주는 로봇판은 기본판 바로 옆에 있어요. 아래에서 골라 직접 눌러 보세요.</p>
            <a className="bd-button" href="#demos">데모 고르기<ArrowDown size={20} strokeWidth={2.2} aria-hidden="true" /></a>
          </div>
          <figure className="bd-hero-stage" aria-label="매장 포토부스 화면이 프로그램마다 바뀌며 도는 모습과 인화물">
            <Booth className="bd-booth--hero" print="/assets/booth-demo/print-ending-fairy.webp">
              <span className="bd-cycle" aria-hidden="true">
                {HERO.map((name, i) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={name} src={`/assets/booth-demo/${name}.webp`} alt="" width={960} height={540} decoding="async" fetchPriority={i ? 'low' : 'high'} style={{ '--i': i } as CSSProperties} />
                ))}
              </span>
            </Booth>
            <figcaption className="bd-now" aria-hidden="true">
              {HERO.map((name, i) => {
                const c = HERO_CAPTION[name]
                return <span key={name} style={{ '--i': i, '--bd-tone': c.color } as CSSProperties}><b>{c.tag}</b>{c.name}</span>
              })}
            </figcaption>
          </figure>
        </section>

        <nav className="bd-nav" aria-label="프로그램 종류">
          {GROUPS.map((group) => (
            <a key={group.id} href={`#bd-${group.id}`}>{group.short}<span>{LANDING_DEMOS.filter((d) => d.group === group.id && !d.variantOf).length}</span></a>
          ))}
        </nav>

        <div id="demos" className="bd-demos">
          {GROUPS.map((group, gi) => {
            const demos = LANDING_DEMOS.filter((demo) => demo.group === group.id).sort((a, b) => order(a.mode) - order(b.mode))
            return (
              <section key={group.id} id={`bd-${group.id}`} className="bd-group" aria-labelledby={`bd-${group.id}-title`}>
                <DemoHead id={`bd-${group.id}-title`} no={no2(gi + 1)} label={group.label} en={group.en} ko={group.title} count={demos.filter((demo) => !demo.variantOf).length} aside={group.note} />
                <ul className="bd-grid">
                  {withVariants(demos, (demo) => demo.id).map((unit, i) => unit.length === 1
                    ? <li key={unit[0].id}><BoothCard demo={unit[0]} cleanKey={cleanKey} no={no2(i + 1)} /></li>
                    : (
                      <DemoSet key={unit[0].id} className="bd-set" no={no2(i + 1)} tag={unit[0].tag} name={unit[0].name} tone={unit[0].color} count={unit.length} soon={unit.slice(1).every((demo) => demo.soon)}>
                        {unit.map((demo) => <BoothCard key={demo.id} demo={demo} cleanKey={cleanKey} paired />)}
                      </DemoSet>
                    ))}
                </ul>
              </section>
            )
          })}
        </div>

        <section className="bd-features" aria-labelledby="bd-common">
          <DemoHead id="bd-common" no={no2(GROUPS.length + 1)} label="Features" en={['Built in.']} ko="포토부스가 갖춘 기능" />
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

        <section className="bd-notes" aria-labelledby="bd-notes">
          <DemoHead id="bd-notes" no={no2(GROUPS.length + 2)} label="Notes" en={['Before you play.']} ko="데모 이용 안내" />
          <ul>{(clean ? NOTES.filter((note) => !note.includes('워터마크')) : NOTES).map((note) => <li key={note}>{note}</li>)}</ul>
        </section>
      </main>

      <footer className="bd-foot">
        <b>주식회사 네안데르</b>
        <a href="tel:02-336-3368">Tel. 02-336-3368</a>
        <a href="tel:010-8507-5121">Mobile. 010-8507-5121</a>
        <span>neander@neander.co.kr</span>
        <DemoCleanLinkMaker />
      </footer>
    </div>
  )
}
