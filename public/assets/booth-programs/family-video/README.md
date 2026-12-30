# FAMILY! 미래 가족 상상 영상판 — 가족 사진관 주인 다정

`video-stage.tsx` 의 `FAMILY`(VIDEO_PLANS['future-family'])가 쓴다(2026-12-31). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 | 흐름 단계 |
|---|---|---|---|
| 사진관 문 앞 | door.webp | hi-door · idle-door-1 · idle-door-2 | 첫 화면 |
| 촬영실 | studio.webp | hi-studio · idle-studio-1 · idle-studio-2 | capture |
| 앨범 탁자 | album.webp | hi-album · idle-album-1 · idle-album-2 | options |
| 암실 | darkroom.webp | hi-darkroom · idle-darkroom-1 · idle-darkroom-2 | generating |
| 거실 | living.webp | hi-living · idle-living-1 · idle-living-2 | result · save |

이동(8초): move-door-studio · move-studio-album · move-album-studio · move-album-darkroom · move-darkroom-album · move-darkroom-living · move-living-album · move-living-door.
결과에서 다시 찍기는 앨범을 거친다(via).
목소리 `voice/<열쇠>.m4a` 는 화면 자막(`voice-lines/future-family.json`)과 같은 글, Gemini TTS(Sulafat) — `design-review/four-video/tools/voice.mjs`. 배경음악은 아직 없다.
모두 1920×1080 · 30fps · 소리 없음. 원본 · spec 은 저장소 밖 `design-review/four-video/family`(그림 Gemini 3 Pro Image, 영상 Wan 3.0, R&D 키).
다시 만들면 `design-review/four-video/tools/encode.sh family <이 폴더>` 로 줄인다 — 끝 0.4초를 도착 장면 그림으로 녹인다.
