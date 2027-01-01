// 얼굴값(studio-face-value) — 어떤 얼굴이 와도 여덟 칸이 말로 채워지는지 · 문장 금지어 · 등록
// npm run test:kiosk-face-value
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FACE_NORMS } from '@/lib/booth/programs/face-norms'
import { measureFace, MEASURES, type Measures, type Problem } from '@/lib/booth/programs/face-measure'
import { MEAN_FACE } from '@/app/kiosk/experience/expansion/face-value/fx/fx-face-data'
import { straighten } from '../face-pose'
import { faceTicket, faceValueOf } from '../face-value'
import { FACE_LINES, FACE_VOICE_IDS, FACE_VOICES } from '../face-value-lines'
import { EXPANSION_IDS, EXPANSION_META } from '../types'

let seed = 7
const rand = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff }
/** 기준값 둘레에서 아무 얼굴이나 — L · M · H 칸이 고루 나오게 */
function anyFace(): { values: Measures; problems: Problem[] } {
  const values: Measures = {}
  for (const id of MEASURES) { const [a, , c] = FACE_NORMS[id]; values[id] = a + (c - a) * (rand() * 2.4 - 0.7) }
  const problems: Problem[] = []
  if (rand() < 0.2) { delete values.upper; delete values.middle; delete values.lower; problems.push('no-hairline') }
  if (rand() < 0.1) { problems.push('smile'); delete values.mouthW; delete values.mouthCorner; delete values.lipFull; delete values.lipRatio; delete values.philtrum }
  return { values, problems }
}

test('아무 얼굴 4,000명 — 빈 말 없음 · 문장이 모두 쓰인다', () => {
  const used = new Set<string>(), titles = new Map<string, number>()
  for (let i = 0; i < 4000; i++) {
    const face = anyFace()
    for (const voice of FACE_VOICE_IDS) {
      const v = faceValueOf(face, voice)
      assert.ok(v.items.length >= 7, String(v.items.length))
      for (const it of v.items) { assert.ok(it.say, `${it.band} ${it.type} ${it.hanja}`); used.add(it.say) }
      assert.ok(v.shape.say, v.shape.name); used.add(v.shape.say)
      // 일 년 내내 쓰는 글 · 어려운 관상 말이 새지 않는다
      for (const it of v.items) assert.ok(!/새해|하정|가장 길어요/.test([it.reading, it.plus, it.tip, ...it.observe].join(' ')) && !/지각$|인당$/.test(it.type), `${it.type} ${it.reading} ${it.tip}`)
      assert.ok(!/새해/.test(v.shape.reading), v.shape.reading)
      assert.ok(!v.title.startsWith('할 말이 많은'), v.hero)
      if (voice === 'pal') titles.set(v.title, (titles.get(v.title) ?? 0) + 1)
    }
  }
  const unused = Object.entries(FACE_LINES).filter(([, l]) => !used.has(l.pal)).map(([k]) => k)
  assert.deepEqual(unused, [])
  console.log('제목', titles.size, '가지 · 가장 잦은 것', Math.round((Math.max(...titles.values()) / 4000) * 100), '%')
})

test('문장 — 셋 다 있고, 길이 · 금지어', () => {
  const bad = /못생|잘생|예쁘|미남|미녀|수명|죽|질병|암에|이혼|결혼|임신|대박|부자 된|남자|여자|아저씨|아줌마|살쪘|뚱|늙/
  for (const [key, l] of Object.entries(FACE_LINES)) for (const id of FACE_VOICE_IDS) {
    assert.ok(l[id].length >= 12 && l[id].length <= 62, `${key} ${id} ${l[id].length}`)
    assert.ok(!bad.test(l[id]), `${key} ${id}: ${l[id]}`)
  }
  for (const v of Object.values(FACE_VOICES)) assert.ok(!bad.test(JSON.stringify(v)))
  assert.equal(new Set(Object.values(FACE_LINES).flatMap((l) => FACE_VOICE_IDS.map((id) => l[id]))).size, Object.keys(FACE_LINES).length * 3)
})

test('풀이 규칙표의 유형 이름에 모두 문장이 있다', () => {
  const src = readFileSync('src/lib/booth/programs/face-reading.ts', 'utf8')
  const rules = src.slice(src.indexOf('const EYE_RULES'), src.indexOf('function pick('))
  const types = [...rules.matchAll(/type: \{ hanja: '([^']+)'/g)].map((m) => m[1])
  assert.ok(types.length >= 25, String(types.length))
  for (const t of types) assert.ok(FACE_LINES[t]?.title, t)
})

test('등록 · 번호', () => {
  assert.ok((EXPANSION_IDS as readonly string[]).includes('face-value'))
  assert.equal(EXPANSION_META['face-value'].name, '얼굴값')
  assert.equal(faceTicket(new Date(2026, 11, 31), 7), '261231-007')
})

test('고개를 들거나 숙여도 코 길이가 그대로 — 바로 세워 다시 잰다', () => {
  // 평균 얼굴(가상)을 들고 · 숙인 모양으로 돌린 뒤 되돌린다
  const face = Array.from({ length: 478 }, (_, i) => ({ x: MEAN_FACE[i * 3], y: MEAN_FACE[i * 3 + 1], z: MEAN_FACE[i * 3 + 2] }))
  const flat = measureFace({ marks: face }).values
  for (const pitch of [-18, -8, 12, 20]) {
    const a = ((pitch - 3) * Math.PI) / 180, tilted = face.map((p) => ({ x: p.x, y: p.y * Math.cos(a) - p.z * Math.sin(a), z: p.y * Math.sin(a) + p.z * Math.cos(a) }))
    const raw = measureFace({ marks: tilted }), read = { ...raw, pose: { ...raw.pose, pitch } }, out = straighten(read, tilted).values
    assert.ok(Math.abs(out.noseLen! - flat.noseLen!) < 0.001, `${pitch}도: ${raw.values.noseLen} → ${out.noseLen} (정면 ${flat.noseLen})`)
    assert.equal(out.noseW, raw.values.noseW)
  }
})
