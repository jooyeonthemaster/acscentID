// 펀그라운드 COLOR! 화보 콘셉트 · 추천 색(2026-12-17 사용자 지시 — 「생성되는 종류가 많으면 좋겠다」 · 「색도 좀 늘리면 어때」).
// 유형 8 × 추천 색 6~7(모두 53색) × 콘셉트 6. 한 손님에게는 색 하나 · 사진 한 장만 만든다(비용 그대로).
// - 추천 색은 그 유형의 어울리는 색 여덟(color-types.ts best)에서 흰 · 검정 · 크림 · 은회색처럼 사진이 심심해지는 무채색을 뺀 것. 진단은 유형까지만 하고,
//   유형 안에서는 손님마다 돌아가며 고른다(잰 값으로 고르는 것이 아니다). 같은 손님이 다시 찍어 같은 유형이 나오면 색은 그대로, 콘셉트만 바뀐다.
// - 어느 콘셉트든 추천 색이 옷이나 배경에 크게 들어가고, 나머지 색도 그 유형 팔레트 안에서만 고른다.
// - 대표 색(tone.ts four[0]) + studio 는 수원 행사 COLOR! 화보와 같은 지시문. 얼굴 · 나이 · 화장 규칙은 모두 tone-event.ts tonePortraitPrompt 것.
// - 12/18 수원 COLOR! 배포 동결(tone-event.ts 등 수원 파일은 고치지 않는다) — 수원 지시문을 그대로 받아 옷 · 배경 · 조명 문장만 여기서 바꿔 끼운다.

import { TONE_TYPES } from '@/lib/booth/programs/tone'
import { TONE_PORTRAIT, tonePortraitPrompt } from '@/lib/booth/programs/tone-event'
import { personalColorType } from '@/lib/kiosk/color-types'
import type { PersonalColorTypeId } from '@/types/analysis'

export const FG_LOOKS = ['studio', 'tonal', 'block', 'paper', 'daylight', 'outdoor'] as const
export type FgLookId = (typeof FG_LOOKS)[number]

/** 화면에 보이는 콘셉트 이름 */
export const FG_LOOK_NAMES: Record<FgLookId, string> = {
  studio: '스튜디오', tonal: '톤온톤', block: '컬러 블록', paper: '페이퍼 아트', daylight: '햇살 창가', outdoor: '야외',
}

interface TypeLook {
  /** 팔레트 best 차례대로 색의 영어 이름 — null 은 추천 색으로 쓰지 않는 무채색 */
  colors: (string | null)[]
  /** 받쳐 입는 옷 색 */
  neutral: string
  /** 톤온톤 배경 — 추천 색에 흰색을 섞는 정도(진한 유형은 조금만) */
  tint: number
  studio: (color: string) => string
  /** 종이 세트의 모양 */
  paper: string
  wall: string
  outer: string
  place: string
  light: { studio: string; sun: string; out: string }
}

