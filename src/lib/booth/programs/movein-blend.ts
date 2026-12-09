// MOVE IN!(주거복지대전 입주 기념사진) — 기기에서 오려 붙인 합성을 AI 로 「그 자리에서 찍은 사진」처럼 다시 찍는다(서버 전용).
// 2026-12-09 사용자 지시: 「누끼 따서 합성이 아니라 얼굴 일관성 유지하면서 배경에 잘 녹아들게」 → 모델 연구(design-review/movein-blend-test-20261209,
//   AI 가상 인물 10장 · 모델 14개, R&D 키): 합성 + 웹캠 원본을 GPT Image 2.6 Sunburst 에 「빛 맞추기」 지시문(A2)으로 —
//   눈가림 자연스러움 2.2 → 6.6, ArcFace 0.847(부스가 원본 얼굴 세부를 다시 덮으면 0.913 · 최저 0.861), $0.062 · 평균 32초.
//   웹캠 + 집 그림으로 새로 찍으면 얼굴이 크게 바뀌었다(Seedream 5.5 최저 0.39) — 그래서 합성에서 다시 찍는다(자세 · 얼굴 크기가 그대로라 되덮기도 맞는다).
// 키: 주거복지대전 키(OPENROUTER_HOUSING_API_KEY) → 없으면 부스 공통 키(FAMILY! 와 같다). 실패하면 null — 부스는 합성을 그대로 쓴다.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다.

import { generateWithModels, type GeneratedImage } from '../image-models'

/** 집 고르기 id → 장면(영어) — 지시문 안에서만 쓴다 */
const HOME_SCENE: Record<string, string> = {
  apartment: 'a bright new apartment living room',
  house: 'the front yard of a detached house with a garden',
  first: 'a cozy first studio apartment',
  hanok: 'the courtyard of a traditional Korean hanok house',
  country: 'the garden of a country house',
  villa: 'the entrance alley of an urban low-rise brick villa',
}

const KEEP = 'Keep every person\'s face exactly identical to the reference — same facial structure, eyes, nose, mouth, expression, skin tone, age, hairstyle, glasses and clothes. They must be recognisable as the very same individuals, not lookalikes. Same number of people, nobody added or removed. No text, no watermark.'

/** 2차 시험의 D 지시문 그대로(바꾸면 시험을 다시 한다) — 같은 구도 + 인물 사진 심도(배경 흐림) + 창 · 하늘 역광.
 *  12-09 1차(A2: 빛만 맞추기)는 사람이 크게 앞에 있는데 배경이 끝까지 선명하고 얼굴이 앞에서 고르게 밝아 「배경지에 붙인 사진」 같았다(사용자) */
export function moveInBlendPrompt(home: string): string {
  const scene = HOME_SCENE[home] ?? HOME_SCENE.apartment
  return `Image 1 is a fake-looking composite: the people were shot by a webcam under flat, cool indoor light and pasted onto a photo of ${scene} — they look like a cut-out stuck on a backdrop. Image 2 is the original webcam photo (identity reference). Re-shoot image 1 as one genuine portrait photograph taken on the spot. The people stand about one metre in front of the camera and are photographed with a 50 mm lens at f/1.8, so the home behind them falls into soft, natural background blur with gentle bokeh while the people are crisply in focus — the same place, rendered the way a real camera renders a background at that distance. The bright window, sky or sunlit area behind them is the main light: the people are softly backlit, with a warm glowing rim of light on hair, ears and shoulders, light wrapping around the edges of their faces, the side of the face toward the light brighter and the other side in soft shadow, and slightly lower exposure on their faces than on the bright background, as in a real backlit photo. One shared warm colour grade, contrast, haze and fine film grain across the whole frame so the people and the place clearly belong to one exposure. Complete the bodies below the cut in the same clothes. Keep the camera framing and each person's position, size, head angle and pose. Change only light, colour, focus and finish — never facial features. ${KEEP}`
}

const housingKey = () => process.env.OPENROUTER_HOUSING_API_KEY || process.env.OPENROUTER_ITAEWONPHOTOBOOTH_API_KEY || process.env.OPENROUTER_PHOTOBOOTH_API_KEY || ''

/** 합성(1200×1800 JPEG) + 웹캠 원본 → 다시 찍은 사진. 한 번만(GPT Image 2.6, 95초 — 시험은 30초 안팎인데 12-09 운영 첫 건이 59초) — 안 되면 null */
export async function blendMoveIn(composite: string, webcam: string, home: string): Promise<GeneratedImage | null> {
  const value = housingKey()
  if (!value) return null
  try {
    return await generateWithModels({
      key: { value, title: "AC'SCENT photobooth housing-movein" }, log: 'movein-blend',
      attempts: [['gpt-image-2.6-sunburst', 95_000]], prompt: moveInBlendPrompt(home), photos: [composite, webcam],
      label: `home=${home}`, aspect: '2:3', extra: { quality: 'high' },
    })
  } catch (error) {
    console.error('[movein-blend] 실패 — 합성 그대로', error instanceof Error ? error.message : error)
    return null
  }
}
