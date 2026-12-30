// 포토부스 데모 랜딩(/booth-demo)의 카드 목록 — BOOTH_DEMOS(src/lib/booth/demo.ts)에 2026-12-30 빠져 있던 프로그램을 더한 것
// (사용자 지시: 지금까지 만든 프로그램을 모두 데모 모음집에).
//
// 왜 여기에 따로 두나: src/lib/booth/ 는 부스 기기가 싣는 코드라 롯데시네마 행사 중(2026-12-31 ~ 2027-01-10) 배포 동결이다.
// 카드는 랜딩만 쓰므로 랜딩 폴더에 둔다 — 부스 화면 코드는 한 줄도 바뀌지 않는다. 행사 뒤에 demo.ts 로 합쳐도 된다.
//
// 싣지 않은 것: 기본 포토부스(wow, 2026-10-15 사용자 지시로 뺌) · 펀그라운드 옛 B안 화면 ·
// POST! 우체통(/booth/post — AI 횟수 제한 · 워터마크가 없어 2026-12-30 사용자 지시로 뺌).

import { BOOTH_DEMOS, BOOTH_DEMO_CLEAN, BOOTH_DEMO_PARAM, boothDemoHref, type BoothDemo } from '@/lib/booth/demo'
import { DEMO_CLEAN_KEY_PARAM } from '@/lib/demo-clean'

/** 묶음 안 카드 맨 위 표 — 없으면 기본판 · 영상판 */
export interface LandingVersion { small: string; label: string }
export type LandingDemo = BoothDemo & { version?: LandingVersion }

const shot = (name: string) => `/assets/booth-demo/${name}.webp`
const boothHref = (mode: string, extra = '') => (cleanKey?: string) => `${boothDemoHref({ mode }, cleanKey)}&camera=webcam${extra}`
/** mode 가 아니라 다른 주소 칸으로 여는 짐플렉스 화면(터치 · 안내데스크) */
const jimffHref = (query: string) => (cleanKey?: string) =>
  `/booth?${query}&${BOOTH_DEMO_PARAM}=${cleanKey ? `${BOOTH_DEMO_CLEAN}&${DEMO_CLEAN_KEY_PARAM}=${encodeURIComponent(cleanKey)}` : '1'}`

const ROBOT: LandingVersion = { small: 'ROBOT', label: '로봇판' }

/** AI 사주 로봇(로봇 얼굴 화면) 전용판 — 기본판 · 영상판 옆 세 번째 */
const robot = (id: 'saju' | 'face' | 'palm', tag: string, name: string, desc: string, badges: string[], color: string): LandingDemo => ({
  id: `event-nh-${id}-robot`, variantOf: `event-nh-${id}`, version: ROBOT, mode: `nh-${id}-robot`, tag: `${tag} · 로봇판`, name, desc,
  needs: [], badges, group: 'photo', color, screen: shot(`robot/${id}`), href: boothHref(`nh-${id}-robot`),
})

