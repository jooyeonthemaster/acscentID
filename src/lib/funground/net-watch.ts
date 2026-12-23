'use client'

// 별내 체험기 인터넷 끊김 기록(2026-12-23 사용자 「끊김 시간 남게 해줘 — 랜선으로 연결되어 있어」).
// 12/23 16:48~16:55 신호가 7분 끊겼는데 기기 · 앱은 멀쩡했다 — 매장 인터넷인지 PC 쪽인지 가를 근거가 없었다.
//
// 15초마다 우리 사이트의 작은 정적 파일(/favicon.ico — 서버 함수 아님)을 받아 본다. 두 번 연달아 못 받으면 끊김으로 보고,
// 끊긴 동안 다음을 같이 적는다:
//   랜선 연결   윈도우가 「네트워크 없음」으로 봤나(navigator.onLine = false) — 랜선 · 공유기 사이 연결이 빠졌거나 PC 랜카드가 꺼진 것
//   다른 사이트  구글 · 클라우드플레어에 닿았나 — 닿으면 매장 인터넷은 되는데 우리 서버 · 주소(DNS)만 안 된 것
// 다시 받히면 「HH:MM:SS ~ HH:MM:SS (n분 n초)」를 문제 기록(network)으로 남긴다 → 신호가 서버로 보내고, 원격 관리 · 사무실 상황판 기록에 나온다.
// 끊긴 동안 화면을 다시 불러와도 이어 세도록 시작 시각을 이 기기에 적어 둔다.

import { noteFgDeviceEvent } from './device-events'

const EVERY_MS = 15_000
const PROBE_TIMEOUT_MS = 6_000
/** 이만큼 연달아 못 받아야 끊김(한 번은 잠깐 느린 것일 수 있다) */
const FAILS_TO_OPEN = 2
const KEY = 'acscent-fg-net-outage-v1'
const EXTERNAL = ['https://www.gstatic.com/generate_204', 'https://1.1.1.1/cdn-cgi/trace']

interface Outage {
  /** 마지막으로 받힌 때(끊김은 이 뒤 어느 때) */
  lastOk: number
  /** 처음 못 받은 때 */
  firstFail: number
  fails: number
  /** 끊긴 동안 윈도우가 「네트워크 없음」으로 본 적이 있나 */
  linkDown: boolean
  /** 다른 사이트에 닿은 적이 있나(null = 아직 못 봄) */
  external: boolean | null
  /** 윈도우가 「네트워크 없음」을 알린 때 */
  offlineAt: number | null
}

const hms = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(ts))
function span(ms: number) {
  const s = Math.max(1, Math.round(ms / 1000))
  const m = Math.floor(s / 60)
  return m ? `${m}분${s % 60 ? ` ${s % 60}초` : ''}` : `${s}초`
}

function read(): Outage | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || 'null') as Outage | null; return v && typeof v.firstFail === 'number' ? v : null } catch { return null }
}
function write(v: Outage | null) {
  try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY) } catch { /* 저장 못 함 */ }
}

async function reachOurs(): Promise<boolean> {
  try {
    const res = await fetch(`/favicon.ico?net=${Date.now()}`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) })
    return res.ok || res.status === 304
  } catch { return false }
}
async function reachExternal(): Promise<boolean> {
  const one = (url: string) => fetch(url, { mode: 'no-cors', cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) }).then(() => true, () => false)
  return (await Promise.all(EXTERNAL.map(one))).some(Boolean)
}

/** 끊김 한 번을 사람이 읽을 글로 */
export function describeOutage(o: Outage, end: number): string {
  // 시작은 마지막으로 받힌 때와 처음 못 받은 때 사이 — 윈도우가 알린 때가 있으면 그게 가장 정확하다
  const start = o.offlineAt && o.offlineAt >= o.lastOk ? o.offlineAt : o.firstFail
  const where = o.linkDown
    ? 'PC 랜선 연결 자체가 끊김(랜선 · 공유기 · PC 랜카드 쪽)'
    : o.external === true
      ? '다른 사이트는 됨 — 우리 서버 · 주소(DNS) 쪽만 안 됨'
      : '랜선은 붙어 있는데 인터넷이 안 됨(매장 인터넷 회선 · 공유기 바깥쪽)'
  return `${hms(start)} ~ ${hms(end)} (${span(end - start)}) 끊김 · ${where} · 윈도우 네트워크 ${o.linkDown ? '없음으로 바뀜' : '그대로 연결됨'} · 다른 사이트 ${o.external === true ? '됨' : o.external === false ? '안 됨' : '못 봄'} · 마지막 정상 ${hms(o.lastOk)}`
}

/** 켠다 — 끄는 함수를 돌려준다 */
export function startFgNetWatch(): () => void {
  let outage = read()
  let lastOk = Date.now()
  let busy = false
  let stopped = false

  const onOffline = () => {
    const now = Date.now()
    outage = outage ?? { lastOk, firstFail: now, fails: 0, linkDown: true, external: null, offlineAt: now }
    outage.linkDown = true
    outage.offlineAt = outage.offlineAt ?? now
    write(outage)
  }
  const onOnline = () => void check()
  window.addEventListener('offline', onOffline)
  window.addEventListener('online', onOnline)

  async function check() {
    if (busy || stopped) return
    busy = true
    try {
      const ok = await reachOurs()
      const now = Date.now()
      if (ok) {
        if (outage && (outage.fails >= FAILS_TO_OPEN || outage.linkDown)) {
          const start = outage.offlineAt && outage.offlineAt >= outage.lastOk ? outage.offlineAt : outage.firstFail
          noteFgDeviceEvent('network', describeOutage(outage, now), null, start)
        }
        outage = null
        write(null)
        lastOk = now
        return
      }
      outage = outage ?? { lastOk, firstFail: now, fails: 0, linkDown: false, external: null, offlineAt: null }
      outage.fails++
      if (!navigator.onLine) { outage.linkDown = true; outage.offlineAt = outage.offlineAt ?? now }
      // 윈도우가 연결됐다고 보는 동안만 다른 사이트를 본다(랜선이 빠졌으면 어차피 안 된다)
      if (navigator.onLine && outage.external !== true) outage.external = await reachExternal()
      write(outage)
    } finally { busy = false }
  }

  void check()
  const timer = window.setInterval(() => void check(), EVERY_MS)
  return () => {
    stopped = true
    window.clearInterval(timer)
    window.removeEventListener('offline', onOffline)
    window.removeEventListener('online', onOnline)
  }
}
