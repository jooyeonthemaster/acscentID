// PALM! 손금 — 잰 손(palm-measure.ts · palm-scan.ts)을 손금 보는 이의 차례대로 푼다(「先看八卦，次察五行，指有長短」 · Benham): 손 바탕(네 원소 손 모양) → 손가락(엄지 · 검지와 약지 · 새끼) → 세 큰 손금 → 운명선 → 종합.
// 2026-12-08 사용자 지시: 「실제 손금 읽기를 할 때 학술적으로 참고하는 점들을 조사해 최대한 전문적으로 · 상세하게, 적어도 세 단계로」. 조사 reports/손금 분석 요소와 PALM 고도화.md.
//
// 원칙(관상 face-reading.ts 와 같다)
//   - 판정은 이 표가 한다(같은 손 → 같은 풀이). AI 는 쓰지 않는다.
//   - 이름 · 원문은 원전 그대로(CLASSIC 표 — 원문을 확인한 것만), 지금 말은 사람이 미리 쓴 해요체 세 문장 + 잘 맞는 일 · 새해 한마디(관상과 같은 결).
//   - 수명 · 질병 · 혼인 횟수 · 자녀 · 죽음 · 성별 풀이는 쓰지 않는다. 생명선 길이로 수명을 말하지 않는다(실측 연구로 뒷받침되지 않는다).
//   - 운명선이 없는 손은 흔하다 — 「없다」를 나쁘게만 말하지 않는다(아쉬운 점은 말한다).
//   - 좋은 말만 하지 않는다(2026-12-09 사용자 지시: 객관적으로) — 칸마다 아쉬운 점(minus) 한 줄, 원전 · 서양 책이 약하게 보는 손(weak)은 풀이에서도 약하다고 말한다.
// 계산만(DOM · 네트워크 없음) — 화면 · 서버 · 시험이 같이 쓴다.

import type { PalmMeasure, PalmValues } from './palm-measure'

export type LineKey = 'life' | 'head' | 'heart' | 'fate'

/** 손금 이름 — 지금 이름(한자) · 원전 三才紋 이름 · 해부학 이름.
 *  三才紋은 「論掌紋」(上畫應天 · 中畫應人 · 下畫應地)과 현대 대만 · 중국 해설을 따라 天紋=감정선 · 人紋=두뇌선 · 地紋=생명선.
 *  운명선은 원전에 고유 이름이 없다 — 세로로 곧게 오르는 줄을 「玉柱紋」 · 「豎理」라 부른다. */
export const LINE_NAMES: Record<LineKey, { hanja: string; ko: string; sancai: string; anatomy: string }> = {
  life: { hanja: '生命線', ko: '생명선', sancai: '地紋', anatomy: '엄지두덩 주름' },
  head: { hanja: '頭腦線', ko: '두뇌선', sancai: '人紋', anatomy: '근위 손바닥 가로 주름' },
  heart: { hanja: '感情線', ko: '감정선', sancai: '天紋', anatomy: '원위 손바닥 가로 주름' },
  fate: { hanja: '運命線', ko: '운명선', sancai: '玉柱紋', anatomy: '손바닥 세로 주름' },
}

export interface Classic { text: string; /** 쉬운 우리말 뜻 */ ko: string; src: string }
/** 원전 구절 — 『古今圖書集成』 藝術典 卷640(『神相全編』 十) 위키문헌 본에서 글자를 하나하나 맞춘 것만 넣는다
 *  (조사 reports/손금 분석 요소와 PALM 고도화.md · 2026-12-08). 수명 · 가족 · 죽음 · 성별을 말하는 구절은 넣지 않는다.
 *  해석이 갈리는 「二指長者，平生近貴」(二指가 검지인지 불분명)와 「智慧紋…」(두뇌선인지 불분명)은 아직 쓰지 않는다. */
export const CLASSIC = {
  'shape-air': { text: '指纎長者聰俊', ko: '손가락이 가늘고 길면 총명하다', src: '神相全編 · 論手' },
  'shape-water': { text: '纎長者性慈好施', ko: '손이 가늘고 길면 성품이 어질고 베풀기를 좋아한다', src: '神相全編 · 論手' },
  'shape-even': { text: '四指為賓，中指為主，賓主相濟為美', ko: '가운뎃손가락이 주인, 나머지가 손님이니 서로 어울리면 아름답다', src: '神相全編 · 相指掌' },
  'fingers-even': { text: '指尖相稱，指大相停', ko: '손가락 끝이 서로 어울리고 굵기가 고르면 좋다', src: '神相全編 · 十觀' },
  deep: { text: '紋細而深者吉', ko: '손금이 가늘고 깊으면 좋다', src: '神相全編 · 論掌紋' },
  'heart-clear': { text: '三才紋上得分明，時運平生可得平', ko: '세 큰 줄이 또렷하면 평생 운이 고르다', src: '神相全編 · 玉掌圖' },
  'head-straight': { text: '直聳而長不曲，性直而忠誠', ko: '곧고 길게 뻗어 굽지 않으면 성품이 곧고 미덥다', src: '神相全編 · 相掌善惡' },
  mind: { text: '掌平心亦平，紋正心亦正', ko: '손바닥이 고르면 마음도 고르고, 손금이 바르면 마음도 바르다', src: '神相全編 · 相心性' },
  'fate-clear': { text: '豎理直貫上指者，百謀皆遂', ko: '세로 줄이 손가락까지 곧게 오르면 꾀하는 일이 다 이루어진다', src: '神相全編 · 論掌紋' },
  'fate-rise': { text: '起自下而向上，作事有成無廢', ko: '아래에서 위로 오르는 줄이면 하는 일이 이루어지고 그치지 않는다', src: '神相全編 · 相掌善惡' },
  'three-clear': { text: '三紋瑩淨，無紋破者，福祿之相也', ko: '세 줄이 맑고 끊긴 데가 없으면 복을 누리는 손이다', src: '神相全編 · 論掌紋' },
  order: { text: '相掌之法，先看八卦，次察五行，指有長短', ko: '손을 볼 때는 먼저 손바닥의 자리를, 다음에 손의 모양과 손가락 길이를 본다', src: '神相全編 · 玉掌記' },
  face: { text: '須取於面相參之，庶得其真矣', ko: '얼굴과 함께 보아야 참에 가깝다', src: '神相全編 · 相三才' },
} satisfies Record<string, Classic>

