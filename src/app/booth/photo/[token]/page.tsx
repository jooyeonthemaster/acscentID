import { notFound } from 'next/navigation'
import {
  isResultExpired,
  isResultToken,
  resultPhotoImagePath,
  resultTokenExpiresAt,
  resultTokenTtlHours,
} from '@/lib/photobooth/result-photo'
import PhotoSaver from './PhotoSaver'
import PolicyLinks from './PolicyLinks'
import { findPolicy, readPolicyIds } from '@/lib/booth/programs/housing-policy'
import { BOOTH_LANGS, boothText, parseBoothLang } from '@/lib/booth/i18n'

// 부스 [이미지 저장] QR 을 폰으로 찍으면 열리는 페이지 — 손님이 자기 사진을 갤러리에 저장한다
export const metadata = {
  title: "내 사진",
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

export default async function BoothPhotoPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  /** ?lang= — 부스 화면 언어(부스가 [이미지 저장] QR 주소에 붙인다, 없으면 한국어) */
  searchParams: Promise<{ lang?: string | string[]; plain?: string | string[]; hp?: string | string[] }>
}) {
  const { token } = await params
  if (!isResultToken(token)) notFound()
  const query = await searchParams
  const lang = parseBoothLang(query.lang)
  // 포토부스 프로그램 14종(?plain=1)은 매장 브랜드 표기 없이
  const plain = query.plain === '1'
  // HOME FIT! 주거 처방전(?hp=정책 id) — 정책별 공식 안내 버튼(사진 보관이 끝나도 보인다)
  const policies = readPolicyIds(query.hp).map((id) => findPolicy(id)!)
  const policyLinks = policies.length ? <PolicyLinks policies={policies} /> : null
  const t = boothText(lang)
  // 보관 기간은 토큰마다 — 7일, 펀그라운드에서 올린 것은 24시간(src/lib/photobooth/result-photo.ts)
  const ttlHours = resultTokenTtlHours(token)
  const expiredDesc = t.photoExpiredDesc(ttlHours)

  if (isResultExpired(token)) {
    return (
      <div lang={BOOTH_LANGS.find((l) => l.id === lang)?.htmlLang ?? 'ko'} className="min-h-svh bg-neutral-950 text-white flex flex-col items-center justify-center px-6 py-10 text-center">
        {!plain && <p className="text-sm font-bold tracking-[0.25em] text-white/50 mb-8">AC&apos;SCENT WOW</p>}
        <h1 className="text-2xl font-bold mb-3 break-keep">{t.photoExpiredTitle}</h1>
        <p className="text-white/55 text-sm leading-relaxed break-keep">
          {expiredDesc[0]}
          <br />
          {expiredDesc[1]}
        </p>
        {policyLinks}
      </div>
    )
  }

  const expiresAt = resultTokenExpiresAt(token)

  return (
    <PhotoSaver
      imageUrl={resultPhotoImagePath(token)}
      downloadUrl={resultPhotoImagePath(token, true)}
      fileName={plain ? `photobooth-${token.slice(-6)}.jpg` : `acscent-wow-${token.slice(-6)}.jpg`}
      plain={plain}
      expiresAt={expiresAt}
      ttlHours={ttlHours}
      lang={lang}
    >
      {policyLinks}
    </PhotoSaver>
  )
}
