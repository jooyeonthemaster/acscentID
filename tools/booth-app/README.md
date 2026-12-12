# AC'SCENT 포토부스 앱 (윈도우)

부스 웹(`https://www.acscent.co.kr/booth`)을 전체 화면으로 띄우는 Electron 앱. 캐논 DSLR(EDSDK · `tools/booth-camera-bridge/bridge.cjs`)과
사진 프린터(`app/print-photo.ps1`)를 웹에 이어 준다. 설치 위치 `C:\ACSCENT-WOW-Booth`, 로그 `C:\ACSCENT-WOW-Booth\booth.log`.

## 처음 설치 (PC 마다 한 번)

```bash
node tools/booth-app/build-installer.mjs   # → tools/booth-app/release/ACSCENT-Photobooth-Setup.cmd (publish.mjs 도 만들어 준다)
```

이 파일 하나를 PC 로 옮겨 더블클릭(“PC 보호” 창이면 추가 정보 → 실행). 인터넷 · 개발 서버가 없어도 앱 코드가 깔린다.

- 런타임: PC 에 NEANDER LAB Photobooth 가 있으면 그 Electron · 캐논 EDSDK · koffi 를 복사. 없으면 Electron 35 를 받고(약 110MB),
  EDSDK 는 바탕화면 바로가기의 프로그램 폴더 · 설치 폴더 · `C:\` 아래에서 찾는다(64비트만). koffi 는 설치 파일 안에 있다.
  EDSDK 를 못 찾으면 웹캠으로 찍는다.
- 다시 실행해도 된다 — 프린터 · 용지 · 화면 배율 · 전체 화면 설정은 그대로, 시작 주소는 운영 부스로.
- 끄기: 관리자 창의 「앱 종료」 또는 Ctrl+Shift+F12.

## 윈도우 키오스크로 깔기 (/kiosk · 프린터 없음 · 결과는 휴대폰 QR)

같은 앱을 키오스크 화면용으로 깐다. 설치 파일에 앱 코드가 없고 기기가 웹에서 받으므로, 한 번 만든 파일을 계속 쓴다.

- 키오스크에서 `https://www.acscent.co.kr/booth-app/ACSCENT-Kiosk-Setup.cmd` 를 받거나(USB 로 옮겨도 된다) 더블클릭.
- 하는 일: Electron(GitHub) · 앱 코드(`/booth-app/latest.json`, 서명 확인)를 받아 `C:\ACSCENT-Kiosk` 에 깔고,
  config 는 `appUrl …/kiosk` · `zoomFactor "fit"`(설계 560×996 이 화면에 다 들어가게) · `cameraBridge false`.
  바탕화면 · 시작프로그램 바로가기, 절전 · 화면 꺼짐 끄기, 끝나면 앱을 켠다. 다시 돌려도 기기 설정은 그대로.
- 앱은 키오스크 주소에서만 `window.kiosk` 를 건다(preload.js): 매장 기기로 보여 DEMO 워터마크가 없고, 발권 번호는 그날 0001 부터(`ticket.json`).
- 키오스크 내장 영수증 프린터는 보통 윈도우 프린터가 아니라 COM 포트에 바로 붙어 있다(예전 JIMFF 셸: RX831 · COM1 · 115200 · XON/XOFF).
  윈도우 프린터가 없으면 앱이 COM 포트마다 상태 요청(DLE EOT, 3바이트)을 보내 대답하는 포트 · 속도를 찾고(`serial-probe.ps1`, 결과는 `receipt-serial.json`),
  영수증을 ESC * 24점 줄무늬로 보낸다(빈 줄은 종이만 밀기 · 줄 안의 빈칸은 ESC $ 로 건너뛰기 · DLE 실시간 명령 지우기 · 8KB/s). config `receiptPort`('COM1' 고정 · 'none') · `receiptBaud` · `receiptFlow` · `receiptThrottle` · `receiptFeedEnd` · `receiptSkipBlank`.
  시리얼은 115200bps 에서도 초당 11KB 남짓이라 **보내는 양 ÷ 속도가 곧 인쇄 시간**이다(그림 영수증 512×1600 ≈ 58KB ≈ 7~8초). booth.log 「영수증 인쇄 … KB/s」 로 본다.
  더 느리면 「시리얼 영수증 프린터 대답 COMx 9600」 처럼 속도가 낮게 잡힌 것(12배 느림) — 프린터 설정을 115200 으로 바꾸거나 `receiptBaud`.
  글자가 옆으로 밀려 나오면 `receiptSkipBlank: false`, 그림이 중간에 끊기면 `receiptThrottle` 을 낮춘다(예전 셸 6).
