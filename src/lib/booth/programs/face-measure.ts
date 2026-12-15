// FACE! 관상 — 얼굴 특징점(MediaPipe 478점)에서 관상가가 보는 비율을 잰다. 계산만(DOM · 네트워크 없음) — 화면 · 시험이 같이 쓴다.
// 2026-12-08 사용자 지시: 실제 관상처럼 미간 · 눈썹 · 눈 · 코 · 입 · 인중 · 턱을 평가해 결과를 낸다(조사 reports/관상 분석 요소와 FACE 고도화.md).
//
// 원칙(조사에서 정한 것)
//   - 분모는 얼굴 윤곽이 아니라 두 눈동자 가운데 사이(IPD, 468 · 473) — 윤곽 점은 고개 돌림 · 옆머리 · 볼살에 끌린다.
//   - 두 눈동자를 잇는 선이 수평이 되게 점 전체를 돌린 뒤 잰다(눈꼬리 · 입꼬리 · 눈썹 각도).
//   - 크다 · 작다는 문헌 수치가 아니라 같은 장비에서 모은 분포의 백분위(P20 · P80)로 가른다(face-norms.ts).
//   - 고개가 돌았거나 웃거나 입을 벌린 사진은 그 부위를 재지 않는다(quality).
// 사진은 기기 안에서만 본다. 성별 · 나이 · 피부색은 재지 않는다.

export interface Pt { x: number; y: number; z?: number }

/** 잰 값 — 모두 단위 없는 비율 또는 각도(도) */
export const MEASURES = [
  'eyeW', 'eyeOpen', 'eyeTilt', 'eyeGap',
  'browLen', 'browTilt', 'browArch', 'browGap', 'browDense',
  'yintang', 'noseLen', 'noseW', 'philtrum',
  'mouthW', 'mouthCorner', 'lipFull', 'lipRatio',
  'upper', 'middle', 'lower', 'midLower', 'faceLW', 'jawCheek', 'foreheadCheek', 'taper',
] as const
export type MeasureId = (typeof MEASURES)[number]
export type Measures = Partial<Record<MeasureId, number>>

export const MEASURE_LABEL: Record<MeasureId, string> = {
  eyeW: '눈 길이', eyeOpen: '눈의 둥근 정도', eyeTilt: '눈꼬리 각도', eyeGap: '두 눈 사이',
  browLen: '눈썹 길이', browTilt: '눈썹 꼬리 각도', browArch: '눈썹이 휜 정도', browGap: '눈썹과 눈 사이(전택궁)', browDense: '눈썹 짙기',
  yintang: '미간 너비(인당)', noseLen: '코 길이', noseW: '콧방울 너비', philtrum: '인중 길이',
  mouthW: '입 너비', mouthCorner: '입꼬리', lipFull: '입술 두께', lipRatio: '윗입술 · 아랫입술',
  upper: '상정', middle: '중정', lower: '하정', midLower: '중정 : 하정', faceLW: '얼굴 길이 · 너비', jawCheek: '턱 · 광대 너비', foreheadCheek: '이마 · 광대 너비', taper: '이마 ÷ 턱 너비',
}

/** 특징점 번호(MediaPipe Face Mesh) — 2026-12-08 시험 얼굴 48장에 찍어 확인(design-review/face-reading-calib) */
export const LM = {
  irisR: 468, irisL: 473,
  // 눈 — 바깥 · 안쪽 눈꼬리, 윗 · 아래 눈꺼풀 가운데
  eyeOutR: 33, eyeInR: 133, eyeTopR: 159, eyeBotR: 145,
  eyeOutL: 263, eyeInL: 362, eyeTopL: 386, eyeBotL: 374,
  // 눈썹 — 윗선(바깥 → 안쪽) · 아랫선(바깥 → 안쪽)
  browUpR: [70, 63, 105, 66, 107], browLoR: [46, 53, 52, 65, 55],
  browUpL: [300, 293, 334, 296, 336], browLoL: [276, 283, 282, 295, 285],
  glabella: 9, nasion: 168, foreheadTop: 10,
  noseTip: 1, subnasale: 2, alarR: 129, alarL: 358,
  mouthR: 61, mouthL: 291, lipTop: 0, lipInTop: 13, lipInBot: 14, lipBot: 17,
  chin: 152, cheekR: 234, cheekL: 454, jawR: 172, jawL: 397, foreheadR: 54, foreheadL: 284,
} as const

