// TONE!(셋 중 고르기 행사) 스튜디오 사진의 지시문(서버 전용) — 손님이 찍은 컷을 「단색 벽 앞 스튜디오에서 다시 찍은 같은 사진」으로 고친다.
// 벽은 기기가 색 계산으로 지우고 손님 색 종이를 놓는다(src/app/booth/programs/chroma-key.ts). 얼굴 · 표정 · 머리 · 옷 · 손 · 자리는 그대로,
// 바뀌는 것은 배경 · 조명뿐이다(피부 보정 · 화장 · 옷 갈아입히기 없음 — 아이 손님도 같은 규칙).
// 2026-12-24 시험(Seedream 5.0 Flash, 가상 인물 17장): 얼굴 유사도 0.93~0.97 · 얼굴 자리 0.3% 이내 · 11~16초 · 장당 $0.018

export type StudioWall = 'green' | 'blue'
const WALL: Record<StudioWall, { name: string; hex: string }> = { green: { name: 'green', hex: '#00B140' }, blue: { name: 'blue', hex: '#0047BB' } }

export function toneStudioPrompt(wall: StudioWall): string {
  const { name, hex } = WALL[wall]
  return `Retouch this photo booth snapshot so that it looks as if it had been taken in a professional photo studio in front of a chroma key wall.
BACKGROUND: replace everything behind the people with one perfectly even chroma key ${name} (${hex}), the same ${name} from edge to edge: no shadow on it, no gradient, no floor line, no objects and nobody from the background. The ${name} is seen everywhere between hair strands, fingers and arms.
LIGHT: one large, very soft key light from the front, slightly above and to the left, with a gentle fill, so that the face is bright, even and flattering. Clean neutral white balance, no colour cast left over from the old room. The wall is far behind the people: no ${name} light or ${name} reflection on hair, skin or clothes, and no bright rim, glow or outline around them. The edges are natural and complete, with fine individual hair strands.
SKIN: the person's own skin with its natural texture and exactly the same skin colour; only the greasy shine and the colour cast of the old light are gone.
EVERYTHING ELSE IS THE SAME PHOTO: the same people, faces, expressions, skin colours, head angles, gaze, hairstyles, hair length and hair colour, glasses, poses, hands with every finger in the same place, and exactly the same clothes with the same colours, necklines, patterns and folds. The framing, the head size and the position in the picture are the same. Add nothing: no makeup, no jewellery, no props.
Photorealistic, sharp, no text, no frame.`
}
