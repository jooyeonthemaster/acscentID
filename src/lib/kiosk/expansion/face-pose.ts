// 얼굴값 — 고개를 들거나 숙인 만큼 얼굴 점을 바로 세워 다시 잰다. 카메라가 낮으면 코가 짧게 재져 관상 이름이 바뀌었다(2027-01-01).
// 공용 face-measure.ts 는 JIMFFLEX · FACE! 도 써서 그대로 둔다. 깊이(z)는 사진 한 장에서 어림한 것이라, 시험에서 나아진 값만 바꾼다:
// 같은 가상 얼굴 셋을 들고 · 숙인 사진 여섯 장에서 눈 크기 · 입술 두께 · 얼굴형은 오히려 나빠져 뺐다.

import { measureFace, type FaceMeasure, type MeasureId, type Pt } from '@/lib/booth/programs/face-measure'

/** 기준값(face-norms.ts)을 잰 얼굴들의 고개 각도(도) — 여기에 맞춰야 같은 자로 견준다 */
const BASE = 3
/** 이보다 크게는 돌리지 않는다 — 깊이가 어림이라 멀리 돌릴수록 틀린다 */
const MOST = 25
const FIXED: MeasureId[] = ['noseLen', 'philtrum', 'midLower', 'mouthCorner', 'lipRatio', 'eyeTilt', 'browTilt', 'browArch', 'browGap']

export function straighten(measure: FaceMeasure, marks: Pt[]): FaceMeasure {
  const turn = Math.max(-MOST, Math.min(MOST, BASE - measure.pose.pitch))
  if (!measure.pose.pitch || Math.abs(turn) < 1) return measure
  const a = (turn * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a)
  const fixed = measureFace({ marks: marks.map((p) => ({ x: p.x, y: p.y * cos - (p.z ?? 0) * sin, z: p.y * sin + (p.z ?? 0) * cos })) }).values
  const values = { ...measure.values }
  for (const id of FIXED) if (values[id] != null && fixed[id] != null) values[id] = fixed[id]
  // 이마를 잰 얼굴은 가운데 · 아래도 같은 비율로 나눈다
  if (values.upper != null && values.midLower != null) { values.middle = (1 - values.upper) * values.midLower; values.lower = 1 - values.upper - values.middle }
  return { ...measure, values }
}
