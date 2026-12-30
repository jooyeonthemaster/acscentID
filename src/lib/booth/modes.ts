// 포토부스 운영 모드 — 매장 상시 운영과 외부 행사마다 첫 화면 문구·제목줄·인화물 하단·콘텐츠가 다르다.
// 관리자가 포토부스 STORE ADMIN(우측 하단 → PIN) '운영 모드'에서 고른다 — '이 부스만'(그 기기, src/lib/booth/device-mode.ts) 또는 '모든 부스 공통'
// (기기 설정 settings-booth 의 mode). 키오스크 모드(src/lib/kiosk/modes.ts)와 같은 방식 — docs/kiosk-modes.md '포토부스'
// 포토부스 프로그램 14종(런웨이·한복·뮤직비디오 등, src/lib/booth/programs/catalog.ts)도 운영 모드 하나씩이다 —
// 그 모드면 화면 디자인(클래식·레트로·맥) 설정과 상관없이 프로그램 전용 화면(src/app/booth/programs)이 뜬다.

import { PROGRAMS, type ProgramId } from './programs/catalog'
import { JIMFF_MODE } from './jimff/mode'
import { LOTTE_CINE_ID } from './lotte-cine/brand'

/** 대기 화면(WELCOME 창) 문구 — 부스 화면은 한국어라, 외국인 손님이 많은 행사 모드는 영어를 한 줄 곁들인다 */
export interface BoothAttract {
  wordmark: string
  sub: string
  badge: string
  headline: string
  /** 대기 화면 제목 아래 영어 한 줄(행사 모드) */
  headlineEn?: string
  /** 있으면 대기 화면 제목을 홍보 배너 모양으로(src/components/photobooth/IdolPosterTitle.tsx) — 위 문구 대신 */
  poster?: BoothPoster
}

/** 홍보 배너 모양 제목 — word+accent(벽돌색) / line / main(벽돌색) / mainEn / langs */
export interface BoothPoster {
  word: string
  accent: string
  line: string
  main: string
  mainEn: string
  langs: string
}

export interface BoothMode {
  id: string
  /** 관리자 화면에 보이는 이름 */
  label: string
  /** 관리자 화면 보조 설명(기간·장소·콘텐츠) */
  note: string
  /** 제목줄 아래 브랜드 줄(예: AC'SCENT WOW · 4X6 PHOTO BOOTH) */
  brandLine: string
  /** 매장 이벤트 배경·글꼴(생카 등, docs/screen-events.md)을 적용하는가 — 매장 밖 행사에서는 끈다 */
  storeEvents: boolean
  /** 없으면 매장 기본 문구(화면 코드에 그대로) */
  attract?: BoothAttract
  /** 행사 모드(K-POP AI 아이돌 사진) — 첫 화면에서 컨셉을 고르고 한 컷, 인화 디자인 4종(src/lib/booth/idol-layouts.ts) */
  stageMakeup?: {
    /** 인화물 행사 줄 — 1줄: 행사명(인화 디자인에 싣는다), 2줄: 장소·기간 */
    eventLines: [string, string]
  }
  /** 이 모드로 바꿀 때 함께 고르는 포토부스 기본 배경(catalog.json id) */
  defaultBackground?: string
  /**
   * 인화물 오른쪽 아래에 폰 다운로드 QR — 완성 사진을 모두 서버에 7일 보관하게 된다(src/lib/booth/print-qr.ts).
   * 손님 동의 문구에 보관을 안내하는 행사 모드만 켠다. 매장 모드는 [폰으로 받기]를 누른 사진만 올린다
   */
  printQr?: boolean
  /** 포토부스 프로그램 모드 — 이 프로그램 하나만 도는 전용 화면 */
  program?: ProgramId
  /** 사주 로봇 포토부스 로봇판 — 같은 프로그램을 로봇 얼굴 화면(src/app/booth/programs/robot-stage.tsx)으로. 모드 id 는 <프로그램 id>-robot */
  robot?: boolean
}

