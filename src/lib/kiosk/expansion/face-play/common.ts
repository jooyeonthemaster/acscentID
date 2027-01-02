// 얼굴 놀이 다섯(studio-face-play) — 같이 쓰는 것. 표정 값은 MediaPipe 블렌드셰이프(0~1)이고, 판정은 모두 규칙으로 한다(AI 를 부르지 않는다).

export const FACE_PLAYS = [
  { id: 'act', name: '발연기' },
  { id: 'duo', name: '둘이 얼마' },
  { id: 'yeom', name: '염라' },
  { id: 'smile', name: '웃으면 짐' },
  { id: 'lie', name: '취조실' },
] as const
export type FacePlayId = (typeof FACE_PLAYS)[number]['id']
export const isFacePlay = (v: unknown): v is FacePlayId => FACE_PLAYS.some((p) => p.id === v)

/** 표정 값 — 왼쪽 · 오른쪽을 합친 것만 쓴다 */
export interface Mood { smile: number; jaw: number; browUp: number; browDown: number; wide: number; blink: number; press: number; frown: number; pucker: number; gaze: number; /** 눈썹이 눈에 가까운 정도 — 노려보면 커진다. 사람마다 달라 평소 얼굴과 견준 차이만 쓴다 */ knit: number; /** 입꼬리가 입술보다 처진 정도 — 이것도 차이만 쓴다 */ droop: number }
export const CALM: Mood = { smile: 0, jaw: 0, browUp: 0, browDown: 0, wide: 0, blink: 0, press: 0, frown: 0, pucker: 0, gaze: 0, knit: 0.7, droop: 0 }

export function moodOf(shapes: { categoryName: string; score: number }[]): Mood {
  const v: Record<string, number> = {}
  for (const s of shapes) v[s.categoryName] = s.score
  const g = (n: string) => v[n] ?? 0, { knit, droop } = CALM, two = (n: string) => (g(`${n}Left`) + g(`${n}Right`)) / 2
  return {
    smile: two('mouthSmile'), jaw: g('jawOpen'), browUp: Math.max(g('browInnerUp'), two('browOuterUp')), browDown: two('browDown'), wide: two('eyeWide'), blink: two('eyeBlink'),
    press: Math.max(two('mouthPress'), g('mouthRollLower'), g('mouthRollUpper')), frown: two('mouthFrown'), pucker: Math.max(g('mouthPucker'), g('mouthFunnel')),
    // 눈동자가 가운데에서 벗어난 정도
    gaze: Math.max(two('eyeLookIn'), two('eyeLookOut'), two('eyeLookUp'), two('eyeLookDown')), knit, droop,
  }
}

export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
/** 평소에도 입꼬리가 올라간 사람 — 평소 값을 여기까지 인정하고, 남은 폭에 맞춰 문턱을 줄인다(활짝 웃어도 0.9 언저리가 끝이다) */
export const SMILE_CALM = 0.7
export const smileRoom = (calm: number, full: number) => Math.min(full, Math.max(0.1, 0.9 - calm))
export const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0)
/** 값이 위에서부터 어느 칸에 드나 — [문턱, 내용] 을 큰 것부터 적는다 */
export const tier = <T,>(v: number, steps: readonly (readonly [number, T])[]): T => (steps.find(([at]) => v >= at) ?? steps[steps.length - 1])[1]
export function pickSome<T>(list: readonly T[], n: number, random: () => number = Math.random): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a.slice(0, n)
}
