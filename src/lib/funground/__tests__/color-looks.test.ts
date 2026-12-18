// 펀그라운드 COLOR! 화보 콘셉트 · 추천 색(2026-12-17) — 추천 색이 늘 들어가고, 손님마다 돌아가고, 같은 손님의 색은 그대로
import { beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'

import { FG_LOOKS, fgHeroes, fgHeroOf, fgLookPrompt, forgetFgHero, nextFgLook } from '../color-looks'
import { fgBestColor } from '../color-best'
import { personalColorType } from '../../kiosk/color-types'
import { TONE_TYPES } from '../../booth/programs/tone'
import { tonePortraitPrompt } from '../../booth/programs/tone-event'
import type { PersonalColorTypeId } from '../../../types/analysis'

const TYPES = Object.keys(TONE_TYPES) as PersonalColorTypeId[]
const store = new Map<string, string>()
;(globalThis as unknown as { window: unknown }).window = { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } }
beforeEach(() => { store.clear(); forgetFgHero() })

test('추천 색 53 × 콘셉트 6 — 지시문이 모두 다르고, 추천 색이 들어 있고, 얼굴 · 화장 규칙도 있다', () => {
  const all = new Set<string>()
  let colors = 0
  for (const t of TYPES) for (const hero of fgHeroes(t)) {
    colors++
    for (const look of FG_LOOKS) {
      const p = fgLookPrompt(t, look, hero)
      all.add(p)
      assert.match(p, /IDENTITY IS THE TOP PRIORITY/); assert.match(p, /absolutely NO makeup/); assert.doesNotMatch(p, /undefined|null|NaN/)
      if (look !== 'studio' || hero !== fgHeroes(t)[0]) assert.ok(p.includes(personalColorType(t).best[hero]), `${t} ${look} ${hero}`)
    }
  }
  assert.equal(colors, 53)
  assert.equal(all.size, 53 * 6)
})

test('대표 색 + 스튜디오는 수원 행사판 지시문 그대로', () => { for (const t of TYPES) assert.equal(fgLookPrompt(t, 'studio', TONE_TYPES[t].four[0]), tonePortraitPrompt(t)) })

test('콘셉트 — 같은 유형이 이어져도 여섯 명까지 모두 다르고, 잇달아 같은 것은 없다', () => {
  const seen = Array.from({ length: 60 }, () => nextFgLook('winter-deep'))
  for (let i = 0; i < 60; i += 6) assert.equal(new Set(seen.slice(i, i + 6)).size, 6)
  for (let i = 1; i < 60; i++) assert.notEqual(seen[i], seen[i - 1])
})

test('추천 색 — 한 손님에게는 그대로, 다음 손님은 다른 색. 화면 · 카드 · 사진이 같은 색', () => {
  const first = fgHeroOf('summer-mute')
  assert.equal(fgHeroOf('summer-mute'), first)
  assert.equal(fgBestColor('summer-mute').index, first)
  assert.equal(fgBestColor('summer-mute').others.length, 7)
  const seen = new Set([first])
  for (let i = 1; i < 7; i++) { forgetFgHero(); seen.add(fgHeroOf('summer-mute')) }
  assert.equal(seen.size, 7)
})
