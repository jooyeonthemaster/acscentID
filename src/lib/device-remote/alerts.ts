// 매장 기기 문제 알림(서버 전용, 2026-12-21 사용자 지시 「알림은 acscent-erp 연동해서 노션을 통해」).
// 여기서 문제를 가려 ERP 로 보내면, ERP 가 노션 「기기알림」 표에 한 줄 + 받는 사람 @멘션 댓글을 단다(노션 앱이 폰으로 알림).
//   ERP: POST {ERP_DEVICE_ALERT_URL} · Authorization: Bearer {ERP_DEVICE_ALERT_TOKEN} (ERP 쪽 lib/neander/device/server/device-alert.ts)
// 알리는 것(영업 시간 · 알림 켬일 때만 — control.alerts):
//   꺼짐       신호가 offlineMin 분 넘게 없다(5분마다 크론 /api/cron/device-watch) → 다시 오면 「다시 켜짐」
//   카메라     앱 안인데 캐논 카메라가 3분 넘게 안 잡힌다 → 다시 잡히면 「해결」
//   프린터     사진 프린터가 3분 넘게 꺼짐 · 못 찾음 · 오류(앱 1.2.8 부터) → 돌아오면 「해결」
//   인쇄 실패  20분 안에 두 번
//   AI · 서버  15분 안에 세 번(체험 결과를 못 만들거나 QR 을 못 만듦)
// 같은 종류는 30분에 한 번만(열린 문제는 해결될 때까지 다시 안 알린다).

import { deviceLabel, withinHours, type AlertSettings, type DeviceEvent, type DeviceStatus, type StoredStatus } from './shared'
import type { AlertState } from './store'

/** screen = 화면 · 송출(사무실 상황판의 사이니지 · 터치 화면 — 2026-12-23 ERP 에 더함) */
export type AlertKind = 'offline' | 'camera' | 'printer' | 'print-fail' | 'api-fail' | 'screen' | 'test'
export interface DeviceAlert {
  device: string
  kind: AlertKind
  /** problem = 문제 생김 · resolved = 해결 */
  state: 'problem' | 'resolved'
  title: string
  message: string
  at: number
}

const COOLDOWN_MS = 30 * 60_000
const BAD_BEATS = 3

export const remoteUrl = (device: string) => `${(process.env.NEXT_PUBLIC_SITE_URL || 'https://www.acscent.co.kr').replace(/\/+$/, '')}/device-remote?d=${encodeURIComponent(device)}`

/**
 * ERP 로 보낸다 — 설정이 없으면 보내지 않고 이유를 돌려준다. 던지지 않는다.
 * via: 별내 원격 관리 밖의 기기(사무실 상황판 — JIMFFLEX · 사이니지)는 노션에 보일 이름 · 손댈 곳 주소를 따로 준다
 */
export async function sendToErp(alert: DeviceAlert, via?: { label?: string; link?: string }): Promise<{ ok: boolean; error?: string }> {
  const url = process.env.ERP_DEVICE_ALERT_URL?.trim()
  const token = process.env.ERP_DEVICE_ALERT_TOKEN?.trim()
  if (!url || !token) return { ok: false, error: 'ERP 알림 설정이 없어요. 서버에 ERP_DEVICE_ALERT_URL · ERP_DEVICE_ALERT_TOKEN 을 넣어 주세요.' }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...alert, deviceLabel: via?.label ?? deviceLabel(alert.device), link: via?.link ?? remoteUrl(alert.device) }),
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return { ok: false, error: `ERP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}` }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

const hm = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' }).format(new Date(ts))
const recent = (events: DeviceEvent[], kind: DeviceEvent['kind'], windowMs: number, now: number) => events.filter((e) => e.kind === kind && now - e.at < windowMs)

