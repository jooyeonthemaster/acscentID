// COLOR!(catalog 'color', 2026-12-16 — TONE! 을 바탕으로 한 경기도 행사 프로그램) — TONE! 퍼스널 컬러 영상판 흐름 그대로, 인화물만 행사 「결과지」(세로 · 가로 4×6).
// 결과지 모양은 사용자가 준 목업(2026-12-16 · 세로 960×1440 · 가로 1440×960): 머리띠 · 유형 · 측정 눈금 넷 · 어울리는 색 여덟 · 피할 색 넷 · 스타일 가이드 · 코디 한 줄 · 아래 띠(날짜 · 장소 · QR).
// 행사 이름 · 로고 · 장소는 TONE_EVENT 하나(그림은 public/assets/booth-programs/tone-event/ — 배너 .ai 에서 잘라 냄).
// 순수 데이터 · 함수만(서버 · 브라우저 어디서나). 색 견본 · 색 이름은 TONE!(tone.ts · color-types.ts)과 같은 것 — 화면과 종이가 같은 색을 말한다.

import type { MeasuredDiagnosis } from '@/lib/kiosk/color-rules'
import type { PersonalColorTypeId } from '@/types/analysis'

export const TONE_EVENT_ID = 'color'

/** 행사 정보 — 2026-12-16 주최측 배너(「199.99 AI퍼스털컬러 진단 배너.ai」)에서: 행사명 「스무살까지 0.01, 가능성은 무한대 · 1999」, 로고 「미래가 있다 경기가 있다」 */
export const TONE_EVENT = {
  /** 결과지 맨 위 글자 */
  name: '스무살까지 0.01, 가능성은 무한대',
  /** 행사명(배너 .ai 의 벡터 도형 그대로 — 흰 글씨 · 검은 1999 · 별, 투명 바탕). 결과지는 하늘색 칸 위에, 화면은 하늘색 패널 위에 */
  nameArt: '/assets/booth-programs/tone-event/event-name.svg',
  /** 첫 화면에서 짜 맞추는 행사명 조각 폴더 — name-line1(스무살까지 0.01,) · name-line2(가능성은 무한대) · name-1999 · name-star(.ai 벡터, tosvg.py) */
  nameParts: '/assets/booth-programs/tone-event',
  /** 로고(배너 .ai 벡터 그대로 — 흰색 · 투명 바탕) */
  logo: '/assets/booth-programs/tone-event/logo.svg',
  /** 배너 바탕색(ColorSync 로 그린 배너에서 잰 값) — 결과지의 행사명 칸 */
  sky: '#33a6d7',
  kicker: 'AI PERSONAL COLOR',
}

export type ToneScores = MeasuredDiagnosis['scores']

export interface ToneCardType {
  /** 영문 유형 이름(결과지) */
  en: string
  chips: [string, string]
  /** 유형 한 줄 — 두 줄 안 */
  line: string
  /** 대표 색(사진 배경, best[four[0]])의 영문 이름 */
  heroEn: string
  lip: { colors: string[]; label: string }
  blush: { colors: string[]; label: string }
  hair: { colors: string[]; label: string }
  metal: { colors: string[]; label: string }
  outfit: { colors: [string, string, string]; label: string; note: string }
  /** 잰 값이 없을 때(AI 가 유형을 고른 손님) 눈금을 둘 자리 — 숫자는 '—' 로 쓴다 */
  typical: { warmth: number; brightness: number; clarity: number; contrast: number }
}

const WARM = 'WARM 웜톤', COOL = 'COOL 쿨톤'
const LIGHT = 'LIGHT 고명도', BRIGHT = 'BRIGHT 고채도', MUTE = 'MUTE 톤다운', DEEP = 'DEEP 저명도'

