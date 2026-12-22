// 「JIMFFLEX」 폰용 세로 결과지(2026-12-20 사용자: 인화본 QR 을 찍으면 「각인의 결과가 다 쭈르륵」) — 한 사람에 한 장, 폭 1080 · 길이는 내용만큼.
// 인화본과 같은 레드필름 모양: 붉은 벨벳 + 필름 입자 바탕, 크림 종이 카드(입자 옅게) 안에 풀이. 붓 · 글꼴은 jimff-print.ts 의 것을 같이 쓴다(loadJimffFonts 먼저).
//   관상 — 얼굴 사진 · 주인공 상 · 얼굴형 · 오관 넷(아쉬운 점까지) · 삼정 · 궁 넷 · 아쉬운 자리 · 행운 · 맺음
//   사주 — 여덟 글자(오행 색) · 타고난 기운(강점 · 약점) · 2027 정미년(흐름 · 조심) · 힘이 되는 기운 · 행운
// 저장 페이지(/booth/photo/[token]?long=1)가 사람마다 한 장씩 차례로 보여 준다.

import { OFFICES, PALACES, type OfficeId } from '@/lib/booth/programs/face-reading'
import { sajuLuckyOf } from '@/lib/booth/programs/reading'
import { FG_HOURS } from '@/lib/funground/saju-reading'
import { ELEMENT_HANJA, GAN_ELEMENT, GAN_HANJA, JI_ELEMENT, JI_HANJA, type Element } from '@/lib/saju'
import { CREAM, DEEP, emboss, GOLD, grainOver, JIMFF_FONT, label, LATIN, printDate, setPaper, velvet } from './jimff-print'
import type { GuestFace, GuestSaju } from './jimff-guests'

type Ctx = CanvasRenderingContext2D

const W = 1080
/** 카드 바깥 여백 · 카드 안 여백 */
const M = 44
const PAD = 60
const INNER = W - (M + PAD) * 2
const HEAD_H = 330
const INK = '#3a1a16'
const SOFT = '#7a5a4c'
const BODY = `'${JIMFF_FONT}', Pretendard, sans-serif`
/** 글자 키우기 — 1080 폭 그림이 휴대폰에서 약 350px 로 줄어 본문이 10px 남짓이었다(5차 점검 P-3). 문단 · 소제목 · 이름표 글자에 곱한다 */
const T = 1.4
const EL_COLOR: Record<Element, string> = { 목: '#3d7a4b', 화: '#b8262f', 토: '#a87526', 금: '#7d7f86', 수: '#22385e' }

/** 글을 그리거나(draw) 길이만 잰다 — 같은 순서로 두 번 돌려 종이 길이를 먼저 안다 */
class Flow {
  y: number
  constructor(public ctx: Ctx, public draw: boolean, y: number) { this.y = y }
  gap(n: number) { this.y += n }

