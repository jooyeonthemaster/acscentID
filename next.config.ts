import type { NextConfig } from "next";
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// 화면 버전 — 배포(빌드)할 때마다 바뀌는 숫자, 한국 시간 「월일.시분」(예: 1229.2336). 관리자 창 「앱 버전 1.2.10 · 화면 버전 1229.2336」(2026-12-29 사용자 「앱 업데이트 할 때마다 버전 숫자 바뀌게」)
const BUILD_STAMP = (() => {
  const k = new Date(Date.now() + 9 * 3600_000).toISOString()
  return `${k.slice(5, 7)}${k.slice(8, 10)}.${k.slice(11, 13)}${k.slice(14, 16)}`
})()

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_STAMP: BUILD_STAMP },
  poweredByHeader: false,
  devIndicators: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'ivcjjrzvmmtwkvxcajrg.supabase.co',
        pathname: '/storage/v1/object/public/**',
      },
    ],
  },
  async headers() {
    const common = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
    ];
    return [
      {
        // POST! 우체통 기기 화면(/booth/post) · 손님 결과 페이지(/booth/photo · /booth/video)만 빼고 전부
        source: '/((?!booth/(?:post|photo|video)(?:/|$)).*)',
        headers: [
          ...common,
          // 일부 PG사(특히 모바일 카드결제 경로)가 자사 결제 UI를 iframe으로
          // 동일 오리진에 렌더링하는 케이스가 있어 DENY→SAMEORIGIN으로 완화.
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        ],
      },
      {
        // POST! 우체통 — 3D 광장 데모(neander-booth-idea)의 우체통 화면 속에 iframe 으로 띄운다(카메라 · 마이크는 iframe allow 로 넘김)
        source: '/booth/post/:path*',
        headers: [
          ...common,
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self' https://neander-booth-idea.vercel.app http://localhost:* http://127.0.0.1:*" },
        ],
      },
      {
        // 손님 결과 페이지(QR) — neander.co.kr 의 같은 경로 페이지가 품고 아래에 네안데르 바닥글을 붙인다(src/lib/photobooth/share-origin.ts, 2026-12-29).
        // *.vercel.app 은 neander 미리보기 배포 확인용
        source: '/booth/:kind(photo|video)/:path*',
        headers: [
          ...common,
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self' https://neander.co.kr https://www.neander.co.kr https://*.vercel.app http://localhost:*" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
