// 펀그라운드 COLOR! 결과 「옷 입혀 보기」(2026-12-08 사용자 지시) — AI 가 옷만 퍼스널 컬러로 바꾼 사진(/api/funground/outfit)에
// 찍은 원본 얼굴을 그대로 다시 얹는다. 얼굴은 원본 픽셀이라 「다른 사람 같다」가 생기지 않는다.
// - 얼굴 자리는 옷 색 미리보기가 이미 돌린 MediaPipe 분리(garment-recolor faceMask — 얼굴 피부를 줄마다 채우고 가장자리를 피부 안으로 흐림)
// - Seedream 은 찍은 사진 비율로 요청하면 구도를 그대로 지킨다(시험: 배율만 다름) — 그래서 크기만 맞춰 겹친다.
//   비율이 다르거나 얼굴 자리의 밝기 차이가 크면(구도가 움직임) 얹지 않고 AI 사진 그대로 쓴다(그때도 ArcFace 0.96 안팎)
// 손님 사진 · 결과는 이 화면 메모리(blob:)에만 있다.

const ASPECT_TOLERANCE = 0.02
/** 얼굴 자리 평균 밝기 차이(0~255) — 이보다 크면 구도가 움직였다고 보고 얹지 않는다 */
const MAX_FACE_DIFF = 24

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('image load failed'))
    img.src = src
  })
}

function canvasOf(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('no canvas')
  return ctx
}

/** 얼굴 자리에서 두 사진의 밝기 차이(작은 크기로 재기) */
function faceDiff(orig: HTMLImageElement, gen: HTMLImageElement, mask: HTMLImageElement): number {
  const w = 160, h = Math.max(1, Math.round((160 * orig.naturalHeight) / orig.naturalWidth))
  const read = (img: HTMLImageElement) => { const ctx = canvasOf(w, h); ctx.drawImage(img, 0, 0, w, h); return ctx.getImageData(0, 0, w, h).data }
  const a = read(orig), b = read(gen), m = read(mask)
  let sum = 0, weight = 0
  for (let i = 0; i < a.length; i += 4) {
    const k = m[i + 3] / 255
    if (k < 0.5) continue
    const la = a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114
    const lb = b[i] * 0.299 + b[i + 1] * 0.587 + b[i + 2] * 0.114
    sum += Math.abs(la - lb) * k
    weight += k
  }
  return weight > 20 ? sum / weight : Number.POSITIVE_INFINITY
}

/** AI 사진 위에 원본 얼굴을 얹은 JPEG(blob:) — pasted: 얼굴을 얹었는가 */
export async function composeOutfit(photo: string, generated: string, faceMask?: string): Promise<{ url: string; pasted: boolean }> {
  const [orig, gen, mask] = await Promise.all([loadImage(photo), loadImage(generated), faceMask ? loadImage(faceMask).catch(() => null) : Promise.resolve(null)])
  const W = orig.naturalWidth, H = orig.naturalHeight
  const ctx = canvasOf(W, H)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(gen, 0, 0, W, H)
  const sameFrame = Math.abs(gen.naturalWidth / gen.naturalHeight / (W / H) - 1) <= ASPECT_TOLERANCE
  let pasted = false
  if (mask && sameFrame && faceDiff(orig, gen, mask) <= MAX_FACE_DIFF) {
    const face = canvasOf(W, H)
    face.drawImage(orig, 0, 0, W, H)
    face.globalCompositeOperation = 'destination-in'
    face.drawImage(mask, 0, 0, W, H)
    ctx.drawImage(face.canvas, 0, 0)
    pasted = true
  }
  const blob = await new Promise<Blob | null>((resolve) => ctx.canvas.toBlob(resolve, 'image/jpeg', 0.92))
  if (!blob) throw new Error('encode failed')
  return { url: URL.createObjectURL(blob), pasted }
}

// 인쇄 카드(2026-12-08 사용자 지시 — 옷 입힌 사진을 카드에도) — 결과 화면에 마지막으로 보인 옷 입힌 사진을 기억해 두고
// 인쇄 미리보기 창(KioskClassic)이 같은 사진일 때 카드 사진 칸에 쓴다. 다른 색을 만드는 중이면 앞서 보인 것을 그대로 둔다
let shown: { photo: string; url: string } | null = null
export function setFgOutfitShown(photo: string, url: string): void { shown = { photo, url } }
export function fgOutfitShownFor(photo: string | null): string | null { return photo && shown?.photo === photo ? shown.url : null }