export interface PalmVerdict {
  key: string
  /** 유형 이름(짧게) — 상도 이름표 · 풀이 쪽 제목 */
  type: string
  /** 잰 것을 말로 — 「어디가 어때서」(화면 칩) */
  why: string[]
  classic?: Classic
  /** 서양 수상학 — 누가 어떻게 보았나(카이로 Cheiro 『Palmistry for All』 · 벤험 Benham 『The Laws of Scientific Hand Reading』). 화면에는 한글로만(2026-12-08 사용자 지시: 영어 없앰) */
  western?: string
  /** 풀이 — 해요체 세 문장(생김새 → 그 자리가 뜻하는 것 → 그래서), 관상 face-reading.ts 와 같은 결(2026-12-08 사용자 지시: 관상과 통일감) */
  reading: string
  /** 잘 맞는 일 */
  plus: string
  /** 새해 한마디 — 카드 한 줄은 이 첫 문장 */
  tip: string
  /** 아쉬운 점 — 그 손 · 줄의 약한 면 */
  minus: string
  /** 약하게 보는 손(종합 「아쉬운 자리」를 고른다) */
  weak?: boolean
  /** 주인공 고르기 — 분포 끝에 가까울수록(0~1) */
  strength: number
}

/** 선이 「細而深」(가늘고 깊다)이라 볼 만큼 이어졌나 — 선 추적에서 진하게 이어진 몫 */
const CLEAR = 0.85

// ───────── 기준값 ─────────
// 손 사진 18장(실제 손 13 · 생성 사진 5, 2026-12-13)으로 잡은 어림 — 엄지 · 두뇌선 · 감정선 휨 · 생명선은 선 찾기를 고치며 다시 잡았다(나머지는 예전 5장) — 부스에서 손이 쌓이면 다시 잡는다(face-norms.ts 와 같은 방식).
// [아래 20%, 가운데, 위 20%]
export const PALM_NORMS: Partial<Record<keyof PalmValues, [number, number, number]>> = {
  palmRatio: [1.52, 1.58, 1.64],
  fingerRatio: [0.84, 0.89, 0.93],
  digitRatio: [0.93, 0.955, 0.985],
  thumbAngle: [14, 24, 36],
  pinkyReach: [0.8, 0.87, 0.94],
  spread: [3, 6, 10],
  headSlope: [20, 30, 38],
  headLen: [0.7, 0.88, 1.0],
  heartCurve: [0.05, 0.075, 0.1],
  lifeArc: [0.38, 0.48, 0.56],
}
/** 손 읽기 엔진을 못 띄울 때(인터넷이 끊긴 채 켜서 엔진 파일이 없음 등) — 사람 손에서 흔한 폭 안에서 섞어 고른 값.
 *  부스는 손금 풀이를 「못 읽었어요」로 두지 않고 이 값으로 풀이를 고른다(2026-12-30 사용자 「인터넷이 끊겨도 AI 없이 결과가 랜덤으로」). 실제로 잰 손에는 쓰지 않는다 */
export function randomPalmValues(rand: () => number = Math.random): PalmValues {
  const v: PalmValues = {}
  const between = (a: number, b: number) => a + rand() * (b - a)
  for (const [k, n] of Object.entries(PALM_NORMS) as [keyof PalmValues, [number, number, number]][]) {
    const w = n[2] - n[0]
    v[k] = between(n[0] - w * 0.5, n[2] + w * 0.5)
  }
  v.heartEnd = between(-1, 1)
  v.heartLen = between(0.7, 1.1)
  v.headCurve = between(0, 0.12)
  v.lifeReach = between(0.5, 1)
  v.indexMiddle = between(0.86, 0.96)
  v.thumbLen = between(0.6, 0.85)
  v.joined = rand() < 0.5 ? 0 : between(0.03, 0.12)
  for (const k of ['lifeClear', 'headClear', 'heartClear', 'fateClear'] as const) v[k] = between(0.15, 0.9)
  return v
}
type Bin = 'L' | 'M' | 'H'
export function binOf(id: keyof PalmValues, value: number | undefined): { bin: Bin; extreme: number } | null {
  const n = PALM_NORMS[id]
  if (value == null || !Number.isFinite(value) || !n) return null
  const [lo, mid, hi] = n
  const half = (hi - lo) / 2 || 1e-6
  const z = (value - mid) / half
  return { bin: value < lo ? 'L' : value > hi ? 'H' : 'M', extreme: Math.min(1, Math.abs(z) / 1.6) }
}
const fx = (n: number | undefined, d = 2) => (n == null ? '—' : n.toFixed(d))

// ───────── 一. 손 바탕 ─────────
// 손 모양은 서양 수상학의 네 원소형(손바닥이 네모인가 긴 네모인가 × 손가락이 긴가 짧은가)으로 나눈다.
// 원전에는 손 모양을 五行으로 나누는 규칙이 없다 — 五行은 행운의 색 · 물건을 고르는 데만 쓴다.

export type WuXing = '金' | '木' | '水' | '火' | '土'
export type Element = 'earth' | 'air' | 'fire' | 'water'
export const ELEMENT_KO: Record<Element, string> = { earth: '땅의 손', air: '바람의 손', fire: '불의 손', water: '물의 손' }

