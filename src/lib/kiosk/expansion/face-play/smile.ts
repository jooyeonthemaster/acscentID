// 「웃으면 짐」 — 화면이 내 얼굴을 마구 바꾼다. 입꼬리가 올라가면 체력이 깎이고, 다 깎이면 끝.
import { clamp, smileRoom, tier } from './common'

/** 얼굴을 바꾸는 기술 — 그리는 일은 fp-warp.ts 가 한다 */
export const SMILE_MOVES = [
  { id: 'eyes', name: '왕눈 공격' },
  { id: 'tiny', name: '콩알 얼굴' },
  { id: 'nose', name: '주먹코 펀치' },
  { id: 'long', name: '국수 늘리기' },
  { id: 'lips', name: '명란 입술' },
  { id: 'wave', name: '물결 댄스' },
  { id: 'flip', name: '거꾸로 메치기' },
  { id: 'all', name: '전부 한꺼번에' },
] as const
export type SmileMove = (typeof SMILE_MOVES)[number]['id']
export const MOVE_SEC = 5
export const SMILE_MAX_SEC = SMILE_MOVES.length * MOVE_SEC

/** 웃음(평소보다 올라간 만큼 0~1) → 1초에 깎이는 체력(0~1) */
export function drain(smile: number, calm: number): number {
  const v = clamp((smile - calm - 0.1) / smileRoom(calm, 0.5))
  return v <= 0 ? 0 : 0.12 + v ** 1.4 * 0.7
}

/** 얼굴을 가리고 이만큼(초) 지나면 1초에 HIDE_DRAIN 씩 깎인다 */
export const HIDE_SEC = 0.5, HIDE_DRAIN = 0.25

export interface SmileResult { sec: number; clear: boolean; /** 얼굴을 가리다 졌다 */ foul: boolean; /** 무너뜨린 기술 */ move: string; /** 첫 위기(초) */ shaky: number | null; rank: string; say: string; best: boolean }
const RANKS: readonly (readonly [number, [string, string]])[] = [
  [SMILE_MAX_SEC, ['철가면', '끝까지 안 웃었다. 집에서도 이러면 걱정된다.']],
  [28, ['웃음 수비수', '거의 다 왔다. 마지막에 마음이 열렸다.']],
  [18, ['버티기 선수', '속으로는 이미 세 번 웃었다.']],
  [10, ['보통 사람', '딱 사람만큼 참았다. 건강하다.']],
  [4, ['웃음 부자', '웃음이 바로 나온다. 같이 다니면 즐거운 사람이다.']],
  [0, ['시작하자마자 끝', '종이 울리기도 전에 웃었다. 오늘 기분이 좋은가 보다.']],
]
export function smileResult(sec: number, shaky: number | null, record: number | null, foul = false): SmileResult {
  const s = Math.round(Math.min(sec, SMILE_MAX_SEC) * 10) / 10, [rank, say] = foul ? ['반칙패', '얼굴을 가렸다. 손 뒤에서 웃고 있었다는 데 한 표.'] : tier(s, RANKS)
  return { sec: s, clear: !foul && s >= SMILE_MAX_SEC, foul, move: SMILE_MOVES[Math.min(SMILE_MOVES.length - 1, Math.floor(s / MOVE_SEC))].name, shaky, rank, say, best: !foul && (record === null || s > record) }
}
