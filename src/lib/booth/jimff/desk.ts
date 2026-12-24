// 「JIMFFLEX 데스크」(2026-12-18) — 부스 PC 와 다른 PC 에서 손님 결과를 보여 주고 다시 뽑는다. 데스크도 모니터 두 대(직원 · 손님).
//   부스 PC: 결과가 나오면 이 PC 안의 갤러리 서버(tools/booth-app/app/gallery-server.js, 127.0.0.1:17880)에 넣는다 → 날마다 1번부터 번호.
//   데스크 PC: 매장망에서 부스를 찾아(UDP 방송 · 앱만) 연결 번호(4자리)로 목록 · 원판을 받는다. 직원 창 ↔ 손님 창은 같은 PC 라 BroadcastChannel.
// 인터넷 · 운영 서버를 거치지 않는다.

import { getBoothShell } from '@/lib/photobooth/booth-shell'
import type { JimffProgram } from './link'
import { kstToday, type JimffSettings } from './settings'
import type { JimffAppInfo } from '@/lib/photobooth/booth-shell'

export const GALLERY_PORT = 17880
/** 부스 PC · 휴대폰 저장본 보관 — 행사(2027-01-30 마감) 끝나고 30일(2026-12-18 사용자 지시). 부스 앱 config galleryKeepUntil · result-photo.ts 와 같게 */
export const KEEP_UNTIL_LABEL = '2027년 3월 1일'
/** 데스크 앱 관리 창(오른쪽 아래 2초) 번호 — 부스 운영자 번호의 처음 값과 같게 */
export const DESK_PIN = '2580'
const LOCAL = `http://127.0.0.1:${GALLERY_PORT}`

export interface DeskItem {
  id: string
  /** 그날 번호(1부터) */
  no: number
  day: string
  program: JimffProgram | ''
  label: string
  at: number
  /** 손님 휴대폰 저장 주소(QR) — 못 받았으면 null */
  url: string | null
  /** 부스가 데스크에 맡긴 인화 장수(인화하는 곳 = 안내데스크) — 없으면 맡기지 않음 */
  ask?: number
}

/** 다 찍고 합성하는 중 — 번호만 받고 사진은 아직(부스 갤러리 /gallery/reserve). 데스크 목록에 「만드는 중」 카드로 */
export interface DeskMaking {
  id: string
  no: number
  day: string
  /** 다 찍은 때(부스 PC 시각) */
  at: number
  program: JimffProgram | ''
  label: string
  /** 사주 · 관상을 먼저 올린 휴대폰 주소(?v=b) — 합성 중에 QR 로. 아직 없거나 예전 부스 앱이면 없음 */
  url?: string | null
}

export interface DeskBooth {
  /** http://192.168.0.12:17880 */
  origin: string
  code: string
  name?: string
}

/**
 * 부스 PC — 사진 번호를 미리 받는다(다 찍은 순간 「촬영 끝」 화면에 띄우려고, 5차 점검 G-9). 나중에 같은 id 로 deskAdd 하면 이 번호가 붙는다.
 * 갤러리가 없거나(브라우저 · 예전 앱) 실패하면 null — 그때는 번호 없이 안내한다
 */