export interface HandShape {
  /** 풀이 열쇠 — shape-earth · shape-air · shape-fire · shape-water · shape-even */
  key: string
  wx: WuXing
  /** 원소 한 글자(地 · 風 · 火 · 水) */
  hanja: string
  ko: string
  element: Element
  why: string[]
  classic?: Classic
  western: string
  reading: string
  plus: string
  tip: string
  minus: string
}

const SHAPES: Record<Element, { wx: WuXing; hanja: string; western: string; reading: string; plus: string; tip: string; minus: string; classic?: Classic }> = {
  earth: { wx: '土', hanja: '地', western: '서양 손금에서는 네모난 손바닥에 짧은 손가락을 「땅의 손」이라 해요. 손으로 직접 해내는 실속형이에요.',
    reading: '손바닥이 네모나고 손가락이 짧은 편이에요. 손 모양은 타고난 바탕을 보는데, 이런 손은 몸으로 부딪치며 배우는 실속형이라고 봐요. 그래서 오래 고민하기보다 직접 해 보면서 답을 찾아요.',
    plus: '요리 · 만들기 · 현장 일처럼 손으로 결과를 내는 일', tip: '계획만 세우지 말고 작은 것 하나라도 직접 만들어 보세요.', minus: '생각보다 손이 먼저 가서, 계획 없이 덤볐다가 다시 하는 일이 생겨요.' },
  air: { wx: '金', hanja: '風', classic: CLASSIC['shape-air'], western: '서양 손금에서는 네모난 손바닥에 긴 손가락을 「바람의 손」이라 해요. 생각을 말과 글로 잘 옮기는 손이에요.',
    reading: '손바닥은 네모나고 손가락은 긴 편이에요. 손 모양은 타고난 바탕을 보는데, 이런 손은 생각을 정리하는 힘이 좋다고 봐요. 그래서 머릿속 생각을 말이나 글로 잘 풀어내요.',
    plus: '기획 · 글쓰기 · 강의처럼 생각을 말과 글로 옮기는 일', tip: '새해에는 글을 쓰거나 발표할 기회를 놓치지 마세요.', minus: '머리로 따지는 것이 많아 실행이 늦고, 말이 앞선다는 소리를 들을 수 있어요.' },
  fire: { wx: '火', hanja: '火', western: '서양 손금에서는 긴 손바닥에 짧은 손가락을 「불의 손」이라 해요. 먼저 움직여 일을 여는 손이에요.',
    reading: '손바닥은 길고 손가락은 짧은 편이에요. 손 모양은 타고난 바탕을 보는데, 이런 손은 생각보다 몸이 먼저 움직이는 행동파라고 봐요. 그래서 남들이 망설일 때 먼저 일을 시작해요.',
    plus: '영업 · 창업 · 행사처럼 먼저 움직여야 하는 일', tip: '망설이던 일이 있다면 새해 첫 달에 시작해 보세요.', minus: '시작은 빠르지만 쉽게 싫증 내고, 끝맺음이 약한 편이에요.' },
  water: { wx: '木', hanja: '水', classic: CLASSIC['shape-water'], western: '서양 손금에서는 긴 손바닥에 긴 손가락을 「물의 손」이라 해요. 결을 섬세하게 읽는 손이에요.',
    reading: '손바닥도 길고 손가락도 긴 편이에요. 손 모양은 타고난 바탕을 보는데, 이런 손은 마음이 섬세하고 감각이 예민하다고 봐요. 그래서 남의 기분을 잘 알아차리고 세심하게 챙겨요.',
    plus: '상담 · 디자인 · 돌봄처럼 섬세한 손길이 필요한 일', tip: '남을 챙기는 만큼 내 마음도 챙기세요. 꼼꼼함이 새해에 인정받아요.', minus: '예민해서 남의 말에 쉽게 상처받고, 혼자 걱정을 키우기 쉬워요.' },
}

export function shapeOf(v: PalmValues): HandShape {
  const palm = binOf('palmRatio', v.palmRatio), fing = binOf('fingerRatio', v.fingerRatio)
  const oblong = (v.palmRatio ?? 1.58) >= (PALM_NORMS.palmRatio![1])
  const long = (v.fingerRatio ?? 0.89) >= (PALM_NORMS.fingerRatio![1])
  const element: Element = oblong ? (long ? 'water' : 'fire') : long ? 'air' : 'earth'
  const s = SHAPES[element]
  const why = [`손바닥 세로가 가로의 ${fx(v.palmRatio)}배 · ${oblong ? '긴 편' : '네모난 편'}`, `가운뎃손가락이 손바닥 길이의 ${fx(v.fingerRatio)}배 · ${long ? '긴 편' : '짧은 편'}`]
  // 손바닥 · 손가락 모두 가운데 — 두 기운을 고루 가진 손(「賓主相濟為美」)
  if (palm?.bin === 'M' && fing?.bin === 'M' && palm.extreme + fing.extreme < 0.5) {
    return { key: 'shape-even', wx: '水', hanja: '和', ko: '고루 어울린 손', element, why, classic: CLASSIC['shape-even'], western: '서양 손금의 네 가지 손 가운데 두 가지를 고루 가진 손으로 봐요.',
      reading: '손바닥과 손가락 길이가 고르게 어울려요. 손 모양은 타고난 바탕을 보는데, 이런 손은 생각과 행동이 한쪽으로 치우치지 않는다고 봐요. 그래서 성격이 다른 사람들 사이를 잘 이어 줘요.',
      plus: '조율 · 운영 · 관리처럼 여러 사람을 잇는 일', tip: '새해에는 서로 다른 두 사람을 이어 줄 일이 생겨요. 먼저 나서 보세요.', minus: '어느 쪽에도 치우치지 않는 만큼, 이것이 내 무기라고 할 만한 것이 흐려지기 쉬워요.' }
  }
  return { key: `shape-${element}`, wx: s.wx, hanja: s.hanja, ko: ELEMENT_KO[element], element, why, classic: s.classic, western: s.western, reading: s.reading, plus: s.plus, tip: s.tip, minus: s.minus }
}

