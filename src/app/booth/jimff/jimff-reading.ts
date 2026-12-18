// 「JIMFFLEX」 두 화면판 — 사주 · 관상(2026-12-18). 찍은 한 장에서 얼굴 둘레를 잘라 풀고, 4×6 인화본을 만든다.
// 모두 이 컴퓨터 안에서 끝난다(AI 호출 없음 · 비용 없음 · 사진과 생년월일을 밖으로 보내지 않음). 풀이 규칙과 인화 디자인은 부스 프로그램 SAJU! · FACE! 의 것을 그대로 쓴다:
//   관상 — face-scan.ts(얼굴 478점) → face-reading.ts(옛 관상서 규칙) → face-print.ts(감정서)
//   사주 — saju-reading.ts(만세력) → reading.ts(새해 풀이) → saju-print.ts(접는 카드)
// 무대 카메라는 온몸이 들어오게 멀리 있어 얼굴이 작다 — 원본 화소에서 얼굴을 찾아 그 둘레만 크게 잘라 쓴다(cropFace).

import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { findProgram, type ProgramDef } from '@/lib/booth/programs/catalog'
import { faceReportOf, faceStoryOf, PALACES } from '@/lib/booth/programs/face-reading'
import { localSajuStory, sajuNatureOf, sajuViewOf } from '@/lib/booth/programs/reading'
import { ELEMENT_HANJA, GAN_ELEMENT, GAN_HANJA, JI_ELEMENT, JI_HANJA, type Element } from '@/lib/saju'
import type { JimffTicket } from '@/lib/booth/jimff/link'
import { chartOf, type ChartGeometry } from '../programs/face-chart'
import { renderFacePrint } from '../programs/face-print'
import { scanFace, soloPhoto, soloPortraitSource, type FaceScan } from '../programs/face-scan'
import { toRequestJpeg } from '../programs/flow'
import type { FaceBox } from '../programs/portrait-print'
import { findFaces, keepFaces } from './jimff-face'
import { loadReadingPrintAssets } from '../programs/reading-print'
import { loadSajuPrintAssets, renderSajuPrint } from '../programs/saju-print'
import { clampView, SHOT_H, SHOT_W, WIDE_VIEW, type StageZoom } from './use-stage-camera'

interface Box { x0: number; y0: number; x1: number; y1: number }
interface Rect { x: number; y: number; w: number; h: number }

/** 자른 사진에서 얼굴 폭이 차지하는 몫 — 1 / FACE_SPAN */
const FACE_SPAN = 2.8
/** 얼굴 찾기에 넣는 크기(세로) */
const DETECT_H = 1080

function cut(src: HTMLCanvasElement, r: Rect, w: number, h: number): HTMLCanvasElement {
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const g = out.getContext('2d', { willReadFrequently: true })!
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, w, h)
  return out
}

/** 확대해 본 자리(라이브뷰와 같은 자르기 — zoom 은 찍은 사진 기준, 거울 아님) */
const zoomRect = (w: number, h: number, zoom: StageZoom): Rect => {
  const z = clampView(zoom), rw = w / z.k, rh = h / z.k
  return { x: z.x * w - rw / 2, y: z.y * h - rh / 2, w: rw, h: rh }
}

/** 이 자리에서 가장 큰 얼굴 — 원본 화소 좌표 */
async function faceIn(src: HTMLCanvasElement, r: Rect): Promise<Box | null> {
  const small = cut(src, r, Math.round((DETECT_H * r.w) / r.h), DETECT_H)
  try {
    const faces = (await loadVision('faces')).detect(small).faceLandmarks
    let best: Box | null = null
    for (const face of faces) {
      const xs = face.map((p) => p.x), ys = face.map((p) => p.y)
      const box = { x0: r.x + Math.min(...xs) * r.w, x1: r.x + Math.max(...xs) * r.w, y0: r.y + Math.min(...ys) * r.h, y1: r.y + Math.max(...ys) * r.h }
      if (!best || (box.x1 - box.x0) * (box.y1 - box.y0) > (best.x1 - best.x0) * (best.y1 - best.y0)) best = box
    }
    return best
  } finally {
    small.width = small.height = 0
  }
}

export interface ReadingShot {
  /** 얼굴 둘레(세로 2:3, 1200×1800) */
  photo: HTMLCanvasElement
  /** 얼굴을 찾았나 */
  found: boolean
}

