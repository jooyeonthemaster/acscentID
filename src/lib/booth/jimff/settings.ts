// 제천국제음악영화제(JIMFF) 겨울 홍보부스 「JIMFFLEX」 포토부스 — 운영자 설정(2026-12-12 초안).
// 이 기기 localStorage 에만 둔다(서버 · 다른 부스와 나누지 않음). 운영자 화면(src/app/booth/jimff/JimffOperator.tsx)에서 고친다.
// 화면 · 흐름은 src/app/booth/jimff/JimffApp.tsx, 리모컨 입력은 ./remote.ts.

import { useSyncExternalStore } from 'react'
import { isAiModel, type JimffAiModel, type JimffSeasonSetting } from './awards'
import { JIMFF_PROGRAMS, type JimffProgram } from './link'

export { JIMFF_MODE } from './mode'

/** A 한 컷 · B 네 컷(2×2) — 레드필름 빨강 카드, C 와인(짙은 와인 카드 한 컷) — 2026-12-18 레드필름으로 바꿈 */
export type JimffFrame = 'A' | 'B' | 'C'
/** 라이브뷰 · 원본을 돌리는 각도(시계 방향) — 카메라를 세로로 넣으면 90 이나 270 */
export type JimffRotation = 0 | 90 | 270
/** 찍히는 모양 — portrait: 세로 2:3(카메라를 세워 넣음) · landscape: 가로 3:2(카메라를 눕혀 넣음, 단체 사진). 2026-12-18 사용자 「관리자창에서 가로 · 세로」 */
export type JimffOrientation = 'portrait' | 'landscape'
/** 무대가 터치 화면의 어느 쪽인가 — 「무대로 올라가세요」 화살표 방향 */
export type JimffStageSide = 'right' | 'left'
/** 무대에 서서 TV 를 볼 때 TICKET BOX(안내데스크)가 있는 쪽 — none 이면 화살표 없이 글만 */
export type JimffDeskSide = JimffStageSide | 'none'

export interface JimffRemoteSettings {
  /** 컴퓨터 스페이스바 */
  space: boolean
  /** 발표용 클리커(PageDown · PageUp · →/← · B · .) */
  clicker: boolean
  /** 블루투스 셔터 리모컨(볼륨 업 · Enter) */
  shutter: boolean
  /** 「키 배우기」로 저장한 키(KeyboardEvent.code, 없으면 key) */
  learned: string[]
}

export type JimffShootBy = 'timer' | 'press'

