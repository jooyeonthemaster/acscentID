// FACE! 관상 — 잰 비율 → 관상 풀이 표(face-reading.ts) 검사.
// npm run test:nh-awards
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  binOf, EAR_PROMPT, faceReportOf, MOODS, faceStoryOf, OFFICE_ORDER, PALACES, AGE_BANDS, parseEar, readFaceMeasure,
  type FaceReport, type PalaceId, type AgeBand, type EarTraits,
} from '../face-reading'
import { FACE_NORMS } from '../face-norms'
import { handOnFace, MEASURES, type MeasureId, type Measures, type Problem } from '../face-measure'

/** 모든 값이 가운데(P50)인 얼굴 */
const median = (): Measures => Object.fromEntries(MEASURES.map((id) => [id, FACE_NORMS[id][1]])) as Measures
/** 분포 끝으로 민 값 — 'L' 은 P20 아래, 'H' 는 P80 위 */
const at = (id: MeasureId, bin: 'L' | 'M' | 'H') => {
  const [p20, p50, p80] = FACE_NORMS[id]
  const span = p80 - p20
  return bin === 'L' ? p20 - span * 0.6 : bin === 'H' ? p80 + span * 0.6 : p50
}
const report = (values: Measures, problems: Problem[] = [], palace: PalaceId = 'work', age: AgeBand | null = null, ear: EarTraits | null = null) =>
  faceReportOf({ measure: { values, problems }, palace, age, ear })

/** 판정하지 않기로 한 것(수명 · 질병 · 혼인 · 자녀 · 범죄 · 외모 우열) */
const BANNED = /사망|죽|단명|요절|병(?!풍)|질병|수명|결혼|이혼|혼인|배우자|자녀|자식|과부|홀아비|범죄|감옥|형벌|못생|추하|흉하|박복|가난/

function allText(r: FaceReport): string {
  const v = [...OFFICE_ORDER.map((id) => r.offices[id]), r.yintang, r.philtrum, r.chin, r.hero].filter(Boolean)
  return [
    ...v.flatMap((x) => [x!.label, x!.reading, x!.observe, x!.classic?.text ?? '']),
    r.shape.reading, r.sanTing.reading, r.palace.reading, r.palace.advice, r.liuNian?.line ?? '', r.closing.reading,
    ...Object.values(faceStoryOf(r)).flatMap((x) => (typeof x === 'string' ? [x] : Array.isArray(x) ? x : Object.values(x))),
  ].join('\n')
}

test('칸 — P20 아래 L, P80 위 H, 가운데 M · 백분위는 1~99', () => {
  for (const id of MEASURES) {
    assert.equal(binOf(id, at(id, 'L')).bin, 'L', id)
    assert.equal(binOf(id, at(id, 'M')).bin, 'M', id)
    assert.equal(binOf(id, at(id, 'H')).bin, 'H', id)
    for (const b of ['L', 'M', 'H'] as const) { const { pct } = binOf(id, at(id, b) * 3); assert.ok(pct >= 1 && pct <= 99, id) }
  }
})

test('같은 얼굴 → 같은 풀이', () => {
  const v = { ...median(), eyeOpen: at('eyeOpen', 'L'), noseW: at('noseW', 'H') }
  assert.deepEqual(report(v, [], 'money', '40'), report(v, [], 'money', '40'))
})

test('가늘고 긴 눈 → 鳳眼이 주인공', () => {
  const r = report({ ...median(), eyeOpen: at('eyeOpen', 'L') })
  assert.equal(r.offices.eye.type?.hanja, '鳳眼')
  assert.equal(r.hero.office, 'eye')
  assert.equal(faceStoryOf(r).keyword, '鳳眼')
})

test('콧방울이 넓으면 胡羊鼻 · 재백궁은 창고가 두텁다', () => {
  const r = report({ ...median(), noseW: at('noseW', 'H') }, [], 'money')
  assert.equal(r.offices.nose.type?.hanja, '胡羊鼻')
  assert.equal(r.hero.office, 'nose')
  assert.match(r.palace.reading, /창고/)
})

test('웃은 얼굴은 입 크기를 재지 않는다', () => {
  const r = report({ ...median(), mouthW: at('mouthW', 'H') }, ['smile'])
  assert.equal(r.offices.mouth.label, '웃는 입')
  assert.notEqual(r.hero.office, 'mouth')
})

test('머리털 선이 없으면 상정 없이 중정 · 하정만(합 100)', () => {
  const v = median()
  delete v.upper; delete v.middle; delete v.lower
  const r = report(v)
  assert.equal(r.sanTing.upper, undefined)
  assert.equal(r.sanTing.middle + r.sanTing.lower, 100)
  assert.equal(r.noForehead, true)
})

test('나이대를 고르면 유년 한 줄, 안 고르면 궁 조언', () => {
  const v = median()
  for (const a of AGE_BANDS) assert.ok(report(v, [], 'work', a.id).liuNian?.line.includes(a.label), a.id)
  const r = report(v)
  assert.equal(r.liuNian, null)
  assert.equal(faceStoryOf(r).lines[2], r.palace.advice)
})

