'use client'

// 포토부스 관리자 창의 화면들(2026-12-09 개편) — 홈 · 프로그램 고르기 · 내 묶음 · 운영 안내. 옛 설정 화면(운영 모드 범위 · 화면 크기 ·
// 디자인 · 배경)은 「화면 · 기기 설정」으로 그대로 남는다(BoothAdminDialog). 창 틀(RetroWindow)과 색 변수(--rt-*)는 그 창 것을 쓴다.

import { lockedBoothMode } from '@/lib/booth/locked-app'
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, BarChart3, Check, ChevronRight, Clock3, FolderOpen, FolderPlus, Laptop, LayoutGrid, Megaphone, Play, Plus, Printer, RefreshCw, Settings2, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { hasProgramSettings, isComboMode, isShellMode } from './ProgramSettings'
import { BOOTH_NOTICE_KINDS, BOOTH_NOTICE_PRESETS, endBoothNotice, resumeClock, saveBoothNotice, type BoothNotice, type BoothNoticeKind } from '@/lib/booth/notice'
import { defaultFolderName, FOLDER_ITEM_LIMIT, FOLDER_LIMIT, FOLDER_NAME_MAX, newFolderId, type BoothFolder } from '@/lib/booth/folders'
import { MODE_GROUPS, MODE_INFOS, modeInfo, type ModeGroup, type ModeInfo } from './mode-info'
import { readRecentModes } from './recent'
import type { BoothFolders } from './use-folders'
import { NoticeCard, useNow } from './NoticeScreen'
import { AdminTile } from '@/components/device-admin/AdminFrame'
import './admin.css'
import { kstDay, summarize, useBoothStats } from '@/lib/booth/stats'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { PAPER_LOW, usePrinterPaper } from '../jimff/use-printer-media'

export type AdminView = 'home' | 'programs' | 'folders' | 'notice' | 'settings' | 'program' | 'stats' | 'remote' | 'samples'

export interface AdminCtx {
  /** 지금 이 부스가 도는 운영 모드 */
  current: string
  /** 이 부스에만 따로 고른 모드(없으면 모든 부스 공통을 따른다) */
  deviceMode: string | null
  /** 이 부스를 그 모드로 — 저장되면 화면을 새로 연다 */
  switchTo: (id: string) => Promise<void>
  switching: string | null
  switchError: string
  folders: BoothFolders
  notice: BoothNotice
  go: (view: AdminView) => void
  /** 그 모드의 「프로그램 설정」(기본 포토부스 · IDOL! 디자인 · 배경 · 프레임, 네 컷 인화 장수) */
  openSettings: (mode: string) => void
  /** 프로그램이 따로 주는 칸 — 로봇 쇼 원격 조종(2026-12-15). 홈에 가로로 긴 칸 하나(sub 는 한 줄 요약), 누르면 node 화면 */
  extra?: { title: string; sub: string; on?: boolean; node?: ReactNode; /** node 대신 — 누르면 이 창을 닫고 그 프로그램의 화면을 연다 */ open?: () => void }
  /** 인터넷 없이 연 창 — 인터넷이 필요한 칸은 흐려진다 */
  offline?: boolean
}

export const VIEW_TITLES: Record<AdminView, string> = {
  home: '관리자 홈', programs: '프로그램 고르기', folders: '내 묶음', notice: '운영 안내 화면', settings: '이 기기 설정', program: '프로그램 설정', stats: '이 부스 통계', remote: '원격 조종', samples: '샘플 인쇄',
}

export function Thumb({ info, size = 'md' }: { info: ModeInfo; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`bad-thumb bad-thumb--${size}`} style={{ background: info.color }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {info.thumb ? <img src={info.thumb} alt="" loading="lazy" decoding="async" /> : <b>{info.wordmark}</b>}
    </span>
  )
}

function VideoBadge() {
  return <i className="bad-badge bad-badge--video">영상판</i>
}

/* ───────────── 홈 ───────────── */

