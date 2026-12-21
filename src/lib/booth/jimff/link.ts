// 「JIMFFLEX」 두 화면판(2026-12-18) — 입구의 터치 화면(JimffTouch)과 무대의 큰 TV(JimffApp)를 잇는다.
// 같은 컴퓨터 · 같은 주소의 두 창이라 BroadcastChannel 로 바로 주고받는다(인터넷 · 서버를 거치지 않는다 — 생년월일도 이 컴퓨터 밖으로 나가지 않는다).
//   터치 → 무대: reserve(고른 프로그램) · cancel · key(터치 창이 앞에 있을 때 눌린 리모컨 키를 넘긴다) · command(직원 메뉴) · touch(1초마다 살아 있음)
//   무대 → 터치: stage(1초마다 + 바뀔 때마다). 기준은 늘 무대다 — 터치 화면은 무대가 알려 준 예약만 믿는다(둘 중 하나가 새로 열려도 어긋나지 않게).

import type { FgBirth } from '@/lib/funground/saju-reading'
import type { PalaceId } from '@/lib/booth/programs/face-reading'

export const JIMFF_PROGRAMS = ['photo', 'saju', 'face'] as const
export type JimffProgram = (typeof JIMFF_PROGRAMS)[number]

/** 화면에 보이는 이름 — flap 은 전광판 네 글자 */
export const PROGRAM_INFO: Record<JimffProgram, { name: string; flap: string; desc: string; note: string }> = {
  photo: { name: '레드카펫 사진', flap: 'STAR', desc: '네 컷을 찍으면 레드카펫 의상을 입혀 뽑아 드리고, 찍은 얼굴로 관상 · 생년월일로 사주를 풀어 QR 로 보내 드려요', note: '1~4명 · 약 2분' },
  saju: { name: '사주', flap: 'SAJU', desc: '생년월일로 2027 정미년을 풀어 접는 카드로 뽑아 드려요', note: '한 분 · 약 1분' },
  face: { name: '관상', flap: 'FACE', desc: '얼굴을 재어 옛 관상서대로 풀고 감정서로 뽑아 드려요', note: '한 분 · 약 1분' },
}

/** 손님이 터치 화면에서 고른 것 */
export interface JimffTicket {
  id: string
  program: JimffProgram
  /** 사주 */
  birth?: FgBirth
  /** 관상 — 먼저 볼 궁 */
  topic?: PalaceId
  /**
   * 레드카펫 + 사주 · 관상(2026-12-20 사용자 「무대 · 사주 · 관상을 하나로」) — 몇 명이 찍나(1~4) · 사람마다 생년월일(건너뛰면 null).
   * 무대가 찍은 얼굴로 관상을 사람 수만큼, 생년월일로 사주를 풀어 인화본 아래 왼쪽(사주) · 오른쪽(관상) QR 로 보낸다(jimff-guests.ts). 없으면 예전 레드카펫
   */
  people?: number
  births?: (FgBirth | null)[]
}

/** 표의 사람 수(1~4) — 예전 표 · 운영자가 바로 시작한 것은 null(얼굴은 찍힌 손님 무리 모두, 사주 없음) */
export const ticketPeople = (t: Pick<JimffTicket, 'people'> | null | undefined): number | null => (t?.people && t.people >= 1 ? Math.min(4, Math.round(t.people)) : null)

/** 무대의 지금 — idle: 비어 있음 · shoot: 찍는 중 · making: 만드는 중 · result: 결과 보는 중 */
export type StagePhase = 'idle' | 'shoot' | 'making' | 'result'

