'use client'

// 주거복지대전 AI 체험존 데모 랜딩(/booth-demo/housing) — 4종 카드(2026-12-07 최종 견적 16판)(기기 정면 그림 속 첫 화면 · 4×6 견본)를 누르면 새 탭에서 바로 체험(노트북 카메라).
// 연말 시상식 데모(/booth-demo/nh)와 같은 미색 종이 모양(nh-landing.css). 행사 이름 · 기관 로고는 넣지 않는다(원본을 받은 뒤).

import { ArrowUpRight, Camera, Clock, Printer } from 'lucide-react'
import type { CSSProperties } from 'react'
import { HOUSING_DEMOS, housingDemoHref, type HousingDemo } from '@/lib/booth/housing-demo'
import { Kiosk } from '@/app/kiosk-demo/KioskDemoLanding'
import { Booth } from '@/app/booth-demo/BoothDemoLanding'
import '@/app/kiosk-demo/kiosk-demo.css'
import '@/app/booth-demo/booth-demo.css'
import '../nh/nh-landing.css'
import './housing-landing.css'

const NOTES = [
  '노트북 크롬으로 열면 노트북 카메라로 끝까지 해 볼 수 있어요. 카메라 권한을 물으면 허용해 주세요.',
  '포토부스는 가로 화면, 키오스크는 세로 화면을 창 크기에 맞춰 보여 드려요. 전체 화면(F11 · ⌃⌘F)이면 가장 크게 보여요.',
  '데모의 「인쇄하기」는 인쇄 미리보기예요. 현장에서는 포토부스는 4×6 사진이, 키오스크는 영수증이 바로 나와요.',
]

function Card({ demo, cleanKey }: { demo: HousingDemo; cleanKey?: string }) {
  const href = housingDemoHref(demo, cleanKey)
  return (
    <li className="nh-card" data-device={demo.device} style={{ '--nh-tone': demo.color } as CSSProperties}>
      <a className="nh-card-shot" href={href} target="_blank" rel="noopener" aria-label={`${demo.name} 데모 열기`}>
        {demo.photo ? (
          // 로봇 부스 — AI로 그린 로봇 정면 사진의 얼굴 화면에 실제 첫 화면을 합성(public/assets/booth-demo/housing/tojeong-robot.webp — 12-03 토정비결로 바꿈)
          <span className="nh-device hd-robot">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demo.photo} alt={`${demo.name} — 로봇 부스 화면`} width={640} height={1157} decoding="async" />
            {demo.print && (
              <span className="hd-robot-print" aria-hidden="true">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={demo.print} alt="" width={600} height={900} loading="lazy" decoding="async" />
              </span>
            )}
          </span>
        ) : demo.device === 'kiosk' ? (
          <Kiosk className="nh-device">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demo.screen} alt={`${demo.name} 첫 화면`} width={600} height={1067} decoding="async" />
          </Kiosk>
        ) : (
          <Booth className="nh-device" print={demo.print}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={demo.screen} alt={`${demo.name} 첫 화면`} width={960} height={540} decoding="async" />
          </Booth>
        )}
        <span className="nh-card-device">{demo.place}</span>
      </a>
      <div className="nh-card-body">
        <p className="nh-tag">{demo.tag}</p>
        <h3>{demo.name}</h3>
        <p className="nh-desc">{demo.desc}</p>
        <dl className="nh-meta">
          <div><dt><Clock size={16} />한 명</dt><dd>{demo.time}</dd></div>
          <div><dt><Printer size={16} />결과물</dt><dd>{demo.output}</dd></div>
        </dl>
        <a className="nh-open" href={href} target="_blank" rel="noopener">직접 해 보기 <ArrowUpRight size={18} /></a>
      </div>
    </li>
  )
}

// 주거 데모는 워터마크가 없다(src/lib/no-watermark.ts) — 예전 워터마크 없는 링크(/booth-demo/housing/clean)도 같은 화면
export function HousingLanding({ cleanKey }: { cleanKey?: string; cleanRejected?: boolean }) {
  return (
    <main className="nh-landing">
      <header className="nh-hero">
        <p className="nh-kicker">2026. 12. 16 · 양재 aT센터 제2전시장 3층 AI 체험존</p>
        <h1>AI 체험 프로그램 4종을<br />직접 해 보세요</h1>
        <p className="nh-lead">카드를 누르면 새 탭에서 바로 시작해요. 현장과 같은 화면 · 같은 AI · 같은 인화 원판이에요.</p>
      </header>

      <section className="nh-section">
        <div className="nh-section-head"><h2>로봇 부스 · 포토부스 2대</h2><p>찍은 사진으로 AI가 만든 사진을 4×6으로 뽑고, QR로 휴대폰에도 받아요.</p></div>
        <ul className="nh-grid hd-grid">{HOUSING_DEMOS.filter((d) => d.device === 'booth').map((d) => <Card key={d.key} demo={d} cleanKey={cleanKey} />)}</ul>
      </section>

      <section className="nh-section">
        <div className="nh-section-head"><h2>AI 조향 키오스크</h2><p>사진 없이 질문에 답하면 조향 레시피가 나와요.</p></div>
        <ul className="nh-grid hd-grid">{HOUSING_DEMOS.filter((d) => d.device === 'kiosk').map((d) => <Card key={d.key} demo={d} cleanKey={cleanKey} />)}</ul>
      </section>

      <section className="nh-section nh-notes">
        <h2><Camera size={20} />확인하실 때</h2>
        <ul>{NOTES.map((n) => <li key={n}>{n}</li>)}</ul>
      </section>

    </main>
  )
}
