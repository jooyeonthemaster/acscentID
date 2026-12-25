import createMiddleware from 'next-intl/middleware'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { routing } from '@/i18n/routing'
import { ROBOT_SHOW_HOST } from '@/lib/booth/robot-show/host'
import { KIOSK_PC_EVENT_HOSTS, KIOSK_PC_HUBS } from '@/lib/kiosk/pc'

// next-intl 미들웨어 생성
const intlMiddleware = createMiddleware(routing)

const PUBLIC_METADATA_PATHS = new Set([
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/opengraph-image',
  '/icon',
  '/apple-icon',
])

// wasm/tflite/onnx/js = 부스 인물 오려내기용 MediaPipe·ONNX 런타임과 모델
// (public/mediapipe, public/onnxruntime, public/models).
// 여기에 없으면 i18n 미들웨어가 로케일 경로로 재작성해 404가 난다.
const PUBLIC_FILE_PATTERN =
  /\.(png|jpg|jpeg|svg|gif|ico|webp|avif|woff|woff2|ttf|eot|stl|glb|gltf|bin|txt|xml|webmanifest|wasm|tflite|task|onnx|js|mjs|ps1)$/

/** 옛 주소(2026-12-13 바꿈) — 이미 나눠 준 링크가 끊기지 않게 새 주소로 보낸다. API · 파일은 열려 있던 화면이 마저 쓰게 그대로 둔다 */
const ROBOT_SHOW_OLD_HOSTS = ['sbs-gwansang.vercel.app', 'shchimppong-gwansang.vercel.app']
/** SBS 로봇 쇼 전용 주소(ROBOT_SHOW_HOST)의 첫 화면 — wm=0 데모 글씨 없음 · stay=1 결과 화면 유지(src/app/booth/robot-show/RobotShowApp.tsx) */
const ROBOT_SHOW_PATH = '/booth?mode=robot-show&demo=1&wm=0&stay=1'

