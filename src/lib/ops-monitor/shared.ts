// 사무실 상황판(/ops-monitor, 2026-12-23 사용자 「오래 원격으로 운영 중인 포토부스 · 사이니지 송출 대시보드 — 사무실에 늘 켜 두고,
// 문제가 생기면 그 모니터에 로그와 함께 경고, 바로 노션 알림」) — 서버 · 화면이 같이 쓰는 모양(순수).
//
// 서버가 1분마다(크론 /api/cron/ops-watch) 현장 기기에 직접 물어 본다:
//   별내 체험기     기기가 1분마다 보내 두는 신호(device-config/funground-byeollae/) 를 읽는다 — 알림은 원래대로 별내 원격 관리가 보낸다
//   JIMFFLEX 기기   실시간 채널 jimff-ops-v1 에 「지금 상태」(ping)를 보내 무대 TV · 터치 · 안내데스크 답을 받는다
//   사이니지 PC     원격 채널(sg-<원격 코드 sha256>)로 /api/hello 를 물어 화면 A · B 송출 상태를 받는다
//   일반 포토부스   부스 화면이 1분마다 보내 두는 신호(ops-monitor/booth/<기기>.json, lib/ops-monitor/booth-beat.ts)를 읽는다 — 재능대 고르기 부스(2026-12-25)
// 판단한 결과(snapshot)와 기록(log)을 저장소 device-config/ops-monitor/ 에 두고, 상황판은 15초마다 읽는다.

import { DEFAULT_ALERTS, type AlertSettings } from '@/lib/device-remote/shared'

export type TargetType = 'funground' | 'jimff' | 'signage' | 'booth'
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
  /** 처음 알림 시간(한국 시간) — 상황판 설정에서 아직 안 바꾼 기기만. 없으면 10~19시 */
  hours?: { open: string; close: string }
  /** 꺼 두어도 되는 시간(한국 시간) — 이 동안 부스가 꺼져 있으면 「꺼짐」 알림을 보내지 않고 회색으로(밤에 전원을 끄는 현장, 2026-12-30 롯데).
   *  이 시간이 끝나도 안 켜져 있으면 그때 알린다(켜는 것을 잊었을 때) */
  offOk?: { from: string; to: string }
  /** 손님이 이만큼(분) 없으면 알린다 — 이 시간(한국 시간) 안에서만. 화면이 멈췄거나 터치가 안 되는 것을 잡는다 */
  idleAlert?: { minutes: number; from: string; to: string }
  /** 영업 시간(한국 시간) — 그 앞 · 뒤 prepMin 분은 「영업 준비」 · 「마감」으로 본다: 켜고 끄기 · 다시 켜기 · 관리자 창 · 카메라 · 프린터 연결 ·
   *  시험 인화 · 롤 갈기는 알리지 않는다(2026-12-31 사용자 「롯데 운영시간 10:30~22:00, 그 전후 1시간은 영업 개시 · 마감 행동으로」) */
  business?: { open: string; close: string; prepMin: number }
  /** 행사 끝(이 날짜부터, 한국 날짜) — 감시 · 알림을 저절로 멈춘다 */
  until?: string
}

