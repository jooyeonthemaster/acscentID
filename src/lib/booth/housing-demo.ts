// 주거복지대전(2026-12-16 · 양재 aT센터) AI 체험존 데모(/booth-demo/housing) — 운영계획(안)(2026-11-27)의 5종을 카드로 열어 노트북으로 체험한다.
// 배치 순서 그대로: 로봇 부스(토정비결 — 2026-12-03 사용자 결정으로 HOME FIT! 대신. HOME FIT! 은 주소 /booth?mode=housing-policy 로 그대로 열린다) → 포토부스 3대(MOVE IN! · 2046! · 미래가족 상상) → ROOM! 키오스크.
// 카드 그림 · 4×6 견본은 2026-12-03 디자인 · 글꼴 개편(c1404af) 뒤 운영 화면 캡처와 AI 가상 인물 시험 원판(토정비결은 QR 가림)으로 다시 만들었다.
// 주소는 기존 데모 규칙(포토부스 /booth?mode=<id>&demo=1&camera=webcam · 키오스크 /kiosk?mode=<id>&demo=1). 워터마크 없는 판은 /booth-demo/housing/clean?k=…
// 설명: docs/housing-policy-booth.md 「주거복지대전 데모 사이트」

import { boothDemoHref } from '@/lib/booth/demo'
import { kioskDemoHref } from '@/lib/kiosk/demo'

export interface HousingDemo {
  key: 'tojeong' | 'movein' | '2046' | 'family' | 'room'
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
}

const shot = (name: string) => `/assets/booth-demo/housing/${name}.webp`

export const HOUSING_DEMOS: HousingDemo[] = [
  { key: 'tojeong', device: 'booth', place: 'AI 로봇 부스', tag: '土亭秘訣', name: '로봇 AI 주거복지 토정비결', desc: '띠와 살고 싶은 명당을 고르고 한 컷 찍으면, 명당에 선 우리 집 사진과 2027 정미년 우리 집 괘 · 집 운, 나에게 맞춘 주거복지 정책 세 가지를 4×6 토정비결로 뽑아 드려요. QR로 정책별 공식 안내를 열어요.', time: '2~3분', output: '4×6 토정비결 · QR', color: '#9b2d24', screen: shot('tojeong'), print: shot('print-tojeong'), photo: shot('tojeong-robot'), mode: 'housing-tojeong' },
  { key: 'movein', device: 'booth', place: '포토부스 1', tag: 'MOVE IN!', name: '입주 기념사진', desc: '혼자도, 가족 · 친구와 함께도(최대 4명) — 새 아파트 · 마당 있는 집 · 첫 원룸 중 우리 집을 고르면 입주 기념사진과 AI 한 줄 축하를 4×6으로.', time: '2~3분', output: '4×6 인화 · QR', color: '#2f6f9f', screen: shot('movein'), print: shot('print-movein'), mode: 'housing-movein' },
  { key: '2046', device: 'booth', place: '포토부스 2', tag: '2046!', name: '2046 미래 도시 주민', desc: '수직 숲 도시 · 바다 위 마을 · 스마트 마을 중 하나를 고르면 20년 뒤 미래 도시의 주민이 된 나를 주민 카드로 뽑아 드려요.', time: '2~3분', output: '4×6 주민 카드 · QR', color: '#1d8a78', screen: shot('2046'), print: shot('print-2046'), mode: 'housing-2046' },
  { key: 'family', device: 'booth', place: '포토부스 3', tag: 'FAMILY!', name: '미래가족 상상', desc: '가족이 함께 한 컷 찍으면 AI가 10년 뒤 우리 가족을 우리 집 거실 사진으로 만들어 드려요. 모두 같은 햇수만큼 나이 들어요.', time: '2~3분', output: '4×6 가족사진 · QR', color: '#b5562f', screen: shot('family'), print: shot('print-family'), mode: 'housing-family' },
  { key: 'room', device: 'kiosk', place: '키오스크 2대 + 조향 테이블', tag: 'ROOM!', name: '우리 집 향 처방', desc: '사는 집 · 고민 · 원하는 분위기 등 질문 일곱 개에 답하면 AI가 향료 30종 중 두 가지를 골라 조향 레시피 영수증을 뽑아 드려요. 현장에서는 조향팀이 레시피대로 룸스프레이 10ml를 만들어 드려요.', time: '키오스크 2분 + 조향', output: '레시피 영수증 · QR', color: '#245a8c', screen: shot('room'), mode: 'studio-housing-scent' },
]

export function housingDemoHref(demo: HousingDemo, cleanKey?: string): string {
  if (demo.device === 'kiosk') return kioskDemoHref(demo.mode, cleanKey)
  return `${boothDemoHref({ mode: demo.mode }, cleanKey)}&camera=webcam`
}
