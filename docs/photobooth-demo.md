# 포토부스 영업용 데모 (/booth-demo)

2026-10-15. 키오스크 데모(`/kiosk-demo`, docs/kiosk-modes.md '영업용 데모')와 같은 방식의 포토부스 랜딩.

## 구성
- 랜딩 `src/app/booth-demo/`(page.tsx · booth-demo.css). 로케일 라우팅 밖(`middleware.ts`), `robots: noindex`.
- 목록·주소 규칙 `src/lib/booth/demo.ts`(`BOOTH_DEMOS`): AI 사진 프로그램(주거복지 3종 · DRAW! 캐리커처 포함, 행사 전용 제외) + 영상 프로그램 2종(docs/photobooth-programs.md) + AI 아이돌 4종(컨셉별). 랜딩 위 분류 탭으로 이동. 매장 포토부스 카드 4종(최애와 찍기 등)은 2026-10-15 랜딩에서 뺐다(`program=` 주소 규칙은 그대로 동작).
- **행사 · 고객 맞춤(2026-11-18 사용자 지시: 지금까지 만든 데모를 모두)**: 「행사 맞춤 프로그램」 — ANSAN LATER!(`ansan-2026`) · 연말 시상식 FACE!/SAJU!/PALM!(`camera=webcam`, 견본은 `booth-demo/nh/`), 「상설 체험기 · 펀그라운드 별내」 — 견적 데모의 부스 · 전용 화면 프로그램(`FUNGROUND_PROGRAMS`, A안 COLOR! · NEXT! 노트북판은 키오스크 랜딩으로 갈음) + 견적에서 뺀 QUEST! · MVP! · THEME! · LATER!(B안). 주소가 `/booth?mode=…` 가 아닌 카드는 `href`(`boothDemoCardHref`).
- **2026-12-08 사용자 지시 — 모두 싣기**: 주거복지 묶음에 행사 전용 셋(土亭秘訣 `housing-tojeong` · FAMILY! `housing-family` · HOME FIT! `housing-policy`, 주거복지 데모와 같은 견본 · `&camera=webcam`)을 더하고 MOVE IN! · 2046 견본을 주거복지 데모 것(`HOUSING_SHOT`)으로. 펀그라운드 묶음에 설치 기기 첫 화면(`funground-start`)과 노트북판 COLOR! · NEXT!(`/kiosk/pc/…?site=funground`)를 더하고, 길잡이 영상으로 도는 A안의 「영상판 준비 중」 카드는 뺐다.
- **사주 · 관상 · 손금은 AI 사진 묶음 맨 위(2026-12-08 사용자 지시)** — 시상식 SAJU! · FACE! · PALM!(기본판 · 영상판) 카드를 「행사 맞춤」에서 「AI 사진 프로그램」으로 옮겨 그 차례로 맨 위에(`eventDemo` 의 `nh-` → group photo, 랜딩 `READING_ORDER`). 행사 맞춤에는 ANSAN LATER! 만 남는다.
- **카드마다 마지막 작업 시각(KST)** — `updatedOn`(src/components/demo/catalog.ts, 키오스크 랜딩도). 값은 `src/lib/demo-stamps.json`(키 `booth:<카드 id>` · `kiosk:<카드 id>`)이고 `npm run demo:stamps`(scripts/demo-stamps.ts)가 git 기록에서 뽑는다: 그 카드만의 파일(견본 · 프로그램 그림 · 영상 폴더 · 스크립트 안 `CODE` 표)을 고친 커밋, 또는 제목에 그 프로그램 표(FACE! 등)가 든 커밋. 같은 표를 여러 카드가 쓰면 파일 → 제목의 행사 말(펀그라운드 · 주거 · 시상식 · 안산) → 그즈음 손대던 카드 차례로 가린다. 「영상판」이 든 제목은 영상판만, [DOCS] 는 세지 않는다. `prebuild` 에도 걸려 있어 빌드 때 기록이 있으면 새 커밋을 더한다(적힌 값보다 이르게 바꾸지 않는다). 새 프로그램의 코드 파일이 공용 파일 밖에 있으면 `CODE` 표에 더한다.
- **2026-12-30 사용자 지시 — 빠진 프로그램 모두 싣기**: 랜딩 목록은 `src/app/booth-demo/landing-demos.ts`(`LANDING_DEMOS` = 아래 새 카드 + `BOOTH_DEMOS`). 롯데시네마 행사 동결(`src/lib/booth/`, 12/31 ~ 1/10) 때문에 랜딩 폴더에 둔다. 더한 것: 로봇판 3종(`nh-*-robot`, 기본판 · 영상판 옆 세 번째), cine SALON(`lotte-cine-saju-palm` 기본판 · `&lab=video`), JIMFFLEX(무대 · 터치 `?screen=touch` · 안내데스크 `?app=jimff-desk`), 로봇 관상가(`robot-show`), 뷰티 셋 고르기(`pick-beauty`). 키오스크는 LUCKY! 산통판(`studio-fortune&skin=sangtong`, `KioskDemo.query`). POST! 우체통은 AI 횟수 제한 · 워터마크가 없어 사용자 지시로 싣지 않는다. 판 이름은 카드의 `version`. 견본은 운영 주소의 첫 화면(토정비결은 로봇 눈을 누른 다음 화면).
- **2026-12-30 다시 분류(사용자 지시: "난잡하다, 고쳐봐")**: `/booth-demo` 와 `/kiosk-demo` 는 이제 같은 한 벌(`src/components/demo/DemoCatalog.tsx`)이다. 위 항목들의 '분류 탭 · 묶음 · 카드 나란히' 설명은 그 전 화면 이야기다. 탭 둘 — 「프로그램」(대표 = 영상판이 완성된 12종, 그 아래 나머지를 여섯 분류로) · 「행사 사례」(`#cases`, 고객 · 행사마다 카드 하나). 같은 프로그램의 영상판 · 기본판 · 로봇판은 카드 하나 안의 단추로 모은다. 분류표는 `src/components/demo/catalog.ts` — 카드 원본(`LANDING_DEMOS` · `KIOSK_DEMOS`)에 새 카드를 더하면 여기에도 자리를 정해야 하고, 빠지거나 두 번 들면 빌드가 멈춘다. 「준비 중」 영상판 카드는 싣지 않는다. **2027-01-02 「개발중」 탭**(`#dev`, 분류표의 `DEV`): 아직 만드는 중인 프로그램(얼굴값은 디자인마다 한 장씩 다섯 · 얼굴 놀이 다섯)은 기존 목록과 섞지 않고 여기에만 싣는다. 업데이트 날짜는 대표 · 사례 · 개발중 카드에만, 카드에 든 판 가운데 가장 늦은 날. nh · housing 안내 페이지는 그대로다.
- 카드를 누르면 새 창으로 `/booth?mode=<운영 모드>&demo=1[&concept=…|&program=…]`.
- 그림 `public/assets/booth-demo/` — 부스 화면은 데모 주소를 1280×720 으로 찍어 960×540 webp(워터마크·개발 표시를 걷고), AI 아이돌은 예시 인화물(design-review/kwave-idol-examples-4). 화면이 바뀌면 다시 찍는다.
- 부스 그림(`.bd-booth`)은 그림 파일 없이 CSS 로 — 가로 모니터 위에 DSLR, 아래 받침대.