export async function deskReserve(id: string, info?: { program?: JimffProgram; label?: string }): Promise<number | null> {
  try {
    const res = await fetch(`${LOCAL}/gallery/reserve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...info }),
      signal: AbortSignal.timeout(3000),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { no?: number }
    return typeof data.no === 'number' ? data.no : null
  } catch {
    return null
  }
}

/** 부스 PC — 합성하는 중인 것(deskReserve 한 id)에 휴대폰 주소를 단다. 실패해도 손님 흐름과 상관없다 */
export async function deskMakingUrl(id: string, url: string): Promise<boolean> {
  try {
    const res = await fetch(`${LOCAL}/gallery/making`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, url }), signal: AbortSignal.timeout(3000) })
    return res.ok
  } catch {
    return false
  }
}

/**
 * 부스 PC — 결과를 이 PC 갤러리에 넣는다. 같은 id 로 다시 부르면 폰 주소만 고친다(원판도 같이 보내 두면 첫 넣기가 실패했어도 그때 들어간다).
 * 결과: { no } · 'none' = 갤러리가 없음(브라우저 · 예전 앱 — 다시 보낼 것 없음) · 'failed' = 갤러리는 있는데 못 넣음(다시 보낸다)
 */
export async function deskAdd(entry: { id: string; program: JimffProgram; label: string; image?: string; url?: string | null; ask?: number }): Promise<{ no: number } | 'none' | 'failed'> {
  let thumb: string | undefined
  try { thumb = entry.image ? await shrinkJpeg(entry.image, 420) : undefined } catch { /* 작은 그림 없이 */ }
  let res: Response
  try {
    res = await fetch(`${LOCAL}/gallery/add`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...entry, thumb }),
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    return 'none'
  }
  try {
    if (!res.ok) return 'failed'
    const data = (await res.json()) as { no?: number }
    return typeof data.no === 'number' ? { no: data.no } : 'failed'
  } catch {
    return 'failed'
  }
}

/** 부스 PC 운영자 창 — 데스크에 알려 줄 이 PC 주소 · 연결 번호 */
export interface DeskHello { code: string; port: number; addresses: string[]; count: number; freeMb: number | null; error: string | null }
export async function deskHello(): Promise<DeskHello | null> {
  try {
    const res = await fetch(`${LOCAL}/gallery/hello`, { signal: AbortSignal.timeout(2500) })
    const data = (await res.json()) as Partial<DeskHello>
    return data.code ? { code: data.code, port: data.port ?? GALLERY_PORT, addresses: data.addresses ?? [], count: data.count ?? 0, freeMb: data.freeMb ?? null, error: data.error ?? null } : null
  } catch {
    return null
  }
}

/** 「192.168.0.12」 · 「192.168.0.12:17880」 · 「http://…」 → http://host:port */
export function boothOrigin(input: string): string | null {
  const raw = input.trim()
  if (!raw) return null
  try {
    const url = new URL(/^https?:\/\//.test(raw) ? raw : `http://${raw}`)
    if (!url.port) url.port = String(GALLERY_PORT)
    return url.origin
  } catch {
    return null
  }
}

/** code: 번호가 다름 · lock: 여러 번 틀려 잠깐 막힘 · net: 닿지 않음 */
export class DeskError extends Error {
  constructor(message: string, readonly kind: 'code' | 'net' | 'lock') { super(message) }
}
export const WRONG_CODE = '부스 번호가 달라요. 부스 관리 창 「두 화면 · 데스크」의 부스 번호 네 자리를 다시 확인해 주세요.'
export const LOCKED = '번호를 여러 번 틀려 1분 동안 잠겼어요. 1분 뒤 다시 넣어 주세요.'

export interface DeskListing {
  items: DeskItem[]
  total: number
  name: string
  /** 부스 PC 의 시각 · 오늘 · 보낸 날 — 두 PC 시계가 달라도 부스 기준으로 「오늘」 */
  now: number
  today: string
  day: string
  /** 사진이 있는 날(새 날부터) */
  days: { day: string; count: number }[]
  /** 부스가 인화를 맡긴 것(최근 30분, 날짜와 상관없이) — 데스크가 받자마자 뽑는다 */
  queue: DeskItem[]
  /** 합성하는 중(그날 것, 번호 큰 것부터) — 예전 부스 앱은 보내지 않는다 */
  making: DeskMaking[]
}

/** 데스크 — 그날 목록(새것부터). day 를 안 주면 부스 PC 의 오늘 */
export async function deskList(booth: DeskBooth, day?: string): Promise<DeskListing> {
  if (isDemoBooth(booth)) return demoListing(day)
  let res: Response
  try {
    res = await fetch(`${booth.origin}/gallery/list?code=${encodeURIComponent(booth.code)}${day ? `&day=${day}` : ''}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
  } catch {
    throw new DeskError('부스 PC 에 연결되지 않아요. 같은 와이파이에 있는지, 부스 앱이 켜져 있는지 확인해 주세요.', 'net')
  }
  if (res.status === 403) throw new DeskError(WRONG_CODE, 'code')
  if (res.status === 429) throw new DeskError(LOCKED, 'lock')
  if (!res.ok) throw new DeskError(`부스 PC 가 응답하지 않아요(${res.status}).`, 'net')
  const data = (await res.json()) as Partial<DeskListing>
  const now = data.now ?? Date.now()
  const today = data.today ?? kstToday(now)
  return { items: data.items ?? [], total: data.total ?? 0, name: data.name ?? '', now, today, day: data.day ?? today, days: data.days ?? [], queue: data.queue ?? [], making: data.making ?? [] }
}

/**
 * 연결 번호 네 자리만으로 부스를 찾는다 — 앱이면 매장망에서 찾은 부스(방송 · 한 바퀴)마다, 브라우저면 이 PC · 이 주소의 PC 에 그 번호로 물어본다.
 * 번호가 맞는 첫 부스. 못 찾으면 DeskError(net: 부스가 없음 · code: 부스는 있는데 번호가 다름)
 */
export async function findBoothByCode(code: string): Promise<DeskBooth & { name: string }> {
  const shell = getBoothShell()
  const tried = new Set<string>()
  let wrong = false, locked = false
  const tryHosts = async (hosts: string[]) => {
    for (const host of hosts) {
      if (tried.has(host)) continue
      tried.add(host)
      const booth = { origin: `http://${host}`, code }
      try {
        const got = await deskList(booth)
        return { ...booth, name: got.name }
      } catch (e) {
        if (e instanceof DeskError && e.kind === 'code') wrong = true
        if (e instanceof DeskError && e.kind === 'lock') locked = true
      }
    }
    return null
  }
  const first: string[] = []
  if (shell?.deskFind) for (const b of await shell.deskFind().catch(() => [])) first.push(`${b.host}:${b.port}`)
  first.push(`127.0.0.1:${GALLERY_PORT}`)
  if (typeof window !== 'undefined' && window.location.hostname && window.location.hostname !== 'localhost') first.push(`${window.location.hostname}:${GALLERY_PORT}`)
  const hit = await tryHosts(first)
  if (hit) return hit
  // 들린 부스(방송) 중에 번호 맞는 곳이 없으면 — 같은 망을 한 바퀴 더 물어본다(다른 부스만 방송이 들릴 때, 점검 C-7)
  if (shell?.deskFind) {
    const more = await shell.deskFind(true).catch(() => [])
    const again = await tryHosts(more.map((b) => `${b.host}:${b.port}`))
    if (again) return again
  }
  throw locked
    ? new DeskError(LOCKED, 'lock')
    : wrong
      ? new DeskError(WRONG_CODE, 'code')
      : new DeskError('부스를 찾지 못했어요. 부스 앱이 켜져 있는지, 두 PC 가 같은 와이파이에 있는지(무선 격리가 꺼져 있는지) 확인해 주세요.', 'net')
}

// ── 미리보기 데모(2026-12-21 사용자 「미리보기 용도로 데스크 링크」) — /booth?app=jimff-desk&demo=1 (직원 화면은 &screen=staff 더).
// 부스 PC 없이 예시 결과(가상 인물 썸네일)로 목록 · 크게 보기 · 인화 승인을 눌러 본다. 인화는 브라우저라 미리보기 창만.
export const DEMO_BOOTH: DeskBooth = { origin: 'demo:', code: '0000', name: '데모 부스' }
export const isDemoBooth = (b: DeskBooth | null | undefined) => b?.origin === DEMO_BOOTH.origin
const DEMO_ART = '/assets/booth-programs/jimff/thumbs/'
const DEMO_NAME: Record<JimffProgram, string> = { photo: '레드카펫 사진', saju: '사주', face: '관상' }
/** [그림, 프로그램, 몇 분 전] — 새것부터. 맨 앞 둘은 부스가 맡긴 인화(승인 기다림) */
const DEMO_TODAY: [string, JimffProgram, number][] = [
  ['group', 'photo', 1], ['solo', 'photo', 12], ['star', 'photo', 19], ['saju', 'saju', 27], ['group', 'photo', 34],
  ['face', 'face', 41], ['solo', 'photo', 55], ['star', 'photo', 68], ['group', 'photo', 83],
]
const DEMO_YESTERDAY: [string, JimffProgram, number][] = [['solo', 'photo', 0], ['group', 'photo', 30], ['saju', 'saju', 60], ['face', 'face', 90]]
let demoMakingFrom = 0
const DEMO_MAKING_MS = 120_000
const demoArtOf = (id: string) => id.split('-').pop() ?? 'solo'
/** 데모에서 지운 것 — 새로고침하면 돌아온다 */
const demoGone = new Set<string>()

function demoListing(day?: string): DeskListing {
  const now = Date.now()
  const today = kstToday(now)
  const yesterday = kstToday(now - 86_400_000)
  const abs = (art: string) => (typeof window === 'undefined' ? '' : window.location.origin) + DEMO_ART + art + '.webp'
  const make = (d: string, set: [string, JimffProgram, number][], base: number): DeskItem[] =>
    set.map(([art, program, ago], i) => ({
      id: `demo-${d}-${set.length - i}-${art}`, no: set.length - i, day: d, program, label: DEMO_NAME[program],
      at: base - ago * 60_000, url: abs(art),
    }))
  const todayItems = make(today, DEMO_TODAY, now).filter((i) => !demoGone.has(i.id))
  const yItems = make(yesterday, DEMO_YESTERDAY, now - 86_400_000).filter((i) => !demoGone.has(i.id))
  const want = day ?? today
  const queue = todayItems.slice(0, 2).map((q, i) => ({ ...q, ask: i === 0 ? 2 : 1 }))
  const items = want === yesterday ? yItems : want === today ? todayItems : []
  // 데모 — 「만드는 중」 한 장이 2분마다 처음부터 다시(그림이 완성되지는 않는다)
  demoMakingFrom ||= now - 35_000
  const making: DeskMaking[] = want === today ? [{ id: 'demo-making', no: todayItems.length + 1, day: today, at: demoMakingFrom + Math.floor((now - demoMakingFrom) / DEMO_MAKING_MS) * DEMO_MAKING_MS, program: 'photo', label: DEMO_NAME.photo, url: todayItems[0]?.url ?? null }] : []
  return { items, total: items.length, name: DEMO_BOOTH.name ?? '', now, today, day: want, days: [{ day: today, count: todayItems.length }, { day: yesterday, count: yItems.length }], queue, making }
}

export const deskFileUrl = (booth: DeskBooth, id: string, kind: 'file' | 'thumb' = 'file') => isDemoBooth(booth) ? `${DEMO_ART}${demoArtOf(id)}.webp` : `${booth.origin}/gallery/${kind}/${encodeURIComponent(id)}?code=${encodeURIComponent(booth.code)}`

/** 목록용 작은 그림 — 긴 변 size px. 원판(1800px)을 수십 장 띄우면 데스크 화면이 무거워진다 */
function shrinkJpeg(src: string, size: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const k = size / Math.max(img.naturalWidth, img.naturalHeight)
      const c = document.createElement('canvas')
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      resolve(c.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => reject(new Error('thumb'))
    img.src = src
  })
}

