// PALM! 손금 — 손 모양 · 손금 선을 잰 값(계산만, DOM 없음 · 화면 · 서버 · 시험이 같이 쓴다).
// 기기가 찍은 사진에서 MediaPipe 손 21점으로 손바닥 · 손가락 비율을 재고(measureHand), palm-scan.ts 가 손금 선 넷을 따라 그어 선의 값을 더한다.
// 값은 모두 손 안의 비(比)라 사진 크기 · 거리와 상관없다. 점 번호: 0 손목 · 1~4 엄지 · 5~8 검지 · 9~12 중지 · 13~16 약지 · 17~20 새끼.

export interface Pt { x: number; y: number }

export type PalmMeasureId =
  // 손 모양
  | 'palmRatio'   // 손바닥 세로 / 가로(손목 → 중지 뿌리 ÷ 검지 뿌리 → 새끼 뿌리)
  | 'fingerRatio' // 중지 길이 / 손바닥 세로
  | 'digitRatio'  // 검지 / 약지 길이(2D:4D — 뿌리 마디에서 끝까지로 잰 어림)
  | 'indexMiddle' // 검지 / 중지
  | 'pinkyReach'  // 새끼 끝 높이 — 약지 끝마디 금(DIP)을 1 로, 약지 뿌리를 0 으로
  | 'thumbLen'    // 엄지(둘째 마디 → 끝) / 검지
  | 'thumbAngle'  // 엄지와 검지가 벌어진 각(도)
  | 'spread'      // 이웃 손가락 사이 평균 각(도)
  // 손금 선(palm-scan.ts)
  | 'lifeArc'     // 생명선이 손바닥 가운데로 휘어 나온 정도 — 엄지 뿌리에서 가장 먼 곳까지 / 손바닥 가로
  | 'lifeReach'   // 생명선이 손목 쪽으로 내려간 정도(0~1, 1 = 손목 금까지)
  | 'headSlope'   // 두뇌선 기울기(도) — 손바닥 가로선 기준, 클수록 손목 쪽으로 내려간다
  | 'headLen'     // 두뇌선 길이 — 손바닥 가로 기준(1 = 새끼 쪽 끝까지)
  | 'headCurve'   // 두뇌선 휨(가운데가 현에서 벗어난 정도 / 현 길이)
  | 'heartEnd'    // 감정선 끝 — 가로 자리(−1 = 검지 아래, 0 = 중지 아래, 1 = 새끼 쪽)
  | 'heartCurve'  // 감정선 휨
  | 'heartLen'    // 감정선 길이 — 손바닥 가로 기준
  | 'joined'      // 두뇌선 · 생명선 시작이 붙어 가는 길이(손바닥 세로 기준, 0 = 떨어져 시작)
  | 'lifeClear' | 'headClear' | 'heartClear' | 'fateClear' // 선의 뚜렷함 0~1(둘레보다 얼마나 진한가)

export type PalmValues = Partial<Record<PalmMeasureId, number>>
export type PalmProblem = 'closed' | 'back' | 'far' | 'cut' | 'no-hand'
export interface PalmMeasure {
  values: PalmValues
  /** 손님의 실제 손(찍은 사진은 거울이라 MediaPipe 이름이 곧 실제 손) */
  hand: 'left' | 'right' | null
  problems: PalmProblem[]
  /** 잰 곳 수(화면 「손 ○곳을 재었소」) */
  count: number
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const sub = (a: Pt, b: Pt) => ({ x: a.x - b.x, y: a.y - b.y })
const angle = (a: Pt, b: Pt) => {
  const d = Math.acos(Math.max(-1, Math.min(1, (a.x * b.x + a.y * b.y) / (Math.hypot(a.x, a.y) * Math.hypot(b.x, b.y) || 1))))
  return (d * 180) / Math.PI
}
/** 손가락 길이 — 마디를 따라 더한다(굽어도 같은 길이) */
const finger = (m: Pt[], ids: number[]) => ids.slice(1).reduce((s, id, i) => s + dist(m[ids[i]], m[id]), 0)

export const FINGERS = { thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], little: [17, 18, 19, 20] } as const

/** 손바닥 좌표 — 원점 손목(0), v 축 = 손목 → 중지 뿌리(길이 1), u 축 = 그에 수직 · 새끼 쪽이 + · 길이는 손바닥 가로의 반 */
export interface PalmFrame { o: Pt; u: Pt; v: Pt; /** u 한 칸의 실제 길이 / v 한 칸의 실제 길이 */ k: number; length: number; width: number }

export function frameOf(m: Pt[]): PalmFrame {
  const o = m[0]
  const v = sub(m[9], o)
  const length = Math.hypot(v.x, v.y)
  const width = dist(m[5], m[17])
  let ux = -v.y / length, uy = v.x / length
  const span = sub(m[17], m[5])
  if (ux * span.x + uy * span.y < 0) { ux = -ux; uy = -uy }
  const half = width / 2
  return { o, v, u: { x: ux * half, y: uy * half }, k: half / length, length, width }
}
export const toImage = (f: PalmFrame, u: number, v: number): Pt => ({ x: f.o.x + f.u.x * u + f.v.x * v, y: f.o.y + f.u.y * u + f.v.y * v })
export function toPalm(f: PalmFrame, p: Pt): { u: number; v: number } {
  // [u v] 행렬의 역
  const det = f.u.x * f.v.y - f.u.y * f.v.x
  const d = sub(p, f.o)
  return { u: (d.x * f.v.y - d.y * f.v.x) / det, v: (f.u.x * d.y - f.u.y * d.x) / det }
}

/** 손 모양 값 — 21점(사진 픽셀) */
export function measureHand(m: Pt[]): PalmValues {
  const f = frameOf(m)
  const len = { thumb: finger(m, [2, 3, 4]), index: finger(m, [...FINGERS.index]), middle: finger(m, [...FINGERS.middle]), ring: finger(m, [...FINGERS.ring]), little: finger(m, [...FINGERS.little]) }
  // 새끼 끝 높이 — 약지 축에 비춰 잰다
  const ringAxis = sub(m[16], m[13]), ringLen = Math.hypot(ringAxis.x, ringAxis.y)
  const along = (p: Pt) => ((p.x - m[13].x) * ringAxis.x + (p.y - m[13].y) * ringAxis.y) / ringLen
  const dip = along(m[15])
  const dirs = [[5, 8], [9, 12], [13, 16], [17, 20]].map(([a, b]) => sub(m[b], m[a]))
  const spread = (angle(dirs[0], dirs[1]) + angle(dirs[1], dirs[2]) + angle(dirs[2], dirs[3])) / 3
  return {
    palmRatio: f.length / f.width,
    fingerRatio: len.middle / f.length,
    digitRatio: len.index / len.ring,
    indexMiddle: len.index / len.middle,
    pinkyReach: dip > 0 ? along(m[20]) / dip : undefined,
    thumbLen: len.thumb / len.index,
    thumbAngle: angle(sub(m[4], m[2]), sub(m[8], m[5])),
    spread,
  }
}

/** 흐린 정도(0~1) → 말 */
export const clearWord = (c: number | undefined) => (c == null ? '—' : c >= 0.55 ? '뚜렷함' : c >= 0.3 ? '보통' : '옅음')
