// 「JIMFFLEX」 폰용 세로 결과지(2026-12-20 사용자: 인화본 QR 을 찍으면 「각인의 결과가 다 쭈르륵」) — 한 사람에 한 장, 폭 1080 · 길이는 내용만큼.
// 2026-12-23 사용자 「이 디자인 구려 → 둘 다 영화 티켓, 티켓 종이 질감, 결과 나오는 시간은 늦어지면 안 됨」: 검정 바탕 위 크림색 영화 티켓 한 장.
//   빨간 머리띠(ADMIT ONE) · 큰 제목(검은고딕) · 본문 마루부리 · 정보 한 줄(좌석표처럼) · 뜯는 점선과 반원 홈 · 행운은 뜯는 쪽 · JIMFF 도장.
//   종이 질감은 미리 만든 타일(redfilm/ticket-paper.jpg) 패턴 한 번 — 예전 벨벳 + 입자 여러 겹보다 가볍다. 시안 design-review/jimff-two-review/sheet-redesign
//   관상 — 얼굴 사진 · 주인공 상(제목) · 한 줄 · 빛나는 자리 · 좌석(왼쪽 몇 번) · 풀이 · 새해 한마디 · 행운
//   사주 — 타고난 기운(제목) · 2027년 한 줄 · 생년월일 · 띠 · 태어난 시 · 여덟 글자(나 = 검은 칸) · 2027년 풀이 · 행운
// 저장 페이지(/booth/photo/[token]?v=a|b)가 사람마다 한 장씩 차례로 보여 준다. 얼굴 자리를 바꾸면 ReportList.tsx FACE_BOX 도 같이.

import { OFFICES } from '@/lib/booth/programs/face-reading'
import { sajuLuckyOf } from '@/lib/booth/programs/reading'
import { FG_HOURS } from '@/lib/funground/saju-reading'
import { GAN, GAN_ELEMENT, GAN_HANJA, JI, JI_ELEMENT, JI_HANJA, type Element } from '@/lib/saju'
import { JIMFF_FONT, label, LATIN, printDate, setPaper, ticketPaper } from './jimff-print'
import type { GuestFace, GuestSaju } from './jimff-guests'

type Ctx = CanvasRenderingContext2D

const W = 1080
/** 티켓 바깥(검정) 여백 · 위 여백 · 티켓 안 여백 */
const SIDE = 44
const TOP = 56
const PAD = 56
const TX = SIDE + PAD
const TI = W - TX * 2
const BAND_H = 100
const STUB_H = 328
/** 관상 얼굴 사진 자리 — ReportList.tsx FACE_BOX 가 여기서 얼굴을 오려 바로가기를 만든다 */
export const FACE_PHOTO = { x: TX, y: TOP + BAND_H + 44, w: TI, h: 900, focus: 0.42 }

const BG = '#0c0809'
const PAPER = '#f3e9d6'
const INK = '#231816'
const SOFT = '#7d6a58'
const SUB = '#4a3a30'
const RED = '#b3121f'
const LINE = '#cbb994'
const SANS = `'${JIMFF_FONT}', Pretendard, sans-serif`
const MARU = `'JIMFF Maru', '${JIMFF_FONT}', serif`
const TITLE = `'JIMFF Ticket', '${JIMFF_FONT}', sans-serif`
const HANJA = `'JIMFF Hanja', '${JIMFF_FONT}', serif`
/** 본문 — 휴대폰에서 19px 안팎(어르신 손님, 2026-12-22 사용자) */
const BODY_SIZE = 56
const EL_WORD: Record<Element, string> = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' }

/** 글을 그리거나(draw) 길이만 잰다 — 같은 순서로 두 번 돌려 티켓 길이를 먼저 안다 */
class Flow {
  y: number
  constructor(public ctx: Ctx, public draw: boolean, y: number) { this.y = y }
  gap(n: number) { this.y += n }

