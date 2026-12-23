// JIMFFLEX 손님 한 팀의 단계별 시간(ms) — 부스가 최종 인화본을 데스크로 보내기 직전에 서버로 보내고(api/photobooth/jimff/note · kind time),
// 서버는 비공개 버킷 device-config 의 jimff/times/<token>.json 에 둔다. 관리자 「최근 결과」가 팀마다 「사진까지 n초」로 보인다.
// 2026-12-23 사용자 「최종 결과물이 합성되어 나오기까지 얼마나 걸렸는지 기록으로」 — 사진 · 개인 정보 없이 숫자만

export interface JimffTimes {
  /** 촬영 끝 → 최종 인화본(합성본 + QR)이 데스크로 가기 직전 = 데스크 「AI 합성 중」 카드가 사진으로 바뀌는 때 */
  total: number
  /** 촬영 끝 → 사주 · 관상 QR(먼저 올리기) */
  qr: number | null
  /** 촬영 끝 → AI 요청 보냄 */
  sent: number | null
  /** AI 응답(다시 만들기 포함) · 얼굴 확인 합 */
  ai: number | null
  check: number | null
  /** 촬영 끝 → 합성 끝 */
  dressed: number | null
  /** 인화본 그리기 · 사진 올리기 */
  render: number
  upload: number
  people: number
  cuts: number
  /** AI 옷을 입힌 컷 · 다시 만든 컷 */
  made: number
  again: number
  /** 컷마다 한 줄 — 「2컷 느림 31.2s · 얼굴 픽셀 0.86 0.97 · strays 14.1 find 9.8 embed 3.0」(2026-12-23 빠른 길 원인 찾기) */
  detail?: string[]
}

export const jimffTimesPath = (token: string) => `jimff/times/${token}.json`

const MAX_MS = 30 * 60_000

/** 부스가 보낸 값을 믿지 않고 숫자만 · 범위 안으로 — 맞지 않으면 null */
export function cleanJimffTimes(raw: unknown): JimffTimes | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Record<string, unknown>
  const ms = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= MAX_MS ? Math.round(x) : null)
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(99, Math.round(x))) : 0)
  const total = ms(v.total)
  if (total === null) return null
  return {
    total, qr: ms(v.qr), sent: ms(v.sent), ai: ms(v.ai), check: ms(v.check), dressed: ms(v.dressed),
    render: ms(v.render) ?? 0, upload: ms(v.upload) ?? 0,
    people: n(v.people), cuts: n(v.cuts), made: n(v.made), again: n(v.again),
    detail: Array.isArray(v.detail) ? v.detail.filter((x): x is string => typeof x === 'string').slice(0, 12).map((x) => x.replace(/[\r\n]+/g, ' ').slice(0, 200)) : [],
  }
}

/** 12.3초 → 「12초」, 75초 → 「1분 15초」 */
export function formatSeconds(ms: number): string {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${String(s % 60).padStart(2, '0')}초`
}
