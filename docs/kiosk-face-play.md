# 얼굴 놀이 다섯 — studio-face-play (2027-01-01 데모)

그림 속 얼굴 자리에 손님의 살아 있는 얼굴을 끼우고 노는 게임 다섯. 손님이 쓰는 동안 AI를 부르지 않는다(표정 · 고개를 기기 안에서 재고 규칙으로 판정). 사진은 기기 밖으로 나가지 않고, QR을 만들 때만 결과지 그림이 올라간다(24시간).

주소: `/kiosk?mode=studio-face-play&demo=1&game=act` — `game=` act · duo · yeom · smile · lie. 데모에서는 숫자 키 1~5로, 기기에서는 관리자 창 「놀이」에서 고른다(그 기기에 저장 — `fp-game.ts`, 처음 값은 발연기).

| 놀이 | 하는 일 | 재는 것 | 결과지 |
|---|---|---|---|
| act 발연기 | 여섯 장면 중 셋, 3초씩 연기 | 평소 얼굴과 달라진 표정 | 출연 계약서 |
| duo 둘이 얼마 | 같이 웃기 · 마주 보기 · 눈싸움 | 두 사람의 때 차이 · 이목구비 비율 | 화투 족보 + 반으로 찢는 두 줄 |
| yeom 염라 | 끄덕이거나 저어 대답 다섯 번(단추도 됨) | 고개 움직임 · 대답까지 걸린 시간 | 업보 명세서 + 면죄부 |
| smile 웃으면 짐 | 5초마다 바뀌는 내 얼굴을 보며 40초 | 입꼬리 | 경기 기록지 + 무너지기까지 두 컷 |
| lie 취조실 | 사건마다 질문 여덟 중 넷에 소리 내어 대답 | 말할 때의 평소 얼굴보다 눈 · 시선 · 입 · 고개가 더 움직인 정도, 네 질문끼리 견줌 | 머그샷 붙은 진술 조서 |

취조실은 거짓말을 알아내는 기계가 아니다. 화면과 종이에 「놀이예요. 진짜 거짓말 탐지가 아니에요」를 꼭 남긴다.

## 파일
- 규칙 · 대사 `src/lib/kiosk/expansion/face-play/` (대사를 고치면 목소리를 다시 녹음)
- 화면 `src/app/kiosk/experience/expansion/face-play/` — `Play*.tsx` 놀이, `fp-stage.ts` 무대(셰이더 다섯 그림체), `fp-faces.ts` 얼굴 따라가기, `fp-nod.ts` 고갯짓, `fp-glare.ts` 안경 반사 걷어 내기, `fp-warp.ts` 얼굴 바꾸기, `fp-strip.ts` 결과지, `fp-sound.ts` 소리, `fp-kit.tsx` 공통 틀
- 그림 · 음악 · 목소리 `public/assets/kiosk-expansion/face-play/`. 그림의 얼굴 구멍 자리는 `fp-art.ts`
- 만든 도구 · 원본(저장소 밖) `design-review/face-play/` — `tools/walk.cjs` 가 가상 얼굴로 처음부터 끝까지 걷는다

시험(롯데 동결이 끝나면 package.json 에 `test:kiosk-face-play` 로 넣는다):

```
npx esbuild src/lib/kiosk/expansion/__tests__/face-play.test.ts --bundle --platform=node --format=cjs --outfile=.test-build/kiosk-face-play/face-play.test.cjs --log-level=warning && node --test .test-build/kiosk-face-play/face-play.test.cjs
```

아직 안 된 것: 실제 사람 얼굴 · 실제 기기 · 영수증 프린터 확인, 결제 연결.

## 손님 얼굴 그리기 (2027-01-02 고침)

실제 얼굴(노트북 · 안경 · 모니터 빛)에서 가면처럼 보이던 것을 고쳤다. `fp-faces.ts` `skinOf` · `fp-stage.ts` `even` · `look`

- 살 열네 자리에서 살색과 옆빛의 기울기를 재고(앞머리 · 안경 반사는 저절로 빠진다) 먼저 고르게 편 뒤 그림체를 입힌다
- 살색보다 밝은 곳은 눌러서 안경 반사 · 번들거림이 하얗게 날아가지 않는다
- 취조실 전등은 매끈한 머리 모양(`DOME`)에 비춘다. 얼굴 굴곡에 그대로 비추면 눈썹 · 코 밑 · 입가에 검은 띠가 생긴다
- 얼굴이 짧게 잡히면(낮은 카메라) 가로 · 세로를 따로 맞춘다(차이 `STRETCH` 까지)
- 시험은 `design-review/face-play/tools/hard.cjs` — 안경 반사 · 옆빛 · 뿔테 · 번들거림 가상 얼굴 넷

## 1차 점검 반영 (2027-01-02)

- 염라: 고개는 두 번 꺾여야 대답이다. 한 번 숙이거나 옆을 보는 것은 세지 않는다. 6초 동안 답이 없으면 「단추를 눌러라」, 무응답을 「아니다」로 치지 않는다
- 취조실: 「오늘 먹은 것을 말해 보세요」로 말하는 얼굴을 먼저 잰다. 판결은 절대 값이 아니라 네 질문끼리 견준다. 「숨긴다」고 단정하는 글은 쓰지 않는다
- 웃으면 짐: 얼굴을 0.5초 넘게 가리면 체력이 깎인다. 평소 웃음은 0.7까지 인정한다(`SMILE_CALM`)
- 공통: 놀이 중 「그만하기」(두 번 눌러야 나감). 얼굴 인식이 늦게 켜지면 손님 탓을 하지 않고 「준비하고 있어요」로 기다린다
- 손님 앞머리는 이마 · 미간에서 살색으로 덮는다(`even`). 볼 · 눈 밑 잔선은 반만 긋는다(`soft`)
- 그림 `act-*.webp` 의 구멍 둘레 흐림은 `design-review/face-play/tools/feather.py` 로 한 번만 한다(두 번 하면 겹친다). 새 그림은 `prep.py 이름…` → `feather.py 이름…` — 이름을 주면 그것만 만든다
- 확인 도구: `walk.cjs`(CASE=hide · mute · flat · alone), `nod.cjs`, `fit.cjs`(얼굴 × 그림), `ui.cjs`(창 크기 · 그만하기 · 늦은 시작)

## 장면 여섯 · 화투 두 벌 (2027-01-02)

- 발연기 장면은 여섯(결혼식 · 월급날 · 로또 · 떡볶이 · 푸딩 · 막차), 한 판에 셋. `actDeal` 이 앞 판에 나온 장면을 뒤로 미뤄 이어서 하면 새 셋이 나온다
- 노려보기(`knit`)와 울상(`droop`)은 표정 값 엔진이 거의 못 읽어(0.02 · 0.14) 눈썹 안쪽~눈 안쪽 거리와 입꼬리 높이를 직접 잰다(`fp-faces.ts` `shapeOf`). 평소 얼굴과의 차이만 쓴다. 표정을 더 넣을 때는 `tools/raw.cjs` 로 먼저 재 본다
- 화투는 해와 달(`duo-c` · `duo-d`, 성별 없음)이 기본이고, 첫 화면 「그림 바꾸기」로 선비와 아씨(`duo-a` · `duo-b`)로 바꾼다. 처음으로 돌아가면 다시 해와 달
