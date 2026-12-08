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

/** 시험의 A2 지시문 그대로(바꾸면 시험을 다시 한다) */
export function moveInBlendPrompt(home: string): string {
  const scene = HOME_SCENE[home] ?? HOME_SCENE.apartment
  return `Image 1 is a fake-looking composite: the people were shot by a webcam under flat, cool indoor light and pasted onto a photo of ${scene}. Image 2 is the original webcam photo (identity reference). Turn image 1 into one convincing real photograph taken on the spot with a full-frame camera. Completely re-light the people with the scene's own light — the key light comes from the same direction and has the same colour as the sun or window light in the background, with a brighter lit side, a soft shadow side, warm bounce light from the ground or floor and a subtle rim light on hair and shoulders. Match the white balance, contrast, sharpness, depth of field and grain of the background; add natural contact and ambient-occlusion shadows; complete the bodies below the cut in the same clothes. The camera framing, each person's position, size and pose, and the background scene stay the same. Change only light, colour and finish on the faces — never their features. ${KEEP}`
}

const housingKey = () => process.env.OPENROUTER_HOUSING_API_KEY || process.env.OPENROUTER_ITAEWONPHOTOBOOTH_API_KEY || process.env.OPENROUTER_PHOTOBOOTH_API_KEY || ''

/** 합성(1200×1800 JPEG) + 웹캠 원본 → 다시 찍은 사진. 한 번만(GPT Image 2.6, 70초) — 안 되면 null */
export async function blendMoveIn(composite: string, webcam: string, home: string): Promise<GeneratedImage | null> {
  const value = housingKey()
  if (!value) return null
  try {
    return await generateWithModels({
      key: { value, title: "AC'SCENT photobooth housing-movein" }, log: 'movein-blend',
      attempts: [['gpt-image-2.6-sunburst', 70_000]], prompt: moveInBlendPrompt(home), photos: [composite, webcam],
      label: `home=${home}`, aspect: '2:3', extra: { quality: 'high' },
    })
  } catch (error) {
    console.error('[movein-blend] 실패 — 합성 그대로', error instanceof Error ? error.message : error)
    return null
  }
}