test('어떤 조합에서도 금지한 풀이가 없고 빈 칸이 없다', () => {
  // 결정적인 의사 난수(같은 조합을 매번 본다)
  let seed = 20261208
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
  const ears: (EarTraits | null)[] = [null, { visible: 'hidden' }, { visible: 'clear', height: 'above', lobe: 'small' }, { visible: 'clear', height: 'level', lobe: 'full' }, { visible: 'partly', height: 'below', lobe: 'unknown' }]
  const seen = new Set<string>()
  for (let n = 0; n < 800; n++) {
    const v = Object.fromEntries(MEASURES.map((id) => [id, at(id, (['L', 'M', 'H'] as const)[Math.floor(rand() * 3)])])) as Measures
    if (rand() < 0.3) { delete v.upper; delete v.middle; delete v.lower }
    const problems: Problem[] = rand() < 0.15 ? ['smile'] : []
    const r = report(v, problems, PALACES[n % 4].id, rand() < 0.5 ? AGE_BANDS[n % 5].id : null, ears[n % ears.length])
    const text = allText(r)
    assert.doesNotMatch(text, BANNED, `금지어: ${text.match(BANNED)?.[0]}`)
    assert.doesNotMatch(text, /undefined|NaN|null/)
    for (const id of OFFICE_ORDER) assert.ok(r.offices[id].reading.length > 10, id)
    seen.add(`${r.hero.office}:${r.hero.type?.hanja}`)
  }
  // 주인공이 한두 가지로 쏠리지 않는다
  assert.ok(seen.size >= 12, `주인공 종류 ${seen.size}`)
})

test('요청 값 검사 — 아는 이름 · 상식 범위만, 6개 미만이면 받지 않는다', () => {
  assert.equal(readFaceMeasure(null), null)
  assert.equal(readFaceMeasure({ values: { eyeW: 0.4 } }), null)
  const ok = readFaceMeasure({ values: { ...median(), hack: 1, eyeW: Infinity, noseW: 1e9 }, problems: ['smile', 'evil'] })
  assert.ok(ok)
  assert.equal('hack' in ok!.values, false)
  assert.equal(ok!.values.eyeW, undefined)
  assert.equal(ok!.values.noseW, undefined)
  assert.deepEqual(ok!.problems, ['smile'])
})

test('귀 — 정해진 값만 받는다 · 지시문에 사람을 평가하는 칸이 없다', () => {
  assert.deepEqual(parseEar('```json\n{"visible":"clear","height":"above","lobe":"full"}\n```'), { visible: 'clear', height: 'above', lobe: 'full' })
  assert.deepEqual(parseEar('{"visible":"partly","height":"weird"}'), { visible: 'partly', height: 'unknown', lobe: 'unknown' })
  assert.throws(() => parseEar('{"visible":"maybe"}'))
  assert.doesNotMatch(EAR_PROMPT, /gender|age|beauty|attractive|ethnic/i)
})

test('풀이마다 까닭(잰 것을 말로)이 붙고, 고른 기색이 들어간다', () => {
  const r = faceReportOf({ measure: { values: { ...median(), eyeOpen: at('eyeOpen', 'L') }, problems: [] }, palace: 'people', mood: 'autumn', ear: { visible: 'clear', height: 'level', lobe: 'full' } })
  assert.ok(r.offices.eye.why.includes('눈이 가늘고 길다'))
  for (const id of OFFICE_ORDER) assert.ok(r.offices[id].why.length > 0, id)
  assert.ok(r.shape.why.length > 0 && r.sanTing.why.length > 0)
  assert.equal(r.qiSe?.hanja, '秋黃')
  assert.match(r.qiSe!.classic.text, /春青、夏紅、秋黃、冬白/)
  assert.equal(MOODS.length, 4)
  assert.equal(faceReportOf({ measure: { values: median(), problems: [] }, palace: 'work' }).qiSe, null)
})

// 2026-12-15 사용자: 「관상 결과지에 얼굴에 손 없애」 — 촬영 때 손이 얼굴 위면 'hand'(안 찍는다)
test('얼굴 위의 손 — 턱 괴기 · 볼 옆 브이는 걸리고, 내린 손 · 멀리 든 손은 아니다', () => {
  // 얼굴: x 0.4~0.6, y 0.2~0.5 (둘레만)
  const face = [{ x: 0.4, y: 0.2 }, { x: 0.6, y: 0.2 }, { x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 }, { x: 0.5, y: 0.35 }]
  const hand = (cx: number, cy: number) => Array.from({ length: 21 }, (_, i) => ({ x: cx + ((i % 5) - 2) * 0.012, y: cy + (Math.floor(i / 5) - 2) * 0.015 }))
  assert.equal(handOnFace(face, [hand(0.58, 0.5)]), true, '턱 괴기')
  assert.equal(handOnFace(face, [hand(0.62, 0.3)]), true, '볼 옆 브이')
  assert.equal(handOnFace(face, [hand(0.5, 0.9)]), false, '가슴 아래로 내린 손')
  assert.equal(handOnFace(face, [hand(0.85, 0.35)]), false, '얼굴에서 먼 손')
  assert.equal(handOnFace(face, []), false)
  assert.equal(handOnFace([], [hand(0.5, 0.35)]), false)
})