// ───────── 二. 손가락 ─────────

function thumbOf(v: PalmValues): PalmVerdict {
  const b = binOf('thumbAngle', v.thumbAngle)
  const why = [`엄지와 검지 사이 ${v.thumbAngle != null ? Math.round(v.thumbAngle) : '—'}° 벌어짐`, `엄지 길이가 검지의 ${fx(v.thumbLen)}배`]
  if (b?.bin === 'H') return { key: 'thumb-wide', type: '활짝 열린 엄지', why, western: '카이로는 엄지가 넓게 벌어진 손을 「뜻이 홀로 서고 두려움이 없다」고 보았어요.',
    reading: '엄지가 검지에서 활짝 벌어져 있어요. 엄지는 뜻을 세우는 힘을 보는 자리인데, 넓게 벌어진 엄지는 홀로 서는 힘이 강하다고 봐요. 그래서 남의 눈치보다 내 생각대로 밀고 나가요.',
    plus: '내 이름을 걸고 하는 일 — 자기 사업 · 프리랜서', tip: '처음 만나는 사람에게 먼저 다가가 보세요. 새 길이 열려요.', minus: '내 뜻이 강한 만큼 고집이 세고, 남의 조언을 잘 듣지 않기 쉬워요.', strength: b.extreme }
  if (b?.bin === 'L') return { key: 'thumb-close', type: '곁에 붙은 엄지', why, western: '벤험은 엄지를 곁에 붙인 손을 「실용적이고 알뜰하며 신중하다」고 보았어요.',
    reading: '엄지가 손 옆에 붙어 있어요. 엄지는 뜻을 세우는 힘을 보는 자리인데, 붙은 엄지는 신중하지만 스스로 밀고 나가는 힘은 약하다고 봐요. 그래서 쉽게 결정하지 않고 돈과 물건을 아껴 쓰지만, 나설 때를 자주 놓쳐요.',
    plus: '회계 · 관리 · 살림처럼 꼼꼼히 지키는 일', tip: '급하게 쓰지 말고 모아 두세요. 새해 끝에 든든해요.', minus: '조심성이 지나쳐 기회를 놓치고, 인색하다는 말을 듣기 쉬워요.', weak: true, strength: b.extreme }
  return { key: 'thumb-mid', type: '고르게 벌어진 엄지', why, western: '카이로는 엄지가 길고 알맞게 벌어질수록 뜻이 행동을 이끈다고 보았어요.',
    reading: '엄지가 너무 붙지도 너무 벌어지지도 않았어요. 엄지는 뜻을 세우는 힘을 보는 자리인데, 알맞게 벌어진 엄지는 고집과 양보가 고르다고 봐요. 그래서 남의 말도 듣고 내 뜻도 분명히 말해요.',
    plus: '회의 · 협상처럼 여러 의견을 모으는 일', tip: '새해 모임에서는 의견을 모으는 역할을 맡아 보세요.', minus: '양쪽을 다 들으려다 결정이 늦어질 때가 있어요.', strength: b?.extreme ?? 0 }
}

function indexRingOf(v: PalmValues): PalmVerdict {
  const b = binOf('digitRatio', v.digitRatio)
  const why = [`검지 길이가 약지의 ${fx(v.digitRatio)}배`, `검지 길이가 가운뎃손가락의 ${fx(v.indexMiddle)}배`]
  // 검지 · 약지 비교만 말한다 — 성별 · 호르몬 이야기는 하지 않는다
  if (b?.bin === 'H') return { key: 'index-long', type: '검지가 긴 손', why, western: '카이로는 검지가 긴 손을 「앞에 서서 이끌기를 좋아한다」고 보았어요.',
    reading: '검지가 약지보다 길어요. 검지는 이끄는 힘, 약지는 드러내는 힘을 보는데, 검지가 길면 앞에 서는 힘이 크다고 봐요. 그래서 사람들을 모으고 이끄는 자리가 잘 맞아요.',
    plus: '팀장 · 반장 · 모임 대표처럼 앞에 서는 일', tip: '누가 대표를 맡아 달라고 하면 새해에는 받아들이세요.', minus: '앞에 서려는 마음이 강해, 독선적이라는 말을 듣기 쉬워요.', strength: b.extreme }
  if (b?.bin === 'L') return { key: 'ring-long', type: '약지가 긴 손', why, western: '벤험은 약지가 긴 손을 「예술이나 사업 감각이 앞선다」고 보았어요.',
    reading: '약지가 검지보다 길어요. 검지는 이끄는 힘, 약지는 드러내는 힘을 보는데, 약지가 길면 감각과 표현력이 앞선다고 봐요. 그래서 예쁜 것을 알아보는 눈과 사람을 끄는 재주가 있어요.',
    plus: '디자인 · 공연 · 장사처럼 솜씨를 보여 주는 일', tip: '새해에는 내 솜씨를 남에게 보여 줄 자리를 만들어 보세요.', minus: '감각을 따르다 보니 충동적으로 쓰거나 모험을 하기 쉬워요.', strength: b.extreme }
  return { key: 'index-even', type: '검지 · 약지가 고른 손', why, classic: CLASSIC['fingers-even'], western: '카이로는 검지와 약지가 같은 손을 「고르게 균형 잡힌 마음」이라 했어요.',
    reading: '검지와 약지 길이가 비슷해요. 검지는 이끄는 힘, 약지는 드러내는 힘을 보는데, 둘이 같으면 두 힘이 고르다고 봐요. 그래서 앞에서 이끌 때와 뒤에서 도울 때를 잘 가려요.',
    plus: '진행 · 기획 · 운영처럼 여러 역할을 오가는 일', tip: '새해에는 이곳저곳에서 찾는 사람이 많아요. 두루 도와 보세요.', minus: '두루 잘하는 만큼 한 분야에서 확 튀는 힘은 약한 편이에요.', strength: b?.extreme ?? 0 }
}

