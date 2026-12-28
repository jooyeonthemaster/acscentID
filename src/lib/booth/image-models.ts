// 부스 AI 사진 모델 표 · 프로그램별 첫 모델 · OpenRouter images API 요청(서버 전용).
// 2026-11-14 모델 비교 시험(펀그라운드 별내 PJ-2612-09, 지금 부스 지시문 × 36 입력 × 3 모델 — 메모: seedream-booth-test-2026-11):
//   - Seedream 5.0 Flash: 장당 약 $0.018 · 평균 15초 · 1366×2048 · 실패 0/36 · 사진형(옷 · 배경만 바꿈) 얼굴 유사도 0.87(Gemini 0.69)
//   - 나이 들기(타임캡슐 · ANSAN) · 캐리커처 · 수채는 약해서 Gemini 를 그대로 쓴다
// 그래서 지금은 펀그라운드 데모(주소 site=funground)의 옷 · 배경만 바꾸는 6종에만 Seedream 을 먼저 쓴다. 매장 · 행사 · 다른 데모는 그대로
// (src/lib/booth/idol-generate.ts — Gemini 3 Pro Image → 2.5 Flash Image). 아이 얼굴(0~17세) 시험 전에는 운영 기본을 바꾸지 않는다.
//
// 키: 펀그라운드 전용 OPENROUTER_FUNGROUND_API_KEY 만 쓴다(사용자가 정한 키 — ~/.claude/CLAUDE.md 키 규칙). 없으면 503.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다 — 로그에는 모델 · 프로그램 · 인원 · 걸린 시간 · usage.cost 만 남긴다.

import sharp from 'sharp'
import type { ProgramId } from './programs/catalog'
import { fgLookPrompt, type FgLookId } from '@/lib/funground/color-looks'
import type { PersonalColorTypeId } from '@/types/analysis'
import { IdolError } from './idol-generate'
import { isOpenRouterBudgetError } from '@/lib/gemini/client'

export type ImageApi = 'images' | 'chat'

export interface ImageModel {
  /** OpenRouter 모델 id */
  id: string
  /** images: POST /api/v1/images(+ input_references) · chat: POST /api/v1/chat/completions(modalities image) */
  api: ImageApi
  /** 2026-11-14 시험의 장당 비용(USD, 참고) */
  usdPerImage: number
  /** 이 모델에만 늘 같이 보내는 images API 값(예: 해상도) */
  params?: Record<string, unknown>
}

export const IMAGE_MODELS = {
  'seedream-5-flash': { id: 'bytedance-seed/seedream-5-0-flash', api: 'images', usdPerImage: 0.018 },
  'gemini-3-pro-image': { id: 'google/gemini-3-pro-image-preview', api: 'chat', usdPerImage: 0.139 },
  // 2026-11-14 가상 어린이 5건 비교(타임캡슐 지시문): 얼굴 유사도 0.61~0.81(Gemini 3 Pro 0.55~0.75) · 나이 반영도 더 크다 · 1024×1536 · 23~41초
  'gpt-image-2.6-sunburst': { id: 'openai/gpt-image-2.6-sunburst', api: 'images', usdPerImage: 0.045 },
  'gemini-2.5-flash-image': { id: 'google/gemini-2.5-flash-image', api: 'chat', usdPerImage: 0.039 },
  // 2026-12-13 JIMFFLEX 레드카펫 비교(가상 인물 4건 · 참고 그림 3장) — 값은 jimff/awards.ts 머리말
  'nano-banana-3': { id: 'google/gemini-nano-banana-3', api: 'images', usdPerImage: 0.073, params: { resolution: '2K' } },
  // 2026-12-23 JIMFFLEX 옷만 바꾸기 — 손님 30팀 비교: 2K 와 품질 · 얼굴 확인 같고(30/30) 832×1248 · 장당 $0.045(2K $0.063) · 11.8초
  'nano-banana-3-1k': { id: 'google/gemini-nano-banana-3', api: 'images', usdPerImage: 0.045, params: { resolution: '1K' } },
  'flux-3': { id: 'black-forest-labs/flux-3-image', api: 'images', usdPerImage: 0.07, params: { resolution: '1.5K' } },
} as const satisfies Record<string, ImageModel>
export type ImageModelKey = keyof typeof IMAGE_MODELS

