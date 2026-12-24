// SKIN! 「피부 지도」 — 다섯 항목마다 주로 보는 자리를 찍은 얼굴에서 찾는다(기기 안 얼굴 모델, 촬영 때 이미 쓴 것). 결과 화면 · 결과지가 같이 쓴다.
// 자리는 AI 에게 보라고 한 곳과 같다(skin-analysis.ts — 이마 윤기 · 볼 건조 · 코 옆 모공 · 볼 붉은기 · 톤).

import type { SkinMetricId } from '@/lib/booth/programs/skin'
import { loadVision } from '@/app/kiosk/experience/kx-vision'

/** 이마에서 턱까지 위에서 아래로 — 이 차례로 늘어놓으면 자리로 가는 선이 서로 엇갈리지 않는다 */
export const SKIN_MAP_ORDER: SkinMetricId[] = ['oil', 'calm', 'texture', 'moisture', 'tone']
/** 얼굴 점 번호 — 이마 가운데 · 광대 · 콧방울 옆 · 입가 옆 볼 · 턱. 좌우 짝이 있는 것은 [한쪽, 다른 쪽] */
const SPOT: Record<SkinMetricId, number[]> = { oil: [151], calm: [50, 280], texture: [129, 358], moisture: [214, 434], tone: [199] }
const WAIT_MS = 5_000

type Spots = Record<SkinMetricId, { x: number; y: number }>
/** 모두 사진 크기의 비율. left · right 는 그림에서 왼쪽 · 오른쪽 자리(가운데 것은 같다), face 는 얼굴 가운데와 너비 · 높이 */
export interface SkinMap { left: Spots; right: Spots; face: { x: number; y: number; w: number; h: number } }

/** 얼굴을 못 찾거나 모델이 안 오면 null — 화면 · 결과지는 점 없이 */
export async function mapSkin(photo: HTMLCanvasElement): Promise<SkinMap | null> {
  try {
    const engine = await Promise.race([loadVision('faces'), new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), WAIT_MS) })])
    if (!engine) return null
    const c = document.createElement('canvas'); c.width = 480; c.height = Math.round((480 * photo.height) / photo.width)
    c.getContext('2d')!.drawImage(photo, 0, 0, c.width, c.height)
    const wide = (f: { x: number }[]) => Math.abs(f[454].x - f[234].x)
    const m = engine.detect(c).faceLandmarks.sort((a, b) => wide(b) - wide(a))[0]
    if (!m) return null
    const pick = (last: boolean) => Object.fromEntries(Object.entries(SPOT).map(([id, at]) => { const p = at.map((i) => m[i]).sort((a, b) => (last ? b.x - a.x : a.x - b.x))[0]; return [id, { x: p.x, y: p.y }] })) as Spots
    return { left: pick(false), right: pick(true), face: { x: (m[234].x + m[454].x) / 2, y: (m[10].y + m[152].y) / 2, w: wide(m), h: m[152].y - m[10].y } }
  } catch (error) {
    console.warn('[skin] 얼굴 자리를 못 찾았다 — 점 없이 보여 준다:', error)
    return null
  }
}
