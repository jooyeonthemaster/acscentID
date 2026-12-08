// 펀그라운드 미래 직업 탐색(NEXT!) — 4×6 사진 인쇄용 「미래 직업 탐색 카드」(세로 1200×1800 JPEG, 300dpi 4×6).
// B안(/booth-demo/funground/career)과 A안 노트북판(/kiosk/pc/career?site=funground — CareerMode)이 같이 쓴다.
// 결과 화면의 「인쇄하기 · QR로 받기」가 연다 → 미리보기 · QR. 설치 기기에서는 같은 그림을 포토 프린터로 보낸다.
// 모양(2026-11-26 사용자 지시): FORTUNE! 포춘 카드와 같은 틀(src/lib/funground/fg-card.ts) — 파랑 강조색(흰 글자):
//   머리(FUN GROUND · 날짜 / 라벨 「미래 직업 탐색 카드」 / NEXT! / #관심 축 · MBTI) /
//   왼쪽 찍은 사진(+ 축 조합 라벨) · 오른쪽 「재미로 보는 풀이」 제목(+ 파랑 밑줄) · 들어가는 만큼의 풀이 문장 /
//   탐색해 볼 직업 01 · 02 · 03(이름 — 한 줄) / 첫 도전 한 줄 / 「재미로 보는 탐색이에요」 + 앞에 아바타 스티커(fg-sticker.ts).
// B안 글은 키오스크 text.ts · career-combos.ts 표 그대로(AI 가 쓴 글이 아니다), A안은 AI 풀이(headline · insight)를 쓴다.

import { FG_CARD_M, FG_CARD_W, FgCard, fgCardFonts, fgLoadCardFonts, fgLoadImage } from '@/lib/funground/fg-card'

const W = FG_CARD_W
const M = FG_CARD_M
/** 왼쪽 사진 칸 — 화면 카메라 칸(864:984)과 같은 비율 */
const PHOTO_W = 550
const PHOTO_H = Math.round((PHOTO_W * 984) / 864)
export const CAREER_DISCLAIMER = '재미로 보는 탐색 · 적성 검사가 아니에요'

export interface CareerPrintInput {
  /** 찍은 사진(data: JPEG) — 사진 없이 계속했으면 null */
  photo: string | null
  /** 관심 축 태그(앞 둘) — 예: ['만들기', '문제 풀기'] */
  tags: string[]
  mbti: string | null
  /** 재미로 보는 풀이 — 제목 · 축 짝(「만들기 × 문제 풀기」) · 문장들 */
  combo: { title: string; axes: string; body: string[] }
  /** 탐색해 볼 직업 셋 — 이름 · 한 줄 */
  careers: { name: string; desc: string }[]
  /** 작은 첫 도전(1위 직업) */
  first: string
  date: Date
  /** A안(AI 풀이) — 라벨이 「AI 미래 직업 탐색 카드」 */
  ai?: boolean
  /** 앞에 붙는 아바타 스티커(흰 테두리 포함) — 없으면 스티커 없이 */
  sticker?: HTMLCanvasElement | null
  /** 「직업 모습」(2026-12-08 사용자 지시) — careers 와 같은 차례로 그 직업을 입은 나(blob:/data:, 못 만들었으면 null).
   *  하나라도 있으면 사진 칸을 2×2(지금의 나 · 01 · 02 · 03)로 나눈다. 못 만든 칸은 지금 사진 */
  looks?: (string | null)[]
}

