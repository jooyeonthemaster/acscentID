# 펀그라운드 별내 견적 데모 (/booth-demo/funground)

2026-11-14. 남양주 「펀그라운드 별내」(9~19세 청소년 공공시설) 상설 체험기 견적(A안 26-217 · B안 26-218)에 붙이는 전용 데모.
고객이 링크에서 각 안의 프로그램을 직접 눌러 본다. 설치 기기는 32인치 **가로** 터치스크린 1대(카메라 · 4×6 포토 프린터 · 영수증 프린터 · PC). 2026-11-14 처음엔 세로로 만들었다가 같은 날 사용자 지시로 **모든 화면을 가로**로 바꿨다(1920×1080 기준, 부스 프로그램은 1280×720 기준).

## 주소
> **2026-12-07 사용자 지시: B안(기기 안 처리형)은 없애고 A안만** — 랜딩은 A안 한 판(탭 · 비교 단추 없음, 견적 26-260), 시작 화면의 「B안 시작 화면 보기」 단추 없음(옛 주소 `plan=b` 도 A안), `FUNGROUND_PROGRAMS` 에서 B안 4종 삭제. B안 화면 코드(`/booth-demo/funground/color` · `/career` · `/saju?engine=local` · `/news?engine=local`)는 남아 주소로만 열린다. 아래 B안 기록은 그때까지의 내용.
- 랜딩 `/booth-demo/funground` — A안 / B안 탭(`#a` · `#b`), 카드마다 단계(1단계 · 12월 / 2단계 · 1월)와 제작 구분(기존 프로그램 · 기존 · 고쳐 씀 · 새로 제작).
- 워터마크 없는 판 `/booth-demo/funground/clean?k=…` — 랜딩 바닥글 「관리자 · 워터마크 없는 링크」에서 관리자 비밀번호 6자리 + 기간(7 · 30 · 90일)으로 만든다(포토부스 · 키오스크 데모와 같은 서명, `src/lib/demo-clean.ts`). 여기서 연 화면은 모두 `demo=clean&k=…`.
- 시작 화면(프로그램 고르기) `/booth-demo/funground/start?plan=a|b&demo=1` — 설치 기기의 첫 화면. 고른 프로그램을 같은 16:9 화면 칸에 띄운다(iframe). 「프로그램 고르기」 단추는 화면 칸 위 빈 띠에(없으면 왼쪽 아래).
- 전용 화면(가로 1920×1080, `src/components/funground/FgStage.tsx` · 두 칸 `.fg-split`): `/booth-demo/funground/saju?engine=ai|local` · `/career` · `/color` · `/theme`.
- 부스 프로그램은 기존 주소에 `site=funground` 를 붙여 연다: `/booth?mode=<id>&demo=1&site=funground`. AI 진단은 키오스크 프로그램의 노트북 가로판 `/kiosk/pc/color|career?demo=1`(docs/kiosk-pc.md — 결과는 영수증 대신 휴대폰 QR; 데모 주소로 열면 DEMO 워터마크, `PcScreen`).
- 로케일 라우팅 밖(`middleware.ts`), `robots: noindex`. 목록 · 주소 규칙은 `src/lib/funground/demo.ts`(`FUNGROUND_PROGRAMS`).

## 노트북으로 확인하기
- 고객이 노트북 크롬 브라우저로 열어(2026-11-14 크롬으로 확인 · 사파리는 아직 확인 안 함) 노트북 카메라 · 마이크로 끝까지 해 볼 수 있다. 모든 화면이 16:9 가로라 노트북 창에 거의 꽉 차게 보인다(전체 화면이면 가장 크게).
- 카메라 권한을 처음 한 번 묻는다(시작 화면 안에서 연 프로그램도 같은 사이트라 한 번). 거절하면 화면마다 「주소창에서 카메라(뮤직비디오는 카메라 · 마이크) 권한을 허용」 안내와 다시 연결 단추.
- 펀그라운드에서 연 부스 프로그램은 웹캠만 쓴다 — DSLR 브리지(127.0.0.1:9120)를 찾지 않는다(크롬의 로컬 네트워크 권한 창 · 대기 없음, `fungroundWebcamOnly`). 설치 기기는 주소에 `camera=dslr`(부스 앱 안이면 시작 화면이 붙인다).

## 프로그램 (2026-11-14 최종 — 사용자 지시)
| 안 | 프로그램 | 단계 | 구분 | 여는 곳 | 1회 비용 |
|---|---|---|---|---|---|
| A | COLOR! AI 퍼스널 컬러 | 1 | 기존 | `/kiosk/pc/color` | 약 $0.0036 |
| A | NEXT! AI 미래 직업 탐색(관상 사진 포함) | 1 | 기존 | `/kiosk/pc/career` | 약 $0.0017 |
| A | FORTUNE! AI 포춘 | 1 | 고쳐 씀 | `/booth-demo/funground/saju?engine=ai` | 약 $0.0022 |
| A | FUTURE NEWS! 2046 별내 신문 | 2 | 새로 | `/booth-demo/funground/news?engine=ai` | 약 $0.001 |
| A | DREAM! 꿈의 직업 포토 | 2 | 새로 | `/booth?mode=dream&site=funground` | $0.018 |
| B | COLOR! 퍼스널 컬러(기기 안 판정) | 2 | 고쳐 씀 | `/booth-demo/funground/color` | $0 |
| B | NEXT! 미래 직업 탐색(질문 8 + 결과 카드용 사진) | 1 | 고쳐 씀 | `/booth-demo/funground/career` | $0 |
| B | FORTUNE! 포춘(만세력 + 미리 쓴 문장) | 1 | 고쳐 씀 | `/booth-demo/funground/saju?engine=local` | $0 |
| B | FUTURE NEWS! 2046 별내 신문(미리 쓴 기사) | 2 | 새로 | `/booth-demo/funground/news?engine=local` | $0 |

LATER! 타임캡슐(A안 GPT Image 2.6 Sunburst 1장 약 $0.045 · B안 기기 안 합성)은 같은 날 더 싼 FUTURE NEWS! · DREAM! 으로 바꾸며 데모 목록에서 뺐다 — 코드 · 화면은 남아 주소로만 열린다(`/booth?mode=timecapsule&site=funground`, `/booth-demo/funground/later`).

**새 프로그램 메모(2026-11-14, LATER! 보다 싼 대안으로 만들어 비교한 뒤 채택)**
| 안 | 프로그램 | 단계 | 구분 | 여는 곳 | 1회 비용 |
|---|---|---|---|---|---|
| A | FUTURE NEWS! 2046 별내 신문 — 사진(기기 안 오리기) + 질문 3 → AI 기자가 1면 기사 | 2 | 새로 | `/booth-demo/funground/news?engine=ai` | 글 1회 약 $0.002 |
| A | DREAM! 꿈의 직업 포토 — 6직업 × 2장면, 옷 · 일터만 바꿈(1~4명) | 2 | 새로 | `/booth?mode=dream&site=funground` (Seedream) | $0.018 |
| B | FUTURE NEWS! — 기사는 미리 쓴 틀(`news-template.ts`) | 2 | 새로 | `/booth-demo/funground/news?engine=local` | $0 |

DREAM! 가상 어린이 시험(5건, 2026-11-14): 얼굴 유사도 0.80~0.95, 1~4명 모두 유지, 나이 그대로. 우주비행사는 「깃발 · 패치 없음」을 적어도 Seedream 이 우주복에 국기를 그려(3번 시험) 천문학자(천문대)로 바꿨다.

뺀 프로그램(IDOL! · ERA! · GRAD! · WITH! · QUEST! · MVP! · THEME! · MV!)의 코드는 남아 있고 주소로만 열린다. B안 LATER! 는 THEME! 합성 코드를 쓴다.

## 1회 비용 (2026-11-14 실측, usage.cost)
| 프로그램 | A안 | B안 |
|---|---|---|
| LATER! | GPT Image 2.6 Sunburst 1장 $0.041~0.048 | AI 호출 없음 $0 (배경 그림은 만들 때 한 번 $0.28) |
| COLOR! | gemini-3-flash-preview 분석 1회 약 $0.0036 | $0 |
| NEXT! | gemini-3-flash-preview 풀이 1회 약 $0.0017 | $0 |
| FORTUNE! | gemini-2.5-flash 풀이 1회 약 $0.0022 | $0 |
QR 받기 업로드는 우리 서버 저장소라 AI 비용이 없다. COLOR! · NEXT! 는 키오스크 경로라 사이트 기본 키(`OPENROUTER_API_KEY`)로 나간다(나머지 A안은 펀그라운드 키).

## 사진 · 결과물 받기(모든 프로그램)
- 모든 프로그램은 사진을 찍는다(2026-11-14 사용자 지시). 포춘 · 미래 직업(B)은 사진을 결과 카드에만 쓴다 — AI 포춘도 사진을 AI 에 보내지 않는다.
- 마지막 「인쇄하기」: 설치 기기는 프린터로 바로, 노트북 · 폰은 **인쇄 미리보기 창 + QR**(`src/components/funground/FgResultSheet.tsx`). 결과물은 4×6 사진(1200×1800).
  - QR: 창을 열 때 결과 그림을 우리 서버에 올린다(`/api/kiosk/share`, 받기 종류 `funground`, 24시간 보관 — AI 호출 아님). 폰은 `/kiosk/get/<token>`(머리 「FUN GROUND」)에서 저장. 「이 기기에 저장」도 있다.
  - 사용자 결정: B안 결과도 QR 로 받는다 — B안 설명은 「외부 AI 서비스 안 씀 · 처리는 기기 안 · QR로 받기를 누른 결과만 24시간 보관」.
  - A안 LATER!(부스 프로그램)는 저장 화면의 인쇄하기가 같은 미리보기 창(+ 부스 저장 QR, `PhotoFlow` SaveStep, `site=funground` + 브라우저일 때만). A안 COLOR! · NEXT!(노트북판)는 데모 주소일 때만 「휴대폰으로 받기」 대신 「인쇄하기」 미리보기.
  - 데모 상한: 받기 업로드는 키오스크 데모 몫(하루 200).

