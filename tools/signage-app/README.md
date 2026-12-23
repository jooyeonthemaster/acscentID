# ACSCENT 사이니지 앱 (윈도우)

PC 한 대 + 모니터(사이니지) 두 대(A · B)에 사진 · 영상을 띄우고, 휴대폰 브라우저로 다룬다. 사이트 배포와 무관한 독립 앱.

- 같은 와이파이: `http://<PC 주소>:17890` + 번호(기본 2580). 이 PC 안(트레이 · Ctrl+Shift+F11)은 번호 없음.
- 다른 와이파이 · LTE: https://jimfflex.vercel.app/signage/ (acscent-signage.vercel.app 로 프록시, 1.2.2~) + 원격 코드 8자리(제어판 「설정」 탭). PC 는 Supabase 실시간 채널에 밖으로만 붙는다. 1.2.3~ 실시간은 숨은 크롬 창(`web/bridge.html`)이 붙고(윈도우 프록시 · 보안 인증서를 브라우저처럼), 20초 넘게 안 붙으면 **우회 연결**(HTTPS 만 — relay 쪽지함 `mb-put/mb-take` + 실시간 REST 방송 · 5초마다 `alive`)로 넘어간다. 연결 상태는 relay `diag` → 저장소 `signage-relay/diag/<방>.json` 에 남는다(현장에 못 갈 때 원인 보기).
- 관리자 창: 사이니지 화면 오른쪽 아래 모서리 2초 → 번호 → 그 모니터 위 제어판(「앱」 탭: 업데이트 · 다시 시작 · 끄기). 3분 손 안 대면 닫힘. 앱 끄기는 PC 안에서만.
- 업데이트: `/update/latest.json`(원격 페이지와 같은 Vercel 프로젝트). 포토부스 앱과 같은 ed25519 키로 서명 · `app: 'acscent-signage'`. 한국 시간 새벽 3~5시만 자동(PC 시간대와 상관없이 · 켤 때는 확인만, config.json `autoUpdate: false` 로 끔), 관리자 「최신 버전으로 업데이트」는 바로.

## 파일
- `app/main.js` — Electron: 모니터마다 전체 화면 창, 모니터 빠짐 · 꽂힘 자동 재배치, 트레이, 작은 그림 만들기
- `app/server.js` — 매장망 제어 서버 · 할 일 표(와이파이 · 원격 공용) · 상태 `userdata/state.json`
- `app/updater.js` — 서명 확인 · 묶음 받기 · resources/app 바꾸기(예전 것은 app.prev)
- `app/remote.js` — 원격 다리: 채널 `sg-<sha256('acscent-signage:'+코드)>`, 원격에서 올린 조각(45MB)을 받아 붙이고 지움 · 실시간(크롬 창 → 안 되면 Node) / 우회 연결 / 진단. `app/bridge-preload.js` · `web/bridge.html` · `web/sb.js`(stage-app 이 만듦, 맥 시험은 `node tools/signage-app/stage-app.mjs --sb`)
- `app/web/` — `control.html`(제어판, 원격 페이지도 같은 파일) · `player.html`(화면) · `thumb.html`(작은 그림)
- `remote-web/api/relay.js` — Vercel 함수: 저장소 버킷 `signage-relay` 서명 · 지우기(서비스 키는 Vercel 환경 변수에만)

## 만들기
- 새 버전 배포: `node tools/signage-app/publish.mjs [1.3.0|--keep] --deploy [--out <폴더>]` — 버전 올림 → `remote-web/update/` 묶음 · 서명 → 설치 파일 → 원격 페이지와 함께 운영 배포
- 설치 파일: `node tools/signage-app/build.mjs [--out <폴더>]` → `release/ACSCENT-Signage-Setup.cmd`
  (옆에 electron-v35.7.5-win32-x64.zip 을 두면 인터넷 없이 설치. 앱에는 Supabase 공개 키만 들어간다)
- 원격 페이지: `node tools/signage-app/build-remote.mjs --deploy` → Vercel 프로젝트 acscent-signage
- 맥 시험: `SIGNAGE_TEST=1 SIGNAGE_WINDOWED=1 SIGNAGE_DATA=<폴더> <Electron> tools/signage-app/app`
  — 작은 창 둘, `POST /api/dev/shot {target:'A'|'B'|'admin'|'control', js?}` 로 화면을 PNG 로. 업데이트 시험은 빌드한 앱 폴더 사본에 `SIGNAGE_ALLOW_UPDATE=1 SIGNAGE_UPDATE_URL=<로컬 latest.json>`. 원격 시험은 `SIGNAGE_SB_URL · SIGNAGE_SB_ANON · SIGNAGE_REMOTE_PAGE`(+ `SIGNAGE_RELAY` 로컬 relay), 행사장처럼 웹소켓 막기는 `SIGNAGE_TEST_BLOCK_WS=1`