- 영수증(감열) 프린터: 앱이 켤 때 윈도우 프린터 중 POS · 감열 기종 이름(HMK · SRP · TM- · XP- · 80mm …)을 찾아, 있으면 결과 화면에서 영수증을 바로 뽑는다
  (영수증 PNG → ESC/POS 래스터 → `raw-print.ps1` 로 RAW 전송 · 부분 절단). 없으면 결과는 휴대폰 QR. 설치 파일이 찾은 프린터로 시험 인쇄를 한 장 뽑는다.
  config `receiptPrinter`(''=자동 · 'none'=끔 · 이름) · `receiptDots`(0=자동 576, 이름에 58 이면 384) · `receiptThreshold`(170, 올리면 진하게). 로그는 booth.log 「영수증 인쇄」.
- 웹캠: 키오스크 웹은 DSLR 을 찾지 않고 브라우저 웹캠(getUserMedia)만 쓴다. 앱이 켤 때 한 번 열어 보고 booth.log 「웹캠 점검」에 장치 · 결과를 남긴다.
  윈도우 카메라 권한(이 사용자 · 데스크톱 앱)이 꺼져 있으면 켜고, 기본 방식(Media Foundation)으로 안 열리면 `cameraBackend: "directshow"` 로 바꿔 한 번 다시 켠다.
- config 로 기기마다: `defaultMode`(이 기기 기본 체험 모드) · `adminPin`(인터넷 없을 때 관리자 PIN 확인) · `zoomFactor`(숫자로 고정).
- 설치 파일은 `node tools/booth-app/build-kiosk-setup.mjs`(publish.mjs 가 같이 돌린다). 키오스크 모드가 든 앱은 1.1.3, 영수증 인쇄는 1.1.4 부터.

## 자동 업데이트 (그 뒤로는 PC 에 손대지 않는다)

- **켤 때마다**: 화면(웹) 캐시를 비워 최신 배포로 열고, 앱 새 버전이 있으면 받아서 깔고 다시 켠다(인터넷이 없으면 8초 안에 넘어간다).
- **켜져 있는 동안**: 30분마다 앱 새 버전, 10분마다 웹 새 배포(Vercel `dpl_…`)를 보고, 5분 동안 입력이 없을 때 적용한다.
- 웹 화면(`src/`)만 고친 거라면 main 에 올리기만 하면 된다. 앱(`app/` · `bridge.cjs`)을 고쳤으면:

```bash
node tools/booth-app/publish.mjs           # 버전 올림(1.1.0 → 1.1.1) → public/booth-app/(latest.json · app-<버전>.json) + 설치 파일
git add tools/booth-app tools/booth-camera-bridge public/booth-app && git commit && git push   # main → Vercel
```

- 바꾸는 것은 앱 코드(`resources\app`)뿐 — Electron 런타임 · EDSDK 는 그대로. 바꾸기 전 파일은 `resources\app.prev` 에 남는다.
- `latest.json` 은 **서명**(ed25519)된 것만 받는다. 서명 키는 저장소 밖 `~/.config/acscent/booth-app-update-ed25519.pem`
  (**백업할 것** — 잃으면 PC 마다 설치 파일을 다시 돌려야 한다). 공개 키는 `app/updater.js` 에 있다.
- 새 코드가 문법 검사를 통과하지 못하면 깔지 않고 지금 버전으로 계속한다.
- 현장에서 끄려면 `config.json` 에 `"autoUpdate": false`.

## 인쇄

- DNP(DS-RX1, 용지 `PR (4x6)`)는 300dpi · 용지 이름으로.
- 그 밖(Epson 등 잉크젯)은 이 인쇄 한 건만 품질 높음 · 사진 용지(드라이버 기본값이 보통 · 자동일 때만) · 무테를 PrintTicket 으로 켠다.
  안 먹으면 드라이버 「인쇄 기본 설정」에서 용지 종류(광택 인화지) · 품질 높음 · 무테 · 색 보정(PhotoEnhance) 끔으로 둔다.
- 인쇄가 6초를 넘으면 화면은 먼저 넘기고 인쇄는 뒤에서 계속한다. 시작 · 완료 · 걸린 시간 · 켠 설정이 booth.log 에 남는다.