function littleOf(v: PalmValues): PalmVerdict {
  const b = binOf('pinkyReach', v.pinkyReach)
  const why = [`새끼 끝이 약지 끝마디 금 높이의 ${v.pinkyReach != null ? Math.round(v.pinkyReach * 100) : '—'}%까지 옴`]
  if (b?.bin === 'H') return { key: 'little-long', type: '긴 새끼손가락', why, western: '카이로는 새끼 끝이 약지 끝마디 금을 넘으면 「말하는 힘」이 있다고 보았어요.',
    reading: '새끼손가락이 길어 약지 끝마디 금을 넘봐요. 새끼손가락은 말하는 힘을 보는 자리인데, 긴 새끼는 말솜씨가 좋다고 봐요. 그래서 조리 있게 말해 남을 잘 설득해요.',
    plus: '영업 · 상담 · 강의처럼 말로 하는 일', tip: '흥정하거나 부탁할 일은 미루지 말고 새해에 꺼내 보세요.', minus: '말솜씨가 좋은 만큼, 말로 넘기려 한다는 오해를 사기 쉬워요.', strength: b.extreme }
  if (b?.bin === 'L') return { key: 'little-short', type: '아담한 새끼손가락', why, western: '새끼 끝이 약지 끝마디 금에 못 미치면 말보다 행동이 앞선다고 봐요.',
    reading: '새끼손가락이 짧은 편이에요. 새끼손가락은 말하는 힘을 보는 자리인데, 짧은 새끼는 말로 풀어내는 힘이 약하다고 봐요. 그래서 말을 아끼는 대신 행동으로 믿음을 주지만, 할 말을 못 해 손해를 볼 때가 있어요.',
    plus: '현장 · 기술 · 실무처럼 결과로 보여 주는 일', tip: '작은 약속이라도 꼭 지키세요. 새해에 큰 믿음으로 돌아와요.', minus: '말주변이 약해 내 몫을 제대로 주장하지 못하고 손해를 보기 쉬워요.', weak: true, strength: b.extreme }
  return { key: 'little-mid', type: '고른 새끼손가락', why, western: '새끼 끝이 약지 끝마디 금 언저리면 할 말과 아낄 말을 가린다고 봐요.',
    reading: '새끼손가락 길이가 알맞아요. 새끼손가락은 말하는 힘을 보는 자리인데, 알맞은 새끼는 할 말과 아낄 말을 잘 가린다고 봐요. 그래서 말 한마디로 분위기를 부드럽게 만들어요.',
    plus: '중재 · 고객 응대처럼 말을 가려 써야 하는 일', tip: '다툼이 생긴 자리가 있으면 새해에는 내가 말로 풀어 보세요.', minus: '할 말을 가리다 보니, 꼭 해야 할 쓴소리를 미루기도 해요.', strength: b?.extreme ?? 0 }
}

// ───────── 三. 세 큰 손금 · 운명선 ─────────
// 선의 결은 원전 「論掌紋」의 「紋細而深者吉」(가늘고 깊으면 좋다)을 「선이 진하게 이어진 몫」으로 잰다.
// 휨은 「直 · 屈曲」으로만 쓴다(휨 자체로 유형을 나누는 규칙은 원전에도 서양 책에도 분명하지 않다).

const clearWhy = (c: number | undefined) => `또렷하게 이어진 곳 ${c == null ? '—' : Math.round(c * 100)}%`
const deep = (c: number | undefined) => (c ?? 0) >= CLEAR

function heartOf(v: PalmValues): PalmVerdict {
  const end = v.heartEnd ?? -0.5
  const curved = (v.heartCurve ?? 0) >= PALM_NORMS.heartCurve![1]
  const where = end <= -0.75 ? '검지 아래' : end <= -0.3 ? '검지 · 중지 사이' : '중지 아래'
  // 서양 책은 이 점을 감정선의 「시작」이라 부른다 — 화면에서는 「검지 쪽 끝」으로만 말한다
  const why = [`선 끝이 ${where}까지 감`, curved ? '위로 둥글게 휨' : '곧게 뻗음', clearWhy(v.heartClear)]
  const shape = curved ? '둥근' : '곧은'
  const strength = Math.min(1, Math.abs(end + 0.5) * 1.2 + (binOf('heartCurve', v.heartCurve)?.extreme ?? 0) * 0.4)
  const classic = deep(v.heartClear) ? CLASSIC['heart-clear'] : undefined
  if (end <= -0.75) return { key: 'heart-jupiter', type: `검지로 뻗은 ${shape} 감정선`, why, classic, strength,
    western: '카이로는 감정선이 검지 아래까지 가면 「정에 한결같고 믿음직하다」고 보았어요.',
    reading: '감정선이 검지 아래까지 길게 뻗었어요. 감정선은 마음을 쓰는 결을 보는 자리인데, 검지까지 가는 선은 정이 한결같다고 봐요. 그래서 한번 좋아한 사람을 오래 아끼고 의리를 지켜요.',
    plus: '단골 장사 · 상담 · 교육처럼 오래 믿음을 쌓는 일', tip: '오래 알던 사람에게 먼저 연락해 보세요. 새해에 더 가까워져요.', minus: '정을 한번 주면 끊지 못해, 맞지 않는 관계에도 오래 매이기 쉬워요.' }
  if (end <= -0.3) return { key: 'heart-between', type: `검지 · 중지 사이로 드는 ${shape} 감정선`, why, classic, strength,
    western: '카이로는 감정선이 검지와 중지 사이로 들면 「차분하지만 아주 깊은 성품」이라 했어요.',
    reading: '감정선이 검지와 중지 사이에서 끝나요. 감정선은 마음을 쓰는 결을 보는 자리인데, 이 자리에서 끝나는 선은 차분하지만 속정이 깊다고 봐요. 그래서 겉으로 드러내지 않아도 주변 사람을 깊이 챙겨요.',
    plus: '돌봄 · 교육 · 인사처럼 곁에서 오래 돕는 일', tip: '고마운 마음은 새해에 꼭 말로 꺼내 보세요. 사이가 더 단단해져요.', minus: '속정을 드러내지 않아, 무심하다는 오해를 사기 쉬워요.' }
  return { key: 'heart-saturn', type: `중지 아래서 맺는 ${shape} 감정선`, why, classic, strength,
    western: '요즘 해설에서는 감정을 앞세우지 않고 실속 있게 다스리는 마음으로 봐요.',
    reading: '감정선이 중지 아래에서 끝나요. 감정선은 마음을 쓰는 결을 보는 자리인데, 이 자리에서 끝나는 선은 감정을 차분히 다스린다고 봐요. 그래서 흔들리는 일이 생겨도 침착하게 따져 봐요.',
    plus: '관리 · 분석 · 위기 대응처럼 침착함이 필요한 일', tip: '바쁠수록 쉬는 시간을 먼저 정해 두세요. 그 침착함이 오래가요.', minus: '감정을 누르다 보니 차갑다는 말을 듣고, 속마음을 털어놓을 곳이 적어요.' }
}

