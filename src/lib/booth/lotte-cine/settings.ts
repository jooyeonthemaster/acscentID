// 「사주 + 손금」(롯데시네마) 이 부스 설정 — 관리자 창 「이 프로그램 설정」(src/app/booth/admin/LotteCineControls.tsx)에서 고른다. 이 기기 localStorage 에만.
//   printQr : 인화지에 작은 QR(자세한 풀이 페이지) — 기본 켬
// 얼굴은 늘 찍은 사진 그대로(뒷사람은 흐리게) — 「카드 얼굴 · AI 사주 초상」은 2026-12-29 뺐다(사용자 「옷 합성하는 것도 필요가 없어」). 옛 저장값의 face 는 읽지 않는다.
// 시험 · 비교용으로 주소에 &printqr=0 · &printqr=1 을 붙이면 저장값보다 먼저 쓴다(데모 비교).

export interface LotteSettings { printQr: boolean }

export const LOTTE_DEFAULTS: LotteSettings = { printQr: true }
const KEY = 'acscent-booth-lotte-cine-v1'

function stored(): Partial<LotteSettings> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    return typeof raw.printQr === 'boolean' ? { printQr: raw.printQr } : {}
  } catch { return {} }
}

/** 저장값(관리자 창) — 주소 덮어쓰기 없이 */
export function readLotteStored(): LotteSettings {
  if (typeof window === 'undefined') return LOTTE_DEFAULTS
  return { ...LOTTE_DEFAULTS, ...stored() }
}

/** 지금 손님에게 쓸 값 — 주소(&printqr)가 저장값보다 먼저 */
export function readLotteSettings(): LotteSettings {
  if (typeof window === 'undefined') return LOTTE_DEFAULTS
  const qr = new URLSearchParams(window.location.search).get('printqr')
  return { ...readLotteStored(), ...(qr === '0' || qr === '1' ? { printQr: qr === '1' } : {}) }
}

/** 저장 — 실패하면 false */
export function writeLotteSettings(patch: Partial<LotteSettings>): boolean {
  try { window.localStorage.setItem(KEY, JSON.stringify({ ...readLotteStored(), ...patch })); return true } catch { return false }
}
