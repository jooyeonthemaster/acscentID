// IDOL! 셋 중 고르기 행사(PJ-2612-23, 2026-12-25~27) 전용 지시문과 나이 확인(서버 전용).
// K-WAVE · 로봇 쇼 · 펀그라운드 · 혼자 도는 IDOL! 은 buildIdolPrompt(idol-concepts.ts) 그대로다.
//
// 사용자 의견(2026-12-24) 「의상만 입혀서 무대에 올려놓은 느낌 — 얼굴을 보정해서 잘생기게, 주름 · 잡티 싹」:
//   얼굴 보정 · 메이크업을 닮음 규칙 바로 옆 맨 앞에 두고, 지킬 것(이목구비 모양)과 좋아질 것(주름 · 눈 밑 · 잡티 · 번들거림)을 따로 적고, 무대의 빛이 얼굴에도 떨어지게 한다.
//   「은은하게 · 반짝이게」는 눈 · 볼 · 입술을 하나하나 적은 줄로 나눈다(예전에는 끝의 한 문장이라 콘셉트 메이크업에 묻혔다).
// 손님은 화면에서 나이를 고르고(PhotoFlow AGE_GROUP), 「19세 이상」이면 AI 가 사진의 나이를 한 번 더 본다:
//   adult 보정 · 메이크업 · 무대 옷 / young(19세 이상이라고 했지만 10대 후반으로 보이거나 나이를 못 읽음) 보정 · 메이크업만, 옷은 입고 온 그대로 /
//   minor(19세 미만을 골랐거나 아이로 보임) 배경 · 조명만 — 얼굴 · 피부 · 옷 그대로.
//
// 시험 그림에서 확인한 것(2026-12-24, 가상 인물 14장 — design-review/idol-check-1224):
//   · 조명 기구 이름(softbox)을 적으면 그 기구가 찍힌다 → 빛의 모양만 적는다
//   · mole 이라는 말을 어디에든 적으면 없던 점이 생긴다(「크고 진한 점은 남는다」라고 적어도 목에 두 개가 생겼다, 2026-12-25) → 그 말을 아예 적지 않는다
//   · blow-dried 라고 적으면 묶은 머리가 풀린다 → 「묶은 머리는 묶은 채」
//   · 뒤 화면을 graphics 로 적으면 글자 비슷한 무늬가 생긴다 → 빛 줄기 · 색 덩어리만
//   · 옆에서 오는 빛은 주름을 깊게 한다 → 얼굴에는 늘 부드러운 정면 빛

import sharp from 'sharp'
import { askBoothVision, generateBoothImage } from '../idol-generate'
import { generateWithModels } from '../image-models'
import { programImageOptions } from './prompts'
import type { ProgramDef } from './catalog'

type Level = 'soft' | 'sparkle'
export type IdolGuest = 'adult' | 'young' | 'minor'

interface Look {
  /** 뒤 배경 · 빛 · 렌즈 — 19세 미만 손님도 같이 쓰므로 옷 · 화장 · 마이크 · 자세를 적지 않는다 */
  scene: string
  light: string
  camera: string
  hair: string
  outfitWomen: string
  outfitMen: string
  /** 무대 두 콘셉트만 — 볼 옆 마이크 */
  mic?: true
  women: Record<Level, string>
  men: Record<Level, string>
}