## 데모로 연 부스(`?demo=1`)
- 매장 기기 설정(운영 모드·이용권·화면 디자인)을 건드리지 않고 주소의 모드로 돈다. 화면 디자인은 매장과 같은 맥(BoothScreen), 디자인 설정이 바뀌어도 새로고침하지 않는다.
- 이용권 없이, 촬영 기록(매장 통계 `photobooth_shots`)을 남기지 않는다. STORE ADMIN 은 열리지 않는다(설정이 매장 기기에 바로 적용되므로).
- `concept` 는 첫 화면에서 미리 고르고, `program` 은 첫 화면을 건너뛰고 바로 연다(처음 한 번).
- NEANDER 워터마크(`BoothWatermark`, 키오스크와 같은 CSS) — 화면에만, 인화물·받는 사진에는 없다. 워터마크 없는 판은 관리자 비밀번호로 만든 기간 있는 서명 링크 `/booth-demo/clean?k=…`(여기서 연 화면은 `demo=clean&k=…`, 서명이 맞아야 빠진다 — 2026-11-11, docs/kiosk-modes.md '웹브라우저 워터마크'). 랜딩 바닥글 '관리자 · 워터마크 없는 링크'에서 만든다.

## 데모 표와 비용 상한 (`src/lib/booth/demo-server.ts`)
- `POST /api/photobooth/demo/ticket` → 데모 표(생성 표와 같은 서명, 주인 `demo`). 같은 사이트 요청만, 1분 10장.
- AI 아이돌 생성(`/api/photobooth/idol`)과 프로그램 생성(`/api/photobooth/program`)에서 데모 표는 합쳐서 **1분 3장 · 하루(KST) 40장**(장당 약 $0.14 → 하루 최대 약 7,800원). 하루 수는 비공개 버킷 `screen-background-settings/booth-demo/usage-YYYY-MM-DD.json` 에 적는다(인스턴스가 여러 개여도 맞게, 동시에 몰리면 한두 장 넘을 수 있음). 생성 전에 세므로 실패한 생성도 센다.
- 넘으면 "오늘 데모 횟수를 다 썼어요" → 찍은 사진으로 인화 디자인만.
- 폰으로 받기·인화물 QR(`/api/photobooth/result`)은 촬영 기록 대신 `demoTicket` 으로 올린다(1분 10장). 사진은 매장과 같이 7일 보관.
- 포카·직찍 합성은 폰 업로드 세션을 매장과 같이 만든다(15분).