/** 첫 모델이 실패 · 시간 초과면 넘기는 예비 모델 — 부스 공통 예비 모델(idol-generate.ts FALLBACK_MODEL)과 같다 */
export const FALLBACK_IMAGE_MODEL: ImageModelKey = 'gemini-2.5-flash-image'

/**
 * 펀그라운드 데모의 프로그램별 첫 모델 — 여기 있는 프로그램만 펀그라운드 생성(이 파일)으로 간다.
 * 옷 · 배경만 바꾸는 사진형 6종(A안 AI 포토). 나이 들기 · 캐리커처는 넣지 않는다(시험에서 약했다)
 */
export const FUNGROUND_PRIMARY: Partial<Record<ProgramId, ImageModelKey>> = {
  // A안 LATER! 타임캡슐 — 2026-11-14 사용자 결정: Gemini 3 Pro Image($0.138) → GPT Image 2.6 Sunburst(약 $0.045).
  // 같은 날 가상 어린이 비교에서 얼굴 유사도 · 나이 반영 모두 Gemini 3 Pro 보다 나았다. Seedream 은 나이를 거의 안 바꾸고 남매 중 한 명을 뺐다
  timecapsule: 'gpt-image-2.6-sunburst',
  // A안 DREAM! 꿈의 직업 포토 — 옷 · 배경만 바꾸는 사진형(Seedream 이 얼굴을 가장 잘 지킨다)
  dream: 'seedream-5-flash',
  // 아래는 데모 목록에서 뺀 프로그램(주소로만 열린다)
  'idol-makeup': 'seedream-5-flash',
  'fashion-time': 'seedream-5-flash',
  graduation: 'seedream-5-flash',
  'fan-card': 'seedream-5-flash',
  quest: 'seedream-5-flash',
  mvp: 'seedream-5-flash',
}

const fungroundKey = () => process.env.OPENROUTER_FUNGROUND_API_KEY || ''
export const fungroundImageConfigured = () => Boolean(fungroundKey())

interface ImageReply {
  /** data:image/… URL */
  url: string | null
  /** OpenRouter usage.cost(USD) — 응답에 없으면 null */
  cost: number | null
  error?: string
}

/** 요청에 쓰는 키와 기록 이름(X-Title) — 프로젝트마다 다른 키(~/.claude/CLAUDE.md 키 규칙) */
interface ImageKey { value: string; title: string }

const isDataImage = (value: string) => /^data:image\/(jpeg|png|webp);base64,/.test(value)

/** OpenRouter images API — Seedream 등. 받은 그림이 주소면 내려받아 data URL 로 */
/** 제한 시간 + 부르는 쪽 취소(겹쳐 보낸 요청 중 늦은 쪽 끊기 — jimff) */
const limitSignal = (timeout: number, signal?: AbortSignal): AbortSignal => (signal ? AbortSignal.any([AbortSignal.timeout(timeout), signal]) : AbortSignal.timeout(timeout))