const TYPE_LOOKS: Record<PersonalColorTypeId, TypeLook> = {
  'spring-light': {
    colors: ['light apricot', 'coral peach', 'baby pink', 'butter yellow', 'soft light green', 'fresh mint', null, 'honey orange'],
    neutral: 'soft ivory', tint: 0.4, studio: (c) => `a soft ivory shirt with a ${c} knit cardigan`,
    paper: 'big layered paper flowers', wall: 'a cream plaster wall', outer: 'light windbreaker',
    place: 'a spring park with pale blossoms and fresh light-green leaves',
    light: { studio: 'bright, airy, warm soft light', sun: 'gentle warm morning sunlight', out: 'bright, airy spring daylight' },
  },
  'spring-bright': {
    colors: ['coral red', 'tangerine orange', 'sunflower yellow', 'apple green', 'turquoise', 'hot coral pink', null, 'clear vivid blue'],
    neutral: 'warm cream', tint: 0.3, studio: (c) => `a cream collared shirt under a ${c} knit sweater`,
    paper: 'big simple paper suns, circles and waves', wall: 'a warm cream plaster wall', outer: 'varsity jacket with cream sleeves and no letters or patches',
    place: 'a sunny flower field under a clear blue sky',
    light: { studio: 'crisp, bright, warm light', sun: 'clear, warm late-morning sunlight', out: 'crisp, sunny spring daylight' },
  },
  'summer-light': {
    colors: ['rose pink', 'pale lavender', 'powder sky blue', 'aqua mint', null, 'mauve pink', 'periwinkle blue', null],
    neutral: 'lilac white', tint: 0.4, studio: (c) => `a lilac-white shirt with a ${c} knit vest`,
    paper: 'fluffy layered paper clouds', wall: 'a cool white plaster wall', outer: 'light windbreaker',
    place: 'a garden of pale hydrangeas',
    light: { studio: 'soft, cool, diffused daylight', sun: 'soft, cool morning light', out: 'soft, cool early-summer daylight' },
  },
  'summer-mute': {
    colors: ['lavender grey', 'dusty blue', 'rose beige', 'sage grey', 'blue grey', 'dusty pink', 'slate blue', null],
    neutral: 'pearl grey', tint: 0.35, studio: (c) => `a pearl-grey collared shirt under a ${c} fine knit sweater`,
    paper: 'layered paper hills and a round paper moon', wall: 'a pale grey plaster wall', outer: 'overshirt jacket',
    place: 'a quiet misty seaside with grey-blue water and pale sky',
    light: { studio: 'soft, cool, diffused light', sun: 'soft, cool, hazy morning light', out: 'soft overcast daylight' },
  },
  'autumn-mute': {
    colors: ['camel', 'khaki beige', 'mocha brown', 'olive green', 'sand orange', 'terracotta pink', 'muted sage', null],
    neutral: 'ecru', tint: 0.35, studio: (c) => `a ${c} fine-gauge knit sweater over an ecru top`,
    paper: 'big layered paper leaves', wall: 'a warm beige plaster wall', outer: 'corduroy jacket',
    place: 'a field of pale reeds in early autumn',
    light: { studio: 'soft, warm, diffused light', sun: 'soft, golden late-afternoon sunlight', out: 'soft golden-hour light' },
  },
  'autumn-deep': {
    colors: ['chocolate brown', 'sienna', 'deep rust', 'deep olive green', 'brick red', 'mustard gold', 'deep teal', null],
    neutral: 'warm cream', tint: 0.18, studio: (c) => `an espresso-brown tailored jacket over a ${c} knit`,
    paper: 'big layered paper autumn leaves', wall: 'a warm terracotta-beige plaster wall', outer: 'field jacket',
    place: 'a forest path of red and golden autumn trees',
    light: { studio: 'rich, warm studio light with the face clearly lit', sun: 'golden, warm late-afternoon sunlight', out: 'rich, warm autumn light with the face clearly lit' },
  },
  'winter-bright': {
    colors: ['vivid magenta', 'royal blue', 'emerald green', null, null, 'true red', 'vivid violet', 'icy cyan'],
    neutral: 'pure white', tint: 0.3, studio: (c) => `a sharp black jacket over a ${c} top`,
    paper: 'bold paper circles, stripes and zigzags', wall: 'a pure white plaster wall', outer: 'padded jacket',
    place: 'a city street at blue hour with colorful light bokeh',
    light: { studio: 'crisp, cool, bright studio light', sun: 'clear, cool, high-contrast daylight', out: 'cool evening light with the face clearly and evenly lit' },
  },
  'winter-deep': {
    colors: ['midnight navy', 'burgundy plum', 'deep green', 'deep purple', null, 'cherry wine red', null, 'steel grey'],
    neutral: 'snow white', tint: 0.18, studio: (c) => `a ${c} coat over a snow-white shirt`,
    paper: 'layered paper clouds, a crescent moon and simple stars', wall: 'a cool light-grey plaster wall', outer: 'duffle coat',
    place: 'a snowy pine forest under a deep blue evening sky',
    light: { studio: 'cool studio light with the face clearly lit', sun: 'clear, cool winter daylight', out: 'cool winter light with the face clearly and evenly lit' },
  },
}

/** 흰색을 amount(0~1)만큼 섞은 색 */
function tint(hex: string, amount: number): string {
  return `#${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(v + (255 - v) * amount).toString(16).padStart(2, '0') }).join('')}`.toUpperCase()
}

/** 추천 색으로 쓰는 팔레트 자리 — 대표 색(four[0])이 맨 앞 */
export function fgHeroes(typeId: PersonalColorTypeId): number[] {
  const first = TONE_TYPES[typeId].four[0]
  return [first, ...TYPE_LOOKS[typeId].colors.flatMap((c, i) => (c && i !== first ? [i] : []))]
}

export const isFgLook = (value: unknown): value is FgLookId => FG_LOOKS.includes(value as FgLookId)

interface FgScene { outfit: string; background: string; light: string }