function headOf(v: PalmValues): PalmVerdict {
  const slope = binOf('headSlope', v.headSlope), len = binOf('headLen', v.headLen)
  const joined = (v.joined ?? 0) >= 0.06
  const why = [
    `손목 쪽으로 ${v.headSlope != null ? Math.round(v.headSlope) : '—'}° 기욺`,
    joined ? '생명선과 붙어서 시작' : '생명선과 떨어져서 시작',
    `길이가 손바닥 너비의 ${v.headLen != null ? Math.round(Math.min(1.3, v.headLen) * 100) : '—'}%`,
    clearWhy(v.headClear),
  ]
  // 생명선과 붙어 시작: Cheiro 「inclines towards the side of caution」 · 떨어져 시작: 「independence of thought, quickness of judgment」 — 풀이 끝 문장(tail)에 담는다
  const tail = joined ? ' 생명선과 붙어서 시작하니 충분히 살핀 뒤에 움직이는 편이에요.' : ' 생명선과 떨어져서 시작하니 결정을 빨리 내리는 편이에요.'
  const strength = Math.max(slope?.extreme ?? 0, len?.extreme ?? 0)
  if (slope?.bin === 'H') return { key: 'head-moon', type: '손목 쪽으로 흐르는 두뇌선', why, classic: CLASSIC.mind, strength,
    western: '카이로는 손목 쪽으로 기운 두뇌선을 「상상하는 머리」로 보았어요.',
    reading: `두뇌선이 손목 쪽으로 비스듬히 내려가요. 두뇌선은 생각하는 결을 보는 자리인데, 손목 쪽으로 기운 선은 상상력이 풍부하다고 봐요. 그래서 머릿속에 그림을 그리듯 새 생각을 잘 떠올려요.${tail}`,
    plus: '기획 · 디자인 · 글처럼 새 생각을 내는 일', tip: '떠오른 생각은 바로 메모해 두세요. 새해에 쓸 데가 생겨요.', minus: '생각이 꿈쪽으로 흘러 현실 계획이 약하고, 걱정도 상상만큼 커지기 쉬워요.' }
  if (slope?.bin === 'L') return { key: 'head-straight', type: '곧게 가로지르는 두뇌선', why, classic: CLASSIC['head-straight'], strength,
    western: '카이로는 곧게 가로지르는 두뇌선을 「실용적인 머리」로 보았어요.',
    reading: `두뇌선이 손바닥을 곧게 가로질러요. 두뇌선은 생각하는 결을 보는 자리인데, 곧은 선은 현실적이고 셈이 빠르다고 봐요. 그래서 숫자와 사실을 보고 똑 부러지게 판단해요.${tail}`,
    plus: '재무 · 분석 · 관리처럼 정확함이 필요한 일', tip: '새해 돈 계획은 직접 세워 보세요. 실력이 드러나요.', minus: '현실만 따지다 보니 융통성이 없다는 말을 듣고, 새로운 방식을 받아들이기 어려워요.' }
  return { key: 'head-gentle', type: len?.bin === 'H' ? '길게 완만한 두뇌선' : '완만히 내려가는 두뇌선', why, classic: CLASSIC.mind, strength,
    western: '카이로의 기준으로는 실용적인 머리와 상상하는 머리의 사이예요.',
    reading: `두뇌선이 완만하게 내려가요. 두뇌선은 생각하는 결을 보는 자리인데, 완만한 선은 따지는 힘과 상상하는 힘을 둘 다 가졌다고 봐요. 그래서 꼼꼼하면서도 새로운 방법을 잘 찾아내요.${tail}`,
    plus: '연구 · 기획 · 교육처럼 생각을 넓히는 일', tip: '새해에는 공부나 새 기술을 하나 시작해 보세요.', minus: '이것저것 다 살피다가 결정이 늦어질 때가 있어요.' }
}