/** 상황판이 보는 기기 — 새 현장을 붙이면 여기에 */
export const MONITOR_TARGETS: TargetDef[] = [
  { id: 'funground-byeollae', type: 'funground', group: '펀그라운드 별내', label: '별내 체험기', place: '남양주 펀그라운드 별내 · 상설', link: 'https://www.acscent.co.kr/device-remote?d=funground-byeollae', linkLabel: '별내 원격 관리' },
  { id: 'jimff-stage', type: 'jimff', role: 'stage', group: 'JIMFFLEX 포토부스', label: '무대 TV · 촬영', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/admin', linkLabel: 'JIMFFLEX 통합 관리자' },
  { id: 'jimff-touch', type: 'jimff', role: 'touch', group: 'JIMFFLEX 포토부스', label: '터치 화면 · 접수', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/admin', linkLabel: 'JIMFFLEX 통합 관리자' },
  { id: 'jimff-desk', type: 'jimff', role: 'desk', group: 'JIMFFLEX 포토부스', label: '안내데스크 · 인화', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/admin', linkLabel: 'JIMFFLEX 통합 관리자' },
  { id: 'jimff-signage', type: 'signage', group: 'JIMFFLEX 사이니지', label: '사이니지 PC · 화면 2대', place: '제천 JIMFFLEX 홍보부스', link: 'https://jimfflex.vercel.app/signage/', linkLabel: '사이니지 원격' },
  { id: 'jeiu-pick', type: 'booth', group: '재능대 상상플랫폼 팝업', label: '뷰티 포토부스', place: '인천 재능대 · TONE! SKIN! IDOL! 고르기 · 12/25~27', link: 'https://www.acscent.co.kr/booth?mode=pick-beauty&demo=1', linkLabel: '고르기 화면 데모' },
  { id: 'lotte-cine', type: 'booth', group: '롯데시네마 cine SALON', label: '사주+손금 포토부스', place: '롯데월드몰 롯데시네마 월드타워 · 살롱 데스티니 · 12/31~1/10', link: 'https://www.acscent.co.kr/booth?mode=lotte-cine-saju-palm&demo=1&lab=video', linkLabel: '부스 화면 데모',
    // 2026-12-30 사용자: 알림은 24시간 · 밤에는 전원을 끌 수도 있다 → 꺼져 있는 것은 영업 시작까지 알리지 않는다(영업 시작에도 안 켜져 있으면 알림)
    // 2026-12-31 사용자: 영업 10:30~22:00 · 09:30~10:30 은 영업 준비, 22:00~23:00 은 마감(그동안 켜고 끄기 · 다시 켜기 · 관리자 창 · 연결 끊김은 알리지 않음)
    hours: { open: '00:00', close: '00:00' }, business: { open: '10:30', close: '22:00', prepMin: 60 }, offOk: { from: '22:00', to: '10:30' }, idleAlert: { minutes: 150, from: '10:30', to: '22:00' }, until: '2027-01-11' },
]
export const targetDef = (id: string) => MONITOR_TARGETS.find((t) => t.id === id) ?? null

const hmMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m }
const minHm = (n: number) => { const v = ((n % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}` }
/** 지금이 영업 준비(open) · 마감(close) 시간인지 — 영업 시작 앞 prepMin 분 · 영업 끝 뒤 prepMin 분. 아니면 null */
export function businessPhase(def: Pick<TargetDef, 'business'>, now: number): { phase: 'open' | 'close'; label: string } | null {
  const b = def.business
  if (!b) return null
  const at = Math.floor((now + 9 * 3600_000) / 60_000) % 1440
  const o = hmMin(b.open), c = hmMin(b.close)
  const within = (from: number, to: number) => (from <= to ? at >= from && at < to : at >= from || at < to)
  if (within(((o - b.prepMin) % 1440 + 1440) % 1440, o)) return { phase: 'open', label: `영업 준비 시간(${minHm(o - b.prepMin)}~${b.open})` }
  if (within(c, (c + b.prepMin) % 1440)) return { phase: 'close', label: `마감 시간(${b.close}~${minHm(c + b.prepMin)})` }
  return null
}
/** 카드 아래 영업 시간 글 */
export const businessLabel = (def: Pick<TargetDef, 'business'>) => def.business ? `영업 ${def.business.open}~${def.business.close} · 앞뒤 ${def.business.prepMin}분 준비 · 마감` : null

/** 일반 포토부스 — 운영 모드 → 상황판 기기(이 모드로 도는 부스 화면만 신호를 보낸다). 행사가 끝나면 상황판에서 그 현장을 「끄기」(설정 · 묶음 제목 옆) */
export const BOOTH_TARGET_OF_MODE: Record<string, string> = { 'pick-beauty': 'jeiu-pick', 'lotte-cine-saju-palm': 'lotte-cine' }
/** 개발 서버의 시험 부스 — 운영 기기 기록과 섞이지 않게 로컬 화면은 이 이름으로 보낸다 */
export const BOOTH_TEST_TARGET = 'zz-booth-test'
export const isBoothTarget = (id: string) => MONITOR_TARGETS.some((t) => t.id === id && t.type === 'booth') || (process.env.NODE_ENV !== 'production' && id === BOOTH_TEST_TARGET)
/** 부스 화면 하나(탭 · 앱 창)의 이름 — 켤 때마다 새로. 같은 모드를 두 곳에서 열어도 섞이지 않게 */
export const BOOTH_UNIT = /^[a-z0-9]{6,16}$/

/** 일반 포토부스가 1분마다 보내는 지금 상태(2026-12-25) */
export interface BoothBeatStatus {
  /** 기기 시계 */
  at: number
  /** 이 화면을 연 때(앱이 켜지거나 다시 불러온 때) */
  bootAt: number
  /** 윈도우 부스 앱 버전(앱 밖이면 null) */
  app: string | null
  /** 화면(웹) 배포 번호 */
  web: string | null
  inApp: boolean
  /** 앱 이름(config appName — 「cine SALON 신년운세」 등 전용 앱) · 이 화면이 하나만 여는 프로그램(전용 앱, locked-app.ts). 옛 화면은 없음 */
  appName?: string | null
  locked?: string | null
  /** pick(고르는 화면) · admin(관리자 창) · 프로그램 id(tone · skin · idol-makeup …) */
  screen: string
  /** 캐논 카메라 브리지 — 앱 밖이면 null. seen = 이번에 켠 뒤 브리지가 한 번이라도 답했나(웹캠 부스는 늘 false) */
  camera: { reachable: boolean; connected: boolean; model: string | null; error: string | null; seen: boolean } | null
  printer: string | null
  printerState: 'ok' | 'offline' | 'missing' | 'error' | null
  printerDetail: string | null
  /** 남은 인화지(4x6 장수) — 앱이 USB 로 프린터에 직접 물은 것(앱 1.2.10~). 못 물으면 left null · why 에 이유(2026-12-30 롯데 원격 대비) */
  paper?: { left: number | null; roll: string | null; why: string | null; at: number } | null
  /** 오늘(한국 날짜) 이 기기에서 — 프로그램마다 시작한 손님 · 인화 장수 · AI 글(ai 전체 · local 미리 쓴 글로 대신한 수, 롯데) */
  today: { day: string; starts: Record<string, number>; prints: number; printFails: number; ai?: number; aiLocal?: number }
  /** 지금 화면이 시작된 때(시작 화면이 아닌 단계가 오래 이어지면 멈춘 것) */
  screenSince?: number
  lastGuestAt: number | null
  lastPrintAt: number | null
  screenSize?: string
  /** 화면이 닫히며 보낸 마지막 신호 */
  closing?: { at: number; reason: string } | null
}
/** 사무실 상황판 → 부스 원격 명령(2026-12-30 롯데 원격 대비). 부스는 다음 신호(1분 안)의 대답으로 받아 한 번 한다 */
export type BoothCmd = 'reload' | 'update' | 'restart-app' | 'reboot-pc'
export const BOOTH_CMD_LABEL: Record<BoothCmd, string> = { reload: '화면 다시 불러오기', update: '앱 업데이트', 'restart-app': '앱 다시 켜기', 'reboot-pc': 'PC 다시 시작' }
export const isBoothCmd = (v: unknown): v is BoothCmd => typeof v === 'string' && v in BOOTH_CMD_LABEL
/** 이보다 오래된 명령은 버린다(꺼져 있던 부스가 켜지자마자 옛 명령을 하지 않게) */
export const BOOTH_CMD_TTL_MS = 10 * 60_000
export interface BoothCmdFile { id: string; cmd: BoothCmd; at: number; ackAt?: number; ackUnit?: string }
export const boothCmdPath = (target: string) => `ops-monitor/booth-cmd/${target}.json`
/** 저장 — 부스 화면마다 마지막 상태(서버가 받은 때) */
export const boothBeatPath = (target: string) => `ops-monitor/booth/${target}.json`
export interface BoothBeatFile { units: Record<string, { status: BoothBeatStatus; receivedAt: number }> }

/** ok 정상 · warn 살펴볼 것(알림 없음) · bad 문제 · off 영업 시간 밖이라 꺼져 있음 · unknown 아직 모름 · paused 감시 끔 · quit 관리자가 스스로 앱을 끔(문제 아님)
 *  muted 열린 문제를 상황판에서 메모와 함께 모두 「알림 해제」함(2026-12-25 사용자 — 행사를 일찍 마친 부스 등) */
export type Health = 'ok' | 'warn' | 'bad' | 'off' | 'unknown' | 'paused' | 'quit' | 'muted'
export const HEALTH_LABEL: Record<Health, string> = { ok: '정상', warn: '확인 필요', bad: '장애', off: '영업 시간 밖', unknown: '응답 대기 중', paused: '감시 꺼짐', quit: '앱 종료됨', muted: '알림 해제' }

/** ERP(노션)가 받는 종류 — screen 은 화면 · 송출(ERP 2026-12-23 더함) */
export type MonitorKind = 'offline' | 'camera' | 'printer' | 'print-fail' | 'api-fail' | 'screen' | 'test'
export const KIND_LABEL: Record<MonitorKind, string> = { offline: '꺼짐', camera: '카메라', printer: '프린터', 'print-fail': '인쇄 실패', 'api-fail': '결과물 생성 실패', screen: '화면 · 재생', test: '시험' }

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
  /** 상황판에서 메모를 남기고 알림을 해제함 — 경고 창 · 경고음 · 노션을 멈추고 카드는 회색. 복구되면 평소처럼 닫히고, 새로 생기면 다시 울린다 */
  dismissed?: { at: number; memo: string }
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
  /** 화면 그림(2026-12-23) — 기기가 1분마다 찍어 올린 지금 화면 · 사이니지는 화면마다 지금 트는 것 */
  thumbs?: ThumbRef[]
}

/** 상황판 기기 썸네일 — 그림은 저장소 ops-monitor/thumb/<file>, 상황판은 /api/ops-monitor/thumb?f=<file> 로 받는다 */
export interface ThumbRef {
  file: string
  /** 올라온 때 */
  at: number
  /** screen 기기 화면을 찍은 것 · media 사이니지가 트는 사진 · 영상의 작은 그림 */
  kind: 'screen' | 'media'
  caption: string
}
export const THUMB_DIR = 'ops-monitor/thumb'
export const THUMB_FILE = /^(screen-[a-z0-9-]{2,24}|sg-[a-z0-9-]{2,24}-[A-Za-z0-9_-]{1,40})\.jpg$/
export const screenThumbFile = (target: string) => `screen-${target}.jpg`
export const mediaThumbFile = (target: string, mediaId: string) => `sg-${target}-${mediaId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)}.jpg`
/** 기기가 화면을 찍어 올리는 간격 · 이보다 오래되면 상황판이 흐리게 「n분 전 화면」 */
export const THUMB_EVERY_MS = 60_000
export const THUMB_STALE_MS = 5 * 60_000
/** 올리는 그림 한 장 한도 */
export const THUMB_MAX_BYTES = 220 * 1024

export interface MonitorSnapshot { at: number; took: number; targets: TargetView[]; errors: string[] }

/** action = 기기가 한 일 하나(성공 · 실패 모두, 2026-12-23 사용자 「모든 기기의 모든 액션이 다 기록에」) */
export type LogLevel = 'problem' | 'resolved' | 'event' | 'info' | 'action'
export interface MonitorLogEntry {
  id: string
  at: number
  target: string
  level: LogLevel
  kind: string
  title: string
  message: string
  /** action — 잘 됐나 · 걸린 시간 · 프로그램 */
  ok?: boolean
  ms?: number
  program?: string
  /** 노션 — sent 보냄 · failed 못 보냄 · quiet 영업 시간 밖이라 안 보냄 · external 별내 원격 관리가 보냄 */
  notion?: 'sent' | 'failed' | 'quiet' | 'external'
  error?: string
}

/** 상황판 설정 — 기기마다 감시 켬 · 알림 시간(별내는 별내 원격 관리 설정을 따른다)
 *  shown = 상황판에 보이기(2026-12-28 사용자 「재능대 행사 마감 — 상황판에서 지우고 싶어, 온오프」). 끄면 카드가 사라지고 확인 · 경고 · 노션도 멈춘다.
 *  기록 · 결과물 · AI 비용 표는 그대로 남고, 다시 켜면 다음 확인부터 돌아온다 */
export interface MonitorTargetConfig { enabled: boolean; shown: boolean; alerts: AlertSettings }
export interface MonitorConfig {
  targets: Record<string, MonitorTargetConfig>
  /** 사이니지 원격 코드(사이니지 앱 설정 탭의 8자리) */
  signage: Record<string, { code: string }>
}
export const DEFAULT_TARGET_CONFIG: MonitorTargetConfig = { enabled: true, shown: true, alerts: { ...DEFAULT_ALERTS, offlineMin: 10 } }
export const SIGNAGE_CODE = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/

export const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토']
export function hoursLabel(a: AlertSettings): string {
  const off = a.closedDays.length ? ` · 쉬는 날 ${a.closedDays.map((d) => DAY_NAMES[d]).join('')}` : ''
  const days = Object.entries(a.byDay ?? {}).filter(([d]) => !a.closedDays.includes(Number(d))).map(([d, h]) => ` · ${DAY_NAMES[Number(d)]} ${h!.open}~${h!.close}`).join('')
  return `${a.open === a.close ? '24시간' : `${a.open}~${a.close}`}${days}${off}`
}

/** 문제 하나의 상황판 확인 표 — 같은 문제가 다시 열리면(since 가 바뀌면) 다시 울린다 */
export const problemAckKey = (target: string, p: Pick<MonitorProblem, 'key' | 'since'>) => `${target}:${p.key}:${p.since}`

/** 상황판 「메모 남기고 알림 해제」 하나(2026-12-25) — 저장소 ops-monitor/dismiss.json, 크론이 다음 확인부터 그 문제에 붙인다 */
export interface MonitorDismissal { target: string; key: string; since: number; at: number; memo: string }
export const DISMISS_MEMO_MAX = 200
/** 메모 빨리 쓰기 */
export const DISMISS_PRESETS = ['행사를 일찍 마쳤어요', '현장에서 일부러 껐어요', '현장에 알렸어요 · 조치 중', '시험 중이에요']

// ───────────── 기기가 한 일(action) — 기기가 적어 두면 서버가 받아 기록에 옮긴다

/** 기기가 한 일 하나 — src: 'fg'(별내) · 'stage' · 'touch' · 'desk'(JIMFFLEX). at 은 기기 안에서 겹치지 않게 1ms 씩 민다 */
export interface DeviceAct { at: number; src: string; kind: string; ok: boolean; detail: string; program?: string; ms?: number }

export const ACT_KIND_LABEL: Record<string, string> = {
  api: '서버 요청', ai: 'AI 글', shot: '촬영', print: '인화', paper: '인화지', start: '체험 시작', end: '체험 종료', step: '화면', remote: '원격 명령', state: '상태',
}

/** 기록할 만하지 않은 반복 요청(몇 초마다 묻는 것 · 기기 신호 · 관리 채널) */
export function isNoisyApi(method: string, path: string): boolean {
  if (path.startsWith('/api/device/') || path.startsWith('/api/jimff-ops/') || path.startsWith('/api/ops-monitor') || path.startsWith('/api/auth/')) return true
  if (method === 'GET' && (path === '/api/screen-backgrounds' || path.startsWith('/api/demo/clean'))) return true
  return false
}

/** 서버 요청 경로 → 사람이 읽는 이름(모르는 경로는 경로 그대로) */
const API_LABELS: [string, string][] = [
  ['/api/photobooth/program', 'AI 그림 생성'], ['/api/photobooth/jimff/note', '합성 실패 알림'], ['/api/photobooth/jimff', 'AI 합성'],
  ['/api/photobooth/idol/ticket', '생성 티켓 받기'], ['/api/photobooth/demo/ticket', '생성 티켓 받기'], ['/api/photobooth/idol', 'AI 사진'],
  ['/api/photobooth/result', '결과 저장(QR)'], ['/api/photobooth/shot', '촬영 기록'], ['/api/photobooth/album', '사진 받기'],
  ['/api/photobooth/session', '손님 시작'], ['/api/photobooth/pass', '이용권 확인'], ['/api/photobooth/portrait', 'AI 초상'],
  ['/api/photobooth/reading', '풀이 글'], ['/api/photobooth/card', '카드'], ['/api/photobooth/media', '사진 올리기'],
  ['/api/photobooth/timecapsule', '시대여행'], ['/api/photobooth/tone', '퍼스널 컬러'], ['/api/photobooth/skin', '스킨 분석'],
  ['/api/funground/avatar', '아바타'], ['/api/funground/color-portrait', 'COLOR 화보'], ['/api/funground/career-look', '직업 사진'],
  ['/api/funground/fortune-look', '운세 사진'], ['/api/funground/fortune', '운세 글'], ['/api/funground/news-photo', '뉴스 사진'], ['/api/funground/news', '뉴스 기사'],
  ['/api/kiosk/share', 'QR 생성'], ['/api/kiosk/experience/career', '진로 풀이'], ['/api/kiosk/analyze/color', '컬러 진단'], ['/api/kiosk/analyze', '분석'],
  ['/api/screen-backgrounds/unlock', '관리자 창 열기'], ['/api/screen-backgrounds/device-pin', '관리자 비밀번호'], ['/api/screen-backgrounds', '화면 설정'],
  ['/api/booth/screen-rec', '화면 녹화'],
]
export function apiLabel(path: string): string {
  return API_LABELS.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? path
}

/** JIMFFLEX 무대 단계 · 터치 화면 이름 */
export const PHASE_LABEL: Record<string, string> = { idle: '대기 중', shoot: '촬영 중', review: '찍은 사진 확인 중', making: 'AI 합성 중', result: '결과 표시 중', leave: '앞 팀 퇴장 중', pick: '프로그램 선택 중' }
export const TOUCH_VIEW: Record<string, string> = { home: '시작 화면', 'wait-stage': '무대 TV 대기', wait: '앞 팀 촬영 중', ready: '다음 팀 접수됨' }

type ActStatus = { phase?: string; program?: string | null; todayShots?: number; camera?: string; operator?: boolean; view?: string; linked?: boolean; items?: number; waiting?: number }
/**
 * JIMFFLEX 기기가 5초마다 보내는 상태 둘 사이에 일어난 일 — 단계가 바뀜 · 팀 촬영 끝 · 결과 도착 · 인화 기다림 · 카메라 · 이어짐 · 운영자 화면.
 * 처음(prev 없음)엔 아무것도 안 돌려준다
 */
export function statusActs(role: string, prev: ActStatus | null, next: ActStatus): Omit<DeviceAct, 'at' | 'src'>[] {
  if (!prev) return []
  const out: Omit<DeviceAct, 'at' | 'src'>[] = []
  const add = (ok: boolean, detail: string, kind = 'step') => out.push({ kind, ok, detail, ...(next.program ? { program: next.program } : {}) })
  if (role === 'stage') {
    if (next.phase && next.phase !== prev.phase) add(true, PHASE_LABEL[next.phase] ?? next.phase)
    if ((next.todayShots ?? 0) > (prev.todayShots ?? 0)) add(true, `팀 촬영 완료 · 오늘 ${next.todayShots}팀`, 'shot')
    if (next.camera !== prev.camera && next.camera) add(next.camera === 'ready', next.camera === 'ready' ? '카메라 연결됨' : next.camera === 'error' ? '카메라 오류' : '카메라 켜는 중', 'state')
    if (Boolean(next.operator) !== Boolean(prev.operator)) add(true, next.operator ? '운영자 화면 열림' : '운영자 화면 닫힘', 'state')
  }
  if (role === 'touch' && next.view && next.view !== prev.view) add(true, TOUCH_VIEW[next.view] ?? next.view)
  if (role === 'desk') {
    if ((next.items ?? 0) > (prev.items ?? 0)) add(true, `결과 도착 · 오늘 ${next.items}장`)
    if ((next.waiting ?? 0) !== (prev.waiting ?? 0)) add(true, `인화 대기 ${prev.waiting ?? 0} → ${next.waiting ?? 0}장`)
  }
  if (role !== 'stage' && next.linked !== undefined && prev.linked !== undefined && next.linked !== prev.linked) add(next.linked, next.linked ? (role === 'touch' ? '무대 TV 연결됨' : '부스 연결됨') : (role === 'touch' ? '무대 TV 연결 끊김' : '부스 연결 끊김'), 'state')
  return out
}

const ACT_MAX = 300
/** 기기가 보낸 일 목록을 믿을 만한 것만(서버) — 시각 · 종류 · 길이 */
export function cleanActs(raw: unknown, now: number, src?: string): DeviceAct[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(-ACT_MAX).flatMap((e) => {
    if (!e || typeof e !== 'object') return []
    const v = e as Record<string, unknown>
    const at = typeof v.at === 'number' && Number.isFinite(v.at) ? v.at : 0
    if (!at || at > now + 3600_000 || now - at > 3 * 86400_000) return []
    const kind = typeof v.kind === 'string' && /^[a-z-]{2,12}$/.test(v.kind) ? v.kind : ''
    if (!kind) return []
    const s = typeof v.src === 'string' && /^[a-z-]{2,12}$/.test(v.src) ? v.src : ''
    if (src && s !== src) return []
    const program = typeof v.program === 'string' ? v.program.slice(0, 24) : ''
    const ms = typeof v.ms === 'number' && Number.isFinite(v.ms) && v.ms >= 0 ? Math.min(Math.round(v.ms), 3600_000) : undefined
    return [{ at, src: s, kind, ok: v.ok !== false, detail: typeof v.detail === 'string' ? v.detail.slice(0, 200) : '', ...(program ? { program } : {}), ...(ms !== undefined ? { ms } : {}) }]
  })
}

/** 기기 일 하나 → 기록 줄의 제목 · 내용 */
export function actLine(a: DeviceAct): { title: string; message: string } {
  const what = ACT_KIND_LABEL[a.kind] ?? a.kind
  const prog = a.program ? ` · ${a.program.toUpperCase()}` : ''
  const took = a.ms !== undefined ? ` · ${a.ms < 1000 ? `${a.ms}ms` : `${(a.ms / 1000).toFixed(1)}초`}` : ''
  return { title: `${a.ok ? '✓' : '✗'} ${what}${prog}`, message: `${a.detail}${took}` }
}

// ───────────── AI 비용(2026-12-25 사용자 「일자별로 각 기기가 쓴 API 비용 · 대시보드에도 바로」)
// 기기마다 전용 오픈라우터 키가 있어 키 사용액 = 그 현장 비용(시험 · 제작으로 쓴 것도 들어간다). 사이니지는 AI 를 안 쓴다.
// 상황판 비밀번호(현장 직원도 안다)와 따로 비용 비밀번호로 열어야 보인다 — 화면에 원가 표시 금지(12/24)의 상황판 예외(12/25 사용자 선택).

export interface CostSource {
  id: string
  label: string
  /** 운영 환경 변수 이름(키 값은 서버에서만) */
  keyEnv: string
  /** 오픈라우터 · ERP 에서 보이는 키 이름 */
  keyName: string
  /** 이 키를 쓰는 상황판 기기 — 같은 묶음(group)이다 */
  targets: string[]
}
export const COST_SOURCES: CostSource[] = [
  { id: 'funground', label: '펀그라운드 별내', keyEnv: 'OPENROUTER_FUNGROUND_API_KEY', keyName: 'STUDIO_FUNGROUND_DONGJU', targets: ['funground-byeollae'] },
  { id: 'jimff', label: 'JIMFFLEX 포토부스', keyEnv: 'OPENROUTER_JIMFF_API_KEY', keyName: 'B2B_JIMFF_PROD_DONGJU', targets: ['jimff-stage', 'jimff-touch', 'jimff-desk'] },
  { id: 'jeiu', label: '재능대 뷰티 포토부스', keyEnv: 'OPENROUTER_JEIU_API_KEY', keyName: 'B2B_JEIU_PROD_DONGJU', targets: ['jeiu-pick'] },
  { id: 'lottecine', label: '롯데시네마 사주+손금', keyEnv: 'OPENROUTER_LOTTECINE_API_KEY', keyName: 'B2B_LOTTECINE_PROD_DONGJU', targets: ['lotte-cine'] },
]
/** 크레딧 1달러 — ERP 「API 비용」 기본값(DEFAULT_KRW_PER_USD)과 같게 */
export const KRW_PER_USD = 1430

/** 한 현장의 하루(한국 날짜) — erp: ERP 가 오픈라우터 시간별 기록으로 센 것 · live: 상황판 크론이 1분마다 키 누적 사용액을 재서 뺀 것 */
export interface CostDay {
  usd: number
  requests?: number
  src: 'erp' | 'live'
  /** live — 그날 첫 누적 사용액 · 재기 시작한 때(그날 0시보다 늦으면 그 전 사용액은 빠져 있다) */
  start?: number
  from?: number
}
export interface CostKeyNow { usage: number; at: number; limit: number | null; remaining: number | null }
export interface CostFile {
  /** 날짜 → 현장(CostSource.id) → 하루 */
  days: Record<string, Record<string, CostDay>>
  /** 현장마다 마지막으로 잰 키 상태 */
  last: Record<string, CostKeyNow>
}
export const costPath = 'ops-monitor/cost.json'
/** 상황판에 보내는 비용 — 비용 비밀번호로만 */
export interface CostView {
  sources: { id: string; label: string; keyName: string; targets: string[] }[]
  days: { day: string; by: Record<string, CostDay> }[]
  last: Record<string, CostKeyNow>
  today: string
  rate: number
}