const LOOKS: Record<string, Look> = {
  'ending-fairy': {
    scene: 'on stage at the closing moment of a concert; behind, an LED wall far out of focus showing only soft areas of pastel pink, sky blue and violet, light haze and a few pieces of confetti',
    light: 'a big soft light from the front fills the face evenly, with almost no shadow under the eyes, nose and chin; pink and violet light from behind traces the hair, cheekbones, neck and shoulders',
    camera: 'Long telephoto lens, creamy background blur, bright clean color',
    hair: 'with a little volume at the roots and a clean shine',
    outfitWomen: 'an embellished stage jacket in pastel pink, sky blue or lavender over a white high-neck blouse',
    outfitMen: 'a sharp dark blazer with fine silver embroidery, a white shirt and a slim tie',
    mic: true,
    women: {
      soft: 'a sheer matte lilac-pink wash on the lids, fine brown eyeliner, separated lashes, a light pink flush, sheer rosy lips',
      sparkle: 'pearl glitter in lilac and soft gold on the lids, fine lifted eyeliner, long separated lashes, a fresh pink flush, glossy rose-pink lips',
    },
    men: {
      soft: 'a thin brown line along the upper lashes, sheer taupe shading on the lids, a healthy rose-beige lip tint',
      sparkle: 'a smoky brown-black line around the outer eyes, brown lids with a fine champagne shimmer, light contour under the cheekbones and jaw, a rose-brown lip tint',
    },
  },
  'album-jacket': {
    scene: 'in a high-end studio, with only the person and a softly graded light-grey seamless backdrop in the picture',
    light: 'very soft, bright light from the front, like a large window, low contrast, the whole face evenly bright, a thin line of light along the hair',
    camera: 'Medium-format camera, 80 mm portrait lens, crisp eyes, muted film-like color',
    hair: 'every strand placed, with a soft shine',
    outfitWomen: 'a structured blazer or tweed jacket with defined shoulders in ivory, beige or soft grey over a fine high-neck knit',
    outfitMen: 'a tailored blazer with defined shoulders in charcoal, navy or deep brown over a fine dark knit',
    women: {
      soft: 'matte light-beige lids, fine brown eyeliner, a light peach flush, sheer blurred coral lips',
      sparkle: 'rose-brown lids with fine champagne glitter, slim sharp eyeliner, long lashes, a soft coral flush, blurred coral-red lips',
    },
    men: {
      soft: 'a thin brown line along the upper lashes, sheer warm-beige shading on the lids, a muted rose-beige lip tint',
      sparkle: 'a smudged brown-black line around the outer eyes, warm brown lids with a fine bronze shimmer, light contour under the cheekbones and jaw, a muted brick-rose lip tint',
    },
  },
  'stage-fancam': {
    scene: 'on a concert stage in the middle of a performance; behind, darkness, haze, beams of white and cold blue light and an LED screen far out of focus showing only streaks of light',
    light: 'crisp white stage light keeps the face, skin and eyes clearly lit; cold blue light from behind on one side and red light on the other trace the hair, jaw and shoulders and glow softly on the cheeks and neck',
    camera: 'Telephoto lens, fast shutter, deep blacks in the background, the face bright and clean',
    hair: 'with stage volume and a few strands caught in motion',
    outfitWomen: 'a long black leather stage jacket zipped up over a turtleneck, silver chains across it',
    outfitMen: 'a black stage jacket with buckled straps and silver chains over a black turtleneck',
    mic: true,
    women: {
      soft: 'matte warm-brown lids, slim black eyeliner with a short wing, defined lashes, sheer red lips',
      sparkle: 'smoky brown lids with fine gold glitter, sharp black winged eyeliner, full lashes, bold cherry-red lips',
    },
    men: {
      soft: 'a thin smoky-brown line along the upper lashes, light brown shading on the lids, a natural rose-brown lip tint',
      sparkle: 'smoky brown-black liner on the upper and lower lashes, dark brown lids with a fine gunmetal shimmer, contour under the cheekbones and jaw, a deep rose-brown lip tint',
    },
  },
  'mv-still': {
    scene: 'on the dark, stylized set of a K-pop music video, with haze and glowing light tubes far out of focus',
    light: 'hot-pink light on one side of the face and teal light on the other meet over a soft neutral front light that keeps the skin clean and the eyes clear',
    camera: 'Anamorphic lens with oval bokeh, teal and magenta color grade, soft highlights',
    hair: 'with modern texture and a slight wet shine',
    outfitWomen: 'a bold black jacket closed over a high-neck top, layered silver chains, statement earrings',
    outfitMen: 'a black leather jacket over a dark high-neck top, layered silver chains',
    women: {
      soft: 'sheer matte mauve lids, one slim cyan eyeliner, defined lashes, sheer berry lips',
      sparkle: 'violet lids with fine holographic glitter, graphic cyan eyeliner, full lashes, deep berry lips',
    },
    men: {
      soft: 'a soft charcoal line along the upper lashes, cool taupe shading on the lids, a muted rose-beige lip tint',
      sparkle: 'smoky charcoal liner on the upper and lower lashes, charcoal lids with a fine silver shimmer, contour under the cheekbones and jaw, a muted rose-brown lip tint',
    },
  },
}

