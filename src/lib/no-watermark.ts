// DEMO 워터마크를 깔지 않는 데모 — 주소의 mode 로 가린다(화면 쪽만, 서버 상한과는 상관없다).
// 주거복지대전 AI 체험존 5종(2026-12-02 사용자 지시: 주거 데모는 워터마크 없이) — 포토부스 4종(/booth?mode=…) · ROOM! 키오스크(/kiosk?mode=…)

export const NO_WATERMARK_MODES: ReadonlySet<string> = new Set([
  'housing-policy', 'housing-movein', 'housing-2046', 'housing-family', 'housing-tojeong', // 포토부스(src/lib/booth/housing-demo.ts)
  'studio-housing-scent', // ROOM! 키오스크
])

/** 지금 주소의 mode 가 워터마크 없는 데모인지(브라우저에서만) */
export function noWatermarkHere(): boolean {
  if (typeof window === 'undefined') return false
  return NO_WATERMARK_MODES.has(new URLSearchParams(window.location.search).get('mode') ?? '')
}
