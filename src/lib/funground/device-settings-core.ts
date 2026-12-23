// 별내 체험기 「촬영 · 인쇄 자동」 · 시작 화면 음악 설정 — 값 · 정리만(서버 · 기기 같이 쓴다). 저장 · 훅은 device-settings.ts

/** 셔터 카운트다운 — 별내 6종 모두 5초(2026-12-21 사용자 지시 「자동촬영 타이머는 모두 5초로 통일」, 촬영하기 단추도 같게) */
export const FG_SHOT_COUNT_S = 5
/** 인쇄를 보낸 뒤 시작 화면으로 돌아가기까지(초) — 「프린터로 보냈어요」 · 받기 QR 을 볼 틈 */
export const FG_HOME_AFTER_PRINT_S = 8
/** 자동 인쇄 시간으로 고를 수 있는 값(초) */
export const FG_AUTO_PRINT_CHOICES = [5, 10, 15, 20, 30, 45, 60] as const
/** 배경음악 크기로 고를 수 있는 값(1 = 처음 맞춘 크기) — 0 은 끔 */
export const FG_BGM_LEVELS = [0, 0.25, 0.5, 0.75, 1, 1.5, 2] as const
/** 길잡이 목소리 크기로 고를 수 있는 값(1 = 녹음 그대로가 가장 큼) — 0 은 끔 */
export const FG_VOICE_LEVELS = [0, 0.25, 0.5, 0.75, 1] as const

export interface FgDeviceSettings {
  /** 정면을 보면 자동으로 찍기 */
  autoShot: boolean
  /** 결과가 나오면 저절로 인쇄 */
  autoPrint: boolean
  /** 결과가 나온 뒤 인쇄까지(초) */
  autoPrintSec: number
  /** 인쇄를 보낸 뒤 시작 화면으로 */
  autoHome: boolean
  /** 시작 화면(로비)에서 배경음악(2026-12-23 사용자 지시 — 관리자 창에서 켜고 끄기) */
  lobbyBgm: boolean
  /** 배경음악 크기(2026-12-23 사용자 지시 — 시스템 설정에서 음악 · 목소리 크기 따로). 기기 「소리 크기」 위에 곱한다 */
  bgmLevel: number
  /** 길잡이 목소리 크기 */
  voiceLevel: number
}

export const FG_DEFAULT_SETTINGS: FgDeviceSettings = Object.freeze({ autoShot: true, autoPrint: true, autoPrintSec: 10, autoHome: true, lobbyBgm: true, bgmLevel: 1, voiceLevel: 1 })

const level = (raw: unknown, max: number, fallback: number) => {
  const n = Number(raw)
  return raw !== null && raw !== undefined && raw !== '' && Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : fallback
}

export function cleanFgSettings(raw: unknown): FgDeviceSettings {
  const v = raw && typeof raw === 'object' ? raw as Partial<FgDeviceSettings> : {}
  const sec = Math.round(Number(v.autoPrintSec))
  return {
    autoShot: typeof v.autoShot === 'boolean' ? v.autoShot : FG_DEFAULT_SETTINGS.autoShot,
    autoPrint: typeof v.autoPrint === 'boolean' ? v.autoPrint : FG_DEFAULT_SETTINGS.autoPrint,
    autoPrintSec: Number.isFinite(sec) && sec >= 3 && sec <= 120 ? sec : FG_DEFAULT_SETTINGS.autoPrintSec,
    autoHome: typeof v.autoHome === 'boolean' ? v.autoHome : FG_DEFAULT_SETTINGS.autoHome,
    lobbyBgm: typeof v.lobbyBgm === 'boolean' ? v.lobbyBgm : FG_DEFAULT_SETTINGS.lobbyBgm,
    bgmLevel: level(v.bgmLevel, 2, FG_DEFAULT_SETTINGS.bgmLevel),
    voiceLevel: level(v.voiceLevel, 1, FG_DEFAULT_SETTINGS.voiceLevel),
  }
}
