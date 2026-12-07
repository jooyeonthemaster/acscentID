// 주거복지 AI 토정비결 — 찍은 사진을 「명당 우리 집」(손님이 고른 풍수 터에 선 우리 집 앞)에 넣는 지시문(서버 전용, DOM · 네트워크 없음).
// 장면은 명당 터(배산임수 · 남향 햇살 · 사통팔달 · 좌청룡 우백호 · 장풍득수 · 문전옥답)로 고르고, 가구 형태로 집 모양을 조금 바꾼다.
// HOME FIT!(실내 · 미래의 내 집) · MOVE IN!(이삿날) · 2046!(미래 도시)과 겹치지 않게: 한국의 산과 물이 보이는 바깥, 집 앞에서 편안히 선 모습, 맑은 새해 아침 빛.
// 2026-12-07: 넓은 풍경 사진(광각) — 명당 터의 둘레가 그림의 2/3 이상, 사람은 무릎 위부터 화면 높이 40~50%(얼굴은 알아볼 만큼).
// 모델 · 대기 시간은 HOME FIT! 합성과 같다(portrait.ts PORTRAIT_ATTEMPTS — Seedream 5.0 Flash → Gemini 2.5 Flash Image). 가로 3:2.

import type { Household } from './housing-policy'
import type { Site, TojeongAnswers } from './housing-tojeong'

/** 명당 터 → 장면(영어). 2026-12-07 사용자 지시: 토정비결 취지에 맞게 명당 터의 둘레(산 · 물 · 언덕 · 길 · 숲 · 밭)가 넓게 보이도록 — 사람은 작게, 풍경이 주인공 */
const SITE_SCENE: Record<Site, string> = {
  baesan: 'an auspicious Korean feng-shui site "baesan-imsu", shown as a wide landscape: a big, lush green mountain ridge rises right behind the home and fills the upper background, and a clear, calm stream flows in front of it across the whole width of the picture, with a small stone footbridge and reeds. The person stands on the riverside path in the foreground; the stream, the home and the mountain behind it are all clearly visible',
  namhyang: 'a bright south-facing home on a gentle slope, shown as a wide landscape bathed in warm golden sunlight: the sun-filled front of the home with large windows, a wide sunny yard, and layers of soft green hills and an open valley stretching far into the distance under a clear sky. The person stands in the sunny yard in the foreground, warm light on their face',
  satong: 'a wide view from a gentle hilltop lookout over a peaceful Korean town where roads and paths spread out in every direction like a star, winding between green fields, trees and low houses toward mountains on the horizon. Their home stands near the lookout. The person stands on the grassy lookout in the foreground, the radiating roads and the open valley clearly visible behind them',
  cheongnyong: 'a wide view of a cozy Korean village nestled in a valley between two gentle green hills that embrace it from the left and the right (one long ridge on each side of the picture), warm neighboring houses with low stone walls and a quiet lane leading to their home. The person stands on the lane in the foreground, both embracing hills clearly visible on the left and right',
  jangpung: 'a wide view of a snug, sheltered home protected from the wind by a deep ring of tall pine trees and a soft hill curving around behind it, with a clear pond in the front garden reflecting the sky and the pines, calm and still. The person stands at the edge of the pond in the foreground; the pond, the pine forest and the sheltering hill are all clearly visible',
  madang: 'a wide view of a warm Korean home with a generous front yard: rows of neat vegetable beds and flower beds stretching in front of the door, a low wooden fence, a small stone path, and green hills and fields in the distance. The person stands on the path among the garden beds in the foreground, the fertile yard filling much of the picture',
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
    `${HOME_LOOK[a.household]}, clearly in Korea (Korean building style and landscape), clean and well kept, harmonizing with the landscape rather than dominating it.`,
    '',
    'FRAMING — a wide establishing shot, the auspicious place is the hero: shot with a wide-angle lens (about 24mm) from a little farther back, so that at least two thirds of the picture shows the landscape that makes this site auspicious and the whole home. The people stand in the lower-middle foreground, seen from about the knees up (or full body), taking up only about 40–50% of the picture height — small enough that the surroundings are clearly seen, yet large and sharp enough that every face is clearly recognizable. Do not crop to a portrait close-up, do not let them fill the frame.',
    'POSE: they stand relaxed and happy in front of their home, facing the camera with their own expression. Keep their own clothes. Natural scale, perspective and lighting on the people matching the scene.',
    'MOOD: a clear, fresh New Year morning, soft warm sunlight, blue sky with a few soft clouds, calm and hopeful, harmonious nature (mountain, water, trees). Gentle and wholesome.',
    'DO NOT: no moving boxes, no keys held up, no construction, nothing futuristic, no sci-fi city, no fortune-teller props, no talismans, no traditional costume change. No text, letters, numbers, logos, brand names, readable signs, house numbers, watermarks or captions. No real celebrities.',
  ].join('\n')
}
