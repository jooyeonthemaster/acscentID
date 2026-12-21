// 직원 번호(운영자 · 앱 관리 · 부스 원격) — 세 번 틀리면 1분 동안 막는다(5차 점검 O-2: 창만 닫히고 바로 다시 시도할 수 있었다).
// 창을 닫았다 열어도 이어지게 이 기기(localStorage)에 적는다. 틀린 횟수는 10분 지나면 잊는다.

const KEY = 'jimff-pin-lock'
const MAX_WRONG = 3
export const PIN_LOCK_MS = 60_000
/** 마지막으로 틀린 지 이만큼 지나면 틀린 횟수를 0 으로(며칠에 걸친 한 번씩이 쌓여 막히지 않게) */
const FORGET_MS = 10 * 60_000

interface Lock { wrong: number; until: number; at: number }
function read(): Lock {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Lock> | null
    const at = Number(v?.at) || 0
    return { wrong: Date.now() - at < FORGET_MS ? Number(v?.wrong) || 0 : 0, until: Number(v?.until) || 0, at }
  } catch {
    return { wrong: 0, until: 0, at: 0 }
  }
}
function write(v: Lock) {
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* */ }
}

/** 막힌 남은 시간(ms) — 0 이면 넣을 수 있다. PC 시계가 뒤로 가도 1분을 넘지 않는다 */
export function pinLockLeft(): number {
  const { until } = read()
  return Math.min(PIN_LOCK_MS, Math.max(0, until - Date.now()))
}
/** 틀렸다 — 세 번째면 1분 막고 true */
export function pinWrong(): boolean {
  if (pinLockLeft()) return true
  const now = Date.now(), wrong = read().wrong + 1
  if (wrong >= MAX_WRONG) { write({ wrong: 0, until: now + PIN_LOCK_MS, at: now }); return true }
  write({ wrong, until: 0, at: now })
  return false
}
/** 맞았다 — 틀린 횟수를 비운다 */
export function pinRight() {
  write({ wrong: 0, until: 0, at: 0 })
}
