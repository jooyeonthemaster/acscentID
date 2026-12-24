// 인쇄 전에 사진 프린터를 확인한다(2026-12-24 사용자 지시 — 무인 부스에서 인화지가 떨어져도 「프린터로 보냈어요」가 떴다).
// 부스 앱(1.2.8~)이 윈도우에 물어 알려 주는 상태(boothShell.printerStatus)만 쓴다. 앱이 아니거나 · 예전 앱이거나 · 상태를 모르면 null — 인쇄를 막지 않는다.

import { getBoothShell } from './booth-shell'

/** 앱이 알려 주는 낱말(tools/booth-app/app/main.js PRINTER_ERRORS) → 손님에게 할 말 */
const TROUBLE: [word: string, say: string][] = [
  ['용지 없음', '인화지가 떨어졌어요'],
  ['리본', '인화 리본이 떨어졌어요'],
  ['덮개', '프린터 덮개가 열려 있어요'],
  ['걸림', '인화지가 걸렸어요'],
  ['배출구', '사진 나오는 곳이 가득 찼어요'],
  ['점검', '프린터를 점검해야 해요'],
]

/** 윈도우가 「꺼짐」이라고 하는 때 — 드라이버에 따라 켜져 있어도 이렇게 알린다. 손님이 「다시 인쇄하기」를 누르면 한 번은 보내 본다(SavePanel) */
export const PRINTER_OFF = '프린터가 꺼져 있어요'

export function printerTroubleText(status: { state: string; detail: string | null } | null | undefined): string | null {
  if (!status || status.state === 'ok') return null
  if (status.state === 'offline') return PRINTER_OFF
  if (status.state === 'missing') return '프린터가 연결되지 않았어요'
  // error 인데 아는 낱말이 없으면(상태를 읽지 못함 등) 고장이라고 단정하지 않는다
  return TROUBLE.find(([word]) => status.detail?.includes(word))?.[1] ?? null
}

/** 지금 인쇄할 수 없는 까닭 — 인쇄해도 되면 null. 윈도우가 늦으면 waitMs 까지만 기다린다 */
export async function printerTrouble(waitMs = 6000): Promise<string | null> {
  const shell = getBoothShell()
  if (!shell?.printerStatus) return null
  const late = new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), waitMs) })
  return printerTroubleText(await Promise.race([shell.printerStatus().catch(() => null), late]))
}