## A안 — AI 생성형
- **LATER!**(`/booth?mode=timecapsule&site=funground`): 펀그라운드 생성(`src/lib/booth/image-models.ts`)은 `FUNGROUND_PRIMARY.timecapsule = GPT Image 2.6 Sunburst`(`openai/gpt-image-2.6-sunburst`, images API) → 예비 Gemini 2.5 Flash Image. 2026-11-14 사용자 결정으로 Gemini 3 Pro Image($0.138)에서 바꿨다 — 가상 어린이 5건 비교에서 얼굴 유사도(ArcFace 0.61~0.81 vs 0.55~0.75) · 나이 반영 모두 나았고, Seedream 5.0 Flash 는 나이를 거의 안 바꾸고 남매 중 한 명을 뺐다. 실측 1장 $0.041~0.048 · 23~41초 · 1024×1536(인화 원판보다 15% 작아 조금 키워 찍힌다). 프롬프트 끝에 `fungroundRules('timecapsule')`. 데모 상한(부스 데모와 함께 하루 40장) → 하루 최대 약 $1.9.
- **COLOR! · NEXT!**: 키오스크 노트북판 그대로(AI 분석 — 기존 키). 데모 주소일 때만 결과의 「휴대폰으로 받기」가 「인쇄하기」 미리보기(`src/app/kiosk/pc/PrintPreview.tsx`, `demo-link.ts`, `data-kiosk-demo`) — 행사 노트북 링크는 그대로.
  - **로딩 최소 10초 · 로고(2026-12-08 사용자 지시)**: 분석 · 만드는 화면은 AI 가 빨리 끝나도 일부러 최소 10초(`FG_MIN_LOADING_MS`, `src/lib/funground/demo.ts` — COLOR! KioskClassic · NEXT! CareerMode · FORTUNE! · FUTURE NEWS! · DREAM! PhotoFlow Generate, 펀그라운드 주소일 때만). CHEESE! 는 로딩 화면이 없다. 위 막대 왼쪽은 받은 로고 그림(`public/assets/booth-demo/funground/logo.png`, `FG_LOGO_SRC` — 1920 화면 66px 높이).
  - **COLOR! 퍼스널 컬러 하나 추천(2026-12-17 사용자 지시 — 수원 행사 COLOR! 처럼)**: 시작 → 바로 촬영(성별 · 이름 단계 없음) → 진단 → 추천 색 하나. 색을 눌러 입어 보던 「옷 입혀 보기」(한 사람 최대 4벌)는 없앴다.
    - 추천 색은 `src/lib/funground/color-best.ts`(유형 안에서 손님마다 하나). 결과 화면은 `FgColorResult.tsx` · `fg-color-result.css`, 4×6 카드는 추천 색 칸에 「추천」 딱지(`fg-color-card.ts`).
    - 판정은 행사판과 같은 기준(`tone-judge.ts`, 근거 `docs/color-diagnosis-basis.md`). 화면이 먼저 판정해 화보를 글 분석과 같이 만들기 시작하고, 서버도 같은 기준값(`reference`)으로 판정한다.
    - **화보 종류 · 추천 색 늘림(2026-12-17 사용자 지시)**: 추천 색은 유형마다 6~7색(모두 53색, 팔레트에서 무채색만 뺌), 화보 콘셉트는 6가지(스튜디오 · 톤온톤 · 컬러 블록 · 페이퍼 아트 · 햇살 창가 · 야외) — `src/lib/funground/color-looks.ts`. 둘 다 기기가 섞어서 손님마다 돌린다(localStorage `fg-color-bags`). 유형은 잰 색으로 진단하지만 유형 안의 추천 색은 돌아가며 고르는 것이다. 다시 찍으면 색은 그대로, 콘셉트만 바뀐다. 한 손님 한 장이라 비용은 그대로.
    - AI 그림은 손님당 두 장: **퍼스널 컬러 화보** 1(Seedream $0.018, 12~18초) + 캐릭터 스티커 1(Gemini $0.039). 화보는 수원판 지시문 틀(`tone-event.ts tonePortraitPrompt`)로 옷차림 · 배경 · 조명까지 새로 찍은 3:4 사진이다(`/api/funground/color-portrait`, `color-portrait.ts`). 옷 색만 바꾸고 원본 얼굴을 얹던 방식은 붙인 티가 나서 뺐다(2026-12-17 사용자 지시 — 「합성 결과물이 별로, 수원 프로그램 것을 참고」). 결과는 화보를 최대 30초 기다리고, 늦으면 찍은 사진으로 먼저 보여 준 뒤 다 되면 바꾼다. 실패하면 찍은 사진 그대로. 얼굴 · 나이 · 화장 문장을 고치면 수원판도 같이 바뀐다(옷 · 배경 · 조명은 따로). 키 작은 손님은 머리 위 빈 곳을 잘라 보낸다(`color-portrait-crop.ts`). 결과 화면의 길잡이는 인사한 뒤 작은 창으로 남지 않고 사라진다(`FgVideo.tsx` `leave`) — 화보의 얼굴 · 옷을 가려서.
    - 영상: 성별 화면이 없어져 책상(desk) 장면은 지나가기만 한다(`FgVideo.tsx` `via`). 새 영상은 만들지 않았다.
  - **AI 합성 넷(2026-12-08 사용자 지시 · 모두 Seedream 5.0 Flash $0.018 · 펀그라운드 키 · 프롬프트는 서버 표에서만 · 하루 상한은 키오스크 그림 몫)**
    - NEXT! 결과 왼쪽 2×2 「직업 모습」 — 지금의 나 + 추천 직업 셋을 입은 나(옷차림 + 일터 배경). AI 풀이를 시작할 때 셋을 같이 부른다(`/api/funground/career-look`, `src/lib/funground/career-look.ts` 16직업 표, `FgCareerLooks.tsx`). 원본 얼굴을 다시 얹는다. 실패한 칸은 흐린 지금 사진 + 「사진을 만들지 못했어요」. 아래 띠는 길잡이 작은 창 + 안내. 「나를 읽은 단서」 상자는 펀그라운드에서 뺐다. 시험 `design-review/career-look-test-20261208`. 손님당 $0.054.
    - FUTURE NEWS!(A안) 「현장 사진」 — 찍은 사진 + 꿈 · 해 보고 싶은 일 → 2046년 보도 현장(취재진 · 환호 · 꽃가루) 사진을 1면 사진 칸에(`/api/funground/news-photo`, `news-photo.ts`). 사람을 당겨 찍어 원본 얼굴은 얹지 않는다(ArcFace 0.92~0.94). 못 받으면 예전 방식(오려 낸 사람 + 장면 그림). B안은 사진을 보내지 않는다. 시험 `design-review/news-photo-test-20261208`.
    - FORTUNE!(A안) 「일간 풍경 + 행운색 옷」 — 일간 천간 풍경 속 행운 오행 색 옷의 나(`/api/funground/fortune-look`, `fortune-look.ts`, `useFortuneLook.ts`). 4:5 사진을 3:4 로 잘라 보내고 원본 얼굴을 다시 얹는다. 받으면 결과 왼쪽 사진이 바뀌고 인쇄 카드 사진 칸에도 들어간다(만드는 동안은 인쇄 단추가 잠깐 꺼짐 · 사용자 지시). COLOR! 인쇄 카드도 결과 화면에 보인 옷 입힌 사진(`fgOutfitShownFor`). 시험 `design-review/fortune-look-test-20261208`.
    - 인쇄 카드: NEXT! 카드 사진 칸도 2×2(지금의 나 · 직업 셋, 못 만든 칸은 지금 사진). 카드 머리 · 끝과 신문 귀퉁이 · 바닥의 「FUN GROUND」 글자는 로고 그림(`FG_CARD_LOGO_SRC` · `fgLoadCardLogo`, fg-card.ts — 6종 카드 공통, 못 받으면 글자).
    - 얼굴 다시 얹기 마스크(`faceKeepMask`)는 여러 명이면 얼굴마다 따로 채운다(얼굴 사이 배경은 얹지 않는다). `prepareGarment(photo, { faceMask: true })`.
  - **DREAM! · CHEESE!(2026-12-08)**: DREAM! 촬영 단계는 다른 프로그램처럼 동의 문구 + 촬영하기만(타이머 · 휴대폰 사진 가져오기 없음, 3초 고정) · 찍는 순간 큰 「찰칵」 없음 · 직업 카드 6장 3D 캐릭터 화풍. CHEESE! 는 펀그라운드 프레임 넷(화이트 · 블랙 · 옐로 · 블루 — 그레이는 2026-12-21 블루로 바꿈 · 로고 + 오른쪽 아래 받기 QR, `cheese-print.ts`) · 장수 고르기 없음(1장) · 예전 색 프레임 8종은 펀그라운드에서 쓰지 않음(사용자 결정) · 프레임 아래 「받는 방법」 세 줄.
- **FORTUNE!**(`/api/funground/fortune`, `src/lib/funground/saju-fortune.ts`): 서버에서 만세력 → `google/gemini-2.5-flash` 가 공부 · 친구 · 진로 · 꿈 풀이(향 처방 없음). 실패 · 금지어면 B안 문장 엔진으로(`fallback: true`). 사진은 카드에만 — AI 에 보내지 않는다(요청은 생일만). 상한은 키오스크 데모 몫(하루 150).
- 키: `OPENROUTER_FUNGROUND_API_KEY` = 오픈라우터 **STUDIO_FUNGROUND_DONGJU**(2026-11-14, 월 $250 · 매달 초기화) — 로컬 `.env.local` · Vercel Production. ERP 「API 비용」 붙일 곳 PJ-2612-09, 「AI 사용료」 주인 동주.
- 사진형 6종 Seedream 설정(`FUNGROUND_PRIMARY` 의 idol-makeup 등 · QUEST! · MVP!)은 데모 목록에서 뺐지만 코드에 남아 있다.