const EXTRA: LandingDemo[] = [
  robot('saju', 'SAJU!', '정미년 사주 이야기 — AI 사주 로봇', '화면 속 두 눈과 목소리로 로봇이 맞이해 사주를 풀어 주고, 결과를 펼친 책으로 넘겨 봐요.', ['로봇 얼굴 · 목소리', '생년월일 · 사진', '4×6 인화 · QR'], '#2b3a78'),
  robot('face', 'FACE!', '화원의 관상 — AI 사주 로봇', '로봇이 눈을 맞추며 말을 걸고, 얼굴을 찍으면 부위별 관상을 책으로 넘기며 들려줘요.', ['로봇 얼굴 · 목소리', '얼굴 사진', '4×6 인화 · QR'], '#8a6a3a'),
  robot('palm', 'PALM!', '새해 손금 이야기 — AI 사주 로봇', '손바닥을 펴면 로봇이 손금을 재고, 선마다 풀이를 책으로 넘기며 들려줘요.', ['로봇 얼굴 · 목소리', '손바닥 사진', '4×6 인화 · QR'], '#7a3f5e'),

  {
    id: 'event-lotte-cine', mode: 'lotte-cine-saju-palm', tag: 'cine SALON', name: '살롱 데스티니 · AI 신년운세', group: 'event', color: '#992b2f', needs: [],
    desc: '롯데시네마 cine SALON 오픈 이벤트(2026.12.31 – 2027.1.10). 생년월일을 넣고 손바닥과 얼굴을 한 컷씩 찍으면 사주와 손금을 함께 풀어 필름 모양 사진 두 줄로 뽑아요.',
    badges: ['사주 + 손금', '한 사람씩', '2×6 두 줄 · QR'], screen: shot('lotte-cine'), href: boothHref('lotte-cine-saju-palm'),
  },
  {
    id: 'event-lotte-cine-video', variantOf: 'event-lotte-cine', mode: 'lotte-cine-saju-palm', tag: 'cine SALON · 영상판', name: '살롱 데스티니 — 살롱 안내원 서아', group: 'event', color: '#992b2f', needs: [],
    desc: '안내원 서아를 따라 전구 아치 문 → 매표 데스크 → 분장 거울 → 영사실 → 상영관으로 걸어 들어가요. 행사 부스에서 쓰는 판이에요.',
    badges: ['사주 + 손금', '영상 안내', '2×6 두 줄 · QR'], screen: shot('lotte-cine-video'), href: boothHref('lotte-cine-saju-palm', '&lab=video'),
  },
  {
    id: 'event-jimff', mode: 'jimff-cinema', version: { small: 'STAGE', label: '무대 화면' }, tag: 'JIMFFLEX', name: 'AI 레드카펫 포토부스', group: 'event', color: '#a31621', needs: [],
    desc: '제천국제음악영화제 겨울 홍보부스. 리모컨을 누르면 자동으로 찍고, 찍은 사진의 옷을 시상식 의상으로 바꿔 줘요. 데모에서는 스페이스 키가 리모컨이에요.',
    badges: ['리모컨 자동 촬영', 'AI 의상', '4×6 인화 · QR'], screen: shot('jimff-stage'), href: boothHref('jimff-cinema'),
  },
  {
    id: 'event-jimff-touch', variantOf: 'event-jimff', mode: 'jimff-cinema', version: { small: 'TOUCH', label: '터치 화면' }, tag: 'JIMFFLEX · 터치', name: '프로그램 고르기 화면', group: 'event', color: '#a31621', needs: [],
    desc: '무대에 오르기 전에 레드카펫 사진 · 사주 · 관상을 고르는 화면이에요. 무대 화면을 다른 탭에 먼저 열어 두면 서로 이어져요.',
    badges: ['무대 화면과 연동'], screen: shot('jimff-touch'), href: jimffHref('screen=touch&mode=jimff-cinema'),
  },
  {
    id: 'event-jimff-desk', variantOf: 'event-jimff', mode: 'jimff-cinema', version: { small: 'DESK', label: '안내데스크' }, tag: 'JIMFFLEX · 데스크', name: '인화 · 결과 확인 화면', group: 'event', color: '#a31621', needs: [],
    desc: '직원이 번호로 사진을 찾아 손님에게 크게 보여 주고 인화를 승인하는 화면이에요. 예시 결과로 눌러 볼 수 있어요.',
    badges: ['직원용', '예시 결과'], screen: shot('jimff-desk'), href: jimffHref('app=jimff-desk'),
  },
  {
    id: 'event-robot-show', mode: 'robot-show', tag: 'ROBOT SHOW', name: '로봇 관상가', group: 'event', color: '#6b4a2b', needs: [],
    desc: '방송 시연용으로 만든 로봇 프로그램. 로비에서 관상 · 손금 · 아이돌 · 시대여행(10 · 20 · 30년 뒤) 중 하나를 고르면 로봇이 목소리로 결과를 읽어 줘요.',
    badges: ['로봇 얼굴 · 목소리', '프로그램 4종', '4×6 인화'], screen: shot('robot/show'), href: boothHref('robot-show'),
  },
  {
    id: 'event-pick-beauty', mode: 'pick-beauty', tag: 'TONE! · SKIN! · IDOL!', name: 'AI 뷰티 셋 중 고르기', group: 'event', color: '#d9578f', needs: [],
    desc: '부스 한 대에서 손님이 첫 화면에서 퍼스널 컬러 · 피부 분석 · 아이돌 메이크업 중 하나를 골라요. 팝업 행사용으로 셋을 묶은 판이에요.',
    badges: ['프로그램 고르기', '영상 안내', '4×6 인화 · QR'], screen: shot('pick-beauty'), href: boothHref('pick-beauty'),
  },
]

/** 랜딩 카드 전부 — 행사 맞춤은 최근에 만든 것부터(과학축제는 맨 뒤) */
export const LANDING_DEMOS: LandingDemo[] = [...EXTRA, ...BOOTH_DEMOS]
