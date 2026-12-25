import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import {
  isResultExpired,
  isResultToken,
  resultPhotoImagePath,
  resultTokenCreatedAt,
  resultTokenExpiresAt,
  resultTokenTtlHours,
} from '@/lib/photobooth/result-photo'

/** ?v=b 레드카펫 사진(r)을 기다리는 시간 — 부스 합성 한도 150초 + 인화본 · 올리기 */
const PHOTO_WAIT_MS = 5 * 60 * 1000
import PhotoSaver from './PhotoSaver'
import ReportList from './ReportList'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { formatResultKeep, RESULT_PHOTO_BUCKET, RESULT_PHOTO_DIR, RESULT_PHOTO_EVENT_DIR, resultFileOf } from '@/lib/photobooth/result-photo'
import PolicyLinks from './PolicyLinks'
import { findPolicy, readPolicyIds } from '@/lib/booth/programs/housing-policy'
import { BOOTH_LANGS, boothText, parseBoothLang } from '@/lib/booth/i18n'

// 부스 [이미지 저장] QR 을 폰으로 찍으면 열리는 페이지 — 손님이 자기 사진을 갤러리에 저장한다
const PLAIN_META: Metadata = { title: '내 사진', robots: { index: false, follow: false } }

/** JIMFFLEX 결과(토큰 9번째 글자 'j') — 카톡 등에 주소를 나누면 짐플렉스 그림 · 제목이 뜨게(2026-12-21 사용자). 주소는 jimfflex.vercel.app */
const JIMFF_ORIGIN = 'https://jimfflex.vercel.app'
export async function generateMetadata({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ v?: string | string[] }> }): Promise<Metadata> {
  const { token } = await params
  if (!(isResultToken(token) && token.length === 29 && token[8] === 'j')) return PLAIN_META
  const v = (await searchParams).v
  const title = v === 'a' || v === 'b' ? 'JIMFFLEX AWARDS · 나의 사주 · 관상' : v === 's' ? 'JIMFFLEX AWARDS · 나의 2027 사주' : v === 'f' ? 'JIMFFLEX AWARDS · 나의 관상' : 'JIMFFLEX AWARDS · 나의 레드카펫 사진'
  const description = '제천국제음악영화제 겨울 홍보부스 — AI 레드카펫 사진과 사주 · 관상 결과를 받아 가세요.'
  const image = { url: `${JIMFF_ORIGIN}/assets/booth-programs/jimff/og.jpg`, width: 1200, height: 630, alt: 'JIMFFLEX AWARDS' }
  // QR 주소와 같게 plain=1 — 카톡이 이 주소로 열어도 같은 화면(5차 점검 P-8)
  const url = `${JIMFF_ORIGIN}/booth/photo/${token}?plain=1${v === 's' || v === 'f' || v === 'a' || v === 'b' ? `&v=${v}` : ''}`
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false },
    icons: { icon: '/assets/booth-programs/jimff/admin-icon.png' },
    openGraph: { type: 'website', siteName: 'JIMFFLEX', locale: 'ko_KR', title, description, url, images: [image] },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  }
}

export const dynamic = 'force-dynamic'

