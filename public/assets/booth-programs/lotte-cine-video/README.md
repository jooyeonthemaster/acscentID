# lotte-cine-video — 롯데시네마 cine SALON 사주 + 손금 영상판(2026-12-26)

살롱 안내원 「서아」(와인빛 벨벳 재킷 · 웨이브 머리, 고급 3D 애니메이션 화풍)의 옛 영화관 살롱. 행사 부스 공간(크림 벽 · 다운라이트 · 붉은 카펫 · 금색 차단봉 · 붉은 아치 문)의 결.
재생 계획은 `src/app/booth/programs/video-stage.tsx` `LOTTE_CINE`, 카메라 둥근 자리는 `video-stage.css`(lens · mirror).

| 장면 | 단계 | 그림 |
|---|---|---|
| door | 시작 | 전구 아치 문 앞 |
| ticket | 생년월일 | 사진 벽 매표 데스크 |
| lens | 손바닥 | 벨벳 의자 옆 금테 큰 렌즈(카메라가 렌즈 안 — 가운데 682 · 466, 유리 지름 약 490) |
| mirror | 얼굴 | 전구 두른 둥근 분장 거울(가운데 684 · 530, 유리 지름 약 480) |
| projector | 만드는 중 | 영사실 |
| screen | 결과 · 인화 | 막이 열린 작은 상영관 |

- 장면마다 `hi-` · `idle-<장면>-1|2`(4초) · `talk-<장면>`(hi 에 대사 립싱크, 소리 있음) · 이동 `move-<떠나는>-<도착>`(8초) · 장면 그림 `<장면>.webp` · 배경음악 `bgm.m4a`.
- 만든 것: Gemini 3 Pro Image(시트 · 그림) · Wan 3.0 1080p(영상 24개, $13.92) · Gemini 3.8 Flash TTS Aoede(목소리 — 12/27 20대 여성 목소리로, Jisoo → Achernar → Aoede) · Sync lipsync-2 · ElevenLabs Music(배경음악 — 12/26 테너 색소폰 lotte-sax-a 76초 반복). 키 B2B_LOTTECINE_PROD_DONGJU.
- 이음매(check-video seams 51곳) 1.7~2.3/255, 빈 프레임 0, 누른 뒤 이동까지 0.85~1.4초.
- 원본: `design-review/lotte-cine-art/`(시트 · 그림 · `lotte-clips.json` · `clips/` · `talk/` · `tools/lotte-art.mjs` · `tools/encode-lotte.sh`), 배경음악 원본 `design-review/nh-booth-bgm/bgm/lotte-sax-a.mp3`(옛 트럼펫 곡 lotte-cine.mp3).

- 12/27 결과 장면(screen)을 일인칭 상영관으로 다시 만듦 — screen.webp · hi/idle-screen · move-projector-screen · move-screen-door(Wan 3.0 1080p $3.36), talk-screen 은 hi-screen + 목소리. 원본 design-review/lotte-cine-art/lotte-clips-cinema.json.
