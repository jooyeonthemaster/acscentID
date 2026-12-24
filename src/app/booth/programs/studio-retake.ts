// TONE!(셋 중 고르기 행사) 스튜디오 사진 — 찍자마자 AI 에 맡겨 「단색 벽 앞에서 찍은 같은 사진」을 받고(/api/photobooth/tone/studio),
// 기기에서 벽을 지워 사람만 남긴다(chroma-key.ts). 배경색은 유형이 정해진 뒤 그 위에 놓는다 — 색을 바꿔도 다시 만들지 않는다.
// 늦거나 · 실패하거나 · 얼굴 자리가 달라진 컷은 찍은 사진에서 기기가 오린 사람(cutTone)으로 잇는다 — 손님은 어느 쪽이든 멈추지 않는다.

import type { FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { getSegmenter } from '@/lib/photobooth/segmentation'
import { HALF_MAX, keyWall, wallFor, type Body, type Wall } from './chroma-key'
import { cutTone } from './tone-print'

/** 네 컷을 다 찍은 때부터 이만큼까지 기다린다(보통 12~18초). 그 전에 BACKUP_MS 부터는 아직인 컷을 기기에서 오려 둔다 */
const STUDIO_WAIT_MS = 34_000, BACKUP_MS = 24_000
/** 기기 오리기 — 모델(26MB)이 안 오면 찍은 사진 그대로 */
const CUT_WAIT_MS = 20_000
/** 얼굴 모델 — 촬영 때 이미 쓴 모델이라 보통 바로 온다. 이만큼 안에 안 오면 얼굴 자리를 견주지 않는다 */
const FACE_WAIT_MS = 12_000
/** 사람 자리 모델 — 시작 화면에서 이미 데워 둔 것(기기 오리기와 같은 모델). 이만큼 안에 안 오면 옷 자리만 보고 벽 색을 고른다 */
const BODY_WAIT_MS = 4_000
/** 한 번 더 맡기려면 이만큼은 남아 있어야 한다 */
const RETRY_NEEDS_MS = 16_000

export interface StudioJob {
  /** i 번째 컷의 사람(투명 배경 · 찍은 사진과 같은 크기) — 스튜디오 사진에서, 안 되면 찍은 사진에서. 둘 다 안 되면 null */
  person: (i: number) => Promise<HTMLCanvasElement | null>
  /** 네 컷이 다 끝났나 */
  settled: () => boolean
  stop: () => void
}

/** 다시 맡겨도 같은 답 — 행사 요청이 아님 · 키 없음 · 상한 */
class Refused extends Error {}
/** 다시 맡겨도 같은 결과 — 옷이 벽 색이라 벽만 지울 수 없다 */
class Blended extends Error {}

/** 제때 안 오면 undefined — 모델 내려받기가 멈춰도 뒤에 선 컷까지 멈추지 않게 */
const within = <T,>(work: Promise<T>, ms: number) => Promise.race([work, new Promise<undefined>((resolve) => { window.setTimeout(() => resolve(undefined), ms) })])

export function startStudio(shots: HTMLCanvasElement[], getTicket: () => Promise<string>, show: string | undefined): StudioJob {
  const abort = new AbortController(), end = Date.now() + STUDIO_WAIT_MS
  const ticket = Promise.race([getTicket(), new Promise<never>((_, reject) => { abort.signal.addEventListener('abort', () => reject(new Error('시간이 지났어요')), { once: true }) })]) // 네 컷이 같은 표를 쓴다
  const eyes = within(loadVision('faces').catch(() => undefined), FACE_WAIT_MS), masks = within(getSegmenter().catch(() => undefined), BODY_WAIT_MS)
  const done = shots.map(() => false)
  let stopped = false
  // 벽 지우기(장당 약 0.2초) · 오리기(장당 1~2초)는 한 장씩 — 네 장이 한꺼번에 와도 진단 화면이 멈추지 않게
  let turn: Promise<unknown> = Promise.resolve()
  const inTurn = <T,>(work: () => Promise<T>): Promise<T> => {
    const mine = turn.then(() => new Promise((next) => window.setTimeout(next, 30))).then(work)
    turn = mine.catch(() => undefined)
    return mine
  }
  const cuts: (Promise<HTMLCanvasElement | null> | undefined)[] = []
  let hung = false
  const cutOut = async (pic: HTMLCanvasElement) => {
    if (stopped || hung) return null
    const cut = await within(cutTone(pic), CUT_WAIT_MS)
    if (cut === undefined) hung = true // 모델이 안 온다 — 나머지 컷은 기다리지 않고 찍은 사진 그대로
    return cut ?? null
  }
  const cutHere = (i: number) => (cuts[i] ??= inTurn(() => cutOut(shots[i])))
  const over = window.setTimeout(() => abort.abort(), STUDIO_WAIT_MS)
  /** AI 사진이 와서 벽 지우기를 기다리는 컷 — 미리 오리지 않는다 */
  const here = shots.map(() => false)
  // 한 컷씩, 앞선 일이 끝난 뒤에 — 늦게 온 사진이 쓰지 않을 오리기 네 번을 다 기다리지 않게
  const backup = window.setTimeout(async () => { for (let i = 0; i < shots.length; i++) { await turn; if (!done[i] && !here[i]) await cutHere(i) } }, BACKUP_MS)
  const persons = shots.map(async (shot, i) => {
    try {
      const engine = await masks, body = engine ? await inTurn(async () => (stopped ? null : bodyOf(shot, engine))) : null, back = wallFor(shot, body)
      for (let again = false; ; again = true) {
        try {
          const pic = await askStudio(shot, i, back.wall, await ticket, show, abort.signal)
          here[i] = true
          return await inTurn(async () => personOf({ shot, body, ...back }, pic, await eyes, cutOut))
        } catch (error) {
          here[i] = false
          // 네 컷이 서로 다른 사진이 되지 않게, 거절이면 모두 그만둔다
          if (error instanceof Refused) abort.abort()
          if (abort.signal.aborted || again || error instanceof Blended || end - Date.now() < RETRY_NEEDS_MS) throw error
        }
      }
    } catch (error) {
      if (!stopped) console.warn(`[tone] 스튜디오 사진 ${i + 1}번째 컷 — 기기에서 오린다:`, error)
      return cutHere(i)
    } finally {
      done[i] = true
      if (done.every(Boolean)) { window.clearTimeout(over); window.clearTimeout(backup) }
    }
  })
  return { person: (i) => persons[i], settled: () => done.every(Boolean), stop: () => { stopped = true; window.clearTimeout(over); window.clearTimeout(backup); abort.abort() } }
}

/** 찍은 사진의 사람 자리 — 못 구하면 null */
function bodyOf(shot: HTMLCanvasElement, engine: ImageSegmenter): Body | null {
  try {
    const seen = engine.segment(shot), map = seen.confidenceMasks?.[0]
    // 여섯 갈래 모델은 첫 장이 배경, 두 갈래(예비) 모델은 한 장뿐이고 사람
    const v = map?.getAsFloat32Array(), back = v && seen.confidenceMasks!.length === 1 ? v.map((p) => 1 - p) : v
    const body = map && back ? { back, w: map.width, h: map.height } : null
    seen.close?.()
    return body
  } catch (error) {
    console.warn('[tone] 사람 자리를 못 봤다 — 옷 자리만 보고 벽 색을 고른다:', error)
    return null
  }
}

async function askStudio(shot: HTMLCanvasElement, cut: number, wall: Wall, ticket: string, show: string | undefined, signal: AbortSignal): Promise<HTMLCanvasElement> {
  const res = await fetch('/api/photobooth/tone/studio', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ ticket, show, cut, wall, photo: shot.toDataURL('image/jpeg', 0.92) }),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || typeof data?.image !== 'string') throw new ([401, 403, 404, 429, 503].includes(res.status) ? Refused : Error)(`${res.status} ${data?.error ?? ''}`)
  const img = new Image(); img.src = data.image; await img.decode()
  // 찍은 사진과 같은 크기 · 같은 자리로
  const pic = document.createElement('canvas'); pic.width = shot.width; pic.height = shot.height
  const g = pic.getContext('2d', { willReadFrequently: true })!, k = Math.max(pic.width / img.naturalWidth, pic.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k
  g.imageSmoothingQuality = 'high'; g.drawImage(img, (pic.width - w) / 2, (pic.height - h) / 2, w, h)
  return pic
}

