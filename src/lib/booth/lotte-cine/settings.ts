// 「사주 + 손금」(롯데시네마) 이 부스 설정 — 관리자 창 「이 프로그램 설정」(src/app/booth/admin/LotteCineControls.tsx)에서 고른다. 이 기기 localStorage 에만.
//   face    : 'ai'    — 인화지 얼굴을 AI 사주 초상(후광 · 구름 · 한복)으로 (기본)
//             'photo' — 찍은 사진 그대로(AI 그림 없음 · 비용 0 · 기다림 짧음). 뒤에 선 사람은 흐리게(front-people.ts)
//   printQr : 인화지에 작은 QR(자세한 풀이 페이지) — 기본 켬
// 시험 · 비교용으로 주소에 &face=photo · &face=ai · &printqr=0 · &printqr=1 을 붙이면 저장값보다 먼저 쓴다(데모 비교).

export type LotteFace = 'ai' | 'photo'
export interface LotteSettings { face: LotteFace; printQr: boolean }

export const LOTTE_DEFAULTS: LotteSettings = { face: 'ai', printQr: true }
const KEY = 'acscent-booth-lotte-cine-v1'

function stored(): Partial<LotteSettings> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    return {
      ...(raw.face === 'ai' || raw.face === 'photo' ? { face: raw.face } : {}),
      ...(typeof raw.printQr === 'boolean' ? { printQr: raw.printQr } : {}),
    }
  } catch { return {} }
}

/** 저장값(관리자 창) — 주소 덮어쓰기 없이 */
export function readLotteStored(): LotteSettings {
  if (typeof window === 'undefined') return LOTTE_DEFAULTS
  return { ...LOTTE_DEFAULTS, ...stored() }
}

/** 지금 손님에게 쓸 값 — 주소(&face · &printqr)가 저장값보다 먼저 */
export function readLotteSettings(): LotteSettings {
  if (typeof window === 'undefined') return LOTTE_DEFAULTS
  const q = new URLSearchParams(window.location.search)
  const face = q.get('face'), qr = q.get('printqr')
  return {
    ...readLotteStored(),
    ...(face === 'ai' || face === 'photo' ? { face } : {}),
    ...(qr === '0' || qr === '1' ? { printQr: qr === '1' } : {}),
  }
}

/** 저장 — 실패하면 false */
export function writeLotteSettings(patch: Partial<LotteSettings>): boolean {
  try { window.localStorage.setItem(KEY, JSON.stringify({ ...readLotteStored(), ...patch })); return true } catch { return false }
}