/** 찍은 장면 전체 → 얼굴 둘레 한 장. 화면에서 본 확대 자리부터 찾고, 없으면 조금 더 넓게 · 좁게 다시 찾는다 */
export async function cropFace(wide: HTMLCanvasElement, zoom: StageZoom): Promise<ReadingShot> {
  const W = wide.width, H = wide.height
  const seen = zoomRect(W, H, zoom)
  const tries: Rect[] = [seen, zoomRect(W, H, WIDE_VIEW), zoomRect(W, H, { k: 1.6, x: 0.5, y: 0.35 }), zoomRect(W, H, { k: 3.2, x: 0.5, y: 0.3 }), zoomRect(W, H, { k: 3.2, x: 0.5, y: 0.5 })]
  let box: Box | null = null
  for (const r of tries) { box = await faceIn(wide, r).catch((error) => { console.warn('[jimff-reading] 얼굴 찾기', error); return null }); if (box) break }
  if (!box) {
    // 얼굴을 못 찾음 — 보던 자리 가운데를 세로 2:3 으로(가로 카메라면 보던 자리가 가로라 그대로 넣으면 눌린다)
    const w = Math.min(seen.w, seen.h / 1.5), h = w * 1.5
    return { photo: cut(wide, { x: seen.x + (seen.w - w) / 2, y: seen.y + (seen.h - h) / 2, w, h }, SHOT_W, SHOT_H), found: false }
  }
  const w = Math.min(W, H / 1.5, (box.x1 - box.x0) * FACE_SPAN), h = w * 1.5
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2
  const r = { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h * 0.42)), w, h }
  return { photo: cut(wide, r, SHOT_W, SHOT_H), found: true }
}

export interface PillarCell { label: string; gan: { hanja: string; element: Element } | null; ji: { hanja: string; element: Element } | null }

export interface ReadingResult {
  /** 작은 윗줄 — 「관상 · 재백궁」 · 「사주 · 호랑이띠 · 갑(甲) 일간」 */
  tag: string
  keyword: string
  /** 한자 이름(관상의 유형) */
  hanja: string | null
  title: string
  lines: string[]
  lucky: { color: string; item: string }
  /** 사주 여덟 글자 */
  pillars: PillarCell[] | null
  /** 4×6 인화본(JPEG) · 가로인가 */
  sheet: string
  landscape: boolean
}

/** 부스 프로그램 정의를 짐플렉스 이름으로 — id 는 맨 아래 행사 한 줄(nh-awards/brand.ts)을 고른다 */
const programOf = (id: 'nh-face' | 'nh-saju', own: string): ProgramDef => ({ ...findProgram(id)!, id: own as ProgramDef['id'], wordmark: 'JIMFFLEX' })

/** 관상 — 잰 얼굴(못 재면 null) */
export interface FaceRead { scan: FaceScan; chart: ChartGeometry }
export async function readFace(photo: HTMLCanvasElement): Promise<FaceRead | null> {
  const scan = await scanFace(photo).catch((error) => { console.warn('[jimff-reading] 관상 재기', error); return null })
  return scan ? { scan, chart: chartOf(scan.marks, scan.measure.points.hairline) } : null
}

/** 문장 앞에서부터 n 개 — TV 에는 짧게, 나머지는 인화물에 */
const sentences = (text: string, n: number) => (text.match(/[^.!?]+[.!?]+/g) ?? [text]).slice(0, n).join('').trim()

/** AI 초상 한 장 · 그 안 얼굴 상자(0~1) */
export interface ReadingPortrait { image: HTMLCanvasElement; faces: FaceBox | null }

const toCanvas = (src: string) => new Promise<HTMLCanvasElement>((resolve, reject) => {
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas')
    c.width = img.naturalWidth; c.height = img.naturalHeight
    c.getContext('2d')!.drawImage(img, 0, 0)
    resolve(c)
  }
  img.onerror = () => reject(new Error('초상 그림을 열지 못했어요'))
  img.src = src
})

/**
 * 사주 · 관상 AI 초상(2026-12-18 사용자: 「이미지 합성도 되면 좋겠어. 사주랑 관상 둘 다」) — 농협 시상식의 초상(관상 = 옛 초상화, 사주 = 새해 소원 카드)을
 * 짐플렉스 키로(/api/photobooth/portrait program jimff-*). 레드카펫과 같이 원본 얼굴과 다르면 버린다(jimff-face.ts) — null 이면 찍은 사진으로.
 */