const SAME_LIGHT = 'The same light falls on face, hair, neck and clothes, so the person really stands in the scene.'

export function idolEventPrompt(concept: string, level: Level, guest: IdolGuest): string {
  const p = LOOKS[concept]
  if (!p) throw new Error('unknown idol concept')
  if (guest === 'minor') return `Edit this photo booth snapshot: the same photo of this person, taken in a new place.
BACKGROUND: replace everything behind the person with this scene: ${p.scene}.
LIGHT: ${p.light}. ${SAME_LIGHT} On the face it is soft and even: no hard edge, no bright white patch, the skin colour stays natural.
EVERYTHING ELSE IS THE SAME PHOTO: the same person with the same face, age, expression, skin, skin colour, head angle, gaze, hairstyle, hair length and hair colour, glasses, pose, hands with every finger in the same place, and exactly the same clothes with the same colours, necklines, patterns and folds. The head size and the position in the picture are the same. Add nothing: no makeup, no retouching, no jewellery, no microphone, no props.
Photorealistic, sharp, no text, no letters or numbers in the background, no frame.`
  return `EDIT IMAGE 1 into an official K-pop idol photo of the SAME real person, an adult. It is an edit of this photo, not a new portrait.

FACE, the main result: the same person after a top makeup artist and beauty retoucher, rested, healthy and strikingly attractive.
- What stays, so friends know them at once: bone structure, face outline, eyes and eyelids, nose, mouth, expression (a smile stays a smile), age, ethnicity and skin shade (not lighter, not darker).
- What gets clearly better: the forehead is smooth and relaxed, the frown lines and creases of IMAGE 1 are gone; the skin around the eyes is smooth and rested, without bags or dark circles; the folds beside the mouth are only a faint trace. Small spots and marks, redness and shine are gone; from forehead to collar the skin is clear and has one even tone. A man is freshly shaved, the skin around his mouth as warm in color as his cheeks (a real beard stays). Satin finish, still real skin; groomed brows, bright eyes, a clean jaw line defined by soft shading.
- Retouching, makeup and light do this on the surface; the features underneath are not redrawn.
${level === 'sparkle' ? 'MAKEUP, the full sparkling stage version:' : 'MAKEUP, soft and fresh yet easy to see in print:'}
- On a woman: even luminous base, ${p.women[level]}.
- On a man, masculine and refined like a male idol on stage: even satin base, brows filled in ${level === 'sparkle' ? 'darker' : 'neatly'} in their own shape, ${p.men[level]}.
HAIR: exactly the style and color of IMAGE 1 (tied back stays tied back, short stays short), ${p.hair}.
CLOTHES: ${guest === 'young' ? 'exactly the clothes of IMAGE 1, with the same colors, necklines, patterns and folds.' : `on a woman, ${p.outfitWomen}; on a man, ${p.outfitMen}. Opaque, closed and modest, reaching past the waistband.`}${p.mic ? ' A thin skin-tone headset microphone runs along the cheek.' : ''}

SCENE: the person looks straight into the lens, ${p.scene}.
LIGHT: ${p.light}. ${SAME_LIGHT}
PHOTO: one person, vertical 2:3 filling the whole frame, from the chest up, facing the camera, eyes into the lens, the head about one third of the picture height in the upper middle, neck and shoulders in natural proportion. ${p.camera}. Glasses in IMAGE 1 stay on, the very same frame; otherwise none. No readable letters, numbers or logos on the set or the clothes, no resemblance to a celebrity.`
}

