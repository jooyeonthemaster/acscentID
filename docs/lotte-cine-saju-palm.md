# 롯데시네마 월드타워 신규관 — 사주 + 손금 포토부스 (lotte-cine-saju-palm)

롯데월드몰 · 2026.12.31 – 2027.1.10 · 무인 부스 1대(12.30 저녁 설치). ERP PJ-2612-19.
SAJU!(nh-saju)와 PALM!(nh-palm)을 한 부스에서 이어 하는 새 프로그램. 기존 모드 동작은 바꾸지 않았다(공유 코드는 `reading.combo` 일 때만 갈라짐).

- 모드 id: `lotte-cine-saju-palm` · 데모 `/booth?mode=lotte-cine-saju-palm&demo=1` (`&face=photo` · `&printqr=0` 로 설정 덮어쓰기)
- 흐름: 생년월일 → 손바닥 촬영 → 얼굴 촬영 → 만드는 중 → 결과 → 저장 · 인화 (걸음 점 1 · 2 · 3)
- 패스(표) 없음: `src/lib/booth/pass-policy.ts` 의 `PASS_FREE_BY_DEFAULT` 에서 빼면 유료

## 디자인 — cine SALON 「살롱 데스티니」(2026-12-25, 고객 드라이브 자료)
이 부스는 롯데시네마 스페셜관 **cine SALON** 오픈 이벤트 03 「살롱 데스티니」(씨네살롱 앞 팝업존) = 「27년의 염원을 담은, AI 신년운세존」.
영상(길잡이 조각)은 그대로 두고 그 위 화면 · 인화지 · 휴대폰 페이지만 행사 결로 바꿨다.
- 색(로고 제안서): GOLD `#BD9B6A` · RED `#992B2F` · D RED `#81292B`, 바탕 크림 `#F8EFE4`
- 결: 붉은 새틴 바탕 · 크림 초대장 카드(금줄 두 겹 · 둥근 모서리) · 「Salon」 밀랍 인장 · 붉은 새틴 리본 · 살롱 포스트카드(CARTE POSTALE · TIMBRE)
- 글꼴: 제목 카페24 클래식타입(`public/fonts/cafe24-classic`, OFL) · 영문 필기는 nh-serif 기울임
- 그림: `public/assets/booth-programs/lotte-cine/`(README — cine SALON 로고 3색 · LOTTE CINEMA 로고 2색 · 인장 · 리본 · 새틴 · 키비주얼, 어느 고객 파일에서 뽑았는지)
- 화면: `src/app/booth/programs/lotte-cine.css`(이 프로그램만) · 영상판 결과는 `cine-reveal.tsx`(새틴 막이 걷히며 엽서가 나옴)
- AI 초상: `saju-portrait.ts` `look: 'salon'` — 붉은 벨벳 극장 막 · 금빛 조명 · 클래식 정장(한복 · 무지개 후광 대신). nh-saju · jimff-saju 는 예전 그대로
- 원본 자료: B2B `PJ-2612-19_…/고객자료/씨네살롱_드라이브_1225/`

### 2026-12-26 UI 1차 점검 반영(어사이드 검토 `design-review/lotte-cine-review/round-1/` · 상 + 중)
- **비우고 하나만 강하게**: 카드 금줄 한 겹 · 인장은 시작 카드에만 · 화면 영어 장식 없음(인화지는 CARTE POSTALE · TIMBRE 둘만) · 글자 크기 네 단계
- **단추 줄**: 늘 카드 맨 아래 한 줄 — 왼쪽 보조(금테) · 오른쪽 주(빨강, 58%) · 높이 68. 촬영 화면 왼쪽은 뒤로(「← 생년월일」 · 「← 손 다시」)
- **시작**: 화면 어디를 눌러도 시작(`LotteAttract.tsx` 투명 단추 + 아래 알약 안내) · 카드 폭 큰 시작 단추(번지는 고리) · 1·2·3 단계
- **생년월일**: `BirthStep lean` — 예시 한 줄만 · 단추 「다음」
- **촬영**: 타이머 · 휴대폰 사진(카메라 오류 화면에만) · 동의 글 없음(사용자 「넣지마」) · 세는 동안 「찍는 중…」 · 손 못 찾으면 창 대신 카드 안 빨강 한 줄 + 「이대로 할게요 · 다시 찍기」
- **결과**: 키워드가 제목 · 사주/손금 두 줄 · 「다시 찍기 | 엽서 뽑기」. 영상판(`cine-reveal.tsx`)은 리본 · 인장 · 영어 줄 없이 다른 카드와 같은 자리
- **저장**: `cine-save.tsx` — 들어오면 바로 인쇄(한 번) · 맨 위 인쇄 상태 줄 · QR 「풀이 N장 더 보기」 · 「완료」는 확인 없이 처음으로. 실패면 「다시 인쇄」
- 공통 코드는 선택 props 로만 갈랐다(`CaptureStep panel` · `BirthStep lean` · `StartScreen steps`) — 다른 프로그램 동작 그대로

