// 고객 행사 전용 AI 키(서버 전용) — 셋 중 고르기(PICK_MODE)로 도는 재능대 상상플랫폼 팝업(PJ-2612-23, 2026-12-25~27).
// 키: 이 행사 전용 OPENROUTER_JEIU_API_KEY(오픈라우터 B2B_JEIU_PROD_DONGJU, 한도 $250)만 — COLOR!(APRO) · JIMFF 와 같은 규칙으로 없으면 503, 다른 키를 빌리지 않는다.
// 부스가 body.show = PICK_MODE 를 보낸다(로봇 쇼의 show: 'robot' 과 같은 방식). 혼자 도는 TONE! · SKIN! · IDOL! 은 show 가 없어 예전 키 그대로.

import { PICK_MODE } from './modes'

/** 이 행사 요청이면 행사 키(없으면 ''), 아니면 null — null 일 때만 각 경로의 원래 키를 쓴다 */
export function eventKey(show: unknown): string | null {
  return show === PICK_MODE ? process.env.OPENROUTER_JEIU_API_KEY || '' : null
}
