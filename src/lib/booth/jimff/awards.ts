// 「JIMFFLEX」 AI 시상식 — 시즌 · AI 의상 지시문 · AI 수상 부문 · 한 줄 심사평(화면 · 서버 공용, React 없음).
// 근거: B2B PJ-2612-16 「제천국제음악영화제_홍보부스_설치·운영계획(안).pdf」(2026-12-09) 07 AI 콘텐츠와 결과물
//   · 12. 23. ~ 12. 31. 겨울 시상식 — 겨울 정장(벨벳 · 새틴 드레스 · 턱시도) · 사진 띠 「JIMFF 겨울 영화제」
//     (운영계획엔 「크리스마스」였으나 2026-12-18 사용자: 「크리스마스로 특정하지 마」 — 값 이름 xmas 만 예전 설정 호환으로 남긴다)
//   · 1. 1. ~ 1. 30. 신년 시상식 — 신년 의상(모던 한복 드레스 · 금 자수 턱시도) · 사진 띠 「2027 정미년」
//   · AI 시상식 의상 — 처음엔 옷만 바꿨으나 12/12 사용자 지시: 「개떡같이 찍어도 찰떡같이」 — 어디서 찍었든 포토존 레드카펫 위 정식 사진처럼
//     (얼굴 · 사람 수 · 손동작만 지키고 배경은 포토존 판으로 · 전신 · 시상식 의상 · 어린이는 어린이 옷). 견본: 예상도/AI의상_견본
//   · AI 수상 부문 — 사진 속 표정 · 분위기로 「올겨울 최고의 케미상」 · 가족 앙상블상 등 + 한 줄 심사평
// 신년 「사주로 보는 수상 소감」(생년월일)은 입력할 터치 화면이 아직 없어 넣지 않았다.

export type JimffSeason = 'xmas' | 'newyear'
export type JimffSeasonSetting = 'auto' | JimffSeason
/**
 * AI 사진 모델 — 2026-12-12 시험(평상복 · 사무실 · 거실 · 웹캠 4건 → 레드카펫, ArcFace buffalo_l):
 *   best: GPT Image 2.6 — 얼굴 유사도 평균 0.80 · 운영계획(안) 견본처럼 글씨 아래로 서는 구도 · 장당 약 $0.22 · 70초
 *   fast: Seedream 5.0 Flash — 0.69 · 머리가 포토월 글씨를 가린다 · 장당 $0.018 · 15초
 *   (GPT quality medium 은 $0.067 · 20초지만 0.62 로 떨어져 뺐다)
 * 2026-12-13 중간 화질 비교(같은 4건, 지금 지시문 · 참고 그림 3장 — 얼굴 유사도 평균 / 최저 · 가장 큰 얼굴 높이 · 장당 · 시간):
 *   best GPT Image 2.6 0.81 / 0.73 · 6.0~6.7% · $0.23 · 70초      fast Seedream 5.0 Flash 0.59 / 0.44 · 6.3~7.7% · $0.018 · 18~23초
 *   mid  FLUX.3 1.5K 0.81 / 0.74 · 6.4~7.9% · $0.07 · 39~46초         Nano Banana 3 2K 0.77 / 0.71 · 6.5~7.1% · $0.073 · 18~31초(mid 의 예비)
 *   같은 날 사용자: 「중간으로, 그렇다고 얼굴이 원본과 달라지면 절대 안돼」 → 기본값 mid + 모든 화질에 원본 얼굴 되덮기 · 검사(src/app/booth/jimff/jimff-face.ts).
 *   덮은 뒤 ArcFace: FLUX.3 0.94 / 0.89 · GPT 0.91 / 0.86 · Nano Banana 3 0.88 / 0.81. FLUX.3 는 얼굴이 크게 나와 MID_FRAMING 을 더한다(7.4~7.9% → 6.7~7.0%)
 *   뺀 것: Qwen Image 3 Pro(0.86 이지만 165초 · 1건 시간 초과) · Seedream 5.0 Pro 0.65 · Seedream 5.5 0.55 · Nano Banana 2.1 0.52
 */
export type JimffAiModel = 'best' | 'mid' | 'fast'
export function isAiModel(v: unknown): v is JimffAiModel {
  return v === 'best' || v === 'mid' || v === 'fast'
}