async function requestImagesApi(model: string, prompt: string, refs: string[], aspect: string, timeout: number, key: ImageKey, extra: Record<string, unknown> = {}, signal?: AbortSignal): Promise<ImageReply> {
  const res = await fetch('https://openrouter.ai/api/v1/images', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key.value}`, 'Content-Type': 'application/json', 'X-Title': key.title },
    body: JSON.stringify({ model, prompt, aspect_ratio: aspect, ...extra, input_references: refs.map((url) => ({ type: 'image_url', image_url: { url } })) }),
    signal: limitSignal(timeout, signal),
  })
  const raw = await res.text()
  let data: { data?: { b64_json?: string; url?: string }[]; usage?: { cost?: number }; error?: { message?: string } }
  try { data = JSON.parse(raw) } catch { return { url: null, cost: null, error: `HTTP ${res.status} ${raw.slice(0, 200)}` } }
  const cost = typeof data.usage?.cost === 'number' ? data.usage.cost : null
  const item = data.data?.[0]
  if (!res.ok || data.error || !item) return { url: null, cost, error: `HTTP ${res.status} ${data.error?.message ?? raw.slice(0, 200)}` }
  if (item.b64_json) return { url: `data:image/png;base64,${item.b64_json}`, cost }
  const href = item.url ?? ''
  if (isDataImage(href)) return { url: href, cost }
  if (!/^https:\/\//.test(href)) return { url: null, cost, error: 'no image in reply' }
  const img = await fetch(href, { signal: AbortSignal.timeout(30_000) })
  if (!img.ok) return { url: null, cost, error: `download ${img.status}` }
  const type = img.headers.get('content-type')?.split(';')[0] || 'image/png'
  return { url: `data:${type};base64,${Buffer.from(await img.arrayBuffer()).toString('base64')}`, cost }
}

/** OpenRouter chat completions(이미지 출력) — Gemini 이미지 모델. 부스 공통 요청(idol-generate.ts requestImage)과 같은 모양 */
async function requestChatImage(model: string, prompt: string, refs: string[], aspect: string, timeout: number, key: ImageKey, signal?: AbortSignal): Promise<ImageReply> {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key.value}`, 'Content-Type': 'application/json', 'X-Title': key.title },
    body: JSON.stringify({
      model,
      modalities: ['image', 'text'],
      // Gemini 3 Pro Image 는 2K(1696×2528)를 같은 값에 준다 — 인화 원판(1200×1800)보다 크게(idol-generate.ts 와 같은 규칙)
      image_config: model.includes('gemini-3') ? { aspect_ratio: aspect, image_size: '2K' } : { aspect_ratio: aspect },
      usage: { include: true },
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, ...refs.map((url) => ({ type: 'image_url', image_url: { url } }))] }],
    }),
    signal: limitSignal(timeout, signal),
  })
  const raw = await res.text()
  let data: { choices?: { finish_reason?: string; message?: { images?: { image_url?: { url?: string } }[] } }[]; usage?: { cost?: number }; error?: { message?: string } }
  try { data = JSON.parse(raw) } catch { return { url: null, cost: null, error: `HTTP ${res.status} ${raw.slice(0, 200)}` } }
  const cost = typeof data.usage?.cost === 'number' ? data.usage.cost : null
  const url = data.choices?.[0]?.message?.images?.[0]?.image_url?.url
  if (!res.ok || data.error || !url || !isDataImage(url)) {
    return { url: null, cost, error: `HTTP ${res.status} ${data.error?.message ?? `finish=${data.choices?.[0]?.finish_reason ?? '-'}`}` }
  }
  return { url, cost }
}

export interface GeneratedImage {
  /** 인화 원판용 JPEG data URL(긴 변 1800 이하) */
  image: string
  model: string
  /** 이 사진에 든 비용 합(실패한 시도 포함, USD) — 응답에 없으면 null */
  cost: number | null
  seconds: number
}

/**
 * 펀그라운드 데모 AI 사진 한 장 — 프로그램의 첫 모델(Seedream) → 실패 · 시간 초과면 예비 모델(Gemini 2.5 Flash Image).
 * 첫 시도 60초 · 예비 45초(라우트 maxDuration 120초 안). 데모 상한(하루 · 1분)은 부르는 쪽(라우트)이 먼저 센다.
 */
/** 펀그라운드 프로그램별 그림 비율(없으면 세로 2:3) — DREAM! 은 가로 4:3: 인화 포스터 사진 칸(1072×770)이 가로라 세로 사진은 양옆이 흐린 띠로 남았다(2026-12-08 사용자 지시) */
const FUNGROUND_ASPECT: Partial<Record<ProgramId, ImageAspect>> = { dream: '4:3' }

export async function generateFungroundImage(programId: ProgramId, prompt: string, photos: string[], label: string): Promise<GeneratedImage> {
  if (!fungroundImageConfigured()) throw new IdolError('펀그라운드 데모용 AI 키가 아직 설정되지 않았어요.', 503)
  const primary = FUNGROUND_PRIMARY[programId] ?? FALLBACK_IMAGE_MODEL
  return generateWithModels({
    key: { value: fungroundKey(), title: "AC'SCENT photobooth funground" }, log: 'funground-image',
    attempts: [[primary, 60_000], [FALLBACK_IMAGE_MODEL, 45_000]], prompt, photos, label, aspect: FUNGROUND_ASPECT[programId],
  })
}

