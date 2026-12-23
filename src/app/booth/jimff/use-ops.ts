'use client'

// 현장 기기 쪽 — 통합 관리자(jimfflex.vercel.app/admin)에 상태를 알리고 명령을 받는다(src/lib/booth/jimff/ops.ts).
// 명령은 초인종(bell)만 채널로 오고, 몸통은 서버에서 받아 확인한 것만 한다.
import { useEffect, useRef } from 'react'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { OPS_BEAT_MS, openOps, opsDevId, type OpsApp, type OpsCommand, type OpsRole, type OpsStatus } from '@/lib/booth/jimff/ops'
import { actsAfter, noteAct, setActSource, watchFetchActs } from '@/lib/ops-monitor/acts-client'
import { statusActs } from '@/lib/ops-monitor/shared'
import { startScreenThumb, thumbSender } from '@/lib/ops-monitor/screen-thumb'

/** 상태에 붙여 보내는 최근 일(상황판 크론은 1분마다 받아 간다 — 몇 번 놓쳐도 남게) */
const ACTS_WINDOW_MS = 10 * 60_000
const ACTS_MAX = 80

/** 화면 판(배포) — Next 빌드 id 를 모르면 첫 스크립트 주소에서 */
function webBuild(): string {
  try {
    const w = window as unknown as { __NEXT_DATA__?: { buildId?: string } }
    if (w.__NEXT_DATA__?.buildId) return w.__NEXT_DATA__.buildId
    const src = [...document.scripts].map((s) => s.src).find((s) => /\/_next\/static\/chunks\//.test(s)) ?? ''
    return src.split('/').pop()?.slice(0, 16) ?? ''
  } catch { return '' }
}

async function appOf(): Promise<OpsApp | null> {
  const j = getBoothShell()?.jimff
  if (!j) return null
  try {
    const i = await j.info()
    return { version: i.appVersion, build: i.build, newer: i.newer, staged: i.staged?.build ?? null, guest: i.guest ?? '', error: i.error ?? i.checkError ?? '' }
  } catch { return null }
}

/** 앱 공통 명령(새로고침 · 새 판 받기 · 다시 켜기) — 처리했으면 결과, 아니면 null(화면이 처리) */
export async function opsAppCommand(c: OpsCommand): Promise<{ ok: boolean; note?: string } | null> {
  const shell = getBoothShell(), j = shell?.jimff
  if (c.cmd === 'reload') {
    window.setTimeout(() => { if (j) void j.reload(); else window.location.reload() }, 400)
    return { ok: true, note: '새로고침' }
  }
  if (c.cmd === 'update') {
    if (!j) return { ok: false, note: '앱이 아닌 브라우저예요' }
    const r = await j.update().catch((e: unknown) => ({ ok: false, error: e instanceof Error ? e.message : '실패' }))
    return { ok: r.ok, note: r.ok ? ('already' in r && r.already ? '이미 새 판이에요' : '받아 뒀어요 · 손님이 없을 때 다시 켜져요') : ('error' in r ? r.error : '실패') }
  }
  if (c.cmd === 'restart') {
    if (!j) { window.setTimeout(() => window.location.reload(), 400); return { ok: true, note: '브라우저 새로고침' } }
    // 손님이 있으면 끝난 뒤에(5차 점검 U-8 — 촬영 · 합성 중에도 바로 꺼졌다). 예전 앱은 인자를 몰라 바로 켠다
    const r = await j.restart({ whenFree: true }).catch(() => ({ ok: false as const, deferred: false, why: '' }))
    return { ok: r.ok, note: r.deferred ? `손님이 끝나면 다시 켜요(${r.why})` : '다시 켜는 중' }
  }
  return null
}

/**
 * 상태 알리기 · 명령 받기. status() 는 지금 상태(역할별 칸만), run() 은 화면이 처리할 명령(idle · operator · set …) — 못 하면 { ok:false }.
 * on=false 면 아무것도 하지 않는다(데모 화면 등)
 */
export function useOps(role: OpsRole, on: boolean, status: () => Partial<OpsStatus>, run: (c: OpsCommand) => Promise<{ ok: boolean; note?: string }> | { ok: boolean; note?: string }) {
  const statusRef = useRef(status)
  const runRef = useRef(run)
  useEffect(() => { statusRef.current = status; runRef.current = run })
  useEffect(() => {
    if (!on) return
    const dev = opsDevId(role), since = Date.now(), web = webBuild()
    let app: OpsApp | null = null, appAt = 0
    const done = new Set<string>()
    // 사무실 상황판 기록(2026-12-23 「모든 기기의 모든 액션」) — 서버 요청 · 인화(booth-shell) · 상태가 바뀐 때를 이 창 이름(역할)으로 적는다
    setActSource(role)
    watchFetchActs()
    noteAct('state', true, '화면 켜짐')
    let prev: Partial<OpsStatus> | null = null
    const beat = async () => {
      if (Date.now() - appAt > 60_000) { appAt = Date.now(); app = await appOf() }
      const cur = statusRef.current()
      for (const a of statusActs(role, prev, cur)) noteAct(a.kind, a.ok, a.detail, { program: a.program ?? null })
      prev = cur
      const acts = actsAfter(role, Date.now() - ACTS_WINDOW_MS, 10_000).slice(-ACTS_MAX)
      ops.send('st', { ...cur, dev, role, since, at: Date.now(), web, app, acts } satisfies OpsStatus)
    }
    const ops = openOps({
      up: (up) => { if (up) void beat() },
      ping: () => void beat(),
      bell: async (b) => {
        if (b.dev !== dev || done.has(b.id)) return
        done.add(b.id)
        let ack: { ok: boolean; note?: string }
        let cmdName = ''
        try {
          const res = await fetch(`/api/jimff-ops/cmd/${encodeURIComponent(b.id)}`, { cache: 'no-store' })
          const c = (await res.json().catch(() => null)) as OpsCommand | null
          if (!res.ok || !c || c.dev !== dev) ack = { ok: false, note: '확인되지 않은 명령' }
          else { cmdName = c.cmd; ack = (await opsAppCommand(c)) ?? (await runRef.current(c)) }
        } catch (cause) { ack = { ok: false, note: cause instanceof Error ? cause.message : '실패' } }
        noteAct('remote', ack.ok, `통합 관리자 명령 ${cmdName || '?'}${ack.note ? ` — ${ack.note}` : ''}`)
        ops.send('ack', { id: b.id, dev, ...ack })
        appAt = 0
        window.setTimeout(() => void beat(), 500)
      },
    })
    const timer = window.setInterval(() => void beat(), OPS_BEAT_MS)
    // 사무실 상황판 썸네일 — 앱 안에서만 1분마다 이 창 화면을 작게(2026-12-23)
    const stopThumb = getBoothShell()?.jimff ? startScreenThumb(thumbSender({ role, dev })) : () => {}
    return () => { window.clearInterval(timer); ops.close(); setActSource(null); stopThumb() }
  }, [role, on])
}
