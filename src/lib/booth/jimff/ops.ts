// 「JIMFFLEX」 통합 관리자(jimfflex.vercel.app/admin, 2026-12-21 사용자 「포토부스 및 사이니지를 통합적으로 관리하는 관리자 페이지 —
// 모든 기능을 원격으로 제어 · 통계」) ↔ 현장 기기(무대 TV · 터치 화면 · 안내데스크).
//
// 통신은 Supabase 실시간 방송 하나(채널 OPS_CHANNEL):
//   기기 → 'st'  : 5초마다 지금 상태(누가 봐도 괜찮은 것만 — 손님 사진 · 생년월일은 보내지 않는다)
//   관리자 → 'ping' : 지금 상태를 바로 보내 달라
//   관리자 → 'bell' : { id, dev } 명령이 있다는 초인종. 명령 몸통은 서버(/api/jimff-ops/cmd/<id>)에서 받는다 —
//                    서버에는 로그인한 관리자만 명령을 쓸 수 있어, 채널 이름을 안 누가 초인종을 흉내 내도 기기는 아무것도 하지 않는다
//   기기 → 'ack'  : { id, ok, note }
import { RealtimeClient, type RealtimeChannel } from '@supabase/supabase-js'
import type { DeviceAct } from '@/lib/ops-monitor/shared'

export const OPS_CHANNEL = 'jimff-ops-v1'
/** 이만큼 소식이 없으면 꺼진 기기로 본다 */
export const OPS_GONE_MS = 16_000
export const OPS_BEAT_MS = 5_000

export type OpsRole = 'stage' | 'touch' | 'desk'
export const OPS_ROLE_LABEL: Record<OpsRole, string> = { stage: '무대 TV', touch: '터치 화면', desk: '안내데스크' }

/** 관리자가 보낼 수 있는 명령 */
export type OpsCmd =
  | 'idle' // 무대 — 처음 화면으로(지금 팀 끝내기)
  | 'operator' // 무대 — 운영자 화면 열기
  | 'set' // 무대 — 설정 바꾸기(arg = 바꿀 값)
  | 'reload' // 화면 새로고침
  | 'update' // 앱 새 판 받기(손님이 없을 때 다시 켜짐)
  | 'restart' // 앱 다시 켜기(받아 둔 새 판이 있으면 그것으로)
export const OPS_CMDS: OpsCmd[] = ['idle', 'operator', 'set', 'reload', 'update', 'restart']

export interface OpsApp { version: string; build: string; newer: boolean; staged: string | null; guest: string; error: string }

export interface OpsStatus {
  dev: string
  role: OpsRole
  /** 이 기기에서 처음 연 때(여러 창이 같은 dev 를 쓰면 늦게 연 것이 맞다) */
  since: number
  at: number
  /** 화면 주소의 판(웹 배포) — 기기가 옛 화면을 들고 있나 */
  web: string
  app: OpsApp | null
  /** 무대 — 지금 단계 · 프로그램 · 오늘 찍은 팀 · AI 만드는 중 · 카메라 · 운영자 화면 · 설정 */
  phase?: string
  program?: string | null
  todayShots?: number
  making?: boolean
  camera?: string
  operator?: boolean
  settings?: Record<string, unknown>
  /** 터치 — 지금 화면 · 무대와 이어졌나 */
  view?: string
  linked?: boolean
  /** 데스크 — 오늘 결과 수 · 인화 기다리는 수 */
  items?: number
  waiting?: number
  /** 데스크 — 프린터(DS620)가 알려 준 남은 인화 장수 · 모를 때 이유(2026-12-24) */
  paper?: { left: number | null; why: string | null }
  /** 이 기기가 최근 10분 동안 한 일(성공 · 실패) — 사무실 상황판 크론이 1분마다 받아 기록에 옮긴다(2026-12-23) */
  acts?: DeviceAct[]
}

export interface OpsBell { id: string; dev: string }
export interface OpsAck { id: string; dev: string; ok: boolean; note?: string }
export interface OpsCommand { id: string; dev: string; cmd: OpsCmd; arg?: unknown; at: number }

export const isOpsCmd = (v: unknown): v is OpsCmd => typeof v === 'string' && (OPS_CMDS as string[]).includes(v)
export const isOpsId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{12,40}$/.test(v)
export const isOpsDev = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{4,40}$/.test(v)

type Handlers = { st?: (s: OpsStatus) => void; ping?: () => void; bell?: (b: OpsBell) => void; ack?: (a: OpsAck) => void; up?: (up: boolean) => void }

/** 채널 하나 — 끊기면 클라이언트째 새로 만들어 다시 붙는다(remote/link.ts 와 같은 까닭) */
export function openOps(on: Handlers) {
  let now: { sb: RealtimeClient; ch: RealtimeChannel } | null = null
  let closed = false, up = false, timer = 0
  const set = (v: boolean) => { if (v !== up) { up = v; on.up?.(v) } }
  const drop = () => {
    const old = now
    now = null
    if (!old) return
    void old.ch.unsubscribe().catch(() => {})
    window.setTimeout(() => old.sb.disconnect(), 300)
  }
  const join = () => {
    if (closed) return
    drop(); set(false)
    const sb = new RealtimeClient(`${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/^http/, 'ws')}/realtime/v1`, { heartbeatIntervalMs: 10_000, params: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
    const ch = sb.channel(OPS_CHANNEL, { config: { broadcast: { self: false, ack: false } } })
    now = { sb, ch }
    ch.on('broadcast', { event: 'st' }, ({ payload }) => { if (now?.ch === ch && payload) on.st?.(payload as OpsStatus) })
    ch.on('broadcast', { event: 'ping' }, () => { if (now?.ch === ch) on.ping?.() })
    ch.on('broadcast', { event: 'bell' }, ({ payload }) => { if (now?.ch === ch && payload) on.bell?.(payload as OpsBell) })
    ch.on('broadcast', { event: 'ack' }, ({ payload }) => { if (now?.ch === ch && payload) on.ack?.(payload as OpsAck) })
    ch.subscribe((status) => {
      if (closed || now?.ch !== ch) return
      if (status === 'SUBSCRIBED') { window.clearTimeout(timer); set(true); return }
      set(false); window.clearTimeout(timer); timer = window.setTimeout(join, 3000)
    })
    window.clearTimeout(timer); timer = window.setTimeout(() => { if (!up) join() }, 12_000)
  }
  const online = () => join()
  window.addEventListener('online', online)
  join()
  return {
    send(event: 'st' | 'ping' | 'bell' | 'ack', payload: unknown) { if (up && now?.sb.isConnected()) void now.ch.send({ type: 'broadcast', event, payload }) },
    up: () => up,
    close() { closed = true; window.clearTimeout(timer); window.removeEventListener('online', online); drop() },
  }
}

/** 이 기기 · 이 역할의 이름(브라우저에 남긴다 — 앱을 다시 켜도 같은 기기) */
export function opsDevId(role: OpsRole): string {
  const key = `jimff-ops-dev-${role}`
  try {
    const old = window.localStorage.getItem(key)
    if (old && /^[a-z0-9-]{4,40}$/.test(old)) return old
    const id = `${role}-${Math.random().toString(36).slice(2, 8)}`
    window.localStorage.setItem(key, id)
    return id
  } catch { return `${role}-tmp` }
}
