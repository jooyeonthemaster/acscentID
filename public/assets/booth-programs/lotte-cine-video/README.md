# lotte-cine-video — 롯데시네마 cine SALON 사주 + 손금 영상판(2026-12-26)

살롱 안내원 「서아」(와인빛 벨벳 재킷 · 웨이브 머리, 고급 3D 애니메이션 화풍)의 옛 영화관 살롱. 행사 부스 공간(크림 벽 · 다운라이트 · 붉은 카펫 · 금색 차단봉 · 붉은 아치 문)의 결.
재생 계획은 `src/app/booth/programs/video-stage.tsx` `LOTTE_CINE`, 카메라 둥근 자리는 `video-stage.css`(lens · mirror).

| 장면 | 단계 | 그림 |
|---|---|---|
| door | 시작 | 전구 아치 문 앞 |
| ticket | 생년월일 | 사진 벽 매표 데스크 |
| lens | 손바닥 | 벨벳 의자 옆 금테 큰 렌즈(카메라가 렌즈 안 — 12/28 키운 판: 가운데 39.6% · 53%, 지름 40.3%) |
| mirror | 얼굴 | 전구 두른 둥근 분장 거울(12/28 키운 판: 가운데 39.3% · 52.9%, 지름 40.5%) |
| projector | 만드는 중 | 영사실 |
| screen | 결과 · 인화 | 막이 열린 작은 상영관 |

- 장면마다 `hi-` · `idle-<장면>-1|2`(4초) · `talk-<장면>`(hi 에 대사 립싱크, 소리 있음) · 이동 `move-<떠나는>-<도착>`(8초) · 장면 그림 `<장면>.webp` · 배경음악 `bgm.m4a`.
- 만든 것: Gemini 3 Pro Image(시트 · 그림) · Wan 3.0 1080p(영상 24개, $13.92) · Gemini 3.8 Flash TTS Aoede(목소리 — 12/27 20대 여성 목소리로, Jisoo → Achernar → Aoede) · Sync lipsync-2 · ElevenLabs Music(배경음악 — 12/26 테너 색소폰 lotte-sax-a 76초 반복). 키 B2B_LOTTECINE_PROD_DONGJU.
- 이음매(check-video seams 51곳) 1.7~2.3/255, 빈 프레임 0, 누른 뒤 이동까지 0.85~1.4초.
- 원본: `design-review/lotte-cine-art/`(시트 · 그림 · `lotte-clips.json` · `clips/` · `talk/` · `tools/lotte-art.mjs` · `tools/encode-lotte.sh`), 배경음악 원본 `design-review/nh-booth-bgm/bgm/lotte-sax-a.mp3`(옛 트럼펫 곡 lotte-cine.mp3).

- 12/27 결과 장면(screen)을 일인칭 상영관으로 다시 만듦 — screen.webp · hi/idle-screen · move-projector-screen · move-screen-door(Wan 3.0 1080p $3.36), talk-screen 은 hi-screen + 목소리. 원본 design-review/lotte-cine-art/lotte-clips-cinema.json.

- 12/28 렌즈 · 거울을 키움(사용자 「거울이 너무 작다 · 2배쯤」) — 장면 그림 s3b-lens · s4b-mirror(Gemini 3 Pro Image $0.98, 후보 9장 중 골라 자르고 맞춤), hi · idle 둘 · 이동 ticket>lens · lens>mirror · mirror>projector(Wan 3.0 1080p $5.76), talk-lens · talk-mirror 는 같은 목소리를 새 hi 에 Sync lipsync-2. 지름 약 1.66배(오른쪽 카드 앞에서 멈춤), 이음매 21곳 1.7~2.3. 원본 design-review/lotte-cine-art/big · clips-big · lotte-clips-big.json · tools/lotte-art-big.mjs · encode-lotte-big.sh.
- 12/29 talk-screen 목소리를 「새해 운세 사진이 나왔어요.」로 바꿈(「엽서」 → 「사진」, 어사이드 3차 Q1) — 영상은 그대로, 소리만 Gemini 3.8 Flash TTS Aoede(같은 말투 지시 · 롯데 키) 0.2초부터. 받아쓰기(Gemini) 확인. 원본 design-review/lotte-cine-art/talk/photo-word.
- 12/29 burst-intro.mp3 는 앞 문장 「세 컷을 이어서 찍어요」만(2.5초).
- 12/29 저녁 얼굴 네 컷: burst-intro.mp3 「이제 네 컷을 이어서 찍을게요」 · 새 burst-third.mp3 「좋아요. 세 번째 컷이에요」(원본 design-review/lotte-cine-art/talk/burst4).
- 12/29 저녁 크기 맞춤: talk-*.mp4 6개 · burst-*.mp3 4개 모두 -16 LUFS · 첨두 -1.5 dBTP(talk 는 소리만 다시 · 영상 복사 · 4초 그대로, burst 는 앞 무음 0.05초). 맞추기 전 원본 design-review/lotte-cine-art/talk/before-norm-1229.
- 12/30 거울 조각 넷(hi-mirror · idle-mirror-1 · idle-mirror-2 · talk-mirror)을 **알파 webm**(VP9 yuva420p, 각 0.7~1MB)으로 — 유리 · 전구 열여섯 자리만 뚫고 서아(MODNet 매트)는 남김. 화면은 그 밑에 `mirror-clean.webp`(서아 없는 그림, 네 조각 프레임 평균) · 카메라 · 전구 빛을 깐다(video-stage.tsx `LOTTE_MIRROR`) → 서아 손이 카메라 앞에, 전구는 서아에 가린 만큼만. 옛 mp4 는 영상이 안 될 때를 위해 남겨 둠(화면은 webm 만 씀). 만드는 법 design-review/lotte-cine-review/matte(tools/modnet.cjs 매트 → tools/compose.py clean · encode).
