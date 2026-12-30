# TAROT! AI 타로 영상판 — 타로 리더 루나

`src/app/kiosk/video/plans.ts` 의 `tarot`(화면 `TarotVideo.tsx`)가 쓴다(2026-12-31). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 | 흐름 단계 |
|---|---|---|---|
| 등나무 찻집 입구 | gate.webp | hi-gate · idle-gate-1 · idle-gate-2 | start |
| 달빛 테이블 | table.webp | hi-table · idle-table-1 · idle-table-2 | topic · question |
| 카드 펼치기 | spread.webp | hi-spread · idle-spread-1 · idle-spread-2 | cards |
| 달빛 창 | moon.webp | hi-moon · idle-moon-1 · idle-moon-2 | analyzing |
| 카드의 이야기 | reveal.webp | hi-reveal · idle-reveal-1 · idle-reveal-2 | result |

이동(8초): move-gate-table · move-table-spread · move-spread-table · move-spread-moon · move-moon-reveal · move-reveal-gate.
모두 720×1280 · 30fps · 소리 없음. 원본 · spec 은 저장소 밖 `design-review/four-video/tarot`(그림 Gemini 3 Pro Image, 영상 Wan 3.0, R&D 키).
다시 만들면 `design-review/four-video/tools/encode.sh tarot <이 폴더>` 로 줄인다 — 끝 0.4초를 도착 장면 그림으로 녹인다.
