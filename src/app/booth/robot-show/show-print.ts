'use client'

// SBS 로봇 쇼 결과 인화 원판 — 4×6 세로(1200×1800, 300dpi). 2026-12-13 사용자: 「출력까지 되는 거지? 출력하기 버튼이 안 보여」
// 화면 결과 장과 같은 차림(한지 · 궁서 제목 · 붉은 번호)으로 한 장에: 위는 사진(번호 찍은 얼굴 · 손 / AI 사진 / 시대여행 네 칸) + 종합,
// 아래는 부위마다 「생김새 → 그래서」 와 아쉬운 점. 글이 길면 아래 칸 글씨만 줄인다. 그림 생성 없음 · QR 없음(사진은 저장하지 않는다).

import type { ShowKind, ShowResult } from '@/lib/booth/robot-show/reading'

export const SHOW_PRINT_W = 1200
export const SHOW_PRINT_H = 1800

export type MarkSpot = { n: number; x: number; y: number; ax?: number; ay?: number; ghost?: boolean }
/** 부위 선 — 번호 n 의 줄(들). color 는 손금 네 줄의 id(잰 선의 색) */
export type MarkFeat = { n: number; paths: { pts: { x: number; y: number }[]; closed: boolean }[]; color?: string }
export type MarkLayout = { W: number; H: number; box: { x: number; y: number; w: number; h: number }; meet: boolean; r: number; spots: MarkSpot[]; feats: MarkFeat[] }

export interface ShowPrintInput {
  kind: ShowKind
  title: string
  result: ShowResult
  /** 찍은 사진(관상 · 손금은 번호를 찍는다) */
  canvas: HTMLCanvasElement
  url: string
  /** 번호 자리(관상 · 손금 — AI 사진이 없을 때) */
  marks?: MarkLayout
  /** AI 사진 — 아이돌 · 관상 초상 한 장, 시대여행 10 · 20 · 30년 뒤 세 장 */
  images: string[] | null
}

type Ctx = CanvasRenderingContext2D
const ART = '/assets/booth-programs/robot-show'
const FIRST = '#4d3b2a' // 첫인상 줄
const INK = '#2a1f16', MUTE = '#7d6a55', CREAM = '#fff3d6'
const ACCENT: Record<ShowKind, string> = { face: '#6e1d12', palm: '#6e1d12', idol: '#8a1f6a', later: '#1f5e5b' }
const LINE_COLOR: Record<string, string> = { life: '#e0483a', head: '#3d8bfd', heart: '#f06ab0', fate: '#f0c040' }

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image()
    if (!src.startsWith('data:') && !src.startsWith('blob:')) image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })
}

/** 화면에서 쓰는 글꼴 그대로(궁서 · 고운바탕) — .sh 의 CSS 변수에서 읽는다 */
async function showFonts(): Promise<{ gung: string; serif: string }> {
  const root = document.querySelector('.sh')
  const css = root ? getComputedStyle(root) : null
  const gung = css?.getPropertyValue('--gung').trim() || "'Gungsuh', serif"
  const serif = css?.getPropertyValue('--serif').trim() || "'Nanum Myeongjo', serif"
  await Promise.all([`40px ${gung}`, `40px ${serif}`, `700 40px ${serif}`].map((f) => document.fonts?.load(f, '관상가A1').catch(() => undefined)))
  return { gung, serif }
}

/** 문장 나누기 — 온점 · 물음표 · 느낌표 뒤 */
export function splitSentences(t: string): string[] {
  // 「종합하면!」처럼 아주 짧은 말은 다음 문장과 한 덩이로(혼자 한 줄을 차지하지 않게)
  const out: string[] = []
  let carry = ''
  for (const x of t.split(/(?<=[.!?])\s+/).filter(Boolean)) {
    const cur = carry ? `${carry} ${x}` : x
    if (cur.length < 10) { carry = cur; continue }
    out.push(cur); carry = ''
  }
  if (carry) { if (out.length) out[out.length - 1] += ` ${carry}`; else out.push(carry) }
  return out
}

/** 화면과 같은 줄바꿈 — 문장이 줄 끝 남은 자리에 다 안 들어가면 새 줄에서 시작하고, 문장 안은 낱말 단위 */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = []
  for (const sent of splitSentences(text)) {
    const last = out[out.length - 1]
    if (last != null && ctx.measureText(`${last} ${sent}`).width <= width) { out[out.length - 1] = `${last} ${sent}`; continue }
    out.push(...wrapWords(ctx, sent, width))
  }
  return out
}

