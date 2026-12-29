// 매장 기기 원격 관리 — 기기 · 서버 · 원격 관리 화면이 같이 쓰는 모양(2026-12-21 사용자 지시 「내가 원격으로 관리하기 편해야 — 부족한 거 다 보완」).
//   기기(별내 체험기 시작 화면)가 1분마다 신호(상태 · 통계 · 문제 기록)를 보내고, 서버가 맡겨 둔 원격 명령(프로그램 켜고 끄기 · 운영 안내 · 다시 불러오기 · 업데이트)을 받아 간다.
//   원격 관리 화면(/device-remote)은 그 상태 · 통계 · 문제를 보고 명령을 맡긴다. 알림은 ERP(노션 「기기알림」 표 + @멘션)로.
// 저장은 비공개 버킷 device-config/<기기>/ 의 JSON(status · stats · events · control · alerts) — 운영 DB 에 SQL 을 따로 넣지 않아도 된다.
// 이 파일은 순수 함수 · 모양만(서버 · 브라우저 둘 다 부른다).

import { emptyFgCell, type FgStatCell, type FgStatsFile } from '@/lib/funground/stats-core'
import type { FgDeviceSettings } from '@/lib/funground/device-settings-core'

/** 원격 관리하는 기기 — 이름(설치 기기 키의 이름) → 화면에 보일 이름 */
export const REMOTE_DEVICES: Record<string, { label: string; place: string }> = {
  'funground-byeollae': { label: '펀그라운드 별내 체험기', place: '남양주 펀그라운드 별내' },
}
export const DEVICE_NAME = /^[a-z0-9-]{2,24}$/
export const deviceLabel = (device: string) => REMOTE_DEVICES[device]?.label ?? (device.startsWith('zz-') ? `시험 기기 ${device}` : device)
/** 원격 관리할 수 있는 기기인가 — 개발 서버에서는 시험 기기(zz-…)도(진짜 기기 기록과 섞이지 않게) */
export const remoteDeviceKnown = (device: string) => Boolean(REMOTE_DEVICES[device]) || (process.env.NODE_ENV !== 'production' && /^zz-[a-z0-9-]+$/.test(device))

/** 신호 간격 — 기기는 1분마다 보낸다 */
export const BEAT_MS = 60_000

export type PrinterState = 'ok' | 'offline' | 'missing' | 'error'
export const PRINTER_LABEL: Record<PrinterState, string> = { ok: '연결됨', offline: '연결 끊김', missing: '못 찾음', error: '오류' }
export interface DeviceCamera { reachable: boolean; connected: boolean; model?: string | null; error?: string | null }
export interface DeviceNoticeState { active: boolean; kind: string; title: string; resumeAt: number | null }

/** 기기가 1분마다 보내는 지금 상태 */
export interface DeviceStatus {
  /** 기기 시계 */
  at: number
  /** 이 화면을 연 때(앱이 켜지거나 다시 불러온 때) */
  bootAt: number
  /** 윈도우 앱 버전(앱 밖이면 null) */
  app: string | null
  /** 화면(웹) 배포 번호 */
  web: string | null
  inApp: boolean
  /** 지금 화면 — start(시작 화면) · admin(관리자 창) · 프로그램(color · next …) */
  screen: string
  notice: DeviceNoticeState
  /** 시작 화면에서 내린 체험 */
  hidden: string[]
  /** 캐논 카메라(카메라 브리지) — 앱 밖이면 null */
  camera: DeviceCamera | null
  /** 앱이 쓰는 사진 프린터 이름(앱 설정 · 없으면 윈도우 기본 프린터) */
  printer: string | null
  /** 프린터 연결(앱 1.2.8 부터 — 예전 앱 · 앱 밖이면 null = 모름) */
  printerState: PrinterState | null
  printerDetail: string | null
  fakeGuest: boolean
  /** 마지막으로 체험을 시작한 때 */
  lastGuestAt: number | null
  /** 마지막으로 인쇄가 된 때 */
  lastPrintAt: number | null
  /** 받아서 해 둔 원격 명령 번호(종류 → 번호) */
  applied: Record<string, number>
  screenSize?: string
  /** 촬영 · 인쇄 자동 설정(예전 화면은 없음) */
  settings?: FgDeviceSettings | null
  /** 화면이 닫히며 보낸 마지막 신호(2026-12-23) — 관리자 창 「앱 종료」면 그 말, 아니면 화면 닫힘(앱 종료 · 윈도우 끄기 · 다시 불러오기).
   *  다시 불러오기면 몇 초 뒤 새 화면의 신호가 덮어 없어진다 — 1분 넘게 남아 있으면 진짜로 꺼진 것 */
  closing?: { at: number; reason: string; /** 관리자 창 「앱 종료」로 스스로 끔(2026-12-23) — 상황판 「앱 종료됨」, 꺼짐 알림 안 보냄 */ admin?: boolean } | null
}
export interface StoredStatus extends DeviceStatus { receivedAt: number }

/** network = 인터넷 끊김(시작 · 끝 · 어디가 끊겼나 — lib/funground/net-watch, 2026-12-23)
 *  off = 꺼져 있던 시간(앱이 꺼졌다 다시 켜지면 서버가 적는다 — /api/device/beat, 2026-12-23) */
export type DeviceEventKind = 'print-fail' | 'api-fail' | 'error' | 'camera' | 'boot' | 'remote' | 'network' | 'off'
export interface DeviceEvent { at: number; kind: DeviceEventKind; program: string | null; detail: string }
export const EVENT_KINDS: readonly DeviceEventKind[] = ['print-fail', 'api-fail', 'error', 'camera', 'boot', 'remote', 'network', 'off']
export const EVENT_LABEL: Record<DeviceEventKind, string> = {
  'print-fail': '인쇄 실패', 'api-fail': '서버 · AI 실패', error: '화면 오류', camera: '카메라', boot: '실행 · 새로고침', remote: '원격 명령', network: '인터넷 끊김', off: '앱 꺼져 있었음',
}

