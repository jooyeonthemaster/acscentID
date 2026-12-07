// 주거복지대전(2026-12-16 · 양재 aT센터) 로봇 부스 「주거복지 AI 토정비결」 — 문항 · 띠 · 명당 터 · 괘사 · AI 글 검사.
// 2026-12-03 발주처 쪽 제안(대화 캡처): 배산임수 같은 풍수 낱말을 써서 사주 느낌으로. 12-07 최종 견적(16판) 미리내컴 요청으로 이름을 「주거복지 AI 토정비결」로.
//   HOME FIT!(housing-policy)의 문항 뼈대(나이대 · 가구 · 고민 선택지)만 빌린 「2027 정미년 우리 집 토정비결」.
//   문항 5개(띠 · 나이대 · 함께 사는 사람 · 주거 고민 · 바라는 명당 터) → 촬영 → 「명당 우리 집」 합성 사진 + 괘사 · 집 운 풀이 · 띠 그림 · 새해 덕담 → 4×6.
//
// 원칙(docs/housing-tojeong-booth.md)
//   - 2026-12-07 사용자 결정: 주거복지 정책 이야기는 전부 뺀다(정책 고르기 · 정책 표 · 마이홈포털 안내 · 인화물 QR 없음). 순수 토정비결 + 명당 우리 집 사진.
//     나이대 · 가구 · 고민은 괘 아랫구 · 합성 사진 · AI 글에만 쓴다.
//   - 생년월일 · 이름은 받지 않는다(띠 하나만). 답은 결과를 만드는 데만 쓰고 저장하지 않는다.
//   - AI 는 「집 운 풀이」와 「새해 덕담」 두 줄만 쓴다. 정책 이름 · 숫자 · 자격 단정 · 기관 · 정치 금지는 HOME FIT! 규칙 그대로 두고(정부 행사),
//     운세 쪽은 좋은 말만: 나쁜 운 · 재앙 · 돈 · 집값 · 당첨 · 투자 같은 말을 막는다(재미로 보는 풀이 — 카드에 늘 적는다).
// 이 파일은 계산만(DOM · 네트워크 없음) — 화면 · 서버 · 시험이 같이 쓴다.

import { FORBIDDEN } from '@/lib/kiosk/expansion/ai'
import { POLICY_RULES, questionOf, type AgeBand, type Concern, type Household, type PolicyChoice } from './housing-policy'

/** 운세 해 — 행사(2026-12-16)가 연말이라 다가오는 해 */
export const TOJEONG_YEAR = { year: 2027, ganji: '정미년', hanja: '丁未年', animal: '양' } as const

// ───────────────────────── 띠(12) ─────────────────────────

export type Zodiac = 'rat' | 'ox' | 'tiger' | 'rabbit' | 'dragon' | 'snake' | 'horse' | 'goat' | 'monkey' | 'rooster' | 'dog' | 'pig'
type Element = 'wood' | 'fire' | 'earth' | 'metal' | 'water'

export interface ZodiacInfo {
  label: string
  /** 지지 한자 */
  hanja: string
  /** 지지 오행 — 길한 방향 · 색 · 물건을 고른다 */
  element: Element
  /** 2027 정미년 띠 풀이 한 줄(좋은 말만, 미리 써 둔 것 — AI 지시문 · 미리 쓴 풀이에 쓴다) */
  line: string
}

