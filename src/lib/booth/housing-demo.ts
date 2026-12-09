// 주거복지대전(2026-12-16 · 양재 aT센터) AI 체험존 데모(/booth-demo/housing) — 미리내컴 최종 견적(26-252 16판 · 2026-12-07)의 4종을 카드로 열어 노트북으로 체험한다.
// 배치 순서: 로봇 부스(주거복지 AI 토정비결) → 포토부스 1 MOVE IN! → 포토부스 2 FAMILY!(미래가족 상상) → ROOM! 키오스크 · 그 옆 ROOM! 영상판(같은 프로그램).
// 16판에서 빠진 2046!(housing-2046)과 예전 로봇 부스 안 HOME FIT!(housing-policy)은 카드만 없고 주소(/booth?mode=…&demo=1)로는 그대로 열린다.
// 카드 그림 · 4×6 견본은 운영 화면 캡처와 AI 가상 인물 시험 원판으로 만들었다(토정비결은 2026-12-07 정책 · QR 을 뺀 새 인화로 다시).
// 주소는 기존 데모 규칙(포토부스 /booth?mode=<id>&demo=1&camera=webcam · 키오스크 /kiosk?mode=<id>&demo=1). 워터마크 없는 판은 /booth-demo/housing/clean?k=…
// 카드 색은 2026-12-07 A안 「에디토리얼」 프로그램 색(인주 · 쪽빛 · 테라코타 · 세이지 — housing-theme.css · housing-room.css).
// 설명: docs/housing-policy-booth.md 「주거복지대전 데모 사이트」

import { boothDemoHref } from '@/lib/booth/demo'
import { kioskDemoHref } from '@/lib/kiosk/demo'

export interface HousingDemo {
  key: 'tojeong' | 'movein' | 'family' | 'room' | 'room-video'
  device: 'kiosk' | 'booth'
  /** 현장 기기 이름(운영계획) */
  place: string
  tag: string
  name: string
  desc: string
  time: string
  output: string
  color: string
  /** 카드 그림 — 데모 첫 화면(워터마크 없이) · 부스 960×540 · 키오스크 600×1067 */
  screen: string
  /** 부스 카드 출구의 4×6 견본(AI 가상 인물) */
  print?: string
  /** 코드로 그린 부스 대신 쓰는 기기 사진 — 첫 화면을 기기 화면에 합성해 둔 것(로봇 부스, 2026-12-02 사용자 지시 · 12-03 토정비결 첫 화면으로 다시 합성) */
  photo?: string
  mode: string
  /** 키오스크 영상판(&lab=video) — ROOM! 영상판(조향사 하린, 2026-12-09) */
  lab?: 'video'
}

const shot = (name: string) => `/assets/booth-demo/housing/${name}.webp`

export const HOUSING_DEMOS: HousingDemo[] = [
  { key: 'tojeong', device: 'booth', place: 'AI 로봇 부스', tag: '土亭秘訣', name: '주거복지 AI 토정비결', desc: '띠와 살고 싶은 명당을 고르고 한 컷 찍으면, 명당에 선 우리 집 사진과 2027 정미년 우리 집 괘 · 올해 집 운, 띠 그림과 새해 덕담을 4×6 토정비결로 뽑아 드려요.', time: '2~3분', output: '4×6 토정비결', color: '#a33a2c', screen: shot('tojeong'), print: shot('print-tojeong'), photo: shot('tojeong-robot'), mode: 'housing-tojeong' },
  { key: 'movein', device: 'booth', place: '포토부스 1', tag: 'MOVE IN!', name: '입주 기념사진', desc: '혼자도, 가족 · 친구와 함께도(최대 4명) — 새 아파트 · 마당 있는 집 · 원룸 · 한옥 · 전원주택 · 빌라 중 우리 집을 고르면, 찍은 얼굴 그대로 입주 기념사진과 AI 한 줄 축하를 4×6으로.', time: '2~3분', output: '4×6 인화 · QR', color: '#2e6a96', screen: shot('movein'), print: shot('print-movein'), mode: 'housing-movein' },
  { key: 'family', device: 'booth', place: '포토부스 2', tag: 'FAMILY!', name: '미래가족 상상', desc: '가족이 함께 한 컷 찍으면 AI가 10년 뒤 우리 가족을 우리 집 거실 사진으로 만들어 드려요. 모두 같은 햇수만큼 나이 들어요.', time: '2~3분', output: '4×6 가족사진 · QR', color: '#b0582e', screen: shot('family'), print: shot('print-family'), mode: 'housing-family' },
  { key: 'room', device: 'kiosk', place: '키오스크 2대 + 조향 테이블', tag: 'ROOM!', name: '우리 집 향 처방', desc: '사는 집 · 고민 · 원하는 분위기 등 질문 일곱 개에 답하면 AI가 향료 30종 중 두 가지를 골라 조향 레시피 영수증을 뽑아 드려요. 현장에서는 조향팀이 레시피대로 룸스프레이 10ml를 만들어 드려요.', time: '키오스크 2분 + 조향', output: '레시피 영수증 · QR', color: '#48654f', screen: shot('room'), mode: 'studio-housing-scent' },
  // 2026-12-09 사용자 지시 「여기도 좌우로」 — 같은 ROOM! 의 영상판을 기본 카드 옆에(같은 문항 · AI · 영수증, 조향사 하린이 새 집 열 곳을 돌며)
  { key: 'room-video', device: 'kiosk', place: '키오스크 · 영상판', tag: 'ROOM! · 영상판', name: '우리 집 향 처방 — 조향사 하린', desc: '같은 ROOM! 을 영상으로. 조향사 하린이 단지 입구에서 맞아 현관 · 거실 · 창가 · 주방 · 침실 · 베란다 · 향료 선반을 돌며 질문하고, 블렌딩 테이블에서 우리 집 향 레시피를 짜 드려요. 현장에서는 조향팀이 레시피대로 룸스프레이 10ml를 만들어 드려요.', time: '키오스크 3분 + 조향', output: '레시피 영수증 · QR', color: '#48654f', screen: shot('room-video'), mode: 'studio-housing-scent', lab: 'video' },
]

export function housingDemoHref(demo: HousingDemo, cleanKey?: string): string {
  if (demo.device === 'kiosk') return `${kioskDemoHref(demo.mode, cleanKey)}${demo.lab ? `&lab=${demo.lab}` : ''}`
  return `${boothDemoHref({ mode: demo.mode }, cleanKey)}&camera=webcam`
}
