# NEXT! 미래 직업 탐색 영상판 — 진로 탐험가 나래

`src/app/kiosk/video/plans.ts` 의 `next`(화면 `experience/career/CareerVideo.tsx`)가 쓴다(2026-12-31). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 | 흐름 단계 |
|---|---|---|---|
| 가능성 탐험소 입구 | gate.webp | hi-gate · idle-gate-1 · idle-gate-2 | start |
| 관심사 지도 | map.webp | hi-map · idle-map-1 · idle-map-2 | ask(질문 7) |
| 촬영실 | photo.webp | hi-photo · idle-photo-1 · idle-photo-2 | face |
| 전망대 망원경 | scope.webp | hi-scope · idle-scope-1 · idle-scope-2 | ai |
| 첫 도전의 문 | badge.webp | hi-badge · idle-badge-1 · idle-badge-2 | result |

이동(8초): move-gate-map · move-map-photo · move-photo-map · move-photo-scope · move-scope-badge · move-badge-gate.
모두 720×1280 · 30fps · 소리 없음. 원본 · spec 은 저장소 밖 `design-review/four-video/next`(그림 Gemini 3 Pro Image, 영상 Wan 3.0, R&D 키).
다시 만들면 `design-review/four-video/tools/encode.sh next <이 폴더>` 로 줄인다 — 끝 0.4초를 도착 장면 그림으로 녹인다.