export default async function BoothPhotoPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  /** ?lang= — 부스 화면 언어(부스가 [이미지 저장] QR 주소에 붙인다, 없으면 한국어) */
  searchParams: Promise<{ lang?: string | string[]; plain?: string | string[]; hp?: string | string[]; v?: string | string[] }>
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

  // JIMFFLEX 사주 · 관상 결과지 한 페이지(?v=a — 인화본 QR 하나, 2026-12-22 사용자 「사주 · 관상을 QR 하나로」) — 사주 다 → 관상 다 → 레드카펫 사진
  // ?v=b(2026-12-23) — 사주 · 관상을 합성 전에 먼저 올린 것. 레드카펫 사진은 합성이 끝나면 덧붙는 r(없으면 기다렸다 저절로 보인다)
  if ((query.v === 'a' || query.v === 'b') && token[8] === 'j') {
    const later = query.v === 'b'
    const parts = await listParts(token, 'a')
    const stamp = token.slice(-6)
    const saju = parts.filter((p) => p.startsWith('s')), face = parts.filter((p) => p.startsWith('f'))
    const item = (part: string, i: number, all: string[], kind: string) => ({
      src: resultPhotoImagePath(token, false, part), download: resultPhotoImagePath(token, true, part), fileName: `jimfflex-${stamp}-${part}.jpg`,
      label: all.length > 1 ? `${kind} · ${i + 1} / ${all.length}` : '', anchor: kind === '사주 풀이' ? (i === 0 ? 'saju' : undefined) : `face-${i + 1}`,
    })
    const items = [...saju.map((p, i) => item(p, i, saju, '사주 풀이')), ...face.map((p, i) => item(p, i, face, '관상 감정서'))]
    const count = [saju.length && `사주 ${saju.length}장`, face.length && `관상 ${face.length}장`].filter(Boolean).join(' · ')
    return (
      <ReportList
        title={saju.length && face.length ? '사주 · 관상 풀이' : saju.length ? '사주 풀이 · 2027 정미년' : '관상 감정서'}
        sub={count ? `${count} · 아래로 내려 보세요` : undefined}
        jumps={[...(saju.length ? [{ id: 'saju', label: '사주' }] : []), ...(face.length ? [{ id: 'face-1', label: '관상' }] : []), { id: 'photo', label: '사진' }]}
        // 여럿이면 얼굴로 자기 관상 찾기 — 관상 감정서 맨 위 얼굴 사진을 잘라 보인다(2026-12-22 사용자 「얼굴로 구분」)
        faces={face.length > 1 ? face.map((p, i) => ({ src: resultPhotoImagePath(token, false, p), anchor: `face-${i + 1}` })) : undefined}
        items={items}
        photo={later
          ? { src: resultPhotoImagePath(token, false, 'r'), download: resultPhotoImagePath(token, true, 'r'), fileName: `jimfflex-${stamp}.jpg`, label: '레드카펫 사진', anchor: 'photo' }
          : { src: resultPhotoImagePath(token), download: resultPhotoImagePath(token, true), fileName: `jimfflex-${stamp}.jpg`, label: '레드카펫 사진', anchor: 'photo' }}
        // 합성이 끝나지 않았으면 기다렸다 저절로 — 찍고 PHOTO_WAIT_MS 넘게 안 오면(부스가 꺼짐 등) 찍은 사진으로
        photoWait={later ? { until: resultTokenCreatedAt(token) + PHOTO_WAIT_MS, fallback: { src: resultPhotoImagePath(token), download: resultPhotoImagePath(token, true), fileName: `jimfflex-${stamp}.jpg`, label: '찍은 사진', anchor: 'photo' } } : undefined}
      />
    )
  }
  // 롯데시네마 cine SALON AI 신년운세(사주 + 손금, ?v=l, 2026-12-25) — 인화한 4×6 신년운세 엽서 한 장 → 자세한 풀이(사주 카드 s1 · 손금 감정서 p1 · 掌圖 p2). 7일 토큰
  if (query.v === 'l' && token.length === 28) {
    // 단추(카드 · 사주 · 손금) 차례대로 — 사주 먼저, 손금 둘
    const parts = (await listParts(token, 'l')).sort((a, b) => (a[0] === b[0] ? 0 : a[0] === 's' ? -1 : 1) || Number(a.slice(1)) - Number(b.slice(1)))
    const stamp = token.slice(-6)
    const LABEL: Record<string, string> = { s1: '사주 풀이 · 2027 정미년', p1: '손금 감정서', p2: '손금 그림 · 掌圖' }
    const items = parts.map((part) => ({
      src: resultPhotoImagePath(token, false, part), download: resultPhotoImagePath(token, true, part), fileName: `saju-palm-${stamp}-${part}.jpg`,
      label: LABEL[part] ?? '', anchor: part === 's1' ? 'saju' : part === 'p1' ? 'palm' : undefined,
    }))
    return (
      <ReportList
        look="salon" photoFirst kicker="Salon Destiny · 2027 丁未年 신년운세"
        title="나의 2027 신년운세"
        sub={`인화한 엽서 · 자세한 풀이 ${items.length}장 · 아래로 내려 보세요 · ${formatResultKeep(ttlHours)} 동안 볼 수 있어요`}
        jumps={[{ id: 'card', label: '엽서' }, ...(parts.includes('s1') ? [{ id: 'saju', label: '사주' }] : []), ...(parts.includes('p1') ? [{ id: 'palm', label: '손금' }] : [])]}
        items={items}
        photo={{ src: resultPhotoImagePath(token), download: resultPhotoImagePath(token, true), fileName: `saju-palm-${stamp}.jpg`, label: '신년운세 엽서', anchor: 'card' }}
      />
    )
  }
  // 예전 인화본(QR 둘) — 사주(?v=s) · 관상(?v=f) 따로(2026-12-20)
  const view = query.v === 's' || query.v === 'f' ? query.v : null
  if (view && token[8] === 'j') {
    const parts = await listParts(token, view)
    const stamp = token.slice(-6)
    const kind = view === 's' ? '사주 풀이' : '관상 감정서'
    return (
      <ReportList
        title={view === 's' ? '사주 풀이 · 2027 정미년' : '관상 감정서'}
        items={parts.map((part, i) => ({ src: resultPhotoImagePath(token, false, part), download: resultPhotoImagePath(token, true, part), fileName: `jimfflex-${stamp}-${part}.jpg`, label: parts.length > 1 ? `${kind} · ${i + 1} / ${parts.length}` : '' }))}
        photo={{ src: resultPhotoImagePath(token), download: resultPhotoImagePath(token, true), fileName: `jimfflex-${stamp}.jpg`, label: '레드카펫 사진' }}
      />
    )
  }

  return (
    <PhotoSaver
      imageUrl={resultPhotoImagePath(token)}
      downloadUrl={resultPhotoImagePath(token, true)}
      fileName={plain ? `photobooth-${token.slice(-6)}.jpg` : `acscent-wow-${token.slice(-6)}.jpg`}
      plain={plain}
      noNotice={token[8] === 'j'}
      expiresAt={expiresAt}
      ttlHours={ttlHours}
      lang={lang}
    >
      {policyLinks}
    </PhotoSaver>
  )
}