export interface StageBeat {
  t: 'stage'
  /** 어느 무대 화면인지 · 언제 열었는지 — 무대 화면이 여러 개 열리면 가장 늦게 연 것 하나만 쓴다 */
  from: string
  since: number
  phase: StagePhase
  /** 지금 무대에서 하는 것 */
  current: { id: string; program: JimffProgram } | null
  /** 다음 팀(예약) */
  next: { id: string; program: JimffProgram } | null
  programs: JimffProgram[]
  /** 무대가 말하는 중 — 이때(Date.now)까지 터치 화면은 목소리를 미룬다(앞 팀 「내려와 주세요」 · 2026-12-20). 옛 무대 화면은 없음 */
  quiet?: number
}
/** operator: 터치 화면 오른쪽 끝 길게 누르기 → 무대의 운영자 화면을 터치 모니터에(2026-12-18) */
export type StageCommand = 'idle' | 'reprint' | 'operator'
export type LinkMessage =
  | StageBeat
  | { t: 'touch' }
  | { t: 'bye' }
  /** 무대 창이 닫히거나 새로 열린다 — 터치 화면이 12초 기다리지 않고 바로 「준비 중」으로(점검 C-8) */
  | { t: 'stage-bye'; from: string }
  | { t: 'reserve'; ticket: JimffTicket }
  | { t: 'cancel'; id: string }
  | { t: 'key'; code: string; key: string }
  | { t: 'command'; name: StageCommand }

export const BEAT_MS = 1000
/** 이만큼 소식이 없으면 그 화면은 꺼진 것으로 */
// 2026-12-18 5초 → 12초: 분석 중 무대 창이 바쁘거나 가려져 신호가 늦으면 터치 화면이 「준비 중」과 고르기 화면을 오가며 깜빡였다.
// 창을 닫으면 「bye」를 바로 보내므로 이 시간은 앱이 멈췄을 때만 걸린다
export const LOST_MS = 12_000
/** 예약하고 무대가 비었는데 이만큼 시작하지 않으면 예약을 지운다 — 3분 → 90초(4차 점검 G-2) → 45초(5차 점검 G-8: 고르고 떠난 팀의 표 · 생년월일로 다음 팀이 찍혔다) */
export const RESERVE_IDLE_MS = 45_000

export interface JimffLink { send: (message: LinkMessage) => void; close: () => void }

/** 채널 열기 — 데모 주소는 따로(운영 화면과 같은 브라우저에서 열어도 섞이지 않게) */
export function openJimffLink(demo: boolean, onMessage: (message: LinkMessage) => void): JimffLink {
  if (typeof BroadcastChannel === 'undefined') return { send: () => undefined, close: () => undefined }
  const channel = new BroadcastChannel(demo ? 'acscent-jimff-two-demo' : 'acscent-jimff-two')
  let closed = false
  channel.onmessage = (event) => { if (event.data && typeof event.data.t === 'string') onMessage(event.data as LinkMessage) }
  return {
    send: (message) => { if (!closed) channel.postMessage(message) },
    close: () => { closed = true; channel.close() },
  }
}

/**
 * 무대가 예약을 받을 때 — 지금 하는 것 · 이미 받은 것과 같은 표(다시 보낸 것)면 그대로, 꺼 둔 프로그램이면 거절.
 * 이미 다른 팀 예약이 있으면 새 표로 덮어쓰지 않는다(뒤에 온 사람이 앞 팀 예약을 지우지 못하게, 점검 G-4)
 */
export function acceptTicket(ticket: JimffTicket, state: { next: JimffTicket | null; seen: ReadonlySet<string>; programs: JimffProgram[] }): JimffTicket | null {
  if (state.seen.has(ticket.id) || !state.programs.includes(ticket.program)) return state.next
  if (ticket.program === 'saju' && !ticket.birth) return state.next
  if (state.next && state.next.id !== ticket.id) return state.next
  return ticket
}

/** 무대 화면 하나의 이름표 */
export interface StageId { id: string; since: number }
/**
 * 무대 화면이 둘 이상 열렸을 때(2026-12-18 사용자: 「앞 팀이 무대에 있어요」와 「하나를 고르고 무대로 올라가세요」가 서로 깜빡인다 —
 * 예전 탭이 결과 화면에 남아 있으면 두 무대가 서로 다른 상태를 번갈아 알렸다) — 가장 늦게 연 것이 이긴다
 */
export const newerStage = (beat: Pick<StageBeat, 'from' | 'since'>, than: StageId) => beat.since > than.since || (beat.since === than.since && beat.from > than.id)

export const newTicketId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
