# AC'SCENT 포토부스 앱 (윈도우)

부스 웹(`https://www.acscent.co.kr/booth`)을 전체 화면으로 띄우는 Electron 앱. 캐논 DSLR(EDSDK · `tools/booth-camera-bridge/bridge.cjs`)과
사진 프린터(`app/print-photo.ps1`)를 웹에 이어 준다. 설치 위치 `C:\ACSCENT-WOW-Booth`, 로그 `C:\ACSCENT-WOW-Booth\booth.log`.

## 처음 설치 (PC 마다 한 번)

```bash
node tools/booth-app/build-installer.mjs   # → tools/booth-app/release/ACSCENT-Photobooth-Setup.cmd (publish.mjs 도 만들어 준다)
```

PC 에서 `https://www.acscent.co.kr/booth-app/ACSCENT-Photobooth-Setup.cmd` 를 받거나 USB 로 옮겨 더블클릭(“PC 보호” 창이면 추가 정보 → 실행).
앱 코드는 파일 안에 들어 있다.

- 시작 프로그램(1.2.4): 설치할 때 번호로 고른다 — 1 SBS 로봇 쇼 · 2~7 주거복지 6종 · Enter 는 고르지 않음. config.json `startMode` · `startStamp` 에 적히고,
  웹(`src/lib/booth/device-mode.ts`)이 고른 때마다 **한 번만** 이 부스의 프로그램으로 바꾼다. 그 뒤에는 관리자 창 「프로그램 바꾸기」가 먼저다.
  프로그램 자체는 웹에 있어 앱을 새로 깔지 않아도 늘어난다(관리자 창의 「주거복지」 · 「SBS 로봇 쇼」 탭).

