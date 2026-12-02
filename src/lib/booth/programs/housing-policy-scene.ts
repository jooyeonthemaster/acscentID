// HOME FIT! 나의 주거 처방전 — 찍은 사진을 「미래의 내 집 · 쾌적한 주거 공간」에 넣는 지시문(서버 전용, DOM · 네트워크 없음).
// 장면은 가구 형태 · 나이대로 고르고(청년 혼자 → 햇살 드는 원룸, 신혼 → 신혼집 거실, 어르신 → 손볼 곳 없이 밝은 집 …),
// 주거 고민(집수리 · 내 집 마련)과 집에서 좋아하는 시간(주거 성향 유형)으로 소품 한두 가지를 더한다.
// 바로 옆 부스의 MOVE IN!(이삿날 · 상자 · 함께 서서) · 2046!(미래 도시) 과 같아 보이지 않게: 이미 살고 있는 평범한 오후의 집, 편하게 앉거나 기대어, 이삿짐 · 미래 도시 없음.
// 모델 · 대기 시간은 새해 관상 초상과 같다(portrait.ts PORTRAIT_ATTEMPTS — Seedream 5.0 Flash → Gemini 2.5 Flash Image). 가로 3:2.

import type { AgeBand, Concern, HomeStyle, Household, PolicyAnswers } from './housing-policy'

export type HomeScene = 'studio' | 'newlywed' | 'baby' | 'kids' | 'generations' | 'senior' | 'apartment'

export function sceneOf(a: Pick<PolicyAnswers, 'age' | 'household'>): HomeScene {
  if (a.household === 'baby') return 'baby'
  if (a.household === 'kids') return 'kids'
  if (a.household === 'newlywed') return 'newlywed'
  if (a.age === 'senior') return 'senior'
  if (a.household === 'family') return 'generations'
  return a.age === 'youth' ? 'studio' : 'apartment'
}

/** 장면(가구 형태 · 나이대) */
const SCENE: Record<HomeScene, string> = {
  studio: 'a bright, well-organized compact studio home of a young adult: a cushioned window seat under a large window full of soft morning sun, a small dining table for one, an open shelf of books and a few houseplants, light oak and white tones',
  newlywed: "a newlywed couple's warm, cozy living room: a soft linen sofa, a round wooden dining table set for two with two mugs, a pendant lamp, a few blank picture frames on a low shelf, gentle late-afternoon window light",
  baby: 'a calm, sunny family living room made safe for a baby: a soft play mat with a few baby toys, a white crib by the wall, rounded furniture edges, sheer curtains and gentle morning light',
  kids: 'a cheerful family living room with children: a low sofa, bookshelves full of picture books, a small desk for homework by the window, a soft rug, big windows with afternoon light',
  generations: 'a calm, roomy multi-generation family home: a long wooden dining table with chairs for several people, a bright living area beyond it, a large window with a green tree outside, warm daylight',
  senior: 'a bright, well-kept barrier-free home with nothing left to fix: wide clear floor with no thresholds, a sturdy handrail along the wall, a comfortable armchair with a side table by a sunny window, potted orchids, clean light walls',
  apartment: 'a calm, tidy apartment living room: a comfortable sofa, a balcony door with potted plants and a view of a green park, a reading lamp and a low wooden table, soft afternoon daylight',
}

/** 집에서 좋아하는 시간(주거 성향 유형) — 소품 하나 */
const STYLE_TOUCH: Record<HomeStyle, string> = {
  lounge: 'A teapot and a few cups on the table, as if neighbors are about to come over for tea.',
  garden: 'Many healthy green plants and herb pots by the window, a small watering can nearby.',
  smart: 'Subtle smart-home touches: warm indirect lighting and a slim blank wall panel (no screen text).',
  maker: 'A small, neat workbench corner with a few hand tools hanging on a pegboard.',
  quiet: 'A cozy reading corner with a soft throw blanket; trees are visible through the window.',
  family: 'A few colorful toys and picture books neatly in a basket, showing a lively family home.',
}

/** 주거 고민 — 집의 상태 */
const CONCERN_TOUCH: Partial<Record<Concern, string>> = {
  repair: 'Everything looks freshly repaired and well maintained: new flooring, clean painted walls, new window frames, bright lighting.',
  buy: 'It feels like their own long-term home: personal touches on the shelves, a sense of having settled in for good.',
  jeonse: 'The home feels safe and secure: a solid front door with a simple lock is softly visible in the background.',
}

/** 사람 수(기기가 센 얼굴 수, 못 세면 1) — 1~6 */
export const scenePeople = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? Math.max(1, Math.min(6, Math.round(v))) : 1

/** 지시문 — 손님 사진은 이 요청에만 쓰고 저장하지 않는다 */
export function buildHomeScenePrompt(a: { age: AgeBand; household: Household; concern: Concern; style: HomeStyle }, people = 1): string {
  const many = people > 1
  const who = many ? `all ${people} real people` : 'the SAME real person'
  return [
    `Create a new photorealistic photograph that places ${who} from IMAGE 1 inside "my future home" — a warm, comfortable, everyday home they already live in. Horizontal 3:2 interior lifestyle photo.`,
    '',
    'IDENTITY LOCK — the most important rule:',
    "- Preserve each person's real face exactly: face shape, eyes and eyelids, brows, nose, lips, jawline, moles and marks, skin tone, ethnicity, age and gender presentation.",
    '- They must be instantly recognizable as themselves. Do not beautify, swap or regenerate faces, enlarge eyes, smooth away wrinkles, or lighten/darken skin. Do not add a beard or mustache they do not have.',
    '- Keep their own expression and their own hairstyle. Children stay children, older people stay older.',
    '- GLASSES: if someone wears glasses in IMAGE 1, keep the very same glasses. Never remove or add glasses.',
    many ? `- Keep every person from IMAGE 1 (${people} people), in the same left-to-right order, each with their own exact face. Do not add or remove anyone.` : '- Show only this one person. Do not add other people.',
    '',
    `ROOM: ${SCENE[sceneOf(a)]}.`,
    STYLE_TOUCH[a.style],
    CONCERN_TOUCH[a.concern] ?? '',
    '',
    'POSE & FRAMING: they are relaxed and at home — sitting comfortably or leaning casually in the room, from about the waist up, facing the camera with their own expression, placed in the center third of the frame with the room visible around them. Keep their own clothes. Natural scale, perspective and lighting on the people matching the room.',
    'MOOD: soft natural daylight, airy, clean and cozy, calm and hopeful. A settled, lived-in but tidy home — NOT moving day: no cardboard boxes, no keys held up, no construction, nothing futuristic, no sci-fi city.',
    'DO NOT add any text, letters, numbers, logos, brand names, signs, posters with writing, screens with text, watermarks or captions. No real celebrities.',
  ].filter(Boolean).join('\n')
}
