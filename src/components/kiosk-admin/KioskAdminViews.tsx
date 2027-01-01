'use client'

// 키오스크 관리자 창의 홈 · 프로그램 고르기(2026-12-13) — 포토부스 관리자 창(src/app/booth/admin/AdminViews.tsx)과 같은 틀 · 같은 모양.
// 창 틀은 RetroWindow, 색 · 단추는 --rt-* · rt-btn, 카드 · 타일 · 아래 줄은 포토부스의 bad-* 를 그대로 쓰고, 세로 화면(560px)에 맞춘 것만
// kiosk-admin-shell.css 가 고친다. 화면 · 글꼴 · 배경 · 행사 · 운영 안내 화면은 예전 화면(KioskAdminPanel 의 각 화면)을 이 틀 안에 싣는다.

import { useMemo, useState } from 'react'
import { CalendarDays, ChevronRight, ImageIcon, LayoutGrid, Megaphone, Play, Printer, Search, SlidersHorizontal, Type, X } from 'lucide-react'
import {
  KIOSK_MODE_GROUPS, KIOSK_MODE_INFOS, hasKioskProgramSettings, kioskModeInfo, readRecentKioskModes, type KioskModeGroup, type KioskModeInfo,
} from './kiosk-mode-info'
import { UpdateRow } from '@/components/screen/UpdateCheck'
import type { KioskBridge } from '@/lib/kiosk/kiosk-bridge'
import { PrintTestRow } from './PrintTest'
import { PayRow } from './PayLedger'
import { FaceDesignRow } from './FaceDesignRow'
import { FacePlayRow } from './FacePlayRow'
import { AdminTile } from '@/components/device-admin/AdminFrame'
import '@/app/booth/admin/admin.css'
import './kiosk-admin-shell.css'

export type KioskAdminView = 'home' | 'programs' | 'program' | 'look' | 'backgrounds' | 'events' | 'break' | 'samples'

export const KIOSK_VIEW_TITLES: Record<KioskAdminView, string> = {
  home: '관리자 홈', programs: '프로그램 고르기', program: '프로그램 설정', look: '화면 · 글꼴', backgrounds: '평소 배경', events: '행사 배경', break: '운영 안내 화면', samples: '샘플 인쇄',
}

export interface KioskAdminCtx {
  /** 지금 이 키오스크가 도는 운영 모드 */
  current: string
  /** 이 키오스크에만 따로 고른 모드(없으면 매장 기본 — 모든 키오스크 공통) */
  deviceMode: string | null
  /** 이 키오스크를 그 모드로 — 저장되면 화면을 새로 연다 */
  switchTo: (id: string) => Promise<void>
  switching: string | null
  switchError: string
  go: (view: KioskAdminView) => void
  /** 그 모드의 「프로그램 설정」(사주 한자 글꼴 · 영수증 양식, 운세 뽑기) */
  openSettings: (mode: string) => void
  notice: { active: boolean; title: string }
  /** 지금 모드가 전용 디자인(컬러 · 타로 · 체험)이라 화면 · 글꼴 · 배경 설정이 매장 기본에서만 보이는가 — 그 이름 */
  dedicated: string | undefined
  /** 매장 기본 카드에 깔 지금 배경 */
  storeThumb: string | null
  /** 지금 적용 중인 행사 배경 이름 */
  liveEvent: string | null
  /** 앱(프린터) — 시험 출력이 쓴다 */
  kiosk: KioskBridge | undefined
  /** 윈도우 앱이 아닐 때 홈 아래 줄에 보일 기기 이름(안드로이드 앱 버전) */
  deviceLabel?: string
  /** 인터넷 없이 연 창 — 인터넷이 필요한 칸은 흐려진다 */
  offline?: boolean
}

export function KioskThumb({ info, size = 'md', fallback }: { info: KioskModeInfo; size?: 'sm' | 'md' | 'lg'; /** 그림이 없는 매장 기본에 대신 깔 배경 */ fallback?: string | null }) {
  const src = info.thumb ?? fallback
  return (
    <span className={`bad-thumb kad-thumb kad-thumb--${size}`} style={{ background: info.color }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && <img src={src} alt="" loading="lazy" decoding="async" />}
      {!info.thumb && <b>{info.wordmark}</b>}
    </span>
  )
}

function VideoBadge() {
  return <i className="bad-badge bad-badge--video">영상판</i>
}

/* ───────────── 홈 ───────────── */

