# SKIN! AI 스킨케어 분석 — 스킨케어 연구원 이슬

`video-stage.tsx` 의 `SKIN`(VIDEO_PLANS.skin)이 쓴다(2026-12-23). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 | 흐름 단계(SkinFlow) |
|---|---|---|---|
| 식물 연구소 입구(시작) | lab.webp | hi-lab · idle-lab-1 · idle-lab-2 | 첫 화면 |
| 상담 테이블 | consult.webp | hi-consult · idle-consult-1 · idle-consult-2 | ask(질문 두 개) |
| 둥근 조명 거울 | mirror.webp | hi-mirror · idle-mirror-1 · idle-mirror-2 | shoot |
| 분석 책상 | scan.webp | hi-scan · idle-scan-1 · idle-scan-2 | analyze |
| 제품 카운터 | routine.webp | hi-routine · idle-routine-1 · idle-routine-2 | result · save |

이동(8초): move-lab-consult · move-consult-mirror · move-mirror-scan · move-scan-mirror(얼굴 없음 → 다시 찍기) · move-scan-routine · move-routine-mirror(다시 찍기) · move-routine-lab(처음으로).
거울에서 「질문 다시」는 이동 영상 없이 상담 테이블 인사로 바로(컷).
모두 1920×1080 · 30fps · 소리 없음. 원본 · spec 은 저장소 밖 `design-review/skin-art`(그림 Gemini 3 Pro Image, 영상 Wan 3.0 1080p, R&D 키).
다시 만들면 `tools/encode-booth.sh skin <이 폴더>` 로 줄인다. 기록은 docs/photobooth-programs.md 「SKIN!」.