## B안 — 기기 안 처리형(외부 AI API 0)
- **LATER!**(`/booth-demo/funground/later`, `src/lib/funground/later-photo.ts` · `later-art.ts`): 10 · 20년 뒤 → 미래 장면(우주 정거장 · 미래 도시 · 하늘 위 학교) → 미래의 나에게 한마디(6개) → 촬영 → 기기 안 사람 분리(THEME! 합성 코드 `theme-photo.ts`) → 4×6(편지 카드 · 「20XX년 X월 X일에 다시 열어 보세요」). 얼굴은 바꾸지 않는다. 배경 `public/assets/booth-programs/funground-later/{city,sky}.webp`(2026-11-14 한 번 생성, $0.28 — `scripts/funground-later-backgrounds.ts`), 우주 정거장은 THEME! 의 `space.webp`.
- **COLOR!**(`/booth-demo/funground/color`): 키오스크와 같은 기기 안 측정 + 숫자 규칙(`src/lib/kiosk/color-rules.ts`), 애매하면 이유별 「다시 찍기」, 8유형 청소년 문장(`color-texts.ts`). 결과 4×6 카드(`color/color-print.ts`).
  - **알려진 문제**: 피부 L* 35 미만을 「조명 탓」으로 보고 null → B안에서는 **피부색이 어두운 손님이 늘 「다시 찍기」**. 규칙을 정해야 한다.
  - 분할 모델 · 엔진은 우리 `public/`(`/models` · `/mediapipe/wasm` · `/onnxruntime`)에서 받는다 — 설치 때 한 번 열어 둔다.
- **NEXT!**(`/booth-demo/funground/career`): 사진(결과 카드용, 관상 분석 없음) → 질문 8개 → 기존 규칙표 16직업 + 축 조합 풀이 12개(`career-combos.ts`) → 4×6 카드(`career/career-print.ts`). `npm run test:funground-career`.
- **FORTUNE!**(`/booth-demo/funground/saju?engine=local`): 사진 → 생년월일 → `computeSajuChart` + 미리 쓴 문장 55개(`saju-reading.ts`) → 4×6 사주 카드(`saju-card.ts`). `npm run test:funground-saju`.
- AI 표기: LATER!(AI 인물 인식) · COLOR!(AI 인식 기반)만 「AI」, NEXT! · FORTUNE! 은 「체험 프로그램」.
- 외부 호출(Playwright 기록): OpenRouter · AI API 요청 0. 「인쇄하기」 창을 열 때만 `/api/kiosk/share` 업로드 1회. 나머지는 사이트 공통(로그인 세션 · 우편번호 스크립트 · Supabase 방문 통계)과 우리 서버의 그림 · 모델 파일.

## 사람 분리(웹캠 사진) — FUTURE NEWS! · LATER! · THEME! (2026-11-15)
- 세 화면은 `cutoutWebcamPerson`(`src/lib/funground/cutout.ts`)을 쓴다. 부스 「같이 찍기」의 `cutoutPerson`(`src/lib/photobooth/segmentation.ts`, 손에 든 소품 · U²-Net 덧붙이기)은 그대로 — 부스 · 관리자 포카 등록은 바뀌지 않는다.
- 방법: MediaPipe 다중 클래스로 사람 자리 · 얼굴 · 머리카락을 찾고(사람 자리에 한 번 더 돌려 촘촘하게) → 그 자리만 잘라 **MODNet**(인물 매팅, 짧은 변 512)으로 경계 → MediaPipe 를 불린 범위 안에서만 쓰고(머리카락 4.5% · 몸 1.2%) → 반투명 경계 알파를 주변 사람색 · 배경색으로 다시 재고 → 사람에 이어진 덩어리만 남기고 섬 · 가는 띠(노트북 윗변) 지우기 → 경계에 섞인 배경색을 사람색으로.
- 모델: `public/models/modnet.onnx` 25.9MB — MODNet(github.com/ZHKKKe/MODNet, 코드 · 모델 **Apache-2.0**)의 ONNX 변환본 huggingface.co/Xenova/modnet `onnx/model.onnx`(Apache-2.0, sha256 `07c308cf…584df9`). 런타임은 기존 `public/onnxruntime`(MIT). 8비트 양자화본(6.6MB)은 어두운 사진에서 얼굴에 구멍이 나 쓰지 않는다.
- 실패하면: MODNet 을 못 받으면 MediaPipe 만(컬러 가이드 필터)으로, MediaPipe 도 실패하면 `cutoutPerson` 으로 넘어간다.
- 시간(Playwright Chromium, 1920×1080 사진): GPU 켠 Chromium 1.2~1.9초(MODNet wasm 1스레드 0.7~1.3초 · MediaPipe 0.05~0.1초), 소프트웨어 GL(헤드리스 기본) 2.3~2.9초. 예전 `cutoutPerson` 은 1.0~1.6초. 카메라 화면에서 미리 받아 둔다(`warmupWebcamCutout`).
- 비교(가상 웹캠 사진 7장 + 아이 사진 3장): `cutoutPerson` 은 창문 · 프린터 · 책 · 노트북 · 아이 둘 사이 놀이매트를 사람에 붙였고, MediaPipe 만은 머리가 헬멧처럼 뭉개지고 든 손과 머리 사이 배경이 채워졌다. 남은 것: 어두운 방 검은 옷의 어깨선은 MODNet 도 조금 들쭉날쭉하다(어두운 벽과 색이 같다).
- 같이 고침: `drawPeople`(`theme-photo.ts`)의 바닥 그림자가 띠 위 끝에서 잘려 사람 사이 틈으로 네모난 어두운 띠가 보이던 것 — 타원으로 띠 안에서 0 까지 흐려지게.

## 화면 디자인 — 「FUN GROUND Editorial」 (2026-11-16, 사용자 지시)
목업 15장(`~/Downloads/펀그라운드별내_UI목업_20261116_에디토리얼/` — `_한눈에.png`, `{color,next,fortune,news,dream}_{1,2,3}.png`)의 모양 · 배치 · 크기 · 색을 따르고, 내용(질문 · 보기 · 결과 글 · 흐름)은 그대로 둔다. 펀그라운드 화면에만 걸린다 — 다른 매장 · 행사 · 데모(/booth-demo, /kiosk-demo, /kiosk, /booth 의 다른 모드)와 기본값은 그대로.
- 토큰: 바탕 #FFFFFF · 글자 #111111 · 보조 #6B6B6B · 꺼짐 #BDBDBD, 1px #111 선, 모서리 4px, 그림자 없음. 단추는 검정(흰 글자) / 흰 바탕 2px 테두리. 강조색은 프로그램마다 하나 — COLOR! #C8FF2E · NEXT! #2E6BFF · FORTUNE! #FF7A1A · FUTURE NEWS! #FF2E4D · DREAM! #8B5CF6(라임 · 주황 위엔 검정 글자, 나머지는 흰 글자). `FG_ACCENT`(`src/components/funground/FgStage.tsx`).
- 글꼴(새로 넣은 것 없음, 모두 OFL): 영문 제목 Anton(`src/app/booth/programs/fonts.ts`), 한글 제목 Black Han Sans(`public/fonts/ui/black-han-sans/400.woff2`), 본문 Pretendard(`public/fonts/pretendard/PretendardVariable.woff2`). 사주 한자는 레이아웃에 있던 Noto Serif KR(한글 글꼴에 한자가 없다).
- 위 막대(96px): FUN GROUND · 01 02 03(시작 · 하기 · 결과, 지금 단계 굵게 + 강조색 밑줄) · 작은 검정 「처음으로」. 결과 단추는 「인쇄하기」(검정) + 「QR로 받기」(흰색) — 둘 다 인쇄 미리보기 창(카드 + QR)을 연다.
- 어디에 걸리나
  - 전용 화면(`/booth-demo/funground/*`): `FgStage` 에 `program`(color · next · fortune · news · dream · start)과 `step` 을 넘기면 에디토리얼(`data-theme="editorial"`, `src/components/funground/editorial.css`). 넘기지 않으면 예전 틀(LATER! · THEME!).
  - DREAM!(부스 `/booth?mode=dream&site=funground`): `useFgEditorial` → `.pg[data-site='funground']` 아래 규칙만(`src/app/booth/programs/funground-editorial.{tsx,css}`). site 없이 연 부스 화면은 픽셀 비교로 같음을 확인. 인쇄 카드(꿈의 직업 포스터 · 꿈의 명함)도 흰 바탕 · 보라 강조 — dream 은 펀그라운드 전용 프로그램이라 다른 행사에 영향 없음.
  - A안 COLOR! · NEXT!(노트북 가로판 `/kiosk/pc/color|career?…&site=funground`): `FgPcFrame` 이 `html[data-site='funground']` 를 걸고 위 막대를 얹는다(`src/app/kiosk/pc/funground-editorial.css`). 프로그램 화면(KioskClassic)은 고치지 않았다 — 그래서 A안 COLOR! 결과 단추는 「처음으로 + 인쇄하기」(인쇄 창에 QR 있음). NEXT! 는 `CareerMode` 에 펀그라운드일 때만 관상 사진 · 「QR로 받기」.
- 사진(개발 때 한 번 만든 것, `public/assets/booth-programs/funground-editorial/`): Seedream 5.0 Flash($0.018/장, 펀그라운드 키) 22장 $0.396 — color-hero 1, next-hero · next-strip 2, fortune-hero · fortune-sky 2, news-hero + news-dream-* 8 = 9, dream-hero + 직업 6 + 다시 만든 수의사 1 = 8. 가상의 고등학생 나이 인물, 글자 없는 사진(時日月年 칸 · 「별내 미래 신문」은 코드로 그린다). 시작 화면 타일의 `fortune-tile` · `news-tile` 은 첫 화면 왼쪽(코드로 그린 글자 포함)을 뜬 그림(비용 0).
- 목업과 다르게 한 곳(이유): FORTUNE! 해 · 달 · 날 화면을 한 화면 휠 셋으로 합침(목업대로, 화면 수가 하나 줄었다) · 휠 시작값 올해−14년 1월 1일 / 촬영 · 결과 사진 칸은 실제로 찍히는 비율 그대로(COLOR! 3:4 38%, FORTUNE! 4:5, FUTURE NEWS! 16:9, DREAM! 2:3) / 질문 화면에 「이전 · 다음」(여러 개 고르기 · 고친 답 때문) / FUTURE NEWS! 꿈 카드 8장(목업 3장) / DREAM! 직업 고르기 아래 줄은 「인원」 대신 지금의 「장면」 / A안 COLOR! 결과 팔레트는 추천 8색 + 피할 4색.

