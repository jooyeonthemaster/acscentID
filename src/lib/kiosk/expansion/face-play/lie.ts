// 「취조실」 — 대답할 때 눈 깜빡임 · 시선 · 입매 · 고개가 「말하는 평소 얼굴」보다 얼마나 더 움직였나를 재고, 네 질문끼리 견줘 가장 바빴던 질문을 고르는 놀이. 거짓말을 알아내는 기계가 아니다(화면과 종이에 적는다).
import { clamp, mean, pickSome, type Mood } from './common'

export interface LieAsk { id: string; ask: string }
export interface LieCase { id: string; name: string; asks: LieAsk[] }
/** 옆 사람과 다툴 만한 질문은 넣지 않는다(지금 옆 사람이 좋은지 · 전 애인 · 회사 만족도) */
export const LIE_CASES: LieCase[] = [
  { id: 'love', name: '연애 사건', asks: [{ id: 'love1', ask: '지금 마음에 둔 사람이 있습니까?' }, { id: 'love2', ask: '연애 초반 사진, 혼자 본 적 있습니까?' }, { id: 'love3', ask: '답장을 일부러 늦게 한 적 있습니까?' }, { id: 'love4', ask: '오늘 만나자고, 먼저 조른 사람이 본인입니까?' }, { id: 'love5', ask: '하트 이모티콘, 고민하고 보냅니까?' }, { id: 'love6', ask: '첫눈에 반한 적 있습니까?' }, { id: 'love7', ask: '사진 고르는 데 10분 넘게 씁니까?' }, { id: 'love8', ask: '배부른데 더 먹자고 한 적 있습니까?' }] },
  { id: 'pal', name: '우정 사건', asks: [{ id: 'pal1', ask: '친구 선물, 다시 선물한 적 있습니까?' }, { id: 'pal2', ask: '단톡방 알림, 꺼 뒀습니까?' }, { id: 'pal3', ask: '친구 사진, 본인만 잘 나온 걸 올렸습니까?' }, { id: 'pal4', ask: '약속 취소됐을 때, 기뻤습니까?' }, { id: 'pal5', ask: '친구 생일, 알림 보고 알았습니까?' }, { id: 'pal6', ask: '계산할 때, 지갑을 천천히 꺼냈습니까?' }, { id: 'pal7', ask: '재미없는 농담에, 일부러 웃어 줬습니까?' }, { id: 'pal8', ask: '친구 이야기 듣다가, 딴생각했습니까?' }] },
  { id: 'work', name: '회사 사건', asks: [{ id: 'work1', ask: '화장실에서 쉬다 온 적 있습니까?' }, { id: 'work2', ask: '회의 때 딴생각했습니까?' }, { id: 'work3', ask: '“확인해 보겠습니다” 하고 잊었습니까?' }, { id: 'work4', ask: '오늘 점심 메뉴, 사실 싫었습니까?' }, { id: 'work5', ask: '메일을 읽고, 못 본 척했습니까?' }, { id: 'work6', ask: '퇴근 10분 전부터 짐을 쌌습니까?' }, { id: 'work7', ask: '바쁜 척, 키보드를 세게 쳤습니까?' }, { id: 'work8', ask: '회의 끝에 질문한 사람, 미웠습니까?' }] },
]
export const LIE_COUNT = 4
/** 사건마다 여덟 가운데 넷 */
export const lieDeal = (c: LieCase, random?: () => number): LieAsk[] => pickSome(c.asks, LIE_COUNT, random)

