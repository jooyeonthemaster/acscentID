// 사무실 상황판 — 현장 기기에 직접 물어보기(서버 전용, 크론이 1분마다).
//   JIMFFLEX: 채널 jimff-ops-v1 에 'ping' → 기기들이 바로 'st'(지금 상태)를 보낸다(lib/booth/jimff/ops.ts · app/booth/jimff/use-ops.ts)
//   사이니지: 채널 sg-<sha256('acscent-signage:'+코드)> 에 { type:'req', path:'/api/hello' } → PC 가 { type:'res', body: 상태 전부 }
//            (tools/signage-app/app/remote.js). 실시간이 막힌 현장이라 우회 연결 중이면 쪽지함(signage-relay/mb/<방>/)에도 넣는다
// 기기 쪽은 하나도 바꾸지 않는다 — 원격 관리 화면이 이미 쓰는 길에 같이 붙을 뿐(명령은 보내지 않는다, 읽기만)

import { createHash, randomBytes } from 'node:crypto'
import { RealtimeClient } from '@supabase/supabase-js'
import type { OpsStatus } from '@/lib/booth/jimff/ops'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function transport(): Promise<unknown> {
  // Vercel(Node 24)은 내장 WebSocket. 로컬 Node 20 은 ws(의존성 안에 들어 있다)
  const g = globalThis as { WebSocket?: unknown }
  if (g.WebSocket) return g.WebSocket
  const mod = (await import('ws')) as unknown as { default: unknown }
  return mod.default
}

async function client(): Promise<RealtimeClient> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) throw new Error('Supabase 설정이 없어요.')
  return new RealtimeClient(`${url.replace(/^http/, 'ws')}/realtime/v1`, {
    // 타입은 브라우저 WebSocket 생성자를 바란다 — 같은 모양
    transport: (await transport()) as never,
    params: { apikey: anon },
    heartbeatIntervalMs: 15_000,
  })
}

function join(sb: RealtimeClient, topic: string, timeoutMs = 8000) {
  const ch = sb.channel(topic, { config: { broadcast: { self: false, ack: false } } })
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`실시간 채널에 연결하지 못했어요(${topic.slice(0, 12)})`)), timeoutMs)
    ch.subscribe((s, err) => {
      if (s === 'SUBSCRIBED') { clearTimeout(timer); resolve() }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { clearTimeout(timer); reject(new Error(`실시간 채널 ${s}${err ? `: ${err.message}` : ''}`)) }
    })
  })
  return { ch, ready }
}

export interface JimffProbe { ok: boolean; error?: string; devices: OpsStatus[] }

/** JIMFFLEX 현장 기기 — ping 뒤 waitMs 동안 받은 상태(기기마다 가장 새 것) */
async function probeJimff(sb: RealtimeClient, waitMs = 6000): Promise<JimffProbe> {
  try {
    const { ch, ready } = join(sb, 'jimff-ops-v1')
    const got = new Map<string, OpsStatus>()
    ch.on('broadcast', { event: 'st' }, ({ payload }) => {
      const s = payload as OpsStatus | null
      if (s && typeof s.dev === 'string' && typeof s.role === 'string') got.set(s.dev, s)
    })
    await ready
    await ch.send({ type: 'broadcast', event: 'ping', payload: {} })
    // 앞 2초 안에 거의 다 온다. 5초마다 오는 정기 상태도 같이 받게 조금 더 기다린다
    await sleep(waitMs)
    void ch.unsubscribe()
    return { ok: true, devices: [...got.values()] }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), devices: [] }
  }
}

/** 사이니지 앱 /api/hello 의 답(필요한 칸만) */
export interface SignageHello {
  state: { media: unknown[]; screens: Record<string, { display: unknown; list: unknown[]; mode: string; pinned: string | null }> }
  status: Record<string, { at: number; mediaId: string | null; index?: number; count: number; w?: number; h?: number } | null>
  displays: { id: number; index: number; w: number; h: number; primary: boolean; usedBy: string[] }[]
  info: { version: string; remote?: { connected?: boolean; via?: string; error?: string }; update?: { state?: string; error?: string } | null; inboxSkipped?: { name: string; why: string }[] }
}
export interface SignageProbe {
  ok: boolean; error?: string; hello: SignageHello | null; via: 'ws' | 'mailbox' | null; ms: number
  /** 지금 트는 것 중 아직 받아 두지 않았던 작은 그림(mediaId → JPEG data URL) — 상황판 썸네일 */
  thumbs?: Record<string, string>
}

const roomOf = (code: string) => createHash('sha256').update('acscent-signage:' + code.toUpperCase()).digest('hex')

