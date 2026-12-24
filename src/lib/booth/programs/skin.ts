// SKIN! AI 스킨케어 분석(포토부스, 2026-12-23) — 질문 두 개 + 얼굴 사진 한 장으로 피부 컨디션 다섯 항목 · 아침 · 저녁 루틴.
// 화면 · 서버가 같이 쓰는 표 · 답으로만 만드는 결과(AI 가 늦거나 실패할 때)를 둔다. AI 부르기와 응답 읽기는 skin-analysis.ts(서버 전용).
// 의학적 진단이 아닌 뷰티 체험 — 질환명 · 치료 · 제품 이름을 쓰지 않는다. 외모 · 나이를 깎아내리는 말을 쓰지 않는다.

export type SkinFeel = 'tight' | 'oily' | 'both' | 'calm'
export type SkinConcern = 'dry' | 'oil' | 'pore' | 'red' | 'dull' | 'line'
export type SkinMetricId = 'moisture' | 'oil' | 'texture' | 'tone' | 'calm'
export type SkinStepId = 'cleanse' | 'toner' | 'essence' | 'moisturize' | 'sunscreen' | 'soothe' | 'exfoliate' | 'mask' | 'eye' | 'lip'

/** 세안하고 10분 뒤 느낌 — 하나 */
export const SKIN_FEELS: { id: SkinFeel; label: string; sub: string }[] = [
  { id: 'tight', label: '당기고 건조해요', sub: '얼굴 전체가 땅겨요' },
  { id: 'oily', label: '금방 번들거려요', sub: '얼굴 전체가 윤이 나요' },
  { id: 'both', label: 'T존만 번들거려요', sub: '볼은 건조한 편이에요' },
  { id: 'calm', label: '편안해요', sub: '특별히 불편하지 않아요' },
]
/** 요즘 신경 쓰이는 것 — 둘까지 */
export const SKIN_CONCERNS: { id: SkinConcern; label: string }[] = [
  { id: 'dry', label: '건조함' },
  { id: 'oil', label: '번들거림' },
  { id: 'pore', label: '모공 · 피부결' },
  { id: 'red', label: '붉은기 · 예민함' },
  { id: 'dull', label: '칙칙한 톤' },
  { id: 'line', label: '눈가 · 잔주름' },
]
export const SKIN_CONCERN_MAX = 2

/** 다섯 항목 — 점수는 높을수록 좋은 상태(유분 밸런스 = 알맞을수록 높음, 진정 = 붉은기가 적을수록 높음) */
export const SKIN_METRICS: { id: SkinMetricId; label: string; en: string }[] = [
  { id: 'moisture', label: '수분감', en: 'MOISTURE' },
  { id: 'oil', label: '유분 밸런스', en: 'OIL BALANCE' },
  { id: 'texture', label: '피부결 · 모공', en: 'TEXTURE' },
  { id: 'tone', label: '톤 균일', en: 'EVEN TONE' },
  { id: 'calm', label: '진정', en: 'CALM' },
]

export const SKIN_STEPS: Record<SkinStepId, string> = {
  cleanse: '세안', toner: '토너', essence: '에센스 · 세럼', moisturize: '보습 크림', sunscreen: '자외선 차단',
  soothe: '진정 케어', exfoliate: '각질 케어', mask: '시트 마스크', eye: '아이 케어', lip: '립밤',
}
export const SKIN_STEP_IDS = Object.keys(SKIN_STEPS) as SkinStepId[]
/** 바르는 차례 — 화면 · 결과지가 1, 2, 3 번호로 보여 주므로 AI 가 고른 단계도 이 차례로 세운다(ruleRoutine 과 같은 차례) */
const STEP_ORDER: SkinStepId[] = ['cleanse', 'toner', 'exfoliate', 'mask', 'soothe', 'essence', 'eye', 'moisturize', 'lip', 'sunscreen']
export const inStepOrder = <T extends { id: SkinStepId }>(steps: T[]): T[] => [...steps].sort((a, b) => STEP_ORDER.indexOf(a.id) - STEP_ORDER.indexOf(b.id))

export interface SkinRoutineStep { id: SkinStepId; tip: string }
export interface SkinReport {
  /** 한 줄 진단(예: 볼은 목마르고 T존은 반짝) */
  headline: string
  /** 피부 타입(예: 수분 부족 복합성) */
  skinType: string
  /** 사진에서 본 것과 답을 엮은 두 문장 */
  summary: string
  /** 결과지에 한 줄로 들어가는 풀이 */
  line: string
  /** 전체 컨디션 0~100 */
  score: number
  metrics: Record<SkinMetricId, { score: number; note: string }>
  am: SkinRoutineStep[]
  pm: SkinRoutineStep[]
  /** 오늘부터 해 볼 한 가지 */
  tip: string
  /** AI 가 사진을 보고 쓴 결과인가(아니면 답으로만 만든 결과) */
  photo: boolean
}