/** 띠 — 자축인묘 순서. 풀이는 모두 좋은 말(충 · 삼재 같은 말은 쓰지 않는다) */
export const ZODIACS: Record<Zodiac, ZodiacInfo> = {
  rat: { label: '쥐띠', hanja: '子', element: 'water', line: '부지런히 챙긴 작은 준비가 편안한 살림으로 돌아오는 해' },
  ox: { label: '소띠', hanja: '丑', element: 'earth', line: '한 걸음씩 다져 온 터전이 단단해지는 해' },
  tiger: { label: '호랑이띠', hanja: '寅', element: 'wood', line: '새 문을 여는 용기가 집안에 새 기운을 부르는 해' },
  rabbit: { label: '토끼띠', hanja: '卯', element: 'wood', line: '정미년과 손발이 잘 맞아 집안이 화목해지는 해' },
  dragon: { label: '용띠', hanja: '辰', element: 'earth', line: '오래 그려 온 집 그림이 한층 또렷해지는 해' },
  snake: { label: '뱀띠', hanja: '巳', element: 'fire', line: '차분히 살핀 만큼 머무를 자리가 환해지는 해' },
  horse: { label: '말띠', hanja: '午', element: 'fire', line: '정미년과 짝을 이루어 이웃과 정이 깊어지는 해' },
  goat: { label: '양띠', hanja: '未', element: 'earth', line: '내 해를 맞아 집안에 따뜻한 기운이 가득한 해' },
  monkey: { label: '원숭이띠', hanja: '申', element: 'metal', line: '재치 있게 정리한 살림이 집을 넓혀 주는 해' },
  rooster: { label: '닭띠', hanja: '酉', element: 'metal', line: '이른 아침처럼 맑은 기운이 집 안을 채우는 해' },
  dog: { label: '개띠', hanja: '戌', element: 'earth', line: '든든한 이웃과 함께 집 지킬 힘이 커지는 해' },
  pig: { label: '돼지띠', hanja: '亥', element: 'water', line: '정미년과 뜻이 통해 넉넉한 마음이 깃드는 해' },
}

/** 오행 → 올해 집에 들이면 좋은 것(재미로 — 방향 · 색 · 물건). 전통 오행 배속(木 동 · 청 / 火 남 · 적 / 土 중앙 · 황 / 金 서 · 백 / 水 북 · 흑) */
export const LUCKY: Record<Element, { hanja: string; direction: string; color: string; item: string }> = {
  wood: { hanja: '木', direction: '동쪽 창가', color: '초록', item: '잎 넓은 화분' },
  fire: { hanja: '火', direction: '남쪽 창가', color: '다홍', item: '따뜻한 스탠드' },
  earth: { hanja: '土', direction: '집 한가운데', color: '황토색', item: '도자기 그릇' },
  metal: { hanja: '金', direction: '서쪽 창가', color: '흰색', item: '맑은 소리 풍경' },
  water: { hanja: '水', direction: '북쪽 방', color: '쪽빛', item: '작은 수반' },
}
export const luckyOf = (z: Zodiac) => LUCKY[ZODIACS[z].element]

/** 띠 동물 수묵담채(512×512, 2026-12-07 Gemini 3 Pro Image · R&D 키) — 인화물 · 결과 화면의 띠 칸 */
export const zodiacArt = (z: Zodiac) => `/assets/booth-programs/housing/booth-housing-tojeong-zodiac-${z}.webp`

// ───────────────────────── 바라는 명당 터(6) — 괘사 윗구 · 합성 사진 장면 ─────────────────────────

export type Site = 'baesan' | 'namhyang' | 'satong' | 'cheongnyong' | 'jangpung' | 'madang'

export interface SiteInfo {
  /** 풍수 낱말(화면 · 카드) */
  label: string
  /** 쉬운 말(화면 선택지 아래) */
  sub: string
  /** 괘사 윗구(한자 넉 자) · 읽기 · 뜻 */
  hanja: string
  reading: string
  meaning: string
}

export const SITES: Record<Site, SiteInfo> = {
  baesan: { label: '배산임수', sub: '뒤엔 산, 앞엔 물', hanja: '背山臨水', reading: '배산임수', meaning: '산을 등지고 물을 바라보는 터' },
  namhyang: { label: '남향 햇살', sub: '볕이 종일 드는 집', hanja: '陽光滿堂', reading: '양광만당', meaning: '햇볕이 집 안에 가득한 터' },
  satong: { label: '사통팔달', sub: '길이 사방으로 트인 곳', hanja: '四通八達', reading: '사통팔달', meaning: '길이 사방으로 트인 터' },
  cheongnyong: { label: '좌청룡 우백호', sub: '이웃이 감싸 주는 동네', hanja: '左靑右白', reading: '좌청우백', meaning: '좌우 언덕이 포근히 감싸는 터' },
  jangpung: { label: '장풍득수', sub: '바람 막아 아늑한 집', hanja: '藏風得水', reading: '장풍득수', meaning: '바람은 막고 물은 얻는 터' },
  madang: { label: '문전옥답', sub: '마당 · 텃밭이 있는 집', hanja: '門前沃畓', reading: '문전옥답', meaning: '문 앞에 기름진 밭이 있는 터' },
}

