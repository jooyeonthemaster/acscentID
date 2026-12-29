// 프로그램 결과 저장(부스) — 사진은 /api/photobooth/result, 영상은 /api/photobooth/media 로 업로드 주소를 받아 저장소에 바로.
// 둘 다 7일 보관(펀그라운드 별내 화면 site=funground 의 사진은 24시간 — 서버가 site 표시로 고른다), QR 은 폰에서 여는 페이지 주소.
// 촬영 통계(/api/photobooth/shot, mode 'program')는 매장에서만 남긴다.
import QRCode from 'qrcode'
import { FUNGROUND_SITE, isFungroundSite } from '@/lib/funground/demo'
import { formatResultKeep, RESULT_PHOTO_SHORT_TTL_HOURS, RESULT_PHOTO_TTL_HOURS } from '@/lib/photobooth/result-photo'
import { shareOrigin } from '@/lib/photobooth/share-origin'

export interface SavedLink {
  /** 폰에서 여는 전체 주소(QR) */
  url: string
  qr: string
  /** 사진 /booth/photo/<token> · 영상 /booth/video/<token> 의 token */
  token: string
  kind: 'photo' | 'video'
}

async function readError(res: Response, fallback: string) {
  const data = await res.json().catch(() => ({}))
  return new Error(typeof data?.error === 'string' ? data.error : fallback)
}

export async function makeScreenQr(url: string): Promise<string> {
  return QRCode.toDataURL(url, { width: 520, margin: 1, errorCorrectionLevel: 'M' })
}

/** 이 화면에서 올리는 사진의 보관 시간 — 펀그라운드 24시간, 그 밖 7일(동의 문구용. 실제 기간은 서버가 정해 토큰에 넣는다) */
export function photoKeepHours(): number {
  return isFungroundSite() ? RESULT_PHOTO_SHORT_TTL_HOURS : RESULT_PHOTO_TTL_HOURS
}

/** 동의 문구의 보관 기간 — '24시간'(펀그라운드) · '7일' */
export function photoKeepLabel(): string {
  return formatResultKeep(photoKeepHours())
}

/** 사진(JPEG data URL) 올리기 → 폰 저장 페이지. 펀그라운드 화면이면 site 표시를 붙여 24시간 보관으로 */
/** site: 'jimff' — JIMFFLEX 부스 결과는 행사 끝나고 30일 보관(result-photo.ts). 없으면 펀그라운드 화면만 표시 */
/** timeoutMs: 이만큼 지나면 요청을 실제로 끊는다(기다리기만 그만두면 연결을 붙들고 있어 다음 요청이 밀린다 — JIMFF 2026-12-25) */
export async function savePhoto(ticket: string, jpeg: string, site?: 'jimff', timeoutMs = 45_000): Promise<SavedLink> {
  const res = await fetch('/api/photobooth/result', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, imageBase64: jpeg, ...(site ? { site } : isFungroundSite() ? { site: FUNGROUND_SITE } : {}) }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw await readError(res, '사진을 올리지 못했어요.')
  const data = await res.json()
  // 프로그램 사진은 브랜드 표기 없이(plain=1) 보여 준다
  const url = `${shareOrigin()}${data.path}?plain=1`
  return { url, qr: await makeScreenQr(url), token: String(data.token), kind: 'photo' }
}

/** JIMFFLEX — 방금 올린 사진(group 토큰)에 덧붙는 사주 · 관상 결과지 한 장(part 's1'~'s4' · 'f1'~'f4', 2026-12-20) */
export async function savePart(ticket: string, jpeg: string, group: string, part: string, timeoutMs = 25_000): Promise<void> {
  const res = await fetch('/api/photobooth/result', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, imageBase64: jpeg, site: 'jimff', group, part }),
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw await readError(res, '결과지를 올리지 못했어요.')
}

/** 영상 올리기 — 업로드 주소를 받고 저장소로 바로(진행률은 실제 보낸 바이트) */
export async function saveVideo(ticket: string, blob: Blob, onProgress: (ratio: number) => void, signal?: AbortSignal): Promise<SavedLink> {
  const res = await fetch('/api/photobooth/media', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket, mime: blob.type, size: blob.size }), signal,
  })
  if (!res.ok) throw await readError(res, '영상을 올릴 준비를 하지 못했어요.')
  const { uploadUrl, path, token } = await res.json()
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl)
    xhr.setRequestHeader('Content-Type', blob.type)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total) }
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`영상을 올리지 못했어요 (${xhr.status}).`)))
    xhr.onerror = () => reject(new Error('네트워크가 끊겨 영상을 올리지 못했어요.'))
    xhr.onabort = () => reject(new Error('영상 올리기를 멈췄어요.'))
    signal?.addEventListener('abort', () => xhr.abort())
    xhr.send(blob)
  })
  onProgress(1)
  const url = `${shareOrigin()}${path}`
  return { url, qr: await makeScreenQr(url), token: String(token), kind: 'video' }
}

/** QR 을 다시 보여 줄 때 — 파일이 아직 받을 수 있는지 */
export async function linkAlive(link: SavedLink): Promise<boolean> {
  try {
    const res = await fetch(link.kind === 'video' ? `/api/photobooth/media/${link.token}?check=1` : `/api/photobooth/result/${link.token}`, { method: link.kind === 'video' ? 'GET' : 'HEAD', cache: 'no-store' })
    return res.ok
  } catch {
    return false
  }
}

/** 매장 촬영 통계 — 실패해도 손님 흐름은 그대로 */
export async function logProgramShot(program: string): Promise<string | null> {
  try {
    const res = await fetch('/api/photobooth/shot', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'program', cut_count: 1, frame_title: program }),
    })
    const data = await res.json().catch(() => ({}))
    return res.ok && typeof data.id === 'string' ? data.id : null
  } catch {
    return null
  }
}

export function markProgramShot(id: string | null, patch: { printed?: boolean; downloaded?: boolean }) {
  if (!id) return
  void fetch('/api/photobooth/shot', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...patch }) }).catch(() => undefined)
}

/**
 * 화면에 보일 오류 문구 — 네트워크가 끊겨 브라우저가 낸 영어 원문(「Failed to fetch」 등 TypeError)은 고정 한국어로,
 * 서버가 준 한국어 문구는 그대로(2026-12-08 펀그라운드 UX 점검 #6)
 */
export function friendlyError(cause: unknown, fallback: string): string {
  if (cause instanceof TypeError || (cause instanceof DOMException && ['AbortError', 'TimeoutError'].includes(cause.name))) return '인터넷 연결이 잠깐 끊겼어요. 다시 해 볼까요?'
  if (cause instanceof Error && cause.message && /[가-힣]/.test(cause.message)) return cause.message
  return fallback
}
