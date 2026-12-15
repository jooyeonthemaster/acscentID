// FACE! 관상 — 잰 비율(face-measure.ts)을 관상가의 순서대로 푼다: 얼굴 바탕(十字面 · 五行) → 三停 → 五官 → 고른 宮 → 流年 → 神.
// 2026-12-08 사용자 지시: 「실제 관상을 볼 때 쓰는 법칙들을 적용해서 정말 그럴듯하게」. 조사 reports/관상 분석 요소와 FACE 고도화.md.
//
// 원칙
//   - 판정은 이 표가 한다(같은 얼굴 → 같은 풀이). AI 는 귀(정면 사진에서 특징점이 없다)만 고르고 풀이 내용은 정하지 않는다.
//   - 유형 이름 · 원문은 『신상전편(神相全編)』(古今圖書集成 藝術典 卷631~638) 그대로, 지금 말은 사람이 미리 쓴 쉬운 해요체 세 문장 — ① 잰 생김새(그래서 이 유형) ② 그 부위가 관상에서 보는 것과 이 생김새의 뜻 ③ 「그래서 …」 어떤 사람인지(2026-12-08 사용자 지시: 쉽게 풀어 쓰고, 묘사만 말고 무슨 뜻인지까지).
//   - 측정이 뒷받침하지 않는 좋은 유형 이름은 붙이지 않는다(짧은 눈썹을 劍眉라 하지 않는다).
//   - 원전의 수명 · 질병 · 혼인 · 자녀 · 범죄 · 성별 풀이는 쓰지 않는다 — 같은 자리를 다른 영역으로 바꾸거나(질액궁 → 회복력 등) 같은 부위의 다른 원문 축을 쓴다.
//   - 「한 관만 이루어져도 10년이 귀하다(一官成十年之貴顯)」 — 가장 뚜렷한 관 하나를 주인공으로 세운다(원전의 셈법).
// 계산만(DOM · 네트워크 없음) — 화면 · 인화 · 서버 · 시험이 같이 쓴다.

import { FACE_NORMS } from './face-norms'
import type { FaceMeasure, MeasureId, Measures } from './face-measure'

export type Bin = 'L' | 'M' | 'H'

/** 값 → 칸 · 백분위(어림) · 극단 정도(0 = 가운데, 1 = 분포 끝) */
export function binOf(id: MeasureId, value: number): { bin: Bin; pct: number; extreme: number; /** 자르지 않은 극단 정도(1 을 넘을 수 있다) — 주인공 고르기에서 둘 다 0.98 로 같아지지 않게 */ raw: number } {
  const [p20, p50, p80] = FACE_NORMS[id]
  const half = (p80 - p20) / 2 || 1e-6
  let pct: number
  if (value <= p20) pct = 20 - ((p20 - value) / half) * 20
  else if (value <= p50) pct = 20 + ((value - p20) / Math.max(1e-6, p50 - p20)) * 30
  else if (value <= p80) pct = 50 + ((value - p50) / Math.max(1e-6, p80 - p50)) * 30
  else pct = 80 + ((value - p80) / half) * 20
  const raw = Math.min(1.6, Math.abs(pct - 50) / 50)
  pct = Math.max(1, Math.min(99, pct))
  return { bin: value < p20 ? 'L' : value > p80 ? 'H' : 'M', pct, extreme: Math.abs(pct - 50) / 50, raw }
}

export type Bins = Partial<Record<MeasureId, Bin>>
export function binsOf(values: Measures): Bins {
  const out: Bins = {}
  for (const [k, v] of Object.entries(values) as [MeasureId, number][]) if (v != null && FACE_NORMS[k]) out[k] = binOf(k, v).bin
  return out
}

// ───────── 풀이 한 칸 ─────────

export type PartId = 'eye' | 'brow' | 'nose' | 'mouth' | 'ear' | 'yintang' | 'philtrum' | 'chin'
export type OfficeId = 'brow' | 'eye' | 'nose' | 'mouth' | 'ear'

/** 오관(五官) — 원문 이름. 코는 대중 글의 「심판관」이 아니라 원문 審辨官 */
export const OFFICES: Record<OfficeId, { hanja: string; ko: string; part: string; partHanja: string }> = {
  brow: { hanja: '保壽官', ko: '보수관', part: '눈썹', partHanja: '眉' },
  eye: { hanja: '監察官', ko: '감찰관', part: '눈', partHanja: '目' },
  nose: { hanja: '審辨官', ko: '심변관', part: '코', partHanja: '鼻' },
  mouth: { hanja: '出納官', ko: '출납관', part: '입', partHanja: '口' },
  ear: { hanja: '採聽官', ko: '채청관', part: '귀', partHanja: '耳' },
}
export const OFFICE_ORDER: OfficeId[] = ['brow', 'eye', 'nose', 'mouth', 'ear']

export interface Classic { text: string; src: string }
export interface Verdict {
  part: PartId
  /** 이름 붙은 유형(원전) — 없으면 부위 풀이만 */
  type?: { hanja: string; ko: string }
  /** 짧은 제목(유형이 없을 때 이름 대신) */
  label: string
  /** 상도 이름표용 짧은 한자(유형이 없을 때) */
  short?: string
  /** 잰 것을 한 줄로(숫자) */
  observe: string
  /** 이 유형이 된 까닭 — 잰 칸을 말로(「눈이 가늘고 길다」). 화면 풀이 쪽 · 감정서가 「어디가 어때서 → 이 상」으로 보여 준다 */
  why: string[]
  classic?: Classic
  /** 지금 말 — 쉬운 해요체 세 문장(생김새 → 뜻 → 「그래서」) */
  reading: string
  /** 잘 맞는 일 · 강점(풀이 쪽 「잘 맞는 일」) */
  plus?: string
  /** 새해 한마디(풀이 쪽 「새해 한마디」) */
  tip?: string
  /** 아쉬운 점 — 그 생김새의 약한 면(2026-12-09 사용자 지시: 좋은 말만 하지 말고 객관적으로). 수명 · 질병 · 혼인 · 큰 손실 같은 단정은 쓰지 않는다 */
  minus?: string
  /** 원전이 약하게 보는 생김새(짧은 눈썹 · 좁은 미간 · 작은 입 등) — 종합의 「아쉬운 자리」를 고른다 */
  weak?: boolean
  /** 주인공 고르기 — 유형을 정한 값들이 분포 끝에 가까울수록 크다(0~1). 유형이 없으면 0 */
  strength: number
}

const SRC = { eye: '神相全編 · 眼', brow: '神相全編 · 眉', nose: '神相全編 · 鼻', mouth: '神相全編 · 口', ear: '神相全編 · 耳', face: '神相全編', yintang: '神相全編 · 印堂', philtrum: '神相全編 · 人中', chin: '神相全編 · 神異賦' } as const

