// 펀그라운드 COLOR! 「옷 입혀 보기」(2026-12-08) — 원본 얼굴을 다시 얹을 마스크와 AI 지시문
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { faceKeepMask } from '../../kiosk/garment-core'
import { fungroundOutfitPrompt } from '../../booth/image-models'

/** 가운데 타원 얼굴(눈 자리 구멍 둘) — 얼굴 피부 분류 신뢰도 */
function fakeFace(W: number, H: number): Float32Array {
  const f = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const inFace = ((x - 100) / 50) ** 2 + ((y - 120) / 70) ** 2 <= 1
    const eye = ((x - 80) / 8) ** 2 + ((y - 105) / 5) ** 2 <= 1 || ((x - 120) / 8) ** 2 + ((y - 105) / 5) ** 2 <= 1
    f[y * W + x] = inFace && !eye ? 0.9 : 0.05
  }
  return f
}
const alpha = (m: Uint8ClampedArray, W: number, x: number, y: number) => m[(y * W + x) * 4 + 3]

test('얼굴 마스크 — 얼굴 안은 얹고, 눈 구멍은 메우고, 바깥 · 가장자리 밖은 얹지 않는다', () => {
  const W = 200, H = 240
  const m = faceKeepMask(fakeFace(W, H), W, H)
  assert.ok(m)
  assert.equal(alpha(m, W, 100, 130), 255)
  assert.ok(alpha(m, W, 80, 105) > 240, '눈 자리')
  assert.equal(alpha(m, W, 10, 10), 0)
  assert.equal(alpha(m, W, 151, 120), 0, '얼굴 가장자리 바로 밖')
})

test('여러 명 — 얼굴마다 채우고 얼굴 사이 배경은 얹지 않는다', () => {
  const W = 400, H = 240
  const f = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const one = ((x - 100) / 50) ** 2 + ((y - 120) / 70) ** 2 <= 1
    const two = ((x - 300) / 50) ** 2 + ((y - 120) / 70) ** 2 <= 1
    f[y * W + x] = one || two ? 0.9 : 0.05
  }
  const m = faceKeepMask(f, W, H)
  assert.ok(m)
  assert.equal(alpha(m, W, 100, 120), 255)
  assert.equal(alpha(m, W, 300, 120), 255)
  assert.equal(alpha(m, W, 200, 120), 0, '두 얼굴 사이')
})

test('얼굴이 너무 작으면 얹지 않는다(null)', () => {
  const W = 200, H = 200
  const f = new Float32Array(W * H)
  for (let y = 90; y < 110; y++) for (let x = 90; x < 110; x++) f[y * W + x] = 0.9
  assert.equal(faceKeepMask(f, W, H), null)
})

test('지시문 — 옷만 그 색으로, 얼굴 · 구도 · 나이는 그대로', () => {
  const p = fungroundOutfitPrompt({ hex: '#C0583A', name: '테라코타' })
  assert.match(p, /"테라코타" \(#C0583A\)/)
  assert.match(p, /Change ONLY the clothing/)
  assert.match(p, /camera framing, crop/)
  assert.match(p, /children must stay children/)
  assert.match(fungroundOutfitPrompt({ hex: '#556B2F', name: null }), /color #556B2F\./)
})