/** 인화용 — 원판을 data URL 로 */
export async function deskFileData(booth: DeskBooth, id: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(deskFileUrl(booth, id), { signal: AbortSignal.timeout(15000) })
  } catch {
    throw new Error('부스 PC 에서 사진을 받지 못했어요. 부스 연결을 확인해 주세요.')
  }
  if (!res.ok) throw new Error(res.status === 404 ? '부스 PC 에 이 사진이 없어요(보관 기간이 지나 지워졌을 수 있어요).' : '부스 PC 에서 사진을 받지 못했어요.')
  const blob = await res.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('원판을 읽지 못했어요.'))
    reader.readAsDataURL(blob)
  })
}

// ── 데스크 PC 안의 두 창(직원 → 손님)

/** 손님 화면에 보일 것 — idle: 오늘 사진이 지나가는 대기 · show: 고른 한 장 */
export type GuestView =
  | { t: 'idle' }
  | { t: 'show'; item: DeskItem; src: string; qr: string | null; printing: number }

export type DeskMessage =
  | { t: 'view'; view: GuestView; recent: string[] }
  | { t: 'hello' }

const CHANNEL = 'jimff-desk'
export function openDeskChannel(onMessage: (m: DeskMessage) => void): { post: (m: DeskMessage) => void; close: () => void } {
  if (typeof BroadcastChannel === 'undefined') return { post: () => {}, close: () => {} }
  const ch = new BroadcastChannel(CHANNEL)
  ch.onmessage = (e: MessageEvent<DeskMessage>) => onMessage(e.data)
  return { post: (m) => ch.postMessage(m), close: () => ch.close() }
}

