'use client'

// MOVE IN!(주거복지대전 입주 기념사진) — 찍은 사진에서 사람만 오려 미리 만든 「우리 집」 배경에 얹는다(기기 안, 외부 AI 그림 없음).
// 2026-12-07 사용자 결정(1안): AI 가 얼굴을 다시 그리면 조금씩 달라져서, 얼굴은 찍은 사진 픽셀 그대로 쓰고 배경만 바꾼다.
//   - 오리기: 펀그라운드 웹캠 오리기(cutoutWebcamPerson — MediaPipe 자리 + MODNet 경계, 모델 · WASM 자체 호스팅)
//   - 배경: booth-housing-movein-bg-<home>.webp(1200×1800 원판 그대로 — 12-07 에는 1200×1500 으로 잘라 썼다, 2026-12-07 Gemini 3 Pro Image · R&D 키 — 「우리 집 고르기」 그림과 같은 장면, 사람 없음)
//   - 어울리게: 배경을 살짝 흐리고(얕은 심도), 사람 밝기 · 색을 배경 쪽으로 조금 당기고, 부드러운 그림자
//   - 「손에 들 것」 질문은 2026-12-07 사용자 지시로 뺐다(손에 쥐게 못 그린다). 집은 6가지(한옥 · 전원주택 · 도심 빌라 추가)
// 오리기가 실패하면 찍은 사진을 그대로 배경 대신 쓴다(손님을 막지 않는다).

import { cutoutWebcamPerson, warmupWebcamCutout } from '@/lib/funground/cutout'
import { faceLandmarks } from '@/lib/booth/face-detect'
import { fingerprint, setMoveInLayers } from './movein-layers'
import { preloadFaceBlend } from './family-faceblend'

// 2026-12-08 인화 다시 디자인 — 합성은 1200×1800(배경 원본 그대로). 합성 사진은 인화 원판 입력과 서버 한 줄 축하에만 쓴다(QR 은 고른 인화 원판).
// 2026-12-08 2차(「얼굴만 아래에 붙은 느낌」 줄이기): 사람을 크게 — 오린 사람 상자의 아래 끝을 합성 아래 끝(1800)에 두고, 머리 꼭대기가
//   PERSON_TOP(620) 근처에 오게 키운다. 인화 ① 사진 칸(위 0~1380)에서 가슴 위가 칸 높이의 50~60%, 몸은 칸 아래로 잘린다.
//   ② 문패(1080×1320 비율)는 사람 상자 기준으로 잘라 쓴다(movein-print.ts). 잘린 가슴 끝(1800)은 두 원판 모두 칸 밖이다.
//   + 가장자리 2px 부드럽게 · 창 쪽에서 오는 옅은 가장자리 빛 · 어깨 뒤 옅은 그림자 · 허리 아래 넓은 접지 그림자 ·
//   사람 밝기 · 색을 배경 쪽으로 조금 더(웹캠의 차가운 색). 인화 톤 · 입자는 인화가 사진 칸에 한 번 입힌다(housing-print-kit printTone).
export const MOVEIN_W = 1200
export const MOVEIN_H = 1800

const BG = (home: string) => `/assets/booth-programs/housing/booth-housing-movein-bg-${home}.webp`
export const HOMES = ['apartment', 'house', 'first', 'hanok', 'country', 'villa']
/** 머리 꼭대기가 오는 높이(합성 1200×1800) — 인화 ① 사진 칸 1380 에서 가슴 위가 55% 쯤 */
const PERSON_TOP = 620
/** 가장 큰 얼굴(이마~턱)의 높이 목표 — 목업 A안 얼굴 크기 */
const FACE_PX = 260
/** 잘린 가슴 끝이 이보다 아래(② 문패 사진 칸 아래 끝 1470 쯤 · ① 1380) — 칸 안에 잘린 자리가 보이지 않게 */
const CUT_MIN = 1480