export const TONE_CARD: Record<PersonalColorTypeId, ToneCardType> = {
  'spring-light': {
    en: 'LIGHT SPRING', chips: [WARM, LIGHT], line: '맑고 가벼운 파스텔이 얼굴에 생기를 더하는 타입이에요', heroEn: 'CORAL PEACH',
    lip: { colors: ['#F4A08A', '#F7B0A0', '#F28C7E'], label: '살구 · 피치코랄' },
    blush: { colors: ['#F9B9A3', '#FFC7B8'], label: '피치 · 연코랄' },
    hair: { colors: ['#B98552', '#9C7350'], label: '꿀빛 · 밀크브라운' },
    metal: { colors: ['#D9B66A'], label: '샴페인 골드' },
    outfit: { colors: ['#F7E7CE', '#FFD9B8', '#A8E0D1'], label: '아이보리 블라우스 + 민트 스커트', note: '파스텔 라이트 톤' },
    typical: { warmth: 68, brightness: 78, clarity: 35, contrast: 40 },
  },
  'spring-bright': {
    en: 'BRIGHT SPRING', chips: [WARM, BRIGHT], line: '선명하고 맑은 색이 눈빛까지 살려 주는 타입이에요', heroEn: 'CORAL RED',
    lip: { colors: ['#F2553F', '#FF6A5C', '#E8434F'], label: '코랄레드 · 오렌지레드' },
    blush: { colors: ['#FF8A6E', '#FF9E80'], label: '코랄 · 탠저린' },
    hair: { colors: ['#6B3E22', '#9A5A2E'], label: '초콜릿 · 오렌지브라운' },
    metal: { colors: ['#E2B84A'], label: '유광 옐로 골드' },
    outfit: { colors: ['#FFF1D6', '#FF6F4E', '#3F7FE0'], label: '크림 셔츠 + 코랄 니트', note: '선명한 포인트 컬러' },
    typical: { warmth: 72, brightness: 62, clarity: 72, contrast: 78 },
  },
  'summer-light': {
    en: 'LIGHT SUMMER', chips: [COOL, LIGHT], line: '물에 푼 듯 연하고 시원한 색이 피부를 맑게 하는 타입이에요', heroEn: 'ROSE PINK',
    lip: { colors: ['#E8A0B4', '#F0B3C4', '#D98AA3'], label: '로즈핑크 · 베이비핑크' },
    blush: { colors: ['#F2B8CB', '#E7B6D4'], label: '로즈 · 라벤더핑크' },
    hair: { colors: ['#8A7566', '#9B7B74'], label: '애쉬 · 로즈브라운' },
    metal: { colors: ['#C9CDD3'], label: '무광 실버' },
    outfit: { colors: ['#F9F0F5', '#BFD9F2', '#F4C2D7'], label: '라일락 화이트 셔츠 + 하늘색 팬츠', note: '쿨 파스텔 톤온톤' },
    typical: { warmth: 30, brightness: 80, clarity: 32, contrast: 40 },
  },
  'summer-mute': {
    en: 'SOFT SUMMER', chips: [COOL, MUTE], line: '회색 한 겹 얹은 차분한 색이 분위기를 깊게 하는 타입이에요', heroEn: 'DUSTY BLUE',
    lip: { colors: ['#B97C88', '#C48B90', '#A86E7D'], label: '말린장미 · 모브' },
    blush: { colors: ['#D3A3A8', '#C4A0B4'], label: '더스티핑크 · 모브' },
    hair: { colors: ['#6F625A', '#857A70'], label: '애쉬 · 그레이지브라운' },
    metal: { colors: ['#D4A59A'], label: '로즈 골드' },
    outfit: { colors: ['#E5E0E6', '#9DB4C0', '#B8A9C9'], label: '펄 그레이 니트 + 더스티 블루 팬츠', note: '그레이시 톤온톤' },
    typical: { warmth: 32, brightness: 55, clarity: 25, contrast: 42 },
  },
  'autumn-mute': {
    en: 'SOFT AUTUMN', chips: [WARM, MUTE], line: '톤다운된 어스 컬러가 부드럽게 감싸 주는 타입이에요', heroEn: 'CAMEL',
    lip: { colors: ['#C07A62', '#A8654F', '#C8806A'], label: '로즈베이지 · 말린코랄' },
    blush: { colors: ['#C98A6E', '#D9A089'], label: '테라코타 · 누드피치' },
    hair: { colors: ['#6B5A3A', '#5A4535'], label: '올리브 · 매트브라운' },
    metal: { colors: ['#C2A26A'], label: '무광 앤틱 골드' },
    outfit: { colors: ['#C9A27E', '#EDE0C8', '#A67B5B'], label: '카멜 니트 + 에크루 팬츠', note: '어스 컬러 톤온톤' },
    typical: { warmth: 75, brightness: 48, clarity: 25, contrast: 40 },
  },
  'autumn-deep': {
    en: 'DEEP AUTUMN', chips: [WARM, DEEP], line: '진하고 묵직한 색일수록 이목구비가 또렷해지는 타입이에요', heroEn: 'RUST',
    lip: { colors: ['#8B2F2A', '#7A3B2E', '#A0402F'], label: '브릭레드 · 초콜릿' },
    blush: { colors: ['#B5614A', '#A65A3E'], label: '테라코타 · 브릭' },
    hair: { colors: ['#3E2A1E', '#6A3A1E'], label: '다크초콜릿 · 오렌지브라운' },
    metal: { colors: ['#B08D4A'], label: '앤틱 골드' },
    outfit: { colors: ['#3B2F2F', '#C68E17', '#1F4E4A'], label: '에스프레소 재킷 + 머스터드 니트', note: '깊은 어스 톤' },
    typical: { warmth: 78, brightness: 25, clarity: 50, contrast: 55 },
  },
  'winter-bright': {
    en: 'BRIGHT WINTER', chips: [COOL, BRIGHT], line: '선명한 원색과 흑백이 얼굴을 또렷하게 세우는 타입이에요', heroEn: 'MAGENTA',
    lip: { colors: ['#E0115F', '#D10A3C', '#E0398F'], label: '트루레드 · 푸시아' },
    blush: { colors: ['#E85A8E', '#F07AA8'], label: '푸시아 · 쿨핑크' },
    hair: { colors: ['#141824', '#2A2A30'], label: '블루블랙 · 흑발' },
    metal: { colors: ['#D7DCE2'], label: '유광 실버' },
    outfit: { colors: ['#111111', '#FFFFFF', '#E4007C'], label: '블랙 재킷 + 마젠타 이너', note: '흑백 + 원색 포인트' },
    typical: { warmth: 28, brightness: 65, clarity: 62, contrast: 80 },
  },
  'winter-deep': {
    en: 'DEEP WINTER', chips: [COOL, DEEP], line: '밤하늘처럼 짙은 색이 눈빛을 단단히 받쳐 주는 타입이에요', heroEn: 'MIDNIGHT NAVY',
    lip: { colors: ['#7A1838', '#8B0A1A', '#5E1A3A'], label: '플럼 · 체리와인' },
    blush: { colors: ['#A8455E', '#9A4A6A'], label: '베리 · 플럼' },
    hair: { colors: ['#121214', '#2A2A30'], label: '흑발 · 다크애쉬' },
    metal: { colors: ['#E5E4E2'], label: '플래티넘 실버' },
    outfit: { colors: ['#0B1F4B', '#F5F5F7', '#4A0E2E'], label: '네이비 코트 + 스노 화이트 셔츠', note: '깊은 쿨 톤' },
    typical: { warmth: 25, brightness: 30, clarity: 45, contrast: 60 },
  },
}

