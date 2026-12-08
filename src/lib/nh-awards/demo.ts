// 연말 시상식(2026-12-15) AI 체험존 데모(/booth-demo/nh) — 고객이 링크로 눌러 보고 프로그램을 고르는 카드 4장.
// 화면은 기존 데모 주소 규칙 그대로: 키오스크 /kiosk?mode=studio-sommelier-nh&demo=1, 포토부스 /booth?mode=<id>&demo=1.
// 노트북으로 확인하므로 포토부스는 camera=webcam(DSLR 브리지를 찾지 않는다). 워터마크 없는 판은 /booth-demo/nh/clean?k=…(src/lib/demo-clean.ts).
// 설명: docs/nh-awards-demo.md

import { boothDemoHref } from '@/lib/booth/demo'
import { kioskDemoHref } from '@/lib/kiosk/demo'

export type NhBuild = 'existing' | 'adapted' | 'new'
export const NH_BUILD_LABEL: Record<NhBuild, string> = { existing: '기존 프로그램', adapted: '기존 · 고쳐 씀', new: '새로 제작' }

export interface NhDemo {
  key: 'sommelier' | 'face' | 'saju' | 'palm' | 'sip-video' | 'face-video' | 'saju-video' | 'palm-video'
  device: 'kiosk' | 'booth'
  tag: string
  name: string
  desc: string
  build: NhBuild
  /** 무엇을 다시 썼나 */
  from: string
  /** 손님 한 명 — 입력 · 대기(어림, docs/nh-awards-demo.md '처리량') */
  time: string
  wait: string
  output: string
  color: string
  /** 카드 견본 — 데모 화면 캡처(키오스크 세로 560×996 · 부스 가로 1280×720) */
  screen: string
  /** 포토부스 카드의 출구에서 나오는 4×6 견본(데모로 만든 원판 — AI 가상 인물) */
  print?: string
  mode: string
  /** 같은 모드의 다른 화면(주소의 &lab=…) — 영상판(SIP! · FACE!) */
  lab?: string
}

const shot = (name: string) => `/assets/booth-demo/nh/${name}.webp`

export const NH_DEMOS: NhDemo[] = [
  { key: 'sommelier', device: 'kiosk', tag: 'SIP!', name: 'AI 소믈리에', build: 'adapted', from: '기존 AI 소믈리에(와인 스타일 추천)를 오늘의 시음 와인 10병 추천으로', desc: '사진 한 장과 단맛 · 산미 · 바디 · 종류를 고르면 AI가 시음 와인 10병 중 한 병을 골라 번호로 알려 줘요. 직원은 영수증 맨 위 번호를 보고 따라 드려요.', time: '1분 30초~2분', wait: 'AI 4~7초', output: '영수증 · 휴대폰 QR', color: '#6b2941', screen: shot('sommelier'), mode: 'studio-sommelier-nh' },
  { key: 'face', device: 'booth', tag: 'FACE!', name: '새해 관상 이야기', build: 'new', from: '키오스크 「관상에서 착안한 이야기」를 포토부스 · 신년 이야기로', desc: '한 컷 찍으면 조선 시대 초상처럼 그려지고, 오늘의 표정에서 착안한 2027 정미년 덕담을 초상 위에 붓글씨로 얹어 4×6 으로 인화해요.', time: '1분 30초 안팎', wait: 'AI 10~20초', output: '4×6 인화 · QR', color: '#b3261e', screen: shot('face'), print: shot('print-face'), mode: 'nh-face' },
  { key: 'saju', device: 'booth', tag: 'SAJU!', name: '정미년 사주 이야기', build: 'new', from: '기존 사주 체험의 만세력 엔진과 2027년 풀이를 직장인 · 중장년 신년 이야기로', desc: '생년월일 여덟 자리를 누르고 한 컷 찍으면, 후광 · 구름 속 새해 소원 초상과 만세력으로 세운 오행 색 원국 · 2027 정미년 풀이를 반 접는 4×6 카드로 인화해요.', time: '1분 30초~2분', wait: 'AI 10~20초', output: '4×6 접는 카드 · QR', color: '#8a1c1c', screen: shot('saju'), print: shot('print-saju'), mode: 'nh-saju' },
  { key: 'palm', device: 'booth', tag: 'PALM!', name: '새해 손금 이야기', build: 'new', from: '키오스크 「손금 이야기」(손을 펼친 모양)를 포토부스 · 신년 이야기로', desc: '얼굴 옆으로 손바닥을 펴고 한 컷 — 손을 펼친 모양에서 착안한 새해 덕담을 사진과 함께 4×6 으로 인화해요. 실제 손금 선은 읽지 않아요.', time: '1분~1분 30초', wait: 'AI 3~6초', output: '4×6 인화 · QR', color: '#2f3f73', screen: shot('palm'), print: shot('print-palm'), mode: 'nh-palm' },
]

