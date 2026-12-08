// 펀그라운드 NEXT! 결과 「직업 모습」(2026-12-08 사용자 지시) — 추천 직업 셋을 찍은 사진의 나에게 입힌다.
// 결과 왼쪽 그림 칸 2×2: 지금의 나 · 01 · 02 · 03 직업. 직업마다 일하는 옷차림 + 일터 배경(흐리게)을 Seedream 으로 바꾸고,
// 화면이 원본 얼굴을 그대로 다시 얹는다(COLOR! 옷 입혀 보기와 같은 길 — color-outfit.ts composeOutfit).
// 서버(/api/funground/career-look)는 직업 id 만 받아 이 표에서 글을 꺼낸다(손님이 보낸 글을 프롬프트에 넣지 않는다).

import { CAREER_IDS, type CareerId } from '@/app/kiosk/experience/career/data'

/** 직업마다 [영어 이름, 옷차림, 일터] — 아이도 어른도 어울리게, 모자 · 큰 소품 없이(머리 · 자세가 바뀌지 않게) */
export const CAREER_LOOKS: Record<CareerId, [string, string, string]> = {
  'brand-designer': ['brand designer', 'a stylish black turtleneck with a neat casual jacket', 'a bright brand design studio with colorful posters and color swatch cards pinned on the wall'],
  'space-designer': ['interior space designer', 'a crisp shirt with a light beige blazer', 'an interior design studio with floor plans, material sample boards and a stylish furnished room model'],
  'product-designer': ['product designer', 'a denim work apron over a plain shirt', 'a product design workshop with prototypes, sketches and 3D-printed models on shelves'],
  'food-creator': ['chef and food creator', 'a white double-breasted chef jacket with a dark apron', 'a clean professional restaurant kitchen with steel counters and warm lights'],
  developer: ['software developer', 'a comfortable grey hoodie with an ID badge on a lanyard', 'a modern tech office with large monitors showing lines of code'],
  'data-analyst': ['data analyst', 'a neat button-up shirt with an ID badge on a lanyard', 'an office with big screens showing colorful charts and graphs'],
  'service-planner': ['service planner', 'a smart casual shirt with a knit cardigan and an ID badge', 'a meeting room with a whiteboard full of sticky notes and flow diagrams'],
  researcher: ['journalist', 'a smart trench coat with a press badge on a lanyard', 'a busy newsroom with screens and desks'],
  'social-worker': ['social worker', 'a warm friendly cardigan with a staff name tag', 'a bright, cozy community center with soft sofas and bookshelves'],
  teacher: ['teacher', 'a neat cardigan over a collared shirt', 'a bright school classroom with a green chalkboard and desks'],
  'service-designer': ['service designer', 'a smart casual blazer with an ID badge', 'a design lab with customer journey maps and app screen sketches on the wall'],
  counselor: ['counselor', 'a soft knit sweater', 'a calm, cozy counseling room with plants, warm lamps and a sofa'],
  'content-planner': ['content creator and planner', 'a trendy casual jacket', 'a content creator studio with a camera on a tripod, a ring light and storyboards'],
  host: ['TV announcer and host', 'a sharp tailored blazer with a small clip-on microphone on the lapel', 'a TV broadcast studio with studio lights and screens'],
  marketer: ['marketer', 'a smart blazer over a simple top', 'a creative agency office with campaign posters and a presentation screen'],
  'community-manager': ['community manager', 'a bright casual jacket with a staff name tag', 'a lively community lounge with people chatting in the background'],
}

export const isCareerId = (value: unknown): value is CareerId => typeof value === 'string' && (CAREER_IDS as readonly string[]).includes(value)

export function fungroundCareerLookPrompt(career: CareerId): string {
  const [name, outfit, place] = CAREER_LOOKS[career]
  return [
    `Edit this photo to show this same person working as a ${name} — a portrait at their workplace.`,
    `Change the clothing to ${outfit}, natural and well fitting for their age and body.`,
    `Replace the background with ${place}, softly out of focus like a portrait photo.`,
    "Keep the person's face, facial features, expression, skin tone, hair, glasses, head position and size, body pose, camera framing and crop exactly the same as the input photo — the same person, not a look-alike. Keep the light on the face the same as the input.",
    'Keep the same age — children must stay children, wearing a child-sized version of the outfit.',
    'Photorealistic, same camera and lens. No hats, no props in the hands, no text, no letters, no logos.',
  ].join(' ')
}