## 인화물 공통 틀 · 아바타 스티커 (2026-11-26, 사용자 지시)
「별내 신문(FUTURE NEWS!)을 빼고 모든 출력물을 FORTUNE! 포춘 카드의 디자인 기조로, 아바타 캐릭터가 결과물 앞에 스티커처럼」.
- 틀 `src/lib/funground/fg-card.ts`(`FgCard`): 머리(FUN GROUND · 별내 · 날짜 / 강조색 라벨 + 선 / Anton 큰 제목 / 한 줄) · 왼쪽 사진 + 라벨 · 오른쪽 칸(카드마다) · 01 02 03 번호 줄 · 한 줄(행운 · 첫 도전 · 키워드) · 끝(강조색 라벨). 글꼴은 틀이 직접 받는다(Pretendard · Black Han Sans 파일, Anton next/font) — 노트북판 · 부스 화면에도 같은 글자.
- 카드: FORTUNE!(A · B, `saju-card.ts`) · COLOR! B(`color/color-print.ts`) · COLOR! A 노트북판(`src/app/kiosk/pc/fg-color-card.ts`, 주소 site=funground 일 때만 — 다른 노트북판은 예전 `color-card.ts`) · NEXT! A · B(`career/career-print.ts`, A 는 `CareerMode` 의 fgTheme) · DREAM! 2종(`src/app/booth/programs/dream-print.ts` — 포스터 · 명함, 직업마다 하는 일 · 필요한 힘 · 한 걸음 표. 예전 `print-designs.ts` 의 dream 디자인은 지웠다). 별내 신문은 그대로.
- 스티커 `src/lib/funground/fg-sticker.ts`: A안 = 찍은 사진(긴 변 1024)을 `/api/funground/avatar` 에 보내 귀여운 꼬마 캐릭터(흰 바탕)를 받고 → 가장자리에 이어진 흰 바탕만 지움 → 흰 테두리 + 옅은 회색 선(다이컷 스티커). 실패하면 오린 사진으로. B안 = `cutoutWebcamPerson` 으로 사람만 오림(외부 호출 없음). 카드 오른쪽 아래에 6° 기울여 그림자와 함께 붙이고, 그 자리를 지나는 줄 글은 스티커 앞에서 끝낸다(줄마다 스티커 왼쪽 끝을 재서). 사진을 찍은 때 미리 시작하고 같은 사진은 한 번만 만든다(최근 4장만 들고 있음).
- `/api/funground/avatar`: 펀그라운드 키만 · `google/gemini-2.5-flash-image` 45초 → 실패면 Seedream 30초 · 하루 상한은 키오스크 그림 몫(`takeKioskUsage 'image'`, 데모 화면이면 demo 몫 40). 2026-11-26 실측 장당 $0.039 · 7~8초(가상 아이 사진 3번 — 모자 · 빠진 앞니까지 살림). 사진은 저장 · 기록하지 않는다.
- A안 FORTUNE! 화면 문구를 바꿨다 — 「사진은 AI에 보내지 않아요」 → 「사진은 카드 캐릭터를 그릴 때만 AI에 보내고 저장하지 않아요」(풀이 요청은 여전히 생일만). A안 1회 비용에 캐릭터 $0.039 가 더해진다(DREAM! 은 꿈 사진 $0.018 + 캐릭터 $0.039).
- 아직: 실제 아이 얼굴 · 여럿(DREAM! 1~4명)일 때 캐릭터 닮음 시험, 노트북판 COLOR! · NEXT! · DREAM! 는 카드 그림만 따로 그려 확인했고 화면 흐름 끝까지는 안 돌렸다.

## 영상판 — 길잡이 인물 영상 (2026-12-05, 사용자 지시 · 초안)
납품 6종(견적 26-260 · 11-26 보냄)을 모두 「영상판」으로 — 길잡이 인물 영상 위에서 프로그램을 진행한다. 짜임은 `.claude/skills/kiosk-video-flow`(장면마다 4초 조각 hi · idle-1 · idle-2, 장면 사이 8초 이동, 모든 조각의 첫 · 끝 프레임 = 장면 그림). 흐름 · AI 생성 · 4×6 인화물은 그대로, 바뀐 것은 화면뿐.
- **한 세계**: 펀그라운드 별내 건물 — 모든 프로그램이 같은 복도(흰 벽 · 가는 검정 선 · 끝에 통창)의 스튜디오 문 앞에서 시작하고, 문 안에서 프로그램 강조색 빛이 샌다. 창밖은 늘 해 진 직후의 파란 밤(기기 랩핑 A안 갤럭시). 화풍은 CHEESE! · 사주 영상판과 같은 3D 애니메이션, 길잡이는 20~30대 「선배」, 말투는 짧은 해요체. 글자 · 로고 · 국기 · 패치 없음.
- **길잡이**(캐릭터 시트 `design-review/funground-video/sheets/00-<이름>-sheet.jpg`, 11/16 에디토리얼 이후 유아틱하지 않게):

| 프로그램 | 길잡이 | 장면(흐름 단계) |
|---|---|---|
| CHEESE! | 포토그래퍼 온유(기존 영상 그대로) | **hall 복도의 스튜디오 문(새로)** → camera → monitor/screen → print → hall |
| COLOR! | 컬러리스트 서하(세로판 설정을 3D 로 다시 — 옛 세로 영상 · 그림은 못 씀) | door(attract) → desk(info) → window(capture) → drape(analyzing) → mirror(result) |
| NEXT! | 진로 탐험가 나래(준비 중 카드 모습) | gate(시작) → map(career-ask) → badge(career-face) → scope(career-ai) → doors(career-result) |
| FORTUNE! | 천문대 해설사 이루(새로 — 포비 대신) | dome(intro) → lens(photo) → dial(date · hour) → sky(loading) → card(result) |
| FUTURE NEWS! | 2046 기자 미르(새로) | lobby(intro) → studio(camera · review) → desk(dream · like · wish) → press(making) → front(result) |
| DREAM! | 스타일리스트 하람(새로) | closet(시작) → camera(capture) → rack(options) → fitting(generating) → wall(result · save) |

- **화면 붙이는 법**: `src/components/funground/FgVideo.tsx`(+ `fg-video.css`) — 에디토리얼 화면은 모두 위 막대 아래 왼쪽 45% 가 그림 칸이라, 영상 층이 그 칸을 덮는다(누르기는 아래로 지나감). 재생기는 부스 영상판 `VideoStage` 그대로. 카메라 · 결과 장면(pip)에서는 길잡이가 도착 인사(1.8초)를 한 뒤 왼쪽 아래 작은 창으로 줄어 그림 칸의 카메라 · 사진이 보인다. 장면에 도착하면 길잡이 한 줄(이름 띠 + 대사)이 아래에서 뜬다.
  - FORTUNE! · FUTURE NEWS!: `FgStage` 의 `video` 로(단계마다 같은 FgStage 라 영상이 끊기지 않는다).
  - COLOR! · NEXT!(노트북판 /kiosk/pc): `FgPcFrame` 이 화면의 `data-program-step`(KioskClassic) · `data-page`(CareerMode)를 읽어 장면을 고른다 — 두 프로그램 코드는 고치지 않았다.
  - DREAM!(부스): `PhotoFlow` 가 `ctx.onStep` 으로 단계를 알리고 `ProgramApp` 이 FgVideo 를 깐다. CHEESE! 는 `video-stage.tsx` 의 `CHEESE_FG`(시작 장면만 hall).
- **주소 · 스위치**: 주소는 그대로이고 펀그라운드 화면은 **늘 영상판**(설치 기기는 주소에 &lab 을 못 붙인다 — dcce6fd). `&lab=basic` 이면 예전 에디토리얼 화면(비교 · 비상용). CHEESE! 를 A안 6번(1단계)으로 시작 화면 · 랜딩 목록에 넣었다(`a-cheese`, 타일 그림은 복도 장면).
- 영상 `public/assets/funground-video/<프로그램>/`(README), CHEESE! 복도 조각은 `public/assets/booth-programs/cheese-video/`. 원본 · 도구 `design-review/funground-video`(tools/fg-sheets · fg-art · make-specs · run-rest · publish · movesheet · seams, timeline/ 시나리오).
- **조각 · 비용(2026-12-05, 펀그라운드 키 STUDIO_FUNGROUND_DONGJU)**: Wan 3.0 1080p 16:9 — 4초 조각 $0.60, 8초 이동 $0.96(목록 단가 초당 $0.20 보다 낮게 청구). 그림은 Gemini 3 Pro Image 장당 약 $0.14.

| 프로그램 | 조각(장면 × 3 + 이동) | 영상 비용(다시 만든 것 포함) |
|---|---|---|
| CHEESE! | 5(복도 3 + 이동 2 — 나머지는 기존 온유) | $3.72 |
| COLOR! | 22(5 × 3 + 7) | $16.68(이동 1 다시) + 중립 조명판 19개 $13.92 |
| NEXT! | 21(5 × 3 + 6) | $16.68(이동 2 다시) |
| FORTUNE! | 21(5 × 3 + 6) | $16.68(이동 2 다시) |
| FUTURE NEWS! | 21(5 × 3 + 6) | $14.76 |
| DREAM! | 22(5 × 3 + 7) | $15.72 |
| 합계 | 112 | 영상 $98.16 + 그림(시트 5 · 장면 36장) 약 $7.0 = **약 $103.8**(키 사용량 기준) — 키 12월 한도 $250 중 $146.2 남음(COLOR! 중립 조명판 다시 만든 $14.5 포함) |

  동시 요청 8개에서 오픈라우터 402(in_flight_budget_exhausted)가 46번 나 동시 3개로 다시 돌렸다(tools/run-rest.sh) — 영상 만드는 데 약 1시간 반(00:52 ~ 02:27).
