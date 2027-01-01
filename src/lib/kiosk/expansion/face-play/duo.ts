// 「둘이 얼마」 — 둘이 같이 하는 셋(웃기 · 마주 보기 · 눈 안 감기)과 얼굴 닮은 정도 → 화투 족보로 궁합을 매긴다.
import { clamp, mean, tier } from './common'
import type { Pt } from '@/lib/booth/programs/face-measure'

export const DUO_TIES = [{ id: 'love', name: '연인' }, { id: 'pal', name: '친구' }, { id: 'work', name: '동료' }, { id: 'kin', name: '가족' }] as const
export type DuoTie = (typeof DUO_TIES)[number]['id']
export const DUO_ROUNDS = [
  { id: 'smile', title: '하나 둘 셋, 같이 웃기', name: '웃음 박자' },
  { id: 'look', title: '고개 돌려 마주 보기', name: '눈 맞추기' },
  { id: 'stare', title: '눈 감지 말고 버티기', name: '눈싸움' },
] as const
export type DuoRoundId = (typeof DUO_ROUNDS)[number]['id']
/** 둘이 각자 해낸 때(초) — 못 하면 null */
export interface DuoRound { id: DuoRoundId; a: number | null; b: number | null }
export interface DuoScore { id: DuoRoundId | 'alike'; name: string; score: number; note: string }

const LIMIT = { smile: 4, look: 5, stare: 7 } as const
const sec = (v: number) => `${v.toFixed(1)}초`
/** 화면에 보이는 0.1초 단위로 견준다 — 보이는 숫자와 말이 어긋나지 않게 */
const tenth = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10)
export function duoScore(round: DuoRound): DuoScore {
  const { id } = round, a = tenth(round.a), b = tenth(round.b)
  const name = DUO_ROUNDS.find((r) => r.id === id)!.name
  if (id === 'stare') {
    const ta = a ?? LIMIT.stare, tb = b ?? LIMIT.stare, gap = Math.abs(ta - tb)
    return { id, name, score: Math.round(clamp(1 - gap / 7) * 70 + clamp(Math.min(ta, tb) / LIMIT.stare) * 30), note: a === null && b === null ? '둘 다 안 감음. 무섭다' : gap < 0.4 ? '거의 같이 감음' : `${ta < tb ? '왼쪽' : '오른쪽'}이 ${sec(gap)} 먼저 감음` }
  }
  if (a === null && b === null) return { id, name, score: 22, note: id === 'smile' ? '아무도 안 웃음' : '서로 안 봄' }
  if (a === null || b === null) return { id, name, score: 34, note: `${a === null ? '오른쪽' : '왼쪽'}만 ${id === 'smile' ? '웃음' : '봄'}` }
  const gap = Math.abs(a - b)
  return { id, name, score: Math.round(clamp(1 - gap / 2.4) * 100), note: gap < 0.15 ? '동시에!' : `${sec(gap)} 차이. ${a < b ? '왼쪽' : '오른쪽'}이 먼저` }
}

/** 얼굴 닮은 정도 — 이목구비 자리의 비율 여섯 가지를 견준다 */
const RATIOS: [number, number, number, number][] = [[33, 263, 234, 454], [61, 291, 234, 454], [129, 358, 234, 454], [168, 2, 10, 152], [2, 152, 10, 152], [172, 397, 234, 454]]
export function alike(a: Pt[], b: Pt[]): DuoScore {
  const d = (m: Pt[], i: number, j: number) => Math.hypot(m[i].x - m[j].x, m[i].y - m[j].y)
  const off = mean(RATIOS.map(([i, j, k, l]) => { const x = d(a, i, j) / d(a, k, l), y = d(b, i, j) / d(b, k, l); return Math.abs(x - y) / ((x + y) / 2) }))
  const score = Math.round(clamp(1 - off / 0.22) * 70 + 30)
  return { id: 'alike', name: '얼굴 닮음', score, note: score > 82 ? '남매냐는 말 들어 봤을 것' : score > 62 ? '분위기가 비슷함' : '하나도 안 닮음. 그래서 재밌음' }
}

export interface DuoHand { hand: string; rank: string; title: string; read: string }
const HANDS: readonly (readonly [number, DuoHand])[] = [
  [88, { hand: '삼팔광땡', rank: '더 높은 패가 없음', title: '둘이 붙으면 아무도 못 이김', read: '말 안 해도 박자가 맞습니다. 주변에서 은근히 부러워하니 티는 적당히 내세요.' }],
  [79, { hand: '장땡', rank: '웬만하면 이김', title: '따로 보면 몰라도 같이 보면 세다', read: '하나가 시작하면 하나가 받습니다. 여행 계획은 한 명만 짜세요. 둘 다 짜면 싸웁니다.' }],
  [70, { hand: '구땡', rank: '꽤 높은 패', title: '싸워도 밥은 같이 먹는 사이', read: '티격태격이 기본값입니다. 조용해지면 그때가 진짜 걱정할 때입니다.' }],
  [60, { hand: '알리', rank: '은근히 센 패', title: '한 명이 반 박자 빠른 사이', read: '늘 먼저 움직이는 쪽이 있습니다. 느린 쪽이 가끔 먼저 연락하면 점수가 크게 오릅니다.' }],
  [50, { hand: '갑오', rank: '딱 좋은 아홉 끗', title: '기대보다 잘 맞는 사이', read: '크게 터지진 않아도 지는 일도 없습니다. 오래 가는 쪽은 늘 이런 패입니다.' }],
  [38, { hand: '다섯 끗', rank: '애매한 패', title: '친한데 서로 잘 모르는 사이', read: '취향을 안다고 생각했는데 아니었습니다. 오늘 메뉴는 상대에게 먼저 물어보세요.' }],
  [0, { hand: '망통', rank: '끗수 없음', title: '안 맞는데 왜 같이 다녀요?', read: '이 패로 같이 다닌다는 건 정이 깊다는 뜻입니다. 안 맞는 것도 재주입니다.' }],
]
const TIE_TIP: Record<DuoTie, string[]> = {
  love: ['오늘 데이트 계산은 먼저 웃은 쪽이 하기', '사진은 상대가 고른 것으로 올리기', '답장이 늦어도 세 시간은 참기'],
  pal: ['커피는 먼저 눈 감은 쪽이 사기', '약속에 늦는 쪽이 오늘의 짐꾼', '단톡방 이름을 오늘 족보로 바꾸기'],
  work: ['점심 메뉴는 오른쪽이 정하기', '퇴근 10분 전에는 서로 말 걸지 않기', '회의에서 눈 마주치면 하나는 꼭 말하기'],
  kin: ['리모컨은 먼저 웃은 쪽에게', '잔소리는 하루 한 번까지', '냉장고에 이름 안 쓴 건 먹어도 됨'],
}
export interface DuoResult { tie: DuoTie; scores: DuoScore[]; total: number; hand: DuoHand; tips: string[] }
export function duoResult(tie: DuoTie, rounds: DuoRound[], like: DuoScore): DuoResult {
  const scores = [...rounds.map(duoScore), like], total = Math.round(mean(rounds.map((r) => duoScore(r).score)) * 0.8 + like.score * 0.2)
  return { tie, scores, total, hand: tier(total, HANDS), tips: TIE_TIP[tie] }
}
