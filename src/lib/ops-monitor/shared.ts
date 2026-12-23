// 사무실 상황판(/ops-monitor, 2026-12-23 사용자 「오래 원격으로 운영 중인 포토부스 · 사이니지 송출 대시보드 — 사무실에 늘 켜 두고,
// 문제가 생기면 그 모니터에 로그와 함께 경고, 바로 노션 알림」) — 서버 · 화면이 같이 쓰는 모양(순수).
//
// 서버가 1분마다(크론 /api/cron/ops-watch) 현장 기기에 직접 물어 본다:
//   별내 체험기     기기가 1분마다 보내 두는 신호(device-config/funground-byeollae/) 를 읽는다 — 알림은 원래대로 별내 원격 관리가 보낸다
//   JIMFFLEX 기기   실시간 채널 jimff-ops-v1 에 「지금 상태」(ping)를 보내 무대 TV · 터치 · 안내데스크 답을 받는다
//   사이니지 PC     원격 채널(sg-<원격 코드 sha256>)로 /api/hello 를 물어 화면 A · B 송출 상태를 받는다
// 판단한 결과(snapshot)와 기록(log)을 저장소 device-config/ops-monitor/ 에 두고, 상황판은 15초마다 읽는다.

import { DEFAULT_ALERTS, type AlertSettings } from '@/lib/device-remote/shared'

export type TargetType = 'funground' | 'jimff' | 'signage'
export type JimffRole = 'stage' | 'touch' | 'desk'

export interface TargetDef {
  /** ERP(노션) 기기 이름으로도 쓴다 — [a-z0-9-]{2,24} */
  id: string
  type: TargetType
  role?: JimffRole
  group: string
  label: string
  place: string
  /** 손댈 곳(원격 관리 화면) */
  link: string
  linkLabel: string
}

/** 상황판이 보는 기기 — 새 현장을 붙이면 여기에 */
export const MONITOR_TARGETS: TargetDef[] = [
  { id: 'funground-byeollae', type: 'funground', group: '펀그라운드 별내', label: '별내 체험기', place: '남양주 펀그라운드 별내 · 상설', link: 'https://www.acscent.co.kr/device-remote?d=funground-byeollae', linkLabel: '별내 원격 관리' },
  { id: 'jimff-stage', type: 'jimff', role: 'stage', group: 'JIMFFLEX 포토부스', label: '무대 TV · 촬영', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/admin', linkLabel: 'JIMFFLEX 통합 관리자' },
  { id: 'jimff-touch', type: 'jimff', role: 'touch', group: 'JIMFFLEX 포토부스', label: '터치 화면 · 접수', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/admin', linkLabel: 'JIMFFLEX 통합 관리자' },
  { id: 'jimff-desk', type: 'jimff', role: 'desk', group: 'JIMFFLEX 포토부스', label: '안내데스크 · 인화', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/admin', linkLabel: 'JIMFFLEX 통합 관리자' },
  { id: 'jimff-signage', type: 'signage', group: 'JIMFFLEX 사이니지', label: '사이니지 PC · 화면 2대', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/signage/', linkLabel: '사이니지 원격' },
]
export const targetDef = (id: string) => MONITOR_TARGETS.find((t) => t.id === id) ?? null

/** ok 정상 · warn 살펴볼 것(알림 없음) · bad 문제 · off 영업 시간 밖이라 꺼져 있음 · unknown 아직 모름 · paused 감시 끔 */
export type Health = 'ok' | 'warn' | 'bad' | 'off' | 'unknown' | 'paused'
export const HEALTH_LABEL: Record<Health, string> = { ok: '정상', warn: '확인 필요', bad: '문제', off: '영업 시간 밖', unknown: '신호 기다림', paused: '감시 끔' }

/** ERP(노션)가 받는 종류 — screen 은 화면 · 송출(ERP 2026-12-23 더함) */
export type MonitorKind = 'offline' | 'camera' | 'printer' | 'print-fail' | 'api-fail' | 'screen' | 'test'
export const KIND_LABEL: Record<MonitorKind, string> = { offline: '꺼짐', camera: '카메라', printer: '프린터', 'print-fail': '인쇄 실패', 'api-fail': '결과 만들기 실패', screen: '화면 · 송출', test: '시험' }

export interface MonitorProblem {
  /** 기기 안에서 같은 문제를 가리키는 이름(camera · screen-A …) */
  key: string
  kind: MonitorKind
  title: string
  message: string
  since: number
  /** 노션으로 알렸나 */
  alerted: boolean
  /** 별내처럼 다른 곳이 알리는 문제 */
  external?: boolean
}

export interface MonitorDetail { label: string; value: string; tone?: 'ok' | 'warn' | 'bad' }

export interface TargetView {
  id: string
  health: Health
  summary: string
  lastSeen: number | null
  details: MonitorDetail[]
  problems: MonitorProblem[]
  /** 지금 영업 시간 · 감시 켬 — 이때만 상황판이 소리 · 경고 창을 띄우고 노션으로 알린다 */
  live: boolean
  hours: string
}

export interface MonitorSnapshot { at: number; took: number; targets: TargetView[]; errors: string[] }

export type LogLevel = 'problem' | 'resolved' | 'event' | 'info'
export interface MonitorLogEntry {
  id: string
  at: number
  target: string
  level: LogLevel
  kind: string
  title: string
  message: string
  /** 노션 — sent 보냄 · failed 못 보냄 · quiet 영업 시간 밖이라 안 보냄 · external 별내 원격 관리가 보냄 */
  notion?: 'sent' | 'failed' | 'quiet' | 'external'
  error?: string
}

/** 상황판 설정 — 기기마다 감시 켬 · 알림 시간(별내는 별내 원격 관리 설정을 따른다) */
export interface MonitorTargetConfig { enabled: boolean; alerts: AlertSettings }
export interface MonitorConfig {
  targets: Record<string, MonitorTargetConfig>
  /** 사이니지 원격 코드(사이니지 앱 설정 탭의 8자리) */
  signage: Record<string, { code: string }>
}
export const DEFAULT_TARGET_CONFIG: MonitorTargetConfig = { enabled: true, alerts: { ...DEFAULT_ALERTS, offlineMin: 10 } }
export const SIGNAGE_CODE = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/

export const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']
export function hoursLabel(a: AlertSettings): string {
  const off = a.closedDays.length ? ` · 쉬는 날 ${a.closedDays.map((d) => DAY_NAMES[d]).join('')}` : ''
  return `${a.open}~${a.close}${off}`
}

/** 문제 하나의 상황판 확인 표 — 같은 문제가 다시 열리면(since 가 바뀌면) 다시 울린다 */
export const problemAckKey = (target: string, p: Pick<MonitorProblem, 'key' | 'since'>) => `${target}:${p.key}:${p.since}`