/** 눈금에 쓸 값 — 잰 값이 이 유형 쪽(웜/쿨)과 맞을 때만. 아니면 null(결과지는 '—' + 유형 자리) */
export function cardScores(measured: MeasuredDiagnosis | null, typeId: PersonalColorTypeId): ToneScores | null {
  if (!measured) return null
  if (measured.typeId === typeId) return measured.scores
  const warm = typeId.startsWith('spring') || typeId.startsWith('autumn')
  return measured.typeId === null && (measured.undertone === 'warm') === warm ? measured.scores : null
}

/** 결과지 번호(NO.0027) — 이 기기에서 낸 결과 차례. 저장소를 못 쓰면 시각으로 */
export function nextSerial(): number {
  try {
    const key = `booth:${TONE_EVENT_ID}:serial`
    const n = (Number(window.localStorage.getItem(key)) || 0) + 1
    window.localStorage.setItem(key, String(n))
    return n
  } catch {
    return (Date.now() / 1000) % 10000 | 0
  }
}

/**
 * COLOR! AI 「베스트 컬러 화보」(2026-12-16 사용자 — 「그냥 옷 색만 바꾼 거잖아」): 찍은 첫 컷의 나를 그 유형의 옷 · 배경 · 조명으로 다시 찍은 사진 한 장.
 * 결과지 아치 사진 · 화면 결과지에 쓴다. 옷은 결과지 코디 띠(outfit)와 같은 차림, 배경은 대표 색(heroEn)을 옅게 깐 스튜디오 천.
 */