- **이음매(평균 차이 /255, 실제 Chrome — check-video.cjs)**: 장면 안 · 떠날 때 1.4~3.8, 도착(이동 → 인사) 3.2~5.0 — 모두 5 미만. 5 를 넘은 이동 4개(sky>card 5.9 · dial>lens 6.0 · doors>gate 5.8 · badge>map 5.4)는 다시 만들었다. COLOR! door>desk 는 초록 조명판에서 두 번 다 6.3 이었는데 중립 조명판으로 다시 만들며 3.5(COLOR! 도착 3.5~4.1).
- **이동 out · in**: 0.5초 간격 밀착 인화(tools/movesheet.sh)로 재서 `FgVideo.tsx` 표에 넣었다(대개 out 2~4초 · in 4~5.5초).
- **실제 화면 검사(timeline.cjs, 개발 서버, 가짜 카메라)**: 누른 뒤 이동 영상까지 — CHEESE! 1.3초 · COLOR! 1.45초(중립 조명판) · NEXT! 0.3~2.0초 · FORTUNE! 0.3~1.95초(처음으로 → 복도까지 한 바퀴) · FUTURE NEWS! 1.7초(「이 사진으로」는 사람 오리기 처리 때문에 3.9초) · DREAM! 0.8초. 빈 프레임 0(첫 화면이 뜬 뒤부터 셈 — scenario `blankAfter`). NEXT! 첫 회차에 빈 프레임 2(0.03초 — 그 아래 장면 그림이 같은 그림이라 눈에는 안 보임)가 한 번 나왔다.
  - 가짜 카메라에는 사람이 없어 FUTURE NEWS! 는 「사람을 찾지 못했어요」로 촬영에 되돌아가고(영상도 desk → studio 로 되돌아감, 정상), COLOR! · DREAM! 은 AI 결과까지는 돌리지 않았다 — 조판기 · 1면 · 결과 장면은 이음매 수치로만 확인.
- **고친 것(12/05 사용자 확인)**
  - COLOR! 방 조명이 형광 초록이었다(강조색 라임을 방 조명 전체로 그림 — 퍼스널 컬러 공간에 색 조명은 「조명이 색을 왜곡한다」로 읽힌다). 전체 색 보정은 초록이 방 안쪽에만 있어 복도 · 창이 보라로 틀어지고 천 견본 색까지 바뀌어 버렸다 → 방 장면 4개(desk · window · drape · mirror)를 중립 백색 조명(약 5000K, 라임은 가는 LED 선 하나)으로 다시 그리고 그 장면을 쓰는 조각 19개를 다시 만들었다(복도 문 장면 door 은 다른 프로그램처럼 문 안 강조색 빛 그대로). 옛 그림 · 조각 design-review/funground-video/_v1/color-lime*.
  - 노트북판(COLOR! · NEXT!)의 무입력 팝업 「처음 화면으로 돌아갑니다」가 영상 층 뒤에 깔렸다 — 화면 뿌리가 고정 위치라 팝업 z-index 로는 못 올라온다. 팝업(`role=alertdialog|dialog` · `aria-modal` · `.kx-sheet`)이 있는 동안 영상 층을 숨긴다(`fg-video.css`, `html:has(...)`). 다섯 화면에서 평소 보임 · 팝업 때 숨음 확인(tools/dialog-check.sh).
  - NEXT! 만 질문 여덟 화면에서 영상이 작았다(12/07 사용자 지적) — 질문 화면은 왼쪽 위에 큰 질문 제목 · 아래 사진 띠라 영상이 아래 작은 칸에만 들어갔다. 영상판일 때만(`FgPcFrame` 이 html 에 `data-fgv`) 왼쪽 45% 칸 전체를 영상 자리로 비우고 진행 막대 · 질문 제목(한 줄 44px) · 설명 · 고르는 칸을 오른쪽 한 칸에 쌓았다(`kiosk/pc/funground-editorial.css` 끝). 질문 1~7(타일 · MBTI · 넓은 보기 셋) · 관상 촬영까지 눌러 확인. 예전 판(`&lab=basic`)은 그대로.
  - 시작 화면 타일 — 「AI 미래 직업 탐색」만 이름이 두 줄로 접혀 NEXT! 사진 칸만 작았다(12/07 사용자 지적). 타일 이름을 한 줄 44px 로(`start/start.css`) — 여섯 타일 사진 칸 287px 로 같음.
  - 시작 화면 타일 그림을 여섯 길잡이의 복도 문 장면으로(12/07 사용자 지시) — 영상 첫 장면 그림(hall · door · gate · dome · lobby · closet)을 타일 비율 1100×754 로 떠 880px webp(`public/assets/funground-video/tiles/<프로그램>.webp`, 비용 0). 예전 에디토리얼 실사 사진은 각 프로그램 첫 화면(`&lab=basic`)에만 남았다.
  - 영상이 다음 장면에 도착한 뒤에 그 단계 화면(설명 · 단추 · 카메라)이 떠오른다(12/07 사용자 지시, 6종). FgVideo 가 옮기는 동안 html 에 `data-fgv-moving` 을 달고 `fg-video.css` 가 화면 본문(FgStage `.fg-body` · 노트북판 `.ksk-stage` · `.kx-page|.kx-start` · 부스 `.pg-body`)을 숨겨 누를 수 없게, 도착하면 0.35초에 나타난다. 위 막대(처음으로)는 그대로. 페이지를 처음 열 때는 숨기지 않는다. 영상이 안 오면 9초 뒤 연다. CHEESE! 는 cheese.css 가 원래 같은 규칙.
  - 「찍으면 살짝 잘리며 사진이 커진다」(12/07 사용자 지적) — 격자 무늬 가짜 카메라(walk.cjs `FAKECAM=1`, 얼굴이 필요하면 `FAKECAM_IMG=<그림 주소>`)로 미리보기 · 찍은 사진을 6종 모두 비교: FORTUNE! · FUTURE NEWS! · DREAM! · CHEESE! 는 같음. COLOR! · NEXT! 만 달랐다 — 가운데 3:4 를 찍는데 카메라 칸이 왼쪽 칸 전체(약 0.88) · 위쪽 35% 기준이라 찍은 사진이 확대되고 내려갔다. 카메라 · 찍은 사진 칸을 3:4 로 왼쪽 칸 가운데, 가운데 기준으로(`kiosk/pc/funground-editorial.css` 끝) — 고친 뒤 같음 확인. (크롬 기본 가짜 카메라는 해상도가 중간에 바뀌어 이 비교에 쓰면 안 된다.)
- **12/07 검토 반영(어사이드 검토 · 수정 지시서 `펀그라운드_영상판_수정프롬프트_1207.md`)**
  - AI 포춘 · 미래 신문이 늘 미리 쓴 글이었다 — `google/gemini-2.5-flash` 가 오픈라우터에서 내려가(404) `reason: 'OpenRouter 404'` 로 대신했다. `FG_FORTUNE_MODEL`(신문도 같은 값)을 `google/gemini-3-flash-preview` 로 — 포춘 9초 · 신문 3.8초에 실제 AI 글. 포춘 프롬프트에 「~합니다 · ~습니다 금지 · 「당신」 금지」를 분명히 하고 받은 글에서 「당신은 · 당신의」를 지운다(`saju-fortune.ts`).
  - COLOR! 결과 뒤 페이지가 처음으로 돌아가던 것은 개발 서버 다시 그리기(다른 세션의 파일 수정) — HMR 을 끊고 돌리면 결과 뒤 80초 동안 다시 열리지 않았다. 코드 문제 아님. 시험 도구(walk.cjs · timeline.cjs)는 늘 HMR 을 끊는다.
  - 영상 층 겹침 검사 `design-review/funground-video/tools/walk.cjs` 의 `overlap:<이름>` — 영상 칸(작은 창이면 작은 창)과 보이는 단추 · 제목 · 입력 · 고르는 칸의 겹침을 잰다. 6종 모든 단계 겹침 0 확인(CHEESE! 는 FgVideo 가 아니라 제외). 이 검사로 검토에 없던 FUTURE NEWS! 질문 세 화면 · FORTUNE! 생일 · 시간 화면 · FORTUNE! 결과 단추 겹침도 찾아 고쳤다.
  - 영상판 배치: DREAM! 직업 고르기(오른쪽 칸, `.pg[data-fgv]`) · FUTURE NEWS! 질문(오른쪽 칸 「질문 → 카드 4×2 → 이전/다음」, 1면 사진 · 고른 대답 요약은 숨김) · FORTUNE! 생일 · 시간(질문 칸을 오른쪽 위로, 왼쪽 45% 비움) · FORTUNE! 결과(단추는 오른쪽 칸만) · COLOR! 분석 오류 상자(오른쪽 칸, 대사 「잠깐 연결이 끊겼어요. 다시 해 볼까요?」 — `FgVideo` stepLines). 영상판 표시: FgStage `.fg-stage[data-fgv]` · 부스 `.pg[data-fgv]` · 노트북판 `html[data-fgv]`.
  - 영상 칸 폭: 이동 영상이 도는 동안에는 바꾸지 않고 도착한 뒤에 맞춘다. 작은 창은 6종 같은 크기(1920 무대 384×288). 45% 로 못 맞춘 곳(사진 비율 때문): FORTUNE! 사진 787(4:5) · 결과 사진 칸, FUTURE NEWS! 촬영 · 결과(16:9 · 1면 57%), DREAM! 촬영(60%) · 결과(2:3). 생일 · 시간은 768 → 864 로 맞췄다.
  - 시작 화면에서 연 6종 모두 `from=start` — 「처음으로」 · 무입력이 시작 화면으로 돌아온다(`fgReturnToStart` — FgStage · FgPcFrame(첫 단계를 본 뒤 다른 단계 → 다시 첫 단계면) · ProgramApp home). 「프로그램 고르기」 겹침 단추는 뺐다.
  - 무입력 · 처음으로 6종 같게(`src/components/funground/FgDialogs.tsx` · `fg-dialogs.css`): 30초 조용(결과 80초) → 10초 안내창 「계속 이용하고 계신가요?」 → 처음으로, 첫 화면이 아니면 「처음으로」에 확인 창 「체험을 마칠까요?」. FORTUNE! · NEWS! 는 FgStage `idle`, COLOR! · NEXT! 는 키오스크 안내창을 숨기고 공통 안내창(시간 · 닫힘은 키오스크 로직), 부스는 펀그라운드일 때 30초 · 10초 · 늘 확인. 떠 있는 동안 영상 층 숨음 확인.
  - 영상이 늦을 때: 옮기는 동안 보이는 영상이 1.5초 넘게 안 나아가면 도착한 것으로 치고 다음 장면 그림(`.fgv-late`)을 덮어 글 · 단추를 띄운다(이동 영상 6초 지연 시험: 누른 뒤 약 3.5초에 열림). 영상이 끝내 안 오면 9초.
  - NEWS! 결과 부제가 7px 로 줄던 것 — `.fnw-headline · .fnw-subhead { flex-shrink: 0 }`.
  - COLOR! 캐릭터 AI 요청은 「분석 시작」 뒤에만(확인 화면 · 다시 하기로 버린 사진은 안 보냄 — 실측: 확인 화면 46.4초엔 없고 누른 49.5초에 요청). FORTUNE!(「이 사진으로」 뒤) · DREAM!(생성 때)은 원래 그랬다.
  - 문구: NEWS! 「얼굴이 네모 칸 안에」, COLOR! 결과 안내 해요체(펀그라운드만, `ColorReport.tsx`).
  - (에이전트) CHEESE! 도 `site=funground` 일 때 「FUN GROUND Editorial」 — FgeTopBar(도움말 없음), 흰 패널 · 1px 검정 선 · 모서리 4px · 블러 · 그림자 없음, 강조색 노랑 #FFC21A(`FG_ACCENT.cheese`, 후보 민트 #00BFA6). 규칙은 cheese.css `.pg[data-cheese][data-site='funground']` 아래만 — 다른 행사 CHEESE! 는 픽셀 비교로 같음. 첫인사 「오늘 멋진 네 컷 남겨 드릴게요!」(펀그라운드만).
  - (에이전트) 부스 CHEESE! · DREAM! 도 펀그라운드에서 저장하면 결과 사진 24시간 보관 — `savePhoto` 가 `site: 'funground'` 를 보내고 `/api/photobooth/result` 가 24시간 토큰(29자, 9번째 `d`)을 만든다. 만료 · 청소 · 폰 페이지 · 인화물 QR 옆 글자 · 동의 문구가 토큰을 따른다(`src/lib/photobooth/result-photo.ts`). 다른 행사 7일 그대로. DREAM! 인쇄 미리보기 「24시간 동안 받을 수 있어요」 확인.
  - (에이전트) NEXT!: 얼굴을 못 찾으면 「관상 없이 계속」(찍은 사진은 카드에, 관상 단서만 빼고 풀이). AI 풀이(펀그라운드 요청만) — 사진은 AI 풀이에 보내지 않고 관상은 「재미로 보는 인상」 문장만, 해요체만 · 「당신」 · 외모 · 옷 · 표정 묘사 · 외모 평가 · 점수 · 순위 · 연애 · 돈 · 재능 단정 금지(career-ai.ts), 어기면 한 번 더 · 또 어기면 규칙표 풀이. 결과 풀이 칸은 늘 「재미로 보는 풀이」. 질문 안내 「골라 주세요」. 아바타 스티커는 사진 확정 뒤에만.
  - 실제 화면 검사(12/07, HMR 끊고): 누른 뒤 이동까지 FORTUNE! 1.5~1.8초 · COLOR! 1.85~1.9초 · DREAM! 1.9초 · NEWS! 1.9초 · CHEESE! 1.9~2.0초(5번 중 1번은 서버 부하 때 영상 늦음) · NEXT! 0.3초(3번 중 1번 8초 — 이동 영상이 늦게 재생, 늦음 처리로 글은 1.5초 뒤 열림). 빈 프레임 0.