/** 괘사 아랫구 — 주거 고민마다(한자 넉 자 · 읽기 · 뜻). 모두 널리 쓰는 성어 */
export const CONCERN_VERSE: Record<Concern, { hanja: string; reading: string; meaning: string }> = {
  jeonse: { hanja: '有備無患', reading: '유비무환', meaning: '미리 대비하면 걱정이 없다' },
  cost: { hanja: '苦盡甘來', reading: '고진감래', meaning: '쓴 것이 다하면 단 것이 온다' },
  repair: { hanja: '煥然一新', reading: '환연일신', meaning: '낡은 것이 새것처럼 환해진다' },
  buy: { hanja: '安居樂業', reading: '안거낙업', meaning: '편히 살며 즐겁게 일한다' },
  find: { hanja: '開門萬福', reading: '개문만복', meaning: '문을 여니 온갖 복이 든다' },
}

/** 올해 우리 집 괘 — 윗구(명당 터) + 아랫구(주거 고민) */
export function verseOf(a: Pick<TojeongAnswers, 'site' | 'concern'>) {
  const up = SITES[a.site], down = CONCERN_VERSE[a.concern]
  return { hanja: `${up.hanja} ${down.hanja}`, reading: `${up.reading} ${down.reading}`, meaning: `${up.meaning}, ${down.meaning}` }
}

// ───────────────────────── 문항(5개 — 한 화면에 하나) ─────────────────────────

export interface TojeongAnswers { zodiac: Zodiac; age: AgeBand; household: Household; concern: Concern; site: Site }
export type TojeongKey = keyof TojeongAnswers

export interface TojeongChoice extends PolicyChoice {
  /** 그림 대신 큰 한자(띠) */
  glyph?: string
}
export interface TojeongQuestion { key: TojeongKey; title: string; sub: string; choices: TojeongChoice[] }

const SITE_ART = (id: Site) => `/assets/booth-programs/housing/booth-housing-tojeong-site-${id}.webp`
const ZODIAC_ORDER: Zodiac[] = ['rat', 'ox', 'tiger', 'rabbit', 'dragon', 'snake', 'horse', 'goat', 'monkey', 'rooster', 'dog', 'pig']
const SITE_ORDER: Site[] = ['baesan', 'namhyang', 'satong', 'cheongnyong', 'jangpung', 'madang']

/** 나이대 · 가구 · 고민은 HOME FIT! 과 같은 선택지 — 제목만 토정비결 말투로(괘 아랫구 · 합성 사진 · AI 글에 쓴다) */
export const TOJEONG_QUESTIONS: TojeongQuestion[] = [
  { key: 'zodiac', title: '무슨 띠세요?', sub: '생년월일은 묻지 않아요', choices: ZODIAC_ORDER.map((id) => ({ id, label: ZODIACS[id].label, glyph: ZODIACS[id].hanja })) },
  { ...questionOf('age'), key: 'age', title: '나이대를 골라 주세요' },
  { ...questionOf('household'), key: 'household', title: '누구와 함께 사세요?' },
  { ...questionOf('concern'), key: 'concern', title: '올해 우리 집의\n가장 큰 고민은요?' },
  { key: 'site', title: '살고 싶은\n명당은 어디예요?', sub: '고른 터로 올해 우리 집 괘를 지어요', choices: SITE_ORDER.map((id) => ({ id, label: SITES[id].label, sub: SITES[id].sub, image: SITE_ART(id) })) },
]

export const tojeongQuestionOf = (key: TojeongKey) => TOJEONG_QUESTIONS.find((q) => q.key === key)!
export const tojeongChoiceOf = (key: TojeongKey, id: string | undefined) => tojeongQuestionOf(key).choices.find((c) => c.id === id) ?? null

