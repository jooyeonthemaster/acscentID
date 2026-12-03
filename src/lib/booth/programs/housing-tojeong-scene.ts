// 로봇 AI 주거복지 토정비결 — 찍은 사진을 「명당 우리 집」(손님이 고른 풍수 터에 선 우리 집 앞)에 넣는 지시문(서버 전용, DOM · 네트워크 없음).
// 장면은 명당 터(배산임수 · 남향 햇살 · 사통팔달 · 좌청룡 우백호 · 장풍득수 · 문전옥답)로 고르고, 가구 형태로 집 모양을 조금 바꾼다.
// HOME FIT!(실내 · 미래의 내 집) · MOVE IN!(이삿날) · 2046!(미래 도시)과 겹치지 않게: 한국의 산과 물이 보이는 바깥, 집 앞에서 편안히 선 모습, 맑은 새해 아침 빛.
// 모델 · 대기 시간은 HOME FIT! 합성과 같다(portrait.ts PORTRAIT_ATTEMPTS — Seedream 5.0 Flash → Gemini 2.5 Flash Image). 가로 3:2.

import type { Household } from './housing-policy'
import type { Site, TojeongAnswers } from './housing-tojeong'

/** 명당 터 → 장면(영어) */
const SITE_SCENE: Record<Site, string> = {
  baesan: 'an auspicious Korean feng-shui site "baesan-imsu": a gentle, lush green mountain ridge rises right behind the home, and a clear, calm stream flows in front of it with a small stone footbridge and reeds. The person stands on the tidy riverside path in front of their home, the mountain and the home behind them',
  namhyang: 'a bright south-facing home bathed in warm, golden sunlight: a wide sunny terrace or balcony in front of large clean windows, sunlight pouring across the scene, distant soft green hills under a clear sky. The person stands on the sunny terrace in front of their home, warm light on their face',
  satong: 'a pleasant, well-connected Korean neighborhood where roads open in every direction: a clean tree-lined boulevard, a crosswalk, a tidy bus stop shelter and a calm plaza in front of a modern residential complex, low green hills far away. The person stands on the wide sidewalk in front of their home building',
  cheongnyong: 'a cozy Korean village nestled between two gentle green hills that embrace it from the left and the right, warm neighboring houses with low stone walls, a quiet lane. The person stands at the front gate of their home, the two embracing hills visible behind on both sides',
  jangpung: 'a snug, sheltered home protected from the wind by a ring of tall pine trees and a soft hill behind it, with a small clear pond in the front garden reflecting the sky, calm and still. The person stands in the quiet garden by the pond in front of their home',
  madang: 'a warm Korean home with a lovely front yard: neat vegetable garden beds and flower beds right in front of the door, a low wooden fence, a small path, green hills in the distance. The person stands in the front yard garden in front of their home',
}

/** 가구 형태 → 집 모양(한국 집, 글자 없이) */
const HOME_LOOK: Record<Household, string> = {
  single: 'The home is a neat, modern low-rise residential building with bright windows',
  newlywed: 'The home is a fresh, modern low-rise residential building with a bright entrance',
  baby: 'The home is a calm, family-friendly low-rise residential building with a safe, clean entrance',
  kids: 'The home is a cheerful, family-friendly residential building with a small playground corner nearby',
  family: 'The home is a roomy two-story Korean house with a wide entrance, enough for several generations',
  other: 'The home is a neat, modern residential building with bright windows',
}

/** 사람 수(기기가 센 얼굴 수, 못 세면 1) — 1~6 */
export const tojeongPeople = (v: unknown): number => typeof v === 'number' && Number.isFinite(v) ? Math.max(1, Math.min(6, Math.round(v))) : 1

/** 지시문 — 손님 사진은 이 요청에만 쓰고 저장하지 않는다 */
export function buildTojeongScenePrompt(a: Pick<TojeongAnswers, 'household' | 'site'>, people = 1): string {
  const many = people > 1
  const who = many ? `all ${people} real people` : 'the SAME real person'
  return [
    `Create a new photorealistic photograph that places ${who} from IMAGE 1 in front of "our home on an auspicious site" (a Korean New Year house-fortune theme). Horizontal 3:2 outdoor lifestyle photo.`,
    '',
    'IDENTITY LOCK — the most important rule:',
    "- Preserve each person's real face exactly: face shape, eyes and eyelids, brows, nose, lips, jawline, moles and marks, skin tone, ethnicity, age and gender presentation.",
    '- They must be instantly recognizable as themselves. Do not beautify, swap or regenerate faces, enlarge eyes, smooth away wrinkles, or lighten/darken skin. Do not add a beard or mustache they do not have.',
    '- Keep their own expression and their own hairstyle. Children stay children, older people stay older.',
    '- GLASSES: if someone wears glasses in IMAGE 1, keep the very same glasses. Never remove or add glasses.',
    many ? `- Keep every person from IMAGE 1 (${people} people), in the same left-to-right order, each with their own exact face. Do not add or remove anyone.` : '- Show only this one person. Do not add other people.',
    '',
    `PLACE: ${SITE_SCENE[a.site]}.`,
    `${HOME_LOOK[a.household]}, clearly in Korea (Korean building style and landscape), clean and well kept.`,
    '',
    'POSE & FRAMING: they stand relaxed and happy in front of their home, from about the knees or waist up, facing the camera with their own expression, placed in the center third of the frame and large enough that the face is clear, with the auspicious landscape and the home visible around and behind them. Keep their own clothes. Natural scale, perspective and lighting on the people matching the scene.',
    'MOOD: a clear, fresh New Year morning, soft warm sunlight, blue sky with a few soft clouds, calm and hopeful, harmonious nature (mountain, water, trees). Gentle and wholesome.',
    'DO NOT: no moving boxes, no keys held up, no construction, nothing futuristic, no sci-fi city, no fortune-teller props, no talismans, no traditional costume change. No text, letters, numbers, logos, brand names, readable signs, house numbers, watermarks or captions. No real celebrities.',
  ].join('\n')
}
