// TAROT! 영상판 — 휴대폰으로 받는 카드 그림(1080 폭)과 영수증 맨 위 도장(세 장을 나란히). 역방향 카드는 실제처럼 거꾸로 놓는다.

import type { KioskLang } from '@/lib/kiosk/i18n'
import type { ProgramText } from '@/lib/kiosk/program-i18n'
import { TAROT_DECK, tarotArtSrc } from '@/lib/kiosk/tarot-deck'
import type { TarotAnalysisResult } from '@/types/analysis'
import { canvasBlob, fillLines, fontsReady, kxFontFamily, loadImage, makeCanvas, roundRect, wrapLines } from '@/app/kiosk/experience/kx-canvas'

/** 원화 비율(350×600) */
const ART_RATIO = 600 / 350

function drawArt(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, w: number, reversed: boolean) {
  const h = w * ART_RATIO
  ctx.save()
  ctx.translate(x + w / 2, y + h / 2)
  if (reversed) ctx.rotate(Math.PI)
  ctx.drawImage(image, -w / 2, -h / 2, w, h)
  ctx.restore()
}

/** 영수증 도장 — 뽑은 카드 세 장을 나란히 놓은 그림(data: 주소) */
export async function tarotStamp(result: TarotAnalysisResult): Promise<string | null> {
  try {
    const arts = await Promise.all(result.tarotSpread.cards.map((card) => loadImage(tarotArtSrc(card.id))))
    const w = 250, gap = 24, h = Math.round(w * ART_RATIO)
    const [canvas, ctx] = makeCanvas(w * 3 + gap * 2, h)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, h)
    arts.forEach((art, i) => drawArt(ctx, art, i * (w + gap), 0, w, result.tarotSpread.cards[i].reversed))
    return canvas.toDataURL('image/jpeg', 0.92)
  } catch (error) {
    console.error('[kiosk] 타로 카드 그림을 불러오지 못했습니다:', error)
    return null
  }
}

/** 휴대폰으로 받는 결과 — 카드 세 장 · 한 줄 · 카드마다 풀이 · 흐름 · 조언 */
export async function drawTarotShare(result: TarotAnalysisResult, px: ProgramText, lang: KioskLang): Promise<Blob> {
  const tx = px.tarot
  const { tarotSpread: spread, tarotReading: reading } = result
  const family = kxFontFamily()
  await fontsReady(`800 40px ${family}`, `500 32px ${family}`)
  const arts = await Promise.all(spread.cards.map((card) => loadImage(tarotArtSrc(card.id)).catch(() => null)))
  const W = 1080, pad = 72, inner = W - pad * 2, box = 44
  const cardW = 288, cardGap = (inner - cardW * 3) / 2, cardH = Math.round(cardW * ART_RATIO)
  const ink = '#f7f0ff', soft = '#c9b8dc', gold = '#ead9a6'
  const measure = makeCanvas(W, 10)[1]
  const lines = (font: string, text: string, width: number) => { measure.font = font; return wrapLines(measure, text, width) }
  const headline = lines(`800 50px ${family}`, reading.headline, inner)
  const question = spread.question ? lines(`500 30px ${family}`, `“${spread.question}”`, inner) : []
  const cards = spread.cards.map((card, i) => ({
    label: `${tx.positions[card.position].label} · ${TAROT_DECK[card.id].names[lang]} · ${card.reversed ? tx.reversed : tx.upright}`,
    title: lines(`800 38px ${family}`, reading.cards[i]?.title ?? '', inner - box * 2),
    body: lines(`500 31px ${family}`, reading.cards[i]?.reading ?? '', inner - box * 2),
  }))
  const flow = lines(`500 32px ${family}`, reading.flow, inner)
  const advice = reading.advice.map((line) => lines(`500 32px ${family}`, line, inner - 46))
  const cardBox = (c: (typeof cards)[number]) => 40 + 40 + 14 + c.title.length * 52 + 10 + c.body.length * 47 + 34
  const H = 250 + question.length * 44 + headline.length * 68 + 50 + cardH + 76 + 40
    + cards.reduce((sum, c) => sum + cardBox(c) + 24, 0) + 90 + flow.length * 50 + 100 + advice.reduce((sum, l) => sum + l.length * 48 + 16, 0) + 130
  const [canvas, ctx] = makeCanvas(W, H)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#2a1d44'); sky.addColorStop(0.45, '#3f2b58'); sky.addColorStop(1, '#241838')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'top'
  ctx.fillStyle = gold
  ctx.font = `900 62px Impact, ${family}`
  ctx.fillText('TAROT!', pad, 74)
  ctx.fillStyle = soft
  ctx.font = `600 30px ${family}`
  ctx.fillText(tx.topics[spread.topic].label, pad, 156)
  let y = 222
  if (question.length) { ctx.font = `500 30px ${family}`; y = fillLines(ctx, question, pad, y, 44) + 12 }
  ctx.fillStyle = ink
  ctx.font = `800 50px ${family}`
  y = fillLines(ctx, headline, pad, y, 68) + 44
  spread.cards.forEach((card, i) => {
    const x = pad + i * (cardW + cardGap), art = arts[i]
    ctx.save()
    roundRect(ctx, x, y, cardW, cardH, 16)
    ctx.fillStyle = '#faf6ed'
    ctx.fill()
    ctx.clip()
    if (art) drawArt(ctx, art, x, y, cardW, card.reversed)
    ctx.restore()
    ctx.fillStyle = gold
    ctx.font = `700 28px ${family}`
    ctx.textAlign = 'center'
    ctx.fillText(tx.positions[card.position].label, x + cardW / 2, y + cardH + 20)
    ctx.textAlign = 'left'
  })
  y += cardH + 76 + 30
  for (const card of cards) {
    const h = cardBox(card)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)'
    roundRect(ctx, pad, y, inner, h, 28)
    ctx.fill()
    ctx.fillStyle = gold
    ctx.font = `700 28px ${family}`
    ctx.fillText(card.label, pad + box, y + 40, inner - box * 2)
    ctx.fillStyle = ink
    ctx.font = `800 38px ${family}`
    let ty = fillLines(ctx, card.title, pad + box, y + 94, 52) + 10
    ctx.fillStyle = '#e4d8f0'
    ctx.font = `500 31px ${family}`
    ty = fillLines(ctx, card.body, pad + box, ty, 47)
    y += h + 24
  }
  y += 26
  ctx.fillStyle = gold
  ctx.font = `800 32px ${family}`
  ctx.fillText(tx.flowTitle, pad, y)
  ctx.fillStyle = ink
  ctx.font = `500 32px ${family}`
  y = fillLines(ctx, flow, pad, y + 56, 50) + 40
  ctx.fillStyle = gold
  ctx.font = `800 32px ${family}`
  ctx.fillText(tx.adviceTitle, pad, y)
  y += 58
  advice.forEach((l) => {
    ctx.fillStyle = gold
    ctx.beginPath(); ctx.arc(pad + 10, y + 20, 6, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = ink
    ctx.font = `500 32px ${family}`
    y = fillLines(ctx, l, pad + 40, y, 48) + 16
  })
  ctx.fillStyle = soft
  ctx.font = `500 25px ${family}`
  ctx.fillText(tx.disclaimer, pad, H - 76)
  return canvasBlob(canvas, 'image/jpeg', 0.92)
}