type Ctx = { v: Measures; b: Bins }
const is = (c: Ctx, id: MeasureId, ...bins: Bin[]) => c.b[id] != null && bins.includes(c.b[id]!)
const not = (c: Ctx, id: MeasureId, bin: Bin) => c.b[id] != null && c.b[id] !== bin
/** 유형을 정한 값들의 극단 정도 평균 — 자르지 않은 값(2026-12-15 현장: 여럿이 0.98 로 같아 늘 눈 · 코 차례로 주인공이 정해져 사람마다 비슷했다) */
const strengthOf = (c: Ctx, ids: MeasureId[]) => ids.length ? ids.reduce((s, id) => s + (c.v[id] != null ? binOf(id, c.v[id]!).raw : 0), 0) / ids.length : 0
const signed = (n: number, digits = 0) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}`
const times = (n: number) => `${n.toFixed(2)}배`

interface Rule { when: (c: Ctx) => boolean; by: MeasureId[]; /** 까닭으로 보여 줄 잰 것(없으면 by) */ why?: MeasureId[]; type?: { hanja: string; ko: string }; label: string; short?: string; classic?: Classic; reading: string; /** 잘 맞는 일 */ plus?: string; /** 새해 한마디 */ tip?: string; /** 아쉬운 점 */ minus?: string; weak?: boolean }

/** 잰 칸을 말로 — 까닭(why) 칸에 쓴다 */
const PHRASE: Partial<Record<MeasureId, Record<Bin, string>>> = {
  eyeOpen: { L: '눈이 가늘고 길다', M: '눈의 크기가 고르다', H: '눈이 크고 둥글다' },
  eyeTilt: { L: '눈꼬리가 순하게 내려간다', M: '눈꼬리가 수평에 가깝다', H: '눈꼬리가 위로 올라간다' },
  eyeW: { L: '눈이 짧고 단정하다', M: '눈 길이가 고르다', H: '눈이 길게 뻗었다' },
  eyeGap: { L: '두 눈 사이가 가깝다', M: '두 눈 사이가 고르다', H: '두 눈 사이가 넓다' },
  browLen: { L: '눈썹이 짧다', M: '눈썹이 눈을 알맞게 덮는다', H: '눈썹이 눈보다 길게 뻗었다' },
  browTilt: { L: '눈썹 꼬리가 내려간다', M: '눈썹이 고르게 뻗었다', H: '눈썹 꼬리가 올라간다' },
  browArch: { L: '눈썹이 곧다', M: '눈썹이 살짝 휘었다', H: '눈썹 가운데가 둥글게 솟았다' },
  noseW: { L: '콧방울이 날렵하다', M: '콧방울 너비가 고르다', H: '콧방울이 넉넉하다' },
  noseLen: { L: '콧대가 짧다', M: '콧대 길이가 고르다', H: '콧대가 길게 내려섰다' },
  mouthW: { L: '입이 작다', M: '입 너비가 고르다', H: '입이 넓다' },
  mouthCorner: { L: '입꼬리가 내려간다', M: '입꼬리가 수평이다', H: '입꼬리가 위로 휘었다' },
  lipFull: { L: '입술이 얇다', M: '입술 두께가 고르다', H: '입술이 두텁다' },
  yintang: { L: '미간이 좁다', M: '미간 너비가 고르다', H: '미간이 넓다' },
  faceLW: { L: '얼굴이 짧고 넓다', M: '얼굴 길이와 너비가 고르다', H: '얼굴이 길다' },
  taper: { L: '턱이 이마보다 넓다', M: '이마와 턱 너비가 비슷하다', H: '이마가 턱보다 넓다' },
  jawCheek: { L: '턱이 갸름하다', M: '턱 너비가 고르다', H: '턱이 모나고 넓다' },
  foreheadCheek: { L: '광대가 이마보다 도드라진다', M: '이마 너비가 고르다', H: '이마가 넓다' },
}
const whyOf = (c: Ctx, ids: MeasureId[]) => ids.flatMap((id) => (c.b[id] && PHRASE[id] ? [PHRASE[id]![c.b[id]!]] : []))

// 눈 — 가늘고 둥근 정도(eyeOpen) × 눈꼬리(eyeTilt) × 길이(eyeW). 鳳眼(가늘고 길며 꼬리가 처지지 않음)이 가장 이름난 귀한 눈
const EYE_RULES: Rule[] = [
  { when: (c) => is(c, 'eyeOpen', 'L') && not(c, 'eyeTilt', 'L'), by: ['eyeOpen'], type: { hanja: '鳳眼', ko: '봉황의 눈' }, label: '봉안', why: ['eyeOpen', 'eyeTilt'],
    classic: { text: '鳳眼波長貴自成，影光秀氣又神清。聰明智慧功名遂', src: SRC.eye },
    plus: '기획 · 분석 · 연구처럼 꼼꼼히 따져 보고 판단하는 일', tip: '느낌이 오면 머뭇거리지 말고 먼저 말해 보세요. 그 판단이 맞을 때가 많아요.',
    minus: '눈이 높아 남의 일 처리가 성에 차지 않고, 속을 잘 드러내지 않아 차갑다는 말을 듣기 쉬워요.',
    reading: '눈이 가늘고 길며 눈꼬리가 처지지 않았어요. 눈은 판단력을 보는 자리인데, 이런 눈은 관상에서 가장 귀하게 치는 봉황의 눈이에요. 그래서 남들이 놓치는 것을 먼저 알아보고, 실력으로 이름을 얻는 사람이 많아요.' },
  { when: (c) => is(c, 'eyeOpen', 'L'), by: ['eyeOpen'], type: { hanja: '睡鳳眼', ko: '잠든 봉황의 눈' }, label: '수봉안', why: ['eyeOpen', 'eyeTilt'],
    classic: { text: '平平瞻視不偏斜，笑帶和容秀氣華。天性容人而有量', src: SRC.eye },
    plus: '상담 · 교육 · 서비스처럼 사람을 편하게 해 주는 일', tip: '모두의 말을 듣느라 내 생각을 늦게 말하지 마세요. 한 번은 먼저 꺼내 보세요.',
    minus: '맺고 끊기가 약해 부탁을 거절하지 못하고, 결정을 미루다 때를 놓치기 쉬워요.',
    reading: '눈이 가늘고 눈꼬리가 살짝 내려와 부드러운 눈매예요. 눈은 마음씨를 보는 자리인데, 이런 눈매는 마음이 넉넉하고 사람을 쉽게 판단하지 않는다고 봐요. 그래서 사람들이 편하게 다가오고, 모임에서 자연스럽게 중심이 돼요.' },
  { when: (c) => is(c, 'eyeOpen', 'H') && is(c, 'eyeW', 'H', 'M'), by: ['eyeOpen', 'eyeW'], type: { hanja: '龍眼', ko: '용의 눈' }, label: '용안', why: ['eyeOpen', 'eyeW'],
    classic: { text: '黑白分明精神彩，波長眼大氣神藏', src: SRC.eye },
    plus: '팀을 맡거나 큰 프로젝트를 끌고 가는 일', tip: '작은 일에 힘을 빼지 말고, 새해에는 큰 목표 하나에 기운을 모아 보세요.',
    minus: '일을 크게 벌이는 만큼 작은 일과 마무리를 놓치기 쉽고, 자존심이 세서 굽히기 어려워요.',
    reading: '눈이 크고 길게 열렸어요. 눈은 기운과 판단력을 보는 자리인데, 크고 긴 눈은 기운이 세고 배포가 크다고 봐요. 그래서 작은 일보다 큰일을 맡았을 때 실력이 더 잘 드러나요.' },
  { when: (c) => is(c, 'eyeOpen', 'H'), by: ['eyeOpen'], type: { hanja: '牛眼', ko: '소의 눈' }, label: '우안', why: ['eyeOpen', 'eyeW'],
    classic: { text: '眼大睛圓視見風……興財巨萬無差跌', src: SRC.eye },
    plus: '오래 키워야 결과가 나오는 일 — 장사 · 연구 · 자기 사업', tip: '시작한 일을 1년만 더 이어 가 보세요. 그때부터 크게 자라요.',
    minus: '고집이 세고 느긋해서, 변화가 빠른 일에는 한 박자 늦기 쉬워요.',
    reading: '눈이 크고 둥글어요. 눈은 마음씨를 보는 자리인데, 크고 둥근 눈은 마음이 넓고 꾸준하다고 봐요. 그래서 한번 시작한 일을 오래 붙잡고 키워서 결국 크게 만들어요.' },
  { when: (c) => is(c, 'eyeTilt', 'H'), by: ['eyeTilt'], type: { hanja: '瑞鳳眼', ko: '상서로운 봉황의 눈' }, label: '서봉안', why: ['eyeTilt'],
    classic: { text: '日月分明兩角齊，二波長秀笑微微……翰苑聲名達鳳池', src: SRC.eye },
    plus: '발표 · 영업 · 글쓰기 · 방송처럼 말과 글로 하는 일', tip: '새해에는 내 생각을 글이나 말로 바깥에 꺼내 보세요. 기회가 그쪽에서 와요.',
    minus: '눈에 띄는 만큼 시샘을 사기 쉽고, 말이 앞서 실속을 놓칠 때가 있어요.',
    reading: '눈꼬리가 위로 가지런히 올라갔어요. 눈은 사람을 끄는 힘을 보는 자리인데, 눈꼬리가 올라간 눈은 표현력이 좋고 자신감이 있다고 봐요. 그래서 발표 · 설득 · 글쓰기처럼 사람 마음을 움직이는 일에서 빛나요.' },
  { when: (c) => is(c, 'eyeTilt', 'L'), by: ['eyeTilt'], type: { hanja: '象眼', ko: '코끼리의 눈' }, label: '상안', why: ['eyeTilt'],
    classic: { text: '上下波紋秀氣多，波長眼細亦仁和', src: SRC.eye },
    plus: '사람을 돌보고 모으는 일 — 교육 · 돌봄 · 모임 운영', tip: '남을 챙기는 만큼 나 자신도 챙겨 주세요. 그래야 오래가요.',
    minus: '마음이 여려 남의 부탁에 끌려다니기 쉽고, 손해를 보고도 말을 못 하는 편이에요.',
    reading: '눈꼬리가 순하게 내려갔어요. 눈은 마음씨를 보는 자리인데, 눈꼬리가 내려간 눈은 너그럽고 남을 잘 배려한다고 봐요. 그래서 주변에 사람이 끊이지 않고, 어려울 때 도와주는 사람이 많아요.' },
  { when: (c) => is(c, 'eyeW', 'H'), by: ['eyeW'], type: { hanja: '鵲眼', ko: '까치의 눈' }, label: '작안', why: ['eyeW', 'eyeOpen'],
    classic: { text: '上有如紋秀且長，平生信實有忠良', src: SRC.eye },
    plus: '책임이 큰 일, 오래 믿고 맡길 사람이 필요한 자리', tip: '혼자 다 짊어지지 말고, 믿는 사람에게 조금씩 나눠 맡겨 보세요.',
    minus: '책임을 혼자 지려다 지치기 쉽고, 융통성이 부족하다는 말을 들을 수 있어요.',
    reading: '눈이 길고 시원하게 뻗었어요. 눈은 믿음을 보는 자리인데, 길게 뻗은 눈은 한결같고 책임감이 강하다고 봐요. 그래서 일을 맡기면 끝까지 해내서, 시간이 갈수록 신뢰가 쌓여요.' },
  { when: () => true, by: [], type: { hanja: '鶴眼', ko: '학의 눈' }, label: '학안', why: ['eyeOpen', 'eyeTilt'],
    classic: { text: '眼秀精神黑白清，藏神不露顯功名', src: SRC.eye },
    plus: '전문 기술 · 연구처럼 실력이 쌓일수록 빛나는 일', tip: '숨은 실력을 한 번은 드러내 보세요. 알아보는 사람이 생겨요.',
    minus: '실력에 비해 드러내는 힘이 약해, 남보다 늦게 인정받는 편이에요.',
    reading: '눈의 크기와 눈꼬리가 고르고 단정해요. 눈은 마음과 정신을 보는 자리인데, 고르고 맑은 눈은 침착하고 속이 깊다고 봐요. 그래서 평소엔 조용해도 중요한 순간에 실력을 보여 인정받아요.' },
]

const BROW_RULES: Rule[] = [
  { when: (c) => is(c, 'browTilt', 'H') && not(c, 'browLen', 'L'), by: ['browTilt'], type: { hanja: '劍眉', ko: '칼 눈썹' }, label: '검미', why: ['browTilt', 'browLen'],
    classic: { text: '眉若山林秀且長，威權智識輔君王', src: SRC.brow },
    plus: '결정을 내리고 사람을 이끄는 자리 — 팀장 · 대표 · 운동', tip: '빠른 결정이 장점이지만, 한 번만 더 주변 말을 들어 보면 더 단단해져요.',
    minus: '성미가 급하고 고집이 세서 사람들과 부딪히기 쉽고, 아랫사람이 어려워할 수 있어요.',
    reading: '눈썹 꼬리가 칼처럼 곧게 올라갔어요. 눈썹은 성격과 사람 운을 보는 자리인데, 꼬리가 올라간 눈썹은 결단력과 이끄는 힘을 뜻해요. 그래서 모두가 망설일 때 먼저 방향을 정하고 사람들을 이끌어요.' },
  { when: (c) => is(c, 'browArch', 'H') && not(c, 'browLen', 'L'), by: ['browArch'], type: { hanja: '新月眉', ko: '초승달 눈썹' }, label: '신월미', why: ['browArch', 'browLen'],
    classic: { text: '眉清目秀最為良，又喜眉尾拂天倉', src: SRC.brow },
    plus: '사람을 만나고 마음을 얻는 일 — 서비스 · 홍보 · 디자인', tip: '모두에게 맞추느라 지치지 않게, 싫은 것은 부드럽게 말해 보세요.',
    minus: '남의 기분에 맞추다 내 뜻을 놓치기 쉽고, 싫은 소리를 못 해 속을 끓여요.',
    reading: '눈썹이 초승달처럼 곱게 휘었어요. 눈썹은 성격과 사람 운을 보는 자리인데, 곱게 휜 눈썹은 성격이 부드럽고 눈치가 빠르다고 봐요. 그래서 어디서든 금방 어울리고, 윗사람에게도 아랫사람에게도 아낌을 받아요.' },
  { when: (c) => is(c, 'browArch', 'L') && not(c, 'browLen', 'L'), by: ['browArch'], type: { hanja: '一字眉', ko: '한 일 자 눈썹' }, label: '일자미', why: ['browArch', 'browLen'],
    classic: { text: '毫清首尾皆如蓋……少年發達登科早', src: SRC.brow },
    plus: '한 분야를 깊게 파는 일 — 전문직 · 기술 · 공직', tip: '익숙한 길에서 한 걸음만 넓혀 보세요. 새로운 기회가 보여요.',
    minus: '원칙이 곧은 만큼 융통성이 부족해, 고지식하다는 말을 듣기 쉬워요.',
    reading: '눈썹이 일자로 곧게 그어졌어요. 눈썹은 성격을 보는 자리인데, 곧은 눈썹은 성격이 곧고 원칙을 지킨다고 봐요. 그래서 한 분야에 꾸준히 머물며 일찍 자리를 잡아요.' },
  { when: (c) => is(c, 'browLen', 'H'), by: ['browLen'], type: { hanja: '清秀眉', ko: '맑고 빼어난 눈썹' }, label: '청수미', why: ['browLen'],
    classic: { text: '秀彎長順過天倉，蓋目入鬢更清長。聰明早歲登科第', src: SRC.brow },
    plus: '사람들과 함께 하는 일, 배움이 쌓이는 일', tip: '도와준 사람들에게 새해 인사를 먼저 건네 보세요. 인연이 더 깊어져요.',
    minus: '사람이 많은 만큼 정에 끌려 돈과 시간을 내주는 일이 잦아요.',
    reading: '눈썹이 눈보다 길게 뻗어 눈을 넉넉히 덮어요. 눈썹은 성격과 사람 운을 보는 자리인데, 눈보다 긴 눈썹은 친구 · 동료 운이 좋고 머리가 좋다고 봐요. 그래서 도와주는 사람이 많고, 배운 것이 일찍부터 빛을 봐요.' },
  { when: (c) => is(c, 'browTilt', 'L') && not(c, 'browArch', 'L'), by: ['browTilt'], type: { hanja: '臥蠶眉', ko: '누에 눈썹' }, label: '와잠미', why: ['browTilt', 'browArch'],
    classic: { text: '眉彎帶秀心中巧……早歲鰲頭宜可占', src: SRC.brow },
    plus: '손끝과 꼼꼼함이 필요한 일 — 요리 · 공예 · 디자인 · 정리', tip: '완벽하게 하려다 늦어지지 않게, 80%쯤에서 한 번 보여 주세요.',
    minus: '꼼꼼함이 지나쳐 일이 늦어지고, 작은 일에 마음을 오래 써요.',
    reading: '눈썹 꼬리가 내려가며 누에처럼 부드럽게 휘었어요. 눈썹은 성격을 보는 자리인데, 이런 눈썹은 섬세하고 손재주가 있다고 봐요. 그래서 꼼꼼함이 필요한 일, 손으로 만드는 일에서 남보다 앞서요.' },
  { when: (c) => is(c, 'browLen', 'L'), by: ['browLen'], type: { hanja: '短促秀眉', ko: '짧고 빼어난 눈썹' }, label: '단촉수미', why: ['browLen'],
    classic: { text: '秀短之眉……忠孝仁廉', src: SRC.brow },
    plus: '믿음이 중요한 일, 오래 함께할 동료와 하는 일', tip: '어려울 땐 먼저 도움을 청해 보세요. 생각보다 손 내밀어 줄 사람이 있어요.',
    minus: '도와줄 사람이 적어 혼자 짊어지기 쉽고, 마음을 늦게 열어 오해를 사기도 해요.', weak: true,
    reading: '눈썹이 짧아 눈을 다 덮지 못해요. 눈썹은 형제 · 친구 · 동료 운을 보는 자리인데, 짧은 눈썹은 그 덕이 얇다고 봐요. 그래서 여럿과 두루 사귀기보다 몇 사람과 깊게 사귀고, 일은 혼자 해결하는 편이에요.' },
  { when: () => true, by: [], type: { hanja: '輕清眉', ko: '가볍고 맑은 눈썹' }, label: '경청미', why: ['browLen', 'browArch'],
    classic: { text: '眉秀彎長尾帶疏，飛翔騰達拜皇都', src: SRC.brow },
    plus: '새로운 걸 빠르게 시작하고 움직이는 일', tip: '시작이 빠른 만큼, 마무리까지 챙길 목록 하나를 만들어 보세요.',
    minus: '시작이 빠른 만큼 끈기가 약해, 마무리를 남에게 넘기기 쉬워요.',
    reading: '눈썹이 눈을 알맞게 덮고 가볍게 뻗었어요. 눈썹은 성격을 보는 자리인데, 가볍고 알맞은 눈썹은 성격이 시원하고 마음에 막힘이 없다고 봐요. 그래서 고민을 오래 끌지 않고, 한번 정한 목표를 향해 곧장 나아가요.' },
]

const NOSE_RULES: Rule[] = [
  { when: (c) => is(c, 'noseW', 'H') && not(c, 'noseLen', 'L'), by: ['noseW'], type: { hanja: '胡羊鼻', ko: '호양의 코' }, label: '호양비', why: ['noseW', 'noseLen'],
    classic: { text: '胡羊鼻大準頭豐，蘭臺廷尉亦相同', src: SRC.nose },
    plus: '돈을 관리하고 지키는 일 — 재무 · 살림 · 투자', tip: '새해에는 쓰는 돈보다 모으는 돈부터 먼저 떼어 두세요.',
    minus: '지키는 힘이 강한 만큼 인색하다는 말을 들을 수 있고, 써야 할 때 망설이기 쉬워요.',
    reading: '콧방울이 넉넉하고 콧대도 짧지 않아요. 코는 재물을 보는 자리이고 콧방울은 그 재물을 담는 창고인데, 창고가 넉넉한 코예요. 그래서 들어온 돈을 잘 지켜서, 시간이 갈수록 재산이 쌓이는 편이에요.' },
  { when: (c) => is(c, 'noseW', 'H'), by: ['noseW'], type: { hanja: '牛鼻', ko: '소의 코' }, label: '우비', why: ['noseW', 'noseLen'],
    classic: { text: '豐齊根且大，蘭臺廷尉又分明……富積金資家道成', src: SRC.nose },
    plus: '꾸준히 쌓아 가는 일 — 저축 · 장사 · 한 우물 파기', tip: '작게 모으는 습관 하나를 새해 첫 달에 시작해 보세요.',
    minus: '모으는 데 마음을 쓰다 보니 쉬는 법을 잊고, 큰 기회 앞에서 지나치게 조심스러워요.',
    reading: '콧방울이 또렷하고 야무져요. 코는 재물을 보는 자리인데, 콧방울이 야무진 코는 알뜰하고 끈기가 있다고 봐요. 그래서 꾸준히 조금씩 모아 결국 살림을 크게 일으켜요.' },
  { when: (c) => is(c, 'noseLen', 'H'), by: ['noseLen'], type: { hanja: '截筒鼻', ko: '대통을 자른 코' }, label: '절통비', why: ['noseLen'],
    classic: { text: '功名富貴截筒佳，準頭齊直不偏斜……中年富貴大成家', src: SRC.nose },
    plus: '자기 이름을 걸고 하는 일 — 전문직 · 자기 사업', tip: '자존심이 강한 만큼, 도움을 청하는 것도 실력이라고 생각해 보세요.',
    minus: '자존심이 강해 도움을 청하지 못하고, 남의 말을 잘 안 들어 혼자 애쓰기 쉬워요.',
    reading: '콧대가 대나무 통처럼 곧고 길게 내려왔어요. 코는 한창때(40대)의 운과 자존심을 보는 자리인데, 곧고 긴 코는 자존심이 강하고 뚝심이 있다고 봐요. 그래서 젊을 때 쌓은 것이 한창때에 크게 열매를 맺어요.' },
  { when: (c) => is(c, 'noseW', 'L'), by: ['noseW'], type: { hanja: '鹿鼻', ko: '사슴의 코' }, label: '녹비', why: ['noseW'],
    classic: { text: '豐齊準更圓，情寬步急義仁全……福祿增添得自然', src: SRC.nose },
    plus: '사람과 돈이 함께 오가는 일 — 영업 · 중개 · 서비스', tip: '셈은 분명하게, 마음은 넉넉하게 — 이 균형이 복을 불러요.',
    minus: '돈을 크게 모으는 힘은 약한 편이라, 씀씀이를 따로 챙기지 않으면 남는 것이 적어요.', weak: true,
    reading: '콧방울이 날렵하고 작은 편이에요. 코는 재물을 보는 자리이고 콧방울은 그 재물을 담는 창고인데, 창고가 작으면 돈이 크게 모이기보다 들어온 만큼 나간다고 봐요. 대신 셈이 밝고 인정이 있어, 사람을 통해 복이 들어오는 편이에요.' },
  { when: () => true, by: [], type: { hanja: '虎鼻', ko: '범의 코' }, label: '호비', why: ['noseW', 'noseLen'],
    classic: { text: '員融不露孔……不偏不曲山根大，富貴名褒世罕夫', src: SRC.nose },
    plus: '실력과 평판이 함께 쌓이는 일', tip: '돈보다 이름을 먼저 지키세요. 재물은 그 뒤를 따라와요.',
    minus: '두루 갖춘 만큼 한쪽으로 확 치고 나가는 힘은 약해, 기회를 남에게 양보하기도 해요.',
    reading: '콧대와 콧방울이 치우치지 않고 둥글게 잘 어울려요. 코는 재물과 이름을 보는 자리인데, 균형 잡힌 코는 둘을 함께 얻는다고 봐요. 그래서 돈만 좇지 않아도 실력과 평판을 따라 재물이 따라와요.' },
]

const MOUTH_RULES: Rule[] = [
  { when: (c) => is(c, 'mouthCorner', 'H'), by: ['mouthCorner'], type: { hanja: '仰月口', ko: '위를 보는 달 입' }, label: '앙월구', why: ['mouthCorner'],
    classic: { text: '口如仰月上朝彎，齒白脣紅似抹丹。滿腹文章聲價美', src: SRC.mouth },
    plus: '말과 글로 하는 일 — 강의 · 영업 · 방송 · 글쓰기', tip: '좋은 말 한마디를 하루에 한 번씩 건네 보세요. 운이 따라와요.',
    minus: '말이 앞서 실속을 놓치거나, 가볍게 한 말로 오해를 사기 쉬워요.',
    reading: '입꼬리가 달처럼 위로 올라갔어요. 입은 말과 먹고사는 복을 보는 자리인데, 입꼬리가 올라간 입은 말이 밝고 재치가 있다고 봐요. 그래서 말 한마디로 분위기를 바꾸고, 말과 글로 하는 일에서 인정받아요.' },
  { when: (c) => is(c, 'mouthW', 'H') && is(c, 'lipFull', 'H'), by: ['mouthW', 'lipFull'], type: { hanja: '虎口', ko: '범의 입' }, label: '호구', why: ['mouthW', 'lipFull'],
    classic: { text: '闊大有收拾，須知此口必容拳。若然不貴且大富', src: SRC.mouth },
    plus: '크게 벌이고 거둬들이는 일 — 사업 · 기획 · 운영', tip: '크게 벌이기 전에 마무리할 사람과 계획을 먼저 챙겨 두세요.',
    minus: '크게 벌이는 만큼 씀씀이도 커서, 살림이 들쭉날쭉하기 쉬워요.',
    reading: '입이 크고 입술이 두툼해요. 입은 배포와 먹고사는 복을 보는 자리인데, 크고 두툼한 입은 배포가 크다고 봐요. 그래서 일을 크게 벌여도 끝까지 거둬들여 큰 성과를 내요.' },
  { when: (c) => is(c, 'lipFull', 'H'), by: ['lipFull'], type: { hanja: '牛口', ko: '소의 입' }, label: '우구', why: ['lipFull'],
    classic: { text: '雙脣厚且豐，平生衣祿更昌隆', src: SRC.mouth },
    plus: '먹고 즐기는 일, 사람을 대접하는 일', tip: '넉넉함을 나누면 더 커져요. 새해엔 한 번 크게 대접해 보세요.',
    minus: '편안함을 좋아해, 승부가 필요한 때에 느긋해지기 쉬워요.',
    reading: '위아래 입술이 두툼하고 넉넉해요. 입은 먹고사는 복을 보는 자리인데, 두툼한 입술은 그 복이 두텁다고 봐요. 그래서 크게 부족함 없이 평생 넉넉하게 누리는 편이에요.' },
  { when: (c) => is(c, 'mouthW', 'H'), by: ['mouthW'], type: { hanja: '方口', ko: '모난 입' }, label: '방구', why: ['mouthW'],
    classic: { text: '方口齊脣不露牙……定知富貴享榮華', src: SRC.mouth },
    plus: '말에 책임이 따르는 자리 — 관리자 · 교육 · 상담', tip: '말에 힘이 있는 만큼, 칭찬도 아끼지 말고 해 주세요.',
    minus: '말에 무게가 있는 만큼 고집스럽게 들리고, 쉽게 물러서지 않아 부딪힐 수 있어요.',
    reading: '입이 넓고 반듯해요. 입은 말의 무게를 보는 자리인데, 넓고 반듯한 입은 말에 힘이 있다고 봐요. 그래서 한마디를 해도 사람들이 귀 기울이고 믿고 따라요.' },
  { when: (c) => is(c, 'mouthW', 'L'), by: [], label: '작고 단정한 입', why: ['mouthW'], short: '口小端正',
    classic: { text: '語不見齒者富貴', src: SRC.mouth },
    plus: '믿음과 비밀이 중요한 일 — 상담 · 관리 · 연구', tip: '아끼던 말을 가끔은 먼저 꺼내 보세요. 마음이 더 잘 전해져요.',
    minus: '배포가 작아 큰 기회 앞에서 망설이기 쉽고, 하고 싶은 말을 삼키다 속앓이를 해요.', weak: true,
    reading: '입이 작고 단정해요. 입은 먹고사는 복과 배포를 보는 자리인데, 작은 입은 신중하지만 배포가 크지 않다고 봐요. 그래서 일을 크게 벌이기보다 맡은 일을 꼼꼼히 지켜 믿음을 얻어요.' },
  { when: (c) => is(c, 'mouthCorner', 'L'), by: [], label: '곧게 다문 입', why: ['mouthCorner'], short: '口方',
    classic: { text: '口方四字信宜真', src: SRC.mouth },
    plus: '약속과 책임이 중요한 일', tip: '진중함에 웃음 한 번을 더하면, 사람들이 더 쉽게 다가와요.',
    minus: '걱정을 혼자 안고 가기 쉽고, 웃음이 적어 첫인상에서 손해를 봐요.', weak: true,
    reading: '입꼬리가 아래로 내려가 굳게 다물렸어요. 입은 말과 먹고사는 복을 보는 자리인데, 입꼬리가 내려가면 근심을 속에 담아 두는 편이라고 봐요. 그래서 진중하고 약속을 잘 지키지만, 차가워 보이기 쉬워요.' },
  { when: () => true, by: [], type: { hanja: '四字口', ko: '넉 사 자 입' }, label: '사자구', why: ['mouthW', 'lipFull', 'mouthCorner'],
    classic: { text: '口角光明脣兩齊，兩頭略仰不垂低。聰明更有多才學', src: SRC.mouth },
    plus: '믿음을 바탕으로 하는 일 — 거래 · 관리 · 교육', tip: '지금처럼 말과 행동을 맞추면, 새해엔 더 큰 일을 맡게 돼요.',
    minus: '반듯한 만큼 융통성이 적어, 남의 실수를 그냥 넘기지 못할 때가 있어요.',
    reading: '위아래 입술이 고르고 반듯해요. 입은 말과 믿음을 보는 자리인데, 고르고 반듯한 입은 말과 행동이 같다고 봐요. 그래서 시간이 갈수록 주변의 믿음이 쌓여요.' },
]

function pick(rules: Rule[], c: Ctx, part: PartId, observe: string): Verdict {
  const r = rules.find((rule) => rule.when(c))!
  return { part, type: r.type, label: r.type?.ko ?? r.label, short: r.short, observe, why: whyOf(c, r.why ?? r.by), classic: r.classic, reading: r.reading, plus: r.plus, tip: r.tip, minus: r.minus, weak: r.weak, strength: r.type ? (r.by.length ? strengthOf(c, r.by) : 0.05 + 0.01 * Math.min(2, strengthOf(c, r.why ?? []))) : 0 }
}

function eyeVerdict(c: Ctx): Verdict {
  const { v } = c
  const observe = [v.eyeTilt != null ? `눈꼬리 ${signed(v.eyeTilt)}°` : '', v.eyeOpen != null ? `가로 : 세로 = 1 : ${v.eyeOpen.toFixed(2)}` : '', v.eyeGap != null ? `두 눈 사이 = 눈 길이의 ${times(v.eyeGap)}` : ''].filter(Boolean).join(' · ')
  return pick(EYE_RULES, c, 'eye', observe)
}

function browVerdict(c: Ctx): Verdict {
  const { v } = c
  const observe = [v.browLen != null ? `눈썹 = 눈 길이의 ${times(v.browLen)}` : '', v.browTilt != null ? `꼬리 ${signed(v.browTilt)}°` : '', c.b.browDense ? `숱 ${{ H: '짙음', M: '보통', L: '맑고 옅음' }[c.b.browDense]}` : ''].filter(Boolean).join(' · ')
  return pick(BROW_RULES, c, 'brow', observe)
}

function noseVerdict(c: Ctx): Verdict {
  const { v } = c
  const observe = [v.noseW != null ? `콧방울 = 눈 사이의 ${times(v.noseW)}` : '', v.noseLen != null ? `콧대 = 눈동자 사이의 ${times(v.noseLen)}` : ''].filter(Boolean).join(' · ')
  return pick(NOSE_RULES, c, 'nose', observe)
}

function mouthVerdict(c: Ctx, smiled: boolean): Verdict {
  const { v } = c
  if (smiled || v.mouthW == null) {
    return { part: 'mouth', label: '웃는 입', short: '笑口', why: ['웃는 얼굴이라 입 모양 대신 웃음을 보았다'], observe: '웃는 얼굴이라 입 크기는 재지 않았어요', classic: { text: '笑而不露齒且白，定知富貴享榮華', src: SRC.mouth },
      plus: '사람을 만나는 모든 일', tip: '그 웃음을 새해에도 잃지 마세요. 그게 가장 큰 복이에요.',
    minus: '웃음 덕에 사람은 쉽게 오지만, 싫은 소리를 못 해 손해를 보기도 해요.',
    reading: '웃는 얼굴이라 입 모양 대신 웃음을 봤어요. 관상에서 웃음은 사람을 부르는 힘이에요. 그래서 처음 만난 사람도 금방 마음을 열어요.', strength: 0 }
  }
  const corner = v.mouthCorner == null ? '' : v.mouthCorner > 0.012 ? '입꼬리 위로' : v.mouthCorner < -0.012 ? '입꼬리 아래로' : '입꼬리 수평'
  const observe = [`입 너비 = 눈동자 사이의 ${times(v.mouthW)}`, corner, v.lipRatio != null ? `윗입술 : 아랫입술 = 1 : ${(1 / v.lipRatio).toFixed(1)}` : ''].filter(Boolean).join(' · ')
  return pick(MOUTH_RULES, c, 'mouth', observe)
}

/** 귀(採聽官) — 정면 메쉬에 귀가 없어 AI 가 사진을 보고 고른다(고정된 선택지) */
export interface EarTraits { visible: 'clear' | 'partly' | 'hidden'; height?: 'above' | 'level' | 'below' | 'unknown'; lobe?: 'full' | 'small' | 'unknown' }
export function earVerdict(ear: EarTraits | null | undefined): Verdict {
  const v = earVerdictOf(ear)
  return { ...v, why: earWhy(ear) }
}
function earWhy(ear: EarTraits | null | undefined): string[] {
  if (!ear) return []
  if (ear.visible === 'hidden') return ['정면에서 귀가 거의 보이지 않는다']
  return [
    ear.visible === 'partly' ? '귀가 머리카락에 조금 가렸다' : '귀가 정면에서 또렷이 보인다',
    ...(ear.height === 'above' ? ['귀 윗머리가 눈썹보다 높다'] : ear.height === 'level' || ear.height === 'below' ? ['귀가 눈썹과 코끝 사이에 앉았다'] : []),
    ...(ear.lobe === 'full' ? ['귓불이 도톰하게 드리웠다'] : ear.lobe === 'small' ? ['귓불이 작고 단정하다'] : []),
  ]
}
function earVerdictOf(ear: EarTraits | null | undefined): Omit<Verdict, 'why'> {
  if (!ear) return { part: 'ear', label: '귀', short: '—', observe: '귀는 이번 사진에서 보지 않았어요', reading: '귀 모양은 이번 사진에서 보지 않았어요. 오늘은 눈썹 · 눈 · 코 · 입으로 풀었어요.', strength: 0 }
  if (ear.visible === 'hidden') return { part: 'ear', type: { hanja: '貼腦耳', ko: '머리에 붙은 귀' }, label: '감춰진 귀', observe: '정면에서 귀가 드러나지 않음', classic: { text: '對面不見耳，問是誰家子', src: SRC.ear },
    plus: '이름과 평판이 중요한 일', tip: '조용히 해 온 일을 새해엔 한 번 알려 보세요.',
    minus: '드러나지 않는 만큼, 애써 한 일을 남이 몰라줘 서운할 때가 있어요.',
    reading: '정면에서 귀가 거의 보이지 않아요. 옛 책은 이런 귀를 보고 「어느 집 귀한 자손이냐」고 물었다고 해요. 그래서 스스로 알리지 않아도 이름이 먼저 알려지는 편이에요.', strength: 0 }
  if (ear.height === 'above') return { part: 'ear', label: '높이 솟은 귀', short: '耳高過眉', observe: '귀 윗머리가 눈썹보다 높음', classic: { text: '耳高眉一寸，永不受貧困', src: SRC.ear },
    plus: '배움과 시험, 공부가 필요한 일', tip: '새해에 배우고 싶던 것 하나를 시작해 보세요.',
    minus: '머리로 먼저 따지는 편이라, 생각이 많아 실행이 늦어지기 쉬워요.',
    reading: '귀 윗부분이 눈썹보다 높이 있어요. 귀는 배움과 지혜를 보는 자리인데, 높이 솟은 귀는 머리가 좋다고 봐요. 그래서 배운 것으로 이름을 얻는 사람이 많아요.', strength: 0 }
  if (ear.lobe === 'full') return { part: 'ear', label: '구슬 드리운 귀', short: '耳有垂珠', observe: '귓불(垂珠)이 도톰함', classic: { text: '耳有垂珠，衣食自足', src: SRC.ear },
    plus: '사람을 대접하고 나누는 일', tip: '받은 복을 주변과 나누면 더 크게 돌아와요.',
    minus: '부족함이 적은 만큼 절박함이 덜해, 스스로 채찍질하지 않으면 느슨해지기 쉬워요.',
    reading: '귓불이 구슬처럼 도톰하게 늘어졌어요. 귀는 타고난 복을 보는 자리인데, 도톰한 귓불은 먹고 입을 복을 뜻해요. 그래서 크게 애쓰지 않아도 필요한 것이 채워지는 편이에요.', strength: 0 }
  // 'below'(귀 윗머리가 눈썹보다 낮음)는 대부분의 얼굴이다(시험 얼굴 넷 모두) — 따로 풀지 않고 제자리로 본다
  return { part: 'ear', label: '제자리에 앉은 귀', short: '輪廓分明', observe: '귀가 눈썹과 코끝 사이에 앉음', classic: { text: '輪廓分明，聰悟', src: SRC.ear },
    plus: '듣고 정리하는 일 — 상담 · 기록 · 기획', tip: '들은 좋은 말을 적어 두는 습관을 들여 보세요.',
    minus: '남의 말을 잘 듣는 만큼 귀가 얇다는 말을 들을 수 있어요.',
    reading: '귀가 눈썹과 코끝 사이, 제자리에 반듯이 있어요. 귀는 배움과 듣는 힘을 보는 자리인데, 제자리에 반듯한 귀는 남의 말을 잘 듣는다고 봐요. 그래서 들은 것을 잘 새겨서 자기 지혜로 만들어요.', strength: 0 }
}

function yintangVerdict(c: Ctx): Verdict {
  return { ...yintangOf(c), why: whyOf(c, ['yintang']) }
}
function yintangOf(c: Ctx): Omit<Verdict, 'why'> {
  const v = c.v.yintang
  const observe = v != null ? `미간 = 눈 길이의 ${times(v)}` : ''
  if (is(c, 'yintang', 'H')) return { part: 'yintang', label: '넉넉히 열린 인당', observe, classic: { text: '印堂……要豐闊平正，兩眉舒展', src: SRC.yintang },
    plus: '여러 사람과 부드럽게 일을 풀어 가는 자리', tip: '너그러움이 장점이지만, 꼭 지킬 선 하나는 정해 두세요.',
    minus: '너그러운 만큼 맺고 끊음이 약해, 손해를 보고도 넘어가는 일이 많아요.',
    reading: '두 눈썹 사이가 넉넉하게 열렸어요. 미간은 마음의 여유와 운이 들어오는 길을 보는 자리인데, 넓은 미간은 마음이 너그럽다고 봐요. 그래서 일이 꼬여도 오래 담아 두지 않아 운이 막힘없이 풀려요.', strength: 0 }
  if (is(c, 'yintang', 'L')) return { part: 'yintang', label: '단정히 모인 인당', observe,
    plus: '한 가지에 몰두하는 일 — 연구 · 기술 · 창작', tip: '집중하는 만큼 쉬는 시간도 일정에 꼭 넣어 두세요.',
    minus: '걱정이 많고 예민해 쉽게 지치고, 남의 말을 오래 마음에 담아 둬요.', weak: true,
    reading: '두 눈썹 사이가 좁게 모였어요. 미간은 마음의 여유를 보는 자리인데, 좁은 미간은 집중력은 강하지만 걱정이 많고 여유가 적다고 봐요. 그래서 한 가지에 깊이 파고들 때 성과를 내지만, 작은 일에도 속을 끓이기 쉬워요.', strength: 0 }
  return { part: 'yintang', label: '고르게 열린 인당', observe, classic: { text: '兩眉頭角要寬平……祖業家財作事成', src: SRC.yintang },
    plus: '맡은 일을 깔끔하게 끝내는 자리', tip: '지금처럼 하나씩 마무리하면 새해에도 일이 술술 풀려요.',
    minus: '큰 굴곡이 없는 만큼, 크게 치고 나가는 힘은 약한 편이에요.',
    reading: '두 눈썹 사이가 알맞게 열렸어요. 미간은 마음의 여유를 보는 자리인데, 알맞은 미간은 마음이 안정돼 있다고 봐요. 그래서 하는 일마다 깔끔하게 마무리돼요.', strength: 0 }
}

function philtrumVerdict(c: Ctx): Verdict | null {
  const v = philtrumOf(c)
  return v && { ...v, why: [c.b.philtrum === 'H' ? '인중이 길다' : '인중이 곧고 단정하다'] }
}
function philtrumOf(c: Ctx): Omit<Verdict, 'why'> | null {
  if (c.v.philtrum == null) return null
  const observe = `인중 = 하정의 ${Math.round(c.v.philtrum * 100)}%`
  if (is(c, 'philtrum', 'H')) return { part: 'philtrum', label: '길고 반듯한 인중', observe, classic: { text: '人中平長，至老吉昌', src: SRC.philtrum },
    plus: '오래 이어 가는 일 — 한 직장 · 한 분야 · 꾸준한 공부', tip: '서두르지 않아도 돼요. 새해에도 지금 속도로 꾸준히 가 보세요.',
    minus: '늦복이 있는 만큼, 젊을 때는 애쓴 것에 비해 결과가 더디게 와요.',
    reading: '코밑 인중이 길고 반듯해요. 인중은 기운이 위아래로 오가는 길이자 오래가는 힘을 보는 자리인데, 길고 곧으면 그 힘이 넉넉하다고 봐요. 그래서 젊을 때보다 나이 들수록 더 잘 풀리는 늦복이 있어요.', strength: 0 }
  return { part: 'philtrum', label: '곧은 인중', observe, classic: { text: '人中端直者，忠義之士', src: SRC.philtrum },
    plus: '믿음이 바탕이 되는 일 — 관리 · 교육 · 오래 가는 거래', tip: '지켜 온 약속이 새해에 돌아와요. 고마운 사람에게 먼저 연락해 보세요.',
    minus: '곧은 만큼 융통성이 적어, 남의 잘못에 엄격하다는 말을 들을 수 있어요.',
    reading: '인중이 곧고 단정해요. 인중은 마음이 곧은지를 보는 자리인데, 비뚤지 않고 반듯하면 한번 맺은 약속을 지키는 사람이라고 봐요. 그래서 오래 사귄 사람들이 끝까지 믿고 따라와 줘요.', strength: 0 }
}

function chinVerdict(c: Ctx): Verdict | null {
  const v = chinOf(c)
  return v && { ...v, why: whyOf(c, ['jawCheek']) }
}
function chinOf(c: Ctx): Omit<Verdict, 'why'> | null {
  if (c.v.jawCheek == null) return null
  const observe = `턱 너비 = 광대 너비의 ${Math.round(c.v.jawCheek * 100)}%`
  if (is(c, 'jawCheek', 'H')) return { part: 'chin', label: '모나고 넓은 지각', observe, classic: { text: '頦為地，欲方而闊，名曰有地者富', src: SRC.face },
    plus: '사람을 거느리고 터를 일구는 일 — 운영 · 관리 · 부동산', tip: '나를 따르는 사람들을 한 번 크게 챙겨 보세요. 그 인연이 새해의 힘이 돼요.',
    minus: '한번 정하면 굽히지 않아, 곁의 사람들이 답답해할 수 있어요.',
    reading: '턱이 모나고 넓어요. 턱은 지각(地閣)이라 해서 말년의 터전과 나를 따르는 사람을 보는 자리인데, 넓고 단단하면 그 터가 튼튼하다고 봐요. 그래서 나이 들수록 집과 살림이 넉넉해지고 곁에 사람이 모여요.', strength: 0 }
  if (is(c, 'jawCheek', 'L')) return { part: 'chin', label: '갸름한 지각', observe,
    plus: '감각과 재치로 하는 일 — 디자인 · 기획 · 콘텐츠', tip: '떠오른 생각을 바로 적어 두세요. 그중 하나가 새해의 기회가 돼요.',
    minus: '한곳에 오래 머무는 힘이 약해, 살림과 사람을 꾸준히 챙기지 않으면 흩어지기 쉬워요.', weak: true,
    reading: '턱이 갸름해요. 턱은 지각(地閣)이라 해서 말년의 터전과 나를 따르는 사람을 보는 자리인데, 갸름한 턱은 그 터가 넓지 않다고 봐요. 그래서 한자리를 지키기보다 감각과 재치로 새 길을 찾아 움직일 때 잘 풀려요.', strength: 0 }
  return { part: 'chin', label: '둥글고 반듯한 지각', observe, classic: { text: '地閣方圓……末主榮華', src: SRC.chin },
    plus: '사람과 오래 어울리는 일 — 서비스 · 교육 · 살림', tip: '지금 곁에 있는 사람들과의 자리를 새해에도 꾸준히 만들어 보세요.',
    minus: '편안함을 좋아해, 새로운 도전 앞에서 머뭇거리기 쉬워요.',
    reading: '턱이 둥글고 반듯해요. 턱은 말년의 터전과 집안을 보는 자리인데, 둥글고 반듯하면 그 터가 고르고 편안하다고 봐요. 그래서 나이 들수록 집안이 화목하고 마음 편한 날이 많아요.', strength: 0 }
}

// ───────── 얼굴 바탕 — 십자면(十字面) · 오행형(五行形) ─────────

export type ZiMian = '田' | '同' | '圓' | '目' | '甲' | '由' | '申'
export type WuXing = '木' | '火' | '土' | '金' | '水'
export const WUXING_KO: Record<WuXing, string> = { 木: '목', 火: '화', 土: '토', 金: '금', 水: '수' }

// 차례대로 맞춰 본다 — 광대가 선 얼굴 → 위아래 너비 차이 → 길이와 너비 → 나머지(고른 얼굴)
const ZI: { zi: ZiMian; wx: WuXing; when: (c: Ctx) => boolean; why: MeasureId[]; ko: string; reading: string; plus: string; tip: string; minus: string; classic: Classic }[] = [
  { zi: '申', why: ['foreheadCheek', 'jawCheek'], wx: '火', when: (c) => is(c, 'foreheadCheek', 'L') && is(c, 'jawCheek', 'L'), ko: '납 신 자 얼굴', classic: { text: '顴骨……若骨開潤而不偏陷者，廣積', src: SRC.face },
    plus: '앞장서서 밀고 나가는 일', tip: '힘이 센 만큼, 함께 가는 사람의 속도도 한 번씩 살펴 주세요.',
    minus: '힘으로 밀어붙이다 주변과 부딪히기 쉽고, 쉬지 않아 한꺼번에 지쳐요.',
    reading: '광대가 힘 있게 도드라진 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 광대는 힘과 추진력을 보는 자리예요. 그래서 맡은 일을 밀어붙이는 힘이 강하고, 앞장설 때 빛나요.' },
  { zi: '甲', why: ['taper', 'faceLW'], wx: '木', when: (c) => is(c, 'taper', 'H'), ko: '갑옷 갑 자 얼굴', classic: { text: '額為天，欲闊而圓', src: SRC.face },
    plus: '계획 · 기획 · 전략처럼 앞을 내다보는 일', tip: '생각한 것을 작게라도 바로 해 보세요. 계획이 현실이 돼요.',
    minus: '생각은 크지만 실행과 마무리가 약해, 계획만 남기 쉬워요.',
    reading: '이마가 넓고 턱이 갸름한 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 이마가 넓으면 생각이 깊고 앞을 내다본다고 봐요. 그래서 계획을 세우고 큰 그림을 그리는 일에 강해요.' },
  { zi: '由', why: ['taper', 'faceLW'], wx: '火', when: (c) => is(c, 'taper', 'L'), ko: '말미암을 유 자 얼굴', classic: { text: '上尖下闊名為火', src: SRC.face },
    plus: '직접 부딪쳐 이루는 일 — 창업 · 현장 · 실무', tip: '혼자 다 하려 하지 말고, 함께할 사람 한 명을 찾아 보세요.',
    minus: '늦게 피는 편이라, 젊을 때는 애쓴 만큼 풀리지 않아 고생이 많아요.',
    reading: '이마보다 턱이 넓고 든든한 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 턱이 든든하면 끈기와 실행력이 강하다고 봐요. 그래서 스스로 일어서서, 시간이 갈수록 크게 이루는 편이에요.' },
  { zi: '田', why: ['faceLW', 'jawCheek'], wx: '金', when: (c) => is(c, 'faceLW', 'L') && is(c, 'jawCheek', 'H', 'M'), ko: '밭 전 자 얼굴', classic: { text: '木瘦金方', src: SRC.face },
    plus: '원칙과 판단이 필요한 일 — 관리 · 법 · 재무', tip: '원칙에 마음 한 스푼을 더하면 따르는 사람이 많아져요.',
    minus: '원칙이 강한 만큼 고지식하고 융통성이 부족하다는 말을 들어요.',
    reading: '가로세로가 반듯하고 단단한 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 반듯한 얼굴은 원칙이 분명하다고 봐요. 그래서 결정이 확실하고, 맡기면 믿을 수 있는 사람으로 통해요.' },
  { zi: '圓', why: ['faceLW', 'taper'], wx: '水', when: (c) => is(c, 'faceLW', 'L'), ko: '둥글 원 자 얼굴', classic: { text: '水主肥', src: SRC.face },
    plus: '사람을 모으고 어울리는 일 — 영업 · 서비스 · 모임', tip: '모인 사람들과의 약속을 꼼꼼히 챙기면 복이 오래가요.',
    minus: '사람이 좋은 만큼 거절을 못 하고, 끈기가 약해 마무리가 아쉬울 때가 있어요.',
    reading: '둥글고 넉넉한 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 둥근 얼굴은 친화력이 좋다고 봐요. 그래서 사람과 재물이 물처럼 자연스럽게 모여들어요.' },
  { zi: '目', why: ['faceLW', 'taper'], wx: '木', when: (c) => is(c, 'faceLW', 'H'), ko: '눈 목 자 얼굴', classic: { text: '木瘦', src: SRC.face },
    plus: '배우고 쌓아 올라가는 일 — 공부 · 전문직', tip: '새해에 배울 것 하나를 정해 꾸준히 이어 가 보세요.',
    minus: '곧게 자라는 만큼 굽힐 줄 몰라, 사람 사이에서 외로워지기 쉬워요.',
    reading: '갸름하고 긴 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 긴 얼굴은 나무처럼 곧게 자라는 기질이라고 봐요. 그래서 배우고 쌓을수록 한 단계씩 높이 올라가요.' },
  { zi: '同', why: ['faceLW', 'taper'], wx: '土', when: () => true, ko: '같을 동 자 얼굴', classic: { text: '土形敦厚', src: SRC.face },
    plus: '믿고 맡기는 자리 — 관리 · 운영 · 상담', tip: '기대는 사람이 많은 만큼, 나를 챙기는 시간도 꼭 가지세요.',
    minus: '무게가 있는 만큼 변화에 느리고, 남의 짐까지 떠안기 쉬워요.',
    reading: '위아래가 고르고 반듯한 얼굴이에요. 얼굴형은 타고난 기질을 보는데, 고른 얼굴은 믿음직하고 무게가 있다고 봐요. 그래서 주변에서 기대고 의지하는 사람이 많아요.' },
]

export function faceShapeOf(c: Ctx) {
  const best = ZI.find((z) => z.when(c))!
  return { zi: best.zi, wx: best.wx, ko: best.ko, reading: best.reading, plus: best.plus, tip: best.tip, minus: best.minus, classic: best.classic, why: whyOf(c, best.why) }
}

/** 오행의 원문 색(木青 · 火紅 · 土黃 · 金白 · 水黑) → 행운의 색 · 물건 */
export const WUXING_LUCKY: Record<WuXing, { color: string; item: string }> = {
  木: { color: '푸른색(靑)', item: '작은 화분' }, 火: { color: '붉은색(紅)', item: '붉은 머플러' }, 土: { color: '누런색(黃)', item: '새 다이어리' },
  金: { color: '흰색(白)', item: '좋은 펜' }, 水: { color: '검은색(黑)', item: '텀블러' },
}

// ───────── 삼정(三停) ─────────

export interface SanTing {
  /** 백분율(정수) — 상정은 머리털 선을 찾았을 때만 */
  upper?: number
  middle: number
  lower: number
  strongest: '上停' | '中停' | '下停' | '均'
  /** 까닭 — 「중정이 가장 길다」 */
  why: string[]
  reading: string
  classic: Classic
}

const TING: Record<SanTing['strongest'], { classic: Classic; reading: string }> = {
  上停: { classic: { text: '上停長，老吉昌', src: '神相全編 · 面三停' }, reading: '이마(얼굴 위쪽)가 가장 길어요. 얼굴을 셋으로 나누면 위쪽은 배움과 젊은 날의 운을 봐요. 그래서 일찍부터 배운 것이 빛을 봐요. 다만 가운데와 아래가 짧은 만큼, 한창때와 말년은 저절로 풀리지 않아 스스로 더 다져야 해요.' },
  中停: { classic: { text: '中停長，近君王', src: '神相全編 · 面三停' }, reading: '눈썹에서 코끝까지(얼굴 가운데)가 가장 길어요. 얼굴을 셋으로 나누면 가운데는 한창때(30~40대)의 운을 봐요. 그래서 한창 일할 나이에 가장 크게 일을 이뤄요. 다만 젊은 날에는 기대만큼 풀리지 않아 늦게 핀다고 느끼기 쉬워요.' },
  下停: { classic: { text: '下停長，少吉祥', src: '神相全編 · 面三停' }, reading: '코밑에서 턱까지(얼굴 아래쪽)가 가장 길어요. 얼굴을 셋으로 나누면 아래쪽은 살림과 나이 든 뒤의 운을 봐요. 그래서 나이 들수록 살림이 든든해져요. 다만 젊을 때는 고생이 많고, 애쓴 결과가 늦게 와요.' },
  均: { classic: { text: '三停平等，富貴榮顯', src: '神相全編 · 面三停' }, reading: '얼굴 위 · 가운데 · 아래 길이가 고르게 나뉘었어요. 셋이 고르면 어느 한때에 치우치지 않고 두루 복이 따른다고 봐요. 그래서 운이 고르게 이어져요. 다만 어느 한때에 크게 솟는 운은 아니라서, 꾸준함으로 쌓아야 해요.' },
}

const TING_WHY: Record<SanTing['strongest'], string> = {
  上停: '이마(상정)가 가장 길다', 中停: '눈썹~코끝(중정)이 가장 길다', 下停: '코밑~턱(하정)이 가장 길다', 均: '세 정의 길이가 고르다',
}

export function sanTingOf(c: Ctx): SanTing {
  const { v } = c
  let strongest: SanTing['strongest'] = '均'
  if (v.upper != null && v.middle != null && v.lower != null) {
    const z = (['upper', 'middle', 'lower'] as const).map((k) => ({ k, p: binOf(k, v[k]!).pct }))
    const top = z.sort((a, b) => b.p - a.p)[0]
    if (top.p > 65) strongest = top.k === 'upper' ? '上停' : top.k === 'middle' ? '中停' : '下停'
    return { upper: Math.round(v.upper * 100), middle: Math.round(v.middle * 100), lower: Math.round(v.lower * 100), strongest, why: [TING_WHY[strongest]], ...TING[strongest] }
  }
  const ml = v.midLower ?? 0.52
  const b = binOf('midLower', ml).bin
  strongest = b === 'H' ? '中停' : b === 'L' ? '下停' : '均'
  const t = TING[strongest]
  return { middle: Math.round(ml * 100), lower: 100 - Math.round(ml * 100), strongest, why: ['이마는 머리카락에 가려 중정 · 하정만 쟀다', TING_WHY[strongest]], classic: t.classic, reading: `이마는 머리카락에 가려 가운데와 아래만 재 봤어요. ${t.reading}` }
}

// ───────── 궁(宮) — 손님이 고른 것 ─────────

export const PALACES = [
  { id: 'work', hanja: '官祿宮', ko: '관록궁', label: '일과 자리', sub: '이마 가운데 · 中正' },
  { id: 'money', hanja: '財帛宮', ko: '재백궁', label: '재물', sub: '코 · 準頭 · 蘭臺 · 廷尉' },
  { id: 'people', hanja: '兄弟宮', ko: '형제궁', label: '사람과 인연', sub: '두 눈썹' },
  { id: 'challenge', hanja: '遷移宮', ko: '천이궁', label: '새로운 도전', sub: '이마 양옆 · 天倉' },
] as const
export type PalaceId = (typeof PALACES)[number]['id']
export const isPalace = (v: unknown): v is PalaceId => typeof v === 'string' && PALACES.some((p) => p.id === v)

export interface PalaceReading { id: PalaceId; hanja: string; ko: string; where: string; classic?: Classic; reading: string; advice: string
  /** 어느 풀이 갈래인지 — 로봇판 결과 책 읽어 주기가 녹음 줄을 고른다(hidden = 이마가 가려 주인공 부위로 대신 봄) */
  tone?: 'hidden' | 'H' | 'L' | 'M' }

function palaceOf(id: PalaceId, c: Ctx, hero: Verdict): PalaceReading {
  const p = PALACES.find((x) => x.id === id)!
  const base = { id, hanja: p.hanja, ko: p.ko, where: p.sub }
  const heroName = hero.type ? `${hero.type.hanja}(${hero.type.ko})` : hero.label
  if (id === 'work') {
    if (c.v.upper == null && !c.b.foreheadCheek) return { ...base, tone: 'hidden', classic: { text: '一官成十年之貴顯', src: '神相全編 · 五官' }, reading: `일복 자리인 이마가 가려서 보이지 않아요. 대신 가장 뚜렷한 ${heroName} 쪽을 봤어요. 한 곳만 뚜렷해도 십 년이 좋다고 했으니, 일복은 거기서 와요.`, advice: '새해에는 가장 자신 있는 일 하나를 앞에 내세워 보세요.' }
    if (is(c, 'upper', 'H') || is(c, 'foreheadCheek', 'H')) return { ...base, tone: 'H', classic: { text: '天庭高聳，少年富貴可期', src: '神相全編 · 神異賦' }, reading: '일복 자리인 이마가 넓고 높아요. 맡은 일에서 이름이 먼저 알려지는 얼굴이에요.', advice: '미뤄 둔 큰일 하나를 새해 첫 달에 먼저 맡아 보세요.' }
    if (is(c, 'upper', 'L') || is(c, 'foreheadCheek', 'L')) return { ...base, tone: 'L', classic: { text: '一官成十年之貴顯', src: '神相全編 · 五官' }, reading: `일복 자리인 이마가 좁은 편이에요. 가장 뚜렷한 ${heroName} 쪽을 앞세우면 좋아요. 일복이 저절로 오기보다 늦게 트이는 얼굴이에요.`, advice: '잘하는 한 가지를 더 깊게 파는 해로 삼아 보세요.' }
    return { ...base, tone: 'M', classic: { text: '額為天，欲闊而圓，名曰有天者貴', src: '神相全編 · 相額' }, reading: '일복 자리인 이마가 고르고 둥글어요. 꾸준히 쌓은 것이 차례로 인정받는 얼굴이에요.', advice: '올해 한 일을 한 장으로 정리해 두면 그게 다음 기회가 돼요.' }
  }
  if (id === 'money') {
    if (is(c, 'noseW', 'H')) return { ...base, tone: 'H', classic: { text: '夫庫欲高豐厚……庫厚而隆', src: '神相全編 · 鼻' }, reading: '재물 자리인 콧방울(재물 창고)이 넉넉해요. 들어온 돈을 잘 지키는 얼굴이에요.', advice: '새해에는 새는 돈부터 막으면 쌓이는 해가 돼요.' }
    if (is(c, 'noseW', 'L')) return { ...base, tone: 'L', classic: { text: '竅小庫齊之相，好聚而不捨', src: '神相全編 · 鼻' }, reading: '재물 자리인 콧방울(재물 창고)이 작은 편이에요. 큰돈이 모이기보다 들어온 만큼 나가기 쉬운 얼굴이라, 따로 떼어 모아야 남아요.', advice: '작게 모으는 통장 하나를 새로 만들어 보세요.' }
    return { ...base, tone: 'M', classic: { text: '準頭圓……蘭臺、廷尉二部相應', src: '神相全編 · 鼻' }, reading: '재물 자리인 코끝과 콧방울이 고르게 어울려요. 버는 만큼 차곡차곡 남는 얼굴이에요.', advice: '돈이 들어오는 날과 나가는 날을 한 장에 적어 보세요.' }
  }
  if (id === 'people') {
    if (is(c, 'browLen', 'H')) return { ...base, tone: 'H', classic: { text: '眉長過目，忠直有祿', src: '神相全編 · 眉' }, reading: '사람 운 자리인 눈썹이 눈보다 길게 뻗었어요. 친구와 동료가 오래 곁에 머무는 얼굴이에요.', advice: '올해 고마웠던 사람에게 먼저 연락해 보세요.' }
    if (is(c, 'browLen', 'L')) return { ...base, tone: 'L', classic: { text: '眉欲疏而秀', src: '神相全編 · 相眉' }, reading: '사람 운 자리인 눈썹이 짧은 편이에요. 도와주는 사람이 많지 않아, 혼자 해결할 일이 많은 얼굴이에요.', advice: '어려운 일은 가까운 한 사람에게 먼저 도움을 청해 보세요.' }
    return { ...base, tone: 'M', classic: { text: '眉角入鬢，為人聰俊', src: '神相全編 · 眉' }, reading: '사람 운 자리인 눈썹이 고르게 뻗었어요. 잘 어울려서 어디서든 사람을 얻는 얼굴이에요.', advice: '새로 만난 사람의 이름을 먼저 불러 주세요.' }
  }
  if (is(c, 'foreheadCheek', 'H') || is(c, 'browTilt', 'H')) return { ...base, tone: 'H', classic: { text: '天倉峻起多財祿', src: '神相全編 · 五官' }, reading: '도전 운 자리인 이마 양옆이 넓어요. 멀리 나가고 새로 시작할수록 복이 따르는 얼굴이에요.', advice: '새해에는 처음 가 보는 곳에서 일을 시작해 보세요.' }
  if (is(c, 'foreheadCheek', 'L')) return { ...base, tone: 'L', reading: '도전 운 자리인 이마 양옆이 좁은 편이에요. 멀리 나가 새로 시작하는 일은 생각만큼 풀리지 않기 쉬운 얼굴이라, 지금 자리에서 넓혀 가는 편이 나아요.', advice: '지금 자리에서 한 걸음만 넓혀 보세요.' }
  return { ...base, tone: 'M', classic: { text: '眉角入鬢，為人聰俊', src: '神相全編 · 眉' }, reading: '도전 운 자리인 이마 양옆이 고르게 열렸어요. 준비한 만큼 움직이면 길이 열리는 얼굴이에요.', advice: '미뤄 둔 도전 하나를 골라 이번 달에 첫걸음을 떼 보세요.' }
}

// ───────── 유년(流年) — 나이대(손님이 고른 것) ─────────

export const AGE_BANDS = [
  { id: '20', label: '20대' }, { id: '30', label: '30대' }, { id: '40', label: '40대' }, { id: '50', label: '50대' }, { id: '60', label: '60대 이상' },
] as const
export type AgeBand = (typeof AGE_BANDS)[number]['id']
export const isAgeBand = (v: unknown): v is AgeBand => typeof v === 'string' && AGE_BANDS.some((a) => a.id === v)

/** 『마의상법』 유년도(流年運氣部位歌) — 나이 · 부위 */
const LIU_NIAN: Record<AgeBand, { spots: [string, string][]; where: string; part: PartId }> = {
  '20': { spots: [['19', '天庭'], ['22', '司空'], ['25', '中正'], ['28', '印堂']], where: '이마를 따라 내려와 두 눈썹 사이(28세)', part: 'yintang' },
  '30': { spots: [['29', '山林'], ['31', '凌雲'], ['35', '太陽'], ['36', '太陰']], where: '눈썹(29~34세)을 지나 두 눈(35~40세)', part: 'eye' },
  '40': { spots: [['41', '山根'], ['44', '年上'], ['45', '壽上'], ['48', '準頭']], where: '코 뿌리(41세)에서 콧대를 타고 코끝(48세)', part: 'nose' },
  '50': { spots: [['51', '人中'], ['54', '食倉'], ['56', '法令'], ['60', '水星']], where: '코밑 인중(51세)에서 입(60세)', part: 'mouth' },
  '60': { spots: [['61', '承漿'], ['62', '地庫'], ['71', '地閣'], ['74', '腮骨']], where: '입 아래(61세)에서 턱(71세)', part: 'chin' },
}

export interface LiuNian { band: AgeBand; spots: [string, string][]; line: string }

function liuNianOf(band: AgeBand, verdicts: Verdict[]): LiuNian {
  const l = LIU_NIAN[band]
  const v = verdicts.find((x) => x.part === l.part)
  const name = v ? (v.type ? `${v.type.hanja}(${v.type.ko})` : v.label) : ''
  const line = `${AGE_BANDS.find((a) => a.id === band)!.label}의 운은 얼굴의 ${l.where}에 머물러요.${name ? ` 그 자리의 생김새가 ${name} — 지금 운이 그곳을 지나는 때예요.` : ''}`
  return { band, spots: l.spots, line }
}

// ───────── 기색(氣色) — 손님이 고른 요즘 마음 ─────────
// 『빙감』 氣色: 얼굴 생김(面部)은 타고난 명이고 기색은 그때의 운. 「一年之氣色」(春青 · 夏紅 · 秋黃 · 冬白)을 손님이 고른 마음에 맞춘다

export const MOODS = [
  { id: 'spring', hanja: '春靑', label: '설렘 · 새 출발', sub: '春靑 · 돋는 봄빛', color: '#5f8f6a',
    reading: '고르신 마음의 빛은 봄의 푸른빛이에요. 새싹이 돋듯 막 시작한 일이 자라는 때예요.', advice: '새로 시작한 일은 작게라도 날마다 이어 가 보세요.' },
  { id: 'summer', hanja: '夏紅', label: '열정 · 한창', sub: '夏紅 · 타오르는 여름빛', color: '#b3402e',
    reading: '고르신 마음의 빛은 여름의 붉은빛이에요. 기운이 한창이니 미뤄 둔 일을 밀고 나갈 때예요.', advice: '뜨거울 때 끝까지 밀되, 하루는 꼭 쉬어 가세요.' },
  { id: 'autumn', hanja: '秋黃', label: '뿌듯 · 결실', sub: '秋黃 · 거두는 가을빛', color: '#b8862b',
    reading: '고르신 마음의 빛은 가을의 누런빛이에요. 애쓴 것이 열매를 맺는 때예요.', advice: '올해 거둔 것을 한 장에 적어 두면 다음 씨앗이 돼요.' },
  { id: 'winter', hanja: '冬白', label: '차분 · 쉼', sub: '冬白 · 갈무리하는 겨울빛', color: '#8b8f96',
    reading: '고르신 마음의 빛은 겨울의 흰빛이에요. 쉬면서 다음 봄을 위해 힘을 모으는 때예요.', advice: '서두르지 말고 몸과 마음을 먼저 채우세요.' },
] as const
export type MoodId = (typeof MOODS)[number]['id']
export const isMood = (v: unknown): v is MoodId => typeof v === 'string' && MOODS.some((m) => m.id === v)
export interface QiSe { id: MoodId; hanja: string; reading: string; advice: string; classic: Classic }
const QISE_CLASSIC: Classic = { text: '有一年之氣色，春青、夏紅、秋黃、冬白是也', src: '冰鑑 · 氣色' }
function qiSeOf(id: MoodId): QiSe {
  const m = MOODS.find((x) => x.id === id)!
  return { id, hanja: m.hanja, reading: m.reading, advice: m.advice, classic: QISE_CLASSIC }
}

// ───────── 전체 풀이 ─────────

export interface FaceReport {
  shape: ReturnType<typeof faceShapeOf>
  sanTing: SanTing
  /** 오관 다섯 — 눈썹 · 눈 · 코 · 입 · 귀 차례 */
  offices: Record<OfficeId, Verdict>
  yintang: Verdict
  philtrum: Verdict | null
  chin: Verdict | null
  /** 주인공 — 가장 뚜렷한 관(유형이 있는 것) */
  hero: Verdict & { office: OfficeId; title: string }
  /** 아쉬운 자리 — 원전이 약하게 보는 생김새(weak)가 있으면 그것, 없으면 주인공 아닌 부위 가운데 가장 흐린 것(2026-12-09 객관적인 풀이) */
  weak: { part: string; name: string; minus: string } | null
  palace: PalaceReading
  liuNian: LiuNian | null
  /** 기색 — 손님이 고른 요즘 마음(안 골랐으면 null) */
  qiSe: QiSe | null
  lucky: { color: string; item: string }
  /** 맺음 — 神 */
  closing: Classic & { reading: string }
  /** 몇 가지를 쟀나(화면 · 인화에 「○○가지 비율」) */
  measured: number
  /** 머리털 선을 못 찾아 상정을 보지 않았나 */
  noForehead: boolean
}

const HERO_TITLE: Record<OfficeId, string> = {
  eye: '감찰관(監察官)이 맑은 상', brow: '보수관(保壽官)이 빼어난 상', nose: '심변관(審辨官)이 반듯한 상', mouth: '출납관(出納官)이 야무진 상', ear: '채청관(採聽官)이 밝은 상',
}

export interface FaceReportInput {
  measure: Pick<FaceMeasure, 'values' | 'problems'>
  palace: PalaceId
  age?: AgeBand | null
  ear?: EarTraits | null
  mood?: MoodId | null
}

export function faceReportOf(input: FaceReportInput): FaceReport {
  const v = input.measure.values
  const c: Ctx = { v, b: binsOf(v) }
  const smiled = input.measure.problems.includes('smile') || input.measure.problems.includes('mouth-open')
  const offices: Record<OfficeId, Verdict> = {
    brow: browVerdict(c), eye: eyeVerdict(c), nose: noseVerdict(c), mouth: mouthVerdict(c, smiled), ear: earVerdict(input.ear),
  }
  // 주인공 — 가장 뚜렷한 관(같으면 눈(神이 머무는 곳) · 코 · 눈썹 · 입 차례)
  const order: OfficeId[] = ['eye', 'nose', 'brow', 'mouth']
  const heroId = order.reduce((best, id) => (offices[id].strength > offices[best].strength + 1e-9 ? id : best), order[0])
  const hero = { ...offices[heroId], office: heroId, title: HERO_TITLE[heroId] }
  const yintang = yintangVerdict(c), philtrum = philtrumVerdict(c), chin = chinVerdict(c)
  const shape = faceShapeOf(c)
  const all = [offices.brow, offices.eye, offices.nose, offices.mouth, yintang, ...(philtrum ? [philtrum] : []), ...(chin ? [chin] : [])]
  const weak = weakOf([offices.brow, yintang, offices.mouth, offices.nose, chin, offices.eye, philtrum, offices.ear].filter((x): x is Verdict => x != null), heroId)
  return {
    shape,
    sanTing: sanTingOf(c),
    offices, yintang, philtrum, chin, hero, weak,
    palace: palaceOf(input.palace, c, hero),
    liuNian: input.age ? liuNianOf(input.age, all) : null,
    qiSe: input.mood ? qiSeOf(input.mood) : null,
    lucky: WUXING_LUCKY[shape.wx],
    closing: { text: '面部如命，氣色如運', src: '冰鑑', reading: '생김새는 타고난 것이고, 얼굴빛은 그때그때의 운이에요. 운은 웃는 얼굴이 만들어요.' },
    measured: Object.values(v).filter((x) => x != null).length,
    noForehead: v.upper == null,
  }
}

const PART_KO: Record<PartId, string> = { eye: '눈', brow: '눈썹', nose: '코', mouth: '입', ear: '귀', yintang: '미간', philtrum: '인중', chin: '턱' }
function weakOf(list: Verdict[], heroId: OfficeId): FaceReport['weak'] {
  const named = (v: Verdict) => ({ part: PART_KO[v.part], name: v.type ? `${v.type.hanja}(${v.type.ko})` : v.label, minus: v.minus! })
  const flagged = list.find((v) => v.weak && v.minus)
  if (flagged) return named(flagged)
  const rest = list.filter((v) => v.minus && v.part !== heroId && v.part !== 'ear')
  if (!rest.length) return null
  return named(rest.reduce((a, b) => (b.strength < a.strength ? b : a)))
}

/** 인화 · 화면이 쓰는 새해 이야기 꼴(reading.ts ReadingStory)로 — 붓글씨 큰 글씨 = 주인공 유형 */
export function faceStoryOf(r: FaceReport) {
  const h = r.hero
  return {
    keyword: h.type?.hanja ?? h.label,
    title: h.title,
    lines: [
      `${h.type ? `${h.type.hanja}(${h.type.ko}) — ` : ''}${h.reading}`,
      `${r.palace.hanja}(${r.palace.ko}) — ${r.palace.reading}`,
      r.liuNian ? r.liuNian.line : r.qiSe ? r.qiSe.reading : r.palace.advice,
    ] as [string, string, string],
    lucky: r.lucky,
    wish: '운은 웃는 얼굴이 만들어요',
  }
}

// ───────── 귀 — AI 가 사진을 보고 고정된 선택지에서 고른다(풀이는 정하지 않는다) ─────────

/** 귀만 고르는 지시문 — 성별 · 나이 · 외모 평가 칸은 아예 없다 */
export const EAR_PROMPT = [
  'You are measuring one thing in a front-facing photo booth photo: the ears of the main (largest, most central) face.',
  'Answer only from what is visible. Do not guess. Do not describe the person.',
  '',
  'Return ONE JSON object, no code block:',
  '{"visible": "clear" | "partly" | "hidden", "height": "above" | "level" | "below" | "unknown", "lobe": "full" | "small" | "unknown"}',
  '- visible: "clear" if at least one ear is fully visible, "partly" if covered by hair or the angle, "hidden" if neither ear can be seen from the front.',
  '- height: where the TOP of the ear sits compared with the EYEBROW line: "above" = clearly higher than the eyebrows, "level" = about the same height, "below" = clearly lower. "unknown" if the top of the ear is not visible.',
  '- lobe: "full" = a clearly thick, rounded, hanging earlobe; "small" = a small or attached earlobe; "unknown" if not visible.',
].join('\n')

export function parseEar(text: string): EarTraits {
  const m = text.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('JSON 이 없습니다.')
  const raw = JSON.parse(m[0]) as Record<string, unknown>
  const visible = raw.visible === 'clear' || raw.visible === 'partly' || raw.visible === 'hidden' ? raw.visible : null
  if (!visible) throw new Error('visible 값이 틀렸습니다.')
  const height = raw.height === 'above' || raw.height === 'level' || raw.height === 'below' ? raw.height : 'unknown'
  const lobe = raw.lobe === 'full' || raw.lobe === 'small' ? raw.lobe : 'unknown'
  return { visible, height, lobe }
}

/** 요청 본문의 기기 측정값 검사 — 아는 이름 · 상식 범위의 숫자만 */
export function readFaceMeasure(raw: unknown): Pick<FaceMeasure, 'values' | 'problems'> | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as { values?: Record<string, unknown>; problems?: unknown }
  if (!r.values || typeof r.values !== 'object') return null
  const values: Measures = {}
  for (const id of Object.keys(FACE_NORMS) as MeasureId[]) {
    const x = r.values[id]
    if (typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 50) values[id] = x
  }
  if (Object.keys(values).length < 6) return null
  const known = ['turned', 'tilted', 'smile', 'mouth-open', 'blink', 'brow-raised', 'no-hairline'] as const
  const problems = Array.isArray(r.problems) ? r.problems.filter((p): p is (typeof known)[number] => (known as readonly string[]).includes(p as string)) : []
  return { values, problems }
}
