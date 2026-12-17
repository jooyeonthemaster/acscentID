// TONE! 퍼스널 컬러(포토부스 영상판, 2026-12-14) — 유형 이름 · 색 이름 · 미리 쓴 풀이, 네 컷 측정값 모으기. 화면 · 서버가 같이 읽는다(브라우저에서 돌아가는 순수 함수만).
// 유형은 기기가 네 컷에서 잰 피부 · 머리카락 색으로 정하고(color-rules.ts — 사이트 공통 규칙), AI 는 그 유형의 풀이 글만 쓴다(/api/photobooth/tone).
// AI 가 늦거나 실패하면 이 파일의 문장을 쓴다. 색 견본 · 색 이름은 늘 고정(color-types.ts 팔레트와 같은 차례).

import type { ColorMeasure } from '@/lib/kiosk/garment-core'
import type { ColorAnalysisResult, PersonalColorTypeId, SeasonType } from '@/types/analysis'

export interface ToneStory {
  /** 한 줄 별명 */
  title: string
  summary: string
  makeup: string
  hair: string
  fashion: string
  accessory: string
}

export interface ToneType extends ToneStory {
  id: PersonalColorTypeId
  season: SeasonType
  ko: string
  en: string
  /** personalColorType(id).best · avoid 와 같은 차례 */
  bestNames: string[]
  avoidNames: string[]
  /** 네 컷 배경으로 쓰는 색 — best 안의 번호 넷. 사람이 돋보이고 서로 다른 느낌인 것 */
  four: [number, number, number, number]
}

