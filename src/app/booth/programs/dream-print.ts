// DREAM! 꿈의 직업 포토(펀그라운드 별내 A안 전용) — 4×6 인화 디자인 2종(1200×1800 JPEG).
// 2026-11-26 사용자 지시: FORTUNE! 포춘 카드와 같은 틀(src/lib/funground/fg-card.ts) — 보라 강조색(흰 글자) · 앞에 AI 캐릭터 스티커(fg-sticker.ts).
//   0 꿈의 직업 포스터: 머리(「AI 꿈의 직업 포토」 · DREAM! · 직업 · 장면) / AI 사진을 넓게 / 01 하는 일 · 02 필요한 힘 · 03 오늘의 한 걸음 / 끝
//   1 꿈의 명함: 머리 / 왼쪽 AI 사진(2:3) · 오른쪽 직업 이름(+ 보라 밑줄) · 이름 쓰는 줄 · 장면 · 날짜 / 01~03 / 끝
// 직업 설명은 여기 표(9~19세가 읽기 쉬운 말). 인화물에 QR 은 넣지 않는다(저장 화면에만).

import { FG_CARD_M, FG_CARD_W, FG_INK, FG_SOFT, FgCard, fgCardDate, fgCardFonts, fgLoadCardFonts, type FgRow } from '@/lib/funground/fg-card'
import type { PrintInput } from './print-designs'

const W = FG_CARD_W
const M = FG_CARD_M

/** 직업마다 세 줄 — 하는 일 · 필요한 힘 · 오늘의 한 걸음 */
const JOB_ROWS: Record<string, [string, string, string]> = {
  astronomer: ['망원경으로 별과 은하를 관찰하고 우주의 비밀을 연구해요', '끈기 있게 관찰하는 힘 · 수학과 과학', '오늘 밤 하늘에서 가장 밝은 별 찾아보기'],
  chef: ['재료를 골라 새로운 요리를 만들고 맛있는 한 접시를 내요', '맛을 섬세하게 느끼는 감각 · 깔끔한 정리 습관', '가족과 함께 간단한 요리 하나 만들어 보기'],
  vet: ['아픈 동물을 진찰하고 치료해서 건강하게 돌봐요', '동물을 아끼는 마음 · 생명 과학', '동물 도감에서 처음 보는 동물 하나 찾아보기'],
  scientist: ['궁금한 것을 실험으로 확인하고 새로운 사실을 찾아내요', '「왜?」라고 묻는 힘 · 꼼꼼한 기록', '집에서 할 수 있는 간단한 실험 하나 해 보기'],
  firefighter: ['불을 끄고 위험에 빠진 사람을 구해 우리 동네를 지켜요', '튼튼한 체력 · 침착하게 판단하는 힘', '우리 집 소화기가 어디 있는지 찾아보기'],
  'game-dev': ['이야기와 규칙을 만들고 코드로 즐거운 게임을 만들어요', '상상력 · 코딩 · 함께 만드는 팀워크', '좋아하는 게임의 규칙을 종이에 새로 그려 보기'],
}
const ROW_LABELS = ['하는 일', '필요한 힘', '한 걸음'] as const

export interface DreamPrintInput extends PrintInput {
  /** 앞에 붙는 AI 캐릭터 스티커(흰 테두리 포함) — 없으면 스티커 없이 */
  sticker?: HTMLCanvasElement | null
}

/** 두 디자인을 한 번에(글꼴은 한 번만 받는다) */
export async function renderDreamPrints(input: DreamPrintInput, date = new Date()): Promise<[string, string]> {
  const { result, choices, labels, sticker = null } = input
  const job = labels.job ?? '꿈의 직업'
  const moment = labels.moment ?? ''
  const facts = JOB_ROWS[choices.job] ?? null
  const rows: FgRow[] = facts ? facts.map((text, i) => ({ label: ROW_LABELS[i], text })) : []
  const fonts = fgCardFonts()
  await fgLoadCardFonts(fonts, [job, moment, ...(facts ?? []), ...ROW_LABELS, 'AI 꿈의 직업 포토 나의 꿈의 직업 이름 장면 날짜 DREAM CARD 꿈을 미리 그려 본 AI 사진이에요 별내 0123456789.·「」?—…'].join(' '))
  const sub = moment ? `${job} · ${moment}` : job

  // 0 꿈의 직업 포스터 — 사진을 넓게
  const poster = (() => {
    const card = new FgCard('dream', fonts)
    card.place(sticker, { maxW: 330, maxH: 440 })
    const top = card.head({ label: 'AI 꿈의 직업 포토', title: 'DREAM!', sub, date })
    const photoH = rows.length ? 770 : 1000
    card.photo(result, M, top, W - M * 2, photoH, { focusY: 0.28 })
    card.label(`나의 꿈 · ${job}`, M + 20, top + photoH - 20 - 62, 32, 18, 62)
    if (rows.length) card.rows(rows, top + photoH + 32, { size: 30, min: 22 })
    card.foot('꿈을 미리 그려 본 AI 사진이에요')
    return card.finish(0.93)
  })()

  // 1 꿈의 명함 — 왼쪽 사진 · 오른쪽 명함 칸
  const namecard = (() => {
    const card = new FgCard('dream', fonts)
    const { ctx } = card
    card.place(sticker, { maxW: 330, maxH: 440 })
    const top = card.head({ label: 'AI 꿈의 직업 포토', title: 'DREAM!', sub, date })
    const PH_W = 500
    const PH_H = 750
    card.photo(result, M, top, PH_W, PH_H, { focusY: 0.25 })
    const RX = M + PH_W + 40
    const RW = W - M - RX
    let y = card.sideTitle('나의 꿈의 직업', job, RX, top, RW, { size: 84, min: 52, maxLines: 2 })
    // 명함 칸 — 이름은 비워 두고 손으로 쓴다
    const field = (label: string, value: string) => {
      card.font(900, 30)
      card.fill(FG_INK)
      ctx.fillText(label, RX, y + 18)
      const vx = RX + 96
      if (value) card.fitLine(value, vx, y + 18, W - M - vx, 30, 700, { min: 22 })
      card.rule(vx, y + 62, W - M - vx, value ? 1 : 2, value ? '#bdbdbd' : FG_INK)
      y += 92
    }
    field('이름', '')
    field('장면', moment)
    field('날짜', fgCardDate(date))
    card.label('DREAM CARD', RX, Math.min(y + 20, top + PH_H - 56), 30, 18, 56)
    card.fitLine('꿈은 미리 입어 볼수록 가까워져요', RX, top + PH_H - 40, RW, 24, 700, { min: 18, color: FG_SOFT })
    if (rows.length) card.rows(rows, top + PH_H + 32, { size: 30, min: 22 })
    card.foot('꿈을 미리 그려 본 AI 사진이에요')
    return card.finish(0.93)
  })()

  return [poster, namecard]
}