/** SBS 로봇 쇼 모드 id — 프로그램 넷을 로비에서 고른다(src/app/booth/robot-show/RobotShowApp.tsx) */
export const ROBOT_SHOW_MODE = 'robot-show'

/** 셋 중 고르기 — 부스 한 대에서 손님이 첫 화면에서 고른다(src/app/booth/programs/PickApp.tsx, 2026-12-24 재능대 상상플랫폼 팝업) */
export const PICK_MODE = 'pick-beauty'
export const PICK_PROGRAMS: readonly ProgramId[] = ['tone', 'skin', 'idol-makeup']

/** 로봇판이 있는 프로그램(사주 로봇 포토부스) */
const ROBOT_PROGRAM_IDS: readonly ProgramId[] = ['nh-saju', 'nh-face', 'nh-palm']

export const BOOTH_MODES: BoothMode[] = [
  {
    id: 'wow',
    label: '기본 포토부스',
    note: '최애·포토카드 촬영 · 4×6 인화',
    brandLine: "AC'SCENT WOW · 4X6 PHOTO BOOTH",
    storeEvents: true,
  },
  {
    id: 'kwave-2026',
    label: 'IDOL! AI 아이돌 포토',
    note: 'K-POP 무대 메이크업 · AI 아이돌 사진 · 4×6 인화 · QR',
    brandLine: "K-WAVE · AI IDOL PHOTO",
    storeEvents: false,
    attract: {
      wordmark: "K-WAVE",
      sub: 'AI IDOL PHOTO',
      badge: '2026 K-WAVE DANCE FESTIVAL',
      headline: '오늘, 나도 K-POP 아이돌',
      headlineEn: 'Become a K-POP idol today',
      // 홍보 배너(2026-10-01)와 같은 제목
      poster: {
        word: 'IDO',
        accent: 'L!',
        line: '오늘, 나도 K-POP 아이돌',
        main: 'AI 포토부스',
        mainEn: 'AI PHOTOBOOTH',
        langs: 'English · 日本語 · 简体中文 · 繁體中文',
      },
    },
    stageMakeup: {
      eventLines: ['2026 K-WAVE DANCE FESTIVAL', '세계문화마을 · 이태원로 · 10.3~10.4'],
    },
    defaultBackground: 'booth-event-kwave-2026-idol',
    printQr: true,
  },
  // 안산사이언스밸리 과학축제 AI 포토존 — 프로그램 'LATER! 미래로 가는 타임캡슐'(catalog 'ansan-2026', 화면 StripFlow) 하나만 돈다.
  // 모드 id = 프로그램 id 라 BoothScreen 이 그대로 프로그램 화면을 고른다. 이용권 없이(pass-policy), 인쇄는 2×6 사진 둘(2인치 자르기)
  {
    id: 'ansan-2026',
    label: 'LATER! 미래로 가는 타임캡슐',
    note: 'AI 미래 네 컷 · 1~4인 · 2×6 사진 네 컷',
    brandLine: 'ANSAN · AI PHOTO ZONE',
    storeEvents: false,
    program: 'ansan-2026',
  },
  // 연말 시상식(2026-12-15 · 상암) — 부스마다 「2027 정미년 새해 이야기」 하나(관상 · 사주 · 손금 중 고객이 고른 것). 행사장 부스에서 '이 부스만'으로 고른다.
  // 모드 id = 프로그램 id 라 BoothScreen 이 그대로 프로그램 화면을 고른다. 이용권 없이(pass-policy). docs/nh-awards-demo.md
  ...PROGRAMS.filter((p) => p.kind === 'reading' && !p.reading?.combo).map((p): BoothMode => ({
    id: p.id,
    label: `${p.wordmark} ${p.name}`,
    note: `사진 + AI 새해 이야기(글) · 4×6 인화 · QR`,
    brandLine: `${p.wordmark} · NEW YEAR PHOTO`,
    storeEvents: false,
    program: p.id,
  })),
  // 롯데시네마 월드타워 신규관 오픈(2026-12-31 ~ 2027-01-10 · 롯데월드몰 · 무인 1대) — 사주 + 손금 이어 하기. 행사장 부스에서 '이 부스만'으로 고른다.
  // 모드 id = 프로그램 id. 이용권 없이(pass-policy). 인화지 작은 QR 은 관리자 「이 프로그램 설정」(src/lib/booth/lotte-cine/settings.ts — 기본 켬). docs/lotte-cine-saju-palm.md
  {
    id: LOTTE_CINE_ID,
    label: 'SAJU! PALM! 사주 · 손금 (롯데시네마)',
    note: '생년월일 → 손 · 얼굴 촬영 → 사주 초상 + 사주 · 손금 요약 4×6 한 장 · 자세한 풀이 QR',
    brandLine: 'SAJU! PALM! · LOTTE CINEMA',
    storeEvents: false,
    program: LOTTE_CINE_ID,
    printQr: true,
  },
  // 사주 로봇 포토부스 로봇판(2026-12-09) — 관상 · 사주 · 손금을 한복 로봇 머리 모니터 = 얼굴로(길잡이 영상 없이 두 눈 · 목소리). 영상판과 따로 고른다
  ...ROBOT_PROGRAM_IDS.map((id): BoothMode => {
    const p = PROGRAMS.find((x) => x.id === id)!
    return {
      id: `${p.id}-robot`,
      label: `${p.wordmark} ${p.name} · 로봇판`,
      note: '로봇 얼굴(두 눈 · 목소리)과 주고받는 흐름 · 4×6 인화 · QR',
      brandLine: `${p.wordmark} · ROBOT`,
      storeEvents: false,
      program: p.id,
      robot: true,
    }
  }),
  // SBS 예능 「시대침착」 로봇 쇼(2026-12-12) — 로비에서 관상 · 손금 · 아이돌 · 시대여행 넷 중 하나를 고르는 로봇판(src/app/booth/robot-show). BoothScreen 이 따로 싣는다
  {
    id: ROBOT_SHOW_MODE,
    label: 'SBS 로봇 쇼 · 관상 · 손금 · 아이돌 · 시대여행',
    note: '로비에서 넷 중 고름 · 로봇 얼굴 · 녹음 목소리 · 결과 한 장(약 2분 읽기)',
    brandLine: 'ROBOT SHOW',
    storeEvents: false,
  },
  {
    id: PICK_MODE,
    label: 'TONE! · SKIN! · IDOL! 고르기',
    note: '첫 화면에서 손님이 셋 중 고름 · 4×6 인화 · QR',
    brandLine: 'AI BEAUTY PHOTOBOOTH',
    storeEvents: false,
  },
  // 제천국제음악영화제(JIMFF) 겨울 홍보부스 「JIMFFLEX」(2026-12-23 ~ 2027-01-30 · 제천) — 무대 포토부스: 리모컨 버튼 하나로 네 컷 자동 촬영 · 4×6 인화 · QR.
  // AI 없음. BoothScreen 이 따로 싣는다(src/app/booth/jimff/JimffApp.tsx). 설정은 그 화면의 운영자 화면(F2)
  {
    id: JIMFF_MODE,
    label: 'JIMFFLEX 포토부스',
    note: '제천국제음악영화제 겨울 홍보부스 · 리모컨 자동 촬영 1~4컷 · 4×6 인화 · QR',
    brandLine: 'JIMFFLEX · JIMFF 2026 WINTER',
    storeEvents: false,
  },
  // 주거복지대전(2026-12-16 · 양재 aT센터) 로봇 부스 — 사주 대신 HOME FIT! 주거 처방(발주처 요청 2026-12-01). 행사장 부스에서 '이 부스만'으로 고른다. docs/housing-policy-booth.md
  ...PROGRAMS.filter((p) => p.kind === 'policy' || p.kind === 'family' || p.kind === 'tojeong').map((p): BoothMode => ({
    id: p.id,
    label: `${p.wordmark} ${p.name}`,
    note: p.kind === 'family' ? '1~4명 한 컷 → 10년 뒤 가족사진 · 4×6 인화 · QR' : p.kind === 'tojeong' ? '띠 · 명당 터 질문 5개 + 명당 우리 집 합성 사진 + 집 운 풀이 · 띠 그림 · 새해 덕담 · 4×6 인화 · QR' : '질문 4개 + 내 집 합성 사진 + 정책 처방 · 4×6 인화 · QR',
    brandLine: `${p.wordmark} · HOUSING WELFARE`,
    storeEvents: false,
    program: p.id,
  })),
  // 프로그램 모드 — 행사 전용 프로그램(event)은 위에 행사 모드로 따로 둔다
  // 특정 고객 전용(site — 펀그라운드 QUEST! · MVP!)은 운영 모드에 넣지 않는다 — 데모 주소(/booth?mode=quest&demo=1&site=funground)로만 연다
  // TONE!(tone)도 목록에 — 12/17 엔 초안이라 뺐다가 12/23 스티커 말투 · 자동 촬영 · 소리를 넣고 점검을 마쳐 넣음(어사이드 점검 A2, 재능대 행사)
  ...PROGRAMS.filter((p) => !p.event && !p.site).map((p): BoothMode => ({
    id: p.id,
    label: `${p.wordmark} ${p.name}`,
    note: p.kind === 'photo' ? `프로그램 · AI 사진${p.capture.people > 1 ? ' · 2인' : p.capture.group ? ' · 1~4인' : ''} · 4×6 인화·QR` : p.kind === 'strip' ? '프로그램 · AI 미래 네 컷 · 1~4인 · 2×6 사진 · QR' : p.kind === 'studio' ? '프로그램 · 네 컷 촬영 · 프레임 8종 · 4×6 세로 2×2 인화 · QR' : p.kind === 'skin' ? '프로그램 · 영상판 · 한 컷 촬영 · 피부 다섯 항목 · 아침/저녁 루틴 · 4×6 결과지 · QR' : p.kind === 'tone' ? (p.id === 'color' ? '프로그램 · 행사 · 네 컷 촬영 · 퍼스널 컬러 8유형 · 결과지 세로/가로 4×6 · QR' : '프로그램 · 네 컷 촬영 · 퍼스널 컬러 8유형 · 4×6 인화 3종 · QR') : '프로그램 · 영상 · QR 다운로드',
    brandLine: `${p.wordmark} · AI PHOTOBOOTH`,
    storeEvents: false,
    program: p.id,
  })),
]