export interface JimffSettings {
  /** 한 번에 찍는 컷 수 1~4 */
  cuts: number
  /** 첫 컷 전 카운트다운(초) */
  firstSec: number
  /** 셔터 — timer: 카운트다운이 끝나면 저절로 · press: 컷마다 손님이 리모컨을 누르면 gapSec 을 세고 찍는다(레드카펫만, 2026-12-24 사용자) */
  shootBy: JimffShootBy
  /** 컷 사이 카운트다운(초) — press 면 「누른 뒤」 세는 초 */
  gapSec: number
  /** 결과 화면에 머무는 시간(초) — 지나면 대기 화면 */
  resultSec: number
  /** 다 찍은 뒤 찍은 사진을 보여 주는 시간(초) — 이 안에 리모컨을 누르면 다시 찍기를 묻고, 안 누르면 넘어간다. 0 이면 바로 넘어간다 */
  reviewSec: number
  /** 포즈 안내 — 컷마다 차례로(모자라면 처음부터) */
  poses: string[]
  frame: JimffFrame
  /** 한 손님당 인화 매수 — 운영계획(안): 4×6 사진 2장 */
  copies: number
  /** AI 시상식 의상 · 수상 문구(운영계획(안) 07) — 끄면 찍은 사진 그대로 */
  ai: boolean
  /** 시즌 — auto: 12/31 까지 겨울(xmas) · 1/1 부터 신년(awards.ts) */
  season: JimffSeasonSetting
  /** AI 사진 모델 — best: GPT Image 2.6(얼굴 · 구도 좋음, 비쌈 · 1분 남짓) · mid: FLUX.3(기본, 값 1/3 · 45초) · fast: Seedream(싸고 빠름) — awards.ts */
  aiModel: JimffAiModel
  /** AI 화질 기본값의 판 — 기본을 바꾸면 올린다. 옛 판으로 저장된 기기는 새 기본값으로 한 번 바뀐다 */
  aiRev: number
  rotation: JimffRotation
  /** 세로 · 가로 — 라이브뷰 · 찍힌 사진 · 레드카펫 인화본 모양이 같이 바뀐다(사주 · 관상은 늘 세로 얼굴 사진) */
  orientation: JimffOrientation
  /** 안내 목소리 · 효과음(카운트다운 삑 · 셔터) — 무대 TV 와 터치 화면이 같이 따른다 */
  sound: boolean
  /** 안내 소리 크기 10~100 */
  soundVol: number
  stageSide: JimffStageSide
  /** 흐름 기본값의 판 — 옛 판으로 저장된 기기는 새 기본(확인 화면 끔 등)으로 한 번 바뀐다 */
  flowRev: number
  /** 라이브뷰만 좌우 반전(찍힌 사진은 늘 그대로 — 백월 글씨가 뒤집히지 않게) */
  mirror: boolean
  remote: JimffRemoteSettings
  /** 터치 화면에서 고를 수 있는 프로그램(두 화면판) — 적어도 하나 */
  programs: JimffProgram[]
  /** 사주 · 관상 — 얼굴을 따라 키우는 한도(10 = 그대로, 30 = 3배). readingY 는 2026-12-18 얼굴 따라가기로 바꾸며 쓰지 않는다(예전 설정 읽기용) */
  readingZoom: number
  readingY: number
  /** 사주 · 관상 결과 화면 시간(초) · 인화 매수 */
  readingSec: number
  readingCopies: number
  /** 사주 · 관상 AI 초상(관상 = 옛 초상화, 사주 = 새해 소원 카드) — 원본 얼굴과 다르면 찍은 사진으로 */
  readingAi: boolean
  /** 인화 남음 — 인화지를 넣을 때 운영자가 넣고, 인화할 때마다 줄인다 */
  paperLeft: number
  /** 운영자 번호 네 자리 — 터치 화면 오른쪽 위 모서리 2초 뒤에 묻는다(손님이 운영자 화면을 열지 못하게, 1차 점검 S-1). F2(키보드)는 묻지 않는다 */
  operatorPin: string
  /** 인화하는 곳 — booth: 부스 PC 프린터(기본) · desk: 안내데스크 PC 가 받자마자 뽑는다(부스에서 약 10m, 2026-12-18 사용자).
   *  desk 인데 데스크 갤러리에 못 넣으면 부스 프린터로 */
  printAt: 'booth' | 'desk'
  /** AI 레드카펫 — 다 찍으면 무대에서 내려보내고(합성은 뒤에서) 다음 팀이 바로 찍는다(2026-12-20 사용자, 4차 점검 G-1). 끄면 예전처럼 무대에서 합성 · 결과를 본다 */
  aiLeave: boolean
  /** 무대에 서서 TV 를 볼 때 터치 화면이 있는 쪽 — TV 「○○ 터치스크린에서 골라 주세요」 화살표(4차 점검 M-2) */
  touchSide: JimffStageSide
  deskSide: JimffDeskSide
}

export const JIMFF_LIMITS = {
  cuts: [1, 4],
  firstSec: [1, 15],
  gapSec: [1, 15],
  resultSec: [5, 120],
  reviewSec: [0, 20],
  copies: [1, 4],
  readingZoom: [10, 40],
  readingY: [0, 100],
  readingSec: [10, 180],
  readingCopies: [1, 4],
  soundVol: [10, 100],
  paperLeft: [0, 9999],
  poses: 12,
  poseLength: 12,
  learned: 8,
} as const

/** 2 — 2026-12-13 기본 고급 → 중간 */
export const AI_REV = 2
/** 1 — 2026-12-18 찍기 흐름 단순화(사용자 「찍기 흐름도 좀 더 단순화」): 찍은 사진 확인 화면 끔 · 컷 사이 3초 */
export const FLOW_REV = 1