/** 신호 하나를 받고 나서 — 보낼 알림을 고르고 알림 상태를 고친다(순수 함수: 보내기 · 저장은 부르는 쪽) */
export function judgeBeat(input: {
  device: string; status: StoredStatus; events: DeviceEvent[]; settings: AlertSettings; state: AlertState; now: number
}): { alerts: DeviceAlert[]; state: AlertState; changed: boolean } {
  const { device, status, events, settings, now } = input
  const state: AlertState = { open: { ...input.state.open }, sent: { ...input.state.sent }, bad: { ...input.state.bad } }
  const before = JSON.stringify(input.state)
  const alerts: DeviceAlert[] = []
  const live = settings.enabled && withinHours(settings, now)
  const name = deviceLabel(device)
  const push = (kind: AlertKind, s: DeviceAlert['state'], title: string, message: string) => alerts.push({ device, kind, state: s, title, message, at: now })

  // 꺼졌다가 다시 옴 — 영업 시간이 아니어도 「해결」은 알린다(열려 있던 문제를 닫는다)
  if (state.open.offline) {
    const since = state.open.offline
    delete state.open.offline
    if (settings.enabled) push('offline', 'resolved', `${name} 연결 복구`, `${hm(since)}에 응답 없음 알림을 보냈고, ${hm(now)}에 다시 연결됐어요. 원격 관리 화면에서 상태를 확인해 주세요.`)
  }

  // 오래 열린 상태가 이어지는지(카메라 · 프린터) — 앱 안 · 가상 손님 시험이 아닐 때만
  const watch = (kind: 'camera' | 'printer', bad: boolean, problem: string, fixed: string) => {
    if (!status.inApp || status.fakeGuest) { state.bad[kind] = 0; return }
    if (bad) {
      state.bad[kind] = (state.bad[kind] ?? 0) + 1
      if (state.bad[kind] >= BAD_BEATS && !state.open[kind] && live && now - (state.sent[kind] ?? 0) > COOLDOWN_MS) {
        state.open[kind] = now
        state.sent[kind] = now
        push(kind, 'problem', `${name} ${kind === 'camera' ? '카메라' : '프린터'} 장애`, problem)
      }
    } else {
      state.bad[kind] = 0
      if (state.open[kind]) {
        delete state.open[kind]
        if (settings.enabled) push(kind, 'resolved', `${name} ${kind === 'camera' ? '카메라' : '프린터'} 복구`, fixed)
      }
    }
  }
  const cam = status.camera
  watch('camera', !!cam && !cam.connected,
    `${cam && !cam.error && !cam.reachable ? '카메라 연결 프로그램이' : '캐논 카메라가'} 3분 넘게 ${cam && !cam.error && !cam.reachable ? '응답하지 않아' : '연결되지 않아'} 손님이 사진을 찍지 못해요. 매장에 카메라 전원 · USB 선 · 렌즈 캡을 확인해 달라고 해 주세요.${cam?.error ? ` 오류 내용: ${cam.error.slice(0, 80)}` : ''}`,
    `캐논 카메라가 다시 연결됐어요${cam?.model ? `(${cam.model})` : ''}.`)
  // 프린터 상태는 앱 1.2.8 부터 온다(null = 모름 → 알리지 않음)
  watch('printer', !!status.printerState && status.printerState !== 'ok',
    `사진 프린터가 3분 넘게 ${status.printerState === 'missing' ? '보이지 않아' : status.printerState === 'offline' ? '연결이 끊겨' : '오류 상태라'} 인쇄할 수 없어요. 매장에 프린터 전원 · USB 선 · 용지를 확인해 달라고 해 주세요.${status.printerDetail ? ` 오류 내용: ${status.printerDetail.slice(0, 80)}` : ''}`,
    `사진 프린터가 다시 연결됐어요${status.printer ? `(${status.printer})` : ''}.`)

  if (live) {
    const fails = recent(events, 'print-fail', 20 * 60_000, now)
    if (fails.length >= 2 && now - (state.sent['print-fail'] ?? 0) > COOLDOWN_MS) {
      state.sent['print-fail'] = now
      push('print-fail', 'problem', `${name} 인쇄 실패 ${fails.length}번`, `최근 20분 동안 인쇄가 ${fails.length}번 실패했어요. 매장에 용지 · 리본 · 프린터 전원을 확인해 달라고 해 주세요. 마지막 오류: ${fails[fails.length - 1].detail.slice(0, 120)}`)
    }
    const api = recent(events, 'api-fail', 15 * 60_000, now)
    if (api.length >= 3 && now - (state.sent['api-fail'] ?? 0) > COOLDOWN_MS) {
      state.sent['api-fail'] = now
      const programs = [...new Set(api.map((e) => e.program).filter(Boolean))].join(' · ') || '체험'
      push('api-fail', 'problem', `${name} 결과 생성 실패 ${api.length}번`, `최근 15분 동안 ${programs}에서 서버 · AI 요청이 ${api.length}번 실패했어요. 인터넷이나 AI 서버 문제일 수 있어요. 마지막 오류: ${api[api.length - 1].detail.slice(0, 120)}`)
    }
  }

  return { alerts, state, changed: JSON.stringify(state) !== before }
}