  /** 낱말 단위로 줄을 나눈다(한 낱말이 한 줄보다 길면 글자 단위) */
  lines(text: string, size: number, weight: number, maxW: number): string[] {
    const ctx = this.ctx
    ctx.save()
    ctx.font = `${weight} ${size}px ${BODY}`
    const out: string[] = []
    for (const para of text.split('\n')) {
      let line = ''
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word
        if (ctx.measureText(next).width <= maxW) { line = next; continue }
        if (line) out.push(line)
        if (ctx.measureText(word).width <= maxW) { line = word; continue }
        line = ''
        for (const ch of word) {
          if (ctx.measureText(line + ch).width > maxW) { out.push(line); line = ch } else line += ch
        }
      }
      if (line) out.push(line)
    }
    ctx.restore()
    return out
  }

  /** 문단 — 줄 높이 size × lead */
  para(text: string, { size: base = 31, weight = 400, color = INK, lead = 1.62, x = M + PAD, maxW = INNER, align = 'left' as CanvasTextAlign } = {}) {
    const size = Math.round(base * T)
    const lh = Math.round(size * lead)
    for (const line of this.lines(text, size, weight, maxW)) {
      if (this.draw) label(this.ctx, line, align === 'center' ? x + maxW / 2 : x, this.y + lh / 2, size, color, align, 0, weight, BODY)
      this.y += lh
    }
  }

  /** 소제목 — 금빛 마름모 + 짙은 빨강 굵은 글 + 가는 줄 */
  heading(text: string, sub?: string) {
    const hs = Math.round(34 * T), ss = Math.round(24 * T), sl = Math.round(ss * 1.4)
    this.gap(40)
    const y = this.y + Math.round(hs * 0.65)
    const ctx = this.ctx
    ctx.save(); ctx.font = `700 ${hs}px ${BODY}`; const tw = ctx.measureText(text).width; ctx.font = `500 ${ss}px ${BODY}`; const sw = sub ? ctx.measureText(sub).width : 0; ctx.restore()
    // 제목 옆에 다 안 들어가면 곁말은 아랫줄(들)로
    const below = sub && 30 + tw + 14 + sw > INNER ? this.lines(sub, ss, 500, INNER - 30) : []
    const line = y + Math.round(hs * 0.95) + below.length * sl
    if (this.draw) {
      ctx.save(); ctx.fillStyle = '#c99a3e'; ctx.translate(M + PAD + 10, y); ctx.rotate(Math.PI / 4); ctx.fillRect(-8, -8, 16, 16); ctx.restore()
      label(ctx, text, M + PAD + 30, y, hs, DEEP, 'left', 0, 700, BODY)
      if (below.length) below.forEach((l, i) => label(ctx, l, M + PAD + 30, y + Math.round(hs * 0.75) + sl * i + sl / 2, ss, SOFT, 'left', 0, 500, BODY))
      else if (sub) label(ctx, sub, M + PAD + 30 + tw + 14, y + 2, ss, SOFT, 'left', 0, 500, BODY)
      ctx.save(); ctx.strokeStyle = 'rgba(106, 10, 20, 0.18)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(M + PAD, line); ctx.lineTo(W - M - PAD, line); ctx.stroke(); ctx.restore()
    }
    this.y = line + 26
  }

  /** 작은 이름표 줄 — 「잘 맞는 일 · …」 */
  note(head: string, text: string) {
    const size = Math.round(27 * T), lh = Math.round(size * 1.55)
    const ctx = this.ctx
    ctx.save(); ctx.font = `700 ${size}px ${BODY}`; const hw = ctx.measureText(head).width + 16; ctx.restore()
    const lines = this.lines(text, size, 400, INNER - hw)
    lines.forEach((line, i) => {
      if (this.draw) {
        if (i === 0) label(ctx, head, M + PAD, this.y + lh / 2, size, '#9b6a2a', 'left', 0, 700, BODY)
        label(ctx, line, M + PAD + hw, this.y + lh / 2, size, SOFT, 'left', 0, 400, BODY)
      }
      this.y += lh
    })
  }
}

/** 둥근 네모 길 */
function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 바탕(벨벳) · 머리(로고 · 제목 · 몇 번째 분) · 크림 카드 */
function frame(ctx: Ctx, h: number, title: string, who: string, at: number, cardBottom: number) {
  velvet(ctx, false, h)
  label(ctx, 'JIMFFLEX AI PHOTOBOOTH', W / 2, 74, 22, GOLD, 'center', 5, 600, LATIN)
  emboss(ctx, title, W / 2, 170, 88, 'center', 4)
  label(ctx, who ? `${who} · ${printDate(at)}` : printDate(at), W / 2, 262, 28, CREAM, 'center', 1, 500, BODY)
  // 카드 — 그림자 · 크림 종이 · 옅은 입자 · 금색 가는 줄
  const y0 = HEAD_H, ch = cardBottom - y0
  ctx.save()
  ctx.shadowColor = 'rgba(30, 0, 6, 0.45)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 12
  round(ctx, M, y0, W - M * 2, ch, 30)
  const paper = ctx.createLinearGradient(0, y0, 0, cardBottom)
  paper.addColorStop(0, '#fbf4e6'); paper.addColorStop(1, '#f1e4c9')
  ctx.fillStyle = paper; ctx.fill()
  ctx.restore()
  ctx.save(); round(ctx, M, y0, W - M * 2, ch, 30); ctx.clip(); grainOver(ctx, M, y0, W - M * 2, ch, 0.38, 2.4); ctx.restore()
  ctx.save(); ctx.strokeStyle = 'rgba(201, 154, 62, 0.75)'; ctx.lineWidth = 2; round(ctx, M + 14, y0 + 14, W - M * 2 - 28, ch - 28, 22); ctx.stroke(); ctx.restore()
  label(ctx, 'JECHEON INTERNATIONAL MUSIC & FILM FESTIVAL', W / 2, h - 46, 18, GOLD, 'center', 3, 600, LATIN)
}