/** 답 검사(서버 · 화면) — 다섯 문항 모두 목록 안의 값이어야 */
export function readTojeongAnswers(value: unknown): TojeongAnswers | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  for (const q of TOJEONG_QUESTIONS) if (typeof v[q.key] !== 'string' || !q.choices.some((c) => c.id === v[q.key])) return null
  return { zodiac: v.zodiac, age: v.age, household: v.household, concern: v.concern, site: v.site } as TojeongAnswers
}

/** 모든 답 조합(시험) — 12 × 3 × 6 × 5 × 6 = 6,480 */
export function allTojeongCombos(): TojeongAnswers[] {
  const out: TojeongAnswers[] = []
  const ids = (k: TojeongKey) => tojeongQuestionOf(k).choices.map((c) => c.id)
  for (const zodiac of ids('zodiac')) for (const age of ids('age')) for (const household of ids('household'))
    for (const concern of ids('concern')) for (const site of ids('site'))
      out.push({ zodiac, age, household, concern, site } as TojeongAnswers)
  return out
}

// ───────────────────────── 글 — AI 는 「올해 우리 집 운」과 「새해 덕담」만 ─────────────────────────

export interface TojeongText {
  /** 올해 우리 집 운(토정비결 말투, 명당 터 · 띠를 엮어 좋은 말로) */
  fortune: string
  /** 새해 덕담 한 줄(정책과 상관없는 「~바라요 · ~기를 빌어요」). 필드 이름은 예전 「처방 한마디」 그대로 */
  advice: string
}
/** 인화물: 집 운은 두세 줄(38px), 덕담은 띠 칸 오른쪽에 두세 줄(36px) — 가장 긴 글로 넘치지 않음을 시험했다 */
export const TOJEONG_MAX = { fortune: 56, advice: 52 } as const

/** AI 가 늦거나 규칙에 어긋날 때 — 명당 터마다 집 운(검수본에 그대로 싣는다) */
export const LOCAL_FORTUNE: Record<Site, string> = {
  baesan: '산이 뒤를 받치고 물이 앞을 적시니, 올해는 기댈 곳이 생기고 마음이 편안해지겠어요.',
  namhyang: '볕이 집 안 깊이 드니, 올해는 집에 머무는 시간이 한결 밝고 따뜻해지겠어요.',
  satong: '길이 사방으로 트였으니, 올해는 막혔던 일이 하나씩 풀리고 발걸음이 가벼워지겠어요.',
  cheongnyong: '좌우가 포근히 감싸니, 올해는 이웃과 정이 깊어지고 집이 더 아늑해지겠어요.',
  jangpung: '바람은 막고 물은 모이니, 올해는 차곡차곡 모은 것이 집안을 넉넉히 채우겠어요.',
  madang: '문 앞 밭이 기름지니, 올해는 정성껏 가꾼 만큼 집안에 웃음이 늘겠어요.',
}
/** 주거 고민마다 새해 덕담(미리 써 둔 것 — 정책 이야기 없음) */
export const LOCAL_TOJEONG_ADVICE: Record<Concern, string> = {
  jeonse: '새해에는 마음 놓고 머무를 수 있는 따뜻한 보금자리가 함께하길 바라요.',
  cost: '고생한 만큼 단 열매가 맺혀, 집에 웃음소리가 가득한 한 해가 되길 바라요.',
  repair: '새 단장한 집처럼 하루하루가 환하고 산뜻한 한 해가 되길 바라요.',
  buy: '꿈꾸던 우리 집 그림에 한 걸음씩 가까워지는 한 해가 되길 바라요.',
  find: '새 문을 열 때마다 반가운 소식이 먼저 들어오는 한 해가 되길 바라요.',
}

export function localTojeongText(a: Pick<TojeongAnswers, 'site' | 'concern'>): TojeongText {
  return { fortune: LOCAL_FORTUNE[a.site], advice: LOCAL_TOJEONG_ADVICE[a.concern] }
}

