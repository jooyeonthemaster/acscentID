// DREAM! 꿈의 직업 포토(펀그라운드 별내 A안 전용) — 4×6 인화 디자인 2종(1200×1800 JPEG).
// 2026-11-26 사용자 지시: FORTUNE! 포춘 카드와 같은 틀(src/lib/funground/fg-card.ts) — 보라 강조색(흰 글자) · 앞에 AI 캐릭터 스티커(fg-sticker.ts).
//   0 꿈의 직업 포스터: 머리(「AI 꿈의 직업 포토」 · DREAM! · 직업 · 장면) / AI 사진을 넓게 / 01 하는 일 · 02 필요한 힘 · 03 오늘의 한 걸음 / 끝
//   1 꿈의 명함: 머리 / 왼쪽 AI 사진(2:3) · 오른쪽 직업 이름(+ 보라 밑줄) · 이름 쓰는 줄 · 장면 · 날짜 / 01~03 / 끝
// 직업 설명은 여기 표(9~19세가 읽기 쉬운 말).
// 사진 칸(2026-12-08 사용자 지적 「얼굴과 몸이 대부분 잘려서 들어간다」): 세로 AI 사진을 가로 칸에 꽉 채우면 얼굴 · 몸이 잘렸다 →
//   얼굴을 찾아(face-detect.ts) 머리 위 ~ 허리까지가 칸 안에 다 들어오게 줄이고 가운데에 둔다. 칸이 남으면 같은 사진을 흐리게 깔아 채운다

import { faceLandmarks } from '@/lib/booth/face-detect'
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

type Box = { x: number; y: number; w: number; h: number }

/** 사진 속 사람 자리(원본 픽셀) — 얼굴들을 모두 감싸고 머리 위 · 양 어깨 · 허리까지. 얼굴을 못 찾으면 null */
async function subjectOf(pic: HTMLImageElement | HTMLCanvasElement): Promise<Box | null> {
  const faces = await faceLandmarks(pic)
  if (!faces.length) return null
  const xs = faces.flat().map((p) => p.x), ys = faces.flat().map((p) => p.y)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const fh = Math.max(...faces.map((f) => Math.max(...f.map((p) => p.y)) - Math.min(...f.map((p) => p.y))))
  const fw = Math.max(...faces.map((f) => Math.max(...f.map((p) => p.x)) - Math.min(...f.map((p) => p.x))))
  const sw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const sh = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const x = Math.max(0, x0 - fw * 1.3), r = Math.min(sw, x1 + fw * 1.3)
  const y = Math.max(0, y0 - fh * 0.7), b = Math.min(sh, y1 + fh * 3.6)
  return { x, y, w: r - x, h: b - y }
}

/**
 * 칸(box)에 사진을 그린다 — 사람 자리(subject)가 잘리지 않는 가장 큰 크기로, 사람이 칸 가운데쯤 오게.
 * 칸을 다 못 채우면(세로 사진 · 가로 칸) 같은 사진을 꽉 채워 흐리게 깔고 그 위에. subject 가 없으면 예전처럼 꽉 채운다(focusY)
 */
function drawSubject(card: FgCard, pic: HTMLImageElement | HTMLCanvasElement, box: Box, subject: Box | null, focusY: number) {
  if (!subject) { card.photo(pic, box.x, box.y, box.w, box.h, { focusY }); return }
  const { ctx } = card
  const sw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const sh = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const cover = Math.max(box.w / sw, box.h / sh)
  const fit = Math.min(box.w / subject.w, box.h / subject.h)
  const k = Math.min(cover, fit)
  const dw = sw * k, dh = sh * k
  // 사람 가운데를 칸 가운데로(세로는 조금 위로) — 사진 끝이 칸 안으로 들어오지 않게 가능한 만큼만 민다
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, Math.min(lo, hi)), Math.max(lo, hi))
  let dx = box.x + box.w / 2 - (subject.x + subject.w / 2) * k
  let dy = box.y + box.h * 0.46 - (subject.y + subject.h / 2) * k
  // 사진이 칸보다 좁거나 낮으면(사람 자리를 다 넣으려고 줄였을 때) 그 방향은 가운데 — 흐린 띠가 양쪽에 같게
  dx = dw < box.w ? box.x + (box.w - dw) / 2 : clamp(dx, box.x + box.w - dw, box.x)
  dy = dh < box.h ? box.y + (box.h - dh) / 2 : clamp(dy, box.y + box.h - dh, box.y)
  ctx.save()
  ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip()
  if (dw < box.w - 1 || dh < box.h - 1) {
    const bk = cover * 1.08
    ctx.filter = 'blur(28px) brightness(0.8)'
    ctx.drawImage(pic, box.x + (box.w - sw * bk) / 2, box.y + (box.h - sh * bk) / 2, sw * bk, sh * bk)
    ctx.filter = 'none'
  }
  ctx.drawImage(pic, dx, dy, dw, dh)
  ctx.restore()
}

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
  const subject = await subjectOf(result).catch(() => null)

  // 0 꿈의 직업 포스터 — 사진을 넓게
  const poster = (() => {
    const card = new FgCard('dream', fonts)
    card.place(sticker, { maxW: 330, maxH: 440 })
    const top = card.head({ label: 'AI 꿈의 직업 포토', title: 'DREAM!', sub, date })
    const photoH = rows.length ? 770 : 1000
    drawSubject(card, result, { x: M, y: top, w: W - M * 2, h: photoH }, subject, 0.28)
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
    drawSubject(card, result, { x: M, y: top, w: PH_W, h: PH_H }, subject, 0.25)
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
