'use client'

import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { isFungroundSite } from '@/lib/funground/demo'
import { preloadTarotArt } from '@/lib/kiosk/tarot-deck'
import { pauseGarmentDownload, preloadGarmentModel } from '@/lib/kiosk/garment-recolor'
import type { KioskLang } from '@/lib/kiosk/i18n'
import type { ModeAttract } from '@/lib/kiosk/modes'
import type { KioskProgramTheme } from '@/lib/kiosk/program-theme'
import './program-theme.css'
import './program-motion.css'

const COPY: Record<KioskLang, { colorCta: string; tarotCta: string; colorNote: string; tarotNote: string }> = {
  ko: { colorCta: '내 컬러 찾기', tarotCta: '나의 카드 뽑기', colorNote: '사진 한 장 · 8가지 컬러 타입', tarotNote: '과거 · 현재 · 미래' },
  en: { colorCta: 'Find my colors', tarotCta: 'Draw my cards', colorNote: 'One photo · 8 color types', tarotNote: 'Past · Present · Future' },
  ja: { colorCta: '似合う色を見つける', tarotCta: 'カードを引く', colorNote: '写真1枚 · 8つのカラータイプ', tarotNote: '過去 · 現在 · 未来' },
  'zh-Hans': { colorCta: '寻找我的色彩', tarotCta: '抽取我的牌', colorNote: '一张照片 · 8种色彩类型', tarotNote: '过去 · 现在 · 未来' },
  'zh-Hant': { colorCta: '尋找我的色彩', tarotCta: '抽取我的牌', colorNote: '一張照片 · 8種色彩類型', tarotNote: '過去 · 現在 · 未來' },
}

const subscribeNever = () => () => {}

/** 장식 원화와 실제 텍스트·버튼을 분리해 번역과 터치 동작을 유지한다. */
export function ProgramAttract({ theme, lang, attract, brand, langControl, onStart }: {
  theme: KioskProgramTheme
  lang: KioskLang
  attract: ModeAttract
  brand: string
  langControl?: ReactNode
  onStart: () => void
}) {
  const color = theme === 'color'
  const copy = COPY[lang]
  const fgSite = useSyncExternalStore(subscribeNever, isFungroundSite, () => false)
  // 타로 — 손님이 오기 전(첫 화면)에 카드 원화를 받아 둔다. 첫 화면 그림을 먼저 그리도록 조금 늦춘다
  // 퍼스널 컬러 — 옷 색 미리보기 모델(16MB)·WASM 을 손님이 없는 동안에만 받는다. 손님이 시작하면(첫 화면을 떠나면) 멈춘다 —
  // 느린 매장 망에서 진단 요청과 같이 흐르면 진단 결과가 돌아오지 못한다
  useEffect(() => {
    const timer = window.setTimeout(theme === 'tarot' ? preloadTarotArt : preloadGarmentModel, theme === 'tarot' ? 1500 : 2500)
    return () => {
      window.clearTimeout(timer)
      if (theme === 'color') pauseGarmentDownload()
    }
  }, [theme])
  return (
    <section className="ksk-attract program-attract" aria-labelledby="program-title">
      <header className="program-brandbar"><span>{brand}</span>{langControl}</header>
      <div className="program-intro">
        {!color && <span className="program-star" aria-hidden="true">✦</span>}
        <h1 id="program-title" className="program-wordmark">{attract.wordmark}</h1>
        <p className="program-headline">{color ? <>{attract.title1}<br />{attract.title2}</> : attract.sub}</p>
      </div>
      <div className="program-art" aria-hidden="true">
        {color && <span className="program-color-index">{['#272f73', '#ed573c', '#f5c745', '#b5cca0', '#f4c1a9', '#add1e4', '#cec3e2'].map(hex => <i key={hex} style={{ background: hex }} />)}</span>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/assets/kiosk-programs/${color ? 'color-archive-fan' : 'moonlit-tarot-fan'}.webp`} alt="" draggable={false} fetchPriority="high" />
        {color && <><span className="program-doodle program-doodle-a">✳</span><span className="program-doodle program-doodle-b">✳</span></>}
      </div>
      <footer className="program-start-area">
        <p className="program-note">{color ? copy.colorNote : copy.tarotNote}</p>
        <button type="button" className="ksk-btn ksk-btn-primary program-start" onClick={onStart}>
          {/* 펀그라운드(site=funground) — 6종 같은 시작 단추 「시작하기」(2026-12-08 UX 점검 #11) */}
          <span>{color ? (lang === 'ko' && fgSite ? '시작하기' : copy.colorCta) : copy.tarotCta}</span><span aria-hidden="true">→</span>
        </button>
        <p className="program-signature">{color ? 'AI PERSONAL COLOR' : 'AI TAROT READING'}</p>
      </footer>
    </section>
  )
}