/** 누구 결과지인지 — 사주는 터치에 넣은 차례, 관상은 사진 왼쪽부터라 기준을 다르게 적는다(5차 점검 P-1: 같은 「1번째 분」이 다른 사람일 수 있었다) */
const whoOf = (no: number, total: number) => (total > 1 ? `사진 왼쪽부터 ${no}번째 분 · ${total}명 중` : '')

/** 그리기 두 번(길이 재기 → 그리기) */
function twice(content: (f: Flow) => void, title: string, who: string, at: number): HTMLCanvasElement {
  const probe = document.createElement('canvas')
  probe.width = W; probe.height = 10
  setPaper(W, 10)
  const measure = new Flow(probe.getContext('2d')!, false, HEAD_H + 56)
  content(measure)
  const cardBottom = measure.y + 64
  const h = cardBottom + 100
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = h
  setPaper(W, h)
  const ctx = canvas.getContext('2d')!
  frame(ctx, h, title, who, at, cardBottom)
  content(new Flow(ctx, true, HEAD_H + 56))
  return canvas
}

function cover(ctx: Ctx, pic: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / pic.width, h / pic.height), dw = pic.width * s, dh = pic.height * s
  ctx.save(); round(ctx, x, y, w, h, 18); ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pic, x + (w - dw) / 2, y + (h - dh) * 0.4, dw, dh)
  ctx.restore()
}

const OFFICE_SHOW: OfficeId[] = ['brow', 'eye', 'nose', 'mouth']