/** 사진에서 이만큼은 되어 보여야 무대 옷을 입힌다 · 이보다 어려 보이면 아이로 본다(3-flash 는 부스 사진의 나이를 평균 3.1살 차로 맞혔다, 2026-11-05 시험) */
const LOOKS_ADULT = 18, LOOKS_TEEN = 15
const AGE_MODELS: [string, number][] = [['google/gemini-3-flash-preview', 7_000], ['google/gemini-3.1-flash-lite', 5_000]]
const AGE_PROMPT = `Look at the main person in this photo booth picture (the largest face).
Answer with JSON only, in this exact shape: {"age": 24}
age: your best estimate of their current age in whole years, from the picture alone. Many guests are East Asian: adults in their twenties are often guessed too young and school-age teenagers too old. Avoid both.`

export async function idolGuest(photo: string, saysAdult: boolean, key: string): Promise<IdolGuest> {
  if (!saysAdult) return 'minor'
  for (const [model, wait] of AGE_MODELS) {
    const age = Number(/"age"\s*:\s*(\d{1,3})/.exec((await askBoothVision(model, wait, AGE_PROMPT, [photo], key)) ?? '')?.[1])
    if (age > 0) return age >= LOOKS_ADULT ? 'adult' : age >= LOOKS_TEEN ? 'young' : 'minor'
  }
  return 'young'
}

/** 인화 비율(2:3)로 얼굴을 가운데 두고 자른다(faceX 는 화면이 찾은 가로 자리 0~1, 없으면 사진 가운데) — 부스는 옆으로 넓은 사진을 보낸다. 그대로 지켜야 하는 사진이라 모델이 자르거나 이어 그리지 않게 */
async function crop23(photo: string, faceX: unknown): Promise<string> {
  const img = sharp(Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64')), { width = 2, height = 3 } = await img.metadata()
  const w = Math.min(width, Math.round((height * 2) / 3)), h = Math.min(height, Math.round((width * 3) / 2))
  const at = typeof faceX === 'number' && faceX >= 0 && faceX <= 1 ? faceX : 0.5
  const jpeg = await img.extract({ left: Math.max(0, Math.min(width - w, Math.round(at * width - w / 2))), top: Math.floor((height - h) / 2), width: w, height: h }).jpeg({ quality: 92 }).toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

/** 행사 IDOL! 한 장 — 보정 · 메이크업은 부스 공통 모델(Gemini 3 Pro Image), 배경 · 조명만 바꿀 때는 사진을 가장 그대로 지키는 Seedream 5.0 Flash(TONE! 스튜디오 사진과 같은 방식). 라우트 120초 안 */
export async function generateIdolEvent(program: ProgramDef, choices: Record<string, string>, photo: string, asked: { adult: boolean; faceX?: unknown }, key: string): Promise<string> {
  const guest = await idolGuest(photo, asked.adult, key), prompt = idolEventPrompt(choices.concept, choices.intensity === 'sparkle' ? 'sparkle' : 'soft', guest)
  console.log('[idol-event]', choices.concept, choices.intensity, guest)
  if (guest !== 'minor') return generateBoothImage(prompt, photo, [], { ...programImageOptions(program, 1, choices), timeouts: [58_000, 40_000], key })
  const made = await generateWithModels({
    key: { value: key, title: "AC'SCENT photobooth idol event" }, log: 'idol-event',
    attempts: [['seedream-5-flash', 45_000], ['seedream-5-flash', 40_000]], prompt, photos: [await crop23(photo, asked.faceX)], label: `${choices.concept} minor`, aspect: '2:3',
  })
  return made.image
}