export async function makeReadingPortrait(program: 'saju' | 'face', photo: HTMLCanvasElement, ticket: string, scan: FaceScan | null): Promise<ReadingPortrait | null> {
  const source = program === 'face' && scan ? soloPortraitSource(photo, scan) : photo
  const res = await fetch('/api/photobooth/portrait', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, program: `jimff-${program}`, photo: toRequestJpeg(source, 1024) }),
  })
  if (source !== photo && source instanceof HTMLCanvasElement) source.width = source.height = 0
  const data = await res.json().catch(() => ({}))
  if (!res.ok || typeof data.image !== 'string') { console.warn('[jimff-portrait]', res.status, data.error); return null }
  const made = await toCanvas(data.image)
  const kept = await keepFaces(photo, made)
  console.log('[jimff-portrait]', program, kept.ok ? '통과' : kept.why, kept.faces.map((f) => `${f.before.toFixed(2)}→${f.after.toFixed(2)}`).join(' '))
  if (!kept.ok) return null
  const faces = await findFaces(kept.image).catch(() => [])
  const big = faces.reduce<{ x: number; y: number }[] | null>((a, f) => (!a || Math.max(...f.map((p) => p.x)) - Math.min(...f.map((p) => p.x)) > Math.max(...a.map((p) => p.x)) - Math.min(...a.map((p) => p.x)) ? f : a), null)
  const W = kept.image.width, H = kept.image.height
  const box = big ? { x0: Math.min(...big.map((p) => p.x)) / W, y0: Math.min(...big.map((p) => p.y)) / H, x1: Math.max(...big.map((p) => p.x)) / W, y1: Math.max(...big.map((p) => p.y)) / H } : null
  return { image: kept.image, faces: box }
}

export async function makeFaceReading(ticket: JimffTicket, photo: HTMLCanvasElement, read: FaceRead, portrait: ReadingPortrait | null = null): Promise<ReadingResult> {
  const { scan, chart } = read
  const palace = PALACES.find((p) => p.id === ticket.topic) ?? PALACES[0]
  const report = faceReportOf({ measure: scan.measure, palace: palace.id })
  const story = faceStoryOf(report)
  const program = programOf('nh-face', 'jimff-face')
  await loadReadingPrintAssets(program.id)
  const focus = { x: (scan.box.x0 + scan.box.x1) / 2, y: (scan.box.y0 + scan.box.y1) / 2 }
  const sheet = renderFacePrint(program, 0, { report, chart, photo: soloPhoto(photo, scan) ?? photo, photoScale: photo.width / scan.width, focus, portrait: portrait?.image ?? null, faces: portrait?.faces ?? null }, 'redfilm')
  const type = report.hero.type
  return {
    tag: `관상 · ${palace.ko}(${palace.label})`,
    keyword: type?.ko ?? report.hero.label, hanja: type?.hanja ?? null,
    title: story.title,
    lines: [sentences(report.hero.reading, 1), sentences(report.palace.reading, 1)],
    lucky: story.lucky, pillars: null, sheet, landscape: false,
  }
}

const glyph = (hanja: string | null, at: 0 | 1) => {
  if (!hanja) return null
  const i = (at === 0 ? GAN_HANJA : JI_HANJA).indexOf(hanja[at])
  return i < 0 ? null : { hanja: hanja[at], element: (at === 0 ? GAN_ELEMENT : JI_ELEMENT)[i] }
}

export async function makeSajuReading(ticket: JimffTicket, photo: HTMLCanvasElement, found: boolean, portrait: ReadingPortrait | null = null): Promise<ReadingResult> {
  if (!ticket.birth) throw new Error('생년월일이 없어요. 다시 골라 주세요.')
  const saju = sajuViewOf(ticket.birth)
  const story = localSajuStory(saju)
  const program = programOf('nh-saju', 'jimff-saju')
  await Promise.all([loadReadingPrintAssets(program.id), loadSajuPrintAssets(program.id)])
  const tag = `${saju.zodiac}띠 · ${saju.dayMaster.gan}(${saju.dayMaster.hanja}) 일간`
  // 카드의 세 칸 제목(타고난 기운 · 2027 정미년 · 채우면 좋은 기운)에 맞춰 내용을 나눈다
  const nature = sajuNatureOf(saju.dayMaster.gan)
  const card = { ...story, lines: [
    `${story.lines[0]} ${nature.good}`,
    `${story.lines[1]} ${story.lines[2]}`,
    `${ELEMENT_HANJA[saju.yongsin]}(${saju.yongsin})의 기운이 힘이 돼요. ${story.lucky.color} 물건이나 ${story.lucky.item}처럼 그 기운이 담긴 것을 가까이 두어 보세요.`,
  ] as [string, string, string] }
  const sheet = renderSajuPrint(program, 2, { photo: portrait?.image ?? photo, focus: found ? { x: 0.5, y: 0.42 } : null, story: card, saju, tag, portrait: Boolean(portrait) })
  return {
    tag: `사주 · ${tag}`,
    keyword: story.keyword, hanja: null, title: story.title,
    lines: [sentences(story.lines[1], 1), sentences(story.lines[2], 1)],
    lucky: story.lucky,
    pillars: saju.pillars.map((p) => ({ label: p.label, gan: glyph(p.hanja, 0), ji: glyph(p.hanja, 1) })),
    sheet, landscape: true,
  }
}
