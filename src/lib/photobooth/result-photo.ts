/**
 * 부스 완성 사진 "폰으로 받기" — 손님이 [이미지 저장]을 누른 사진만 잠깐 보관한다.
 *
 * 원칙: 부스는 사진을 남기지 않는다(얼굴 = 민감정보). 이건 손님이 직접 요청한 건만
 * 잠깐 보관하는 예외다. 링크(QR)를 가진 사람만 볼 수 있도록 추측 불가능한 토큰을 쓰고,
 * 기간이 지나면 페이지는 막고 파일은 다음 업로드 때 지운다.
 *
 * 토큰 = 생성 시각(base36 8자) + [보관 표시] + 무작위 20자 → 시각 · 기간을 따로 저장하지 않아도 만료를 판단할 수 있다.
 *   - 28자(표시 없음): 7일 — 매장 · 행사 · 다른 데모
 *   - 29자(9번째 글자 'd'): 24시간 — 펀그라운드 별내(주소 site=funground, 청소년 시설, 2026-12-07 사용자 지시)
 * 표시는 파일 이름(토큰)에 들어 있어 손님이 표시를 지워도 다른 파일 이름이 될 뿐 기간을 늘릴 수 없다.
 */

export const RESULT_PHOTO_BUCKET = 'analysis-images'
export const RESULT_PHOTO_DIR = 'photobooth/results'
// 7일 — 인화물 오른쪽 아래 QR(행사 모드)로 집에 가서도 받을 수 있게(2026-10-02). 예전엔 [폰으로 받기]를 누른 사진만 24시간
export const RESULT_PHOTO_TTL_HOURS = 7 * 24
/** 24시간 보관 — 펀그라운드 별내(site=funground)에서 올린 결과. 펀그라운드 키오스크 「QR로 받기」(/api/kiosk/share)와 같은 기간 */
export const RESULT_PHOTO_SHORT_TTL_HOURS = 24

/** week = 7일(기본) · day = 24시간 */
export type ResultRetention = 'week' | 'day'

const DAY_MARK = 'd'
const TOKEN_PATTERN = /^[0-9a-z]{8}d?[0-9A-Za-z]{20}$/
const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'

/** 올리기 요청의 site 표시 → 보관 기간. 펀그라운드만 24시간, 나머지(표시 없음 포함)는 7일 */
export function resultRetentionForSite(site: unknown): ResultRetention {
  return site === 'funground' ? 'day' : 'week'
}

export function isResultToken(value: string): boolean {
  return TOKEN_PATTERN.test(value)
}

/** 서버 전용 — crypto.getRandomValues 는 Node 에도 있다 */
export function createResultToken(now = Date.now(), retention: ResultRetention = 'week'): string {
  const bytes = new Uint8Array(20)
  crypto.getRandomValues(bytes)
  const random = Array.from(bytes, (b) => BASE62[b % 62]).join('')
  return now.toString(36).padStart(8, '0').slice(-8) + (retention === 'day' ? DAY_MARK : '') + random
}

export function resultTokenCreatedAt(token: string): number {
  return parseInt(token.slice(0, 8), 36)
}

/** 이 토큰(파일)의 보관 시간 */
export function resultTokenTtlHours(token: string): number {
  return token.length === 29 && token[8] === DAY_MARK ? RESULT_PHOTO_SHORT_TTL_HOURS : RESULT_PHOTO_TTL_HOURS
}

/** 받을 수 있는 마지막 시각(ms) */
export function resultTokenExpiresAt(token: string): number {
  return resultTokenCreatedAt(token) + resultTokenTtlHours(token) * 60 * 60 * 1000
}

export function isResultExpired(token: string, now = Date.now()): boolean {
  return now > resultTokenExpiresAt(token)
}

/** 보관 기간 한국어 표기 — 24 → '24시간', 168 → '7일' (화면 · 인화물 QR 옆) */
export function formatResultKeep(hours: number): string {
  return hours % 24 === 0 && hours > 24 ? `${hours / 24}일` : `${hours}시간`
}

/** 폰 저장 페이지 주소(…/booth/photo/<token>…)에서 토큰 — 인화물 QR 옆 기간 표기에 쓴다. 못 찾으면 null */
export function resultTokenFromUrl(url: string): string | null {
  const match = /\/booth\/(?:photo|video)\/([0-9A-Za-z]{28,29})(?:[?#/]|$)/.exec(url)
  return match && isResultToken(match[1]) ? match[1] : null
}

export function resultPhotoPath(token: string): string {
  return `${RESULT_PHOTO_DIR}/${token}.jpg`
}

/** 폰에서 여는 페이지 경로 (QR 에 들어간다) */
export function resultPhotoPagePath(token: string): string {
  return `/booth/photo/${token}`
}

/** 사진 파일 (우리 도메인 경유 — 다른 도메인 파일이면 폰 브라우저가 저장 대신 열기만 한다) */
export function resultPhotoImagePath(token: string, download = false): string {
  return `/api/photobooth/result/${token}${download ? '?download=1' : ''}`
}
