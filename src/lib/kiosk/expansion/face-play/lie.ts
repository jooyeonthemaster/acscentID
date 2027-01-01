// 「취조실」 — 대답할 때 눈 깜빡임 · 시선 · 입매 · 고개가 평소보다 얼마나 흔들렸나를 재는 놀이. 거짓말을 알아내는 기계가 아니다(화면과 종이에 적는다).
import { clamp, mean, tier, type Mood } from './common'

export interface LieCase { id: string; name: string; asks: { id: string; ask: string }[] }
export const LIE_CASES: LieCase[] = [
  { id: 'love', name: '연애 사건', asks: [{ id: 'love1', ask: '지금 마음에 둔 사람이 있습니까?' }, { id: 'love2', ask: '전 애인 SNS, 본 적 있습니까?' }, { id: 'love3', ask: '답장을 일부러 늦게 한 적 있습니까?' }, { id: 'love4', ask: '지금 옆에 있는 사람이 제일 좋습니까?' }] },
  { id: 'pal', name: '우정 사건', asks: [{ id: 'pal1', ask: '친구 선물, 다시 선물한 적 있습니까?' }, { id: 'pal2', ask: '단톡방 알림, 꺼 뒀습니까?' }, { id: 'pal3', ask: '친구 사진, 본인만 잘 나온 걸 올렸습니까?' }, { id: 'pal4', ask: '약속 취소됐을 때, 기뻤습니까?' }] },
  { id: 'work', name: '회사 사건', asks: [{ id: 'work1', ask: '화장실에서 쉬다 온 적 있습니까?' }, { id: 'work2', ask: '회의 때 딴생각했습니까?' }, { id: 'work3', ask: '“확인해 보겠습니다” 하고 잊었습니까?' }, { id: 'work4', ask: '지금 회사, 만족하십니까?' }] },
]

export interface LieSample { t: number; mood: Mood; turn: number; tilt: number }
export interface LieBase { blink: number; gaze: number; mouth: number; head: number }
const mouthOf = (m: Mood) => m.press + m.frown * 0.7 + m.pucker * 0.5 + m.smile * 0.6
/** 한 구간에서 잰 네 가지 — 깜빡임(초당) · 시선 · 입매 · 고개가 움직인 정도 */
export function shakeOf(log: LieSample[]): LieBase & { blinks: number } {
  const len = Math.max(0.5, log.length ? log[log.length - 1].t - log[0].t : 0.5)
  let blinks = 0, shut = false
  for (const s of log) { if (!shut && s.mood.blink > 0.5) { shut = true; blinks++ } else if (shut && s.mood.blink < 0.3) shut = false }
  const swing = (v: number[]) => mean(v.slice(1).map((x, i) => Math.abs(x - v[i]))) * 30
  return { blinks, blink: blinks / len, gaze: swing(log.map((s) => s.mood.gaze)), mouth: swing(log.map((s) => mouthOf(s.mood))), head: swing(log.map((s) => s.turn + s.tilt)) }
}
/** 평소(baseline)보다 흔들린 정도 0~100 */
export function shaken(now: LieBase, base: LieBase): number {
  const up = (k: keyof LieBase, floor: number, full: number) => clamp((now[k] - base[k] * 1.1 - floor * 0.2) / full)
  return Math.round(clamp(up('blink', 0.2, 0.9) * 0.34 + up('gaze', 0.3, 1.4) * 0.24 + up('mouth', 0.3, 1.8) * 0.26 + up('head', 0.3, 1.2) * 0.26 + 0.06) * 100)
}
export interface LieRow { ask: string; shake: number; blinks: number; what: string }
export const whatOf = (now: LieBase, base: LieBase): string => {
  const list: [number, string][] = [[(now.blink - base.blink) / 0.9, '눈을 자주 깜빡임'], [(now.gaze - base.gaze) / 1.4, '시선이 흔들림'], [(now.mouth - base.mouth) / 1.8, '입매가 움직임'], [(now.head - base.head) / 1.2, '고개가 움직임']]
  const [v, s] = list.sort((a, b) => b[0] - a[0])[0]
  return v > 0.08 ? s : '변화 없음'
}
export interface LieResult { rows: LieRow[]; top: number; avg: number; stamp: string; title: string; say: string }
const ENDS: readonly (readonly [number, { stamp: string; title: string; say: string }])[] = [
  [55, { stamp: '수상함', title: '눈이 먼저 자백했습니다', say: '본인은 태연했다고 생각했을 겁니다. 표정은 아니었습니다.' }],
  [30, { stamp: '재조사', title: '하나는 숨기고 있습니다', say: '대체로 차분했지만 한 질문에서 흔들렸습니다. 그 질문을 다시 물어보세요.' }],
  [0, { stamp: '무혐의', title: '흔들림 없음. 더 수상함', say: '결백하거나 아주 능숙하거나, 둘 중 하나입니다.' }],
]
export function lieResult(rows: LieRow[]): LieResult {
  const top = rows.reduce((b, r, i) => (r.shake > rows[b].shake ? i : b), 0)
  return { rows, top, avg: Math.round(mean(rows.map((r) => r.shake))), ...tier(rows[top]?.shake ?? 0, ENDS) }
}