const BOOTH_KEY = 'jimff-desk-booth'
export function readDeskBooth(): DeskBooth | null {
  try {
    const v = JSON.parse(localStorage.getItem(BOOTH_KEY) ?? 'null') as DeskBooth | null
    return v?.origin && v.code ? v : null
  } catch {
    return null
  }
}
export function writeDeskBooth(b: DeskBooth | null) {
  try {
    if (b) localStorage.setItem(BOOTH_KEY, JSON.stringify(b))
    else localStorage.removeItem(BOOTH_KEY)
  } catch { /* 사생활 보호 창 */ }
}

// ───── 부스 원격 조종(2026-12-18 사용자 「관리자용 프로그램에서 포토부스를 원격으로 조정하고 업데이트도」) ─────
// 부스 앱(gallery-server.js /remote/…)에 같은 부스 번호로 묻는다. 인터넷 · 서버를 거치지 않는다.

export interface BoothStageStatus {
  phase: string
  program: JimffProgram
  todayShots: number
  making: boolean
  operator: boolean
  lastNo: number | null
  camera: string
  /** 무대 화면이 마지막으로 알린 뒤 지난 초 — 크면 무대 화면이 멈췄거나 꺼진 것 */
  ageSec: number
  /** orientation · sound 는 2026-12-18 저녁 판부터(예전 부스는 없다) */
  /** 2026-12-23 판부터 설정 전부(예전 부스는 일부만 — 없는 칸은 기본값으로 보인다) */
  settings: Partial<JimffSettings> & { printAt: 'booth' | 'desk'; ai: boolean; aiModel: string; copies: number }
  /** 데스크 운영 단추를 켜고 끌 상태(2026-12-23 판부터) */
  can?: { retake?: boolean; reprint?: boolean; cancelNext?: boolean; learning?: boolean; swap?: boolean }
}
export interface BoothRemoteStatus extends JimffAppInfo {
  name: string
  uptimeSec: number
  screens: number
  touch: boolean
  stage: BoothStageStatus | null
  gallery: { count: number; freeMb: number | null; error: string | null }
}
export type RemoteCommand = 'idle' | 'set' | 'act' | 'operator' | 'reload' | 'restart' | 'check' | 'update'
/** act 로 보내는 운영 동작 */
export type RemoteAct = 'retake' | 'redcarpet' | 'reprint' | 'camera' | 'cancel-next' | 'sound-test' | 'swap' | 'learn'

