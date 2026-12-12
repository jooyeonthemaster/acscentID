// 운세 뽑기(studio-fortune · LUCKY!) 규칙 — 설정 읽기 · 등급 비율로 막대 뽑기 · 경품 · 미리 쓴 덕담 고르기 · 산가지 괘 수.
// DOM · 네트워크 없음(시험 가능). 문장은 fortune-data.ts, AI 덕담 지시문 · 글 검사는 fortune-ai.ts(서버 · 시험만 — 화면 묶음에 정부 행사 규칙을 싣지 않게).
// 설명: docs/kiosk-fortune.md

import { FORTUNE_BONUS_LINES, FORTUNE_GRADE_IDS, FORTUNE_LOCAL_BLESSINGS, FORTUNE_STICKS, FORTUNE_TOPIC_IDS, type FortuneCatch, type FortuneGrade, type FortuneStick, type FortuneTopic } from './fortune-data'

export const FORTUNE_SKINS = ['retro', 'sangtong'] as const
export type FortuneSkin = (typeof FORTUNE_SKINS)[number]
export const FORTUNE_SKIN_LABEL: Record<FortuneSkin, { name: string; note: string }> = {
  retro: { name: 'RETRO', note: '70년대 문방구 뽑기 자판기 — 크림 · 체리레드 · 민트 · 크롬' },
  sangtong: { name: 'SANGTONG', note: '전통 산통 — 붉은 옻칠 · 황동 · 단청 문양' },
}

/** 기본 비율(합 100) — 브랜드 행사용이라 좋은 운 위주, 흉은 아주 드물게(2%) */
export const DEFAULT_WEIGHTS: Record<FortuneGrade, number> = { daegil: 15, gil: 30, junggil: 25, sogil: 15, malgil: 13, hyung: 2 }
/** 관리자 화면의 비율 바로 고르기 */
export const WEIGHT_PRESETS: { id: string; label: string; weights: Record<FortuneGrade, number> }[] = [
  { id: 'default', label: '기본 · 좋은 운 위주', weights: DEFAULT_WEIGHTS },
  { id: 'lucky', label: '대길 많이 · 경품 행사', weights: { daegil: 30, gil: 30, junggil: 20, sogil: 10, malgil: 10, hyung: 0 } },
  { id: 'even', label: '고르게 · 진짜 뽑기처럼', weights: { daegil: 14, gil: 24, junggil: 22, sogil: 16, malgil: 14, hyung: 10 } },
]

export interface FortunePrize {
  on: boolean
  /** 당첨 등급 — 기본 대길 */
  grades: FortuneGrade[]
  /** 경품 수량 — null 이면 끝없음. 다 나가면(given ≥ stock) 더는 당첨이 나오지 않는다 */
  stock: number | null
  /** 지금까지 나간 수 */
  given: number
}

export interface FortuneSettings {
  skin: FortuneSkin
  /** 등급별 비율(0~100 정수, 합은 몇이든 — 비율로 나눈다) */
  weights: Record<FortuneGrade, number>
  /** 흉을 뽑힐 수 있게 둘지 — 끄면 흉 비율을 0 으로 본다 */
  hyung: boolean
  /** 첫 화면에서 「올해 가장 궁금한 것」을 고르게 할지 */
  askTopic: boolean
  /** AI 덕담 한 줄 — 끄면 늘 미리 쓴 덕담 */
  aiLine: boolean
  /** 웹캠 손 흔들기 — 카메라를 계속 켜 두므로 기본은 끔 */
  wave: boolean
  /** 막대 잡기 미니게임 — 흔든 뒤 통에서 오르내리는 막대를 잡는다(끄면 바로 막대가 튀어나온다) */
  game: boolean
  /** 흉 액막이 — 흉이 나오면 운세지에 낀 먹구름을 걷어 내고 「액땜 완료」 도장을 받는다 */
  charm: boolean
  prize: FortunePrize
}

export const DEFAULT_FORTUNE_SETTINGS: FortuneSettings = {
  skin: 'retro', weights: DEFAULT_WEIGHTS, hyung: true, askTopic: true, aiLine: true, wave: false, game: true, charm: true,
  prize: { on: false, grades: ['daegil'], stock: null, given: 0 },
}

const isGrade = (v: unknown): v is FortuneGrade => (FORTUNE_GRADE_IDS as readonly string[]).includes(String(v))
const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback
}

