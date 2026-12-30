// 키오스크 영상판 운영 모드(2026-12-12 사용자 지시: 「영상판 프로그램도 운영 모드에 다 넣어. 주거복지 ROOM! 영상판 · NH SIP! 영상판은 절대 빠지면 안 돼」).
// 영상판은 같은 프로그램을 길잡이 인물 영상 위에서 하는 화면이고, 데모에서는 주소 끝 &lab=video 로만 켜졌다.
// 매장 · 행사 키오스크 앱은 /kiosk 고정 주소로 열리므로, 관리자 창에서 「<프로그램> · 영상판」을 고르면
// KioskScreen 이 주소에 lab=video(+ lab-from=mode 표시)를 붙여 데모와 똑같은 영상판 화면으로 연다. 다른 모드로 바꾸면 표시를 보고 뗀다.
// 모드 id 는 <바탕 모드>-video. 바탕 모드의 프로그램 · 문구 · 영수증을 그대로 쓴다(modes.ts).
// SCENT! 영상판은 예전부터 따로 있는 운영 모드 ai-perfumer-video(KioskClassic 이 그 id 를 본다)라 여기에 넣지 않는다.
// 이 파일은 아무것도 불러오지 않는다 — modes.ts · experience.ts 가 함께 쓴다.

export interface KioskVideoMode {
  /** 바탕 운영 모드 id */
  base: string
  /** 관리자 화면 이름 */
  label: string
  /** 관리자 화면 설명 */
  note: string
}

export const KIOSK_VIDEO_MODES: readonly KioskVideoMode[] = [
  { base: 'studio-housing-scent', label: 'ROOM! 우리 집 향 처방 · 영상판', note: '주거복지 · 조향사 하린이 새 집 열 곳을 돌며 룸스프레이 레시피 · 사진 없음' },
  { base: 'studio-sommelier-nh', label: 'SIP! AI 소믈리에 · 영상판', note: 'NH 시상식 · 소믈리에 해나와 와이너리 여정 · 시음 와인 10병 중 한 병' },
  { base: 'ai-color', label: 'AI 퍼스널 컬러 · 영상판', note: '컬러리스트 서하의 아틀리에 영상 · 사진 한 장으로 컬러 진단' },
  { base: 'studio-draw', label: '캐리커처 · 영상판', note: '거리 화가 모루의 화실 영상 · 건당 생성 비용' },
  { base: 'studio-makeup', label: '버추얼 메이크업 · 영상판', note: '백스테이지 아티스트 이안의 전구 거울 영상' },
  { base: 'studio-career', label: 'NEXT! 미래 직업 탐색 · 영상판', note: '진로 탐험가 나래의 탐험소 영상 · 질문 일곱 개와 관상 사진' },
  { base: 'ai-tarot', label: 'AI 타로 · 영상판', note: '타로 리더 루나의 등나무 찻집 영상 · 카드 세 장' },
]

export const VIDEO_MODE_SUFFIX = '-video'
export const kioskVideoModeId = (base: string) => `${base}${VIDEO_MODE_SUFFIX}`

/** 영상판 운영 모드면 바탕 모드 id, 아니면 undefined */
export function kioskVideoBase(modeId: string | null | undefined): string | undefined {
  if (!modeId?.endsWith(VIDEO_MODE_SUFFIX)) return undefined
  const base = modeId.slice(0, -VIDEO_MODE_SUFFIX.length)
  return KIOSK_VIDEO_MODES.some((m) => m.base === base) ? base : undefined
}

/** 영상판 운영 모드면 바탕 모드 id, 아니면 그대로 */
export const kioskBaseModeId = <T extends string | null | undefined>(modeId: T): T | string => kioskVideoBase(modeId) ?? modeId

/** 운영 모드가 영상판이라 주소에 붙인 표시 — 이 표시가 있는 lab=video 만 모드가 바뀌면 뗀다(데모 주소의 lab=video 는 건드리지 않는다) */
export const VIDEO_LAB_FROM_MODE = 'lab-from'

/** 주소의 lab=video 가 운영 모드 때문에 붙은 것인가 */
export function videoLabFromMode(): boolean {
  return typeof window !== 'undefined' && new URLSearchParams(window.location.search).get(VIDEO_LAB_FROM_MODE) === 'mode'
}

/**
 * 지금 모드에 맞게 주소의 lab=video 를 붙이거나 뗀다(페이지를 다시 읽지 않고 주소만) — KioskScreen 이 화면을 고르기 전에 부른다.
 * 영상판 화면들은 저마다 주소의 lab=video 를 보고 영상판을 고르므로(데모와 같은 길), 그 코드는 고치지 않는다.
 */
export function syncVideoLab(modeId: string | null | undefined): void {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  const params = url.searchParams
  if (kioskVideoBase(modeId)) {
    if (params.get('lab') === 'video') return
    params.set('lab', 'video')
    params.set(VIDEO_LAB_FROM_MODE, 'mode')
  } else if (params.get(VIDEO_LAB_FROM_MODE) === 'mode') {
    params.delete('lab')
    params.delete(VIDEO_LAB_FROM_MODE)
  } else {
    return
  }
  window.history.replaceState(window.history.state, '', url.toString())
}

/** 모드는 영상판인데 주소는 아니거나, 반대로 영상판에서 다른 모드로 바뀌었는데 주소에 표시가 남았나 — 새로고침해 갈아탈 때 */
export function videoLabMismatch(modeId: string | null | undefined): boolean {
  if (typeof window === 'undefined') return false
  const lab = new URLSearchParams(window.location.search).get('lab')
  return kioskVideoBase(modeId) ? lab !== 'video' : videoLabFromMode()
}