- **12/08 (139f1cc 배포 뒤, 로컬만)**
  - COLOR! 결과를 스크롤 없는 한 화면으로(사용자 지시 — NEXT! 처럼). 노트북판 오른쪽 칸을 두 줄로: 왼쪽 줄 유형 · 색 팔레트 · 스타일 네 칸(제목 · 색 칩), 오른쪽 줄 톤 설명 · 톤 막대 넷(한 줄씩) · AI가 본 것 셋 · 안내 한 줄. 「더 보기」 단추 · 긴 풀이 글 · 키워드는 숨김. 톤 설명 3줄 · 관찰 2줄까지(`kiosk/pc/funground-editorial.css` 끝). 예시 결과로 넘침 0 · 잘림 0.
  - 대화창(「체험을 마칠까요?」 · 「계속 이용하고 계신가요?」) 글자가 작고 「체험 마치기」가 검정 위 검정이던 것 — 전용 화면의 `.fg-stage :where(button){font:inherit;color:inherit}` 가 뒤에 실려 덮었다. `fg-dialogs.css` 규칙을 모두 `.fgd` 아래로.
  - 「다음 단계가 미리 · 옆으로 비친다」(사용자 지적, NEWS! 촬영 화면에서 카메라가 영상 오른쪽으로 보임): ① NEWS! 촬영 · 확인 · 만드는 중 카메라 칸(62%)을 영상 층 너비 맞추기에 넣음(FgStage `match` 에 `.fnw-shotgrid > :first-child`). ② 옮기는 중 표시(`data-fgv-moving`)와 칸 너비 재기를 그리기 전(useLayoutEffect)에 — 다음 단계 화면이 한 프레임 비치던 것. 노트북판은 단계 바뀜을 flushSync 로 바로 반영(FgPcFrame). ③ 매 프레임 검사 — `walk.cjs` 에 `PEEK=1` · 동작 `peeks:<이름>`(옮기는 중 보이는 글 · 단추 · 그림 = EARLY, 작은 창이 아닐 때 영상 칸에 일부만 가려진 카메라 · 사진 = PEEK), 6종 흐름은 `tools/run-peek.sh`. 고친 뒤 6종(처음 · 촬영 · 질문 · 오류 · 결과 · 처음으로 돌아가기, NEXT! 질문 8개 → 관상 촬영) 0건.
  - 사용자 지시 묶음(같은 날 뒤, 로컬만):
    - NEXT! 「관상 보기」 단추 → 「촬영하기」(펀그라운드만). 결과 「나를 읽은 단서」 칸과 인쇄하기 단추 사이를 15px 띄움.
    - FORTUNE! 결과 스크롤 없는 한 화면(영상판) — 긴 풀이 셋 · 더 보기 · 끝 문구를 숨기고 운세 줄을 두 칸으로(`saju/fg-saju.css` 끝).
    - **인쇄하기 · QR로 받기 6종 같은 자리** — 1920×1080 화면 x 1266~1551 · 1573~1859, y 939~1050(NEXT! 노트북판 자리 기준). 전용 화면(FORTUNE! · NEWS!)은 `editorial.css` `.fge-actions`, 부스(DREAM!)는 `.pgf-actions`, 노트북판 COLOR!는 `.fg-take`(KioskClassic 에 단추 둘), CHEESE!는 프레임 고르기 화면에 `.ch-take`(모니터 밖 오른쪽 아래, 모니터 속에는 장수 · 다시 찍기만 — 「QR로 받기」는 바로 인쇄하지 않고 저장 화면으로). 재는 법 `tools/btn-rects.js`.
    - DREAM! 촬영 동의 체크 없앰 — 「촬영하기를 누르면 … 동의한 것으로 봐요」 안내 한 줄(펀그라운드만, PhotoFlow `consentOk`). 결과 화면 왼쪽 미리보기에 고른 틀(포스터 · 명함)을 그대로. 인화물 사진은 얼굴 · 몸이 잘리지 않게 — 얼굴 위치(face-detect)로 머리~허리를 담는다(`dream-print.ts` drawSubject). 12/08 밤: 좌우 흐린 띠로 늘리던 것을 없애고, 펀그라운드 DREAM! 은 처음부터 가로 4:3 으로 만들어(`image-models` `FUNGROUND_ASPECT` · 프롬프트 `horizontal 4:3`, 실측 2048×1536) 포스터 · 명함 모두 칸을 꽉 채운다(늘 cover). CHEESE! 받기 화면은 다시 찍기 · 인쇄하기 · QR로 받기 세 단추가 모니터 화면(베젤) 안 아래 한 줄(`.ch-fg-take`).
    - **모든 인화물 한쪽 모서리에 받기 QR** — 휴대폰으로 받는 그림은 QR 없는 처음 그림을 먼저 올리고, 받은 주소로 QR 을 넣어 다시 그린 것을 인쇄 · 미리보기(CHEESE! 와 같은 방식). FgCard(FORTUNE! · COLOR! · NEXT! · DREAM!)는 왼쪽 아래 QR + 「휴대폰으로 받기 · 24시간」(`fgWithPrintQr` · 번호 줄은 QR 위에서 끝나게 줄 높이를 52까지 줄이고, 그래도 넘치면 COLOR!는 키워드 줄을 뺀다). NEWS!는 제호 오른쪽 귀 상자에 QR(귀 상자를 156px 로 키우고, 안내 글은 날짜 줄 오른쪽 「QR로 휴대폰에 받기 · 24시간 ↑」). 설치 기기의 NEWS! 인쇄도 먼저 올린 뒤 QR 판을 뽑는다(올리기 실패면 QR 없이). 시험은 `tools/qr-prints.sh`(walk.cjs `MOCK_SHARE=1` — 운영 저장소에 올리지 않음, 6종 jsQR 로 읽힘 확인).
    - **인쇄 QR 6종 같은 크기**(사용자 지시) — `src/lib/print-qr.ts` 하나로 그린다: 흰 판 144px(4×6 300dpi 약 12.2mm) · 안쪽 여백 8px · QR 128px. 주소 길이로 칸 수(버전 4 · 5)가 달라도 칸 경계를 정수 픽셀에 맞춰 크기가 같다. CHEESE!(cheese-print)도 이것으로(예전 111px). 다른 부스 프로그램의 `strip-print.ts qrBlock` 은 그대로.
    - 랜딩 카드 그림을 지금 화면(영상판 첫 화면)으로 다시 찍음 — `start-a` · `a-color` · `a-next` · `a-fortune` · `a-news` · `a-dream` · `a-cheese`(CHEESE! 는 일반 부스 데모와 같은 `program-cheese.webp` 를 쓰던 것을 펀그라운드 전용으로). 다시 찍기 `tools/landing-shots.sh`(API 모두 막고 워터마크를 숨겨 찍는다).
    - 주의(시험 도구 실수): `walk.cjs` 의 `ABORT_URL` 규칙이 `route.continue()` 라 먼저 등록한 가짜 응답(MOCK_DREAM · MOCK_SHARE)을 건너뛰었다 — 이날 DREAM! 실제 생성 10번 · 스티커 7번(펀그라운드 키 약 $0.45, 운영과 같이 쓰는 데모 하루 상한 10장) · 시험 그림 업로드(키오스크 share 24시간 · 부스 사진 7일 뒤 지워짐)가 나갔다. `route.fallback()` 으로 고침.