/** 요청하는 그림 비율 — 부스 인화는 2:3 · 3:2, COLOR! 옷 입히기는 찍은 사진 비율 그대로(구도를 지켜야 원본 얼굴을 다시 얹을 수 있다) */
export type ImageAspect = '2:3' | '3:2' | '3:4' | '4:3' | '9:16' | '16:9' | '1:1'

/**
 * 모델 순서대로 한 장 — 실패 · 시간 초과면 다음 모델. 받은 그림은 JPEG(긴 변 1800 이하)로.
 * 손님 사진은 기록하지 않고 모델 · 요약(label) · 걸린 시간 · usage.cost 만 남긴다
 */
export async function generateWithModels({ key, log, attempts, prompt, photos, label, aspect = '2:3', extra, budgetWaits: waits, signal, onBudget, raw = false }: {
  key: ImageKey
  /** 로그 머리말 */
  log: string
  attempts: [ImageModelKey, number][]
  prompt: string
  photos: string[]
  label: string
  aspect?: ImageAspect
  /** images API 에 더 보낼 값(예: GPT Image quality 'high') — chat API 모델에는 보내지 않는다 */
  extra?: Record<string, unknown>
  /** 402(잔액 · 진행 중 예산)일 때 같은 모델로 다시 보내기 전 기다림(차례대로). 없으면 [3초, 6초] */
  budgetWaits?: number[]
  /** 부르는 쪽 취소 — 취소되면 다음 모델로 넘어가지 않고 바로 실패 */
  signal?: AbortSignal
  /** 402 를 받을 때마다(부르는 쪽이 겹쳐 보내기를 쉰다 — jimff) */
  onBudget?: () => void
  /** true 면 받은 그림을 다시 JPEG 로 만들지 않고 그대로(부르는 쪽이 크기 · 품질을 정한다) */
  raw?: boolean
}): Promise<GeneratedImage> {
  if (!photos.length || photos.some((p) => !isDataImage(p) || p.length > 3_000_000)) throw new IdolError('사진 형식이 올바르지 않아요.', 400)
  const started = Date.now()
  let spent = 0
  let anyCost = false
  // 잔액 · 진행 중 예산 부족(402)이면 같은 모델로 기다렸다가 다시(한 번 부를 때 모두 합쳐 두 번 · 3초 → 6초, 2026-12-23).
  // 바로 다음 모델로 가면 같은 이유로 곧장 또 거절됐다. 다시 보낼 때의 제한 시간은 그 모델 몫에서 이미 쓴 시간 · 기다린 시간을 뺀 만큼 —
  // 그래서 모두 합친 최악 시간이 attempts 합계를 넘지 않는다(경로 maxDuration 60초에 55초를 쓰는 곳이 있다). 남은 몫이 10초 아래면 다시 보내지 않는다
  const budgetWaits = [...(waits ?? [3_000, 6_000])]
  const queue = [...attempts]
  while (queue.length) {
    if (signal?.aborted) break
    const [modelKey, timeout] = queue.shift()!
    const model: ImageModel = IMAGE_MODELS[modelKey]
    const t0 = Date.now()
    let reply: ImageReply
    try {
      reply = model.api === 'images'
        ? await requestImagesApi(model.id, prompt, photos, aspect, timeout, key, { ...model.params, ...extra }, signal)
        : await requestChatImage(model.id, prompt, photos, aspect, timeout, key, signal)
    } catch (error) {
      reply = { url: null, cost: null, error: error instanceof Error ? error.message : String(error) }
    }
    if (reply.cost !== null) { spent += reply.cost; anyCost = true }
    const took = `${Math.round((Date.now() - t0) / 1000)}s`
    if (!reply.url) {
      if (signal?.aborted) { console.log(`[${log}] 그만둠`, model.id, label, took); break }
      console.error(`[${log}] 실패`, model.id, label, took, `cost=${reply.cost ?? '-'}`, reply.error?.slice(0, 200))
      const budget = Boolean(reply.error && isOpenRouterBudgetError(reply.error))
      if (budget) onBudget?.()
      const wait = budget ? budgetWaits[0] : undefined
      const left = wait ? timeout - (Date.now() - t0) - wait : 0
      if (wait && left >= 10_000) {
        budgetWaits.shift()
        console.warn(`[${log}] 잔액 · 진행 중 예산 부족 — ${wait / 1000}초 뒤 같은 모델로 다시(제한 ${Math.round(left / 1000)}초)`, label)
        await new Promise((resolve) => setTimeout(resolve, wait))
        queue.unshift([modelKey, left])
      }
      continue
    }
    const seconds0 = Math.round((Date.now() - started) / 100) / 10
    const cost0 = anyCost ? Math.round(spent * 100000) / 100000 : null
    if (raw) {
      console.log(`[${log}] 생성`, model.id, label, took, `cost=${cost0 ?? '-'}`)
      return { image: reply.url, model: model.id, cost: cost0, seconds: seconds0 }
    }
    // 응답 크기(4.5MB 제한)와 부스 전송을 줄이려 JPEG 로 — 긴 변 1800 이하(부스 공통과 같다)
    const jpeg = await sharp(Buffer.from(reply.url.slice(reply.url.indexOf(',') + 1), 'base64'))
      .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 90 })
      .toBuffer()
    const seconds = Math.round((Date.now() - started) / 100) / 10
    const cost = anyCost ? Math.round(spent * 100000) / 100000 : null
    console.log(`[${log}] 생성`, model.id, label, took, `cost=${cost ?? '-'}`)
    return { image: `data:image/jpeg;base64,${jpeg.toString('base64')}`, model: model.id, cost, seconds }
  }
  throw new IdolError(signal?.aborted ? 'AI 요청을 그만뒀어요.' : 'AI 사진을 만들지 못했어요.', 502)
}

