# 롯데시네마 월드타워 신규관 — 사주 + 손금 포토부스 (lotte-cine-saju-palm)

롯데월드몰 · 2026.12.31 – 2027.1.10 · 무인 부스 1대(12.30 저녁 설치). ERP PJ-2612-19.
SAJU!(nh-saju)와 PALM!(nh-palm)을 한 부스에서 이어 하는 새 프로그램. 기존 모드 동작은 바꾸지 않았다(공유 코드는 `reading.combo` 일 때만 갈라짐).

- 모드 id: `lotte-cine-saju-palm` · 데모 `/booth?mode=lotte-cine-saju-palm&demo=1` (`&face=photo` · `&printqr=0` 로 설정 덮어쓰기)
- 흐름: 생년월일 → 손바닥 촬영 → 얼굴 촬영 → 만드는 중 → 결과 → 저장 · 인화 (걸음 점 1 · 2 · 3)
- 패스(표) 없음: `src/lib/booth/pass-policy.ts` 의 `PASS_FREE_BY_DEFAULT` 에서 빼면 유료

## 영상판(기기는 늘 · 데모는 `&lab=video`)
SAJU! 하율 · PALM! 소담 조각을 복사 없이 이어 쓴다(`video-stage.tsx` SAJU_PALM — `shared` 로 nh-palm-video 의 자수틀 조각만).
관상감 마당(하율 인사) → 만세력 서고(생년월일) → 소담의 자수틀(손바닥, 손 추적 초록 테) → 하율의 구리거울(얼굴) → 관측대 별밤(분석) → 해돋이 족자(결과 · 저장).
서고 → 자수틀 → 거울은 이동 영상이 없어 0.9초 겹쳐 넘긴다(`dissolve`). 소담 대사 크기는 PALM 값(`voices`). 결과는 손금판 족자(saju-scroll palm).
기기에서 기본판이 필요하면 주소에 `&lab=basic`.

## 자동 촬영(기본 켬 — 관리자 창 「기기 설정 → 자동 촬영」으로 끔)
- 손: 손 추적이 「좋아요, 손금이 잘 보여요」로 1.5초 이어지면 3초를 세고 찍는다(영상판은 자수틀 장면에 도착한 뒤부터)
- 얼굴: 별내 자동 촬영(FgAutoShot) — 가장 큰 얼굴이 정면으로 1초, 카메라가 보인 뒤 4.2초 지나서. 웃어도 · 둘이 서도 찍히고, 뒤로 지나가는 작은 얼굴은 안 센다
- 촬영하기 단추는 그대로 둔다(얼굴 모델을 못 받아도 단추로)

## 동시에 도는 것
| 언제 시작 | 무엇 | 어디 |
|---|---|---|
| 생년월일 「다음」 | 사주 글(AI, 15초 넘으면 미리 쓴 글) | `/api/photobooth/reading` — `combo` 면 nh-saju 글 규칙 |
| 손 사진 확정 | 손금 재기(기기 안, MediaPipe) | `palm-scan.ts` |
| 얼굴 사진 확정 | 앞사람 찾기 + AI 초상(설정이 AI 일 때) | `front-people.ts` · `/api/photobooth/portrait` |

결과까지 = 손금 정밀 분석 그림(16.5초)과 초상 중 늦은 쪽. 데모 실측 16.7~17.0초(초상 13~18초, 얼굴 찍을 때 이미 시작).

## 4×6 원판
`src/app/booth/programs/saju-palm-print.ts` — 얼굴(초상 또는 사진) · 사주 원국 · 오행 · 띠/일간 · 정미년 키워드 · 新年 한 줄 · 손금(손 그림 + 주인공 손금 + 새해 한마디) · 行運 · QR(또는 丁未 낙관) · 맨 아래 롯데 띠.
화면 미리보기 · 저장 화면 · 인화가 같은 그림. 휴대폰(`/booth/photo/<토큰>?v=l`)은 카드 + 사주 카드(s1) · 손금 감정서(p1) · 掌圖(p2).

## 뒤에 줄 선 사람
- 얼굴 찾기: 전체 한 번 + 겹치는 3×3 조각(2.5배)으로 작은 얼굴까지. 가장 큰 얼굴 폭의 0.6배 이상 = 앞사람(나란히 선 둘은 둘 다).
- AI 초상: 뒷사람 얼굴을 흐린 사진 + 「앞사람 N명만」 지시문(`saju-portrait.ts` frontOnly — 롯데만).
- 사진 그대로: 앞사람 머리 · 어깨 타원만 또렷, 바깥은 흐리고 옅게, 뒷사람 얼굴은 한 번 더 흐림.

## 관리자 설정(이 프로그램 설정)
`src/app/booth/admin/LotteCineControls.tsx` — 카드 얼굴(AI 사주 초상 / 찍은 사진 그대로) · 인화지 QR(켬/끔). 기기 localStorage `acscent-booth-lotte-cine-v1`.

## PSD 가 오면
`src/lib/booth/lotte-cine/brand.ts` 한 파일.
- `LOTTE_ATTRACT` — 대기 화면 맨 위 띠 문구, 또는 `image` 에 그림 경로(1180×76 정도, 그림이 오면 문구 대신)
- `LOTTE_PRINT_BAND` — 인화지 맨 아래 띠 문구 · 색, 또는 `image`(1200×`PRINT_BAND_H`)
- 그림 파일은 `public/assets/booth-programs/lotte-cine/` 에. 띠 높이를 바꾸면 `PRINT_BAND_H`.

## 기기 알림(ERP 기기알림) — 아직 안 됨
이 모드는 기기 신호(booth-beat)를 보내지 않아 용지 · 리본 · 인쇄 실패 알림이 오지 않는다. 필요한 것:
1. `ProgramApp` 에서 이 모드(데모 아님)일 때 `startBoothBeat` 시작
2. `src/lib/ops-monitor/shared.ts` `MONITOR_TARGETS` 에 `lotte-…`(booth) 등록 + `BOOTH_TARGET_OF_MODE`
3. /ops-monitor 영업 시간을 영화관 시간으로(기본 10~19시)
4. 부스 앱 1.2.8 이상 · 현장 프린터 드라이버가 용지 없음(DetectedErrorState)을 알려 주는지 실기 확인
5. 스풀 뒤 실패 · 남은 용지 경고는 새 코드가 있어야 함

## 시험
`npm run test:nh-awards`(롯데 모드 · 지시문 시험 포함). 걸음 캡처 스크립트: B2B 폴더 `작업자료/사주손금_초안_1225/작업소스/lotte-walk.cjs`.
