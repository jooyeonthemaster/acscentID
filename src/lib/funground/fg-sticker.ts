// 펀그라운드 결과 카드 앞에 붙는 아바타 스티커(2026-11-26 사용자 지시 — 「아바타 캐릭터가 결과물 앞에, 스티커가 붙어 있듯이」).
//   A안(AI): 찍은 사진 → /api/funground/avatar(펀그라운드 키, Gemini 2.5 Flash Image) 가 귀여운 캐릭터 그림(흰 바탕)을 그린다 → 흰 바탕을 지운다.
//            AI 가 실패하면 B안처럼 오린 사진으로 대신한다(카드는 늘 나온다).
//   B안(기기 안): 찍은 사진에서 사람만 오린다(cutoutWebcamPerson — 외부 AI 호출 없음).
// 그다음 둘 다 흰 테두리(다이컷 스티커)를 두른다 — fgStickerSheet. 카드에 붙이는 일(기울기 · 그림자 · 글 비켜 가기)은 fg-card.ts FgCard.place.
// 같은 사진은 한 번만 만든다(사진을 찍자마자 미리 시작해 두고, 카드를 그릴 때 같은 약속을 받는다). 손님 사진은 저장하지 않는다.
// 브라우저 전용.

export type FgStickerKind = 'ai' | 'cutout'

const cache = new Map<string, Promise<HTMLCanvasElement | null>>()

/** 사진 주소를 짧은 열쇠로(긴 data URL 을 그대로 열쇠로 들고 있지 않게) */
function keyOf(kind: FgStickerKind, photo: string) {
  let h = 2166136261
  const step = Math.max(1, Math.floor(photo.length / 4096))
  for (let i = 0; i < photo.length; i += step) h = Math.imul(h ^ photo.charCodeAt(i), 16777619)
  return `${kind}:${photo.length}:${(h >>> 0).toString(36)}`
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('그림을 읽지 못했어요'))
    image.src = src
  })
}

