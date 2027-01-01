// 고갯짓 읽기 — 최근 1.3초 동안 고개가 위아래로 오갔으면 「그렇다」, 좌우로 오갔으면 「아니다」
export interface Head { t: number; turn: number; nod: number }

/** 한쪽으로 갔다가 되돌아온 횟수(작은 떨림은 세지 않는다)와 움직인 폭 */
function sway(v: number[], step: number) {
  let lo = v[0], hi = v[0], dir = 0, turns = 0
  for (const x of v) {
    if (dir >= 0 && x < hi - step) { if (dir > 0) turns++; dir = -1; lo = x } else if (dir <= 0 && x > lo + step) { if (dir < 0) turns++; dir = 1; hi = x }
    hi = Math.max(x, dir > 0 || !dir ? hi : x); lo = Math.min(x, dir < 0 || !dir ? lo : x)
  }
  return { turns, range: Math.max(...v) - Math.min(...v) }
}
export const NOD = { range: 0.07, step: 0.035 }, SHAKE = { range: 0.3, step: 0.13 }
/** true 끄덕임 · false 저음 · null 아직 */
export function nodOrShake(log: Head[]): boolean | null {
  if (log.length < 5) return null
  const n = sway(log.map((h) => h.nod), NOD.step), s = sway(log.map((h) => h.turn), SHAKE.step), a = n.turns >= 1 ? n.range / NOD.range : 0, b = s.turns >= 1 ? s.range / SHAKE.range : 0
  if (Math.max(a, b) < 1) return null
  return a > b * 1.2 ? true : b > a * 1.2 ? false : null
}