interface Rule { pattern: RegExp; why: string; compact?: boolean; adviceOnly?: boolean }
/**
 * 토정비결 글 금지 표현 — HOME FIT! 의 정부 행사 규칙(숫자 · 자격 단정 · 정책 이름 · 기관 · 정치 · 정책 평가 · 상표)은 그대로 두고,
 * 「운세 표현」 규칙만 빼서(이 프로그램은 운세 말투가 주제) 대신 아래 운세 쪽 규칙을 더한다.
 *   나쁜 운 · 겁주기(흉 · 재앙 · 삼재 · 사고 · 병 · 이별 …) / 돈 · 집값 · 당첨 · 투자 약속 / 미신 강요(부적 · 굿) / 이사 강요.
 * 「명당 · 기운 · 귀인 · 복 · 터 · 길이 열려」 같은 좋은 운세 말은 막지 않는다.
 */
export const TOJEONG_RULES: Rule[] = [
  ...POLICY_RULES.filter((r) => r.why !== '운세 표현'),
  { why: '나쁜 운 · 겁주는 말', pattern: /흉|재앙|재난|삼재|액운|액땜|화를 입|손재|관재|구설|도둑|사고|질병|병이 |병치레|아프|다치|이별|이혼|죽|불운|나쁜 운|망하|파산|빚|조심하지 않으면|큰일/ },
  { why: '돈 · 집값 · 당첨 · 투자 약속', pattern: /부자|대박|재물|횡재|돈을 (벌|모으|버)|돈이 (들어|모이|쌓)|돈복|집값|시세|투자|값이 (오르|올라|뛰)|당첨|로또|분양권|큰돈|목돈/ },
  // 운세 말투로 기간을 짚는 것(「이삼 년 안에」 · 「두 해」)도 숫자로 본다 — 「이 해 · 이달 · 한 해」는 막지 않는다
  { why: '숫자 · 기간', pattern: /(^|[^가-힣])([일이삼사오육칠팔구십백]+ ?(년|개월)|(두|세|네|몇) ?(해|달))/ },
  { why: '미신 강요', pattern: /부적|굿을|굿판|액막이|비방을/ },
  { why: '이사 강요', pattern: /이사(해야|하세요|를 가야|를 하셔야)|반드시 이사|꼭 이사/ },
]
const compactOf = (text: string) => text.replace(/[\s·ㆍ.,\-_/]+/g, '')