  width(text: string, size: number, weight: number, family: string, spacing = 0) {
    const ctx = this.ctx
    ctx.save(); ctx.font = `${weight} ${size}px ${family}`
    ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${spacing}px`
    const w = ctx.measureText(text).width
    ctx.restore()
    return w
  }

  /** 낱말 단위로 줄을 나눈다(한 낱말이 한 줄보다 길면 글자 단위) */
  lines(text: string, size: number, weight: number, maxW: number, family: string): string[] {
    const out: string[] = []
    for (const para of text.split('\n')) {
      let line = ''
      for (const word of para.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word
        if (this.width(next, size, weight, family) <= maxW) { line = next; continue }
        if (line) out.push(line)
        if (this.width(word, size, weight, family) <= maxW) { line = word; continue }
        line = ''
        for (const ch of word) {
          if (this.width(line + ch, size, weight, family) > maxW) { out.push(line); line = ch } else line += ch
        }
      }
      if (line) out.push(line)
    }
    return out
  }

  /** 문단 — 줄 높이 size × lead */
  para(text: string, { size = BODY_SIZE, weight = 400, color = INK, lead = 1.6, family = MARU } = {}) {
    const lh = Math.round(size * lead)
    for (const line of this.lines(text, size, weight, TI, family)) {
      if (this.draw) label(this.ctx, line, TX, this.y + lh / 2, size, color, 'left', 0, weight, family)
      this.y += lh
    }
  }

  /** 빨간 작은 제목 — 「가장 빛나는 자리 · 입」 */
  lab(text: string) {
    if (this.draw) label(this.ctx, text, TX, this.y + 22, 32, RED, 'left', 0.6, 800, SANS)
    this.y += 44
  }

  /** 큰 제목 — 검은고딕, 넘치면 줄이고(110까지) 한자는 옆에 작게. 그래도 넘치면 한자 없이 */
  title(text: string, hanja?: string) {
    let size = 168, side = hanja ? this.width(hanja, 60, 700, HANJA, 4) + 18 : 0
    while (size > 110 && this.width(text, size, 400, TITLE) + side > TI) size -= 4
    if (side && this.width(text, size, 400, TITLE) + side > TI) side = 0
    const lh = Math.round(size * 1.04)
    if (this.draw) {
      const tw = label(this.ctx, text, TX, this.y + lh / 2, size, INK, 'left', 0, 400, TITLE)
      if (side && hanja) label(this.ctx, hanja, TX + tw + 18, this.y + lh * 0.36, 60, RED, 'left', 4, 700, HANJA)
    }
    this.y += lh
  }

  /** 좌석표 같은 정보 한 줄 — 위아래 굵은 줄, 칸 사이 가는 줄 */
  info(cells: [string, string][]) {
    const ctx = this.ctx, y = this.y, h = 142
    const weights = [1.4, 1, 1], sum = weights.reduce((a, b) => a + b, 0)
    if (this.draw) {
      ctx.save(); ctx.fillStyle = INK
      ctx.fillRect(TX, y, TI, 3); ctx.fillRect(TX, y + h - 3, TI, 3)
      let x = TX
      cells.forEach(([head, value], i) => {
        const cw = (TI * weights[i]) / sum
        const left = i ? x + 26 : x
        if (i) { ctx.fillStyle = LINE; ctx.fillRect(x, y + 3, 2, h - 6) }
        label(ctx, head, left, y + 22 + 17, 27, SOFT, 'left', 0, 700, SANS)
        let size = 48
        while (size > 32 && this.width(value, size, 700, MARU) > cw - (left - x) - 10) size -= 2
        label(ctx, value, left, y + 22 + 34 + 6 + 30, size, INK, 'left', 0, 700, MARU)
        x += cw
      })
      ctx.restore()
    }
    this.y += h
  }
}

/** 둥근 네모 길 */
function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 검정 바탕 · 티켓 종이(질감 타일 한 번 + 가장자리 바램) · 빨간 머리띠 · 아래 영문 */
function frame(ctx: Ctx, h: number, ticketH: number, kind: string, at: number) {
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, h)
  const x = SIDE, y = TOP, w = W - SIDE * 2
  ctx.save()
  round(ctx, x, y, w, ticketH, 20); ctx.clip()
  const tile = ticketPaper()
  const pattern = tile ? ctx.createPattern(tile, 'repeat') : null
  if (pattern) pattern.setTransform(new DOMMatrix().translate(x, y))
  ctx.fillStyle = pattern ?? PAPER
  ctx.fillRect(x, y, w, ticketH)
  // 가장자리를 살짝 바래게(오래 둔 표) — 네 변에 옅은 갈색 띠
  const edge = 90, tone = 'rgba(120, 84, 40, 0.2)', none = 'rgba(120, 84, 40, 0)'
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [
    [x, 0, x + edge, 0, x, y, edge, ticketH], [x + w, 0, x + w - edge, 0, x + w - edge, y, edge, ticketH],
    [0, y + ticketH, 0, y + ticketH - edge, x, y + ticketH - edge, w, edge],
  ] as const) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, tone); g.addColorStop(1, none)
    ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh)
  }
  ctx.fillStyle = RED; ctx.fillRect(x, y, w, BAND_H)
  ctx.restore()
  label(ctx, 'ADMIT ONE', TX, y + BAND_H / 2, 26, '#f8efdd', 'left', 7.8, 900, LATIN)
  label(ctx, `${kind} · ${printDate(at)}`, W - TX, y + BAND_H / 2, 34, '#f8efdd', 'right', 0, 800, SANS)
  label(ctx, 'JECHEON INTERNATIONAL MUSIC & FILM FESTIVAL', W / 2, y + ticketH + 40 + 11, 22, '#8b7b6b', 'center', 4.8, 700, LATIN)
}

/** 뜯는 점선 · 양옆 반원 홈 · 행운 둘 · JIMFF 도장 */
function stub(ctx: Ctx, top: number, lucky: [string, string][]) {
  ctx.save()
  ctx.strokeStyle = '#bba985'; ctx.lineWidth = 5; ctx.setLineDash([15, 10])
  ctx.beginPath(); ctx.moveTo(SIDE + 40, top); ctx.lineTo(W - SIDE - 40, top); ctx.stroke()
  ctx.fillStyle = BG
  for (const cx of [SIDE, W - SIDE]) { ctx.beginPath(); ctx.arc(cx, top, 36, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
  let y = top + 44
  lucky.forEach(([head, value], i) => {
    label(ctx, head, TX, y + 17, 28, SOFT, 'left', 0, 700, SANS)
    y += 38
    let size = 54
    ctx.save(); ctx.font = `700 ${size}px ${MARU}`
    while (size > 36 && ctx.measureText(value).width > TI - 260) { size -= 2; ctx.font = `700 ${size}px ${MARU}` }
    ctx.restore()
    label(ctx, value, TX, y + 34, size, INK, 'left', 0, 700, MARU)
    y += 68 + (i < lucky.length - 1 ? 22 : 0)
  })
  // 도장 — 오른쪽 아래, 살짝 돌려 찍은 것처럼
  ctx.save()
  ctx.translate(W - TX - 110, top + 44 + 230 - 110); ctx.rotate((-12 * Math.PI) / 180); ctx.globalAlpha = 0.88
  ctx.strokeStyle = RED; ctx.lineWidth = 6
  ctx.beginPath(); ctx.arc(0, 0, 107, 0, Math.PI * 2); ctx.stroke()
  label(ctx, 'JIMFF', 0, -12, 58, RED, 'center', 0, 400, TITLE)
  label(ctx, '2027', 0, 36, 20, RED, 'center', 4, 900, LATIN)
  ctx.restore()
}

/** 그리기 두 번(길이 재기 → 그리기) */
function twice(content: (f: Flow) => void, kind: string, lucky: [string, string][], at: number): HTMLCanvasElement {
  const start = TOP + BAND_H
  const probe = document.createElement('canvas')
  probe.width = W; probe.height = 10
  setPaper(W, 10)
  const measure = new Flow(probe.getContext('2d')!, false, start)
  content(measure)
  probe.width = probe.height = 0
  const perf = measure.y + 16
  const ticketH = perf + STUB_H - TOP
  const h = TOP + ticketH + 126
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = h
  setPaper(W, h)
  const ctx = canvas.getContext('2d')!
  frame(ctx, h, ticketH, kind, at)
  content(new Flow(ctx, true, start))
  stub(ctx, perf, lucky)
  return canvas
}

function cover(ctx: Ctx, pic: HTMLCanvasElement, x: number, y: number, w: number, h: number, focus: number) {
  const s = Math.max(w / pic.width, h / pic.height), dw = pic.width * s, dh = pic.height * s
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pic, x + (w - dw) / 2, y + (h - dh) * focus, dw, dh)
  ctx.restore()
  ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); ctx.restore()
}

/** 문장들 */
const sentenceList = (text: string | undefined) => ((text ?? '').match(/[^.!?]+[.!?]+/g) ?? [text ?? '']).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean)

/** 관상 한 사람 */
export function renderFacePhone(g: GuestFace, at: number): HTMLCanvasElement {
  const r = g.report, hero = r.hero, show = g.show
  const heroRow = show.rows.find((x) => x.key === `face-${hero.office}`)
  const said = sentenceList(heroRow?.text ?? hero.reading)
  // 첫 문장은 제목 아래 한 줄(포스터 카피처럼), 나머지 둘까지 풀이. 한 문장뿐이면 한 줄은 상 이름 설명
  // 둘째 문장이 「그래서 · 그러니」로 이으면 앞 문장이 위로 올라가 끊기므로 이음말은 뗀다
  const rest = said.slice(1, 3).join(' ').replace(/^(그래서|그러니까|그러니|그만큼|덕분에)\s+/, '')
  const [tagline, body] = said.length > 1 ? [said[0], rest] : [show.title ?? hero.title, said.join(' ')]
  const part = OFFICES[hero.office].part
  const wish = sentenceList(show.wish?.text ?? hero.tip)[0]?.replace(/^(그래서|그러니까|그러니)\s+/, '')
  return twice((f) => {
    if (f.draw) cover(f.ctx, g.photo, FACE_PHOTO.x, FACE_PHOTO.y, FACE_PHOTO.w, FACE_PHOTO.h, FACE_PHOTO.focus)
    f.y = FACE_PHOTO.y + FACE_PHOTO.h
    f.gap(56)
    f.lab('주연의 얼굴')
    f.gap(6)
    f.title(hero.type?.ko ?? hero.label, hero.type?.hanja)
    if (tagline) { f.gap(18); f.para(tagline, { size: 52, weight: 700, color: SUB, lead: 1.4 }) }
    f.gap(44)
    f.info([['빛나는 자리', part], ['좌석', g.total > 1 ? `왼쪽 ${g.no}번` : '단독'], ['상영', '2027년']])
    f.gap(50)
    if (body) { f.lab(`가장 빛나는 자리 · ${part}`); f.gap(12); f.para(body); f.gap(40) }
    if (wish) { f.lab('새해 한마디'); f.gap(12); f.para(wish) }
  }, '관상 풀이', [['행운의 색', r.lucky.color], ['행운의 물건', r.lucky.item]], at)
}

const glyph = (hanja: string | null, at: 0 | 1) => {
  if (!hanja) return null
  const i = (at === 0 ? GAN_HANJA : JI_HANJA).indexOf(hanja[at])
  return i < 0 ? null : { hanja: hanja[at], ko: (at === 0 ? GAN : JI)[i], element: (at === 0 ? GAN_ELEMENT : JI_ELEMENT)[i] }
}

/** 사주 한 사람 — 여럿이 찍으면 휴대폰 한 페이지에 사주가 차례로 나와, 생년월일로 자기 것을 찾는다(2026-12-22 사용자 「사주는 생년월일로 구분」) */
export function renderSajuPhone(s: GuestSaju, at: number): HTMLCanvasElement {
  const v = s.view, luck = sajuLuckyOf(v.yongsin), b = s.birth
  const year = s.year.title.endsWith('해') ? `2027년은 ${s.year.title}` : `2027년 · ${s.year.title}`
  const born = `생년월일${b.calendar === 'lunar' ? ` · 음력${b.isLeapMonth ? ' 윤달' : ''}` : ''}`
  return twice((f) => {
    f.gap(56)
    f.lab('타고난 기운')
    f.gap(6)
    f.title(s.story.keyword)
    f.gap(18)
    f.para(year, { size: 50, weight: 700, color: SUB, lead: 1.4 })
    f.gap(44)
    f.info([[born, `${b.year}. ${b.month}. ${b.day}`], ['띠', `${v.zodiac}띠`], ['태어난 시', b.hourIndex == null ? '모름' : FG_HOURS[b.hourIndex].label]])
    f.gap(44)
    // 여덟 글자 — 시 · 일 · 월 · 년, 먹색 칸 · 나를 뜻하는 글자(일간)만 검게
    const gap = 18, cw = (TI - gap * 3) / 4, ch = 161
    if (f.draw) {
      const ctx = f.ctx
      v.pillars.forEach((p, i) => {
        const x = TX + i * (cw + gap)
        label(ctx, p.label.slice(0, 1), x + cw / 2, f.y + 17, 28, SOFT, 'center', 0, 700, SANS)
        ;[glyph(p.hanja, 0), glyph(p.hanja, 1)].forEach((g, j) => {
          const y = f.y + 48 + j * (ch + gap)
          const me = g && j === 0 && p.label.startsWith('일')
          ctx.save()
          if (me) { ctx.fillStyle = INK; ctx.fillRect(x, y, cw, ch) }
          ctx.strokeStyle = g ? INK : SOFT; ctx.lineWidth = 3
          if (!g) ctx.setLineDash([10, 8])
          ctx.strokeRect(x + 1.5, y + 1.5, cw - 3, ch - 3)
          ctx.restore()
          if (!g) { label(ctx, '모름', x + cw / 2, y + ch / 2, 34, SOFT, 'center', 0, 700, SANS); return }
          label(ctx, g.hanja, x + cw / 2, y + 16 + 50, 92, me ? PAPER : INK, 'center', 0, 700, HANJA)
          label(ctx, `${g.ko} · ${EL_WORD[g.element]}`, x + cw / 2, y + 16 + 97 + 18, 28, me ? '#d8c8b0' : '#5a4a40', 'center', 0, 700, SANS)
        })
      })
    }
    f.gap(48 + ch * 2 + gap)
    f.gap(16)
    if (f.draw) label(f.ctx, '검은 칸이 나를 뜻하는 글자예요', TX, f.y + 17, 28, SOFT, 'left', 0, 600, SANS)
    f.gap(34)
    if (v.isThreePillar) { f.gap(6); if (f.draw) label(f.ctx, '태어난 시간을 몰라 여섯 글자로 봤어요', TX, f.y + 17, 28, SOFT, 'left', 0, 600, SANS); f.gap(34) }
    f.gap(50)
    f.lab('2027년 정미년')
    f.gap(12)
    f.para(sentenceList(s.year.line).slice(0, 2).join(' '))
  }, '사주 풀이', [['행운의 색', luck.color], ['행운의 물건', luck.item]], at)
}
