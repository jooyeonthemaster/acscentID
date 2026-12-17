// 매장 기기(포토부스 · 키오스크) 업데이트 확인 — 관리자 창의 「업데이트 확인」이 쓴다(2026-12-13).
// 새 버전은 두 갈래다:
//   앱  — 윈도우 기기에 깔린 프로그램(tools/booth-app). public/booth-app/latest.json 의 버전과 지금 버전을 견준다.
//         설치 · 다시 켜기는 앱이 한다(boothShell.update, 1.2.0 부터). 서명 확인도 앱이 한다 — 여기서 읽는 버전은 안내용일 뿐이다.
//   화면 — 이 웹 배포. 지금 열린 화면의 배포 번호(Vercel dpl)와 새로 받은 화면의 번호가 다르면 새 화면이 나온 것이다.
// 그냥 두어도 앱은 켤 때 · 손님이 없을 때 스스로 업데이트한다. 이 길은 기다리지 않고 지금 하려는 때를 위한 것.

import type { BoothShell } from '@/lib/photobooth/booth-shell'

export interface UpdateCheck {
  /** 윈도우 앱 안일 때만 — 브라우저 · 안드로이드 앱이면 null */
  app: { current: string; latest: string; newer: boolean; /** 앱이 스스로 설치할 수 있다(1.2.0 부터). 아니면 껐다 켜야 한다 */ canInstall: boolean } | null
  /** 화면(웹)의 새 배포가 있는가 */
  web: boolean
}

/** 1.2.3 비교 — a 가 크면 양수 (tools/booth-app/app/updater.js 와 같은 셈) */
export function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d
  }
  return 0
}

/** 자동 업데이트가 처음 들어간 앱 버전 — 그 전(1.0.0, 2026-09 ~ 12-08 설치)은 껐다 켜도 그대로라 설치 파일을 한 번 돌려야 한다 */
export const needsReinstall = (version: string): boolean => compareVersion(version, '1.1.0') < 0
export const BOOTH_SETUP_PATH = '/booth-app/ACSCENT-Photobooth-Setup.cmd'

/** 화면 HTML 에서 배포 번호 — 개발 서버처럼 없으면 null */
export function deployIdOf(html: string): string | null {
  return html.match(/dpl=(dpl_[A-Za-z0-9]+)/)?.[1] ?? null
}

/** latest.json({ payload: "<JSON 문자열>", signature }) 의 버전 */
export function latestAppVersion(json: unknown): string | null {
  try {
    const version = (JSON.parse((json as { payload: string }).payload) as { version?: unknown }).version
    return typeof version === 'string' && /^\d+(\.\d+)*$/.test(version) ? version : null
  } catch {
    return null
  }
}

async function getText(url: string): Promise<string> {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.text()
}

/** 지금 확인한다 — 인터넷이 끊겼으면 throw */
export async function checkForUpdate(shell: BoothShell | null): Promise<UpdateCheck> {
  const [html, app] = await Promise.all([
    getText(window.location.pathname + window.location.search),
    (async (): Promise<UpdateCheck['app']> => {
      if (!shell) return null
      const current = (await shell.info()).version
      const latest = latestAppVersion(JSON.parse(await getText('/booth-app/latest.json')))
      if (!latest) throw new Error('새 앱 버전을 읽지 못했어요')
      return { current, latest, newer: compareVersion(latest, current) > 0, canInstall: typeof shell.update === 'function' }
    })(),
  ])
  const loaded = deployIdOf(document.documentElement.outerHTML)
  const live = deployIdOf(html)
  return { app, web: Boolean(loaded && live && loaded !== live) }
}

/** 누르면 실제로 할 수 있는 업데이트가 있는가 */
export const canApplyUpdate = (check: UpdateCheck): boolean => check.web || Boolean(check.app?.newer && check.app.canInstall)
/** 새 버전이 하나라도 있는가 */
export const hasUpdate = (check: UpdateCheck): boolean => check.web || Boolean(check.app?.newer)