export const TONE_TYPES: Record<PersonalColorTypeId, ToneType> = {
  'spring-light': {
    id: 'spring-light', season: 'spring', ko: '봄 라이트', en: 'Spring Light',
    title: '아침 햇살을 머금은 복숭아빛', summary: '노란 기가 은은하게 도는 밝은 톤이에요. 맑고 가벼운 파스텔이 얼굴에 생기를 더하고, 너무 어둡거나 탁한 색은 빛을 가려요.',
    bestNames: ['살구', '코랄 피치', '베이비 핑크', '버터 크림', '연두', '민트', '아이보리', '허니 오렌지'], avoidNames: ['새까만 검정', '짙은 보라', '먹회색', '와인'],
    makeup: '피치 · 코랄 블러셔를 얇게, 입술은 투명한 살구빛으로 마무리해 보세요.', hair: '밝은 꿀빛 브라운이나 부드러운 밀크 브라운이 잘 어울려요.',
    fashion: '아이보리를 바탕에 두고 살구나 민트를 한 가지만 더해 보세요.', accessory: '가는 골드나 진주처럼 작고 반짝이는 것이 좋아요.',
    four: [1, 5, 3, 2],
  },
  'spring-bright': {
    id: 'spring-bright', season: 'spring', ko: '봄 브라이트', en: 'Spring Bright',
    title: '한낮처럼 또렷한 햇빛', summary: '따뜻한 기운에 또렷한 대비가 더해진 톤이에요. 선명하고 맑은 색을 만나면 눈빛까지 살아나고, 회색이 섞인 색은 힘을 빼요.',
    bestNames: ['코랄 레드', '탠저린', '해바라기 노랑', '애플 그린', '터키석', '핫 코랄 핑크', '크림', '선명한 파랑'], avoidNames: ['쿨 그레이', '탁한 자주', '차콜', '회청색'],
    makeup: '코랄 레드 립 하나로 포인트를 주고, 눈가는 깨끗하게 비워 보세요.', hair: '윤기 있는 초콜릿 브라운이나 오렌지 브라운이 잘 어울려요.',
    fashion: '크림색 바탕에 선명한 색을 한 벌로 크게 써 보세요.', accessory: '반짝이는 골드, 색이 있는 비즈가 잘 어울려요.',
    four: [0, 4, 2, 5],
  },
  'summer-light': {
    id: 'summer-light', season: 'summer', ko: '여름 라이트', en: 'Summer Light',
    title: '물안개 위로 번지는 연한 빛', summary: '분홍 기가 은은하게 도는 밝은 톤이에요. 물에 푼 듯 연하고 시원한 색이 피부를 맑게 보여 주고, 노란 기가 강한 색은 무거워 보여요.',
    bestNames: ['로즈 핑크', '라벤더', '하늘색', '아쿠아 민트', '라일락 화이트', '모브 핑크', '페리윙클', '실버 그레이'], avoidNames: ['오렌지 브라운', '머스터드', '새까만 검정', '밤색'],
    makeup: '로즈 핑크 블러셔와 맑은 장밋빛 립을 얇게 얹어 보세요.', hair: '애쉬 브라운이나 부드러운 로즈 브라운이 잘 어울려요.',
    fashion: '흰색 대신 라일락 화이트를, 남색 대신 하늘색을 골라 보세요.', accessory: '무광 실버와 작은 진주가 잘 어울려요.',
    four: [0, 2, 1, 3],
  },
  'summer-mute': {
    id: 'summer-mute', season: 'summer', ko: '여름 뮤트', en: 'Summer Mute',
    title: '비 갠 저녁의 차분한 안개', summary: '시원한 기운에 회색이 한 겹 얹힌 차분한 톤이에요. 채도를 낮춘 색끼리 이어 입으면 분위기가 깊어지고, 쨍한 원색은 얼굴보다 먼저 보여요.',
    bestNames: ['라벤더 그레이', '더스티 블루', '로즈 베이지', '세이지 그레이', '블루 그레이', '더스티 핑크', '슬레이트 블루', '펄 그레이'], avoidNames: ['형광 오렌지', '샛노랑', '쨍한 초록', '새까만 검정'],
    makeup: '말린 장미나 모브 톤으로 눈과 입술을 비슷하게 맞춰 보세요.', hair: '애쉬 브라운, 그레이지 브라운이 잘 어울려요.',
    fashion: '비슷한 밝기의 회색 섞인 색을 두 가지 겹쳐 보세요.', accessory: '무광 실버나 로즈 골드가 차분하게 어울려요.',
    four: [1, 0, 5, 3],
  },
  'autumn-mute': {
    id: 'autumn-mute', season: 'autumn', ko: '가을 뮤트', en: 'Autumn Mute',
    title: '마른 들꽃 위에 앉은 오후', summary: '노란 기가 부드럽게 가라앉은 편안한 톤이에요. 흙과 나뭇잎에서 온 색이 얼굴선을 부드럽게 감싸고, 차갑고 쨍한 색은 겉돌아요.',
    bestNames: ['카멜', '카키 베이지', '모카', '올리브', '샌드 오렌지', '테라코타 핑크', '세이지', '에크루'], avoidNames: ['핫 핑크', '형광 파랑', '새하얀 흰색', '새까만 검정'],
    makeup: '누드 베이지와 테라코타로 은은하게 음영을 넣어 보세요.', hair: '부드러운 카키 브라운이나 헤이즐넛 브라운이 잘 어울려요.',
    fashion: '에크루와 카멜을 바탕에 두고 올리브를 더해 보세요.', accessory: '무광 골드나 나무, 가죽 소재가 잘 어울려요.',
    four: [0, 3, 5, 6],
  },
  'autumn-deep': {
    id: 'autumn-deep', season: 'autumn', ko: '가을 딥', en: 'Autumn Deep',
    title: '노을이 짙게 물든 숲', summary: '따뜻하고 깊이 있는 톤이에요. 진하고 묵직한 색을 입을수록 이목구비가 또렷해지고, 아주 연한 파스텔은 힘이 빠져 보여요.',
    bestNames: ['초콜릿', '시에나', '러스트', '딥 올리브', '브릭 레드', '머스터드 골드', '딥 틸', '에스프레소'], avoidNames: ['연분홍', '연하늘', '연보라', '라벤더'],
    makeup: '브릭 레드나 초콜릿 립으로 깊이를 주고 골드 펄을 살짝 더해 보세요.', hair: '다크 초콜릿이나 짙은 오렌지 브라운이 잘 어울려요.',
    fashion: '짙은 갈색에 머스터드나 딥 틸을 겹쳐 보세요.', accessory: '앤티크 골드, 호박색 보석이 잘 어울려요.',
    four: [2, 6, 5, 4],
  },
  'winter-bright': {
    id: 'winter-bright', season: 'winter', ko: '겨울 브라이트', en: 'Winter Bright',
    title: '눈밭 위에 켜진 네온', summary: '시원한 기운에 강한 대비가 있는 톤이에요. 선명한 원색과 흑백이 얼굴을 또렷하게 세우고, 누런 베이지는 빛을 흐려요.',
    bestNames: ['마젠타', '로열 블루', '에메랄드', '순백', '블랙', '트루 레드', '바이올렛', '아이시 시안'], avoidNames: ['카멜', '오렌지 브라운', '카키 베이지', '누런 베이지'],
    makeup: '선명한 레드나 푸시아 립 하나면 충분해요. 나머지는 깨끗하게 비워 보세요.', hair: '블루 블랙이나 윤기 있는 흑발이 잘 어울려요.',
    fashion: '흑백을 바탕에 두고 선명한 색 하나를 크게 써 보세요.', accessory: '반짝이는 실버, 투명한 큐빅이 잘 어울려요.',
    four: [0, 1, 2, 6],
  },
  'winter-deep': {
    id: 'winter-deep', season: 'winter', ko: '겨울 딥', en: 'Winter Deep',
    title: '별이 가장 잘 보이는 밤', summary: '차갑고 깊은 톤이에요. 밤하늘처럼 짙은 색이 눈빛을 단단하게 받쳐 주고, 노란 기가 도는 연한 색은 흐릿해 보여요.',
    bestNames: ['미드나이트 네이비', '버건디 플럼', '딥 그린', '딥 퍼플', '블랙', '체리 와인', '스노 화이트', '스틸 그레이'], avoidNames: ['살구 오렌지', '누런 베이지', '연한 복숭아', '연두'],
    makeup: '플럼이나 체리 와인 립으로 또렷하게, 눈가는 짙은 회색으로 정리해 보세요.', hair: '자연 흑발이나 다크 애쉬가 잘 어울려요.',
    fashion: '네이비와 스노 화이트처럼 밝기 차이가 큰 조합이 좋아요.', accessory: '플래티넘이나 실버처럼 차가운 금속이 잘 어울려요.',
    four: [0, 5, 2, 3],
  },
}