/** 보낼 사진 — 긴 변 1024 JPEG */
async function smallJpeg(photo: string, max = 1024): Promise<string> {
  const img = await loadImage(photo)
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.round(img.naturalWidth * scale)
  c.height = Math.round(img.naturalHeight * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  const out = c.toDataURL('image/jpeg', 0.88)
  c.width = 0
  return out
}

/** 내용에 맞춰 자른다(알파 > 16) */
function trim(src: HTMLCanvasElement): HTMLCanvasElement | null {
  const ctx = src.getContext('2d')!
  const { width: w, height: h } = src
  const { data } = ctx.getImageData(0, 0, w, h)
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (data[(y * w + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  if (x1 < 0) return null
  const out = document.createElement('canvas')
  out.width = x1 - x0 + 1
  out.height = y1 - y0 + 1
  out.getContext('2d')!.drawImage(src, x0, y0, out.width, out.height, 0, 0, out.width, out.height)
  return out
}

/**
 * 캐릭터 그림의 바탕을 지운다 — 네 귀퉁이 색(흰색에 가깝다)과 비슷하고 가장자리에 이어진 칸만(가운데 흰 옷 · 눈 흰자는 남는다).
 * 경계는 바탕색과 얼마나 다른지로 반투명하게.
 */
export function removeFlatBackground(img: HTMLImageElement | HTMLCanvasElement): HTMLCanvasElement | null {
  const w = img instanceof HTMLImageElement ? img.naturalWidth : img.width
  const h = img instanceof HTMLImageElement ? img.naturalHeight : img.height
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0)
  const image = ctx.getImageData(0, 0, w, h)
  const d = image.data
  // 바탕색 — 네 귀퉁이 8×8 평균
  let br = 0, bg = 0, bb = 0, n = 0
  for (const [cx, cy] of [[0, 0], [w - 8, 0], [0, h - 8], [w - 8, h - 8]]) {
    for (let y = cy; y < cy + 8; y += 1) for (let x = cx; x < cx + 8; x += 1) { const i = (y * w + x) * 4; br += d[i]; bg += d[i + 1]; bb += d[i + 2]; n += 1 }
  }
  br /= n; bg /= n; bb /= n
  const dist = (i: number) => Math.hypot(d[i] - br, d[i + 1] - bg, d[i + 2] - bb)
  const NEAR = 38
  const seen = new Uint8Array(w * h)
  const stack: number[] = []
  const push = (p: number) => { if (!seen[p] && dist(p * 4) < NEAR) { seen[p] = 1; stack.push(p) } }
  for (let x = 0; x < w; x += 1) { push(x); push((h - 1) * w + x) }
  for (let y = 0; y < h; y += 1) { push(y * w); push(y * w + w - 1) }
  while (stack.length) {
    const p = stack.pop()!
    const x = p % w
    const y = (p - x) / w
    if (x > 0) push(p - 1)
    if (x < w - 1) push(p + 1)
    if (y > 0) push(p - w)
    if (y < h - 1) push(p + w)
  }
  for (let p = 0; p < w * h; p += 1) {
    if (seen[p]) { d[p * 4 + 3] = 0; continue }
    // 바탕에 닿은 경계 — 바탕색에 가까울수록 투명하게
    const x = p % w
    const y = (p - x) / w
    const edge = (x > 0 && seen[p - 1]) || (x < w - 1 && seen[p + 1]) || (y > 0 && seen[p - w]) || (y < h - 1 && seen[p + w])
    if (edge) d[p * 4 + 3] = Math.round(255 * Math.min(1, dist(p * 4) / (NEAR * 2.2)))
  }
  ctx.putImageData(image, 0, 0)
  const out = trim(c)
  c.width = 0
  // 그림 대부분이 지워졌거나(바탕을 못 찾음) 거의 안 지워졌으면(바탕이 흰색이 아님) 실패로 본다
  if (!out) return null
  const kept = (out.width * out.height) / (w * h)
  return kept > 0.04 && kept < 0.97 ? out : null
}

/** 그림을 여러 방향으로 밀어 찍어 넓힌 실루엣을 한 색으로 */
function dilate(src: HTMLCanvasElement, r: number, color: string, pad: number, w = src.width, h = src.height): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = w + pad * 2
  out.height = h + pad * 2
  const ctx = out.getContext('2d')!
  for (const k of [1, 0.66, 0.33]) {
    for (let a = 0; a < 32; a += 1) {
      const t = (a / 32) * Math.PI * 2
      ctx.drawImage(src, pad + Math.cos(t) * r * k, pad + Math.sin(t) * r * k, w, h)
    }
  }
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = color
  ctx.fillRect(0, 0, out.width, out.height)
  return out
}

/** 흰 테두리(다이컷 스티커)를 두른 그림 — 긴 변 size 로 맞추고 둘레 border 만큼 흰 가장자리 + 아주 옅은 회색 바깥선 */
export function fgStickerSheet(art: HTMLCanvasElement, { size = 720, border = 22 } = {}): HTMLCanvasElement {
  const scale = Math.min(1, (size - border * 2) / Math.max(art.width, art.height)) || 1
  const w = Math.round(art.width * scale)
  const h = Math.round(art.height * scale)
  const pad = border + 3
  const white = dilate(art, border, '#ffffff', pad, w, h)
  // 흰 종이 위에서도 스티커 모양이 보이게 — 흰 가장자리보다 2px 넓은 옅은 회색
  const line = dilate(white, 2, 'rgba(0, 0, 0, 0.16)', 0)
  const sheet = document.createElement('canvas')
  sheet.width = white.width
  sheet.height = white.height
  const ctx = sheet.getContext('2d')!
  ctx.drawImage(line, 0, 0)
  ctx.drawImage(white, 0, 0)
  ctx.drawImage(art, pad, pad, w, h)
  white.width = 0
  line.width = 0
  return sheet
}

async function cutoutArt(photo: string): Promise<HTMLCanvasElement | null> {
  try {
    const { cutoutWebcamPerson } = await import('./cutout')
    const img = await loadImage(photo)
    const { canvas, coverage } = await cutoutWebcamPerson(img)
    if (coverage < 0.02) return null
    return trim(canvas) ?? null
  } catch (error) {
    console.warn('[funground] 스티커용 오려내기 실패:', error)
    return null
  }
}

async function aiArt(photo: string): Promise<HTMLCanvasElement | null> {
  try {
    const res = await fetch('/api/funground/avatar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo: await smallJpeg(photo) }),
      signal: AbortSignal.timeout(80_000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || typeof data?.image !== 'string') throw new Error(data?.error || `HTTP ${res.status}`)
    const art = removeFlatBackground(await loadImage(data.image))
    if (!art) throw new Error('캐릭터 바탕을 지우지 못했어요')
    return art
  } catch (error) {
    console.warn('[funground] AI 아바타 실패 — 오린 사진 스티커로:', error)
    return cutoutArt(photo)
  }
}

/**
 * 사진 한 장의 스티커 그림(흰 테두리 포함) — 같은 사진 · 같은 종류는 한 번만 만든다. 실패하면 null(카드는 스티커 없이).
 * 사진을 찍은 때 불러 두면(미리 시작) 카드를 그릴 때 기다리지 않는다.
 */
export function fgSticker(photo: string | null | undefined, kind: FgStickerKind): Promise<HTMLCanvasElement | null> {
  if (!photo) return Promise.resolve(null)
  const key = keyOf(kind, photo)
  let made = cache.get(key)
  if (!made) {
    made = (kind === 'ai' ? aiArt(photo) : cutoutArt(photo)).then((art) => (art ? fgStickerSheet(art) : null)).catch(() => null)
    cache.set(key, made)
    // 오래된 것부터 버린다(손님 사진을 오래 들고 있지 않게)
    while (cache.size > 4) cache.delete(cache.keys().next().value as string)
  }
  return made
}

/** 기다리되 너무 오래면 스티커 없이 — 카드가 늦게 나오지 않게 */
export async function fgStickerWithin(photo: string | null | undefined, kind: FgStickerKind, ms = 45_000): Promise<HTMLCanvasElement | null> {
  return Promise.race([fgSticker(photo, kind), new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))])
}