/**
 * Middleware - 다국어 라우팅 + 쿠키 정리 및 세션 관리
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // 행사 전용 주소(src/lib/kiosk/pc.ts) — 첫 화면은 그 행사 랜딩, 사이트의 다른 페이지(브랜드)는 열지 않는다.
  // 체험(/kiosk/…)·API·받기 페이지·정적 파일만 지나간다
  // 주소는 Host 머리글로 본다(개발 서버의 nextUrl 은 자기 이름 localhost 라 행사 주소를 시험할 수 없다)
  const host = (request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? request.nextUrl.hostname).split(':')[0].toLowerCase()
  // 종료된 행사 주소는 브랜드 사이트나 유료 AI 체험으로 연결하지 않는다.
  if (host === 'jbnu-major-fair.vercel.app') {
    return new NextResponse('행사가 종료되어 페이지가 삭제되었습니다.', {
      status: 410,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Robots-Tag': 'noindex' },
    })
  }
  // SBS 로봇 쇼 전용 주소(2026-12-13) — 같은 Vercel 프로젝트에 붙인 도메인. 첫 화면은 로봇 쇼, 포토부스 화면 · API · 파일 밖의 사이트 페이지는 열지 않는다
  const oldShowHost = ROBOT_SHOW_OLD_HOSTS.includes(host)
  if (host === ROBOT_SHOW_HOST || oldShowHost) {
    const asset = pathname.startsWith('/api/') || pathname.startsWith('/_next') || PUBLIC_METADATA_PATHS.has(pathname) || PUBLIC_FILE_PATTERN.test(pathname)
    const booth = pathname === '/booth'
    if (oldShowHost && !asset) {
      return NextResponse.redirect(new URL(booth ? pathname + request.nextUrl.search : ROBOT_SHOW_PATH, 'https://' + ROBOT_SHOW_HOST))
    }
    // 원격 조종(노트북) — 짧은 주소 /remote
    if (!oldShowHost && pathname === '/remote') return NextResponse.rewrite(new URL('/booth/remote', request.url))
    if (!asset && !booth) return NextResponse.redirect(new URL(ROBOT_SHOW_PATH, request.url))
    // 같은 화면에 미리보기 그림만 다른 페이지로 — 주소창은 /booth 그대로
    if (booth) return NextResponse.rewrite(new URL(`/booth/robot-show${request.nextUrl.search}`, request.url))
  }
  const eventHub = KIOSK_PC_EVENT_HOSTS[host]
  if (eventHub) {
    if (pathname === '/') return NextResponse.rewrite(new URL(KIOSK_PC_HUBS[eventHub].href, request.url))
    const allowed =
      pathname.startsWith('/kiosk/') || pathname.startsWith('/api/') || pathname.startsWith('/_next') ||
      pathname.startsWith('/favicon') || PUBLIC_METADATA_PATHS.has(pathname) || PUBLIC_FILE_PATTERN.test(pathname)
    if (!allowed) return NextResponse.redirect(new URL('/', request.url))
  }

  // API, admin, auth, _next, 정적 파일 및 SEO 메타 파일은 i18n 미들웨어 제외
  const shouldSkipIntl =
    pathname.startsWith('/api/') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/auth') ||
    pathname.startsWith('/c/') ||
    pathname === '/ship' ||
    pathname === '/proof' ||
    // 매장 기기 원격 관리(2026-12-21 — src/app/device-remote)
    pathname === '/device-remote' ||
    // 사무실 상황판(2026-12-23 — src/app/ops-monitor)
    pathname === '/ops-monitor' ||
    // 「포토부스 테스트」 설치 파일 받기(2026-12-25 — src/app/boothtest)
    pathname === '/boothtest' ||
    pathname === '/booth' ||
    pathname.startsWith('/booth/') ||
    pathname === '/kiosk' ||
    pathname.startsWith('/kiosk/') ||
    pathname === '/kiosk-demo' ||
    pathname === '/kiosk-demo/clean' ||
    pathname === '/kiosk-demo/video' ||
    pathname === '/kiosk-demo/video/clean' ||
    pathname === '/booth-demo' ||
    pathname === '/booth-demo/clean' ||
    // 펀그라운드 별내 견적 데모(랜딩 · 서명판 · 세로 시작 화면 · 전용 화면) — src/lib/funground/demo.ts
    pathname === '/booth-demo/funground' ||
    pathname.startsWith('/booth-demo/funground/') ||
    // 연말 시상식 AI 체험존 데모(랜딩 · 서명판) — src/lib/nh-awards/demo.ts
    pathname === '/booth-demo/nh' ||
    pathname.startsWith('/booth-demo/nh/') ||
    // 주거복지대전 AI 체험존 데모(랜딩 · 서명판) — src/lib/booth/housing-demo.ts
    pathname === '/booth-demo/housing' ||
    pathname.startsWith('/booth-demo/housing/') ||
    pathname.startsWith('/kiosk-display/') ||
    pathname === '/coupon/claim' ||
    pathname === '/coupon/register' ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    PUBLIC_METADATA_PATHS.has(pathname) ||
    PUBLIC_FILE_PATTERN.test(pathname)

  // i18n 미들웨어 적용 또는 기본 응답
  const response = shouldSkipIntl
    ? NextResponse.next()
    : intlMiddleware(request)

  // === 기존 쿠키 정리 로직 유지 ===

  // 이전 쿠키 이름들 (삭제 대상)
  const OLD_COOKIE_NAMES = [
    'acscent_kakao_session', // 이전 카카오 세션 쿠키
  ]

  // 이전 쿠키 삭제
  for (const cookieName of OLD_COOKIE_NAMES) {
    const oldCookie = request.cookies.get(cookieName)
    if (oldCookie) {
      response.cookies.set(cookieName, '', {
        expires: new Date(0),
        path: '/',
      })
    }
  }

  // 현재 세션 쿠키가 유효한지 확인
  const SESSION_COOKIE_NAME = 'acscent_session_v2'
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)

  if (sessionCookie) {
    try {
      const binary = atob(sessionCookie.value)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i)
      }
      const decoder = new TextDecoder()
      const decoded = decoder.decode(bytes)
      const sessionData = JSON.parse(decoded)

      if (Date.now() > sessionData.expiresAt) {
        response.cookies.set(SESSION_COOKIE_NAME, '', {
          expires: new Date(0),
          path: '/',
        })
      }
    } catch {
      console.log('Invalid session cookie detected, removing...')
      response.cookies.set(SESSION_COOKIE_NAME, '', {
        expires: new Date(0),
        path: '/',
      })
    }
  }

  return response
}

export const config = {
  matcher: [
    // next-intl + 기존 매처 통합 — 정적 영상·소리(mp4·webm·mp3 등)도 로케일 처리에서 뺀다(포토부스 프로그램 영상)
    // kiosk-android/ — 안드로이드 키오스크 앱 자동 업데이트 파일(latest.json · apk, tools/kiosk-android/publish.sh)
    // booth-app/ — 윈도우 포토부스 앱 자동 업데이트 파일(latest.json · app-<버전>.json, tools/booth-app/publish.mjs)
    // booth-app-test/ — 「포토부스 테스트」 전용 업데이트 채널(tools/booth-app/publish-test.mjs)
    '/((?!_next/static|_next/image|kiosk-android/|booth-app/|booth-app-test/|favicon.ico|robots.txt|sitemap.xml|manifest.webmanifest|opengraph-image|icon|apple-icon|.*\\.(?:png|jpg|jpeg|svg|gif|ico|webp|avif|woff|woff2|ttf|eot|stl|glb|gltf|bin|txt|xml|webmanifest|mp4|webm|mov|mp3|m4a|wav|ogg)$).*)',
  ],
}