/** 한국어 줄바꿈 — 띄어쓰기 단위(keep-all), 한 낱말이 넘치면 글자 단위 */
function wrapWords(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= width) { line = next; continue }
    if (line) out.push(line)
    if (ctx.measureText(word).width <= width) { line = word; continue }
    line = ''
    for (const ch of word) {
      if (ctx.measureText(line + ch).width > width && line) { out.push(line); line = ch } else line += ch
    }
  }
  if (line) out.push(line)
  return out
}

/** 그림을 칸에 꽉 채워(cover) 그린다 */
function cover(ctx: Ctx, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height)
  const sw = w / s, sh = h / s
  ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h)
}

function frameCell(ctx: Ctx, x: number, y: number, w: number, h: number, pad = 10) {
  ctx.save()
  ctx.shadowColor = 'rgba(60, 40, 10, .28)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 10
  ctx.fillStyle = '#fbf6ea'
  ctx.fillRect(x - pad, y - pad, w + pad * 2, h + pad * 2)
  ctx.restore()
  ctx.strokeStyle = 'rgba(110, 29, 18, .45)'; ctx.lineWidth = 2
  ctx.strokeRect(x - pad - 1, y - pad - 1, w + pad * 2 + 2, h + pad * 2 + 2)
}

/** 점들을 부드러운 곡선으로(화면의 smoothPath 와 같다) */
function tracePath(ctx: Ctx, pts: { x: number; y: number }[], closed: boolean) {
  ctx.beginPath()
  if (pts.length < 2) return
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => [(a.x + b.x) / 2, (a.y + b.y) / 2] as const
  if (closed) {
    ctx.moveTo(...mid(pts[pts.length - 1], pts[0]))
    pts.forEach((p, i) => ctx.quadraticCurveTo(p.x, p.y, ...mid(p, pts[(i + 1) % pts.length])))
    ctx.closePath()
    return
  }
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, ...mid(pts[i], pts[i + 1]))
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
}

/** 찍은 사진 + 부위 선 + 번호 — 화면의 PhotoMarks 와 같은 자리(관상은 번호만) */
function drawMarked(ctx: Ctx, input: ShowPrintInput, m: MarkLayout, x: number, y: number, w: number, h: number, serif: string) {
  const { box, r } = m
  const s = m.meet ? Math.min(w / box.w, h / box.h) : Math.max(w / box.w, h / box.h)
  const ox = x + w / 2 - (box.x + box.w / 2) * s, oy = y + h / 2 - (box.y + box.h / 2) * s
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.fillStyle = '#2a2620'; ctx.fillRect(x, y, w, h)
  ctx.translate(ox, oy); ctx.scale(s, s)
  ctx.drawImage(input.canvas, 0, 0, m.W, m.H)
  // 부위 선 — 화면과 같은 이목구비 · 손바닥 둘레 · 손금 네 줄(종이에서는 모두 또렷하게).
  // 관상 인쇄본은 얼굴 위 선(이목구비 둘레 · 번호를 잇는 선)을 긋지 않고 번호만(2026-12-15 사용자: 「출력본에서 얼굴 위에 있는 선을 없애라」) — 화면은 그대로
  const lines = input.kind !== 'face'
  if (lines) {
    ctx.save()
    ctx.beginPath(); ctx.rect(0, 0, m.W, m.H); ctx.clip()
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.shadowColor = 'rgba(0, 0, 0, .6)'; ctx.shadowBlur = 4 / s
    for (const f of m.feats) {
      ctx.strokeStyle = f.color ? LINE_COLOR[f.color] ?? CREAM : CREAM
      ctx.lineWidth = f.color ? r / 2.6 : r / 3.6
      for (const p of f.paths) { tracePath(ctx, p.pts, p.closed); ctx.stroke() }
    }
    ctx.restore()
    ctx.strokeStyle = CREAM; ctx.globalAlpha = 0.85; ctx.lineWidth = 2.5 / s
    for (const sp of m.spots) if (sp.ax != null && sp.ay != null) { ctx.beginPath(); ctx.moveTo(sp.ax, sp.ay); ctx.lineTo(sp.x, sp.y); ctx.stroke() }
  }
  ctx.globalAlpha = 1
  for (const sp of m.spots) {
    ctx.save()
    ctx.shadowColor = 'rgba(0, 0, 0, .45)'; ctx.shadowBlur = 6 / s; ctx.shadowOffsetY = 3 / s
    ctx.beginPath(); ctx.arc(sp.x, sp.y, r * 0.8, 0, Math.PI * 2)
    ctx.fillStyle = '#8f2a1c'; ctx.globalAlpha = sp.ghost ? 0.7 : 1; ctx.fill()
    ctx.restore()
    ctx.save()
    ctx.beginPath(); ctx.arc(sp.x, sp.y, r * 0.8, 0, Math.PI * 2)
    ctx.strokeStyle = CREAM; ctx.lineWidth = 4 / s
    if (sp.ghost) ctx.setLineDash([r / 3, r / 4.2])
    ctx.stroke()
    ctx.restore()
    ctx.fillStyle = CREAM; ctx.font = `700 ${r * 1.05}px ${serif}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText(String(sp.n), sp.x, sp.y + r * 0.06)
  }
  ctx.restore()
}

/** 시대여행 — 오늘 · 10 · 20 · 30년 뒤 네 칸 */
async function drawLater(ctx: Ctx, input: ShowPrintInput, x: number, y: number, w: number, h: number, serif: string) {
  const cells = [{ src: input.url, label: '오늘' }, ...[10, 20, 30].map((yr, i) => ({ src: input.images?.[i] ?? '', label: `${yr}년 뒤` }))]
  const g = 14, cw = (w - g) / 2, ch = (h - g) / 2 // 오늘 · 10 / 20 · 30년 뒤
  const imgs = await Promise.all(cells.map((c) => (c.src ? loadImage(c.src) : Promise.resolve(null))))
  // 못 만든 해 — 빈칸 대신 가장 가까운 해의 사진(화면과 같다, 검토 S1-13)
  const years = [0, 10, 20, 30]
  cells.forEach((c, i) => {
    const cx = x + (i % 2) * (cw + g), cy = y + Math.floor(i / 2) * (ch + g)
    const alt = imgs[i] ? i : years.map((_, j) => j).filter((j) => imgs[j]).sort((a, b) => Math.abs(years[a] - years[i]) - Math.abs(years[b] - years[i]) || years[b] - years[a])[0]
    const img = alt == null ? null : imgs[alt]
    const label = alt == null || alt === i ? c.label : `${c.label} 대신 ${cells[alt].label}`
    ctx.fillStyle = '#ddd2bd'; ctx.fillRect(cx, cy, cw, ch)
    if (img) cover(ctx, img, cx, cy, cw, ch)
    const grad = ctx.createLinearGradient(0, cy + ch - 70, 0, cy + ch)
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,.6)')
    ctx.fillStyle = grad; ctx.fillRect(cx, cy + ch - 70, cw, 70)
    ctx.fillStyle = '#fff'; ctx.font = `700 ${label === c.label ? 28 : 21}px ${serif}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
    ctx.fillText(label, cx + cw / 2, cy + ch - 16)
  })
}

