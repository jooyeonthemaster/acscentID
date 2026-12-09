// ROOM! 영상판(2026-12-09) — 조향사 하린(SCENT! 과 같은 인물)이 새 집을 돌며 「우리 집 향 처방」. 장소 열 곳, 화면 단계마다 한 곳.
//   단지 입구(시작) → 현관(집) → 거실(함께) → 창가(햇빛) → 주방(고민) → 침실(머무는 곳) → 베란다 정원(기분) → 향료 선반(피할 향) → 블렌딩 테이블(AI) → 소파 앞(결과)
//   장소마다 hi-<장소>(도착 인사 4초) · idle-<장소>-1|2(대기 4초), 장소 사이 move-<도착>(8초 — 하린이 오른쪽으로 걸어 나가고, 길을 걷고, 들어온다).
//   뒤로 가기 · 처음으로처럼 이음 영상이 없는 곳은 도착 장소 인사로 바로(컷). 재생은 키오스크 영상판 공용 재생기(src/app/kiosk/video/stage.tsx).
// 그림 · 영상 원본: design-review/room-art(README · tools/room-places.mjs · room-spec.mjs), 만드는 법: .claude/skills/kiosk-video-flow

import type { KxMove, KxVideoPlan } from '@/app/kiosk/video/stage'

export const ROOM_SCENES = ['gate', 'entry', 'living', 'window', 'kitchen', 'bedroom', 'veranda', 'shelf', 'blend', 'sofa'] as const
export type RoomScene = typeof ROOM_SCENES[number]

/** 문항 key → 장소(문항 차례와 같다) */
export const QUESTION_SCENE: Record<string, RoomScene> = { home: 'entry', with: 'living', light: 'window', worry: 'kitchen', stay: 'bedroom', mood: 'veranda', avoid: 'shelf' }

export const PLACE: Record<RoomScene, [en: string, ko: string]> = {
  gate: ['WELCOME HOME', '우리 단지 입구'], entry: ['ENTRANCE', '현관'], living: ['LIVING ROOM', '거실'], window: ['BY THE WINDOW', '창가'],
  kitchen: ['KITCHEN', '주방'], bedroom: ['BEDROOM', '침실'], veranda: ['BALCONY GARDEN', '베란다 정원'], shelf: ['SCENT SHELF', '향료 선반'],
  blend: ['BLENDING TABLE', '블렌딩 테이블'], sofa: ['OUR HOME SCENT', '우리 집 향'],
}

/** 이동 영상 out(하린이 다 나간 초) · in(걸어 들어오기 시작한 초) — 0.5초 간격 밀착 인화로 잰 값 */
const OUT_IN: Record<Exclude<RoomScene, 'gate'>, [number, number]> = {
  entry: [3, 5.5], living: [3, 4.5], window: [3.5, 4.5], kitchen: [3.5, 5], bedroom: [3, 4], veranda: [3.5, 5], shelf: [4, 5], blend: [3, 4], sofa: [4, 5],
}

export const ROOM_PLAN: KxVideoPlan = {
  base: '/assets/kiosk-video/room',
  scenes: [...ROOM_SCENES],
  idles: 2,
  moves: Object.fromEntries(ROOM_SCENES.slice(1).map((to, i) => {
    const [out, inn] = OUT_IN[to as Exclude<RoomScene, 'gate'>]
    return [`${ROOM_SCENES[i]}>${to}`, { src: `move-${to}`, out, in: inn, len: 8 } satisfies KxMove]
  })),
}

/** 하린의 말 — 문항 앞에 붙는 한마디(장소에서 하는 일) */
export const LEAD: Record<string, string> = {
  home: '실례합니다! 먼저 여쭤볼게요.',
  with: '가족사진이 참 따뜻하네요.',
  light: '커튼을 살짝 열어 볼게요.',
  worry: '공기를 한번 맡아 볼게요.',
  stay: '포근한 방이네요.',
  mood: '로즈메리 향이 좋죠?',
  avoid: '마지막 질문이에요.',
}
