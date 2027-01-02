// 고갯짓 읽기 — 최근 2초 동안 고개가 위아래로 두 번 꺾였으면 「그렇다」, 좌우로 두 번 꺾였으면 「아니다」
// 한 번 숙였다 들거나(단추 보기) 옆을 한 번 본 것(친구 보기)은 대답이 아니다.
export interface Head { t: number; turn: number; nod: number }
export const NOD_MS = 2000

/** 한쪽으로 갔다가 되돌아온 횟수(작은 떨림은 세지 않는다)와 움직인 폭 */
function sway(v: number[], step: number) {
  let lo = v[0], hi = v[0], dir = 0, turns = 0
  for (const x of v) {
    if (dir >= 0 && x < hi - step) { if (dir > 0) turns++; dir = -1; lo = x } else if (dir <= 0 && x > lo + step) { if (dir < 0) turns++; dir = 1; hi = x }
    hi = Math.max(x, dir > 0 || !dir ? hi : x); lo = Math.min(x, dir < 0 || !dir ? lo : x)
  }
  return { turns, range: Math.max(...v) - Math.min(...v) }
}
export const NOD = { range: 0.035, step: 0.021 }, SHAKE = { range: 0.13, step: 0.07 }
/** 다섯 장의 가운데 값 — 눈을 깜빡일 때 한두 장 튀는 것을 지운다 */
const calm = (v: number[]) => v.map((_, i) => { const a = v.slice(Math.max(0, i - 2), i + 3).sort((x, y) => x - y); return a[a.length >> 1] })
/** true 끄덕임 · false 저음 · null 아직 */
export function nodOrShake(log: Head[]): boolean | null {
  if (log.length < 5) return null
  const n = sway(calm(log.map((h) => h.nod)), NOD.step), s = sway(calm(log.map((h) => h.turn)), SHAKE.step), a = n.turns >= 2 ? n.range / NOD.range : 0, b = s.turns >= 2 ? s.range / SHAKE.range : 0
  if (Math.max(a, b) < 1) return null
  return a > b * 1.2 ? true : b > a * 1.2 ? false : null
}