export const DEFAULT_JIMFF_SETTINGS: JimffSettings = {
  cuts: 4,
  firstSec: 5,
  gapSec: 3,
  shootBy: 'timer',
  // 20 → 30초(4차 점검 G-5): 휴대폰을 꺼내 QR 을 찍기에 20초는 짧았다
  resultSec: 30,
  // 다 찍으면 바로 만들기로(확인 · 다시 찍기 단계 없음 — 다시 찍기는 운영자 화면에서). 0 이 아니면 예전처럼 확인 화면
  reviewSec: 0,
  poses: ['브이', '손하트', '볼하트', '자유 포즈'],
  frame: 'B',
  copies: 2,
  ai: true,
  season: 'auto',
  aiModel: 'mid',
  aiRev: AI_REV,
  // 현장 DSLR 은 세로로 넣어 90 이나 270 — 설치 때 운영자 화면에서 고른다. 기본은 돌리지 않음(웹캠 미리보기가 눕지 않게)
  rotation: 0,
  orientation: 'portrait',
  sound: true,
  soundVol: 80,
  stageSide: 'right',
  flowRev: FLOW_REV,
  // 라이브뷰는 거울처럼(2026-12-12 사용자 지시) — 손님이 화면을 거울로 보고 선다. 찍힌 사진은 늘 그대로(백월 글씨)
  mirror: true,
  remote: { space: true, clicker: true, shutter: true, learned: [] },
  programs: [...JIMFF_PROGRAMS],
  readingZoom: 30,
  readingY: 30,
  readingSec: 40,
  readingCopies: 1,
  readingAi: true,
  paperLeft: 0,
  operatorPin: '2580',
  printAt: 'desk',
  aiLeave: true,
  touchSide: 'left',
  // 현장 배치를 보고 운영자 화면에서 고른다 — 틀린 화살표보다 없는 것이 낫다
  deskSide: 'none',
}

const int = (v: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback

/** 포즈 한 줄 고르기 — 공백 정리 · 길이 제한 · 빈 줄 · 겹친 줄 빼기 */
export function cleanPoses(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const pose = item.replace(/\s+/g, ' ').trim().slice(0, JIMFF_LIMITS.poseLength)
    if (pose && !out.includes(pose)) out.push(pose)
    if (out.length >= JIMFF_LIMITS.poses) break
  }
  return out
}