function lifeOf(v: PalmValues): PalmVerdict {
  const arc = binOf('lifeArc', v.lifeArc)
  const why = [`손바닥 안쪽으로 휜 폭이 손바닥 너비의 ${v.lifeArc != null ? Math.round(v.lifeArc * 100) : '—'}%`, clearWhy(v.lifeClear)]
  const strength = arc?.extreme ?? 0
  const classic = deep(v.lifeClear) ? CLASSIC.deep : undefined
  // 생명선은 기운을 쓰는 결로만 읽는다 — 길이 · 끊김으로 수명 · 건강을 말하지 않는다(길이와 수명은 관계없다는 연구가 많다)
  if (arc?.bin === 'H') return { key: 'life-wide', type: '손바닥 가운데로 크게 휜 생명선', why, classic, strength,
    western: '벤험은 생명선이 넓게 돌면 「따뜻하고 너그러우며 남의 마음을 잘 안다」고 보았어요.',
    reading: '생명선이 손바닥 가운데 쪽으로 크게 휘었어요. 생명선은 기운을 쓰는 결을 보는 자리인데, 크게 휜 선은 활발하고 정이 많다고 봐요. 그래서 사람을 만나고 밖에서 움직일 때 힘이 나요.',
    plus: '영업 · 행사 · 여행처럼 사람을 많이 만나는 일', tip: '새 모임이나 여행에 나가 보세요. 새해 기회가 거기서 와요.', minus: '밖으로 힘을 많이 쓰는 만큼, 쉬지 않으면 한꺼번에 지쳐요.' }
  if (arc?.bin === 'L') return { key: 'life-close', type: '엄지 곁을 도는 생명선', why, classic, strength,
    western: '엄지 쪽으로 가깝게 도는 선은 힘을 모아 꼭 필요한 데 쓰는 결로 봐요.',
    reading: '생명선이 엄지 가까이 좁게 돌아 내려가요. 생명선은 기운을 쓰는 결을 보는 자리인데, 엄지 곁을 좁게 도는 선은 쓸 수 있는 기운이 넉넉하지 않다고 봐요. 그래서 한꺼번에 쏟기보다 꼭 필요한 때에 힘을 내는 편이에요.',
    plus: '연구 · 기술 · 공부처럼 오래 집중하는 일', tip: '쉬는 날을 먼저 챙기세요. 그래야 새해 끝까지 힘을 내요.', minus: '기운을 아끼는 결이라 쉽게 지치고, 낯선 자리에 나서기를 꺼리기 쉬워요.', weak: true }
  return { key: 'life-even', type: '고르게 휜 생명선', why, classic, strength,
    western: '알맞게 휘는 선은 밖으로 쓰는 힘과 안으로 모으는 힘이 고른 결로 봐요.',
    reading: '생명선이 알맞게 휘어 엄지 아래를 감싸요. 생명선은 기운을 쓰는 결을 보는 자리인데, 알맞게 휜 선은 쓰는 힘과 모으는 힘이 고르다고 봐요. 그래서 일할 때와 쉴 때의 균형을 잘 잡아요.',
    plus: '운동 · 공부 · 살림처럼 꾸준함이 쌓이는 일', tip: '새해에는 매일 하는 작은 습관 하나를 정해 보세요.', minus: '무리하지 않는 만큼, 크게 치고 나가야 할 때 한 박자 늦을 수 있어요.' }
}

function fateOf(v: PalmValues, present: boolean): PalmVerdict {
  const c = v.fateClear ?? 0
  const why = [present ? '가운뎃손가락 쪽으로 오르는 세로 줄이 보임' : '세로 줄이 옅음', clearWhy(c)]
  // 운명선이 없는 손은 흔하다 — 나쁘게 말하지 않는다(Benham 을 따른다. Cheiro 의 「colourless lives」는 쓰지 않는다)
  if (present && c >= 0.7) return { key: 'fate-clear', type: '곧게 오르는 운명선', why, classic: CLASSIC['fate-clear'], strength: Math.min(1, (c - 0.5) * 2),
    western: '카이로는 손목에서 중지로 곧게 오르는 운명선을 꾸준히 이루는 길로 보았어요.',
    reading: '손목에서 가운뎃손가락 쪽으로 세로 줄이 곧게 올라요. 운명선은 한 길을 가는 힘을 보는 자리인데, 곧게 오르는 선은 목표를 꾸준히 밀고 간다고 봐요. 그래서 한번 정한 일을 끝까지 해내요.',
    plus: '자격증 · 전문 기술처럼 오래 걸려도 끝을 보는 일', tip: '새해 첫날 세운 계획을 적어 두세요. 끝까지 이어져요.', minus: '한 길만 고집하다 길을 바꿔야 할 때를 놓치기 쉬워요.' }
  if (present) return { key: 'fate-mid', type: '아래서 위로 이어지는 운명선', why, classic: CLASSIC['fate-rise'], strength: 0.2,
    western: '벤험은 운명선이 살면서 새로 생기고 바뀌는 선이라 했어요.',
    reading: '세로 줄이 이어졌다 끊겼다 하며 위로 올라요. 운명선은 한 길을 가는 힘을 보는 자리인데, 이런 선은 길을 바꿔 가며 스스로 다진다고 봐요. 그래서 상황이 바뀌어도 금세 새 길을 찾아요.',
    plus: '새 사업 · 새 분야처럼 변화가 많은 일', tip: '새해에 새로 시작하는 일은 좋은 쪽으로 풀려요. 망설이지 마세요.', minus: '길을 자주 바꾸는 만큼 한곳에 쌓이는 것이 적을 수 있어요.' }
  return { key: 'fate-free', type: '운명선이 옅은 손', why, strength: 0.15,
    western: '벤험은 운명선이 옅은 손이 성공한 이들에게도 흔하다며 「온전히 제 힘으로 서는 사람」으로 보았어요.',
    reading: '세로 줄이 옅은 편이에요. 운명선은 한 길을 가는 힘을 보는 자리인데, 이 선이 옅은 손은 스스로 길을 만드는 사람에게 흔하다고 봐요. 그래서 남이 정해 준 틀보다 내 방식대로 할 때 잘돼요.',
    plus: '창업 · 창작 · 프리랜서처럼 내 방식으로 꾸리는 일', tip: '해 보고 싶던 일을 새해에는 먼저 시작해 보세요.', minus: '정해진 틀이 없어, 방향을 못 잡고 헤매는 시기가 생기기 쉬워요.', weak: true }
}

// ───────── 종합 ─────────

