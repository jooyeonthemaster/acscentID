// 펀그라운드 FORTUNE! 결과 「일간 풍경 + 행운색 옷」(2026-12-08 사용자 결정) — 결과 왼쪽 사진을 내 일간(천간)의 자연물 풍경 속,
// 힘이 되는 오행(행운)의 색 옷을 입은 나로 바꾼다. 화면의 「나의 일간」 제목과 「나의 행운 색」이 그대로 사진이 된다.
// 얼굴 · 구도는 그대로 두게 하고 화면이 원본 얼굴을 다시 얹는다(COLOR! 옷 입혀 보기와 같은 composeOutfit).
// 서버(/api/funground/fortune-look)는 천간 · 오행 값만 받아 이 표에서 글을 꺼낸다(손님이 보낸 글을 프롬프트에 넣지 않는다).
// 시험: design-review/fortune-look-test-20261208(정 → 등불 밤하늘 + 하양 · 은색, 임 → 바다 + 초록) — 얼굴 그대로, $0.018.

import type { Element, Gan } from '@/lib/saju'

/** 일간 10 — 천간마다 풍경(saju-reading.ts DAY_MASTER_LINES 의 자연물) */
export const FORTUNE_DAY_SCENES: Record<Gan, string> = {
  갑: 'standing in a tall, sunlit forest of huge straight trees, fresh leaves glowing overhead',
  을: 'standing in a lush garden path wrapped in blooming flower vines and soft green leaves',
  병: 'standing on an open hill under a brilliant midday sun, warm golden light and a clear bright sky',
  정: 'standing on a quiet rooftop at night, surrounded by hundreds of warm glowing paper lanterns and candlelight that light up the dark blue night sky',
  무: 'standing on a grand mountain ridge, majestic layered peaks and a sea of clouds behind',
  기: 'standing in a wide, peaceful countryside field with gentle rows of young sprouts and soft earth tones',
  경: 'standing among strong, dramatic rock cliffs with clean silver light, a crisp and bold landscape',
  신: 'standing in a dreamy space filled with softly sparkling crystals and gem-like glints of light',
  임: 'standing on a wide, deep blue ocean shore at golden hour, waves sparkling and an endless horizon behind',
  계: 'standing in a calm misty garden at dawn with a gentle drizzle, fine dewdrops glittering on leaves',
}

/** 행운(힘이 되는 오행) 5 — 옷 색(saju-reading.ts LUCKY_LINES 의 색) */
export const FORTUNE_LUCKY_COLORS: Record<Element, string> = {
  목: 'fresh green',
  화: 'bright red and orange',
  토: 'warm yellow and light brown',
  금: 'white and silver',
  수: 'blue and navy',
}

export const isGan = (value: unknown): value is Gan => typeof value === 'string' && Object.hasOwn(FORTUNE_DAY_SCENES, value)
export const isElement = (value: unknown): value is Element => typeof value === 'string' && Object.hasOwn(FORTUNE_LUCKY_COLORS, value)

export function fungroundFortuneLookPrompt(gan: Gan, lucky: Element): string {
  return [
    `Edit this photo into a dreamy magazine-style portrait that shows the person's inner nature: ${FORTUNE_DAY_SCENES[gan]}.`,
    `Change the clothing to a natural, well-fitting everyday outfit in ${FORTUNE_LUCKY_COLORS[lucky]} that suits their age.`,
    "Keep the person's face, facial features, expression, skin tone, hair, glasses, head position and size, body pose, camera framing and crop exactly the same as the input photo — the same person, not a look-alike. Keep the light on the face natural and similar to the input.",
    'Keep the same age — children must stay children.',
    'Photorealistic, cinematic, softly glowing atmosphere. No text, no letters, no logos, nothing covering the face.',
  ].join(' ')
}