export function normalizeJimffSettings(raw: unknown): JimffSettings {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_JIMFF_SETTINGS
  const remote = r.remote && typeof r.remote === 'object' ? (r.remote as Record<string, unknown>) : {}
  const poses = cleanPoses(r.poses)
  const learned = Array.isArray(remote.learned)
    ? [...new Set(remote.learned.filter((k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 40))].slice(0, JIMFF_LIMITS.learned)
    : []
  // 옛 흐름 판으로 저장된 기기 — 확인 화면 · 컷 사이 초를 새 기본으로 한 번 바꾼다(다른 값은 그대로)
  const oldFlow = r.flowRev !== FLOW_REV && raw !== null && raw !== undefined
  return {
    cuts: int(r.cuts, JIMFF_LIMITS.cuts, d.cuts),
    firstSec: int(r.firstSec, JIMFF_LIMITS.firstSec, d.firstSec),
    gapSec: oldFlow ? d.gapSec : int(r.gapSec, JIMFF_LIMITS.gapSec, d.gapSec),
    resultSec: int(r.resultSec, JIMFF_LIMITS.resultSec, d.resultSec),
    reviewSec: oldFlow ? d.reviewSec : int(r.reviewSec, JIMFF_LIMITS.reviewSec, d.reviewSec),
    poses: poses.length ? poses : [...d.poses],
    frame: r.frame === 'A' || r.frame === 'B' || r.frame === 'C' ? r.frame : d.frame,
    copies: int(r.copies, JIMFF_LIMITS.copies, d.copies),
    ai: typeof r.ai === 'boolean' ? r.ai : d.ai,
    season: r.season === 'auto' || r.season === 'xmas' || r.season === 'newyear' ? r.season : d.season,
    aiModel: r.aiRev === AI_REV && isAiModel(r.aiModel) ? r.aiModel : d.aiModel,
    aiRev: AI_REV,
    rotation: r.rotation === 0 || r.rotation === 90 || r.rotation === 270 ? r.rotation : d.rotation,
    orientation: r.orientation === 'landscape' || r.orientation === 'portrait' ? r.orientation : d.orientation,
    sound: typeof r.sound === 'boolean' ? r.sound : d.sound,
    soundVol: int(r.soundVol, JIMFF_LIMITS.soundVol, d.soundVol),
    stageSide: r.stageSide === 'left' || r.stageSide === 'right' ? r.stageSide : d.stageSide,
    shootBy: r.shootBy === 'press' || r.shootBy === 'timer' ? r.shootBy : d.shootBy,
    flowRev: FLOW_REV,
    mirror: typeof r.mirror === 'boolean' ? r.mirror : d.mirror,
    remote: {
      space: typeof remote.space === 'boolean' ? remote.space : d.remote.space,
      clicker: typeof remote.clicker === 'boolean' ? remote.clicker : d.remote.clicker,
      shutter: typeof remote.shutter === 'boolean' ? remote.shutter : d.remote.shutter,
      learned,
    },
    // 2026-12-23 사용자 「고를 수 있는 프로그램은 옛날 버전의 잔재」 — 이제는 늘 레드카펫 한 체험(찍은 얼굴로 관상 · 생년월일로 사주). 켜고 끄기를 없애고 늘 전부
    programs: [...JIMFF_PROGRAMS],
    readingZoom: int(r.readingZoom, JIMFF_LIMITS.readingZoom, d.readingZoom),
    readingY: int(r.readingY, JIMFF_LIMITS.readingY, d.readingY),
    readingSec: int(r.readingSec, JIMFF_LIMITS.readingSec, d.readingSec),
    readingCopies: int(r.readingCopies, JIMFF_LIMITS.readingCopies, d.readingCopies),
    readingAi: typeof r.readingAi === 'boolean' ? r.readingAi : d.readingAi,
    paperLeft: int(r.paperLeft, JIMFF_LIMITS.paperLeft, d.paperLeft),
    operatorPin: typeof r.operatorPin === 'string' && /^\d{4}$/.test(r.operatorPin) ? r.operatorPin : d.operatorPin,
    printAt: r.printAt === 'desk' || r.printAt === 'booth' ? r.printAt : d.printAt,
    aiLeave: typeof r.aiLeave === 'boolean' ? r.aiLeave : d.aiLeave,
    touchSide: r.touchSide === 'left' || r.touchSide === 'right' ? r.touchSide : d.touchSide,
    deskSide: r.deskSide === 'left' || r.deskSide === 'right' || r.deskSide === 'none' ? r.deskSide : d.deskSide,
  }
}

// ───────────── 컷 수 ↔ 인화 틀 ─────────────

/** 이 틀에 맞는 컷 수 — A · C 한 컷, B 네 컷 */
export function frameCuts(frame: JimffFrame): number {
  return frame === 'B' ? 4 : 1
}

/** 실제로 인화할 틀 — 한 컷이면 A · C(B 를 골라 놨으면 A), 두 컷 이상이면 B(2×2) */
export function effectiveFrame(s: Pick<JimffSettings, 'cuts' | 'frame'>): JimffFrame {
  if (s.cuts === 1) return s.frame === 'B' ? 'A' : s.frame
  return 'B'
}

/** 설정 화면에 띄울 알림 — 컷 수와 틀이 어긋나면 */
export function frameNotice(s: Pick<JimffSettings, 'cuts' | 'frame'>): string | null {
  const used = effectiveFrame(s)
  if (used !== s.frame) return `${s.cuts}컷이라 ${FRAME_LABELS[s.frame]} 대신 ${FRAME_LABELS[used]} 틀로 인화해요.`
  if (used === 'B' && s.cuts < 4) return s.cuts === 2 ? 'B 네 컷 틀에 2장을 나란히 넣어요(칸이 세로로 길어져요).' : 'B 네 컷 틀에 3장을 넣어요(위 두 칸 · 아래 넓은 한 칸).'
  return null
}

export const FRAME_LABELS: Record<JimffFrame, string> = { A: 'A 한 컷', B: 'B 네 컷', C: 'C 와인' }

/** 컷 수를 바꾸면 틀도 맞춘다 — 1컷이면 A(C 였으면 C), 2컷 이상이면 B */
export function withCuts(s: JimffSettings, cuts: number): JimffSettings {
  const n = int(cuts, JIMFF_LIMITS.cuts, s.cuts)
  return { ...s, cuts: n, frame: n === 1 ? (s.frame === 'C' ? 'C' : 'A') : 'B' }
}

/** 틀을 바꾸면 컷 수도 맞춘다 — A · C 는 한 컷, B 는 (지금 한 컷이면) 네 컷 */
export function withFrame(s: JimffSettings, frame: JimffFrame): JimffSettings {
  return { ...s, frame, cuts: frame === 'B' ? (s.cuts === 1 ? 4 : s.cuts) : 1 }
}

/** 밖에서 바꿀 수 있는 설정 — 판 번호 · 프로그램(늘 전부)은 빼고 전부(2026-12-23 사용자 「데스크에서도 기기의 모든 것을」) */
export const JIMFF_PATCH_KEYS = (Object.keys(DEFAULT_JIMFF_SETTINGS) as (keyof JimffSettings)[]).filter((k) => k !== 'aiRev' && k !== 'flowRev' && k !== 'programs')

/** 설정 일부 바꾸기 — 운영자 화면 · 설정 팝업 · 데스크 원격 · 통합 관리자가 모두 이것으로.
 *  컷 수 → 틀, 틀 → 컷 수를 같이 맞추고, 가로 카메라면 회전을 그대로 둔다. 모르는 칸은 버리고 값은 normalize 가 범위에 맞춘다 */
export function patchJimffSettings(patch: Record<string, unknown>): JimffSettings {
  const pick = Object.fromEntries(JIMFF_PATCH_KEYS.filter((k) => k in patch).map((k) => [k, patch[k]])) as Partial<JimffSettings>
  return writeJimffSettings((prev) => {
    let next = normalizeJimffSettings({ ...prev, ...pick })
    if ('cuts' in pick) next = withCuts(next, Number(pick.cuts))
    else if ('frame' in pick && next.frame) next = withFrame(next, next.frame)
    if (pick.orientation === 'landscape') next = { ...next, rotation: 0 }
    return next
  })
}

/** n번째 컷(0부터)의 포즈 */
export function poseAt(poses: string[], i: number): string {
  return poses.length ? poses[i % poses.length] : ''
}

// ───────────── 저장소(이 기기) ─────────────

const KEY = 'acscent-jimff-cinema-v1'
let cacheRaw: string | null | undefined
let cache: JimffSettings = DEFAULT_JIMFF_SETTINGS
const listeners = new Set<() => void>()

export function readJimffSettings(): JimffSettings {
  if (typeof window === 'undefined') return DEFAULT_JIMFF_SETTINGS
  let raw: string | null = null
  try { raw = window.localStorage.getItem(KEY) } catch { raw = null }
  if (raw === cacheRaw) return cache
  cacheRaw = raw
  try { cache = normalizeJimffSettings(raw ? JSON.parse(raw) : null) } catch { cache = DEFAULT_JIMFF_SETTINGS }
  return cache
}

export function writeJimffSettings(next: JimffSettings | ((prev: JimffSettings) => JimffSettings)): JimffSettings {
  const value = normalizeJimffSettings(typeof next === 'function' ? next(readJimffSettings()) : next)
  try { window.localStorage.setItem(KEY, JSON.stringify(value)) } catch { /* 저장 공간 없음 — 이번 화면에서만 */ }
  cacheRaw = undefined
  listeners.forEach((fn) => fn())
  return value
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useJimffSettings(): JimffSettings {
  return useSyncExternalStore(subscribe, readJimffSettings, () => DEFAULT_JIMFF_SETTINGS)
}

// ───────────── 오늘 촬영 수(이 기기, 한국 날짜) ─────────────
// 관리자 창 「통계」(src/lib/booth/stats.ts)는 데모 주소에서 세지 않는다 — 운영자 화면의 「오늘 촬영」은 이 기기에서 따로 센다.

const COUNT_KEY = 'acscent-jimff-cinema-today-v1'
const KST = 9 * 3600_000
export const kstToday = (ts = Date.now()) => new Date(ts + KST).toISOString().slice(0, 10)

export function readTodayShots(ts = Date.now()): number {
  if (typeof window === 'undefined') return 0
  try {
    const v = JSON.parse(window.localStorage.getItem(COUNT_KEY) || 'null') as { day?: string; n?: number } | null
    return v && v.day === kstToday(ts) && typeof v.n === 'number' ? v.n : 0
  } catch { return 0 }
}

export function addTodayShot(ts = Date.now()) {
  try { window.localStorage.setItem(COUNT_KEY, JSON.stringify({ day: kstToday(ts), n: readTodayShots(ts) + 1 })) } catch { /* 없음 */ }
  listeners.forEach((fn) => fn())
}

export function useTodayShots(): number {
  return useSyncExternalStore(subscribe, () => readTodayShots(), () => 0)
}
