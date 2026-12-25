// 포토부스 이용권 필요 여부 — 운영 모드마다 스토어 어드민 '운영 모드'에서 켜고 끈다(기기 설정 settings-booth 의 pass).
// 저장한 적 없는 모드는 기본값: 매장은 이용권 필요, 행사 모드(K-WAVE)는 필요 없음,
// 포토부스 프로그램 14종(src/lib/booth/programs/catalog.ts)은 모두 이용권 필요(AI 생성·영상 저장에 비용이 드는 매장 유료 체험).
import { BOOTH_MODES, findBoothMode } from './modes'
import { readDeviceBoothToken } from './device-mode'

/** 저장값이 없을 때 이용권 없이 쓰는 모드 — 여기 없는 모드(매장 wow, 프로그램 14종)는 이용권 필요.
 *  주거복지대전 3종은 무료 공공 행사용이라 행사 모드처럼 기본 무료(STORE ADMIN 에서 바꿀 수 있다). ANSAN(과학축제, 무료 입장)도.
 *  연말 시상식 새해 이야기 3종(nh-*)도 무료 행사라 기본 무료. 롯데시네마 사주 + 손금(lotte-cine-saju-palm)도 — 무료 체험인지는 고객 확인 전(2026-12-25),
 *  유료면 여기서 빼거나 스토어 어드민 '운영 모드'에서 켠다(지금은 BOOTH_PASS_OFF 라 모든 모드가 번호 없이 시작) */
const PASS_FREE_BY_DEFAULT = new Set(['kwave-2026', 'housing-movein', 'housing-cover', 'housing-2046', 'ansan-2026', 'nh-face', 'nh-saju', 'nh-palm', 'nh-face-robot', 'nh-saju-robot', 'nh-palm-robot', 'housing-policy', 'housing-family', 'housing-tojeong', 'robot-show', 'lotte-cine-saju-palm'])

/** 저장할 수 있는 모드별 값의 수 — 모드 수보다 넉넉히(예전 10개 제한은 모드가 16개가 되며 설정 전체를 버리게 됐다) */
const PASS_SETTINGS_MAX = Math.max(64, BOOTH_MODES.length * 2)

/** 기기 설정의 pass 값 — 모드 id → 이용권 필요 여부 */
export type BoothPassSettings = Record<string, boolean>

/** 이용권 번호 단계 전체 끄기(2026-12-02 사용자 지시: 「모두, 카운터에서 받은 번호 입력하는 단계 없애줘」) — 어느 모드든 번호 없이 바로 촬영.
 *  저장된 모드별 값(pass)은 지우지 않고 무시만 한다. 되살리려면 false 로(스토어 어드민의 모드별 버튼도 다시 보인다) */
export const BOOTH_PASS_OFF = true

export function passRequiredFor(modeId: string, pass?: BoothPassSettings | null): boolean {
  if (BOOTH_PASS_OFF) return false
  return pass?.[modeId] ?? !PASS_FREE_BY_DEFAULT.has(modeId)
}

/** 지금 운영 모드에서 이용권이 필요한가 */
export function boothPassRequired(settings: { mode?: string | null; pass?: BoothPassSettings | null }): boolean {
  return passRequiredFor(findBoothMode(settings.mode).id, settings.pass)
}

/** 저장·전송된 값 검사 — 모드 id(영소문자·숫자·-)와 true/false 만, PASS_SETTINGS_MAX 개까지 */
export function parsePassSettings(value: unknown): BoothPassSettings | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const entries = Object.entries(value as Record<string, unknown>)
  if (entries.length > PASS_SETTINGS_MAX) return null
  if (!entries.every(([key, flag]) => /^[a-z0-9-]{1,40}$/.test(key) && typeof flag === 'boolean')) return null
  return Object.fromEntries(entries) as BoothPassSettings
}

/** 이용권 없이 쓰는 모드의 AI 아이돌 사진 생성 표 (부스 화면용) — 못 받으면 null(메이크업 사진으로 대신).
 *  이 부스에 따로 고른 운영 모드가 있으면 그 서버 증표를 함께 낸다(device-mode.ts) — 서버가 그 모드의 이용권 정책을 본다 */
export async function requestFreeIdolTicket(): Promise<string | null> {
  try {
    const res = await fetch('/api/photobooth/idol/ticket', {
      method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceMode: readDeviceBoothToken() }),
      signal: AbortSignal.timeout(10_000), // 끊기지도 않고 멈춘 인터넷에서 「만드는 중」에 갇히지 않게
    })
    if (!res.ok) return null
    const data = (await res.json()) as { idolTicket?: unknown }
    return typeof data.idolTicket === 'string' ? data.idolTicket : null
  } catch {
    return null
  }
}