- **12/08 UX 점검 반영(7f1800e 배포 뒤, 로컬만 — `docs/funground-ux-review-2026-12.md` 맨 아래 「반영 상태」)**
  - **인쇄 미리보기 창 6종 하나로** — 브라우저(설치 기기가 아닐 때)에서 인쇄하기 · QR로 받기는 모두 `FgResultSheet` 창. 전용 화면 밖(COLOR! · NEXT! 노트북판, DREAM! · CHEESE! 부스)은 `FgPrintOverlay`(그림이 이미 있을 때) · `FgPrintOverlayLazy`(누를 때 그림을 만들 때)가 같은 창을 1920 무대로 키워 `document.body` 위에 띄운다. FORTUNE! 과 같게 머리줄 96px 는 보이고 눌리며 그 아래만 어둡게. CHEESE! 인쇄하기가 `window.print()` 를 띄우던 것 없앰. 설치 기기(`getBoothShell`)는 예전 길(바로 인쇄 · 저장 화면) 그대로. 확인 `tools/print-sheets.sh`.
  - 단추 이름 통일(펀그라운드만): 시작 「시작하기」, 찍기 「촬영하기」, 확인 「이 사진으로」, 다시 「다시 찍기」. CHEESE! 주 단추 85px · 35px(×1.5), 동의 문구 16px, 단계 「02 · 촬영」 「03 · 받기」, 웹캠만(DSLR 브리지 안 씀).
  - COLOR! 결과 글자 22px(그려진 크기) 이상 — 그러면 스타일 네 칸이 꺾여 단추 밑으로 들어가서 **화면에서 스타일 칸을 뺐다**(인화물 · 휴대폰 카드에는 글까지 있음). FORTUNE! 결과 작은 글 22px, 오행은 % 대신 「많음 · 보통 · 적음」. 재는 법 `tools/small-text.js`.
  - 오류 · 안내: 끊김 오류는 「인터넷 연결이 잠깐 끊겼어요. 다시 해 볼까요?」(`save.ts friendlyError`), NEWS! 질문 중 사람 오려 내기 실패면 답은 두고 촬영으로, COLOR! 카메라 없음 해요체 · 파일 창 없앰, 부스 무입력 안내창도 공통 `FgIdleDialog`, FORTUNE! 만드는 중에도 처음으로 · 무입력, DREAM! 만드는 중 「처음으로」 겹침 없앰 · 저장 화면 완료는 확인 없이 처음으로, 시작 화면에는 01 02 03 없음. 문구 「휴대폰」 · 「받기」, 길잡이 「다 됐어요. 꿈의 직업 포스터예요.」
- **12/17 2차 UX 점검 반영(12/17 배포 — 점검 원문은 B2B 폴더 `PJ-2612-09…/UX점검_20261217/round-1/review.md`)**
  - 기다림 화면(COLOR! 분석 · NEXT! AI 분석 · FORTUNE! · NEWS! · DREAM! 만드는 중)은 길잡이가 옮기는 동안에도 제목 · 진행 막대를 숨기지 않는다 — `FgVideo.tsx` 의 `waits`. 나머지 화면은 예전처럼 도착한 뒤에 나온다.
  - 촬영 화면 무입력은 90초(`FG_IDLE_CAPTURE_MS`, 노트북판은 `idle.ts` `FG_CAPTURE_IDLE_SILENT_S`). 다른 화면은 그대로.
  - DREAM! 카메라 · 확인 사진은 저장되는 사진 전체를 보인다(`.pgf-whole`). 실패했을 때 다시 만들기는 2번까지(`FG_RETRY_MAX`). 얼굴 수 세기는 확인 화면을 막지 않고 최대 4초만 기다린다(`countFacesSoon`) — 모델이 늦으면 단추가 숨은 채 멈추고 무입력 복귀도 안 됐다.
  - (12/17 추천 하나로 바뀌며 없어짐) COLOR! 이름 칸 없음(성별만 묻는다). 옷 입혀 보기는 한 사람 4색까지(`OUTFIT_MAX`), 한 번에 한 벌. 색 조각 4칸 두 줄. 조각 수와 이름 수가 다르면 이름 줄을 숨긴다(실제 분석은 8색 · 이름 8개로 맞는다).
  - FORTUNE! 생일은 빈 칸에서 시작 — 연 · 월 · 일을 다 골라야 「다음」. 띠는 입춘 기준이고 「1월 1일~2월 3일생은 앞 해 띠예요」를 같이 보인다.
  - NEWS! 결과에 기사 글을 크게(`.fnw-article`), 카메라가 없으면 「사진 없이 계속」, 사진에 사람이 없으면 현장 사진을 AI 에 청하지 않는다.
  - CHEESE! 촬영 전 「2명까지」 안내, 컷마다 4초, 모니터로 옮기는 동안 안내와 진행 막대. 가로 프레임은 설치 뒤.
  - 받기 창은 누른 단추에 따라 제목이 다르다(`FgSheetMode`). 「이 기기에 저장」은 설치 기기(부스 앱 또는 `camera=dslr`)에서만 숨긴다.
- **12/17 설치 기기 연결(인쇄 · 캐논 카메라)** — 설치 기기는 EOS R100 · DS-RX1 · 웹캠 없음(12/08 규격서).
  - 인쇄: 부스 앱의 기능(`window.boothShell`)은 바깥 창에만 있어 시작 화면(iframe)으로 들어간 프로그램은 6종 모두 프린터를 못 찾았다 → `getBoothShell()` 이 같은 사이트의 바깥 창 것도 찾는다. COLOR! · NEXT! · FORTUNE! 은 공통 창 `FgResultSheet` 가 열리면서 바로 인쇄(`fgSendToPrinter` — 같은 결과는 한 장만, 실패하면 「다시 인쇄」, QR 올리기가 15초 넘으면 QR 없이).
  - 카메라: 시작 화면이 부스 앱 안이거나 주소에 `camera=dslr` 이 있으면 여는 프로그램마다 `camera=dslr` 을 붙인다(웹캠으로 시험하려면 `camera=webcam`). 웹캠만 알던 COLOR! · NEXT! 는 `src/lib/funground/dslr-feed.ts` 가 브리지 라이브뷰를 MediaStream 으로 바꿔 주고, 찍을 때는 셔터를 눌러 원본을 받는다. 브리지가 없으면 웹캠으로.
- 남은 일: 실제 기기(32인치 포텐터치)에서 보기, 대사 문구 확인, 길잡이 목소리(지금은 글자만), 시작 화면 타일 그림을 길잡이 그림으로 바꿀지, 나래 얼굴이 온유와 닮은 점 · 남자 길잡이 셋 얼굴이 비슷한 점(사용자 확인 — 이대로).

> 2026-12-22 COLOR! 책상(desk) 장면 뺌 — 문에서 창가로 바로 가는 이동 영상 move-door-window(시작 → 창가 6초).

## 소리 — 배경음악 · 길잡이 목소리 · 효과음 (2026-12-22, 사용자 지시 「6종 모두 사운드, 입 모양 싱크는 안 맞춰도 됨」)

- 세 겹, 코드 `src/components/funground/fg-sound.ts`. 프로그램마다 `FG_GUIDES.<프로그램>.sound: true` + `plan.bgm` 으로 켠다. **12/22 6종 모두 켬**(로컬, 미커밋). CHEESE! 는 FgVideo 가 아니라 온유 자막(CheeseFlow Say)을 그대로 읽는다 — 글 → 녹음 표 `src/components/funground/fg-voice-cheese.json`, 배경음악 `CHEESE_FG.bgm`, 켜고 끄기 ProgramApp.
- 배경음악: ElevenLabs Music 90초 → 반복 파일(-20 LUFS) `public/assets/funground-video/<프로그램>/bgm.m4a`. 재생은 부스 영상판과 같은 `stage-bgm.ts`(끊김 없는 반복 · 말할 때 작게). **손님이 있을 때만** — 시작 화면에서 눌러 열었거나(from=start) 마지막 터치 · 단계 바뀜에서 2분 안. 아무도 없으면 끔.
- 길잡이 목소리: 화면 대사판 글(lines · stepLines)을 그대로 읽은 녹음 `…/<프로그램>/voice/<장면 | step-단계>.m4a`(-16 LUFS). 장면에 도착해 대사판이 뜰 때 한 번, 말하는 동안 음악을 작게(`duckStageBgm`). 한 손님에게 같은 말은 한 번(첫 장면으로 돌아오면 새 손님). **대사 글을 고치면 녹음도 다시**: `node tools/voice.mjs <프로그램>`(design-review/funground-video, 글이 바뀐 줄만).
- 목소리 배정(tools/voice.mjs VOICES): 서하 Yooni · 나래 JY · 이루 Taemin(12/23 Sung-ho 에서 바꿈 — 「할아버지 목소리」, Sung-ho 는 old 표시) · 미르 Jaewon · 하람 Taek · 온유 Chaemong(eleven_v3).
- 결과 장면 대사 끝에 6종 같은 말 「인쇄하기를 눌러 사진으로 받아 보세요.」(2026-12-22 사용자 지시). 설치 기기는 자동 인쇄(10초)가 기본이지만 단추를 누르면 바로 인쇄돼 말이 틀리지 않는다.
- 인쇄하기를 누르면(자동 인쇄 포함, 4×6 사진만) 길잡이가 「사진을 인쇄 중이에요. 잠시만 기다렸다가, 사진이 나오면 받아 가 주세요.」(2026-12-22 사용자 지시) — `fgSay('printing')`, 녹음은 프로그램마다 `voice/printing.m4a`(tools/voice.mjs COMMON). 설치 기기에서 보내기에 실패하면 말을 멈춘다.
- 찍은 사진이 뜨면(다시 찍기 · 다음 단추) 「이 사진으로 할까요?」(2026-12-22 사용자 지시) — `fgSay('photo-ok')`, 찰칵 0.45초 뒤. COLOR! 는 KioskClassic, 나머지는 각 화면의 사진 확인 단계에 같은 한 줄.
- 촬영 화면에 카메라가 처음 드러나면 「정면을 바라보면 자동으로 찍혀요.」(2026-12-22 사용자 지시) — 기기 설정 「자동 촬영」이 켜져 있을 때만 · 한 손님에게 한 번 · 하던 말이 끝난 뒤(`fgSay('auto-shot', { once, after })`, FgAutoShot — 6종 공통 자리).
- 「이 사진으로 할까요?」는 사진을 확인하는 단계가 있는 COLOR! · FORTUNE! · NEWS! · DREAM! 만(NEXT! 는 찍으면 바로 분석, CHEESE! 는 온유가 「네 컷 다 찍었어요…」).
- TTS 가 잘못 읽는 줄은 읽는 글만 따로(tools/voice.mjs SAY — 2046 → 이천사십육 등). 받아쓰기로 모든 줄 확인(12/22). FORTUNE! sky 는 「별자리」가 계속 「열자리」로 들려 화면 글도 「반짝이는 별자리를…」로.
- 효과음(파일 없음, Web Audio): 단추 「뽁」(화면 안 모든 단추) · 셋둘하나 「똑」 · 찰칵 · 결과 장면 도착 종소리.
- 끄기: 주소 `&sound=0`(목소리 · 효과음) · `&bgm=0`(음악). 소리 크기는 별내 앱의 기기 설정이 모두에 곱한다.
- 시작 화면(로비) 음악(2026-12-23 사용자 지시): `public/assets/funground-video/lobby/bgm.m4a`(밝은 라이트 팝, 76.8초 반복 · 원본 sound/bgm/lobby.mp3). 시작 화면에서 늘 돌고, 체험을 열면 1.5초에 걸쳐 꺼진 뒤 그 체험 음악이 이어받는다. 관리자 창 「이 기기 설정 → 시작 화면 음악」 · 원격 관리 「촬영 · 인쇄 자동」 칸에서 켜고 끈다(`lobbyBgm`, 기본 켬, `src/lib/funground/device-settings-core.ts`). 보통 브라우저(데모)는 화면을 한 번 눌러야 소리가 난다(자동재생 막힘) — 별내 앱은 켜자마자.
- 음악 · 목소리 크기(2026-12-23 사용자 지시 「시스템 설정에서 배경음악 · 목소리 음량」): 관리자 창 「이 기기 설정 → 배경음악 크기(끔 · 25~200%) · 목소리 크기(끔 · 25~100%)」, 원격 관리 같은 칸에도. `bgmLevel` · `voiceLevel`(기본 1). 음악은 `useFgBgmLevel` → `setStageBgmLevel`(시작 화면 · FgVideo · CHEESE ProgramApp 각자), 목소리는 fg-sound playVoice 의 volume(끔이면 틀지 않음). 기기 「소리 크기」가 그 위에 또 곱한다. 목소리 크기를 고르면 서하 「이 사진으로 할까요?」로 한마디 들려준다.
- CHEESE! 온유 같은 말 횟수(2026-12-23 사용자 「사진 진짜 잘 나왔어요가 너무 반복 — 최대 한두 번」): 자막이 다시 뜰 때마다 읽던 것을 한 손님에게 done · frame 은 한 번씩, 나머지는 두 번까지(CheeseFlow ONYU_TIMES · useFgVoice again 에 수). 자막 글은 그대로.

