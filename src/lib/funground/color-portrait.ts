// 펀그라운드 COLOR! 「퍼스널 컬러 화보」 한 장(2026-12-17 사용자 지시 — 「합성 결과물이 별로, 수원 프로그램 것을 참고」).
// 수원 행사 COLOR! 화보의 지시문 틀에 콘셉트 여섯 가지 중 하나(color-looks.ts — 손님마다 돌아가며)로 옷차림 · 배경 · 조명까지 새로 찍은 사진을 만든다.
// 옷 색만 바꾸고 원본 얼굴을 오려 얹던 예전 방식은 붙인 티가 났다 — 이제 얼굴을 얹지 않고 받은 그림 그대로 쓴다.
// 진단하는 동안 미리 만들기 시작하고(KioskClassic), 결과 화면 · 인쇄 카드가 같은 그림을 쓴다. 같은 사진 · 같은 유형은 한 번만 만든다.
// 손님 사진 · 결과는 이 화면 메모리(blob:)에만 있다. 처음으로 가거나 다시 찍으면 releaseFgPortrait 으로 지운다.

import type { HeadBox } from '@/lib/kiosk/garment-core'
import type { PersonalColorTypeId } from '@/types/analysis'
import { FG_LOOK_NAMES, fgHeroOf, nextFgLook, type FgLookId } from './color-looks'
import { portraitCrop } from './color-portrait-crop'

interface PortraitShot { photo: string; typeId: PersonalColorTypeId; look: FgLookId; url: string | null; job: Promise<string | null> }
let current: PortraitShot | null = null

/** 키 작은 아이는 사진 아래쪽에 찍혀 화보 위가 휑했다(2026-12-17) — 머리 위 빈 곳을 잘라 보낸다. 자를 것이 없거나 실패하면 찍은 사진 그대로 */
async function framePhoto(photo: string, head?: HeadBox): Promise<string> {
  if (!head) return photo
  try {
    const img = new Image()
    img.src = photo
    await img.decode()
    const c = portraitCrop(img.naturalWidth, img.naturalHeight, head)
    if (!c) return photo
    const canvas = document.createElement('canvas')
    canvas.width = c.w
    canvas.height = c.h
    canvas.getContext('2d')!.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, c.w, c.h)
    return canvas.toDataURL('image/jpeg', 0.92)
  } catch { return photo }
}

/** head — 기기가 잰 얼굴 · 머리카락 자리(colorFocusFor). 같은 사진 · 유형을 다시 부르면 먼저 시작한 것을 돌려준다 */
export function startFgPortrait(photo: string, typeId: PersonalColorTypeId, head?: HeadBox): Promise<string | null> {
  if (current?.photo === photo && current.typeId === typeId) return current.job
  releaseFgPortrait()
  const look = nextFgLook(typeId), hero = fgHeroOf(typeId)
  const mine: PortraitShot = { photo, typeId, look, url: null, job: Promise.resolve(null) }
  current = mine
  mine.job = (async () => {
    const framed = await framePhoto(photo, head)
    const res = await fetch('/api/funground/color-portrait', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo: framed, typeId, look, hero }), signal: AbortSignal.timeout(95_000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || typeof data?.image !== 'string') throw new Error(data?.error || `HTTP ${res.status}`)
    const blob = await (await fetch(data.image)).blob()
    if (current !== mine) return null // 그 사이 손님이 바뀌었다
    mine.url = URL.createObjectURL(blob)
    return mine.url
  })().catch((error) => { console.warn('[funground] 퍼스널 컬러 화보를 만들지 못했어요:', error); return null })
  return mine.job
}

/** 이 사진으로 다 만든 화보 — 없으면 null(인쇄 카드는 찍은 사진을 쓴다) */
export const fgPortraitFor = (photo: string | null): string | null => (photo && current?.photo === photo ? current.url : null)

/** 이 사진의 화보 콘셉트 이름(「컬러 블록」 …) */
export const fgPortraitLookName = (photo: string | null): string | null => (photo && current?.photo === photo ? FG_LOOK_NAMES[current.look] : null)

export function releaseFgPortrait(): void {
  if (current?.url) URL.revokeObjectURL(current.url)
  current = null
}
