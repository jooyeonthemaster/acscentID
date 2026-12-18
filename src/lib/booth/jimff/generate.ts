// 「JIMFFLEX」 AI 시상식 의상 · 수상 문구 생성(서버 전용) — /api/photobooth/jimff 가 부른다.
// 사진: 손님 사진 + 포토존 판(사람 없는 레드카펫 포토월) 두 장으로 레드카펫 정식 사진을 다시 만든다. Seedream 5.0 Flash 먼저(부스 비교 시험에서 얼굴 유사도가 가장 높았다 — image-models.ts 머리말),
//       실패 · 시간 초과면 부스 공통 예비 모델. 컷마다 따로, 네 컷을 함께 보낸다.
// 수상: 첫 컷(평상복 원본)을 보고 Gemini 3 Flash 가 수상 부문 + 한 줄 심사평 — 못 쓰면 기본 수상.
// 키: 이 행사 전용 OPENROUTER_JIMFF_API_KEY 만 쓴다(~/.claude/CLAUDE.md 키 규칙 — 다른 프로젝트 키를 빌리지 않는다). 없으면 503 → 부스는 평상복 원본으로 인화.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다 — 로그에는 모델 · 걸린 시간 · 비용만.

import { askBoothVision, IdolError } from '../idol-generate'
import { FALLBACK_IMAGE_MODEL, generateWithModels, type ImageModelKey } from '../image-models'
import { extractJsonObject } from '@/lib/kiosk/program-core'
import { awardPrompt, BODY_REF_PATH, fallbackAward, parseAward, PHOTO_ZONE_PATH, scenePrompt, type JimffAiModel, type JimffAward, type JimffSeason } from './awards'

const key = () => process.env.OPENROUTER_JIMFF_API_KEY || ''
export const jimffConfigured = () => Boolean(key())

const AWARD_MODEL = 'google/gemini-3-flash-preview'

/** 포토존 판 · 몸 비율 견본 — 서버 자신의 주소(public/)에서 한 번 받아 둔다. Vercel 함수 묶음에 public/ 이 들어가지 않아 fs 대신 fetch */
const assets = new Map<string, Promise<string>>()
function ownAsset(path: string, origin: string): Promise<string> {
  let got = assets.get(path)
  if (!got) {
    got = (async () => {
      const res = await fetch(new URL(path, origin), { cache: 'force-cache' })
      if (!res.ok) throw new Error(`${path} ${res.status}`)
      return `data:image/jpeg;base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`
    })().catch((error) => { assets.delete(path); throw error })
    assets.set(path, got)
  }
  return got
}
/** [포토존 판, 몸 비율 견본] — 프롬프트의 image 2 · image 3 */
export const sceneRefs = (origin: string) => Promise.all([ownAsset(PHOTO_ZONE_PATH, origin), ownAsset(BODY_REF_PATH, origin)])

/** 한 컷 — 손님 사진 + 포토존 판 + 몸 비율 견본으로 레드카펫 시상식 사진. 실패하면 null(그 칸은 원본) */
/** 모델 순서 · 시간 — best 는 GPT 가 늦거나 실패하면 Seedream(빠름)으로, mid 는 FLUX.3 → 값이 같은 Nano Banana 3. 합이 라우트 maxDuration(180초) 안 */
const ATTEMPTS: Record<JimffAiModel, [ImageModelKey, number][]> = {
  best: [['gpt-image-2.6-sunburst', 115_000], ['seedream-5-flash', 45_000]],
  mid: [['flux-3', 90_000], ['nano-banana-3', 70_000]],
  fast: [['seedream-5-flash', 55_000], [FALLBACK_IMAGE_MODEL, 45_000]],
}

/** 가로 카메라(부스 설정 orientation 'landscape', 2026-12-18)로 찍은 컷 — 가로 그림으로 받고, 무대를 옆으로 넓혀 그리게 한 줄 더 */
const WIDE_NOTE = 'Format: this is a WIDE landscape photo (4:3). Extend the red backdrop, the valance and the carpet naturally to the left and right so the wall fills the whole width; keep the people centred and just as tall in the frame.'

export async function dressOne(photo: string, refs: string[], season: JimffSeason, model: JimffAiModel, label: string, wide = false): Promise<string | null> {
  try {
    const made = await generateWithModels({
      key: { value: key(), title: "AC'SCENT photobooth jimff" }, log: 'jimff-outfit',
      attempts: ATTEMPTS[model],
      prompt: wide ? `${scenePrompt(season, model)}\n${WIDE_NOTE}` : scenePrompt(season, model), photos: [photo, ...refs], label, aspect: wide ? '4:3' : '3:4',
    })
    return made.image
  } catch (error) {
    console.error('[jimff-outfit] 실패', label, error instanceof Error ? error.message : error)
    return null
  }
}

export async function writeAward(photo: string, season: JimffSeason): Promise<{ award: JimffAward; ai: boolean }> {
  const text = await askBoothVision(AWARD_MODEL, 20_000, awardPrompt(season), [photo], key())
  if (text) {
    try {
      const award = parseAward(extractJsonObject(text))
      if (award) return { award, ai: true }
    } catch { /* 형식 틀림 — 기본 수상 */ }
  }
  return { award: fallbackAward(), ai: false }
}

export async function makeJimffAwards(photos: string[], season: JimffSeason, model: JimffAiModel, origin: string, wide = false) {
  if (!jimffConfigured()) throw new IdolError('이 부스의 AI 키가 아직 설정되지 않았어요. 평상복 사진으로 인화해요.', 503)
  const started = Date.now()
  const refs = await sceneRefs(origin)
  const [images, award] = await Promise.all([
    Promise.all(photos.map((p, i) => dressOne(p, refs, season, model, `${season} ${i + 1}/${photos.length}${wide ? ' 가로' : ''}`, wide))),
    writeAward(photos[0], season),
  ])
  console.log('[jimff] 완료', season, `${images.filter(Boolean).length}/${photos.length}장`, `수상 ${award.ai ? 'AI' : '기본'}`, `${Math.round((Date.now() - started) / 1000)}s`)
  return { images, award: award.award, awardAi: award.ai }
}