export const SEASONS: Record<JimffSeason, { label: string; band: string; outfit: string }> = {
  xmas: {
    label: '겨울 시상식',
    band: 'JIMFF 겨울 영화제',
    outfit: 'glamorous winter awards-ceremony red-carpet attire: women in floor-length velvet or satin evening gowns in deep jewel tones (burgundy, navy, emerald or black), men in classic black or midnight-blue tuxedos with bow ties, in a calm winter-gala style',
  },
  newyear: {
    label: '신년 시상식',
    band: '2027 정미년',
    outfit: 'elegant Korean New Year awards-ceremony attire: women in modern hanbok-inspired evening gowns (silk in jewel tones with subtle gold embroidery), men in black or navy tuxedos with refined gold embroidery on the lapels',
  },
}

const KST = 9 * 3600_000

/** 날짜로 고른 시즌 — 2027-01-01(한국 시간)부터 신년, 그 전은 겨울(xmas — 이름만 예전 그대로) */
export function seasonOn(ts: number, setting: JimffSeasonSetting = 'auto'): JimffSeason {
  if (setting !== 'auto') return setting
  return new Date(ts + KST).toISOString().slice(0, 10) >= '2027-01-01' ? 'newyear' : 'xmas'
}

export function isSeason(v: unknown): v is JimffSeason {
  return v === 'xmas' || v === 'newyear'
}

/** 포토존 판(사람 없는 레드카펫 포토월) — 서버가 이 주소에서 받아 손님 사진과 함께 보낸다(public/) */
// 2026-12-18 실제 행사 백월(v3 D1 「JIMFFLEX」)로 바꿈 — 예전 photo-zone.jpg 는 옛 이름 CINEMA JEBERIA 벽. 새 이름이라 CDN 캐시도 안 탄다
export const PHOTO_ZONE_PATH = '/assets/booth-programs/jimff/photo-zone-jimfflex.jpg'
/** 몸 비율 · 자세 견본 — 운영계획 PDF 견본(2_커플_AI의상_클래식)에서 얼굴을 모자이크한 것. 큰 머리 · 왜소한 몸을 막는다(12/13 시험) */
export const BODY_REF_PATH = '/assets/booth-programs/jimff/body-ref.jpg'

/** mid(FLUX.3)에만 더하는 말 — 얼굴이 크게(몸이 왜소하게) 나오는 것을 막는다 */
/**
 * 「옷만 입히고 배경만 바꾸기」(2026-12-20 사용자: 「얼굴을 포함한 몸은 그대로 두고, 몸 위에 옷만 새로 입히고, 배경을 생성하는 방식」).
 * 예전 scenePrompt 는 사람을 새로 그려(전신 · 8등신 · 낮은 앵글) 얼굴이 작아지고 다른 얼굴이 되어, 기기 얼굴 검사에서 거의 다 떨어져 원본이 나갔다
 * (운영 12/18~12/20: 레드카펫 요청마다 3~4컷 다시 만들기, 같은 사람 점수 0.55~0.68 · 얼굴 못 찾음).
 * 이제 사진 1의 사람 · 자리 · 크기 · 자세 · 체형 · 얼굴 · 머리 · 손은 그대로 두고 옷과 배경만 바꾼다 → 얼굴이 원본 자리 · 크기라 되덮기 · 검사가 맞는다.
 * 사진 1 = 손님, 사진 2 = 포토존 판(사람 없는 백월), 사진 3 = 얼굴 확대(있을 때)
 */
// 모자는 그대로 — 벗기면 AI 가 이마 · 머리를 새로 그려 다른 얼굴이 된다(2026-12-21 전신 실패 원본으로 확인: 모자 쓴 손님 0/4, 같은 사람 0.53~0.57)
// 2026-12-23 사용자 「합성본의 배경이 다 제각각인데, 딱 옷만 합성해주면 안 돼?」 — 손님은 실제 포토존(JIMFFLEX 백월) 앞에서 찍으니
//   배경은 사진 1 그대로 두고 옷만 바꾼다. 포토존 판(예전 사진 2)은 더 보내지 않는다(그것을 보고 백월을 새로 그려 컷마다 달라졌다).
//   뒤로 지나가는 사람만은 계속 지운다 — 남으면 기기 검사(낯선 사람)에서 떨어져 원본이 나간다. 사진 2 = 얼굴 확대(있을 때)
/**
 * 지시문에 고른 인원을 적을까 — 2026-12-25 현장 342팀에서 「손님이 빠짐」(AI 가 사람을 지움)이 24컷으로 가장 흔한 실패였다.
 * 품질 시험(design-review/jimff-two-review/speed-1225) 결과로 켜고 끈다
 */