export interface LieSample { t: number; mood: Mood; turn: number; tilt: number }
export interface LieBase { blink: number; gaze: number; mouth: number; head: number }
export type LiePart = keyof LieBase
const mouthOf = (m: Mood) => m.press + m.frown * 0.7 + m.pucker * 0.5 + m.smile * 0.6
/** 한 구간에서 잰 네 가지 — 깜빡임(초당) · 시선 · 입매 · 고개가 움직인 정도 */
export function shakeOf(log: LieSample[]): LieBase & { blinks: number } {
  const len = log.length ? log[log.length - 1].t - log[0].t : 0
  let blinks = 0, shut = false
  for (const s of log) { if (!shut && s.mood.blink > 0.5) { shut = true; blinks++ } else if (shut && s.mood.blink < 0.3) shut = false }
  const swing = (v: number[]) => mean(v.slice(1).map((x, i) => Math.abs(x - v[i]))) * 30
  // 짧게 답하면 한 번 깜빡인 것이 부풀려진다 — 3.5초 아래로는 나누지 않는다
  return { blinks, blink: blinks / Math.max(3.5, len), gaze: swing(log.map((s) => s.mood.gaze)), mouth: swing(log.map((s) => mouthOf(s.mood))), head: swing(log.map((s) => s.turn + s.tilt)) }
}
/** 부위마다 이만큼 더 움직이면 꽉 찬다 · 점수에서 차지하는 몫 · 보이는 말 */
const PARTS: Record<LiePart, { full: number; part: number; what: string }> = { blink: { full: 0.9, part: 0.34, what: '눈을 자주 깜빡임' }, gaze: { full: 1.4, part: 0.28, what: '시선이 흔들림' }, mouth: { full: 2.4, part: 0.2, what: '입매가 움직임' }, head: { full: 1.2, part: 0.28, what: '고개가 움직임' } }
const more = (now: LieBase, base: LieBase, k: LiePart) => clamp((now[k] - base[k]) / PARTS[k].full)
/** 말하는 평소 얼굴보다 더 움직인 정도 0~100 */
export const shaken = (now: LieBase, base: LieBase): number => Math.round(clamp((Object.keys(PARTS) as LiePart[]).reduce((s, k) => s + more(now, base, k) * PARTS[k].part, 0.06)) * 100)
export interface LieRow { ask: string; shake: number; blinks: number; /** 가장 많이 움직인 곳 — 거의 그대로면 null */ part: LiePart | null; what: string }
export function partOf(now: LieBase, base: LieBase): Pick<LieRow, 'part' | 'what'> {
  const k = (Object.keys(PARTS) as LiePart[]).sort((a, b) => more(now, base, b) * PARTS[b].part - more(now, base, a) * PARTS[a].part)[0]
  return more(now, base, k) > 0.06 ? { part: k, what: PARTS[k].what } : { part: null, what: '변화 없음' }
}
export interface LieResult { rows: LieRow[]; /** 가장 바빴던 질문 */ top: number;  stamp: '수상함' | '재조사' | '무혐의'; title: string; say: string }
const ONE = { stamp: '수상함', title: '이 질문에서만 얼굴이 바빴습니다', say: '다른 질문은 조용히 넘겼습니다. 이유는 본인만 압니다.' } as const
const MOST = { stamp: '재조사', title: '이 질문에서 얼굴이 제일 바빴습니다', say: '다른 질문에서도 조금씩 움직였습니다. 한 번 더 물어볼 만합니다.' } as const
const SAME = { stamp: '무혐의', title: '네 질문 모두 똑같은 얼굴', say: '결백하거나 아주 능숙하거나, 둘 중 하나입니다.' } as const
/** 판결은 절대 값이 아니라 네 질문끼리 견준다 — 말을 길게 하는 사람 · 눈을 자주 깜빡이는 사람이 불리하지 않게 */
export function lieResult(rows: LieRow[]): LieResult {
  const top = rows.reduce((b, r, i) => (r.shake > rows[b].shake ? i : b), 0), rest = rows.filter((_, i) => i !== top).map((r) => r.shake), high = rows[top]?.shake ?? 0
  // 「이 질문에서만」은 둘째로 바빴던 질문과 벌어지고, 나머지 셋은 서로 비슷할 때만 쓴다
  return { rows, top, ...(high - Math.max(0, ...rest) >= 12 && Math.max(0, ...rest) - Math.min(...rest) < 12 ? ONE : high - mean(rest) >= 5 ? MOST : SAME) }
}