function sceneOf(typeId: PersonalColorTypeId, look: FgLookId, hero: number): FgScene {
  const t = TYPE_LOOKS[typeId], best = personalColorType(typeId).best, heroes = fgHeroes(typeId)
  const pairAt = heroes[(heroes.indexOf(hero) + 2) % heroes.length]
  const c = `${t.colors[hero]} (${best[hero]})`, pair = `${t.colors[pairAt]} (${best[pairAt]})`
  const studio = (hex: string) => `a seamless matte studio backdrop in ${hex}, smooth and even, nothing else in the background`
  switch (look) {
    // 옷이나 배경에서 가장 눈에 띄는 색이 늘 추천 색이게 — 짝 색(pair)은 컬러 블록 벽 반쪽에만
    case 'studio': return { outfit: t.studio(c), background: studio(`${c}`), light: t.light.studio }
    case 'tonal': return { outfit: `a ${c} hoodie`, background: `${studio(`a lighter shade of the same color, ${tint(best[hero], t.tint)}`)}, tone on tone with the outfit`, light: t.light.studio }
    case 'block': return { outfit: `a ${c} sweatshirt`, background: `a clean color-block studio wall split vertically into two large flat areas, ${t.neutral} on one side and ${pair} on the other`, light: `${t.light.studio}, even across the frame` }
    case 'paper': return { outfit: `a ${c} collared shirt under a ${t.neutral} knit sweater`, background: `a handmade paper-craft set filling the wall behind: ${t.paper}, mostly in ${c} with a few ${t.neutral} pieces`, light: t.light.studio }
    case 'daylight': return { outfit: `a ${c} zip-up track jacket over a ${t.neutral} T-shirt`, background: `${t.wall} with window-shaped light falling across it`, light: t.light.sun }
    case 'outdoor': return { outfit: `a ${c} ${t.outer} over a ${t.neutral} knit`, background: `${t.place}, softly out of focus, no other people, no signs`, light: t.light.out }
  }
}

/** 수원 지시문(tonePortraitPrompt)의 옷 · 배경 · 조명 문장만 바꾼다. 수원 문장이 바뀌어 못 찾으면 바로 오류(시험에서 잡힌다) */
function withScene(typeId: PersonalColorTypeId, scene: FgScene): string {
  const p = TONE_PORTRAIT[typeId]
  const swaps: [string, string][] = [
    [`Outfit: ${p.outfit},`, `Outfit: ${scene.outfit},`],
    [`Background: a seamless matte studio backdrop in ${p.backdrop}, smooth and even, nothing else in the background.`, `Background: ${scene.background}.`],
    [`Lighting: ${p.light},`, `Lighting: ${scene.light},`],
  ]
  return swaps.reduce((text, [from, to]) => {
    if (text.split(from).length !== 2) throw new Error(`funground color prompt: 수원 지시문에서 「${from.slice(0, 40)}」을 찾지 못함`)
    return text.replace(from, () => to)
  }, tonePortraitPrompt(typeId))
}

export function fgLookPrompt(typeId: PersonalColorTypeId, look: FgLookId, hero: number): string {
  return look === 'studio' && hero === fgHeroes(typeId)[0] ? tonePortraitPrompt(typeId) : withScene(typeId, sceneOf(typeId, look, hero))
}

// ───────── 차례 돌리기(기기에만 — localStorage) ─────────

const BAG_KEY = 'fg-color-bags'

/** 섞어 둔 것에서 하나씩 — 다 쓰면 다시 섞고, 바로 앞 것과 같은 것은 잇달아 나오지 않는다. 저장소를 못 쓰면 아무거나 */
function draw<T extends string | number>(name: string, items: readonly T[], random: () => number): T {
  let all: Record<string, { bag: T[]; last?: T }> = {}
  try { all = JSON.parse(window.localStorage.getItem(BAG_KEY) || '{}') ?? {} } catch { /* 새로 시작 */ }
  const saved = all[name]
  let bag = Array.isArray(saved?.bag) ? saved.bag.filter((x) => items.includes(x)) : []
  if (!bag.length) {
    bag = [...items]
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]] }
    if (bag[0] === saved?.last) bag.push(bag.shift()!)
  }
  const one = bag.shift()!
  try { window.localStorage.setItem(BAG_KEY, JSON.stringify({ ...all, [name]: { bag, last: one } })) } catch { /* 다음에도 섞어서 */ }
  return one
}

export const nextFgLook = (typeId: PersonalColorTypeId, random: () => number = Math.random): FgLookId => draw(`look:${typeId}`, FG_LOOKS, random)

/** 지금 손님의 추천 색 자리 — 유형마다 한 번 정하면 처음으로 갈 때까지 그대로 */
let guest: Partial<Record<PersonalColorTypeId, number>> = {}
export const fgHeroOf = (typeId: PersonalColorTypeId, random: () => number = Math.random): number => (guest[typeId] ??= draw(`color:${typeId}`, fgHeroes(typeId), random))
export const forgetFgHero = (): void => { guest = {} }