/** 저장된 값(기기 저장소의 JSON)을 읽는다 — 모르는 값 · 빠진 값은 기본값으로 */
export function readFortuneSettings(value: unknown): FortuneSettings {
  const v = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const w = (v.weights && typeof v.weights === 'object' ? v.weights : {}) as Record<string, unknown>
  const weights = Object.fromEntries(FORTUNE_GRADE_IDS.map((g) => [g, int(w[g], 0, 100, DEFAULT_WEIGHTS[g])])) as Record<FortuneGrade, number>
  const p = (v.prize && typeof v.prize === 'object' ? v.prize : {}) as Record<string, unknown>
  const grades = Array.isArray(p.grades) ? [...new Set(p.grades.filter(isGrade))] : DEFAULT_FORTUNE_SETTINGS.prize.grades
  const bool = (x: unknown, fallback: boolean) => typeof x === 'boolean' ? x : fallback
  return {
    skin: (FORTUNE_SKINS as readonly string[]).includes(String(v.skin)) ? v.skin as FortuneSkin : DEFAULT_FORTUNE_SETTINGS.skin,
    weights,
    hyung: bool(v.hyung, true),
    askTopic: bool(v.askTopic, true),
    aiLine: bool(v.aiLine, true),
    wave: bool(v.wave, false),
    game: bool(v.game, true),
    charm: bool(v.charm, true),
    prize: {
      on: bool(p.on, false),
      grades: grades.length ? grades : ['daegil'],
      stock: p.stock === null || p.stock === undefined || p.stock === '' ? null : int(p.stock, 0, 99999, 0),
      given: int(p.given, 0, 999999, 0),
    },
  }
}

/** 실제로 쓰는 비율 — 흉을 끄면 0. 모두 0 이면 기본 비율로(뽑기가 멈추지 않게) */
export function effectiveWeights(s: Pick<FortuneSettings, 'weights' | 'hyung'>): Record<FortuneGrade, number> {
  const w = { ...s.weights, ...(s.hyung ? {} : { hyung: 0 }) }
  const total = FORTUNE_GRADE_IDS.reduce((sum, g) => sum + w[g], 0)
  return total > 0 ? w : { ...DEFAULT_WEIGHTS, ...(s.hyung ? {} : { hyung: 0 }) }
}

/** 등급별 몫(0~1) — 관리자 화면의 퍼센트 */
export function gradeShares(s: Pick<FortuneSettings, 'weights' | 'hyung'>): Record<FortuneGrade, number> {
  const w = effectiveWeights(s)
  const total = FORTUNE_GRADE_IDS.reduce((sum, g) => sum + w[g], 0)
  return Object.fromEntries(FORTUNE_GRADE_IDS.map((g) => [g, w[g] / total])) as Record<FortuneGrade, number>
}

/** 등급별 막대 — 번호 차례 */
export const STICKS_BY_GRADE: Record<FortuneGrade, FortuneStick[]> = Object.fromEntries(
  FORTUNE_GRADE_IDS.map((g) => [g, FORTUNE_STICKS.filter((s) => s.grade === g)]),
) as Record<FortuneGrade, FortuneStick[]>

export const stickByNo = (no: number): FortuneStick | undefined => FORTUNE_STICKS.find((s) => s.no === no)

/** 비율대로 등급 하나 */
export function pickGrade(s: Pick<FortuneSettings, 'weights' | 'hyung'>, rnd: () => number = Math.random): FortuneGrade {
  const w = effectiveWeights(s)
  const total = FORTUNE_GRADE_IDS.reduce((sum, g) => sum + w[g], 0)
  let r = rnd() * total
  for (const g of FORTUNE_GRADE_IDS) { if (w[g] <= 0) continue; r -= w[g]; if (r < 0) return g }
  return FORTUNE_GRADE_IDS.filter((g) => w[g] > 0).at(-1) ?? 'gil'
}

/** 막대 하나 뽑기 — 등급을 비율로 고른 뒤 그 등급의 막대 중 하나(같은 번호는 늘 같은 운세) */
export function drawStick(s: Pick<FortuneSettings, 'weights' | 'hyung'>, rnd: () => number = Math.random): FortuneStick {
  const pool = STICKS_BY_GRADE[pickGrade(s, rnd)]
  return pool[Math.min(pool.length - 1, Math.floor(rnd() * pool.length))]
}

/** 남은 경품 — 끝없음이면 null */
export const prizeLeft = (p: FortunePrize): number | null => p.stock === null ? null : Math.max(0, p.stock - p.given)

/** 이 등급이 당첨인가 — 경품 모드가 켜져 있고, 당첨 등급이고, 남은 수가 있을 때만 */
export function isPrizeWin(p: FortunePrize, grade: FortuneGrade): boolean {
  if (!p.on || !p.grades.includes(grade)) return false
  const left = prizeLeft(p)
  return left === null || left > 0
}

/** 당첨 확인 코드 — 막대 번호 + 헷갈리는 글자(0 O 1 I)를 뺀 네 글자. 직원이 눈으로 확인하고 기록에 남긴다 */
export function prizeCode(no: number, rnd: () => number = Math.random): string {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return `L${String(no).padStart(3, '0')}-${Array.from({ length: 4 }, () => abc[Math.floor(rnd() * abc.length)]).join('')}`
}

export const isFortuneTopic = (v: unknown): v is FortuneTopic => (FORTUNE_TOPIC_IDS as readonly string[]).includes(String(v))