/**
 * 펀그라운드 A안 결과 카드의 아바타 스티커(2026-11-26) — 찍은 사진 → 귀여운 캐릭터 그림 한 장(흰 바탕, 화면이 바탕을 지우고 흰 테두리를 두른다).
 * 캐릭터 · 캐리커처는 Seedream 이 약해(위 시험) Gemini 2.5 Flash Image 먼저 → 실패면 Seedream. 키는 펀그라운드 키만.
 */
export async function generateFungroundAvatar(photo: string, label: string): Promise<GeneratedImage> {
  if (!fungroundImageConfigured()) throw new IdolError('펀그라운드 데모용 AI 키가 아직 설정되지 않았어요.', 503)
  return generateWithModels({
    key: { value: fungroundKey(), title: "AC'SCENT funground avatar" }, log: 'funground-avatar',
    attempts: [['gemini-2.5-flash-image', 45_000], ['seedream-5-flash', 30_000]], prompt: FUNGROUND_AVATAR_PROMPT, photos: [photo], label,
  })
}

const FUNGROUND_AVATAR_PROMPT = [
  'Turn the person (or people) in this photo into ONE cute sticker character illustration.',
  'Style: adorable chibi cartoon character — big head, small body, full body from head to shoes, standing in a cheerful friendly pose (a small wave or a peace sign).',
  'Keep each person clearly recognizable: the same hairstyle and hair color, face shape, eye shape, skin tone, glasses if any, and the same clothes and colors as in the photo.',
  'Keep the same age — children must stay children. Friendly, wholesome, suitable for kids.',
  'If there are several people, draw all of them side by side, the same number of people as in the photo.',
  'Clean flat vector illustration with bold smooth dark outlines and soft simple cel shading, bright cheerful colors.',
  'Background: completely plain pure white (#FFFFFF), nothing else — no ground, no shadow under the feet, no text, no letters, no border, no frame, no sticker outline.',
  'Center the character with generous empty white margin on every side.',
].join(' ')

/**
 * 펀그라운드 COLOR! 「퍼스널 컬러 화보」(2026-12-17 사용자 지시 — 수원 행사 COLOR! 의 결과 그림처럼, 한 사람 한 장).
 * 지시문은 수원판(tone-event.ts tonePortraitPrompt — 고치지 않음)에서 옷 · 배경 · 조명만 유형별 추천 색(53) × 콘셉트 6 으로 바꾼 것(funground/color-looks.ts), 아이 · 청소년은 화장 없음.
 * 시험(2026-12-17, 2명 × 4유형): 12~18초 · $0.018 · 얼굴 그대로. 실패 · 시간 초과면 Seedream 한 번 더. 키는 펀그라운드 키만.
 */