/** 촬영 화면에서 미리 — 오리기 모델 · 배경 그림을 받아 둔다(첫 손님도 기다리지 않게) */
export function preloadMoveIn(): void {
  void warmupWebcamCutout().catch(() => undefined)
  preloadFaceBlend() // 다시 찍은 사진에 원본 얼굴 덮기(movein-blend.ts) — 얼굴 특징값 모델(38MB)을 기다리는 동안 받아 둔다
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

/** 사람 가장자리를 안쪽으로 px 만큼 부드럽게 — 알파만 흐린 마스크로 다시 잘라 낸다(색 · 얼굴 픽셀은 그대로) */
function feather(src: HTMLCanvasElement, px: number): HTMLCanvasElement {
  const m = document.createElement('canvas'); m.width = src.width; m.height = src.height
  const mc = m.getContext('2d')!
  mc.filter = `blur(${px}px)`; mc.drawImage(src, 0, 0); mc.filter = 'none'
  const out = document.createElement('canvas'); out.width = src.width; out.height = src.height
  const o = out.getContext('2d')!
  o.drawImage(src, 0, 0)
  o.globalCompositeOperation = 'destination-in'; o.drawImage(m, 0, 0)
  return out
}

/** 창 쪽(dir -1 왼쪽 · 1 오른쪽) 가장자리에 옅은 빛 — 사람 테두리 안쪽 몇 px 만 밝게 */
function rimLight(person: HTMLCanvasElement, dir: -1 | 1) {
  const w = person.width, h = person.height, k = Math.max(1, w / 640)
  const r = document.createElement('canvas'); r.width = w; r.height = h
  const rc = r.getContext('2d')!
  rc.drawImage(person, 0, 0)
  rc.globalCompositeOperation = 'source-in'; rc.fillStyle = '#fff6e8'; rc.fillRect(0, 0, w, h)
  // 빛 쪽으로 밀린 사람 모양을 빼면 빛 쪽 테두리만 남는다
  rc.globalCompositeOperation = 'destination-out'; rc.drawImage(person, -dir * 5 * k, 3 * k)
  const p = person.getContext('2d')!
  p.save()
  p.globalCompositeOperation = 'source-atop'; p.globalAlpha = 0.32; p.filter = `blur(${2.5 * k}px)`
  p.drawImage(r, 0, 0)
  p.restore()
}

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
  // 얼굴 크기(0~1, 찍은 사진 높이 비율) — 사람 크기를 얼굴 기준으로 맞춘다. 못 읽으면 사람 상자 기준
  const faces = (await faceLandmarks(shot).catch(() => [])).map((f) => {
    const xs = f.map((p) => p.x / shot.naturalWidth), ys = f.map((p) => p.y / shot.naturalHeight)
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), h: Math.max(...ys) - Math.min(...ys) }
  })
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
    // 크기 · 자리 — 가장 큰 얼굴 높이(이마~턱 특징점)를 FACE_PX 쯤으로. 다만 오린 사람의 아래 끝(웹캠 화면 아래에서 잘린 가슴 · 허리)은
    //   늘 인화 사진 칸 밖(CUT_MIN~합성 아래 끝)에, 머리 꼭대기는 PERSON_TOP 근처에 오게 범위를 둔다. 가로는 96% 안(여럿이면 작아진다)
    const pb = alphaBox(person)
    const bw = Math.max(1, pb.x1 - pb.x0), bh = Math.max(1, pb.y1 - pb.y0)
    const faceH = faces.length ? Math.max(...faces.map((f) => f.h)) * person.height : 0
    const want = faceH > 0 ? FACE_PX / faceH : (H - PERSON_TOP - 260) / bh
    const s = Math.min(Math.max(want, (CUT_MIN - PERSON_TOP - 140) / bh), (H - PERSON_TOP + 100) / bh, (W * 0.96) / bw, 3)
    const pw = person.width * s, ph = person.height * s
    const px = W / 2 - ((pb.x0 + pb.x1) / 2) * s
    const bottom = Math.max(CUT_MIN, Math.min(H, PERSON_TOP + bh * s))
    const py = bottom - pb.y1 * s
    // 색 맞추기 — 사람 뒤 배경과 사람의 평균 밝기 · 색을 비교해 당긴다(얼굴 모양 · 픽셀 자리는 그대로)
    const bgMean = meanColor(bgc, px + pb.x0 * s, py + pb.y0 * s, bw * s, Math.min(bh * s, H - (py + pb.y0 * s)))
    const pMean = meanColor(person)
    const bright = Math.max(0.88, Math.min(1.18, Math.pow(luma(bgMean) / Math.max(1, luma(pMean)), 0.45)))
    // 웹캠은 배경보다 파랗다 — 배경이 더 따뜻하면 사람을 조금 데운다
    const warmth = Math.max(0, Math.min(0.14, ((bgMean[0] - bgMean[2]) - (pMean[0] - pMean[2])) / 260))
    const tinted = document.createElement('canvas'); tinted.width = person.width; tinted.height = person.height
    const t = tinted.getContext('2d')!
    t.filter = `brightness(${bright.toFixed(3)}) saturate(0.94)`; t.drawImage(person, 0, 0); t.filter = 'none'
    t.globalCompositeOperation = 'source-atop'
    t.fillStyle = `rgba(${bgMean.map((v) => Math.round(v)).join(',')},0.1)`; t.fillRect(0, 0, tinted.width, tinted.height)
    if (warmth > 0) { t.globalCompositeOperation = 'soft-light'; t.fillStyle = `rgba(255,170,90,${warmth.toFixed(3)})`; t.fillRect(0, 0, tinted.width, tinted.height) }
    t.globalCompositeOperation = 'source-over'
    const soft = feather(tinted, 2)
    // 빛 방향 — 배경 왼쪽 · 오른쪽 위 절반 중 밝은 쪽이 창
    const lightLeft = luma(meanColor(bgc, 0, 0, W / 2, H * 0.6)) >= luma(meanColor(bgc, W / 2, 0, W / 2, H * 0.6))
    rimLight(soft, lightLeft ? -1 : 1)
    // 그림자 — 어깨 뒤(빛 반대쪽으로 아주 조금) + 허리 아래 넓고 옅은 접지 그림자
    ctx.save()
    ctx.shadowColor = 'rgba(28,22,16,0.22)'; ctx.shadowBlur = 46; ctx.shadowOffsetX = lightLeft ? 14 : -14; ctx.shadowOffsetY = 8
    ctx.drawImage(soft, px, py, pw, ph)
    ctx.restore()
    // 접지 그림자는 인화 사진 칸 아래 끝(① 1380 · ② 1470 쯤) 둘레 — 몸 양옆 바닥이 살짝 어두워 서 있는 것처럼
    const gy = 1500, gx = px + ((pb.x0 + pb.x1) / 2) * s, grx = Math.min(W * 0.7, bw * s * 0.78), gry = 300
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, grx)
    g.addColorStop(0, 'rgba(28,22,16,0.26)'); g.addColorStop(1, 'rgba(28,22,16,0)')
    ctx.save(); ctx.translate(0, gy); ctx.scale(1, gry / grx); ctx.translate(0, -gy); ctx.fillStyle = g; ctx.fillRect(gx - grx, gy - grx, grx * 2, grx * 2); ctx.restore()
    ctx.drawImage(soft, px, py, pw, ph)
    // 인화용 사람 층 — ② 문패에서 사람 중심으로 자르기
    const front = document.createElement('canvas'); front.width = W; front.height = H
    const f = front.getContext('2d', { willReadFrequently: true })!
    f.drawImage(soft, px, py, pw, ph)
    // 얼굴 상자(찍은 사진 0~1 → 오린 사람 캔버스 → 합성 원판) — 오린 캔버스는 찍은 사진과 같은 비율이다
    const at = (fx: number, fy: number) => [px + fx * person.width * s, py + fy * person.height * s]
    const faceBoxes = faces.map((f) => { const [x0, y0] = at(f.x0, f.y0), [x1, y1] = at(f.x1, f.y1); return { x0, y0, x1, y1 } })
    setMoveInLayers({ front, box: alphaBox(front), faces: faceBoxes, print: fingerprint(out) })
  }

  return out.toDataURL('image/jpeg', 0.9)
}
