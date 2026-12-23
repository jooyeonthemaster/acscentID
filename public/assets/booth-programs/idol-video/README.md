# IDOL! 아이돌 메이크업 영상판 — 메이크업 디렉터 수아

`video-stage.tsx` 의 `IDOL`(VIDEO_PLANS['idol-makeup'])이 쓴다(2026-12-23). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 | 흐름 단계(PhotoFlow) |
|---|---|---|---|
| 백스테이지 복도(시작) | lobby.webp | hi-lobby · idle-lobby-1 · idle-lobby-2 | 첫 화면 |
| 조명 거울 화장대 | vanity.webp | hi-vanity · idle-vanity-1 · idle-vanity-2 | capture |
| 의상 · 콘셉트 보드 | board.webp | hi-board · idle-board-1 · idle-board-2 | options |
| 무대 옆 날개 | wing.webp | hi-wing · idle-wing-1 · idle-wing-2 | generating |
| 무대 | stage.webp | hi-stage · idle-stage-1 · idle-stage-2 | result · save |

이동(8초): move-lobby-vanity · move-vanity-board · move-board-vanity · move-board-wing · move-wing-board · move-wing-stage · move-stage-board · move-stage-lobby.
결과에서 다시 찍기는 무대 → 보드 → 화장대(via). 화장대 · 보드 · 날개에서 「처음으로」는 이동 영상 없이 복도 인사로 바로(컷).
모두 1920×1080 · 30fps · 소리 없음. 원본 · spec 은 저장소 밖 `design-review/idol-art`(그림 Gemini 3 Pro Image, 영상 Wan 3.0 1080p, R&D 키).
다시 만들면 `tools/encode-booth.sh idol <이 폴더>` 로 줄인다 — 끝 0.4초를 장면 그림으로 녹여 마지막 프레임이 튀지 않게.
기록은 docs/photobooth-programs.md 「IDOL! 영상판」.