async function remoteFetch(booth: DeskBooth, path: string, init?: RequestInit): Promise<Response> {
  let res: Response
  try {
    res = await fetch(`${booth.origin}${path}${path.includes('?') ? '&' : '?'}code=${encodeURIComponent(booth.code)}`, { cache: 'no-store', signal: AbortSignal.timeout(8000), ...init })
  } catch {
    throw new DeskError('부스 PC 에 연결되지 않아요. 같은 와이파이에 있는지, 부스 앱이 켜져 있는지 확인해 주세요.', 'net')
  }
  if (res.status === 403) throw new DeskError(WRONG_CODE, 'code')
  if (res.status === 429) throw new DeskError(LOCKED, 'lock')
  if (res.status === 404 && path.startsWith('/remote/status')) throw new DeskError('부스 앱이 예전 설치본이라 원격 제어가 안 돼요. 부스 PC 에 새 설치 파일로 한 번 다시 설치해 주세요.', 'net')
  return res
}
/** 데스크 「삭제」 — 부스 PC 목록에서 뺀다(파일은 부스 PC 의 trash 로, 번호는 다시 안 씀). 휴대폰 QR 사진은 그대로 */
export async function deskDelete(booth: DeskBooth, id: string): Promise<void> {
  if (isDemoBooth(booth)) { demoGone.add(id); return }
  const res = await remoteFetch(booth, '/gallery/delete', { method: 'POST', body: JSON.stringify({ id }) })
  if (res.ok) return
  const data = (await res.json().catch(() => ({}))) as { error?: string }
  if (res.status === 404 && !data.error) throw new DeskError('부스 앱이 예전 버전이라 지울 수 없어요. 부스 앱을 업데이트해 주세요.', 'net')
  throw new DeskError(data.error ?? `부스 PC 가 응답하지 않아요(${res.status}).`, 'net')
}

export async function remoteStatus(booth: DeskBooth): Promise<BoothRemoteStatus> {
  const res = await remoteFetch(booth, '/remote/status')
  if (!res.ok) throw new DeskError(`부스 PC 가 응답하지 않아요(${res.status}).`, 'net')
  return (await res.json()) as BoothRemoteStatus
}
/** 부스 화면 사진(무대 TV · 터치) — 바뀐 것을 보려고 매번 다른 주소 */
export const remoteShotUrl = (booth: DeskBooth, which: 'stage' | 'touch', bust: number) =>
  `${booth.origin}/remote/shot/${which}?code=${encodeURIComponent(booth.code)}&t=${bust}`
/** 명령 — 본문은 글(text/plain)로 보내 다른 PC 로 가는 요청에 사전 확인이 붙지 않게 */
/** deferred: 손님 일(why)이 있어 다시 켜기를 손님이 끝난 뒤로 미뤘다(4차 점검 U-1) */
export async function remoteCommand(booth: DeskBooth, cmd: RemoteCommand, arg?: unknown): Promise<{ ok: boolean; error?: string; info?: JimffAppInfo; started?: boolean; deferred?: boolean; why?: string }> {
  const res = await remoteFetch(booth, '/remote/cmd', { method: 'POST', body: JSON.stringify({ cmd, arg: arg ?? null }) })
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; info?: JimffAppInfo; started?: boolean; deferred?: boolean; why?: string }
  if (!res.ok) return { ok: false, error: data.error ?? `부스 PC 가 응답하지 않아요(${res.status}).` }
  return { ok: Boolean(data.ok), error: data.error, info: data.info, started: data.started, deferred: data.deferred, why: data.why }
}