## 영상판(기기는 늘 · 데모는 `&lab=video`) — 2026-12-26 새 영상
행사 부스 공간(크림 벽 · 다운라이트 · 붉은 카펫 · 금색 차단봉 · 붉은 아치 문 · 벨벳 의자)에 맞춰 새로 만들었다(예전 하율 · 소담 한옥 조각은 이 프로그램에서 안 씀).
길잡이는 살롱 안내원 **서아**(와인빛 벨벳 재킷 · 금단추 · 크림 리본 블라우스 · 웨이브 머리, CHEESE · SKIN 과 같은 3D 화풍).
전구 아치 문(시작) → 사진 벽 매표 데스크(생년월일) → 벨벳 의자 옆 금테 큰 렌즈(손바닥 — 카메라가 렌즈 안) → 전구 분장 거울(얼굴) → 영사실(만드는 중) → 막이 열린 상영관(결과 · 인화) → 인사하고 다시 아치 문.
계획 `video-stage.tsx` `LOTTE_CINE` · 둥근 자리 `video-stage.css` · 그림 · 영상 `public/assets/booth-programs/lotte-cine-video`(README) · 원본 `design-review/lotte-cine-art`.
뒤로 가기 · 다시 찍기처럼 이동 영상이 없는 짝은 0.9초 겹쳐 넘긴다(`dissolve`).

| 장면 | 대사(ElevenLabs Jisoo · Sync lipsync-2) |
|---|---|
| door | 어서 오세요. 씨네 살롱에 오신 걸 환영해요. |
| ticket | 태어난 날을 눌러 주세요. |
| lens | 렌즈 앞에 손바닥을 활짝 펴 주세요. |
| mirror | 거울을 보고 편하게 웃어 주세요. |
| projector | 새해 운세를 영사하고 있어요. |
| screen | 새해 운세가 나왔어요! 엽서 받아 가세요. |

배경음악은 옛 영화관 라운지 재즈(피아노 · 업라이트 베이스 · 현악 · 약음 트럼펫, 73초 반복). 비용(롯데 키 B2B_LOTTECINE_PROD_DONGJU): 그림 약 $1.8 · 영상 $13.92.
확인: 이음매 51곳 1.7~2.3/255 · 빈 프레임 0 · 누른 뒤 이동까지 0.85~1.4초 · 처음 → 인쇄 따라가기(가짜 응답 · 1920).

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
`src/app/booth/programs/saju-palm-print.ts` — 「신년운세 엽서」: 크림 엽서 · 금줄 테두리 · 오른쪽 위 새틴 리본 · cine SALON 로고 /
붉은 아치 문 안의 얼굴(초상 또는 사진) | 사주 원국 · 오행 · 띠/일간 · 키워드 / 새해 한 줄 / 손금(손 그림 + 주인공 손금 + 새해 한마디) /
CARTE POSTALE(행운 · 덕담 · 「재미로 보는 새해 운세예요」) | 우표 칸(TIMBRE)에 QR 「풀이 N장 더 보기」(또는 Salon 인장) / 맨 아래 D RED 행사 띠(LOTTE CINEMA 로고 + 「씨네살롱 오픈 이벤트 · 기간」 한 줄).
12/26 점검 반영: 소인 · 영어 필기 줄 · 손금 한자 이름 · 「새해 한마디 ·」 머리 뺌, 작은 글 22px 안팎, 키워드 외톨이 줄 없앰, 찍은 사진은 아치 가장자리 와인빛.
화면 미리보기 · 저장 화면 · 인화가 같은 그림. 휴대폰(`/booth/photo/<토큰>?v=l`, look `salon`)은 엽서 + 사주 카드(s1) · 손금 감정서(p1) · 손금 그림(p2), 빨강 칸 저장 단추는 맨 위 엽서 하나.