/** 우회 연결 중인 PC 는 쪽지함만 본다 — 원격 페이지의 relay mb-put 과 같은 모양으로 직접 넣는다(서비스 키) */
async function putMailbox(room: string, msg: unknown) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return
  const name = `${String(Date.now()).padStart(14, '0')}-${randomBytes(4).toString('hex')}.json`
  await fetch(`${url}/storage/v1/object/signage-relay/mb/${room}/${name}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: JSON.stringify({ at: Date.now(), msg }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => {})
}

async function probeSignage(sb: RealtimeClient, code: string, has: (mediaId: string) => boolean): Promise<SignageProbe> {
  const t0 = Date.now()
  try {
    const room = roomOf(code)
    const { ch, ready } = join(sb, 'sg-' + room)
    const id = 'mon' + randomBytes(6).toString('hex')
    let hello: SignageHello | null = null
    let failed = ''
    const thumbs: Record<string, string> = {}
    const thumbReq = new Map<string, string>()
    ch.on('broadcast', { event: 'm' }, ({ payload }) => {
      const m = payload as { type?: string; id?: string; code?: number; body?: unknown } | null
      if (m?.type === 'res' && m.id && thumbReq.has(m.id)) {
        const b = m.body as { data?: unknown } | null
        if (m.code === 200 && typeof b?.data === 'string' && b.data.startsWith('data:image/jpeg;base64,')) thumbs[thumbReq.get(m.id)!] = b.data
        thumbReq.delete(m.id)
        return
      }
      if (!m || m.type !== 'res' || m.id !== id) return
      if (m.code === 200 && m.body && typeof m.body === 'object') hello = m.body as SignageHello
      else failed = `PC 응답 ${m.code}`
    })
    await ready
    const req = { type: 'req', id, path: '/api/hello' }
    await ch.send({ type: 'broadcast', event: 'm', payload: req })
    let via: SignageProbe['via'] = 'ws'
    const until = (ms: number) => { const end = Date.now() + ms; return async () => { while (!hello && !failed && Date.now() < end) await sleep(150) } }
    await until(5000)()
    if (!hello && !failed) {
      // 실시간으로 답이 없으면 우회 연결(쪽지함)로 한 번 더 — PC 는 20초씩 기다리며 쪽지를 가져간다
      via = 'mailbox'
      await putMailbox(room, req)
      await until(14_000)()
    }
    if (hello) {
      // 상황판 썸네일 — 화면 A · B 가 지금 트는 것의 작은 그림(PC 가 원격 제어판용으로 만들어 둔 것)을 처음 보는 것만 받는다
      const h = hello as SignageHello
      const want = [...new Set(Object.entries(h.status ?? {})
        .filter(([x, st]) => st?.mediaId && h.state?.screens?.[x]?.display !== 'off')
        .map(([, st]) => String(st!.mediaId)))].filter((m) => !has(m)).slice(0, 4)
      for (const mediaId of want) {
        const rid = 'mon' + randomBytes(6).toString('hex')
        thumbReq.set(rid, mediaId)
        const req = { type: 'req', id: rid, path: '/api/thumb', body: { id: mediaId } }
        await ch.send({ type: 'broadcast', event: 'm', payload: req })
        if (via === 'mailbox') await putMailbox(room, req)
      }
      const end = Date.now() + (via === 'mailbox' ? 8000 : 4000)
      while (thumbReq.size && Date.now() < end) await sleep(150)
    }
    void ch.unsubscribe()
    if (hello) return { ok: true, hello, via, ms: Date.now() - t0, thumbs }
    return { ok: false, error: failed || 'PC 가 응답하지 않아요', hello: null, via: null, ms: Date.now() - t0 }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), hello: null, via: null, ms: Date.now() - t0 }
  }
}

/** 한 번에 — 실시간 연결 하나로 JIMFFLEX · 사이니지 여러 대를 같이 */
export async function probeAll(signage: Record<string, string>, hasThumb: (target: string, mediaId: string) => boolean = () => true, jimffOn = true): Promise<{ jimff: JimffProbe; signage: Record<string, SignageProbe> }> {
  // 물을 기기가 하나도 없으면(모두 상황판에서 끔) 채널에 붙지도 않는다
  if (!jimffOn && !Object.keys(signage).length) return { jimff: { ok: true, devices: [] }, signage: {} }
  let sb: RealtimeClient | null = null
  try {
    sb = await client()
    const s = sb
    const [jimff, ...sg] = await Promise.all([
      jimffOn ? probeJimff(s) : Promise.resolve<JimffProbe>({ ok: true, devices: [] }),
      ...Object.entries(signage).map(([id, code]) => probeSignage(s, code, (m) => hasThumb(id, m))),
    ])
    const ids = Object.keys(signage)
    return { jimff, signage: Object.fromEntries(ids.map((id, i) => [id, sg[i]])) }
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error)
    return { jimff: { ok: false, error: msg, devices: [] }, signage: Object.fromEntries(Object.keys(signage).map((id) => [id, { ok: false, error: msg, hello: null, via: null, ms: 0 }])) }
  } finally {
    try { sb?.disconnect() } catch { /* 끝 */ }
  }
}
