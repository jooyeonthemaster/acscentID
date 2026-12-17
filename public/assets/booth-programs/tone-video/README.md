# TONE! 퍼스널 컬러 영상판 — 컬러 디렉터 유채

`video-stage.tsx` 의 `TONE` 이 쓴다(2026-12-14). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 |
|---|---|---|
| 네 계절 문이 있는 홀(시작) | hall.webp | hi-hall · idle-hall-1 · idle-hall-2 |
| 색 비단 세트(네 컷 촬영) | set.webp | hi-set · idle-set-1 · idle-set-2 |
| 비단이 떠도는 방(진단) | silk.webp | hi-silk · idle-silk-1 · idle-silk-2 |
| 손님의 계절(결과 · 인화 · 저장) | spring · summer · autumn · winter.webp | 계절마다 hi · idle-1 · idle-2 |

이동: move-set(홀 → 세트, 8초) · move-silk(세트 → 비단 방) · move-<계절>(비단 방 → 계절) · move-<계절>-hall(계절 → 홀). 모두 1920×1080 · 30fps · 소리 없음.
원본 · spec 은 저장소 밖 `design-review/tone-art`(Wan 3.0 1080p, R&D 키). 다시 만들면 `tools/encode-tone.sh` 로 줄인다 — 끝을 장면 그림으로 녹여야 마지막 프레임이 튀지 않는다.
기록은 docs/photobooth-programs.md 「TONE!」.