async function personOf({ shot, body, wall, mixed }: { shot: HTMLCanvasElement; body: Body | null; wall: Wall; mixed: boolean }, pic: HTMLCanvasElement, eyes: FaceLandmarker | undefined, cutOut: (pic: HTMLCanvasElement) => Promise<HTMLCanvasElement | null>): Promise<HTMLCanvasElement> {
  const mine = eyes ? facesIn(shot, eyes) : []
  if (eyes && !sameFaces(mine, facesIn(pic, eyes))) throw new Error('얼굴 자리나 사람 수가 찍은 사진과 달라요')
  let out = keyWall(pic, wall)
  if (!out.ok) throw new Error(`단색 벽이 아니에요(${out.wall.toFixed(2)})`)
  // 벽과 같은 색 옷 — 사람 자리를 알려 주고 다시. 그래도 옷이 비면 기기에서 오린다
  const torn = out.half > HALF_MAX || (mine.length > 0 && gone(body, out.person, mine) > CHEST_GONE)
  if (mixed || torn) {
    const mask = await cutOut(pic)
    if (!mask && torn) throw new Blended('옷이 벽 색인데 사람 자리를 못 구했어요')
    if (mask) out = keyWall(pic, wall, mask)
    // 턱 아래만 센다 — 머리 옆으로 보이던 뒷사람이 (맞게) 지워진 것을 옷으로 보지 않게, 얼굴 · 머리가 옷의 구멍을 묽히지 않게
    const chin = mine.length ? Math.min(...mine.map((f) => f.y + f.h * 0.6)) : 0
    if (gone(body, out.person, undefined, chin) > BODY_GONE) throw new Blended('옷이 벽과 같이 지워졌어요')
  }
  return out.person
}

