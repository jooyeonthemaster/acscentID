// 펀그라운드 사주 카드(FORTUNE!) — 4×6 포토 프린터로 뽑는 카드(1200×1800, JPEG)를 캔버스로 그린다.
// 모양(2026-11-16): 화면과 같은 「FUN GROUND Editorial」 — 흰 바탕 · 검정 선 · 강조색 하나(#FF7A1A) · 영문 큰 제목 Anton · 한글 머리말 Black Han Sans · 본문 Pretendard.
// 들어가는 것: FUN GROUND 글자 로고(로고가 오기 전 자리) · 날짜 · 카드 이름 · FORTUNE! · 생일 한 줄 · 찍은 사진(+ 오행 라벨) · 나의 일간 제목 ·
// 만세력 네 기둥 · 01 2027년 · 02~06 공부 · 친구 · 진로 · 꿈 · 마음 한 줄씩 · 행운 · 「재미로 보는 풀이예요」.
// 글은 결과 화면과 같은 문장(FgSajuResult)의 제목만 쓴다. 줄은 띄어쓰기에서만 나눈다(keep-all).
// 사진 칸은 이 기기에서 찍은 것 그대로. 사진이 없으면(카메라 실패 · 「사진 없이 계속」) 일간 한자로 채운다(스티커도 없다).
// 틀(머리 · 번호 줄 · 끝 · 스티커)은 다른 펀그라운드 카드와 같이 fg-card.ts 에 있다(2026-11-26 — 이 카드 모양을 모든 카드의 기조로).
// 앞에 아바타 스티커(fg-sticker.ts — A안 AI 캐릭터 · B안 오린 사진)를 붙인다. 글꼴 · 한자(Noto Serif KR)는 fg-card.ts 가 받는다. 브라우저 전용.

import { FG_CARD_H, FG_CARD_M, FG_CARD_W, FG_INK, FG_PAPER, FG_SOFT, FgCard, fgCardFonts, fgLoadCardFonts, fgLoadImage, type FgRow } from './fg-card'
import { FG_ELEMENT_HANJA, FG_ELEMENT_WORD, FG_TOPICS, FG_YEAR, type FgSajuResult } from './saju-reading'

export { wrapKeepAll } from './fg-card'

/** 4×6 인쇄(300dpi 근처) */
export const SAJU_CARD_W = FG_CARD_W
export const SAJU_CARD_H = FG_CARD_H
/** 사진 칸 비율(가로 4 : 세로 5) — 촬영 화면 미리보기와 같다 */
export const SAJU_PHOTO_ASPECT = 4 / 5

const W = FG_CARD_W
const M = FG_CARD_M
const PAPER = FG_PAPER
const INK = FG_INK
const SOFT = FG_SOFT

export interface SajuCardInput {
  result: FgSajuResult
  /** 이 기기에서 찍은 사진(data URL) — 없으면 일간 한자로 채운다 */
  photo: string | null
  /** 입력이 음력이면 화면처럼 음력 날짜를 보여 준다 */
  calendar: 'solar' | 'lunar'
  /** 찍는 날(기본: 지금) */
  printedAt?: Date
  /** 앞에 붙는 아바타 스티커(흰 테두리 포함, fg-sticker.ts) — 없으면 스티커 없이 */
  sticker?: HTMLCanvasElement | null
}