export interface PalmReport {
  measured: number
  hand: 'left' | 'right' | null
  shape: HandShape
  fingers: { thumb: PalmVerdict; indexRing: PalmVerdict; little: PalmVerdict }
  lines: Record<LineKey, PalmVerdict>
  /** 주인공 — 가장 뚜렷한 손금 */
  hero: PalmVerdict & { line: LineKey; title: string }
  /** 아쉬운 자리 — 약하게 보는 칸(weak)이 있으면 그것, 없으면 주인공 아닌 줄 가운데 가장 흐린 것 */
  weak: { part: string; name: string; minus: string }
  lucky: { color: string; item: string }
  /** 맺음 — 세 큰 줄이 모두 진하면 「三紋瑩淨」 */
  closing: string
  closingClassic: Classic
}

const HERO_TITLE: Record<LineKey, string> = {
  heart: '天紋 감정선이 빼어난 손', head: '人紋 두뇌선이 빼어난 손', life: '地紋 생명선이 힘찬 손', fate: '玉柱紋 운명선이 곧은 손',
}
const KEYWORD: Record<string, string> = {
  'heart-jupiter': '아낌없는 마음', 'heart-between': '따뜻한 분별', 'heart-saturn': '단정한 마음',
  'head-moon': '그림 같은 생각', 'head-straight': '밝은 셈', 'head-gentle': '고른 생각',
  'life-wide': '넘치는 기운', 'life-close': '아끼는 기운', 'life-even': '고른 기운',
  'fate-clear': '곧은 이정표', 'fate-mid': '제 손으로 다진 길', 'fate-free': '스스로 낸 길',
  'shape-earth': '손에 잡히는 실속', 'shape-air': '말과 글로 모으는 힘', 'shape-fire': '먼저 여는 길', 'shape-water': '섬세한 헤아림', 'shape-even': '고루 어울린 기운',
}
const LUCKY: Record<WuXing, { color: string; item: string }> = {
  金: { color: '흰색', item: '은빛 반지' }, 木: { color: '초록', item: '작은 화분' }, 水: { color: '남색', item: '유리컵' }, 火: { color: '다홍', item: '향초' }, 土: { color: '황토색', item: '도자기 잔' },
}

export function palmReportOf(measure: Pick<PalmMeasure, 'values' | 'hand' | 'count'>, fatePresent: boolean): PalmReport {
  const v = measure.values
  const lines: Record<LineKey, PalmVerdict> = { life: lifeOf(v), head: headOf(v), heart: heartOf(v), fate: fateOf(v, fatePresent) }
  // 주인공 — 가장 뚜렷한 손금(같으면 감정선 · 두뇌선 · 생명선 · 운명선 차례)
  const order: LineKey[] = ['heart', 'head', 'life', 'fate']
  const heroId = order.reduce((best, id) => (lines[id].strength > lines[best].strength + 1e-9 ? id : best), order[0])
  const shape = shapeOf(v)
  const fingers = { thumb: thumbOf(v), indexRing: indexRingOf(v), little: littleOf(v) }
  const parts: [string, PalmVerdict][] = [['엄지', fingers.thumb], ['새끼손가락', fingers.little], ['생명선', lines.life], ['운명선', lines.fate], ['두뇌선', lines.head], ['감정선', lines.heart], ['검지 · 약지', fingers.indexRing]]
  const flagged = parts.find(([, x]) => x.weak)
  const [wPart, wv] = flagged ?? parts.filter(([, x]) => x !== lines[heroId]).reduce((a, b) => (b[1].strength < a[1].strength ? b : a))
  return {
    measured: measure.count,
    hand: measure.hand,
    shape,
    fingers,
    lines,
    weak: { part: wPart, name: wv.type, minus: wv.minus },
    hero: { ...lines[heroId], line: heroId, title: HERO_TITLE[heroId] },
    lucky: LUCKY[shape.wx],
    ...(deep(v.lifeClear) && deep(v.headClear) && deep(v.heartClear)
      ? { closing: '세 큰 줄이 맑고 끊긴 데가 없어요. 새해에 자주 쥐는 것이 내 손금이 돼요.', closingClassic: CLASSIC['three-clear'] }
      : { closing: '손금은 쥐는 대로 깊어져요. 새해에 자주 쥐는 것이 내 손금이 돼요.', closingClassic: CLASSIC.order }),
  }
}

/** 한 낱말 풀이(종합 쪽 · 카드 제목) */
export function keywordOf(key: string): string { return KEYWORD[key] ?? '' }

export function palmStoryOf(r: PalmReport) {
  const h = r.hero
  return {
    keyword: (KEYWORD[h.key] ?? h.type).slice(0, 10),
    title: h.title.slice(0, 22),
    lines: [
      clip(h.tip),
      clip(r.shape.tip),
      clip(r.lines[h.line === 'head' ? 'heart' : 'head'].tip),
    ] as [string, string, string],
    lucky: r.lucky,
    wish: '좋은 것만 꼭 쥐는 새해 되세요',
  }
}
/** 카드 한 줄(48자) — 새해 한마디의 첫 문장. 넘치면 자른다(시험으로 넘치는 문장이 없음을 확인) */
function clip(s: string): string {
  const first = s.split(/(?<=[.])\s+/)[0]
  const t = first.endsWith('.') ? first : `${first}.`
  return t.length <= 48 ? t : `${t.slice(0, 47)}…`
}

/** 서버 — 기기가 보낸 값 검사(숫자만, 범위 밖은 버린다) */
export function readPalmMeasure(raw: unknown): { values: PalmValues; hand: 'left' | 'right' | null; count: number; fate: boolean } | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const src = r.values && typeof r.values === 'object' ? (r.values as Record<string, unknown>) : null
  if (!src) return null
  const values: PalmValues = {}
  for (const [k, val] of Object.entries(src)) if (typeof val === 'number' && Number.isFinite(val) && Math.abs(val) < 1000) (values as Record<string, number>)[k] = val
  if (Object.keys(values).length < 4) return null
  return { values, hand: r.hand === 'left' || r.hand === 'right' ? r.hand : null, count: typeof r.count === 'number' ? Math.min(99, Math.max(0, Math.round(r.count))) : 0, fate: r.fate === true }
}
