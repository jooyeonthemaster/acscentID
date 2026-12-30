# ERA! 패션 타임머신 영상판 — 패션 타임 스타일리스트 레트

`video-stage.tsx` 의 `ERA`(VIDEO_PLANS['fashion-time'])가 쓴다(2026-12-31). 장면 그림(webp)은 조각 영상의 첫 · 끝 프레임과 같은 그림이다.

| 장면 | 그림 | 조각 | 흐름 단계 |
|---|---|---|---|
| 시간 의상실 | lobby.webp | hi-lobby · idle-lobby-1 · idle-lobby-2 | 첫 화면 |
| 옛 사진기 | camera.webp | hi-camera · idle-camera-1 · idle-camera-2 | capture |
| 시대 옷걸이 | rack.webp | hi-rack · idle-rack-1 · idle-rack-2 | options |
| 시간의 문 | portal.webp | hi-portal · idle-portal-1 · idle-portal-2 | generating |
| 추억 갤러리 | gallery.webp | hi-gallery · idle-gallery-1 · idle-gallery-2 | result · save |

이동(8초): move-lobby-camera · move-camera-rack · move-rack-camera · move-rack-portal · move-portal-rack · move-portal-gallery · move-gallery-rack · move-gallery-lobby.
결과에서 다시 찍기는 옷걸이를 거친다(via).
목소리 `voice/<열쇠>.m4a` 는 화면 자막(`voice-lines/fashion-time.json`)과 같은 글, Gemini TTS(Achird) — `design-review/four-video/tools/voice.mjs`. 배경음악은 아직 없다.
모두 1920×1080 · 30fps · 소리 없음. 원본 · spec 은 저장소 밖 `design-review/four-video/era`(그림 Gemini 3 Pro Image, 영상 Wan 3.0, R&D 키).
다시 만들면 `design-review/four-video/tools/encode.sh era <이 폴더>` 로 줄인다 — 끝 0.4초를 도착 장면 그림으로 녹인다.