/**
 * 새로 만든 판 — 기존 4종과 따로 보여 준다(2026-11-17 사용자 지시: nh 4종과 영상 버전을 구분해서).
 * SIP! 영상판: 같은 소믈리에(studio-sommelier-nh · 같은 와인 10병 · 같은 추천 규칙)를 1인칭 영상 여정으로 — 주소 &lab=video
 * FACE! 영상판: 같은 관상(nh-face · 같은 초상 · 글 · 인화물)을 도화서 화원이 초상을 그려 족자로 걸어 주는 영상으로 — 주소 &lab=video(2026-11-18)
 * SAJU! 영상판: 같은 사주(nh-saju)를 관상감 천문 관원 하율이 안내하는 영상으로 — 주소 &lab=video(2026-11-18)
 * PALM! 영상판: 같은 손금(nh-palm)을 상의원 수방 자수 나인 소담이 안내하는 영상으로 — 주소 &lab=video(2026-12-08)
 */
export const NH_NEW_DEMOS: NhDemo[] = [
  { key: 'sip-video', device: 'kiosk', tag: 'SIP! · 영상판', name: 'AI 소믈리에 — 와이너리 여정', build: 'new', from: '위 AI 소믈리에(같은 와인 10병 · 같은 추천 규칙)를 1인칭 영상 게임으로', desc: '소믈리에 해나를 따라 포도밭 입구 → 포도밭 → 와이너리 → 와인 수장고 → 시음실을 1인칭으로 걸어가며 맛을 고르면, 수장고에서 AI가 시음 와인 10병 중 한 병을 골라 번호로 알려 줘요. 장면마다 움직이는 영상이에요.', time: '2분~2분 30초', wait: 'AI 4~7초', output: '영수증 · 휴대폰 QR', color: '#3a2318', screen: shot('sip-video'), mode: 'studio-sommelier-nh', lab: 'video' },
  { key: 'face-video', device: 'booth', tag: 'FACE! · 영상판', name: '새해 관상 — 도화서 화실', build: 'new', from: '위 새해 관상 이야기(같은 초상 · 덕담 · 4×6 인화)를 화원이 그려 주는 영상으로', desc: '마당에서 인사하는 도화서 화원을 따라 화실로 들어가면, 화원이 구도를 재고 초상을 그린 뒤 족자에 걸어 손님의 초상을 보여 줘요. 마치면 족자를 말아 건네고 마당으로 배웅해요. 장면마다 움직이는 영상이에요.', time: '1분 40초~2분', wait: 'AI 10~20초', output: '4×6 인화 · QR', color: '#2f4a3a', screen: shot('face-video'), print: shot('print-face'), mode: 'nh-face', lab: 'video' },
  { key: 'saju-video', device: 'booth', tag: 'SAJU! · 영상판', name: '정미년 사주 — 관상감 별밤', build: 'new', from: '위 정미년 사주 이야기(같은 만세력 · 초상 · 접는 카드)를 천문 관원이 안내하는 영상으로', desc: '밤의 관상감에서 천문 관원 하율이 맞이해 만세력 서고에서 생년월일을 찾고, 구리거울로 한 컷 찍은 뒤 관측대 별밤에 사주를 세워요. 정미년 첫 해돋이 속 받침대에 손님의 사주 카드가 걸려요.', time: '2분~2분 30초', wait: 'AI 10~20초', output: '4×6 접는 카드 · QR', color: '#2f3f73', screen: shot('saju-video'), print: shot('print-saju'), mode: 'nh-saju', lab: 'video' },
  { key: 'palm-video', device: 'booth', tag: 'PALM! · 영상판', name: '새해 손금 — 상의원 수방', build: 'new', from: '위 새해 손금 이야기를 손을 실제로 재어 푸는 손금 감정으로', desc: '눈 내리는 상의원 수방 뜰에서 자수 나인 소담이 맞이해, 둥근 자수틀 앞에서 손바닥을 펴고 한 컷 찍어요. 손 모양 · 손가락 · 세 큰 손금 · 운명선을 재어 옛 손금서와 서양 수상학으로 아홉 쪽에 풀고, 내 손만 오린 손금 감정서가 새해 아침빛 속 족자에 펼쳐져요.', time: '2분~2분 30초', wait: '손 재기 약 16초', output: '4×6 손금 감정서 · QR', color: '#4a1630', screen: '/assets/booth-programs/nh-palm-video/yard.webp', print: shot('print-palm'), mode: 'nh-palm', lab: 'video' },
]

export function nhDemoHref(demo: NhDemo, cleanKey?: string): string {
  if (demo.device === 'kiosk') return `${kioskDemoHref(demo.mode, cleanKey)}${demo.lab ? `&lab=${demo.lab}` : ''}`
  return `${boothDemoHref({ mode: demo.mode }, cleanKey)}&camera=webcam${demo.lab ? `&lab=${demo.lab}` : ''}`
}
