// 정미년 사주 이야기 SAJU!(nh-saju) — 찍은 사진 → 「새해 소원 카드」 초상 한 장. 서버만 쓴다(DOM · 네트워크 없음).
// 2026-11-17 사용자 요청: 「행사 접는 카드처럼」 — 왼쪽 면은 후광 · 구름 · 한복의 꾸민 초상, 오른쪽 면은 오행 색 원국 + 풀이(saju-print.ts).
// 참고 카드의 행사 이름 · 글씨 · 로고는 따르지 않는다. 분위기(정면 반신 · 무지개 후광 · 뭉게구름 · 밤하늘 · 한복)만 쓴다.
// 모델 · 대기 시간은 새해 관상 초상과 같다(src/lib/booth/programs/portrait.ts PORTRAIT_ATTEMPTS).
// 왼쪽 면은 3:4(900×1200)라 2:3 으로 만들어 위아래를 조금 자른다. 얼굴은 위 40% 쯤, 위 · 아래 가장자리는 비워 둔다.

/**
 * 앞에 선 사람만(롯데시네마 사주 + 손금, 2026-12-25) — 줄이 부스 뒤로 길게 서서 뒤에 선 낯선 사람이 같이 찍힌다.
 * 카메라 가까이 크게 찍힌 사람(들)만 남기고 멀리 작게 보이는 사람은 뺀다. 둘이 함께 선 손님은 둘 다 남는다.
 * people: 기기가 센 앞사람 수(front-people.ts — 가장 큰 얼굴의 0.6배 이상), 없으면 숫자 없이
 */
function frontOnlyRule(people?: number): string {
  const count = people && people > 1 ? ` There are exactly ${people} such people in front — keep all ${people}, side by side, each with their own exact face.` : people === 1 ? ' There is exactly 1 such person in front — the portrait shows that one person only.' : ''
  return [
    `- FOREGROUND ONLY: keep only the person or people standing close to the camera in the foreground (the large, sharp faces near the center).${count}`,
    '- Anyone who appears small, far away, blurred or partly hidden behind them (strangers queuing in the background, passers-by) must NOT appear in the portrait at all — paint the new background in their place. Never turn a background stranger into a second subject.',
  ].join('\n')
}

/**
 * 「살롱」 결(롯데시네마 cine SALON 오픈 이벤트 「살롱 데스티니」, 2026-12-25 고객 드라이브 자료) — 파리 클래식 극장의 붉은 벨벳 · 새틴 · 금빛.
 * 인화지(saju-palm-print.ts)의 붉은 아치 문 안에 들어가는 초상. 한복 · 무지개 후광 대신 클래식 극장 살롱의 초대 손님.
 * 행사 로고 · 글씨는 그리지 않는다(인화지가 따로 얹는다).
 */
const SALON_LOOK = [
  'WARDROBE: elegant, classic evening attire as an invited guest of a Parisian classic theater salon, matched to their own gender presentation — e.g. a dark wine or black velvet jacket or a simple elegant dark dress with a soft cream collar. Tasteful and modest. No crowns, no hats, no masks, no large jewelry. Do NOT add glasses, earrings or any accessory the person is not already wearing in IMAGE 1 — a person without glasses stays without glasses.',
  'COMPOSITION: strictly frontal, head and upper chest, face centered in the upper-middle of a vertical 2:3 frame, eyes looking straight into the lens. Leave calm space above the head and along the left and right edges.',
  'BACKGROUND: a rich deep-red velvet theater curtain with soft vertical folds and a subtle satin sheen, warm golden spotlight glow behind the head, a few soft out-of-focus warm golden bokeh lights, hints of an ornate gilded proscenium at the far edges. Elegant, cozy and festive — a small New Year celebration in a classic Paris cinema salon.',
  'LOOK: classic cinematic portrait photography, warm tungsten light, gentle film grain, rich wine-red and cream-gold palette, crisp realistic face with natural skin texture, flattering but true-to-life.',
]

/** 사주 초상 지시문 — 손님이 고르는 값이 없다. 사진은 이 요청에만 쓰고 저장하지 않는다.
 *  frontOnly: 앞에 선 사람만(롯데시네마). 없으면 예전 지시문 그대로(사진 속 모든 사람을 남긴다 — nh-saju · jimff-saju)
 *  look: 'salon' 이면 롯데시네마 cine SALON 결(붉은 벨벳 · 금빛 조명). 없으면 예전 「새해 소원 카드」(한복 · 무지개 후광) 그대로 */
export function buildSajuPortraitPrompt(opts?: { frontOnly?: boolean; people?: number; look?: 'salon' }): string {
  const salon = opts?.look === 'salon'
  return [
    salon
      ? 'EDIT IMAGE 1 into an elegant New Year portrait of the SAME real person, as an invited guest at a classic Parisian-style cinema salon. This is a playful creative portrait.'
      : 'EDIT IMAGE 1 into a joyful, dreamy New Year "wish card" portrait of the SAME real person, in the style of a retro Korean airbrushed fortune poster. This is a playful creative portrait.',
    '',
    'IDENTITY LOCK — the most important rule:',
    "- Preserve the person's real face exactly: face shape, eyes and eyelids, brows, nose, lips, jawline, moles and marks, skin tone, ethnicity, age and gender presentation.",
    '- They must be instantly recognizable as themselves. Do not beautify, swap or regenerate the face, enlarge the eyes, change the nose or lips, smooth away wrinkles, or lighten/darken the skin. Do not add a beard or mustache they do not have.',
    '- Keep their own expression (if they smile, they still smile) and their own hairstyle.',
    '- GLASSES: if they wear glasses in IMAGE 1, keep the very same glasses on (same frame shape and color). Never remove or add glasses.',
    opts?.frontOnly ? frontOnlyRule(opts.people) : '- If more than one person is in IMAGE 1, keep every person, side by side, each with their own exact face.',
    '',
    ...(salon ? SALON_LOOK : [
    'WARDROBE: a neat, simple traditional Korean hanbok in deep navy or black with a crisp white collar band (dongjeong), matched to their own gender presentation. No crowns, no hats, no jewelry.',
    'COMPOSITION: strictly frontal, head and upper chest, face centered in the upper-middle of a vertical 2:3 frame, eyes looking straight into the lens. Leave calm space above the head and along the left and right edges.',
    'BACKGROUND: a deep twilight indigo-to-violet night sky with tiny soft stars. Directly behind the head, a large glowing circular halo made of soft concentric rainbow bands (red, orange, yellow, green, blue). Big fluffy white and pastel-pink clouds drift around the shoulders and the bottom of the frame. One small glowing red sun disk and one pale full moon float in the upper corners. A few tiny golden sparkles.',
    'LOOK: saturated but soft retro airbrush colors, gentle glow, smooth painterly gradients, crisp realistic face with natural skin texture, festive and warm.',
    ]),
    'DO NOT add any text, calligraphy, seals, captions, logos, watermarks or signatures — no readable letters anywhere. Do not make them resemble any real celebrity or actor. No religious symbols.',
  ].join('\n')
}
