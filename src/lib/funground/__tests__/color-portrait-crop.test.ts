// 펀그라운드 COLOR! 화보 구도(2026-12-17) — 키 작은 손님의 머리 위 빈 곳을 자른다
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { portraitCrop } from '../color-portrait-crop'

test('키 작은 아이 — 머리 위를 잘라 8% 만 남기고, 아래 끝 · 3:4 는 그대로', () => {
  const c = portraitCrop(900, 1200, { x: 0.2, y: 0.34, w: 0.5, h: 0.5 })
  assert.ok(c)
  assert.ok(Math.abs(c.w / c.h - 0.75) < 0.005)
  assert.ok(Math.abs(c.y + c.h - 1200) <= 1)
  assert.ok(Math.abs((0.34 * 1200 - c.y) / c.h - 0.08) < 0.01)
  assert.ok(c.x >= 0 && c.x + c.w <= 900)
})

test('이미 구도가 맞으면 자르지 않는다', () => assert.equal(portraitCrop(900, 1200, { x: 0.25, y: 0.1, w: 0.5, h: 0.6 }), null))

test('멀리 선 사람 — 원래 높이의 55% 보다 작게는 자르지 않고, 한쪽 끝에 서도 사진 안', () => {
  const c = portraitCrop(900, 1200, { x: 0.85, y: 0.7, w: 0.15, h: 0.2 })
  assert.ok(c)
  assert.ok(c.h >= 1200 * 0.55 - 1)
  assert.ok(c.x + c.w <= 900)
})

test('머리가 칸보다 넓어지면 자르지 않는다', () => assert.equal(portraitCrop(900, 1200, { x: 0.05, y: 0.35, w: 0.9, h: 0.6 }), null))