export async function drawCareerPrint(input: CareerPrintInput): Promise<string> {
  const { photo, tags, mbti, combo, careers, first, date, ai = false, sticker = null, looks = [] } = input
  const fonts = fgCardFonts()
  const tagLine = [...tags.map((tag) => `#${tag}`), ...(mbti ? [mbti] : [])].join('  ')
  const sample = [tagLine, combo.title, combo.axes, ...combo.body, ...careers.flatMap((c) => [c.name, c.desc]), first,
    'AI 미래 직업 탐색 카드 재미로 보는 풀이 탐색해 볼 직업 첫 도전 재미로 보는 탐색이에요 별내 0123456789.·×—…#'].join(' ')
  const load = (src: string | null | undefined) => (src ? fgLoadImage(src).catch(() => null) : Promise.resolve(null))
  const [picture, lookPics] = await Promise.all([load(photo), Promise.all(looks.slice(0, 3).map(load)), fgLoadCardFonts(fonts, sample)])
  const grid = Boolean(picture) && lookPics.some(Boolean)

  const card = new FgCard('next', fonts)
  const { ctx } = card
  card.place(sticker)
  const TOP = card.head({ label: ai ? 'AI 미래 직업 탐색 카드' : '미래 직업 탐색 카드', title: 'NEXT!', sub: tagLine || '나의 관심으로 찾은 미래 직업', date })

  // ── 왼쪽 사진 + 축 조합 라벨 ──
  if (grid) {
    // 2×2 — 지금의 나 · 01 · 02 · 03(흰 틈 6px, 칸마다 왼쪽 위 검정 번호 띠)
    const GAP = 6, cw = (PHOTO_W - GAP) / 2, chh = (PHOTO_H - GAP) / 2
    const cells: [HTMLImageElement | null, string][] = [[picture, '지금의 나'], ...[0, 1, 2].map((i): [HTMLImageElement | null, string] => [lookPics[i] ?? picture, `${String(i + 1).padStart(2, '0')} ${careers[i]?.name ?? ''}`])]
    cells.forEach(([pic, tag], i) => {
      const x = M + (i % 2) * (cw + GAP), y = TOP + Math.floor(i / 2) * (chh + GAP)
      card.photo(pic, x, y, cw, chh, { focusY: 0.35 })
      card.font(900, 22)
      const tw = Math.min(cw, ctx.measureText(tag).width + 24)
      card.fill(i === 0 ? '#ffffff' : '#111111')
      ctx.fillRect(x, y, tw, 40)
      card.fill(i === 0 ? '#111111' : '#ffffff')
      card.fitLine(tag, x + 12, y + 9, cw - 24, 22, 900, { min: 16, color: i === 0 ? '#111111' : '#ffffff' })
    })
  } else card.photo(picture, M, TOP, PHOTO_W, PHOTO_H, {
    focusY: 0.4,
    empty: () => {
      card.font(400, 170, fonts.display)
      card.fill('#ffffff')
      ctx.textAlign = 'center'
      ctx.fillText('NEXT!', M + PHOTO_W / 2, TOP + PHOTO_H / 2 - 110)
      ctx.textAlign = 'left'
    },
  })
  if (combo.axes) card.label(combo.axes, M + 20, TOP + PHOTO_H - 20 - 62, 32, 18, 62)

  // ── 오른쪽: 재미로 보는 풀이 — 제목 · 문장(사진 아래 끝까지) ──
  const RX = M + PHOTO_W + 40
  const RW = W - M - RX
  const bottom = TOP + PHOTO_H
  let y = card.sideTitle(ai ? 'AI가 읽은 나의 방향' : '재미로 보는 풀이', combo.title, RX, TOP, RW, { size: 60, min: 42, maxLines: 3 }) - 10
  for (const sentence of combo.body) {
    if (y > bottom - 44) break
    y = card.para(sentence, RX, y, RW, bottom, { size: 28, weight: 600, lead: 1.5 }) + 10
  }

  // ── 탐색해 볼 직업 01 · 02 · 03 / 첫 도전 ──
  const end = card.rows(careers.map((c) => ({ label: c.name, text: c.desc })), bottom + 32, { size: 28, min: 22, maxLines: 2, rowH: 60, stack: true, reserve: 76 })
  card.note('첫 도전', first, end)
  card.foot('재미로 보는 탐색이에요')
  return card.finish()
}