/** 이 사진에 덧붙은 사주(s) · 관상(f) 결과지 — 이름 차례(s1 · s2 …), a 는 둘 다. l 은 롯데시네마 사주(s) · 손금(p) — 7일 폴더. 못 읽으면 빈 목록(사진만 보인다) */
async function listParts(token: string, view: 's' | 'f' | 'a' | 'l'): Promise<string[]> {
  try {
    const { data } = await createServiceRoleClient().storage.from(RESULT_PHOTO_BUCKET).list(view === 'l' ? RESULT_PHOTO_DIR : RESULT_PHOTO_EVENT_DIR, { search: token, limit: 20 })
    return (data ?? [])
      .map((file) => resultFileOf(file.name))
      .filter((f): f is { token: string; part: string } => Boolean(f && f.token === token && (view === 'a' ? /^[sf]\d/.test(f.part ?? '') : view === 'l' ? /^[sp]\d/.test(f.part ?? '') : f.part?.startsWith(view))))
      .map((f) => f.part)
      // s1 · s2 … s10 — 글자 다음 번호 차례
      .sort((a, b) => a[0].localeCompare(b[0]) || Number(a.slice(1)) - Number(b.slice(1)))
  } catch (error) {
    console.error('[booth/photo] 결과지 목록', error)
    return []
  }
}