export function KioskAdminHome({ ctx }: { ctx: KioskAdminCtx }) {
  const info = kioskModeInfo(ctx.current)
  const current = ctx.current
  const recent = useMemo(() => readRecentKioskModes().filter((id) => id !== current && KIOSK_MODE_INFOS.some((m) => m.id === id)).slice(0, 4), [current])
  const n = ctx.notice
  const storeOnly = ctx.dedicated ? ` · 지금은 ${ctx.dedicated} 전용 디자인` : ''
  return (
    <div className="bad-home kad-home">
      <section className="bad-now kad-now" aria-label="지금 이 키오스크">
        <KioskThumb info={info} size="lg" fallback={ctx.storeThumb} />
        <div className="kad-now-text">
          <span className="bad-kicker">지금 이 키오스크</span>
          <h3 className="bad-now-name"><em>{info.wordmark}</em> {info.name} {info.video && <VideoBadge />}</h3>
          <p className="bad-now-sub">
            {ctx.deviceMode ? '이 키오스크만 따로 고른 프로그램이에요. 앱을 다시 시작해도 이 프로그램이 열려요.' : '매장 기본 프로그램이에요. 모든 키오스크가 함께 써요.'}
          </p>
          {hasKioskProgramSettings(current) && (
            <button type="button" className="rt-btn bad-now-settings" disabled={ctx.offline} onClick={() => ctx.openSettings(current)}>
              <SlidersHorizontal size={18} aria-hidden="true" /> 이 프로그램 설정
            </button>
          )}
        </div>
        {n.active && (
          <button type="button" className="bad-now-notice kad-now-notice" onClick={() => ctx.go('break')}>
            <Megaphone size={18} aria-hidden="true" /> 손님 화면에 「{n.title}」 안내 표시 중
          </button>
        )}
      </section>
      <div className="bad-tiles kad-tiles">
        <AdminTile primary wide blocked={ctx.offline} icon={<LayoutGrid aria-hidden="true" />} title="프로그램 바꾸기" sub={`${KIOSK_MODE_INFOS.length}종 · 누르면 이 키오스크에서 바로 시작`} onClick={() => ctx.go('programs')} />
        <AdminTile on={n.active} icon={<Megaphone aria-hidden="true" />} title="운영 안내 화면" sub={n.active ? `표시 중 · ${n.title}` : '휴식 · 운영 종료 · 재개 시각'} onClick={() => ctx.go('break')} />
        <AdminTile blocked={ctx.offline} icon={<Type aria-hidden="true" />} title="화면 · 글꼴" sub={`기본 디자인과 글씨 · 모든 키오스크 공통${storeOnly}`} onClick={() => ctx.go('look')} />
        <AdminTile blocked={ctx.offline} icon={<ImageIcon aria-hidden="true" />} title="평소 배경" sub="행사가 없을 때의 배경 · 모든 키오스크 공통" onClick={() => ctx.go('backgrounds')} />
        <AdminTile blocked={ctx.offline} icon={<CalendarDays aria-hidden="true" />} title="행사 배경" sub={ctx.liveEvent ? `적용 중 · ${ctx.liveEvent}` : '지금 적용 · 기간 예약'} onClick={() => ctx.go('events')} />
        {/* 안드로이드 앱은 프린터가 없는 기기다 */}
        {!ctx.kiosk?.version.startsWith('android-') && (
          <AdminTile wide blocked={ctx.offline} icon={<Printer aria-hidden="true" />} title="샘플 인쇄" sub="새로 만든 영수증 샘플을 이 키오스크 프린터로 바로 인쇄해요" onClick={() => ctx.go('samples')} />
        )}
      </div>
      {recent.length > 0 && (
        <section className="bad-recent" aria-label="최근에 쓴 프로그램">
          <span className="bad-kicker">최근에 쓴 프로그램 · 누르면 바로 바뀌어요</span>
          <div className="bad-recent-row">
            {recent.map((id) => {
              const r = kioskModeInfo(id)
              return (
                <button key={id} type="button" className="bad-recent-item" disabled={!!ctx.switching || ctx.offline} onClick={() => void ctx.switchTo(id)}>
                  <KioskThumb info={r} size="sm" fallback={ctx.storeThumb} />
                  <span><em>{r.wordmark}{r.video ? ' · 영상판' : ''}</em>{r.name}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
      {current === 'studio-face-value' && <FaceDesignRow />}
      {current === 'studio-face-play' && <FacePlayRow />}
      {ctx.kiosk?.pay && <PayRow pay={ctx.kiosk.pay} />}
      <PrintTestRow kiosk={ctx.kiosk} />
      {!ctx.offline && <UpdateRow fallbackVersion={ctx.deviceLabel} />}
      {ctx.switchError && <p className="bad-error" role="alert">{ctx.switchError}</p>}
    </div>
  )
}

/* ───────────── 프로그램 고르기 ───────────── */

type PickerTab = 'all' | 'video' | KioskModeGroup

export function KioskProgramPicker({ ctx, legacyNote }: { ctx: KioskAdminCtx; legacyNote?: string }) {
  const [tab, setTab] = useState<PickerTab>('all')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string>(ctx.current)
  const q = query.trim().toLowerCase()
  const list = KIOSK_MODE_INFOS.filter((m) =>
    (tab === 'all' || (tab === 'video' ? m.video : m.group === tab))
    && (!q || `${m.wordmark} ${m.name} ${m.note} ${m.id}`.toLowerCase().includes(q)))
  const counts = useMemo(() => Object.fromEntries(KIOSK_MODE_GROUPS.map((g) => [g.id, KIOSK_MODE_INFOS.filter((m) => m.group === g.id).length])), [])
  const videoCount = useMemo(() => KIOSK_MODE_INFOS.filter((m) => m.video).length, [])
  const pickedInfo = kioskModeInfo(picked)

  return (
    <div className="bad-picker kad-picker">
      <div className="bad-tabs" role="tablist" aria-label="프로그램 종류">
        <button type="button" role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>전체 <small>{KIOSK_MODE_INFOS.length}</small></button>
        <button type="button" role="tab" aria-selected={tab === 'video'} onClick={() => setTab('video')}>영상판 <small>{videoCount}</small></button>
        {KIOSK_MODE_GROUPS.filter((g) => counts[g.id]).map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={tab === g.id} onClick={() => setTab(g.id)}>{g.label} <small>{counts[g.id]}</small></button>
        ))}
      </div>
      <label className="kad-search">
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label="프로그램 이름으로 찾기" placeholder="이름으로 찾기" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query && <button type="button" aria-label="검색 지우기" onClick={() => setQuery('')}><X size={18} /></button>}
      </label>
      {legacyNote && <p className="bad-note kad-legacy">{legacyNote}</p>}
      <div className="bad-grid kad-grid rt-scroll">
        {list.map((m) => {
          const running = m.id === ctx.current
          return (
            <button
              key={m.id} type="button" className="bad-card kad-card"
              aria-pressed={picked === m.id}
              onClick={() => setPicked(m.id)}
              onDoubleClick={() => { if (m.id !== ctx.current) void ctx.switchTo(m.id) }}
            >
              <KioskThumb info={m} fallback={ctx.storeThumb} />
              {running && <i className="bad-badge bad-badge--live">실행 중</i>}
              <span className="bad-card-word">{m.wordmark}{m.video && <VideoBadge />}{hasKioskProgramSettings(m.id) && <i className="bad-badge bad-badge--set">설정</i>}</span>
              <b className="bad-card-name">{m.name}</b>
              <span className="bad-card-note">{m.note}</span>
            </button>
          )
        })}
        {!list.length && <p className="bad-empty">조건에 맞는 프로그램이 없어요. 검색어나 종류를 바꿔 주세요.</p>}
      </div>
      <div className="bad-bar kad-bar">
        <span className="bad-bar-picked">선택 <b>{pickedInfo.wordmark} {pickedInfo.name}</b>{pickedInfo.video && <VideoBadge />}</span>
        <div className="kad-bar-actions">
          {hasKioskProgramSettings(picked) && (
            <button type="button" className="rt-btn" onClick={() => ctx.openSettings(picked)}>
              <SlidersHorizontal size={18} aria-hidden="true" /> 프로그램 설정
            </button>
          )}
          <button type="button" className="rt-btn rt-btn--primary" disabled={!!ctx.switching || picked === ctx.current} onClick={() => void ctx.switchTo(picked)}>
            {picked === ctx.current ? <ChevronRight size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            {ctx.switching ? '바꾸는 중…' : picked === ctx.current ? '실행 중' : '이 키오스크에서 시작'}
          </button>
        </div>
      </div>
      {ctx.switchError && <p className="bad-error" role="alert">{ctx.switchError}</p>}
    </div>
  )
}