export const PEOPLE_IN_PROMPT = false
const peopleLine = (n: number) =>
  `There are exactly ${n} guest${n > 1 ? 's' : ''} in image 1. The result must show all ${n} of them, each in the same place — never remove, merge, crop out or hide anyone, including small children and anyone at the edge of the frame or partly behind another guest.`

export function editPrompt(season: JimffSeason, faceRef: boolean, people = 0): string {
  return [
    'Edit image 1, a photo of guests at a film-festival photo booth. This is a careful photo EDIT that changes ONLY THE CLOTHES — not a new picture.',
    'The guests are the people standing in front, closest to the camera. KEEP EXACTLY AS IN IMAGE 1: the camera framing, crop and zoom, and every guest — same number of guests, same position and size in the frame, same pose, proportions, head angle, face, expression, hair, hats and caps, glasses, hands and hand gestures. Do not move, resize, reshape or re-pose anyone, do not zoom out to show more of the body, and do not redraw or retouch any face. Objects in front of the guests or in their hands stay as they are.',
    'KEEP THE BACKGROUND EXACTLY AS IN IMAGE 1: the photo wall, its lettering and logos, lights, floor, carpet and everything else behind and around the guests stay pixel-for-pixel the same — same colours, brightness, position and scale. Do not redraw, restyle, relight, blur or extend the background, and do not add anything to it.',
    `CHANGE ONLY THE CLOTHES: dress each guest in ${SEASONS[season].outfit}, following each person's pose, with realistic folds and shadows. Gowns have elegant high or boat necklines with sleeves or covered shoulders. Children, if any, wear age-appropriate formal outfits. Replace coats, padding, scarves and bags. Keep every hat, cap, beanie and hair accessory EXACTLY as in image 1 — same shape, colour and position on the head; never take headwear off and never reveal hair or forehead hidden under it.`,
    ...(people > 0 ? [peopleLine(people)] : []),
    'The only other change: anyone behind or beside the guests in image 1 — passers-by, people waiting in line, staff, people in the distance — is removed completely, and the spot is filled with the same background that continues around them. Do not turn them into other guests. The only people in the result are the guests.',
    'Light the new clothes with the light already in image 1 so they blend in naturally. Photorealistic, sharp. No extra text, watermark or logos.',
    ...(faceRef ? ["Image 2 is a reference only: a sharp close-up of the same guests' faces cut from image 1 (same left-to-right order). Do not paste image 2 into the picture or add it as an extra face — use it only so that every face in the result stays faithful to it: same face shape, eyes, eyebrows, nose, lips, skin tone, age and hairstyle."] : []),
  ].join(' ')
}
/** FLUX.3 를 다시 주력으로 쓸 때만 켠다 */
const MID_FRAMING_ON = false
const MID_FRAMING = 'FRAMING (most important): the camera stands far back — full figures from hair to shoes are completely visible with carpet below the shoes, the heads are small: each adult face is only about 5% of the image height, smaller than feels natural, and the bodies are long and tall exactly like image 3.'

/**
 * (2026-12-20부터 안 씀 — editPrompt 로 바꿈. 사람을 새로 그리는 예전 방식, 비교 · 되돌리기용으로 남김)
 * AI 레드카펫 사진 지시문(운영계획(안) 07 · 예상도/AI의상_견본) — 어디서 어떻게 찍었든(사무실 · 거실 · 상반신 · 흐린 조명)
 * 포토존 레드카펫 위에서 시상식 의상으로 정식 촬영한 전신 사진처럼 다시 만든다. 얼굴 · 사람 수 · 손동작은 지킨다.
 * 사진 1 = 손님, 사진 2 = 포토존 판
 */