export async function generateFungroundColorPortrait(photo: string, typeId: PersonalColorTypeId, look: FgLookId, hero: number): Promise<GeneratedImage> {
  if (!fungroundImageConfigured()) throw new IdolError('펀그라운드 데모용 AI 키가 아직 설정되지 않았어요.', 503)
  return generateWithModels({
    key: { value: fungroundKey(), title: "AC'SCENT funground color portrait" }, log: 'funground-color-portrait',
    attempts: [['seedream-5-flash', 45_000], ['seedream-5-flash', 45_000]], prompt: fgLookPrompt(typeId, look, hero), photos: [photo], label: `${typeId} ${look} #${hero}`, aspect: '3:4',
  })
}

/**
 * 펀그라운드 NEXT! 결과 「직업 모습」(2026-12-08 사용자 지시) — 추천 직업 셋을 찍은 사진의 나에게 입힌다(옷차림 + 일터 배경).
 * 시험(design-review/career-look-test-20261208, 가상 3명 · 2~70대 × 직업 8장): 얼굴 · 머리 · 안경 그대로, 옷 · 일터만 자연스럽게 바뀜.
 * 찍은 사진 비율로 요청하고, 화면이 원본 얼굴을 다시 얹는다. 실패하면 Seedream 한 번 더. 키는 펀그라운드 키만.
 */
export async function generateFungroundCareerLook(photo: string, prompt: string, aspect: ImageAspect, label: string): Promise<GeneratedImage> {
  if (!fungroundImageConfigured()) throw new IdolError('펀그라운드 데모용 AI 키가 아직 설정되지 않았어요.', 503)
  return generateWithModels({
    key: { value: fungroundKey(), title: "AC'SCENT funground career look" }, log: 'funground-career-look',
    attempts: [['seedream-5-flash', 40_000], ['seedream-5-flash', 40_000]], prompt, photos: [photo], label, aspect,
  })
}

/**
 * 펀그라운드 FUTURE NEWS! 「현장 사진」(2026-12-08 사용자 지시) — 찍은 사진(1~4명)을 2046년 그 꿈을 이룬 보도 현장 사진으로.
 * 시험(design-review/news-photo-test-20261208, 가상 4장 · 둘이 찍은 사진 포함): 취재진 · 환호 · 꽃가루까지 현장감, ArcFace 0.92~0.94(사람을 조금 당겨 찍어 원본 얼굴은 얹지 않는다).
 * 11~14초 · $0.018. 실패하면 Seedream 한 번 더, 그래도 안 되면 화면이 예전 방식(오려 낸 사람 + 장면 그림)으로. 키는 펀그라운드 키만.
 */
export async function generateFungroundNewsPhoto(photo: string, prompt: string, aspect: ImageAspect, label: string): Promise<GeneratedImage> {
  if (!fungroundImageConfigured()) throw new IdolError('펀그라운드 데모용 AI 키가 아직 설정되지 않았어요.', 503)
  return generateWithModels({
    key: { value: fungroundKey(), title: "AC'SCENT funground news photo" }, log: 'funground-news-photo',
    attempts: [['seedream-5-flash', 40_000], ['seedream-5-flash', 40_000]], prompt, photos: [photo], label, aspect,
  })
}

/**
 * 펀그라운드 FORTUNE! 결과 「일간 풍경 + 행운색 옷」(2026-12-08 사용자 결정) — 찍은 사진의 나를 일간 풍경 속 행운색 옷으로.
 * 시험(design-review/fortune-look-test-20261208): 얼굴 그대로, 10~14초 · $0.018. 구도를 지켜 화면이 원본 얼굴을 다시 얹는다. 키는 펀그라운드 키만.
 */
export async function generateFungroundFortuneLook(photo: string, prompt: string, aspect: ImageAspect, label: string): Promise<GeneratedImage> {
  if (!fungroundImageConfigured()) throw new IdolError('펀그라운드 데모용 AI 키가 아직 설정되지 않았어요.', 503)
  return generateWithModels({
    key: { value: fungroundKey(), title: "AC'SCENT funground fortune look" }, log: 'funground-fortune-look',
    attempts: [['seedream-5-flash', 40_000], ['seedream-5-flash', 40_000]], prompt, photos: [photo], label, aspect,
  })
}