/** 관상 한 사람 */
export function renderFacePhone(g: GuestFace, at: number): HTMLCanvasElement {
  const r = g.report, hero = r.hero, show = g.show
  /** 부위 풀이 한 벌(로봇 쇼 여러 벌) — 없으면 원래 풀이 */
  const rowOf = (part: string) => show.rows.find((x) => x.key === `face-${part}`)
  return twice((f) => {
    // 얼굴 사진 — 가운데, 금색 테
    const pw = 400, ph = 534, px = (W - pw) / 2
    if (f.draw) {
      cover(f.ctx, g.photo, px, f.y, pw, ph)
      f.ctx.save(); f.ctx.strokeStyle = '#c99a3e'; f.ctx.lineWidth = 4; round(f.ctx, px - 8, f.y - 8, pw + 16, ph + 16, 24); f.ctx.stroke(); f.ctx.restore()
    }
    f.gap(ph + 54)
    // 주인공 상 — 큰 한자 · 이름 · 제목
    if (hero.type) {
      if (f.draw) label(f.ctx, hero.type.hanja, W / 2, f.y + 60, 120, DEEP, 'center', 6, 700, BODY)
      f.gap(130)
      f.para(hero.type.ko, { size: 40, weight: 700, color: DEEP, align: 'center', lead: 1.4 })
    } else f.para(hero.label, { size: 52, weight: 800, color: DEEP, align: 'center', lead: 1.4 })
    f.para(show.title ?? hero.title, { size: 32, weight: 600, color: SOFT, align: 'center', lead: 1.5 })
    f.gap(8)
    f.para(`${r.measured}가지 비율을 재어 옛 관상서(神相全編)의 법칙대로 풀었어요.`, { size: 24, color: SOFT, align: 'center', lead: 1.5 })

    f.heading('가장 빛나는 자리', `${OFFICES[hero.office].part} · ${OFFICES[hero.office].ko}`)
    const heroRow = rowOf(hero.office)
    f.para(heroRow?.text ?? hero.reading)
    if (hero.plus) f.note('잘 맞는 일', hero.plus)
    if (hero.tip) f.note('새해 한마디', hero.tip)

    f.heading('타고난 얼굴형', `${r.shape.zi} · ${r.shape.ko}`)
    const shapeRow = rowOf('shape')
    f.para(shapeRow?.text ?? r.shape.reading)
    f.note('잘 맞는 일', r.shape.plus)
    f.note('아쉬운 점', shapeRow?.minus?.text ?? r.shape.minus)

    // 주인공 관은 위에서 봤다 — 나머지 셋(귀는 사진으로 재지 않는다)
    f.heading('나머지 관(官)', '눈썹 · 눈 · 코 · 입')
    for (const id of OFFICE_SHOW.filter((o) => o !== hero.office)) {
      const v = r.offices[id]
      const name = v.type ? `${v.type.hanja}(${v.type.ko})` : v.label
      f.gap(6)
      f.para(`${OFFICES[id].part} — ${name}`, { size: 30, weight: 700, color: '#8a2a22', lead: 1.5 })
      const row = rowOf(id)
      f.para(row?.text ?? v.reading, { size: 29 })
      const minus = row?.minus?.text ?? v.minus
      if (minus) f.note('아쉬운 점', minus)
      f.gap(10)
    }

    f.heading('얼굴의 세 마디', '삼정(三停)')
    f.para(r.sanTing.reading)

    f.heading('궁금한 네 자리', '궁(宮)')
    for (const p of g.palaces) {
      f.gap(6)
      f.para(`${p.ko}(${p.hanja}) · ${PALACES.find((x) => x.id === p.id)?.label ?? ''}`, { size: 30, weight: 700, color: '#8a2a22', lead: 1.5 })
      f.para(p.reading, { size: 29 })
      f.note('한마디', p.advice)
      f.gap(10)
    }

    if (r.weak) {
      f.heading('아쉬운 자리', `${r.weak.part} · ${r.weak.name}`)
      f.para(r.weak.minus)
    }

    f.heading('행운')
    f.note('행운의 색', r.lucky.color)
    f.note('행운의 물건', r.lucky.item)

    f.gap(30)
    // 종합 · 새해 바람 · 보완법 — 여러 벌(같은 주인공이 이어 와도 다른 말)
    const sum = [show.sum?.text, show.wish?.text, show.fix?.text].filter(Boolean).join(' ')
    if (sum) { f.heading('종합'); f.para(sum) }
    f.gap(30)
    f.para(r.closing.text, { size: 30, weight: 600, color: DEEP, align: 'center', lead: 1.5 })
    f.para(r.closing.reading, { size: 28, color: SOFT, align: 'center', lead: 1.6 })
    // 보관 안내 줄은 없앰(2026-12-22 사용자 「휴대폰도 없애」)
  }, '관상 감정서', whoOf(g.no, g.total), at)
}

const glyph = (hanja: string | null, at: 0 | 1) => {
  if (!hanja) return null
  const i = (at === 0 ? GAN_HANJA : JI_HANJA).indexOf(hanja[at])
  return i < 0 ? null : { hanja: hanja[at], element: (at === 0 ? GAN_ELEMENT : JI_ELEMENT)[i] }
}

/** 누구 사주인지 — 여럿이 찍으면 휴대폰 한 페이지에 사주가 차례로 나와, 맨 위 생년월일로 자기 것을 찾는다(2026-12-22 사용자 「사주는 생년월일로 구분」). 예전엔 태어난 해만 적었다 */
const birthLabel = (s: GuestSaju) => {
  const b = s.birth
  return `${b.year}년 ${b.month}월 ${b.day}일생${b.calendar === 'lunar' ? `(음력${b.isLeapMonth ? ' 윤달' : ''})` : ''}`
}