/** 미리 쓴 덕담 — 주제 셋 중 막대 번호로 하나(같은 번호 · 같은 주제면 같은 덕담) */
export const localBlessing = (stick: Pick<FortuneStick, 'no'>, topic: FortuneTopic) => FORTUNE_LOCAL_BLESSINGS[topic][stick.no % FORTUNE_LOCAL_BLESSINGS[topic].length]

/** 산통 스킨의 산가지 괘 — 막대 번호로 정한 上 · 中 · 下 수(1~8 · 1~6 · 1~3, 토정비결 인화물과 같은 칸 모양). 그림일 뿐 뜻은 없다 */
export function rodNumbers(no: number): [number, number, number] {
  const n = no - 1
  return [(n % 8) + 1, (Math.floor(n / 8) % 6) + 1, (n % 3) + 1]
}

/** 「제 37번」 */
export const stickLabel = (no: number) => `제 ${no}번`

// ───── 막대 잡기(미니게임) ─────
// 흔들고 나면 통 아가리에서 막대가 하나씩 두더지처럼 올라왔다 내려간다. 금빛 막대를 다 올라온 순간에 잡으면 PERFECT.
// 버튼 하나(화면 톡 · Enter · 레버)로 하는 타이밍 게임이라 실물 레버로도 그대로 된다. 솜씨는 운세 등급을 바꾸지 않는다.

/** 아가리의 막대 자리 수 */
export const CATCH_SLOTS = 5
/** 다 올라와 있는 구간(올라온 시간에 대한 몫) — 화면 움직임(fortune.css ft-mole 22%~78%)보다 조금 안쪽 */
export const CATCH_PEAK: readonly [number, number] = [0.28, 0.72]
/** 막 나오거나 거의 들어간 막대는 손이 닿지 않은 것으로(헛손질) */
export const CATCH_REACH: readonly [number, number] = [0.08, 0.92]

export interface CatchRise {
  slot: number
  golden: boolean
  /** 올라와 있는 시간(ms) — 갈수록 짧아진다 */
  up: number
  /** 다음 막대까지 빈 시간(ms) */
  gap: number
}

/** 막대가 올라오는 차례 — 첫 막대는 보통, 그 뒤로 셋 중 한 번꼴 금빛(보통이 두 번 이어지면 다음은 반드시 금빛), 같은 자리는 잇달아 나오지 않는다 */
export function catchPlan(rnd: () => number = Math.random, count = 24): CatchRise[] {
  const out: CatchRise[] = []
  let prev = -1, plain = 0
  for (let i = 0; i < count; i++) {
    let slot = Math.floor(rnd() * CATCH_SLOTS)
    if (slot === prev) slot = (slot + 1 + Math.floor(rnd() * (CATCH_SLOTS - 1))) % CATCH_SLOTS
    prev = slot
    const golden = i > 0 && (plain >= 2 || rnd() < 0.3)
    plain = golden ? 0 : plain + 1
    out.push({ slot, golden, up: Math.max(460, Math.round(920 * 0.92 ** i)), gap: 170 })
  }
  return out
}

/** 잡은 순간 판정 — 올라온 지 elapsed ms 에 눌렀을 때. 닿지 않으면 null(헛손질) */
export function judgeCatch(rise: Pick<CatchRise, 'golden' | 'up'>, elapsed: number): FortuneCatch | null {
  const p = elapsed / rise.up
  if (!(p >= CATCH_REACH[0] && p <= CATCH_REACH[1])) return null
  if (!rise.golden) return 'good'
  return p >= CATCH_PEAK[0] && p <= CATCH_PEAK[1] ? 'perfect' : 'great'
}

/** 금빛 막대를 잡으면 덤 행운 한 줄 */
export const catchBonus = (c: FortuneCatch | null | undefined) => c === 'perfect' || c === 'great'
export const bonusLine = (stick: Pick<FortuneStick, 'no'>) => FORTUNE_BONUS_LINES[(stick.no * 5) % FORTUNE_BONUS_LINES.length]

// ───── 흉 액막이 ─────
// 흉이 나오면 운세지 위에 먹구름이 낀다. 문지르기 · 톡 · Enter(바람 한 줄기 — 구름 둘)로 다 걷어 내면 「액땜 완료」 도장.
// 등급은 그대로 흉이고(번호마다 고정), 도장과 한 줄만 붙는다 — 「조심하면 지나가는 운」을 손님이 직접 털어 내는 마무리.

/** 이 막대에 액막이를 하는가 */
export const needsCharm = (s: Pick<FortuneSettings, 'charm'>, grade: FortuneGrade) => s.charm && grade === 'hyung'
/** 운세지 · 화면의 도장 문구 */
export const CHARM_STAMP = { title: '액땜 완료', line: '먹구름은 걷어 냈어요 — 이제 조심조심 웃으며 지나가요.' } as const
