'use client'

// MOVE IN!(주거복지대전 입주 기념사진) — 찍은 사진에서 사람만 오려 미리 만든 「우리 집」 배경에 얹는다(기기 안, 외부 AI 그림 없음).
// 2026-12-07 사용자 결정(1안): AI 가 얼굴을 다시 그리면 조금씩 달라져서, 얼굴은 찍은 사진 픽셀 그대로 쓰고 배경만 바꾼다.
//   - 오리기: 펀그라운드 웹캠 오리기(cutoutWebcamPerson — MediaPipe 자리 + MODNet 경계, 모델 · WASM 자체 호스팅)
//   - 배경: booth-housing-movein-bg-<home>.webp(1200×1800 원판 그대로 — 12-07 에는 1200×1500 으로 잘라 썼다, 2026-12-07 Gemini 3 Pro Image · R&D 키 — 「우리 집 고르기」 그림과 같은 장면, 사람 없음)
//   - 어울리게: 배경을 살짝 흐리고(얕은 심도), 사람 밝기 · 색을 배경 쪽으로 조금 당기고, 부드러운 그림자
//   - 「손에 들 것」 질문은 2026-12-07 사용자 지시로 뺐다(손에 쥐게 못 그린다). 집은 6가지(한옥 · 전원주택 · 도심 빌라 추가)
// 오리기가 실패하면 찍은 사진을 그대로 배경 대신 쓴다(손님을 막지 않는다).

import { cutoutWebcamPerson, warmupWebcamCutout } from '@/lib/funground/cutout'
import { fingerprint, setMoveInLayers } from './movein-layers'

// 2026-12-08 인화 다시 디자인 — ① 우리 집 잡지가 원판 전체(4×6 1200×1800)에 풀블리드로 깔아서 합성도 1200×1800(배경 원본 그대로).
//   사람은 예전처럼 아래에 붙이고 세로 60% 안 — 위 40%(하늘 · 천장 · 벽)는 제호 자리. 사람 층은 movein-layers.ts 로 인화에 넘긴다.
//   (예전 1200×1500 은 액자 사진 칸 비율이었다. 합성 사진은 인화 원판 말고는 쓰는 곳이 없다 — QR 은 고른 인화 원판을 저장)
export const MOVEIN_W = 1200
export const MOVEIN_H = 1800

const BG = (home: string) => `/assets/booth-programs/housing/booth-housing-movein-bg-${home}.webp`
const HOMES = ['apartment', 'house', 'first', 'hanok', 'country', 'villa']

/** 촬영 화면에서 미리 — 오리기 모델 · 배경 그림을 받아 둔다(첫 손님도 기다리지 않게) */
export function preloadMoveIn(): void {
  void warmupWebcamCutout().catch(() => undefined)
  for (const h of HOMES) { const img = new Image(); img.src = BG(h) }
}

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image(); img.crossOrigin = 'anonymous'
  img.onload = () => resolve(img); img.onerror = () => reject(new Error(`그림을 불러오지 못했어요: ${src}`)); img.src = src
})

function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, fy = 0.5) {
  const iw = img instanceof HTMLImageElement ? img.naturalWidth : img.width
  const ih = img instanceof HTMLImageElement ? img.naturalHeight : img.height
  const s = Math.max(w / iw, h / ih), sw = w / s, sh = h / s
  ctx.drawImage(img, (iw - sw) / 2, (ih - sh) * fy, sw, sh, x, y, w, h)
}

/** 영역 평균 밝기(0~255) · 색 — 사람 쪽은 알파 있는 픽셀만 */
function meanColor(canvas: HTMLCanvasElement, x = 0, y = 0, w = canvas.width, h = canvas.height): [number, number, number] {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const d = ctx.getImageData(Math.max(0, Math.round(x)), Math.max(0, Math.round(y)), Math.max(1, Math.round(w)), Math.max(1, Math.round(h))).data
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < d.length; i += 16) { if (d[i + 3] < 200) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++ }
  return n ? [r / n, g / n, b / n] : [128, 128, 128]
}
/** 알파 > 0.5 인 곳의 상자(4px 간격으로 훑는다) */
function alphaBox(canvas: HTMLCanvasElement): { x0: number; y0: number; x1: number; y1: number } {
  const d = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height).data
  let x0 = canvas.width, y0 = canvas.height, x1 = 0, y1 = 0
  for (let y = 0; y < canvas.height; y += 4) for (let x = 0; x < canvas.width; x += 4) {
    if (d[(y * canvas.width + x) * 4 + 3] < 128) continue
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
  }
  return x1 > x0 ? { x0, y0, x1: x1 + 4, y1: y1 + 4 } : { x0: 0, y0: 0, x1: canvas.width, y1: canvas.height }
}
const luma = ([r, g, b]: [number, number, number]) => 0.299 * r + 0.587 * g + 0.114 * b