/** 뒤에 지나가던 사람은 세지 않는다 — 가장 큰 얼굴의 이 배보다 작으면 */
const PEER = 0.55
/** 얼굴 자리(그림 크기의 비율) · 크기가 이만큼까지는 달라도 같은 사진으로 본다 — 실제로는 0.3% 안쪽(2026-12-24 시험) */
const MOVE = 0.06, SCALE = 1.15

/** 얼굴 — 가운데(x · y)와 너비 · 높이, 모두 그림 크기의 비율 */
interface Face { x: number; y: number; w: number; h: number }

/** 뒤에 지나가던 사람은 빼고 큰 얼굴부터 */
function facesIn(src: HTMLCanvasElement, engine: FaceLandmarker): Face[] {
  const c = document.createElement('canvas'); c.width = 480; c.height = Math.round((480 * src.height) / src.width)
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
  const faces = engine.detect(c).faceLandmarks.map((m) => ({ x: (m[234].x + m[454].x) / 2, y: (m[10].y + m[152].y) / 2, w: Math.abs(m[454].x - m[234].x), h: m[152].y - m[10].y })).sort((a, b) => b.h - a.h)
  return faces.filter((f) => f.h >= faces[0].h * PEER)
}

/** 받은 사진이 찍은 사진 그대로인가 — 사람 수 · 가장 큰 얼굴의 자리와 크기. 찍은 사진에서 얼굴을 못 찾은 컷(손으로 가림)은 묻지 않는다 */
function sameFaces(shot: Face[], pic: Face[]): boolean {
  if (!shot.length) return true
  if (shot.length !== pic.length) return false
  const [a] = shot, [b] = pic, size = b.h / a.h
  return Math.hypot(a.x - b.x, a.y - b.y) < MOVE && size < SCALE && size > 1 / SCALE
}

/** 이만큼 넘게 지워졌으면 옷이 벽과 같이 지워진 것 — 가슴 자리 · 온몸(멀쩡한 사진은 0.7% 아래, 2026-12-24 시험) */
const CHEST_GONE = 0.05, BODY_GONE = 0.03
/**
 * 찍은 사진에서 분명히 사람인데 결과에서 비어 있는 몫. faces 를 주면 그 얼굴들의 어깨 아래 가슴 자리만 —
 * 손님 몸이 늘 가리는 자리라, 뒤에 지나가던 사람이 (맞게) 지워진 것을 옷이 지워졌다고 잘못 보지 않는다. 안 주면 from(그림 높이의 비율) 아래 온몸
 */
function gone(body: Body | null, person: HTMLCanvasElement, faces?: Face[], from = 0): number {
  if (!body) return 0
  const { back, w, h } = body, c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(person, 0, 0, w, h)
  const d = g.getImageData(0, 0, w, h).data
  const share = (x0: number, x1: number, y0: number) => {
    let all = 0, empty = 0
    for (let y = Math.max(0, Math.round(y0 * h)); y < h; y++) for (let x = Math.max(0, Math.round(x0 * w)), end = Math.min(w, x1 * w); x < end; x++) if (back[y * w + x] < 0.1) { all++; if (d[(y * w + x) * 4 + 3] < 128) empty++ }
    return all > back.length * 0.01 ? empty / all : 0
  }
  return faces ? Math.max(...faces.map((f) => share(f.x - f.w, f.x + f.w, f.y + f.h * 1.15))) : share(0, 1, from)
}
