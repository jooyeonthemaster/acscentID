// 펀그라운드 FUTURE NEWS! 「현장 사진」(2026-12-08 사용자 지시 — 배경만 바뀐 사진 말고 사건 · 현장감 있는 1면 사진).
// 찍은 사진(1~4명) + 고른 꿈 · 해 보고 싶은 일 → 그 꿈의 옷차림으로 2046년 그 일을 해낸 현장(취재진 · 환호 · 꽃가루)에 선 보도 사진.
// 얼굴 · 머리 위치와 구도는 그대로 두게 하고, 화면이 원본 얼굴을 다시 얹는다(COLOR! 옷 입혀 보기와 같은 composeOutfit).
// 서버(/api/funground/news-photo)는 목록 id 만 받아 이 표에서 글을 꺼낸다(손님이 보낸 글을 프롬프트에 넣지 않는다).
// 만들지 못하면 화면이 예전처럼 기기 안에서 오려 낸 사람 + 미래 장면 그림으로 지면을 그린다.

import type { NewsDreamId, NewsWishId } from './news-template'

/** 꿈마다 [옷차림, 현장] */
export const NEWS_PHOTO_DREAM: Record<NewsDreamId, [string, string]> = {
  inventor: ['a clean white lab coat over smart clothes', 'a futuristic invention expo hall, their glowing new invention on a stage behind them'],
  space: ['a sleek white-and-silver astronaut suit without a helmet, mission patches on the arms', 'a space center launch event with a gleaming rocket on the launch pad far behind them under a bright sky'],
  artist: ["a stylish artist's smock with a few colorful paint marks", 'a crowded gallery opening with huge colorful artworks on the walls behind them'],
  musician: ['a sparkling stage outfit', 'a concert stage with colorful stage lights and a huge cheering audience waving light sticks'],
  athlete: ['a sporty track team uniform', 'a packed stadium with cheering fans in the stands'],
  healer: ["a doctor's white coat with a stethoscope around the neck", 'in front of a bright futuristic hospital, with grateful families and their pets around'],
  chef: ["a white chef's jacket with a dark apron", 'a lively outdoor food festival with lanterns and steaming food stalls'],
  game: ['a trendy hoodie with a lanyard pass', 'a huge game expo stage with a giant screen showing a colorful fantasy castle game behind them'],
}

/** 해 보고 싶은 일마다 — 그 순간의 현장 */
export const NEWS_PHOTO_WISH: Record<NewsWishId, string> = {
  earth: 'The moment celebrates making the Earth cleaner: young green trees and a clear blue ocean view nearby, people in the crowd hold green leaf-shaped signs without writing.',
  help: 'The moment celebrates helping sick neighbors and animals: families, grandparents and pets in the crowd smile and wave thankfully.',
  smile: 'The moment is full of laughter: everyone around is laughing and clapping, colorful balloons float in the air.',
  town: 'The moment is a hometown festival: string lights, flower garlands and neighbors cheering on a festive town square.',
  new: 'The moment is a world-first unveiling: a glowing, never-seen-before creation is revealed nearby while the crowd gasps in amazement.',
  together: 'The moment brings the world together: people from many different countries celebrate side by side, small colorful flags of many nations waving.',
}

export function fungroundNewsPhotoPrompt(dream: NewsDreamId, wish: NewsWishId): string {
  const [outfit, scene] = NEWS_PHOTO_DREAM[dream]
  return [
    'Turn this photo into a front-page news photograph taken in the year 2046, as if a press photographer captured a big real moment.',
    `Dress the person (or each person) in ${outfit}, natural and well fitting for their age and body.`,
    `Replace the background with ${scene}. ${NEWS_PHOTO_WISH[wish]}`,
    'Add a sense of a live event: press photographers with cameras and flashes and reporters holding microphones at the left and right edges of the frame, confetti drifting in the air, slight motion and depth like real photojournalism.',
    "Keep every person's face, facial features, expression, skin tone, hair, glasses, head position and size, and the camera framing exactly the same as the input photo — the same people, not look-alikes. Keep the same number of main people.",
    'Nothing may cover any face. Background people stay smaller and softly out of focus, never in front of the main people.',
    'Keep the same age — children must stay children.',
    'Photorealistic, natural light that matches the faces. No text, no letters, no logos, no medals, no trophies.',
  ].join(' ')
}