export function scenePrompt(season: JimffSeason, model: JimffAiModel = 'best'): string {
  return [
    'Image 1 is a casual snapshot of the guests — it may be taken anywhere (office, living room, street), cropped to the upper body, badly lit or tilted.',
    'Image 2 is the official JIMFFLEX red-carpet photo zone of the Jecheon International Music & Film Festival, empty.',
    'Create the official red-carpet photo of THE SAME PEOPLE from image 1, standing on the red carpet in front of the photo wall of image 2, as if a professional festival photographer shot them there.',
    "Identity: every person's face must stay exactly the same individual — same facial structure, eyes, nose, mouth, smile and expression, skin tone, age, hairstyle and hair colour, glasses. They must be instantly recognisable.",
    'People: exactly the same number of people as image 1, nobody added or removed, same left-to-right order and closeness. Keep each person\'s hand gesture (V sign, finger heart, wave, etc.). Show full bodies from head to shoes standing naturally on the carpet — invent natural legs and shoes when image 1 shows only the upper body.',
    `Outfit: replace all their clothes (coats, padding, scarves) with ${SEASONS[season].outfit}, but keep any hat, cap or beanie exactly as worn. Family-friendly elegance: modest necklines, no cleavage, no strapless or plunging cuts. Children wear age-appropriate children\'s formal versions (little velvet party dresses, small suits with bow ties).`,
    'Set: reproduce image 2 exactly — the red backdrop with the scalloped string-light valance, the big cream 3D lettering "JIMFFLEX", the "JECHEON INTERNATIONAL MUSIC & FILM FESTIVAL" line and the "NOW SHOWING · 2026 WINTER · JECHEON" line in identical spelling, font and position, the gold fireworks, the Korean calligraphy logo, the black director\'s chair at left, the red-carpeted stage with its printed front band, the black ceiling with track spotlights. Remove everything from image 1\'s background.',
    "Body: give every adult the body of a film star on a red carpet, so they look stunning and glamorous — the face stays exactly as in image 1, only drawn smaller in the frame. Exact scale: each adult face (chin to hairline) is about 5.5% of the image height, while the whole standing figure (top of hair to shoe soles) is about 62% of the image height — a tall 8.5-heads figure with long legs (hip to sole more than half the height). Men have broad shoulders about three face-widths wide and fill out the tuxedo like a leading actor; women have an elegant, tall actress figure with defined shoulders and a long neck. Children keep natural proportions for their age. Adults wear heels or polished dress shoes.",
    'Image 3 is a BODY-PROPORTION AND POSE REFERENCE only (its faces are pixelated on purpose): draw the people at the same size, scale and body proportions as the people in image 3 — same small head relative to the body, same broad shoulders, same long legs, same height in the frame — and with the same relaxed, elegant red-carpet posture (bodies slightly angled, standing close). Copy nothing else from image 3: not its faces, not its clothes, not the cable or remote in the hand, not its number of people. Faces come only from image 1, and the hand gestures stay as in image 1.',
    'Camera: shot by a professional red-carpet photographer crouching low, lens at about knee height and tilted slightly upward, 35mm-equivalent lens — this classic low angle makes the legs look long and the people tall and elegant. Keep the whole set of image 2 in view (do not crop the lettering or the chair).',
    'Placement: people stand centred on the stage carpet in front of the wall and are tall in the frame — shoes near the bottom edge, tops of the heads just below the "JECHEON INTERNATIONAL MUSIC & FILM FESTIVAL" line; the "NOW SHOWING" line and the Korean calligraphy logo may be partly hidden behind their heads and bodies. The "JIMFFLEX" lettering and the festival line must stay fully visible; heads and raised hands never cover any letter of them.',
    'Lighting: soft, flattering frontal studio key light on faces and outfits, warm spotlights on the wall, natural shadows on the carpet. Photorealistic, sharp, high-end editorial red-carpet photo.',
    'No other text, no watermark, no logos besides those on the set.',
    // MID_FRAMING 은 FLUX.3 가 주력일 때(12/13)만 — 2026-12-20 Nano Banana 3 가 주력이 된 뒤로는 붙이면 얼굴이 너무 작아(높이 5% 아래)
    //   기기 얼굴 검사가 얼굴을 못 찾거나(1 → 0) 같은 사람 점수가 모자라 거의 모든 컷이 원본으로 나갔다
    ...(model === 'mid' && MID_FRAMING_ON ? [MID_FRAMING] : []),
  ].join(' ')
}