const hm24 = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts))
function spanText(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  return min < 60 ? `${min}분` : `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ''}`
}
/** 앱이 꺼졌다 다시 켜진 것을 알아챈다(2026-12-23 「앱 종료가 되었으면 그것도 기록에」) — 새 화면의 첫 신호(켜짐 기록을 실은 것)를 받을 때.
 *  지난 신호가 3분 넘게 전이고 다른 화면이었으면 「앱 꺼져 있었음」 한 줄. 다시 불러오기(몇 초)는 적지 않는다.
 *  인터넷만 끊긴 것은 화면이 살아 있어 새로 켜지지 않는다 — 그건 net-watch 의 「인터넷 끊김」이 적는다 */
export function offSpanEvent(prev: StoredStatus | null, status: DeviceStatus, now: number): DeviceEvent | null {
  if (!prev || !status.bootAt || prev.bootAt === status.bootAt) return null
  // 새 화면이 켜진 때(서버 시계로) — 기기 시계는 틀릴 수 있어 「켜진 지 얼마나」만 쓴다
  const bootedAt = now - Math.min(10 * 60_000, Math.max(0, status.at - status.bootAt))
  const gap = bootedAt - prev.receivedAt
  if (gap < 3 * 60_000) return null
  const why = prev.closing?.reason ?? (prev.screen === 'admin' ? '관리자 창이 열린 채 연결이 끊겼어요. 관리자 창에서 앱을 끈 것으로 보여요' : '닫힌다는 신호 없이 응답이 끊겼어요. PC 전원이 꺼졌거나 앱이 멈췄을 수 있어요')
  return { at: bootedAt - 1, kind: 'off', program: null, detail: `${hm24(prev.receivedAt)} ~ ${hm24(bootedAt)} (${spanText(gap)}) · ${why}` }
}

/** 5분마다 — 신호가 끊긴 기기(꺼짐) */
export function judgeOffline(input: { device: string; status: StoredStatus | null; settings: AlertSettings; state: AlertState; now: number }): DeviceAlert | null {
  const { device, status, settings, state, now } = input
  if (!status || state.open.offline || !settings.enabled || !withinHours(settings, now)) return null
  // 관리자 창에서 스스로 끈 것은 문제가 아니다 — 꺼짐 알림을 보내지 않는다(상황판엔 「앱 종료됨」, 2026-12-23)
  if (status.closing?.admin) return null
  const silent = now - status.receivedAt
  if (silent < settings.offlineMin * 60_000) return null
  state.open.offline = now
  state.sent.offline = now
  return {
    device, kind: 'offline', state: 'problem', at: now,
    title: `${deviceLabel(device)} ${status.closing ? '연결 끊김' : '응답 없음'}`,
    message: status.closing
      ? `${hm(status.closing.at)}에 앱이 꺼진 뒤 ${Math.round(silent / 60_000)}분째 응답이 없어요. 일부러 끈 게 아니면 매장에 앱을 다시 실행해 달라고 해 주세요. 꺼진 이유: ${status.closing.reason}`
      : `${hm(status.receivedAt)} 뒤로 ${Math.round(silent / 60_000)}분째 응답이 없어요. 매장에 기기 전원과 인터넷, 앱이 멈췄는지 확인해 달라고 해 주세요.`,
  }
}