/** 사주 카드 그림(JPEG data URL) */
export async function renderSajuCard({ result, photo, calendar, printedAt = new Date(), sticker = null }: SajuCardInput): Promise<string> {
  const { chart, reading } = result
  const ai = result.engine === 'ai'
  const fonts = fgCardFonts()
  const dm = reading.dayMaster
  const birthLine = `${calendar === 'lunar' ? chart.lunarLabel : chart.solarLabel} · ${chart.zodiac}띠${chart.isThreePillar ? ' · 시간 모름' : ''}`
  const rows: FgRow[] = [
    { label: `${FG_YEAR}년`, text: reading.year2027.title },
    ...FG_TOPICS.map((t) => ({ label: t.label, text: reading.topics[t.key].title })),
  ]
  const hanja = [dm.hanja, ...Object.values(FG_ELEMENT_HANJA), ...chart.pillars.flatMap(({ pillar }) => (pillar ? [pillar.ganHanja, pillar.jiHanja] : []))].join('')
  const sample = [
    birthLine, dm.title, ...rows.flatMap((r) => [r.label, r.text]), reading.lucky.color, reading.lucky.item, reading.lucky.habit,
    `${FG_ELEMENT_WORD[dm.element]}의 기운 나의 일간 만세력 시 날 달 해 나 모름 행운 색 물건 습관 AI 포춘 카드 재미로 보는 풀이예요 별내 0123456789.()·—…`,
    `${dm.gan}${dm.element}`, ...chart.pillars.flatMap(({ pillar }) => (pillar ? [pillar.gan, pillar.ji, pillar.ganElement, pillar.jiElement] : [])),
  ].join(' ')
  const [image] = await Promise.all([photo ? fgLoadImage(photo).catch(() => null) : Promise.resolve(null), fgLoadCardFonts(fonts, sample, hanja)])

  const card = new FgCard('fortune', fonts)
  const { ctx } = card
  card.place(sticker)

  // ───────── 머리: FUN GROUND · 날짜 / 카드 이름 띠 / FORTUNE! / 생일 한 줄 ─────────
  const TOP = card.head({ label: ai ? 'AI 포춘 카드' : '포춘 카드', title: 'FORTUNE!', sub: birthLine, date: printedAt })

  // ───────── 사진(왼쪽 4:5 + 오행 라벨) · 나의 일간 · 만세력(오른쪽) ─────────
  const PH_W = 500
  const PH_H = Math.round(PH_W / SAJU_PHOTO_ASPECT)
  card.photo(image, M, TOP, PH_W, PH_H, {
    empty: () => {
      card.fill(PAPER)
      ctx.textAlign = 'center'
      card.font(900, 320, fonts.serif)
      ctx.fillText(dm.hanja, M + PH_W / 2, TOP + PH_H / 2 - 190)
      ctx.textAlign = 'left'
    },
  })
  card.label(`${FG_ELEMENT_WORD[dm.element]}의 기운`, M + 20, TOP + PH_H - 20 - 62, 36, 18, 62)

  const RX = M + PH_W + 40
  const RW = W - M - RX
  const top = card.sideTitle(`나의 일간 · ${dm.gan}${dm.element}(${dm.hanja}${FG_ELEMENT_HANJA[dm.element]})`, dm.title, RX, TOP, RW)

  // 만세력 — 네 칸(시 · 날 · 달 · 해), 날 기둥(나)은 강조색
  {
    const bottom = TOP + PH_H
    const colW = RW / 4
    const labelH = 50
    const cellH = (bottom - top - labelH) / 2
    card.rule(RX, top, RW)
    chart.pillars.forEach(({ key, label: name, pillar }, i) => {
      const x = RX + i * colW
      if (key === 'day') { card.fill(card.accent); ctx.fillRect(x, top, colW, bottom - top) }
      ctx.textAlign = 'center'
      card.font(800, 26)
      card.fill(INK)
      ctx.fillText(key === 'day' ? '나 · 날' : name.replace('태어난 ', ''), x + colW / 2, top + 13)
      if (pillar) {
        ;([[pillar.ganHanja, `${pillar.gan} · ${pillar.ganElement}`], [pillar.jiHanja, `${pillar.ji} · ${pillar.jiElement}`]] as const).forEach(([h, k], n) => {
          const cy = top + labelH + n * cellH
          const g = Math.min(76, cellH * 0.56)
          card.font(900, g, fonts.serif)
          card.fill(INK)
          ctx.fillText(h, x + colW / 2, cy + (cellH - g - 30) / 2)
          card.font(700, 22)
          ctx.fillText(k, x + colW / 2, cy + (cellH - g - 30) / 2 + g + 8)
        })
      } else {
        card.font(800, 26)
        card.fill(SOFT)
        ctx.fillText('모름', x + colW / 2, top + labelH + cellH - 13)
      }
      ctx.textAlign = 'left'
    })
    // 가는 선 격자
    ctx.strokeStyle = INK
    ctx.lineWidth = 1
    ctx.strokeRect(RX + 0.5, top + 0.5, RW - 1, bottom - top - 1)
    for (let i = 1; i < 4; i += 1) card.rule(RX + i * colW, top, 1, bottom - top)
    card.rule(RX, top + labelH, RW)
  }

  // ───────── 01 2027년 · 02~06 공부 · 친구 · 진로 · 꿈 · 마음 ─────────
  const y = card.rows(rows, TOP + PH_H + 32, { reserve: 76 })

  // ───────── 행운 한 줄 ─────────
  card.note('행운', `${reading.lucky.color} · ${reading.lucky.item} · ${reading.lucky.habit}`, y, { swatch: reading.lucky.swatch })

  // ───────── 끝: 재미로 보는 풀이예요 · FUN GROUND ─────────
  card.foot('재미로 보는 풀이예요')
  return card.finish()
}