/** 찍은 사진(data URL) + 고른 집 → 1200×1800 JPEG data URL. 오린 사람 층은 setMoveInLayers 로 인화에 남긴다 */
export async function composeMoveIn(photo: string, home: string): Promise<string> {
  const W = MOVEIN_W, H = MOVEIN_H
  const [shot, bg] = await Promise.all([load(photo), load(BG(HOMES.includes(home) ? home : 'apartment'))])
  const out = document.createElement('canvas'); out.width = W; out.height = H
  const ctx = out.getContext('2d')!

  // 배경 — 살짝 흐리게(사람에 초점이 맞은 사진처럼, 오려 붙인 경계도 덜 튀게)
  const bgc = document.createElement('canvas'); bgc.width = W; bgc.height = H
  const b = bgc.getContext('2d')!
  b.filter = 'blur(3px)'; drawCover(b, bg, -8, -8, W + 16, H + 16, 0.35); b.filter = 'none'
  ctx.drawImage(bgc, 0, 0)

  setMoveInLayers(null)
  let person: HTMLCanvasElement | null = null
  try {
    const cut = await cutoutWebcamPerson(shot)
    if (cut.coverage >= 0.03) person = cut.canvas
    else console.warn('[movein] 오린 사람이 너무 작다 — 찍은 사진으로', cut.coverage)
  } catch (error) {
    console.warn('[movein] 오리기 실패 — 찍은 사진으로', error)
  }

  if (!person) {
    // 오리기 실패 — 찍은 사진을 그대로(얼굴 가운데 기준으로 세로로 잘라)
    drawCover(ctx, shot, 0, 0, W, H, 0.4)
  } else {
    // 크기 · 자리 — 가로는 화면의 88% 안, 세로는 60% 안(집이 넉넉히 보이게). 아래(가슴 · 허리)는 사진 아래 끝에 붙인다
    const s = Math.min((W * 0.88) / person.width, (H * 0.6) / person.height)
    const pw = person.width * s, ph = person.height * s
    const px = (W - pw) / 2, py = H - ph
    // 색 맞추기 — 사람 뒤 배경과 사람의 평균 밝기 · 색을 비교해 조금만 당긴다(얼굴 모양은 그대로)
    const bgMean = meanColor(bgc, px, py, pw, ph), pMean = meanColor(person)
    const bright = Math.max(0.9, Math.min(1.15, Math.pow(luma(bgMean) / Math.max(1, luma(pMean)), 0.3)))
    const tinted = document.createElement('canvas'); tinted.width = person.width; tinted.height = person.height
    const t = tinted.getContext('2d')!
    t.filter = `brightness(${bright.toFixed(3)})`; t.drawImage(person, 0, 0); t.filter = 'none'
    t.globalCompositeOperation = 'source-atop'
    t.fillStyle = `rgba(${bgMean.map((v) => Math.round(v)).join(',')},0.07)`; t.fillRect(0, 0, tinted.width, tinted.height)
    // 그림자 — 뒤로 부드럽게(떠 보이지 않게)
    ctx.save()
    ctx.shadowColor = 'rgba(20,16,12,0.28)'; ctx.shadowBlur = 40; ctx.shadowOffsetX = 10; ctx.shadowOffsetY = 12
    ctx.drawImage(tinted, px, py, pw, ph)
    ctx.restore()
    // 아래 끝을 살짝 어둡게(가슴에서 잘린 자리가 자연스럽게)
    const fade = ctx.createLinearGradient(0, H - 160, 0, H)
    fade.addColorStop(0, 'rgba(20,16,12,0)'); fade.addColorStop(1, 'rgba(20,16,12,0.18)')
    ctx.fillStyle = fade; ctx.fillRect(0, H - 160, W, 160)
    // 인화용 사람 층(그림자 없이, 아래 그늘은 사람에만) — ① 잡지 표지에서 머리를 제호 앞으로, ② 증명서에서 사람 중심 자르기
    const front = document.createElement('canvas'); front.width = W; front.height = H
    const f = front.getContext('2d', { willReadFrequently: true })!
    f.drawImage(tinted, px, py, pw, ph)
    f.globalCompositeOperation = 'source-atop'; f.fillStyle = fade; f.fillRect(0, H - 160, W, 160)
    f.globalCompositeOperation = 'source-over'
    setMoveInLayers({ front, box: alphaBox(front), print: fingerprint(out) })
  }

  return out.toDataURL('image/jpeg', 0.9)
}