## 별내 전용 앱 (2026-12-18, 사용자 지시 「관리자 기능은 그대로, 별내 프로그램만 · cmd 하나로 설치 · 원격 업데이트」)
- 윈도우 앱은 포토부스 · 키오스크와 **같은 앱 코드 · 같은 자동 업데이트**(tools/booth-app, latest.json 서명). 다른 것은 설치 위치 `C:\ACSCENT-Funground` · 실행 파일 `ACSCENT-Funground.exe` · config `appUrl` = `https://www.acscent.co.kr/booth-demo/funground/start?plan=a&demo=1&device=1` · 캐논 연결 켬뿐.
- 설치 파일 `ACSCENT-Funground-Setup.cmd` 하나(캐논 EDSDK · koffi · DNP DS-RX1/DS620 드라이버 내장 → public 에 올리지 않고 USB 로). 앱 코드는 설치할 때 사이트에서 받아 서명 확인. 만드는 도구 `tools/booth-app/build-funground-setup.mjs` · `funground-setup-template.ps1` 은 마스터 설치 도구(build-master.mjs 와 같은 재료)와 함께 아직 저장소 밖(로컬).
- 화면은 main 배포 때마다, 앱 코드는 `publish.mjs` 로 새 버전을 올릴 때마다 기기가 스스로 바꾼다(켤 때 · 손님 없을 때 · 관리자 「최신 버전으로 업데이트」).
- 관리자 창(`start/FgDeviceAdmin.tsx`) — 시작 화면이 앱 안(`getBoothShell`)이거나 주소에 `device=1` 일 때만. 오른쪽 아래 1.5초 → 포토부스와 같은 비밀번호 · 창 틀 · 끊김 처리.
  홈: **프로그램 켜고 끄기**(6종, 이 기기 localStorage `fg-device-hidden-programs`, 적어도 하나) · 운영 안내 화면(포토부스 것) · 이 기기 설정(이름 · 소리 · 화면 크기 · 기기 점검(`/booth/diag?back=`) · 업데이트 · 다시 불러오기 — 카메라 고르기 · 멈춤 · 대기화면 시간은 별내 프로그램이 따로 정해 뺌) · 샘플 인쇄 · 앱 종료. 포토부스의 프로그램 바꾸기 · 묶음 · 통계는 /booth 운영 모드용이라 없다.
  관리자 창을 열면 띄운 프로그램은 닫는다. 소리 크기는 iframe 프로그램에도 걸린다(`src/lib/funground/device-frame-audio.ts`, FgVideo 가 불러옴).
- 12/18 사용자 지시 「데모 워터마크 없애고 상한 풀어」 → 시작 주소가 `demo=clean&k=dv-funground-byeollae.<서명>`(설치 기기 키, `src/lib/demo-clean-server.ts` issueDeviceKey · 기간 없음). 워터마크가 빠지고, 그 화면에서 온 AI 요청은 키오스크 하루 상한의 매장 몫(그림 400 · 분석 2000)으로, DREAM! 은 부스 데모 상한(1분 3장 · 하루 40장)을 안 센다. 비용은 펀그라운드 키 월 한도로만 묶인다. 키는 저장소에 두지 않고 설치 파일을 만들 때 `release/.funground-device-key` 에서 읽는다. 무르려면 Vercel `DEVICE_KEY_VERSION` 을 바꾸고 설치 파일을 다시 만든다.
- `config.appUrl` 의 `demo=…` 이 바뀌면 설치 파일을 다시 돌려야 한다(설치 파일은 다시 돌리면 시작 주소를 늘 새로 쓴다).
- 12/18 사용자 지시 「화면 정면 바라보면 자동으로 찍히게」 → 6종 촬영 화면 공통 `src/components/funground/FgAutoShot.tsx`(useFgAutoShot · FgAutoHint). 기기 안 MediaPipe 얼굴 모델로 가장 큰 얼굴이 가운데쯤 · 정면(고개 15° · 숙임 18° · 기울임 15° 안)이면 초록 「좋아요! 그대로 있으면 찍혀요」, 1초 이어지면 촬영하기를 누른 것과 같이 센다(CHEESE! 는 네 컷 시작). 카메라 칸이 실제로 보인 뒤 4.2초부터(12/23 1.2초 → 4.2초, 사용자 「시작이 너무 빠르다」) — 길잡이 영상이 옮기는 중(`html[data-fgv-moving]`)이거나 길잡이 창이 카메라 칸을 30% 넘게 덮으면(NEXT! 은 작은 창으로 줄어야 카메라가 보인다) 세지 않는다. 촬영하기 단추는 그대로. 가짜 카메라(얼굴 사진)로 6종 모두 카메라가 보인 뒤에만 세기 시작 · 얼굴 없으면 안 찍힘 확인(실기 카메라 미확인).
- 12/18 「QR 생성에 실패하기도 했다」 → 원인: `/api/kiosk/share` 가 올린 뒤 24시간 지난 결과 정리(폴더마다 목록 · 지우기를 차례로, 하나에 약 1초 · 최대 40개)를 끝내고 답해, 손님이 뜸한 뒤 첫 QR 은 30~40초 걸려 화면의 기다림 상한 40초(`kx-share.ts`)에 걸렸다(실측 42 · 43 · 40 · 21초 → 정리 뒤 4초, 서버 기록은 모두 200). 정리를 답 뒤(`after`)로 · 목록은 한꺼번에 · 지우기는 한 번에.

## 문구 원칙
외모 평가 · 점수 · 순위 없음. 퍼스널 컬러는 「어울리는 색」만. 사주 · 미래 직업은 「재미로 보는 풀이」를 화면에 늘 보인다. 연애 · 재물 같은 말은 빼거나 순화.

## 그림
랜딩 카드 그림 `public/assets/booth-demo/funground/<key>.webp` — 모두 16:9 960×540(전용 화면은 1920×1080, 부스는 1280×720, 진단은 노트북판을 찍어 줄임, 워터마크를 걷고). 기존 부스 프로그램은 기존 데모 그림을 복사했다. 머리말 그림 `start-a.webp` · `start-b.webp` 은 시작 화면. 영업용 랜딩(`/booth-demo` 「상설 체험기 · 펀그라운드 별내」)용으로 `theme.webp` · `later.webp` · `../program-quest.webp` · `../program-mvp.webp` 도 찍었다(2026-11-18). 랜딩의 기기 그림(`.fl-device`)은 벽 매입 가로 화면.

## 설치 전에 남은 일
- DSLR 브리지(데모는 웹캠), 4×6 포토 프린터 · 영수증 프린터 연결, 실제 펀그라운드 색 · 로고.
- 운영 펀그라운드 키(Vercel `OPENROUTER_FUNGROUND_API_KEY`), 아이 얼굴 유사도 재시험(메모 seedream-booth-test-2026-11 — 지금 시험은 가상 성인 사진).
- B안 퍼스널 컬러의 어두운 피부 판정(위 '알려진 문제'), 실제 아이 얼굴로 컬러 · LATER!(A 나이 들기 · B 합성) 시험.
- `scripts/verify-photobooth-programs.mjs` 는 이번 일 전부터 옛 14종 목록을 기대해 2건 실패한다(DRAW! · 주거복지 · ANSAN 추가분) — 고쳐야 한다.
