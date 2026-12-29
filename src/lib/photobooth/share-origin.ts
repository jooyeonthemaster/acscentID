// 손님 휴대폰 결과 페이지(QR) 주소의 앞부분 — 2026-12-29 사용자 「QR 사이트를 acscent.co.kr 말고 neander.co.kr 로, 네안데르 바닥글도 같이」.
// 운영(acscent.co.kr)에서 만든 QR 은 https://neander.co.kr 의 같은 경로(/booth/photo/<토큰> · /booth/video/<토큰>)로 간다.
// 그 페이지(neander 저장소 src/app/[locale]/booth/…)가 이 저장소의 결과 페이지를 품고(iframe), 위에 네안데르 머리글 · 아래에 사업자 정보 바닥글을 붙인다.
// 품을 수 있게 next.config.ts 가 두 경로에만 frame-ancestors 로 neander.co.kr 을 허락한다.
// 개발(localhost) · 미리보기 배포 · JIMFF 앱 안 사본은 지금 주소 그대로(JIMFF 는 따로 jimfflex 주소를 쓴다).
// 휴대폰 → 부스로 사진을 올리는 주소(/booth/upload · 앨범)는 바꾸지 않는다 — 그 페이지는 이 사이트 API 를 바로 부른다.

export const NEANDER_SHARE_ORIGIN = 'https://neander.co.kr'

/** 결과 페이지 주소 앞부분 — 운영 acscent.co.kr 이면 neander.co.kr, 아니면 지금 주소 */
export function shareOrigin(): string {
  if (typeof window === 'undefined') return NEANDER_SHARE_ORIGIN
  return /(^|\.)acscent\.co\.kr$/i.test(window.location.hostname) ? NEANDER_SHARE_ORIGIN : window.location.origin
}
