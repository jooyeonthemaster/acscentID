// 「포토부스 테스트」 설치 파일(cmd) 보관 — 비공개 버킷. 2026-12-25 사용자 「USB 말고 웹에서 주소를 쳐서 cmd 를 받게」.
// 설치 파일에 캐논 EDSDK 가 들어 있어 public/(누구나 받는 주소)에 두지 않는다 → 비공개 버킷 + 관리자 비밀번호를 넣어야 잠깐 쓰는 서명 주소.
// 올리기: node tools/booth-app/upload-test-setup.mjs (publish-test.mjs 가 끝에 부른다). 받기: /boothtest → /api/booth-app-test/setup
export const TEST_SETUP_BUCKET = 'booth-app-private'
export const TEST_SETUP_PATH = 'photobooth-test/ACSCENT-Photobooth-Test-Setup.cmd'
export const TEST_SETUP_META = 'photobooth-test/meta.json'
export const TEST_SETUP_FILENAME = 'ACSCENT-Photobooth-Test-Setup.cmd'
/** 관리자 비밀번호 110619 의 sha256 — 테스트 앱 체험 잠금과 같은 번호(tools/booth-app/build-test-setup.mjs) */
export const TEST_SETUP_PIN_SHA256 = '5bc4e538651d583048df324d70f2cab80a814e9a8df0f78bd6a943901f885f52'
