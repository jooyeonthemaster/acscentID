// 주거복지대전 5종 인화(캔버스) 글꼴 — housing-fonts.css 와 같은 파일 · 같은 이름(hz-*). 화면은 CSS @font-face 가, 캔버스는 여기서 FontFace 로 먼저 받는다.
// 글꼴 짝은 housing-fonts.css 머리말. ROOM!(키오스크)도 같은 이름을 쓴다.

type Face = [family: string, url: string, weight: string]

export const HZ = {
  chiron: "'hz-chiron'",
  songmyung: "'hz-songmyung'",
  gowun: "'hz-gowun'",
  syne: "'hz-syne'",
  suit: "'hz-suit'",
  cormorant: "'hz-cormorant'",
  cormorantItalic: "'hz-cormorant-i'",
  wanted: "'hz-wanted'",
  orbit: "'hz-orbit'",
  bodoni: "'hz-bodoni'",
  pen: "'hz-pen'",
  maru: "'hz-maru'",
  pretendard: 'Pretendard',
} as const

const F: Record<string, Face[]> = {
  chiron: [['hz-chiron', '/fonts/housing/chiron-sung-hk-tojeong.woff2', '200 900']],
  songmyung: [['hz-songmyung', '/fonts/brush/song-myung.woff2', '400']],
  gowun: [['hz-gowun', '/fonts/card/gowun-batang-400.woff2', '400'], ['hz-gowun', '/fonts/card/gowun-batang-700.woff2', '700']],
  syne: [['hz-syne', '/fonts/syne/Syne-Variable.woff2', '400 800']],
  suit: [['hz-suit', '/fonts/ui/suit/400.woff2', '400'], ['hz-suit', '/fonts/ui/suit/700.woff2', '700']],
  cormorant: [['hz-cormorant', '/fonts/cormorant-garamond/CormorantGaramond-latin.woff2', '300 700']],
  cormorantItalic: [['hz-cormorant-i', '/fonts/cormorant-garamond/CormorantGaramond-italic-latin.woff2', '300 700']],
  wanted: [['hz-wanted', '/fonts/wanted-sans/WantedSansVariable.woff2', '400 1000']],
  orbit: [['hz-orbit', '/fonts/ui/orbit/400.woff2', '400']],
  bodoni: [['hz-bodoni', '/fonts/bodoni-moda/BodoniModa-latin.woff2', '400 900']],
  pen: [['hz-pen', '/fonts/ui/nanum-pen/400.woff2', '400']],
  maru: (['light:300', 'regular:400', 'semibold:600', 'bold:700'] as const).map((s) => { const [n, w] = s.split(':'); return ['hz-maru', `/fonts/housing/maruburi-${n}.woff2`, w] as Face }),
  pretendard: [['Pretendard', '/fonts/pretendard/PretendardVariable.woff2', '100 900']],
}

/** 프로그램 → 인화에 쓰는 글꼴 묶음 */
const BY_PROGRAM: Record<string, (keyof typeof F)[]> = {
  'housing-tojeong': ['chiron', 'songmyung', 'gowun', 'maru'], // 2026-12-08 2차 현대 한지 인쇄물 — 읽기 · 본문 마루부리
  'housing-movein': ['bodoni', 'maru', 'wanted', 'pen', 'pretendard'], // 2026-12-08 2차 에디토리얼 홈(Bodoni · Wanted 날짜 · 펜 손글씨) · 우리 집 문패 — housing-print-kit.ts
  'housing-2046': ['wanted', 'orbit'],
  'housing-family': ['wanted', 'bodoni', 'pen', 'pretendard'], // 2026-12-09 ① 2036 미래에서 온 엽서(펜 손글씨 · Bodoni · Wanted 소인) · 컬러 스튜디오(Wanted Sans · Bodoni 이탤릭)
  room: ['cormorant', 'maru', 'pretendard'],
}

const loaded = new Map<string, Promise<void>>()

function loadFace([family, url, weight]: Face): Promise<void> {
  const key = `${family}|${weight}`
  let p = loaded.get(key)
  if (!p) {
    p = new FontFace(family, `url(${url}) format('woff2')`, { weight, display: 'swap' }).load()
      .then((face) => { document.fonts.add(face) })
      .catch(() => undefined) // 못 받으면 뒤 글꼴로 그린다
    loaded.set(key, p)
  }
  return p
}

/** 인화를 그리기 전에 그 프로그램 글꼴을 받아 둔다(주거복지대전 5종이 아니면 바로 끝) */
export async function loadHousingPrintFonts(programId: string): Promise<void> {
  const groups = BY_PROGRAM[programId]
  if (!groups) return
  await Promise.all(groups.flatMap((g) => F[g].map(loadFace)))
}