/** 기기에서 영상판(길잡이 인물 영상 위에서 도는 화면)으로 도는 모드 — 관리자 목록에 「영상판」 배지.
 *  src/app/booth/programs/video-stage.tsx 의 VIDEO_PLANS 와 같은 목록(그 파일은 화면 전용이라 여기서 싣지 않는다) */
export const BOOTH_VIDEO_MODE_IDS: readonly string[] = ['nh-face', 'nh-saju', 'nh-palm', 'later', 'cheese', 'tone', 'color', 'skin', 'idol-makeup', 'fashion-time', 'future-family', PICK_MODE, LOTTE_CINE_ID]

export const DEFAULT_BOOTH_MODE = BOOTH_MODES[0]

/** 로봇판 모드면 그 프로그램 id, 아니면 null — BoothScreen 이 로봇 얼굴 화면으로 싣는다 */
export function robotProgramOf(modeId: string | null | undefined): ProgramId | null {
  const mode = BOOTH_MODES.find((m) => m.id === modeId)
  return mode?.robot && mode.program ? mode.program : null
}
export const BOOTH_MODE_IDS = BOOTH_MODES.map((m) => m.id)

export function findBoothMode(id: string | null | undefined): BoothMode {
  return BOOTH_MODES.find((m) => m.id === id) ?? DEFAULT_BOOTH_MODE
}