export const TONE_PORTRAIT: Record<PersonalColorTypeId, { outfit: string; backdrop: string; lip: string; light: string }> = {
  'spring-light': { outfit: 'a soft ivory blouse with a light peach knit cardigan', backdrop: 'pale coral peach (#F6C9AE)', lip: 'sheer peach coral', light: 'bright, airy, warm daylight' },
  'spring-bright': { outfit: 'a cream collared shirt under a vivid coral-red knit sweater', backdrop: 'clear warm coral (#F79A80)', lip: 'coral red', light: 'crisp, bright, warm light with clean highlights' },
  'summer-light': { outfit: 'a lilac-white shirt with a powder-blue knit vest', backdrop: 'soft cool rose pink (#EBC3D1)', lip: 'sheer rose pink', light: 'soft, cool, diffused daylight' },
  'summer-mute': { outfit: 'a pearl-grey fine knit sweater with a dusty-blue scarf', backdrop: 'muted dusty blue (#A9BCC9)', lip: 'dried rose mauve', light: 'soft, cool, overcast-like diffused light' },
  'autumn-mute': { outfit: 'a camel fine-gauge knit sweater over an ecru top', backdrop: 'warm muted camel beige (#CDAE8D)', lip: 'rosy beige', light: 'soft, warm, golden-hour diffused light' },
  'autumn-deep': { outfit: 'an espresso-brown tailored jacket over a mustard knit', backdrop: 'deep warm rust (#9C4F32)', lip: 'brick red', light: 'rich, warm, moody studio light' },
  'winter-bright': { outfit: 'a sharp black jacket over a vivid magenta top', backdrop: 'clean cool magenta pink (#D63C8C)', lip: 'true cool red', light: 'crisp, high-contrast, cool studio light' },
  'winter-deep': { outfit: 'a midnight-navy coat over a snow-white shirt', backdrop: 'deep midnight navy (#1E2C55)', lip: 'plum wine', light: 'high-contrast, cool, dramatic studio light' },
}

export function tonePortraitPrompt(typeId: PersonalColorTypeId): string {
  const p = TONE_PORTRAIT[typeId], card = TONE_CARD[typeId]
  return [
    `A professional personal-color consultation portrait of the SAME person shown in the input photo, styled in their best colors as a "${card.en}" personal color type.`,
    `Outfit: ${p.outfit}, well-fitted, premium natural fabric, no logos or patterns.`,
    `Background: a seamless matte studio backdrop in ${p.backdrop}, smooth and even, nothing else in the background.`,
    `Lighting: ${p.light}, flattering beauty lighting on the face, soft catchlights in the eyes.`,
    // 12/17 품질 점검 — 7세 아이에게 진한 자주색 립스틱이 칠해졌다. 나이를 먼저 보고, 아이 · 청소년은 화장을 아예 하지 않는다
    `Grooming: first judge the person's age from the photo. If the person looks like a child or a teenager (under about 19): absolutely NO makeup of any kind — no lipstick, no lip tint, no blush, no eye makeup — keep their own bare natural lip color exactly as in the photo, and dress them in an age-appropriate version of the outfit. If the person is an adult woman: light natural makeup with a soft, sheer ${p.lip} lip, never heavy or dark. If the person is an adult man: no visible makeup, natural lip color. Everyone keeps clean, healthy skin with real skin texture.`,
    'Framing: head-and-shoulders to chest-up, the person centered and facing the camera, head fully in frame with some space above, vertical 3:4 portrait.',
    "IDENTITY IS THE TOP PRIORITY: keep the person's exact face — face shape, eyes, eyelids, eyebrows, nose, mouth, skin tone, moles, age and gender — and the same hairstyle, hair length and hair color, glasses if any. It must be unmistakably the same real person, not a look-alike, not beautified into someone else. Children must stay children.",
    'Photorealistic high-end magazine-quality photograph, 85mm lens, sharp focus on the eyes, natural colors. No text, no letters, no watermark, no frame.',
  ].join(' ')
}