export interface NoticeCommand { active: boolean; kind: string; title: string; message: string; resumeAt: number | null; autoResume: boolean }
export interface AlertSettings {
  enabled: boolean
  /** 알림을 보낼 시간(한국 시간 'HH:MM') — 문을 닫은 밤에 꺼 둔 기기로 알리지 않게 */
  open: string
  close: string
  /** 쉬는 요일(0 = 일요일) */
  closedDays: number[]
  /** 신호가 이만큼(분) 끊기면 꺼짐 알림 */
  offlineMin: number
  /** 요일마다 다른 시간(0 = 일요일) — 있으면 그 요일은 open · close 대신 이것(2026-12-25 재능대: 토 14~17 · 일 14~19) */
  byDay?: Partial<Record<number, { open: string; close: string }>>
}
/** 서버가 맡겨 둔 원격 명령 — 번호(id)는 서버 시각, 기기는 applied 보다 큰 번호만 한다 */
export interface DeviceControl {
  programs?: { id: number; hidden: string[] }
  notice?: { id: number; notice: NoticeCommand }
  reload?: { id: number }
  update?: { id: number }
  /** 촬영 · 인쇄 자동 설정 — 프로그램 목록처럼 바라는 상태(기기는 늘 따른다) */
  settings?: { id: number; value: FgDeviceSettings }
  alerts: AlertSettings
}
export const DEFAULT_ALERTS: AlertSettings = { enabled: true, open: '10:00', close: '19:00', closedDays: [], offlineMin: 15 }

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/
export function cleanAlerts(raw: unknown): AlertSettings {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<AlertSettings>
  const days = Array.isArray(v.closedDays) ? [...new Set(v.closedDays.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort() : []
  const offline = Number(v.offlineMin)
  const byDay: NonNullable<AlertSettings['byDay']> = {}
  for (const [k, h] of Object.entries(v.byDay && typeof v.byDay === 'object' ? v.byDay : {})) {
    const d = Number(k)
    if (Number.isInteger(d) && d >= 0 && d <= 6 && h && HHMM.test(String(h.open)) && HHMM.test(String(h.close))) byDay[d] = { open: h.open, close: h.close }
  }
  return {
    enabled: v.enabled !== false,
    open: typeof v.open === 'string' && HHMM.test(v.open) ? v.open : DEFAULT_ALERTS.open,
    close: typeof v.close === 'string' && HHMM.test(v.close) ? v.close : DEFAULT_ALERTS.close,
    closedDays: days as number[],
    offlineMin: Number.isFinite(offline) ? Math.min(180, Math.max(5, Math.round(offline))) : DEFAULT_ALERTS.offlineMin,
    ...(Object.keys(byDay).length ? { byDay } : {}),
  }
}

/** 한국 시간 — 요일 · 분(0~1439) */
export function kstClock(ts: number) {
  const d = new Date(ts + 9 * 3600_000)
  return { day: d.getUTCDay(), minute: d.getUTCHours() * 60 + d.getUTCMinutes() }
}
const toMinute = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
/** 지금(한국 시간)이 from~to 안인가 — 자정을 넘는 구간(22:30~08:30)도 */
export function inKstWindow(from: string, to: string, ts: number): boolean {
  const { minute } = kstClock(ts)
  const a = toMinute(from), b = toMinute(to)
  return a <= b ? minute >= a && minute < b : minute >= a || minute < b
}
/** 지금이 알림 보낼 영업 시간인가 */
export function withinHours(a: AlertSettings, ts: number): boolean {
  const { day, minute } = kstClock(ts)
  if (a.closedDays.includes(day)) return false
  const h = a.byDay?.[day] ?? a
  const open = toMinute(h.open), close = toMinute(h.close)
  // 여는 때 = 닫는 때 → 하루 내내(24시간 알림, 2026-12-30 롯데)
  if (open === close) return true
  return open <= close ? minute >= open && minute < close : minute >= open || minute < close
}

/** 통계 합치기 — 한 기기가 날마다 · 체험마다 늘리기만 하는 수라, 칸마다 큰 쪽이 맞다(앱을 다시 깔아 기기 쪽이 비어도 서버 것이 남는다) */
export function mergeFgStats(a: FgStatsFile, b: FgStatsFile): FgStatsFile {
  const days: FgStatsFile['days'] = {}
  for (const day of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    const programs: Record<string, FgStatCell> = {}
    const x = a.days[day] ?? {}, y = b.days[day] ?? {}
    for (const p of new Set([...Object.keys(x), ...Object.keys(y)])) {
      const c1 = x[p] ?? emptyFgCell(), c2 = y[p] ?? emptyFgCell()
      programs[p] = {
        start: Math.max(c1.start, c2.start), done: Math.max(c1.done, c2.done), print: Math.max(c1.print, c2.print), qr: Math.max(c1.qr, c2.qr),
        hours: c1.hours.map((h, i) => Math.max(h, c2.hours[i] ?? 0)),
      }
    }
    days[day] = programs
  }
  return { v: 1, days }
}

/** 몇 분 · 몇 시간 전 */
export function ago(ts: number | null | undefined, now = Date.now()): string {
  if (!ts) return '기록 없음'
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return '방금'
  if (s < 3600) return `${Math.floor(s / 60)}분 전`
  if (s < 86400) return `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분 전`
  return `${Math.floor(s / 86400)}일 전`
}
