// 직원 번호(운영자 · 앱 관리 · 부스 원격) — 세 번 틀리면 1분 동안 막는다(5차 점검 O-2: 창만 닫히고 바로 다시 시도할 수 있었다).
// 창을 닫았다 열어도 이어지게 이 기기(localStorage)에 적는다.

const KEY = 'jimff-pin-lock'
const MAX_WRONG = 3
export const PIN_LOCK_MS = 60_000

function read(): { wrong: number; until: number } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { wrong?: number; until?: number } | null
    return { wrong: Number(v?.wrong) || 0, until: Number(v?.until) || 0 }
  } catch {
    return { wrong: 0, until: 0 }
  }
}
function write(v: { wrong: number; until: number }) {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* */ }
}

/** 막힌 남은 시간(ms) — 0 이면 넣을 수 있다 */
export function pinLockLeft(): number {
  const { until } = read()
  return Math.max(0, until - Date.now())
}
/** 틀렸다 — 세 번째면 1분 막고 true */
export function pinWrong(): boolean {
  const v = read()
  if (v.until > Date.now()) return true
  const wrong = v.wrong + 1
  if (wrong >= MAX_WRONG) { write({ wrong: 0, until: Date.now() + PIN_LOCK_MS }); return true }
  write({ wrong, until: 0 })
  return false
}
/** 맞았다 — 틀린 횟수를 비운다 */
export function pinRight() {
  write({ wrong: 0, until: 0 })
}