export const SEASON_KO: Record<SeasonType, string> = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const r1 = (v: number) => Math.round(v * 10) / 10

/** 네 컷에서 잰 값 → 하나로(채널마다 가운데 값) — 한 컷이 표정 · 그늘로 튀어도 유형이 흔들리지 않게. 잰 컷이 없으면 null */
export function mergeMeasures(list: (ColorMeasure | null | undefined)[]): ColorMeasure | null {
  const ok = list.filter((m): m is ColorMeasure => Boolean(m))
  if (!ok.length) return null
  const lab = (v: { L: number; a: number; b: number }[]) => ({ L: r1(median(v.map((x) => x.L))), a: r1(median(v.map((x) => x.a))), b: r1(median(v.map((x) => x.b))) })
  const hairs = ok.flatMap((m) => (m.hair ? [m.hair] : []))
  return { skin: lab(ok.map((m) => m.skin)), hair: hairs.length ? lab(hairs) : null, skinShare: median(ok.map((m) => m.skinShare)), hairShare: median(ok.map((m) => m.hairShare)) }
}

/** CIELAB(D65) → #rrggbb — 진단 화면이 실제로 잰 피부 · 머리카락 색을 칩으로 보여 준다 */
export function labToHex({ L, a, b }: { L: number; a: number; b: number }): string {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200
  const inv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787)
  const X = 0.95047 * inv(fx), Y = inv(fy), Z = 1.08883 * inv(fz)
  const rgb = [3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.204 * Y + 1.057 * Z]
  return `#${rgb.map((c) => { const v = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0') }).join('')}`
}

/** 너무 길거나 말투가 다르면(합니다체 — 화면은 모두 해요체) null */
const clip = (v: string, max: number) => { const t = v.replace(/\s+/g, ' ').trim(); return t.length <= max && !/니다/.test(t) ? t : null }

/** AI 결과 → 화면 · 인화에 쓰는 글. 칸마다 너무 길거나 비면 미리 쓴 문장(칸을 넘치는 글을 자르지 않는다) */
export function storyFrom(result: ColorAnalysisResult): ToneStory {
  const d = result.colorDiagnosis, base = TONE_TYPES[d.typeId]
  return {
    title: clip(d.title, 20) || base.title,
    summary: clip(d.summary, 150) || base.summary,
    makeup: clip(d.styling.makeup, 72) || base.makeup,
    hair: clip(d.styling.hair, 72) || base.hair,
    fashion: clip(d.styling.fashion, 72) || base.fashion,
    accessory: clip(d.styling.accessory, 72) || base.accessory,
  }
}
