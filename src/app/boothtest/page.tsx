import { BoothTestDownload } from './BoothTestDownload'

// 「포토부스 테스트」 설치 파일 받는 곳(2026-12-25 사용자 「USB 말고 웹에서 내가 주소를 쳐서 cmd 를 받게」).
// 중고 부스 PC 브라우저에서 www.acscent.co.kr/boothtest → 관리자 비밀번호 → 설치 파일(cmd) 받기.
export const metadata = { title: '포토부스 테스트 설치', robots: { index: false, follow: false } }
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#14161a' }

export default function BoothTestPage() {
  return <BoothTestDownload />
}