/** 표정 값(blendshape) 가운데 쓰는 것 */
export type Blend = Partial<Record<'mouthSmileLeft' | 'mouthSmileRight' | 'jawOpen' | 'eyeBlinkLeft' | 'eyeBlinkRight' | 'browInnerUp' | 'browOuterUpLeft' | 'browOuterUpRight', number>>

export interface Pose { roll: number; yaw: number; pitch: number }

export type Problem = 'turned' | 'tilted' | 'smile' | 'mouth-open' | 'blink' | 'brow-raised' | 'no-hairline'

export interface FaceMeasure {
  values: Measures
  pose: Pose
  problems: Problem[]
  /** 그림에 쓸 점들(돌리기 전 사진 픽셀) — 상도(相圖) · 측정 화면 */
  points: Record<'glabella' | 'nasion' | 'tip' | 'subnasale' | 'chin' | 'mouthR' | 'mouthL' | 'lipTop' | 'irisR' | 'irisL', Pt> & { hairline?: Pt }
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const deg = (rad: number) => (rad * 180) / Math.PI

/** 머리 자세 — 4×4 변환 행렬(MediaPipe facialTransformationMatrixes, 열 우선)이 있으면 그것, 없으면 점으로 어림 */
export function poseOf(marks: Pt[], matrix?: ArrayLike<number> | null): Pose {
  const r = marks[LM.irisR], l = marks[LM.irisL]
  const roll = deg(Math.atan2(l.y - r.y, l.x - r.x))
  if (matrix && matrix.length >= 16) {
    // 회전 부분 R(열 우선 m[0..2], m[4..6], m[8..10]) → yaw(y축) · pitch(x축)
    const r02 = matrix[8], r12 = matrix[9], r22 = matrix[10]
    return { roll, yaw: deg(Math.atan2(r02, r22)), pitch: deg(Math.atan2(-r12, Math.hypot(r02, r22))) }
  }
  // 어림: 코끝이 양 볼 사이 어디쯤인가(−1 ~ 1)
  const cr = marks[LM.cheekR], cl = marks[LM.cheekL], tip = marks[LM.noseTip]
  const yaw = ((tip.x - cr.x) - (cl.x - tip.x)) / Math.max(1e-6, cl.x - cr.x) * 45
  return { roll, yaw, pitch: 0 }
}

/** 두 눈동자 가운데를 중심으로 점 전체를 -roll 만큼 돌린다 */
function level(marks: Pt[]): Pt[] {
  const c = mid(marks[LM.irisR], marks[LM.irisL])
  const a = -Math.atan2(marks[LM.irisL].y - marks[LM.irisR].y, marks[LM.irisL].x - marks[LM.irisR].x)
  const cos = Math.cos(a), sin = Math.sin(a)
  return marks.map((p) => ({ x: c.x + (p.x - c.x) * cos - (p.y - c.y) * sin, y: c.y + (p.x - c.x) * sin + (p.y - c.y) * cos, z: p.z }))
}

/** 위로 올라갈수록 + 인 각도(사진 y 는 아래로 커진다). from → to 가로 방향은 바깥쪽 */
const rise = (from: Pt, to: Pt) => deg(Math.atan2(from.y - to.y, Math.abs(to.x - from.x)))

/** 점 셋(머리 · 가운데 · 꼬리)에서 가운데가 머리–꼬리 선보다 얼마나 위로 솟았나 ÷ 길이 */
function arch(head: Pt, top: Pt, tail: Pt): number {
  const len = dist(head, tail)
  if (len < 1e-6) return 0
  // 선에서 점까지의 부호 있는 거리(위가 +)
  const cross = ((tail.x - head.x) * (top.y - head.y) - (tail.y - head.y) * (top.x - head.x)) / len
  return (head.x < tail.x ? -cross : cross) / len
}

export interface MeasureInput {
  /** 사진 픽셀 좌표의 478점(MediaPipe 정규 좌표에 사진 크기를 곱한 것) */
  marks: Pt[]
  blend?: Blend
  matrix?: ArrayLike<number> | null
  /** 머리털이 난 선의 y(사진 픽셀) — 머리카락 분할로 찾았을 때만 */
  hairlineY?: number | null
  /** 눈썹 짙기 0~1(눈썹 안쪽과 이마 피부의 밝기 차) — 화면에서 잰다 */
  browDense?: number | null
}

/** 자세 · 표정 문턱 — 시험 얼굴로 잡은 시작값, 부스 시험으로 맞춘다 */
export const GATE = { yaw: 12, pitch: 15, roll: 12, smile: 0.45, jawOpen: 0.18, blink: 0.55, brow: 0.55 }

export function measureFace(input: MeasureInput): FaceMeasure {
  const raw = input.marks
  const pose = poseOf(raw, input.matrix)
  const b = input.blend ?? {}
  const problems: Problem[] = []
  if (Math.abs(pose.yaw) > GATE.yaw || Math.abs(pose.pitch) > GATE.pitch) problems.push('turned')
  if (Math.abs(pose.roll) > GATE.roll) problems.push('tilted')
  const smile = Math.max(b.mouthSmileLeft ?? 0, b.mouthSmileRight ?? 0)
  if (smile > GATE.smile) problems.push('smile')
  if ((b.jawOpen ?? 0) > GATE.jawOpen) problems.push('mouth-open')
  if (Math.max(b.eyeBlinkLeft ?? 0, b.eyeBlinkRight ?? 0) > GATE.blink) problems.push('blink')
  if (Math.max(b.browInnerUp ?? 0, b.browOuterUpLeft ?? 0, b.browOuterUpRight ?? 0) > GATE.brow) problems.push('brow-raised')

  const m = level(raw)
  const P = (i: number) => m[i]
  const ipd = dist(P(LM.irisR), P(LM.irisL))
  const v: Measures = {}

  // 눈(감찰관)
  const eyeWR = dist(P(LM.eyeOutR), P(LM.eyeInR)), eyeWL = dist(P(LM.eyeOutL), P(LM.eyeInL))
  const eyeW = (eyeWR + eyeWL) / 2
  v.eyeW = eyeW / ipd
  v.eyeGap = dist(P(LM.eyeInR), P(LM.eyeInL)) / eyeW
  if (!problems.includes('blink')) {
    v.eyeOpen = (dist(P(LM.eyeTopR), P(LM.eyeBotR)) + dist(P(LM.eyeTopL), P(LM.eyeBotL))) / 2 / eyeW
    // 눈꼬리 — 안쪽 눈꼬리에서 바깥 눈꼬리로 올라가면 +
    v.eyeTilt = (rise(P(LM.eyeInR), P(LM.eyeOutR)) + rise(P(LM.eyeInL), P(LM.eyeOutL))) / 2
  }

  // 눈썹(보수관 · 형제궁) — 머리 = 윗선 · 아랫선 안쪽 끝의 가운데, 꼬리 = 바깥 끝의 가운데
  const brow = (up: readonly number[], lo: readonly number[]) => {
    const head = mid(P(up[4]), P(lo[4])), tail = mid(P(up[0]), P(lo[0])), top = mid(P(up[2]), P(lo[2]))
    return { head, tail, top, len: dist(head, tail) }
  }
  const br = brow(LM.browUpR, LM.browLoR), bl = brow(LM.browUpL, LM.browLoL)
  v.browLen = (br.len + bl.len) / 2 / eyeW
  v.yintang = dist(mid(P(LM.browUpR[4]), P(LM.browLoR[4])), mid(P(LM.browUpL[4]), P(LM.browLoL[4]))) / eyeW
  if (!problems.includes('brow-raised')) {
    v.browTilt = (rise(br.head, br.tail) + rise(bl.head, bl.tail)) / 2
    v.browArch = (arch(br.head, br.top, br.tail) + arch(bl.head, bl.top, bl.tail)) / 2
    // 눈썹 아랫선 가운데 → 윗눈꺼풀 가운데(두께가 섞이지 않게 아랫선)
    v.browGap = (dist(P(LM.browLoR[2]), P(LM.eyeTopR)) + dist(P(LM.browLoL[2]), P(LM.eyeTopL))) / 2 / ipd
  }
  if (input.browDense != null) v.browDense = input.browDense

  // 코(심변관 · 재백궁)
  v.noseLen = dist(P(LM.nasion), P(LM.subnasale)) / ipd
  v.noseW = dist(P(LM.alarR), P(LM.alarL)) / dist(P(LM.eyeInR), P(LM.eyeInL))

  // 입(출납관) · 인중 — 웃거나 입을 벌리면 재지 않는다
  const mouthOk = !problems.includes('smile') && !problems.includes('mouth-open')
  const lower = P(LM.chin).y - P(LM.subnasale).y
  if (mouthOk) {
    const mw = dist(P(LM.mouthR), P(LM.mouthL))
    v.mouthW = mw / ipd
    const centre = (P(LM.lipInTop).y + P(LM.lipInBot).y) / 2
    v.mouthCorner = (centre - (P(LM.mouthR).y + P(LM.mouthL).y) / 2) / mw
    const up = dist(P(LM.lipTop), P(LM.lipInTop)), lo = dist(P(LM.lipInBot), P(LM.lipBot))
    v.lipFull = (up + lo) / mw
    v.lipRatio = up / Math.max(1e-6, lo)
    v.philtrum = (P(LM.lipTop).y - P(LM.subnasale).y) / lower
  }

  // 삼정 — 상정은 머리털 선을 찾았을 때만(돌린 좌표로 옮긴다)
  const glab = P(LM.glabella).y, sub = P(LM.subnasale).y, chin = P(LM.chin).y
  let hairline: Pt | undefined
  if (input.hairlineY != null) {
    const c = mid(raw[LM.irisR], raw[LM.irisL])
    const a = -Math.atan2(raw[LM.irisL].y - raw[LM.irisR].y, raw[LM.irisL].x - raw[LM.irisR].x)
    // 머리털 선은 이마 가운데(10 번 점 세로줄) 위의 점으로 본다
    const hx = raw[LM.foreheadTop].x, hy = input.hairlineY
    const ry = c.y + (hx - c.x) * Math.sin(a) + (hy - c.y) * Math.cos(a)
    // 상정이 얼굴 길이의 22% 보다 짧으면 앞머리 끝을 머리털 선으로 잘못 본 것이다(시험 얼굴의 진짜 상정은 25% 이상)
    if ((glab - ry) / (chin - ry) >= 0.22) {
      const total = chin - ry
      hairline = { x: hx, y: hy }
      v.upper = (glab - ry) / total
      v.middle = (sub - glab) / total
      v.lower = (chin - sub) / total
    }
  }
  if (v.upper == null) problems.push('no-hairline')
  // 중정 ÷ (중정 + 하정) — 머리털 선이 없어도 늘 잰다
  v.midLower = (sub - glab) / (chin - glab)

  // 얼굴형 — 고개가 돌면 윤곽 점이 끌리므로 재지 않는다
  if (!problems.includes('turned')) {
    const cheek = dist(P(LM.cheekR), P(LM.cheekL))
    // 얼굴 길이는 메쉬 꼭대기(10)까지 — 머리털 선은 앞머리 · 이마 넓이에 따라 들쭉날쭉해 얼굴형에는 쓰지 않는다
    v.faceLW = (chin - P(LM.foreheadTop).y) / cheek
    v.jawCheek = dist(P(LM.jawR), P(LM.jawL)) / cheek
    v.foreheadCheek = dist(P(LM.foreheadR), P(LM.foreheadL)) / cheek
    // 위가 넓은가 아래가 넓은가(甲 · 由 자 얼굴)
    v.taper = v.foreheadCheek / v.jawCheek
  }

  return {
    values: v, pose, problems,
    points: {
      glabella: raw[LM.glabella], nasion: raw[LM.nasion], tip: raw[LM.noseTip], subnasale: raw[LM.subnasale], chin: raw[LM.chin],
      mouthR: raw[LM.mouthR], mouthL: raw[LM.mouthL], lipTop: raw[LM.lipTop], irisR: raw[LM.irisR], irisL: raw[LM.irisL],
      ...(hairline ? { hairline } : {}),
    },
  }
}

/**
 * 손이 얼굴 위에 있나 — 턱 괴기 · 볼에 손 · 얼굴 옆 브이(2026-12-15 사용자: 「관상 결과지에 얼굴에 손 없애」 — 손을 댄 채 찍히면 결과 사진에 손이 남고 얼굴 둘레도 손을 따라 잰다).
 * face · hand 는 같은 그림의 비율 좌표. 얼굴 점의 둘레 상자를 옆으로 10% · 아래로 15%(턱 밑) 넓혀, 손 점 셋 이상이 그 안이면 얼굴 위의 손
 */
export function handOnFace(face: Pt[], hands: Pt[][]): boolean {
  if (!face.length) return false
  const xs = face.map((p) => p.x), ys = face.map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const w = x1 - x0, h = y1 - y0
  const box = { x0: x0 - w * 0.1, x1: x1 + w * 0.1, y0, y1: y1 + h * 0.15 }
  return hands.some((hand) => hand.filter((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1).length >= 3)
}