## 뒤에 줄 선 사람
- 얼굴 찾기: 전체 한 번 + 겹치는 3×3 조각(2.5배)으로 작은 얼굴까지. 가장 큰 얼굴 폭의 0.6배 이상 = 앞사람(나란히 선 둘은 둘 다).
- AI 초상: 뒷사람 얼굴을 흐린 사진 + 「앞사람 N명만」 지시문(`saju-portrait.ts` frontOnly — 롯데만).
- 사진 그대로: 앞사람 머리 · 어깨 타원만 또렷, 바깥은 흐리고 옅게, 뒷사람 얼굴은 한 번 더 흐림.

## 관리자 설정(이 프로그램 설정)
`src/app/booth/admin/LotteCineControls.tsx` — 카드 얼굴(AI 사주 초상 / 찍은 사진 그대로) · 인화지 QR(켬/끔). 기기 localStorage `acscent-booth-lotte-cine-v1`.

## PSD 가 오면
`src/lib/booth/lotte-cine/brand.ts` 한 파일.
- (12/25 드라이브 자료로 문구 · 색은 이미 맞춤 — 아래는 행사 측이 따로 띠 그림을 줄 때)
- `LOTTE_ATTRACT` — 대기 화면 행사 띠 문구(기본판은 키비주얼 아래, 영상판은 왼쪽 아래 카드), 또는 `image` 에 그림 경로(1180×76 정도, 그림이 오면 문구 대신)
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

## LOTTE CINEMA 로고(12/26)

로고 제안서 .ai 1쪽 LOTTE CINEMA 로고를 세 곳에 넣었다.

- 화면 제목줄: 모든 화면(기본 · 영상판) cine SALON 글자 앞에 크림 로고 + 금색 세로줄(`lotte-cine.css` `.pg-top-mid::before`).
- 인화지 띠: 크림 로고(높이 40px) 아래 「씨네살롱 오픈 이벤트 · 기간」. 로고 그림을 못 받으면 예전 글자 줄로 대신한다(`saju-palm-print.ts` band).
- 휴대폰 결과 페이지 아래: 진한 회색 로고 + 「WORLD TOWER · cine SALON」(`ReportList.tsx`).

## 어사이드 2차 점검 반영(12/26)

기록: `design-review/lotte-cine-review/round-2/APPLIED.md`(저장소 밖). 사용자 결정 — 전부 반영, 장면 이동은 「빠르게 + 띠」, 결과 단추 「엽서 받기」, 저장 화면 인쇄 뒤 30초 처음으로.

- 장면 이동: 이동 영상 걷는 빠르기 2.1(`LOTTE_WALK`), 새틴 덮개 없이 카드는 도착 뒤 떠오르고 그동안 카드 자리 맨 아래 띠 「다음 · ○○」 + 진행 막대(`SajuPalmFlow` `.cs-next`).
- 자동 촬영은 장면 도착 뒤 2.5초(`.pg[data-hold]`, ProgramApp `COMBO_HOLD_MS`) 기다린다 — 서아 대사를 듣게.
- 시작 카드: 단계 세 칸 대신 엽서 견본 + 「약 2분 · 4×6 엽서 1장 인화」(`LotteSample`, 그림 `sample-postcard.jpg`). 투명 시작 단추는 제목줄 아래부터(도움말이 눌린다).
- 결과: 「얼굴 다시 찍기」(얼굴만 다시) · 「엽서 받기」(4초 뒤 번지는 고리). 결과 카드는 다른 카드와 같은 자리 · 크기.
- 만드는 중: 남은 초 「약 N초 남았어요」(`MAKE_S` 24초), 제목 한 줄, 손금 그림 크게.
- 저장: 「완료」 카드 폭 꽉, 인쇄 보낸 뒤 30초 처음으로(`LEAVE_S`, 「완료」 아래 막대).
- 인화지: 우표 칸 236×282 · QR 186px(약 16mm), 얼굴 아치 708.