/** 금지 표현이 있으면 이유, 없으면 null(미리 쓴 문장도 시험이 같은 검사로 본다) */
export function tojeongTextProblem(text: TojeongText): string | null {
  const all = `${text.fortune} ${text.advice}`
  if (!/[가-힣]/.test(all)) return '한국어로 써야 합니다.'
  for (const rule of TOJEONG_RULES) {
    const target = rule.adviceOnly ? text.advice : all
    const hay = rule.compact ? compactOf(target) : target
    const m = hay.match(rule.pattern)
    if (m) return `규칙 위반(${rule.why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  for (const [pattern, why] of FORBIDDEN) {
    const m = all.match(pattern)
    if (m) return `규칙 위반(${why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  return null
}

/** AI 응답 검사 — 어긋나면 이유를 던진다(generateParsed 가 이유를 붙여 다시 받는다) */
export function parseTojeongText(value: unknown): TojeongText {
  if (!value || typeof value !== 'object') throw new Error('응답 최상위가 JSON 객체가 아닙니다.')
  const v = value as Record<string, unknown>
  const clean = (x: unknown) => typeof x === 'string' ? x.normalize('NFC').replace(/["“”'`#*]/g, '').replace(/\s+/g, ' ').trim() : ''
  const text: TojeongText = { fortune: clean(v.fortune), advice: clean(v.advice) }
  if (text.fortune.length < 15 || text.fortune.length > TOJEONG_MAX.fortune) throw new Error(`fortune 은 공백 포함 15~${TOJEONG_MAX.fortune}자여야 합니다(지금 ${text.fortune.length}자). 더 짧게 쓰십시오.`)
  if (text.advice.length < 15 || text.advice.length > TOJEONG_MAX.advice) throw new Error(`advice 는 공백 포함 15~${TOJEONG_MAX.advice}자여야 합니다(지금 ${text.advice.length}자). 더 짧게 쓰십시오.`)
  const problem = tojeongTextProblem(text)
  if (problem) throw new Error(problem)
  return text
}

/** AI 지시문 — 손님 답은 목록의 이름으로만(자유 입력 없음) */
export function buildTojeongPrompt(a: TojeongAnswers): string {
  const z = ZODIACS[a.zodiac], site = SITES[a.site], verse = verseOf(a), lucky = luckyOf(a.zodiac)
  return [
    `당신은 주거복지 행사 체험 부스 「주거복지 AI 토정비결」의 풀이를 쓰는 사람입니다. 옛 토정비결처럼 넉넉하고 정겨운 말투로, ${TOJEONG_YEAR.year} ${TOJEONG_YEAR.ganji}(${TOJEONG_YEAR.hanja}) 한 해 「우리 집 운」을 좋은 말로 풀어 줍니다. 재미로 보는 풀이입니다.`,
    '',
    '# 손님이 고른 답',
    `- 띠: ${z.label}(${z.hanja}) — 올해 띠 풀이: ${z.line}`,
    `- 나이대: ${tojeongChoiceOf('age', a.age)?.label}`,
    `- 함께 사는 사람: ${tojeongChoiceOf('household', a.household)?.label}`,
    `- 주거 고민: ${tojeongChoiceOf('concern', a.concern)?.label}`,
    `- 살고 싶은 명당: ${site.label}(${site.meaning})`,
    `- 올해 우리 집 괘: ${verse.hanja}(${verse.reading}) — ${verse.meaning}`,
    `- 올해 집에 들이면 좋은 것: ${lucky.direction} · ${lucky.color} · ${lucky.item}`,
    '',
    '# 쓸 것',
    `- fortune: 올해 우리 집 운. 명당(${site.label})의 모습과 괘의 뜻을 엮어 한 해 집안 분위기를 그리는 한 문장. 공백 포함 30~${TOJEONG_MAX.fortune - 6}자(${TOJEONG_MAX.fortune}자를 넘으면 다시 받는다), 「~하겠어요 · ~해지겠어요」로 끝.`,
    `- advice: 손님 가족에게 건네는 새해 덕담 한 문장. 띠 풀이 · 함께 사는 사람 · 주거 고민을 살짝 엮어 따뜻하게(예: 보금자리 · 웃음 · 이웃 · 새 문 · 햇살). 정책 · 지원 · 상담 · 신청 이야기는 하지 않는다. fortune 과 같은 말을 되풀이하지 않는다. 공백 포함 25~${TOJEONG_MAX.advice - 6}자(${TOJEONG_MAX.advice}자를 넘으면 다시 받는다), 「~길 바라요 · ~기를 빌어요」로 끝.`,
    '',
    '# 규칙(정부 행사 — 꼭 지킨다)',
    '- 존댓말. 어르신도 바로 읽히게 쉬운 낱말로 짧게. 한자는 쓰지 않는다(카드에 괘가 따로 찍힌다).',
    '- 좋은 말만 쓴다: 흉 · 재앙 · 삼재 · 사고 · 병 · 이별 · 조심하지 않으면 같은 나쁜 운이나 겁주는 말 금지.',
    '- 돈 · 재물 · 부자 · 집값 · 시세 · 투자 · 당첨 · 로또 같은 말 금지(집 운은 편안함 · 따뜻함 · 이웃 · 새 기운으로 그린다). 이사를 하라고 시키지 않는다. 부적 · 굿 금지.',
    '- 주거복지 정책 · 지원 제도 · 기관 이야기를 하지 않는다(이 카드에는 정책이 없다). 정책 이름 · 기관 이름 · 「공공 임대 주택」 「주거 급여」 같은 말 금지.',
    '- 숫자를 쓰지 않는다(금리 · 한도 · 금액 · 소득 기준 · 나이 · 기간 · 몇 월 모두).',
    '- 무엇을 받게 된다고 단정하지 않는다: 「받을 수 있어요」「대상이에요」「선정돼요」 금지.',
    '- 최고 · 가장 좋은 · 든든한 · 알찬 같은 말은 쓰지 않는다. 정당 · 정치 · 정부 홍보 문구를 쓰지 않는다.',
    '- 사람의 성격 · 외모 · 타고난 팔자를 판정하지 않는다.',
    '',
    '# 출력 — JSON 하나만',
    '{"fortune": "…", "advice": "…"}',
  ].join('\n')
}