/** 사주 한 사람 */
export function renderSajuPhone(s: GuestSaju, at: number): HTMLCanvasElement {
  const v = s.view, luck = sajuLuckyOf(v.yongsin)
  return twice((f) => {
    // 생년월일 · 띠 — 맨 위 크게(여럿이 찍은 팀이 자기 사주를 찾는 자리)
    f.para(birthLabel(s), { size: 50, weight: 800, color: DEEP, align: 'center', lead: 1.3 })
    f.para(`${v.zodiac}띠${s.birth.hourIndex == null ? '' : ` · ${FG_HOURS[s.birth.hourIndex].label}`} · ${v.dayMaster.gan}(${v.dayMaster.hanja}) 일간`, { size: 32, weight: 700, color: SOFT, align: 'center', lead: 1.5 })
    f.gap(26)
    // 여덟 글자 — 시 · 일 · 월 · 년, 오행 색 칸
    const cw = 176, gap = 20, x0 = (W - (cw * 4 + gap * 3)) / 2
    if (f.draw) {
      v.pillars.forEach((p, i) => {
        const x = x0 + i * (cw + gap)
        label(f.ctx, p.label, x + cw / 2, f.y + 18, 24, SOFT, 'center', 2, 600, BODY)
        ;[glyph(p.hanja, 0), glyph(p.hanja, 1)].forEach((g, j) => {
          const y = f.y + 44 + j * (cw + 12)
          f.ctx.save(); round(f.ctx, x, y, cw, cw, 16)
          f.ctx.fillStyle = g ? EL_COLOR[g.element] : 'rgba(122, 90, 76, 0.18)'; f.ctx.fill(); f.ctx.restore()
          label(f.ctx, g?.hanja ?? '모름', x + cw / 2, y + cw / 2 - 8, g ? 92 : 34, g ? '#fffaf0' : SOFT, 'center', 0, 700, BODY)
          if (g) label(f.ctx, `${g.element}(${ELEMENT_HANJA[g.element]})`, x + cw / 2, y + cw - 26, 20, 'rgba(255, 250, 240, 0.85)', 'center', 0, 500, BODY)
        })
      })
    }
    f.gap(44 + cw * 2 + 12 + 40)
    f.para(s.story.keyword, { size: 56, weight: 800, color: DEEP, align: 'center', lead: 1.35 })
    f.para(s.year.title, { size: 34, weight: 600, color: SOFT, align: 'center', lead: 1.5 })

    f.heading('타고난 기운', `${v.dayMaster.gan}(${v.dayMaster.hanja}) · ${v.dayMaster.image}`)
    f.para([s.story.lines[0], s.extra.season, s.nature.good].filter(Boolean).join(' '))
    f.note('아쉬운 점', s.nature.weak)
    if (s.extra.rich || s.extra.lack) {
      f.heading('오행의 짜임', '여덟 글자의 다섯 기운')
      f.para([s.extra.rich, s.extra.lack].filter(Boolean).join(' '))
    }

    f.heading('2027 정미년(丁未年)', s.year.title)
    f.para(s.year.line)
    if (s.extra.zodiac) f.para(s.extra.zodiac, { size: 29 })
    f.note('조심할 점', s.year.caution)

    f.heading('힘이 되는 기운', `${ELEMENT_HANJA[v.yongsin]}(${v.yongsin})`)
    f.para(`${ELEMENT_HANJA[v.yongsin]}(${v.yongsin})의 기운이 힘이 돼요. ${luck.line}`)
    f.note('행운의 색', luck.color)
    f.note('행운의 물건', luck.item)

    f.gap(34)
    f.para(s.extra.wish, { size: 30, weight: 600, color: DEEP, align: 'center', lead: 1.5 })
    if (v.isThreePillar) f.para('태어난 시간을 몰라 여섯 글자로 봤어요', { size: 22, color: SOFT, align: 'center', lead: 1.5 })
    // 「재미로 보는 풀이 · 생년월일 저장 안 함」 줄은 없앰(2026-12-22 사용자 「휴대폰도 없애」)
  }, '사주 풀이', '', at) // 누구 것인지는 카드 맨 위 생년월일로(「생년월일 n번째로 넣은 분」 줄은 없앰, 2026-12-22)
}
