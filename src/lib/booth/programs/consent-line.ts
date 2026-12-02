// 주거복지대전 포토부스 4종 — 촬영 화면 「동의하고 촬영」 바로 위 동의 안내 한 줄(2026-12-02 사용자 결정).
// 오후에 뺀 받는 곳 · 쓰는 곳 · 보관 상자 대신 한 줄 — 검수본(「촬영 전에 받는 곳 · 보관을 보여 주고」)과 맞춘다.
// 프로그램마다 consent 데이터(catalog geminiConsent · housing-policy POLICY_CONSENT)에서 만든다 — 모델을 바꿔 데이터를 고치면 화면도 따라 바뀐다.

/** consent 줄([라벨, 글]) → 한 줄. 받는 곳이 없으면 null */
export function consentLine(rows: readonly (readonly [string, string])[] | undefined): string | null {
  const to = rows?.find(([k]) => k === '받는 곳')?.[1]
  if (!to) return null
  const keep = rows?.find(([k]) => k === '보관')?.[1]
  return `사진은 해외 AI 서비스로 보내 합성에만 써요 — ${to}${keep ? ` · ${keep}` : ''}`
}
