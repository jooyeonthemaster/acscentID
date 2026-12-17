# 샘플 인쇄 (2026-12-17)

고객에게 보낼 결과물 샘플을 맥(클로드 코드)에서 만들어 올리면, 포토부스 · 키오스크 **관리자 창 → 샘플 인쇄**에서 바로 뽑는다. 파일을 기기에 옮기거나 인쇄용 cmd 를 만들지 않는다.

## 올리기 (맥)

```bash
node scripts/print-samples.mjs add "충주 연수원" --card 카드1.jpg 카드2.jpg --receipt 영수증1.png
node scripts/print-samples.mjs list
node scripts/print-samples.mjs rm "충주 연수원"
```

- `--card` 4×6 비율 그림(1200×1800 권장, 가로도 됨) → 포토부스. `--receipt` 폭 512 그림 → 키오스크.
- 제목은 파일 이름(밑줄은 빈칸). **같은 이름으로 다시 올리면 예전 것을 대신한다.**
- `.env.local` 의 Supabase 서비스 키를 쓴다. 올린 즉시 운영 기기에 보인다(배포 필요 없음).

## 뽑기 (기기)

- 포토부스: 오른쪽 아래 길게 → 비밀번호 → 샘플 인쇄. 키오스크: 오른쪽 위 모서리 → 비밀번호 → 샘플 인쇄.
- 장수(1~3장씩)를 고르고 「모두 인쇄」나 「이것만 인쇄」. 화면을 열어 두면 10초마다 목록을 다시 받아 새 샘플이 저절로 나타난다.
- 손님 인쇄와 같은 길(`boothShell.print` · `kiosk.printReceipt`)이라 **앱은 다시 설치하지 않아도 된다**. 통계와 손님 번호는 쓰지 않는다(영수증 번호 0000).
- 포토부스에는 4×6 만, 키오스크에는 영수증만 보인다. 프린터 없는 안드로이드 키오스크 앱에는 칸이 없다.

## 코드

- 저장: 비공개 버킷 `print-samples/{s-시각}/` — 그림 · 작은 그림 · `manifest.json`(마지막에 올린다). 기기에는 최근 20묶음.
- `scripts/print-samples.mjs`(올리기) · `src/lib/print-samples/`(목록) · `src/app/api/screen-backgrounds/samples`(PIN 10분 세션만, 1시간짜리 주소) · `src/components/screen/SamplePrint.tsx`(화면).
- 시험: `npm run test:print-samples`