export function AdminHome({ ctx }: { ctx: AdminCtx }) {
  const info = modeInfo(ctx.current)
  const current = ctx.current
  // 프로그램 하나만 여는 전용 앱(시네살롱 앱) — 프로그램 바꾸기 · 묶음 · 최근 프로그램을 뺀다(locked-app.ts)
  const [locked] = useState(() => Boolean(lockedBoothMode()))
  const recent = useMemo(() => (locked ? [] : readRecentModes().filter((id) => id !== current).slice(0, 4)), [current, locked])
  const n = ctx.notice
  const stats = useBoothStats()
  const [today] = useState(() => kstDay(Date.now()))
  const todayCell = useMemo(() => summarize(stats, [today]).total, [stats, today])
  return (
    <div className="bad-home">
      <section className="bad-now" aria-label="지금 이 부스">
        <span className="bad-kicker">지금 이 부스</span>
        <Thumb info={info} size="lg" />
        <h3 className="bad-now-name"><em>{info.wordmark}</em> {info.name} {info.video && <VideoBadge />}</h3>
        <p className="bad-now-sub">
          {locked ? '이 앱은 이 프로그램만 열어요.' : ctx.deviceMode ? '이 부스만 따로 고른 프로그램이에요.' : '모든 부스 공통 프로그램을 따라요.'} 앱을 다시 시작해도 이 프로그램이 열려요.
        </p>
        {hasProgramSettings(ctx.current) && (
          <button type="button" className="rt-btn bad-now-settings" disabled={ctx.offline} onClick={() => ctx.openSettings(ctx.current)}>
            <SlidersHorizontal size={20} aria-hidden="true" /> 이 프로그램 설정{isShellMode(ctx.current) ? '(디자인 · 배경 · 프레임)' : isComboMode(ctx.current) ? '(인화지 QR)' : '(인화 장수)'}
          </button>
        )}
        <button type="button" className="bad-now-stats" onClick={() => ctx.go('stats')}>
          <BarChart3 size={22} aria-hidden="true" />
          <span>오늘 이 부스</span>
          <b>손님 {todayCell.start}</b><b>완성 {todayCell.done}</b><b>인화 {todayCell.print}장</b>
          <ChevronRight size={20} aria-hidden="true" />
        </button>
        <PaperLeft />
        {n.active && (
          <button type="button" className="bad-now-notice" onClick={() => ctx.go('notice')}>
            <Megaphone size={18} aria-hidden="true" /> 손님 화면에 「{n.title}」 안내 표시 중
          </button>
        )}
      </section>
      <div className="bad-tiles">
        {!locked && (
          <>
            <AdminTile primary blocked={ctx.offline} icon={<LayoutGrid aria-hidden="true" />} title="프로그램 바꾸기" sub={`${MODE_INFOS.length}종 · 누르면 이 부스에서 바로 시작`} onClick={() => ctx.go('programs')} />
            <AdminTile blocked={ctx.offline} icon={<FolderOpen aria-hidden="true" />} title="내 묶음" sub={`${ctx.folders.folders.length ? `${ctx.folders.folders.length}개 · ` : ''}데모 날 보여 줄 프로그램 모음 · 모든 부스 공통`} onClick={() => ctx.go('folders')} />
          </>
        )}
        <AdminTile on={n.active} icon={<Megaphone aria-hidden="true" />} title="운영 안내 화면" sub={n.active ? `표시 중 · ${n.title}` : '휴식 · 점검 · 식사 · 운영 종료 · 재개 타이머'} onClick={() => ctx.go('notice')} />
        <AdminTile icon={<Settings2 aria-hidden="true" />} title="이 기기 설정" sub="부스 이름 · 카메라 · 소리 · 자동 복귀 시간 · 화면 크기 · 기기 점검" onClick={() => ctx.go('settings')} />
        <AdminTile wide blocked={ctx.offline} icon={<Printer aria-hidden="true" />} title="샘플 인쇄" sub="새로 만든 4×6 카드 샘플을 이 부스 프린터로 바로 인쇄해요" onClick={() => ctx.go('samples')} />
        {ctx.extra && (
          <AdminTile wide on={ctx.extra.on} blocked={ctx.offline && !ctx.extra.open} icon={<Laptop aria-hidden="true" />} title={ctx.extra.title} sub={ctx.extra.sub} onClick={ctx.extra.open ?? (() => ctx.go('remote'))} />
        )}
      </div>
      {recent.length > 0 && (
        <section className="bad-recent" aria-label="최근에 쓴 프로그램">
          <span className="bad-kicker">최근에 쓴 프로그램 · 누르면 바로 바뀌어요</span>
          <div className="bad-recent-row">
            {recent.map((id) => {
              const r = modeInfo(id)
              return (
                <button key={id} type="button" className="bad-recent-item" disabled={!!ctx.switching || ctx.offline} onClick={() => void ctx.switchTo(id)}>
                  <Thumb info={r} size="sm" />
                  <span><em>{r.wordmark}</em>{r.name}</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
      {ctx.switchError && <p className="bad-error" role="alert">{ctx.switchError}</p>}
    </div>
  )
}

/** 남은 인화지 — 앱이 DNP 프린터에 USB 로 직접 묻는다(앱 1.2.10~, 2026-12-29 사용자 「관리자 창에서 인화 장수가 몇 장 남았는지」).
 *  4x6 장수로 보인다(6x8 롤이면 프린터 숫자 × 2). 누르면 지금 다시 묻는다. 브라우저로 연 관리자 창에서는 숨긴다 */
function PaperLeft() {
  const [inApp] = useState(() => typeof window !== 'undefined' && Boolean(getBoothShell()))
  const paper = usePrinterPaper(inApp)
  if (!inApp) return null
  const low = paper.left !== null && paper.left < PAPER_LOW
  return (
    <button type="button" className="bad-now-stats bad-now-paper" data-low={low ? '' : undefined} onClick={paper.recheck} title="누르면 프린터에 다시 물어요">
      <Printer size={22} aria-hidden="true" />
      <span>남은 인화지</span>
      {paper.left !== null ? (
        <>
          <b>{paper.left}장</b>
          {low && <em>곧 롤 교체</em>}
          {paper.raw && <small>프린터 {paper.raw.count}{paper.raw.full ? ` / 새 롤 ${paper.raw.full}` : ''}{paper.raw.roll ? ` · ${paper.raw.roll}` : ''}</small>}
        </>
      ) : (
        <small className="bad-now-paper-why">{paper.why ?? '확인 중'}</small>
      )}
      <RefreshCw size={18} aria-hidden="true" />
    </button>
  )
}

/* ───────────── 프로그램 고르기 ───────────── */

/** 프로그램 카드 목록. folder 가 있으면 「그 묶음에 담기」 — 누를 때마다 넣고 뺀다 */
export function ProgramPicker({ ctx, folderId, onDone }: { ctx: AdminCtx; folderId?: string | null; onDone?: () => void }) {
  const [tab, setTab] = useState<'all' | ModeGroup>('all')
  const [picked, setPicked] = useState<string>(ctx.current)
  const [bagOpen, setBagOpen] = useState(false)
  const { folders, save, saving } = ctx.folders
  const target = folderId ? folders.find((f) => f.id === folderId) ?? null : null
  const list = tab === 'all' ? MODE_INFOS : MODE_INFOS.filter((m) => m.group === tab)
  const counts = useMemo(() => Object.fromEntries(MODE_GROUPS.map((g) => [g.id, MODE_INFOS.filter((m) => m.group === g.id).length])), [])
  const pickedInfo = modeInfo(picked)

  const toggleIn = async (folder: BoothFolder, id: string) => {
    if (saving) return
    const has = folder.modes.includes(id)
    if (!has && folder.modes.length >= FOLDER_ITEM_LIMIT) return
    const next = folders.map((f) => f.id === folder.id ? { ...f, modes: has ? f.modes.filter((m) => m !== id) : [...f.modes, id], updatedAt: new Date().toISOString() } : f)
    await save(next)
  }
  const newFolderWith = async (id: string) => {
    if (saving || folders.length >= FOLDER_LIMIT) return
    await save([...folders, { id: newFolderId(), name: defaultFolderName(), modes: [id], updatedAt: new Date().toISOString() }])
  }

  return (
    <div className="bad-picker">
      {target && (
        <div className="bad-banner">
          <FolderOpen size={20} aria-hidden="true" />
          <span>「{target.name}」 묶음에 담는 중 · {target.modes.length}개. 카드를 누를 때마다 넣고 빼요.</span>
          <button type="button" className="rt-btn rt-btn--primary" onClick={onDone}>완료</button>
        </div>
      )}
      <div className="bad-tabs" role="tablist" aria-label="프로그램 종류">
        <button type="button" role="tab" aria-selected={tab === 'all'} onClick={() => setTab('all')}>전체 <small>{MODE_INFOS.length}</small></button>
        {MODE_GROUPS.filter((g) => counts[g.id]).map((g) => (
          <button key={g.id} type="button" role="tab" aria-selected={tab === g.id} onClick={() => setTab(g.id)}>{g.label} <small>{counts[g.id]}</small></button>
        ))}
      </div>
      <div className="bad-grid rt-scroll">
        {list.map((m) => {
          const inFolder = target?.modes.includes(m.id)
          const running = m.id === ctx.current
          return (
            <button
              key={m.id} type="button" className="bad-card"
              aria-pressed={target ? !!inFolder : picked === m.id}
              disabled={target ? saving : false}
              onClick={() => (target ? void toggleIn(target, m.id) : setPicked(m.id))}
              onDoubleClick={() => { if (!target) void ctx.switchTo(m.id) }}
            >
              <Thumb info={m} />
              {running && <i className="bad-badge bad-badge--live">실행 중</i>}
              {target && inFolder && <i className="bad-check" aria-hidden="true"><Check size={20} strokeWidth={3} /></i>}
              <span className="bad-card-word">{m.wordmark}{m.video && <VideoBadge />}{hasProgramSettings(m.id) && <i className="bad-badge bad-badge--set">설정</i>}</span>
              <b className="bad-card-name">{m.name}</b>
              <span className="bad-card-note">{m.note}</span>
            </button>
          )
        })}
      </div>
      {!target && (
        <div className="bad-bar">
          <span className="bad-bar-picked">선택 <b>{pickedInfo.wordmark} {pickedInfo.name}</b>{pickedInfo.video && <VideoBadge />}</span>
          <div className="bad-bag">
            <button type="button" className="rt-btn" aria-expanded={bagOpen} onClick={() => setBagOpen((v) => !v)}>
              <FolderPlus size={20} aria-hidden="true" /> 묶음에 담기
            </button>
            {bagOpen && (
              <div className="bad-bag-pop" role="menu">
                <b>「{pickedInfo.name}」을 담을 묶음</b>
                {folders.map((f) => {
                  const has = f.modes.includes(picked)
                  return (
                    <button key={f.id} type="button" role="menuitemcheckbox" aria-checked={has} disabled={saving} onClick={() => void toggleIn(f, picked)}>
                      <span className="bad-box">{has && <Check size={16} strokeWidth={3} />}</span>{f.name}<small>{f.modes.length}</small>
                    </button>
                  )
                })}
                <button type="button" role="menuitem" disabled={saving || folders.length >= FOLDER_LIMIT} onClick={() => void newFolderWith(picked)}>
                  <Plus size={18} aria-hidden="true" /> 새 묶음 만들어 담기 <small>{defaultFolderName()}</small>
                </button>
                {ctx.folders.error && <p className="bad-error">{ctx.folders.error}</p>}
              </div>
            )}
          </div>
          {hasProgramSettings(picked) && (
            <button type="button" className="rt-btn" onClick={() => ctx.openSettings(picked)}>
              <SlidersHorizontal size={20} aria-hidden="true" /> 프로그램 설정
            </button>
          )}
          <button type="button" className="rt-btn rt-btn--primary" disabled={!!ctx.switching || picked === ctx.current} onClick={() => void ctx.switchTo(picked)}>
            <Play size={20} aria-hidden="true" /> {ctx.switching ? '바꾸는 중…' : picked === ctx.current ? '실행 중' : '이 부스에서 시작'}
          </button>
        </div>
      )}
      {ctx.switchError && <p className="bad-error" role="alert">{ctx.switchError}</p>}
    </div>
  )
}

/* ───────────── 내 묶음 ───────────── */

export function FolderView({ ctx, openId, setOpenId, onAdd }: {
  ctx: AdminCtx
  openId: string | null
  setOpenId: (id: string | null) => void
  /** 이 묶음에 프로그램 담기(프로그램 고르기 화면을 묶음 모드로) */
  onAdd: (folderId: string) => void
}) {
  const { folders, save, saving, loading, error, loadedAt, reload } = ctx.folders
  const open = folders.find((f) => f.id === openId) ?? folders[0] ?? null
  const [editing, setEditing] = useState(false)
  const [askDelete, setAskDelete] = useState(false)
  const [name, setName] = useState<string | null>(null)
  const shownName = name ?? open?.name ?? ''

  const update = (id: string, patch: Partial<BoothFolder>) =>
    save(folders.map((f) => f.id === id ? { ...f, ...patch, updatedAt: new Date().toISOString() } : f))
  const create = async () => {
    if (saving || folders.length >= FOLDER_LIMIT) return
    const id = newFolderId()
    if (await save([...folders, { id, name: defaultFolderName(), modes: [], updatedAt: new Date().toISOString() }])) {
      setOpenId(id); setName(null); setEditing(false); setAskDelete(false)
    }
  }
  const move = (index: number, by: number) => {
    if (!open) return
    const modes = [...open.modes]
    const to = index + by
    if (to < 0 || to >= modes.length) return
    ;[modes[index], modes[to]] = [modes[to], modes[index]]
    void update(open.id, { modes })
  }

  return (
    <div className="bad-folders">
      <aside className="bad-folder-list" aria-label="묶음 목록">
        <div className="bad-folder-sync">
          <span>모든 부스가 함께 써요{loadedAt ? ` · ${resumeClock(loadedAt)} 갱신` : ''}</span>
          <button type="button" className="bad-icon-btn" aria-label="새로고침" disabled={loading} onClick={() => void reload()}><RefreshCw size={18} /></button>
        </div>
        <div className="bad-folder-items rt-scroll">
          {folders.map((f) => (
            <button key={f.id} type="button" aria-pressed={open?.id === f.id}
              onClick={() => { setOpenId(f.id); setName(null); setEditing(false); setAskDelete(false) }}>
              <FolderOpen size={20} aria-hidden="true" />
              <b>{f.name}</b><small>{f.modes.length}</small>
            </button>
          ))}
          {!folders.length && !loading && <p className="bad-empty">아직 묶음이 없어요. 행사나 데모 날 보여 줄 프로그램을 묶어 두면, 그날 여기서 하나씩 눌러 바로 바꿀 수 있어요.</p>}
        </div>
        <button type="button" className="rt-btn" disabled={saving || folders.length >= FOLDER_LIMIT} onClick={() => void create()}>
          <Plus size={20} aria-hidden="true" /> 새 묶음
        </button>
      </aside>

      <section className="bad-folder-main" aria-label="묶음 안">
        {open ? (
          <>
            <div className="bad-folder-head">
              <input
                className="bad-input" aria-label="묶음 이름" maxLength={FOLDER_NAME_MAX} value={shownName}
                onChange={(event) => setName(event.target.value)}
              />
              {name !== null && name.trim() && name.trim() !== open.name && (
                <button type="button" className="rt-btn rt-btn--primary" disabled={saving} onClick={async () => { if (await update(open.id, { name: name.trim() })) setName(null) }}>이름 저장</button>
              )}
              <button type="button" className="rt-btn" onClick={() => onAdd(open.id)}><Plus size={20} aria-hidden="true" /> 프로그램 담기</button>
              <button type="button" className="rt-btn" aria-pressed={editing} disabled={!open.modes.length} onClick={() => setEditing((v) => !v)}>{editing ? '완료' : '순서 · 빼기'}</button>
              {askDelete ? (
                <button type="button" className="rt-btn rt-btn--danger" disabled={saving} onClick={async () => {
                  if (await save(folders.filter((f) => f.id !== open.id))) { setOpenId(null); setAskDelete(false); setEditing(false) }
                }}>정말 지울까요?</button>
              ) : (
                <button type="button" className="bad-icon-btn" aria-label="묶음 지우기" onClick={() => setAskDelete(true)}><Trash2 size={20} /></button>
              )}
            </div>
            <p className="bad-folder-hint">{editing ? '화살표로 순서를 바꾸고 ✕ 로 빼요. 프로그램 자체는 지워지지 않아요.' : '카드를 누르면 이 부스가 그 프로그램으로 바로 바뀌어요.'}</p>
            <div className="bad-grid bad-grid--folder rt-scroll">
              {open.modes.map((id, index) => {
                const m = modeInfo(id)
                const running = id === ctx.current
                return editing ? (
                  <div key={id} className="bad-card bad-card--edit">
                    <Thumb info={m} />
                    <span className="bad-card-word">{index + 1}. {m.wordmark}{m.video && <VideoBadge />}</span>
                    <b className="bad-card-name">{m.name}</b>
                    <span className="bad-card-tools">
                      <button type="button" aria-label="앞으로" disabled={saving || index === 0} onClick={() => move(index, -1)}><ArrowUp size={18} /></button>
                      <button type="button" aria-label="뒤로" disabled={saving || index === open.modes.length - 1} onClick={() => move(index, 1)}><ArrowDown size={18} /></button>
                      <button type="button" aria-label="이 묶음에서 빼기" disabled={saving} onClick={() => void update(open.id, { modes: open.modes.filter((x) => x !== id) })}><X size={18} /></button>
                    </span>
                  </div>
                ) : (
                  <button key={id} type="button" className="bad-card" aria-pressed={running} disabled={!!ctx.switching} onClick={() => { if (!running) void ctx.switchTo(id) }}>
                    <Thumb info={m} />
                    {running && <i className="bad-badge bad-badge--live">실행 중</i>}
                    <span className="bad-card-word">{index + 1}. {m.wordmark}{m.video && <VideoBadge />}</span>
                    <b className="bad-card-name">{m.name}</b>
                    <span className="bad-card-go">{ctx.switching === id ? '바꾸는 중…' : running ? '실행 중' : <>이 부스에서 시작 <ChevronRight size={16} /></>}</span>
                  </button>
                )
              })}
              {!open.modes.length && (
                <button type="button" className="bad-card bad-card--add" onClick={() => onAdd(open.id)}>
                  <Plus size={36} aria-hidden="true" /><b>프로그램 담기</b><span>프로그램 목록에서 골라 넣어요</span>
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="bad-folder-empty">
            <FolderPlus size={48} aria-hidden="true" />
            <b>{loading ? '묶음을 불러오는 중…' : '왼쪽 아래 「새 묶음」으로 시작해요'}</b>
            <span>한 부스에서 만든 묶음은 다른 부스에서도 그대로 보여요.</span>
          </div>
        )}
        {(error || ctx.switchError) && <p className="bad-error" role="alert">{error || ctx.switchError}</p>}
      </section>
    </div>
  )
}

/* ───────────── 운영 안내 화면 ───────────── */

const TIMER_CHOICES = [5, 10, 15, 30, 60] as const

export function NoticeEditor({ ctx, onShown }: { ctx: AdminCtx; onShown: () => void }) {
  const n = ctx.notice
  const [kind, setKind] = useState<BoothNoticeKind>(n.kind)
  const [title, setTitle] = useState(n.title)
  const [message, setMessage] = useState(n.message)
  /** 'keep' = 띄워 둔 안내의 재개 시각 그대로 · null = 시간 안 보임 · 숫자 = 지금부터 몇 분 */
  const [minutes, setMinutes] = useState<number | null | 'keep'>(n.active && n.resumeAt ? 'keep' : n.active ? null : 10)
  const [autoResume, setAutoResume] = useState(n.autoResume)
  const [error, setError] = useState('')
  const now = useNow(true)
  const closed = kind === 'closed'
  const resumeAt = closed ? null : minutes === 'keep' ? n.resumeAt : minutes === null ? null : now + minutes * 60_000
  const draft: BoothNotice = { active: true, kind, title: title.trim() || BOOTH_NOTICE_PRESETS[kind].title, message: message.trim(), resumeAt, autoResume }

  const pickKind = (k: BoothNoticeKind) => {
    setKind(k)
    if (k !== 'custom') { setTitle(BOOTH_NOTICE_PRESETS[k].title); setMessage(BOOTH_NOTICE_PRESETS[k].message) }
    if (k === 'closed') setMinutes(null)
    setError('')
  }
  const nudge = (by: number) => {
    const base = minutes === 'keep' ? Math.max(0, Math.round(((n.resumeAt ?? now) - now) / 60_000)) : minutes ?? 0
    setMinutes(Math.min(600, Math.max(1, base + by)))
  }
  const show = () => {
    if (!saveBoothNotice({ ...draft, resumeAt: closed ? null : minutes === 'keep' ? n.resumeAt : minutes === null ? null : Date.now() + minutes * 60_000 })) {
      setError('이 부스에 저장하지 못했어요. 다시 눌러 주세요.')
      return
    }
    onShown()
  }

  return (
    <div className="bad-notice">
      <div className="bad-notice-form rt-scroll">
        <div className="bad-notice-state" data-on={n.active || undefined}>
          {n.active ? <>손님 화면에 <b>「{n.title}」</b> 안내 표시 중{n.resumeAt ? ` · ${resumeClock(n.resumeAt)} 재개` : ''}</> : '정상 운영 중 · 이 부스에만 적용돼요'}
        </div>
        <fieldset className="bad-field">
          <legend>안내 종류</legend>
          <div className="bad-chips">
            {BOOTH_NOTICE_KINDS.map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => pickKind(k)}>{BOOTH_NOTICE_PRESETS[k].label}</button>
            ))}
          </div>
        </fieldset>
        <label className="bad-field">
          <span>제목 <small>{title.length}/40</small></span>
          <input className="bad-input" maxLength={40} value={title} onChange={(e) => { setTitle(e.target.value); setError('') }} />
        </label>
        <label className="bad-field">
          <span>안내 문구 <small>{message.length}/200 · 줄바꿈 그대로</small></span>
          <textarea className="bad-input" rows={2} maxLength={200} value={message} onChange={(e) => { setMessage(e.target.value); setError('') }} />
        </label>
        {!closed && (
          <fieldset className="bad-field">
            <legend><Clock3 size={18} aria-hidden="true" /> 재개 타이머 <small>{resumeAt ? `${resumeClock(resumeAt)} 재개 · 손님 화면에 남은 시간이 보여요` : '시간 표시 안 함'}</small></legend>
            <div className="bad-chips">
              {n.active && n.resumeAt && <button type="button" aria-pressed={minutes === 'keep'} onClick={() => setMinutes('keep')}>그대로({resumeClock(n.resumeAt)})</button>}
              {TIMER_CHOICES.map((m) => <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)}>{m}분 후</button>)}
              <button type="button" aria-pressed={minutes === null} onClick={() => setMinutes(null)}>시간 표시 안 함</button>
            </div>
            <div className="bad-chips bad-chips--small">
              <button type="button" onClick={() => nudge(-5)}>−5분</button>
              <button type="button" onClick={() => nudge(-1)}>−1분</button>
              <button type="button" onClick={() => nudge(1)}>+1분</button>
              <button type="button" onClick={() => nudge(5)}>+5분</button>
              <label className="bad-toggle">
                <input type="checkbox" checked={autoResume} onChange={(e) => setAutoResume(e.target.checked)} disabled={resumeAt === null} />
                시간이 되면 자동으로 운영 다시 시작
              </label>
            </div>
          </fieldset>
        )}
        {error && <p className="bad-error" role="alert">{error}</p>}
      </div>
      <div className="bad-notice-side">
        <span className="bad-kicker">손님 화면 미리보기</span>
        <div className="bnt-preview"><NoticeCard notice={draft} preview /></div>
        <div className="bad-notice-actions">
          {n.active && (
            <button type="button" className="rt-btn" onClick={() => { if (endBoothNotice()) onShown(); else setError('저장하지 못했어요.') }}>
              <Play size={20} aria-hidden="true" /> 안내 끄고 운영 다시 시작
            </button>
          )}
          <button type="button" className="rt-btn rt-btn--primary" onClick={show}>
            <Megaphone size={20} aria-hidden="true" /> {n.active ? '고친 내용으로 다시 표시' : '손님 화면에 안내 표시'}
          </button>
        </div>
        <p className="bad-note">안내를 표시하면 관리자 창이 닫히고 손님 화면을 가려요. 끌 때는 오른쪽 아래를 길게 눌러 관리자 창 → 운영 안내 화면 → 「안내 끄고 운영 다시 시작」을 눌러 주세요.</p>
      </div>
    </div>
  )
}