type Block = { font: string; color: string; lines: string[]; lh: number; before: number; head?: { num?: number; name: string; tag: string } }

/** 결과 한 장을 4×6 인화 원판(JPEG data URL)으로 */
export async function renderShowPrint(input: ShowPrintInput): Promise<string> {
  const { gung, serif } = await showFonts()
  const canvas = document.createElement('canvas')
  canvas.width = SHOW_PRINT_W; canvas.height = SHOW_PRINT_H
  const ctx = canvas.getContext('2d')!
  const W = SHOW_PRINT_W, H = SHOW_PRINT_H
  const accent = ACCENT[input.kind]
  const { result } = input

  // 바탕 — 화면 결과 장의 한지(가운데를 세로로)
  ctx.fillStyle = '#f6eedb'; ctx.fillRect(0, 0, W, H)
  const paper = await loadImage(`${ART}/sheet.jpg`)
  if (paper) cover(ctx, paper, 0, 0, W, H)
  ctx.strokeStyle = 'rgba(110, 29, 18, .35)'; ctx.lineWidth = 2
  ctx.strokeRect(40, 40, W - 80, H - 80)
  ctx.lineWidth = 1; ctx.strokeRect(50, 50, W - 100, H - 100)

  // 머리 — 제목 · 날짜
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = accent; ctx.font = `64px ${gung}`
  ctx.fillText(input.title, W / 2, 148)
  const d = new Date()
  ctx.fillStyle = MUTE; ctx.font = `26px ${serif}`
  ctx.fillText(`${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}`, W / 2, 194)

  // 아래 풀이 칸부터 잰다 — 관상 · 손금은 글이 많아(생김새 → 법칙 → 그래서 + 아쉬운 점) 이름을 왼쪽 칸에 세우고(side),
  // 그래도 넘치면 사진 칸을 낮추고, 마지막으로 글씨를 줄인다. 종이 밖으로 넘치는 일은 없게(2026-12-13)
  const bx = 100, bw = W - 200, bBottom = H - 116
  const side = result.rows.some((row) => row.law)
  // 시대여행 — 종합이 없어 사진 네 장을 종이 너비로 크게(4:3), 아래에 해마다 한 줄(2026-12-13)
  const later = input.kind === 'later'
  const sideW = 210
  const layout = (k: number): { blocks: Block[]; height: number } => {
    const fs = 30 * k, lh = fs * (side ? 1.45 : 1.5)
    const textW = side ? bw - sideW : later ? bw : bw - 64 * k
    const blocks: Block[] = []
    if (result.first) {
      ctx.font = `italic ${fs}px ${serif}`
      blocks.push({ font: ctx.font, color: FIRST, lines: wrap(ctx, result.first.text, bw - 24), lh, before: 0 })
    }
    result.rows.forEach((row, i) => {
      // 인화는 원래 풀이 세 문장 그대로(생김새 → 그 자리를 보는 법칙 → 그래서)
      const main = row.sayText?.length ? [row.sayText[0], row.law, ...row.sayText.slice(1)].filter(Boolean).join(' ') : row.text
      ctx.font = `${fs}px ${serif}`
      blocks.push({ font: ctx.font, color: INK, lines: wrap(ctx, main, textW), lh, before: side ? (blocks.length ? 22 * k : 0) : (blocks.length ? 22 : 0) * k + 50 * k, head: { num: later ? undefined : i + 1, name: row.name, tag: row.tag } })
      if (row.minus) {
        ctx.font = `${fs * 0.92}px ${serif}`
        blocks.push({ font: ctx.font, color: '#6b5a48', lines: wrap(ctx, row.minus.text, textW), lh: lh * 0.92, before: side ? 0 : 4 * k })
      }
    })
    return { blocks, height: blocks.reduce((a, b) => a + b.before + b.lines.length * b.lh, 0) }
  }
  // 사진 칸(3:4)
  const px = 100, py = 250
  const topOf = (h: number) => py + h + (input.images?.length ? 80 : 46)
  let ph = later ? 760 : 600, k = 1, plan = layout(k)
  const fits = () => plan.height <= bBottom - topOf(ph) - 30
  search: for (ph of side ? [600, 540, 480, 440, 400] : [ph]) {
    for (k = 1; k >= (side ? 0.72 : 0.62); k -= 0.02) { plan = layout(k); if (fits()) break search }
  }
  while (!fits() && k > 0.4) { k -= 0.01; plan = layout(k) }
  const pw = later ? bw : ph * 0.75
  frameCell(ctx, px, py, pw, ph)
  if (input.kind === 'later' && input.images) await drawLater(ctx, input, px, py, pw, ph, serif)
  else if (input.images?.[0]) {
    const img = await loadImage(input.images[0])
    ctx.fillStyle = '#ddd2bd'; ctx.fillRect(px, py, pw, ph)
    if (img) cover(ctx, img, px, py, pw, ph)
  } else if (input.marks) drawMarked(ctx, input, input.marks, px, py, pw, ph, serif)
  else cover(ctx, input.canvas, px, py, pw, ph)
  if (input.images?.length) {
    ctx.fillStyle = MUTE; ctx.font = `22px ${serif}`; ctx.textAlign = 'center'
    ctx.fillText(input.kind === 'later' ? 'AI가 상상해 만든 미래 사진이에요' : 'AI가 상상해 만든 사진이에요', px + pw / 2, py + ph + 50)
  }

  // 오른쪽 — 종합 별명 · 종합 풀이 · 새해 바람(넘치면 글씨를 줄인다). 시대여행은 없다
  if (result.title && result.sum) {
  const rx = px + pw + 60, rw = W - 100 - rx, rTop = 262, rBottom = py + ph + 12
  ctx.textAlign = 'left'
  ctx.fillStyle = MUTE; ctx.font = `26px ${serif}`
  ctx.fillText('종합', rx, rTop + 26)
  // 별명은 한 줄로(42px 까지 줄인다) — 그래도 길면 두 줄. 여는 낫표만 왼쪽으로 내민다
  let fsT = 54, titleLines: string[] = []
  for (; fsT >= 42; fsT -= 2) { ctx.font = `${fsT}px ${gung}`; titleLines = wrap(ctx, `「${result.title}」`, rw + fsT * 0.35); if (titleLines.length === 1) break }
  if (titleLines.length > 1) { fsT = 44; ctx.font = `${fsT}px ${gung}`; titleLines = wrap(ctx, `「${result.title}」`, rw + fsT * 0.35) }
  ctx.fillStyle = accent
  let ty = rTop + 40
  titleLines.forEach((l, i) => { ty += fsT * 1.2; ctx.fillText(l, rx - (i ? 0 : fsT * 0.35), ty) })
  ty += 24
  ctx.fillStyle = 'rgba(110, 29, 18, .3)'; ctx.fillRect(rx, ty, 80, 3)
  ty += 18
  const sumText = [result.sum, result.wish, result.fix].flatMap((x) => (x ? [x.text] : []))
  let fsS = 30, sumLines: string[][] = []
  for (; fsS >= 20; fsS -= 1) {
    ctx.font = `600 ${fsS}px ${serif}`
    sumLines = sumText.map((t) => wrap(ctx, t, rw))
    const hh = sumLines.reduce((a, ls) => a + ls.length * fsS * 1.55, 0) + fsS * 0.6
    if (ty + hh <= rBottom) break
  }
  ctx.fillStyle = INK; ctx.font = `600 ${fsS}px ${serif}`
  sumLines.forEach((ls, i) => {
    if (i) ty += fsS * 0.6
    for (const l of ls) { ty += fsS * 1.55; ctx.fillText(l, rx, ty - fsS * 0.35) }
  })
  }

  // 아래 — 첫인상 · 부위마다(번호 · 이름 · 한자 이름 → 풀이 → 아쉬운 점)
  const bTop = topOf(ph)
  ctx.fillStyle = 'rgba(110, 29, 18, .3)'; ctx.fillRect(bx, bTop, bw, 2)
  let by = bTop + 30
  for (const b of plan.blocks) {
    by += b.before
    let indent = 0
    if (b.head && side) {
      // 왼쪽 칸 — 붉은 번호 · 궁서 이름, 그 아래 한자 이름(칸보다 길면 줄인다)
      const rr = 19, cy = by + b.lh * 0.5
      ctx.beginPath(); ctx.arc(bx + rr, cy, rr, 0, Math.PI * 2); ctx.fillStyle = '#8f2a1c'; ctx.fill()
      ctx.fillStyle = CREAM; ctx.font = `700 22px ${serif}`; ctx.textAlign = 'center'
      ctx.fillText(String(b.head.num), bx + rr, cy + 8)
      ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `30px ${gung}`
      ctx.fillText(b.head.name, bx + rr * 2 + 10, cy + 10)
      let ft = 21
      for (; ft > 15; ft--) { ctx.font = `${ft}px ${gung}`; if (ctx.measureText(b.head.tag).width <= sideW - 16) break }
      ctx.fillStyle = accent; ctx.fillText(b.head.tag, bx, cy + 44)
      indent = sideW
    } else if (b.head) {
      // 머리 줄 — 붉은 번호 · 궁서 이름 · 한자 이름
      const hy = by - 12 * k, rr = b.head.num ? 22 * k : 0
      const hx = rr ? bx + rr * 2 + 14 * k : bx
      if (b.head.num) {
      ctx.beginPath(); ctx.arc(bx + rr, hy - rr * 0.55, rr, 0, Math.PI * 2); ctx.fillStyle = '#8f2a1c'; ctx.fill()
      ctx.fillStyle = CREAM; ctx.font = `700 ${26 * k}px ${serif}`; ctx.textAlign = 'center'
      ctx.fillText(String(b.head.num), bx + rr, hy - rr * 0.55 + 9 * k)
      }
      ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `${36 * k}px ${gung}`
      ctx.fillText(b.head.name, hx, hy)
      const nw = ctx.measureText(b.head.name).width
      ctx.fillStyle = accent; ctx.font = `${28 * k}px ${gung}`
      ctx.fillText(b.head.tag, hx + 16 * k + nw, hy)
      indent = rr ? 64 * k : 0
    } else if (b.color !== FIRST) indent = side ? sideW : 64 * k
    else indent = 24
    if (b.color === FIRST) { ctx.fillStyle = 'rgba(143, 42, 28, .5)'; ctx.fillRect(bx, by, 4, b.lines.length * b.lh) }
    ctx.font = b.font; ctx.fillStyle = b.color; ctx.textAlign = 'left'
    for (const l of b.lines) { by += b.lh; ctx.fillText(l, bx + indent, by - b.lh * 0.28) }
  }

  // 발 — 재미로 보는 풀이
  ctx.textAlign = 'center'; ctx.fillStyle = MUTE; ctx.font = `22px ${serif}`
  ctx.fillText('재미로 보는 풀이예요 · 로봇이 읽어 드렸어요', W / 2, H - 76)
  return canvas.toDataURL('image/jpeg', 0.92)
}
