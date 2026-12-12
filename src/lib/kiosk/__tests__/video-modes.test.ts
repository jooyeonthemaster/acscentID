// 영상판 운영 모드(video-modes.ts) — 관리자 목록에 빠짐없이 있고, 바탕 프로그램으로 읽히는가
// 실행: npx esbuild src/lib/kiosk/__tests__/video-modes.test.ts --bundle --platform=node --format=cjs --outfile=.test-build/video-modes.test.cjs --log-level=warning && node --test .test-build/video-modes.test.cjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KIOSK_MODES, KIOSK_MODE_IDS, findKioskMode, isDeviceKioskMode, kioskModeDesign } from '../modes'
import { kioskExperience } from '../experience'
import { kioskProgramTheme } from '../program-theme'
import { KIOSK_VIDEO_MODES, kioskVideoBase, kioskVideoModeId } from '../video-modes'
import { KIOSK_DEMOS } from '../demo'

test('영상판 운영 모드는 모두 관리자 목록에 있고 체험 모드로 저장된다', () => {
  for (const v of KIOSK_VIDEO_MODES) {
    const id = kioskVideoModeId(v.base)
    assert.ok(KIOSK_MODES.some((m) => m.id === v.base), `바탕 모드 ${v.base}`)
    assert.ok(KIOSK_MODE_IDS.includes(id), id)
    assert.equal(findKioskMode(id).id, id)
    assert.equal(findKioskMode(id).videoOf, v.base)
    assert.ok(isDeviceKioskMode(id), id)
    assert.equal(kioskVideoBase(id), v.base)
  }
})

test('주거복지 ROOM! 영상판 · NH SIP! 영상판은 반드시 있다', () => {
  assert.ok(KIOSK_MODE_IDS.includes('studio-housing-scent-video'))
  assert.ok(KIOSK_MODE_IDS.includes('studio-sommelier-nh-video'))
  assert.ok(KIOSK_MODE_IDS.includes('ai-perfumer-video'))
})

test('데모 랜딩의 키오스크 영상판 카드는 모두 운영 모드로 고를 수 있다', () => {
  const videoDemos = KIOSK_DEMOS.filter((d) => d.lab === 'video' && !d.soon)
  assert.ok(videoDemos.length >= 6)
  for (const d of videoDemos) {
    const ok = KIOSK_MODE_IDS.includes(kioskVideoModeId(d.mode)) || (d.mode === 'ai-perfumer' && KIOSK_MODE_IDS.includes('ai-perfumer-video'))
    assert.ok(ok, `${d.tag} (${d.mode})`)
  }
})

test('데모 랜딩의 키오스크 프로그램(영상판 아닌 것)도 모두 운영 모드에 있다', () => {
  for (const d of KIOSK_DEMOS.filter((x) => !x.lab && !x.soon)) assert.ok(KIOSK_MODE_IDS.includes(d.mode), `${d.tag} (${d.mode})`)
})

test('영상판 모드는 바탕 프로그램으로 읽힌다', () => {
  assert.equal(kioskExperience('studio-draw-video'), 'draw')
  assert.equal(kioskExperience('studio-housing-scent-video'), 'housing-scent')
  assert.equal(kioskExperience('studio-sommelier-nh-video'), 'sommelier-nh')
  assert.equal(kioskExperience('ai-color-video'), undefined)
  assert.equal(kioskProgramTheme('ai-color-video'), 'color')
  assert.equal(kioskModeDesign('ai-perfumer-video'), 'perfumer')
  assert.equal(kioskVideoBase('ai-perfumer-video'), undefined)
  assert.equal(kioskVideoBase('studio-nail-video'), undefined)
})