// ───────────── AI 수상 부문 · 한 줄 심사평 ─────────────

export interface JimffAward {
  /** 수상 부문 — 「…상」 */
  title: string
  /** 한 줄 심사평 */
  review: string
}

/** AI 에게는 짧게(부문 12자 · 심사평 22자) 부탁하고, 받을 때는 조금 넉넉히 — 넘치면 띄어쓰기에서 자른다 */
export const AWARD_TITLE_ASK = 12
export const AWARD_REVIEW_ASK = 22
export const AWARD_TITLE_MAX = 16
export const AWARD_REVIEW_MAX = 34

/** AI 가 못 쓰면 고르는 기본 수상(인원을 모를 때도 어울리게) */
export const FALLBACK_AWARDS: JimffAward[] = [
  { title: '올겨울 최고의 케미상', review: '눈빛만으로 스크린을 채운 순간' },
  { title: '레드카펫 베스트 포즈상', review: '셔터보다 먼저 준비된 포즈' },
  { title: '올해의 미소상', review: '객석까지 환해지는 미소' },
  { title: '가족 앙상블상', review: '한 프레임에 담긴 완벽한 호흡' },
  { title: '겨울밤 주연상', review: '오늘 밤의 주인공은 바로 여기' },
  { title: '심사위원 특별상', review: '심사위원 모두가 고개를 끄덕인 장면' },
]

export function fallbackAward(seed = Math.random()): JimffAward {
  return FALLBACK_AWARDS[Math.floor(Math.abs(seed) * FALLBACK_AWARDS.length) % FALLBACK_AWARDS.length]
}

export function awardPrompt(season: JimffSeason): string {
  return [
    `너는 제천국제음악영화제 겨울 홍보부스 「JIMFFLEX AWARDS」(${SEASONS[season].label})의 AI 심사위원이다.`,
    '사진 속 사람들(1~6명)의 표정 · 자세 · 분위기 · 인원 구성을 보고 재미있고 따뜻한 수상 부문과 한 줄 심사평을 지어라.',
    `수상 부문: 한국어 ${AWARD_TITLE_ASK}자 이내, 반드시 「상」으로 끝난다. 예: 올겨울 최고의 케미상, 가족 앙상블상, 레드카펫 베스트 포즈상, 올해의 미소상.`,
    `심사평: 한국어 ${AWARD_REVIEW_ASK}자 이내 한 줄(꼭 지킨다), 끝까지 완결된 말, 영화 시상식 심사평처럼. 예: 눈빛만으로 스크린을 채운 두 사람.`,
    '외모 · 몸매 · 나이 · 성별을 평가하거나 관계(연인 · 부부 등)를 단정하지 않는다. 실존 배우 · 영화 · 상 이름을 쓰지 않는다. 따옴표 · 이모지 없이.',
    'JSON 하나로만 답한다: {"title": "...", "review": "..."}',
  ].join('\n')
}

const squash = (v: unknown) => (typeof v === 'string' ? v.replace(/["“”「」『』]/g, '').replace(/\s+/g, ' ').trim() : '')
/** 길면 max 안의 마지막 띄어쓰기에서 자른다(낱말 중간에서 끊기지 않게) */
function clip(v: string, max: number): string {
  if (v.length <= max) return v
  const cut = v.slice(0, max + 1).lastIndexOf(' ')
  return (cut > max / 2 ? v.slice(0, cut) : v.slice(0, max)).replace(/[\s,·]+$/, '')
}

/** AI 답 검사 — 형식이 틀리면 null(기본 수상으로) */
export function parseAward(raw: unknown): JimffAward | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const title = squash(r.title)
  const review = clip(squash(r.review), AWARD_REVIEW_MAX)
  if (title.length < 3 || title.length > AWARD_TITLE_MAX || !title.endsWith('상') || review.length < 4) return null
  return { title, review }
}