/** 마지막 글자에 받침이 있는가(을/를 고르기) */
const hasBatchim = (word: string) => { const c = word.trim().charCodeAt(word.trim().length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 }

const clampScore = (n: number) => Math.round(Math.min(96, Math.max(32, n)))

/** 답으로 정하는 기준 점수 — AI 점수와 반씩 섞어 답과 결과가 어긋나지 않게(skin-analysis.ts) · AI 가 없을 때는 그대로 */
export function ruleScores(feel: SkinFeel, concerns: SkinConcern[]): Record<SkinMetricId, number> {
  const c = new Set(concerns)
  return {
    moisture: clampScore((feel === 'tight' ? 52 : feel === 'both' ? 62 : feel === 'oily' ? 70 : 78) - (c.has('dry') ? 8 : 0)),
    oil: clampScore((feel === 'oily' ? 54 : feel === 'both' ? 62 : feel === 'tight' ? 74 : 80) - (c.has('oil') ? 8 : 0)),
    texture: clampScore(74 - (c.has('pore') ? 14 : 0) - (feel === 'oily' ? 4 : 0)),
    tone: clampScore(76 - (c.has('dull') ? 14 : 0) - (c.has('red') ? 4 : 0)),
    calm: clampScore(80 - (c.has('red') ? 18 : 0) - (feel === 'tight' ? 4 : 0)),
  }
}

const TIPS: Record<SkinStepId, string> = {
  cleanse: '미온수로 거품을 굴리듯 1분, 문지르지 말고 헹궈요',
  toner: '화장솜 대신 손바닥으로 두드려 흡수시켜요',
  essence: '고민 부위에 한 번 더 얇게 겹쳐 발라요',
  moisturize: '볼 바깥쪽부터 펴 바르고 T존은 얇게 마무리해요',
  sunscreen: '손가락 두 마디만큼, 외출 30분 전에 발라요',
  soothe: '붉은 날엔 차갑게 둔 진정 젤을 얇게 얹어요',
  exfoliate: '일주일에 한두 번, 저녁에만 부드럽게 해요',
  mask: '10분만 붙이고, 남은 에센스는 두드려 흡수시켜요',
  eye: '약지로 눈가를 톡톡, 누르듯 발라요',
  lip: '자기 전에 도톰하게 얹어 두면 아침이 달라요',
}
export const skinTip = (id: SkinStepId) => TIPS[id]

/** 답으로 정하는 루틴 — AI 루틴이 규칙을 어기거나 없을 때 */
export function ruleRoutine(feel: SkinFeel, concerns: SkinConcern[]): { am: SkinStepId[]; pm: SkinStepId[] } {
  const c = new Set(concerns)
  const am: SkinStepId[] = ['cleanse', 'toner']
  if (c.has('dull') || c.has('dry') || feel === 'tight') am.push('essence')
  am.push('moisturize', 'sunscreen')
  const pm: SkinStepId[] = ['cleanse', 'toner']
  if (c.has('red')) pm.push('soothe')
  else if (c.has('pore') || feel === 'oily') pm.push('exfoliate')
  else pm.push('essence')
  if (c.has('line')) pm.push('eye')
  pm.push('moisturize')
  return { am, pm: pm.slice(0, 5) }
}

const GOOD: Record<SkinMetricId, string> = { moisture: '속이 촉촉하니', oil: '윤기가 알맞으니', texture: '결이 매끈하니', tone: '톤이 고르니', calm: '붉은기가 적으니' }
const CARE: Record<SkinMetricId, string> = { moisture: '수분부터', oil: '유분 밸런스부터', texture: '피부결부터', tone: '맑은 톤부터', calm: '진정 케어부터' }
/** 결과지 한 줄 풀이 — AI 글이 없거나 한 줄보다 길 때. seen: 사진까지 본 결과 */
export function skinLine(metrics: SkinReport['metrics'], seen: boolean): string {
  const by = SKIN_METRICS.slice().sort((a, b) => metrics[a.id].score - metrics[b.id].score), low = by[0].id, best = by[by.length - 1].id
  return seen ? `${metrics[best].score >= 68 ? GOOD[best] : '오늘은'} ${CARE[low]} 챙겨 보세요.` : `답을 보니 ${CARE[low]} 챙기면 좋아요.`
}

export const SKIN_TYPE: Record<SkinFeel, string> = { tight: '수분 부족 건성', oily: '유분 많은 지성', both: '수분 부족 복합성', calm: '밸런스 좋은 중성' }
export const SKIN_HEADLINE: Record<SkinFeel, string> = { tight: '물 한 잔이 필요한 피부', oily: '반짝임을 다스릴 피부', both: '볼은 목마르고 T존은 반짝', calm: '지금 그대로 지키면 되는 피부' }

/** 오늘부터 해 볼 한 가지 — AI 글이 없거나 한 줄보다 길 때 */
export const ruleTip = (feel: SkinFeel, concerns: SkinConcern[]) =>
  feel === 'tight' || concerns.includes('dry') ? '세안 뒤 3분 안에 보습까지 마쳐 보세요.' : feel === 'oily' ? '번들거려도 보습은 꼭, 가볍게 얇게 발라요.' : '자외선 차단만 꾸준히 해도 피부가 달라져요.'

/** AI 없이 답으로만 만드는 결과 — AI 가 늦거나 실패해도 손님이 결과를 받는다 */
export function fallbackReport(feel: SkinFeel, concerns: SkinConcern[]): SkinReport {
  const s = ruleScores(feel, concerns)
  const r = ruleRoutine(feel, concerns)
  const low = SKIN_METRICS.slice().sort((a, b) => s[a.id] - s[b.id])[0]
  const metrics = Object.fromEntries(SKIN_METRICS.map((m) => [m.id, { score: s[m.id], note: scoreWord(s[m.id]) }])) as SkinReport['metrics']
  return {
    headline: SKIN_HEADLINE[feel],
    skinType: SKIN_TYPE[feel],
    // 편안하고 고민도 없다는 손님 — 머리말(「지금 그대로 지키면 되는 피부」)과 어긋나지 않게
    line: feel === 'calm' && !concerns.length ? '답을 보니 지금처럼 순하게 챙기면 좋아요.' : skinLine(metrics, false),
    summary: `세안 뒤 느낌과 고민을 보면 ${low.label}${hasBatchim(low.label) ? '을' : '를'} 먼저 챙기면 좋아요. 아래 순서대로 가볍게 시작해 보세요.`,
    score: Math.round(Object.values(s).reduce((a, b) => a + b, 0) / 5),
    metrics,
    am: r.am.map((id) => ({ id, tip: TIPS[id] })),
    pm: r.pm.map((id) => ({ id, tip: TIPS[id] })),
    tip: ruleTip(feel, concerns),
    photo: false,
  }
}

/** 점수 → 한 단어(결과지 · 화면 막대 옆 · 답으로만 만든 결과) — 기준은 여기 하나만 둔다(2026-12-23 같은 70점이 화면은 「조금 신경 써요」, 결과지는 「좋아요」였다) */
export const scoreWord = (n: number) => (n >= 80 ? '아주 좋아요' : n >= 68 ? '좋아요' : n >= 56 ? '조금 신경 써요' : '먼저 챙겨요')

/** 항목마다 흔히 나오는 점수 — 답 기준(ruleScores)과 AI 점수를 반씩 섞었을 때의 가운데쯤 */
const USUAL: Record<SkinMetricId, number> = { moisture: 69, oil: 70, texture: 71, tone: 73, calm: 76 }
/**
 * 결과지의 영문 제목 · 색을 정하는 항목. 점수가 가장 높은 것으로 고르면 기준이 높은 「진정」이 절반을 차지한다(답 88가지 중 42가지, 2026-12-25) — 흔한 점수보다 얼마나 좋은가로 고른다.
 * 「좋아요」이고 자기 평균보다 낮지 않은 항목만(볼이 당긴다는 손님에게 Dewy Skin 이 나가지 않게). 하나도 없으면 null
 * 피부 타입과 반대되는 이름도 쓰지 않는다 — 결과지에서 가장 큰 두 글이라 「Dewy Skin · 민감성 건성」처럼 나란히 보인다
 */
const CLASH: Partial<Record<SkinMetricId, RegExp>> = { moisture: /건성|건조|수분 ?부족|수부지/, oil: /지성|유분|번들/, calm: /민감|예민|붉/ }
export function titleItem({ score, metrics, skinType }: Pick<SkinReport, 'score' | 'metrics' | 'skinType'>): SkinMetricId | null {
  const above = (id: SkinMetricId) => metrics[id].score - USUAL[id]
  return SKIN_METRICS.map((m) => m.id).filter((id) => metrics[id].score >= 68 && metrics[id].score >= score && !CLASH[id]?.test(skinType)).sort((a, b) => above(b) - above(a))[0] ?? null
}