- 런타임: PC 에 NEANDER LAB Photobooth 가 있으면 그 Electron · 캐논 EDSDK · koffi 를 복사. 없으면 Electron 35 를 받고(약 110MB),
  EDSDK 는 바탕화면 바로가기의 프로그램 폴더 · 설치 폴더 · `C:\` 아래에서 찾는다(64비트만). koffi 는 설치 파일 안에 있다.
  EDSDK 를 못 찾으면 웹캠으로 찍는다.
- 웹캠 부스(로지텍 C920 등, 2026-12-24): 캐논 없이 USB 웹캠만 꽂아도 된다. EDSDK 가 깔려 있어 브리지는 떠 있는데 카메라가 없으면 촬영 화면이 한 번(약 2.5초)
  기다린 뒤 웹캠으로 찍는다(`src/lib/photobooth/dslr-bridge.ts` `preferWebcamOverDslr`). 웹캠이 여럿이면 관리자 창 「이 기기 설정」 → 카메라에서 고른다. 캐논을 다시 꽂으면 다음 촬영부터 캐논이 먼저.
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
  **속도 바꾸는 법은 기판마다 다르다 — 라벨이 같은 RX831 이라도 안의 기판 이름부터 본다.**
  · 새로 산 OKPOS K1 (2026-12-13): 라벨 · 겉모양은 RX831, 기판은 `SLK-R10C` · 딥스위치 없음 · 누름 버튼 SW1 · SW2. 9600 으로 나와 있었다. SLK 는 세우테크 계열 이름이고 이 모델 설명서는 못 찾았다. 같은 계열은 FEED 를 누른 채 전원을 켜면 설정이 찍히고 버튼 횟수로 고르거나(모델마다 번호 다름), 윈도우용 Memory Saver(miniprinter.com)로 BaudRate 를 바꾼다. 이 기판에서 되는지는 미확인. 렉소드 공개 자료(rexod.net RX831 다운로드)에는 이 기판 설명 · 속도 설정 프로그램이 없다. 앱 1.1.8 부터는 USB 선만 꽂으면 된다(아래).
  · 기판이 RMC8300II 인 RX831-H120 일 때만: 딥스위치 1·2번 = 속도(ON·ON 115200 / OFF·ON 9600 / ON·OFF 19200 / OFF·OFF 38400), 3번 = 흐름 제어(OFF Xon/Xoff — 앱이 쓰는 방식 / ON DTR), 4번 = 블랙마크 센서(OFF). 출처: REXOD RX831-H120/80 Technical Manual V1.2 p.13.
  앱은 켤 때마다 속도를 다시 찾는다.
  글자가 옆으로 밀려 나오거나 앞줄이 겹쳐 찍히면 `receiptSkipBlank: false`, 그림이 중간에 끊기면 `receiptThrottle` 을 낮춘다(예전 셸 6).
- USB 로 바로 꽂힌 영수증 프린터(1.1.8): 윈도우 프린터 등록 · 제조사 드라이버 · 관리자 권한 없이 `usb-print.ps1` 이 USB 인쇄 장치(usbprint.sys)에 직접 쓴다. 켤 때와 4초 뒤에 찾고, 시리얼보다 먼저 쓴다.
  고르는 차례: 상태 요청(DLE EOT)에 대답 → 이름표(IEEE-1284)가 영수증 기종 → 하나뿐이고 윈도우의 USB 프린터가 따로 없음. 사진 · 사무용 프린터(ESC/P-R · PCL · PostScript …)는 뺀다.
  USB 는 16KB/s 로 고르게 보낸다(1.2.3, config `receiptUsbThrottle` · 0 = 조절 안 함). 제한 없이 부은 1.1.8 은 획이 뭉쳤고, 1.1.9 ~ 1.2.2 는 8KB/s 였다.
  **USB 는 빈칸 건너뛰기(ESC $)를 쓰지 않고 줄을 흰 자리까지 통째로(512점 중 511점, 마지막 점은 잉크가 있을 때만) 보낸다(1.2.3)** — 8KB/s 로 늦춘 1.2.2 에서도 표 · 좌우로 나뉜 줄에서만 앞줄이 겹쳐 찍혔다(SLK-R10C, 2026-12-14 실기). 속도가 아니라 건너뛴 자리에 남은 앞줄이 원인으로 보인다.
  인쇄할 때 선이 빠져 한 바이트도 못 보냈으면 다시 찾고, 없으면 시리얼로. 끄기 `receiptUsb: false`. booth.log 「USB 인쇄 장치」 · 「영수증 프린터 USB 직결」.
- 영수증(감열) 프린터: 앱이 켤 때 윈도우 프린터 중 POS · 감열 기종 이름(HMK · SRP · TM- · XP- · 80mm …)을 찾아, 있으면 결과 화면에서 영수증을 바로 뽑는다
  (영수증 PNG → ESC/POS 래스터 → `raw-print.ps1` 로 RAW 전송 · 부분 절단). 없으면 결과는 휴대폰 QR. 설치 파일이 찾은 프린터로 시험 인쇄를 한 장 뽑는다.
  config `receiptPrinter`(''=자동 · 'none'=끔 · 이름) · `receiptDots`(0=자동 576, 이름에 58 이면 384) · `receiptThreshold`(170, 올리면 진하게). 로그는 booth.log 「영수증 인쇄」.
- 웹캠: 키오스크 웹은 DSLR 을 찾지 않고 브라우저 웹캠(getUserMedia)만 쓴다. 앱이 켤 때 한 번 열어 보고 booth.log 「웹캠 점검」에 장치 · 결과를 남긴다.
  윈도우 카메라 권한(이 사용자 · 데스크톱 앱)이 꺼져 있으면 켜고, 기본 방식(Media Foundation)으로 안 열리면 `cameraBackend: "directshow"` 로 바꿔 한 번 다시 켠다.
- config 로 기기마다: `defaultMode`(이 기기 기본 체험 모드) · `adminPin`(인터넷 없을 때 확인할 관리자 PIN 을 직접 정할 때) · `zoomFactor`(숫자로 고정).
- 설치 파일은 `node tools/booth-app/build-kiosk-setup.mjs`(publish.mjs 가 같이 돌린다). 키오스크 모드가 든 앱은 1.1.3, 영수증 인쇄는 1.1.4 부터.

## 「포토부스 테스트」 — 중고 포토부스 점검 · 시험용 전용 앱 (2026-12-24)

`node tools/booth-app/build-test-setup.mjs` → `release/ACSCENT-Photobooth-Test-Setup.cmd`(약 5.5MB — 앱 코드 · 캐논 EDSDK · koffi 가 안에). USB 로 옮겨 더블클릭.
**캐논 EDSDK 가 들어 있어 이 cmd 는 public/ 에 올리지 않는다**(손으로만 전한다). 만들려면 `release/.edsdk-13.20.10` · `release/.koffi-2.16.4` 가 있어야 한다(build-master.mjs 와 같은 것).

- **받기(2026-12-25): 부스 PC 브라우저에서 `www.acscent.co.kr/boothtest` → 관리자 비밀번호 → cmd.** 설치 파일은 비공개 버킷 `booth-app-private`(캐논 EDSDK 가 들어 있어 public/ 금지) — `publish-test.mjs` 가 만들고 `upload-test-setup.mjs` 로 올린다. USB 로 들고 다니지 않아도 된다.
- **32비트 윈도우도 깔린다(2026-12-25)** — 중고 부스에 흔한 「32비트 운영 체제 · x64 프로세서」. Electron ia32 를 받고 캐논(EDSDK 64비트 전용)은 끈다 → 웹캠 · 사진 프린터만 시험. 점검 화면이 「64비트 윈도우를 새로 까세요」라고 알려 준다. 32비트 PowerShell 로 열려도 Sysnative 로 64비트 것을 쓴다.
- 신포니아 드라이버는 USB 없이도 — 점검 화면 「공식 다운로드 페이지」에서 받으면 「드라이버 설치」가 다운로드 · 바탕 화면 폴더에서 이름 + sha256 으로 찾는다.
- 보통 포토부스 앱과 따로 깔린다: `C:\ACSCENT-Photobooth-Test` · `ACSCENT-Photobooth-Test.exe` · 데이터 `%APPDATA%\acscent-photobooth-test`(config `appId`). 바탕화면 「포토부스 테스트」. 웹캠을 같이 쓰니 두 앱을 같이 켜지 않는다.
- 켜면 **기기 점검 상황판**(`app/diag.html`, config `startPage: 'diag'`)부터 — 카메라(캐논 브리지 · 웹캠 화질 · 초당 장면) · 사진 프린터(켜짐 · 기본 · 4x6 용지 · 밀린 인쇄 · 시험 인쇄) · 인터넷 · 화면/터치를 판정하고, 항목마다 「이렇게 고쳐요」와 고치는 단추(기본 프린터로 · 밀린 인쇄 지우기 · 스풀러 다시 켜기 · 카메라 권한 · 웹캠 여는 방식).
  기기 읽기는 `app/device-scan.ps1`(읽기만), 관리자 권한이 드는 일은 윈도우 허용 창 한 번. 「보고서 복사」 = 클립보드 + 앱 폴더 `점검-<시각>.txt`.
- **드라이버 받아 깔기**: 드라이버 없는 USB 프린터(장치 오류 코드 28 등)를 VID:PID(없으면 이름)로 `app/driver-catalog.json` 에서 찾아 **제조사 공식 주소**에서 받고 sha256 이 맞을 때만 깐다(우리 서버에 드라이버를 올리지 않는다). DNP · 시티즌 · 미쓰비시 · 코닥 · HiTi · 신포니아 등. 목록을 고치면 설치 파일을 다시 만든다.
- 점검 IPC(`diag:*`)는 앱 안 `diag.html` 에서 부를 때만 듣는다(부스 웹은 못 부름). 잠금 화면 아래 「기기 점검」 단추로 돌아간다.
- 「포토부스 열기」 → 운영 부스 `/booth`. 캐논 DSLR 이 있으면 캐논(브리지 켬), 없으면 웹캠. 프로그램은 관리자 창 「프로그램 바꾸기」로.
- **체험 잠금**(config `gatePinSha256`, 비밀번호는 설치 파일에 sha256 만 — 기본 110619, `--pin` 으로 바꿈): 켜면 숫자판 잠금 화면. 맞으면 체험 한 번 →
  화면 안 손길이 `gateIdleSec`(90초) 없거나, 인화한 뒤 `gateAfterPrintSec`(25초) 없으면 첫 화면을 새로 열고 다시 잠근다. 5번 틀리면 1분 막음. 잠금 · 상태는 `main.js` gate, 그림은 `preload.js`.
- **워터마크 TEST**(config `watermark`): 화면 전체(preload, 맨 위 · 손길 통과) · 인화물(`print-photo.ps1 -Watermark`) · 휴대폰으로 받는 사진(요청 머리 `X-Booth-Watermark` → 서버 `src/lib/photobooth/watermark-server.ts`, /api/photobooth/result · album) · MV 영상(`video.ts drawShellWatermark`).
  서버 · 영상 쪽은 웹 배포 뒤부터. AI 가 만든 그림을 화면에만 보여 주는 결과는 화면 워터마크가 덮는다.
- **자동 업데이트(2026-12-25~)**: 이 앱 전용 채널 `public/booth-app-test/latest.json`(보통 앱 채널 `public/booth-app` 과 따로, 같은 서명 키). 버전은 `test-version.json`(2.x). 앱을 고치면 `node tools/booth-app/publish-test.mjs` → main push(웹 배포) → 깔린 테스트 앱이 켤 때 · 30분마다(손길 없을 때) · 점검 화면 「업데이트 확인」으로 바뀐다. 2.0.0 전(1.2.9-test, `pinnedAppCode`)으로 깐 PC 는 설치 파일을 한 번 더 돌려야 채널을 탄다. 묶음엔 앱 코드만(캐논 EDSDK · 신포니아 드라이버 없음).
- 설치 때 사진 프린터: 신포니아를 먼저, 없으면 다른 사진 프린터를 기본 프린터 + 시험 인쇄(TEST). 드라이버가 없으면 기다리지 않고 점검 화면에 맡긴다.

## 인터넷이 끊겼을 때 (1.2.2~)

- 끊김 화면(`offline.html`)은 그대로 두고 뒤에서 5초마다 연결만 확인한다. 연결되면 저절로 손님 화면으로 넘어간다.
- 앱 종료: 손님 화면과 같은 **보이지 않는 자리** — 키오스크는 오른쪽 위를 누르기, 포토부스는 오른쪽 아래를 1.5초 길게 → 관리자 비밀번호 → 관리자 홈(웹 관리자 창과 같은 모양, 1.2.7~) → 앱 종료 · 다시 연결. 모양은 `src/components/device-admin` 을 옮겨 적은 것이라 한쪽을 바꾸면 같이 고친다.
- 비밀번호는 서버에만 있어, 인터넷이 될 때 관리자 창이 열리면 그 해시를 exe 옆 `admin-pin.json` 에 남겨 확인한다. 아직 한 번도 연 적이 없는 기기는 비밀번호 없이 종료 확인만 묻는다. 5번 틀리면 1분 막는다.
- 화면이 떠 있는 채로 끊긴 경우도 같다 — 관리자 창이 이 기기에서 비밀번호를 확인하고, 같은 홈에서 인터넷이 필요한 칸만 흐려진다.

## 자동 업데이트 (그 뒤로는 PC 에 손대지 않는다)

- **켤 때마다**: 화면(웹) 캐시를 비워 최신 배포로 열고, 앱 새 버전이 있으면 받아서 깔고 다시 켠다(인터넷이 없으면 8초 안에 넘어간다).
- **켜져 있는 동안**: 30분마다 앱 새 버전, 10분마다 웹 새 배포(Vercel `dpl_…`)를 보고, 5분 동안 입력이 없을 때 적용한다.
- **바로 하려면**(1.2.0 부터): 관리자 홈의 「최신 버전으로 업데이트」를 한 번 누른다(포토부스는 「앱 종료」 옆 · 「이 기기 설정」, 키오스크는 홈 맨 아래). 새 버전이 있으면 묻지 않고 바로 받는다.
  앱 새 버전이 있으면 설치하고 저절로 다시 켜지고, 없으면 화면만 새로 연다(`boothShell.update` · `booth:update`). `autoUpdate: false` 인 기기도 된다.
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
- 신포니아 CS2(CHC-S6145 — 신포니아가 CS2 라 부르는 기종. S2145 · S1245 · S2245 도 같은 승화형, 2026-12-24)도 DNP 처럼 승화형으로 본다(프린터 · 드라이버 이름 `Sinfonia · CHC-S · S2145 · CS2`) — 잉크젯 사진 품질 설정은 건너뛰고 가장 높은 해상도,
  용지는 4x6 크기 중 자르기 · 두 장(x2) · 6x8 이 아닌 것. 2인치 띠지(ANSAN)는 DNP 전용이라 신포니아에서는 자르지 않은 4x6 으로 나온다. 드라이버는 설치 파일에 없다 —
  신포니아 홈페이지(지원 → 다운로드, 이메일로 파일 요청)에서 S6145(CS2) 윈도우 드라이버를 깔고 기본 프린터로 둔다. 실기 미확인(booth.log 「인쇄 완료」 줄의 용지 이름 · `dyesub=True` 를 본다).
- 그 밖(Epson 등 잉크젯)은 이 인쇄 한 건만 품질 높음 · 사진 용지(드라이버 기본값이 보통 · 자동일 때만) · 무테를 PrintTicket 으로 켠다.
  안 먹으면 드라이버 「인쇄 기본 설정」에서 용지 종류(광택 인화지) · 품질 높음 · 무테 · 색 보정(PhotoEnhance) 끔으로 둔다.
- 인쇄가 6초를 넘으면 화면은 먼저 넘기고 인쇄는 뒤에서 계속한다. 시작 · 완료 · 걸린 시간 · 켠 설정이 booth.log 에 남는다.
