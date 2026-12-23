// 「JIMFFLEX」 AI 시상식 의상 · 수상 문구 생성(서버 전용) — /api/photobooth/jimff 가 부른다.
// 사진: 손님 사진 + 포토존 판(사람 없는 레드카펫 포토월) 두 장으로 레드카펫 정식 사진을 다시 만든다. Seedream 5.0 Flash 먼저(부스 비교 시험에서 얼굴 유사도가 가장 높았다 — image-models.ts 머리말),
//       실패 · 시간 초과면 부스 공통 예비 모델. 컷마다 따로, 네 컷을 함께 보낸다.
// 수상: 첫 컷(평상복 원본)을 보고 Gemini 3 Flash 가 수상 부문 + 한 줄 심사평 — 못 쓰면 기본 수상.
// 키: 이 행사 전용 OPENROUTER_JIMFF_API_KEY 만 쓴다(~/.claude/CLAUDE.md 키 규칙 — 다른 프로젝트 키를 빌리지 않는다). 없으면 503 → 부스는 평상복 원본으로 인화.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다 — 로그에는 모델 · 걸린 시간 · 비용만.

import sharp from 'sharp'
import { askBoothVision, IdolError } from '../idol-generate'
import { FALLBACK_IMAGE_MODEL, generateWithModels, type ImageModelKey } from '../image-models'
import { extractJsonObject } from '@/lib/kiosk/program-core'
import { awardPrompt, BODY_REF_PATH, editPrompt, fallbackAward, parseAward, PHOTO_ZONE_PATH, type JimffAiModel, type JimffAward, type JimffSeason } from './awards'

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
/**
 * 모델 순서 · 시간 — best 는 GPT 가 늦거나 실패하면 Seedream(빠름)으로, mid 는 Nano Banana 3 → FLUX.3. 합이 라우트 maxDuration(180초) 안.
 * 2026-12-20: 운영 로그 12/18~12/20 레드카펫 요청 12건의 FLUX.3 컷이 모두 「Black Forest Labs blocked this request through content moderation」(HTTP 400).
 *   같은 요청을 다시 보내도 막혔다 풀렸다 한다(손님 사진 + 몸 비율 지시 조합). 그동안 실제 그림은 늘 예비 Nano Banana 3 가 만들었다 → 그것을 먼저 부른다
 */
const ATTEMPTS: Record<JimffAiModel, [ImageModelKey, number][]> = {
  best: [['gpt-image-2.6-sunburst', 115_000], ['seedream-5-flash', 45_000]],
  mid: [['nano-banana-3', 75_000], ['flux-3', 80_000]],
  fast: [['seedream-5-flash', 55_000], [FALLBACK_IMAGE_MODEL, 45_000]],
}


/**
 * 여러 컷이면 Nano Banana 3 를 1K 로(2026-12-23 사용자 「B 로 수정」 — 최근 손님 30팀 비교: 2K 와 품질 · 얼굴 확인 통과 같고 장당 $0.063 → $0.045).
 * 여러 컷은 인화지 4분의 1 · 2분의 1 칸이라 832×1248 로 넉넉하다. 한 컷은 인화지 한 면이라 2K 그대로
 */
function attemptsFor(model: JimffAiModel, cuts: number): [ImageModelKey, number][] {
  if (model === 'mid' && cuts >= 2) return [['nano-banana-3-1k', 75_000], ['flux-3', 80_000]]
  return ATTEMPTS[model]
}

/**
 * 부스로 돌려보내는 그림은 JPEG — 모델이 준 PNG 네 장을 그대로 보내면 응답이 10MB 를 넘어
 * 함수 응답 한도(4.5MB) · 현장 와이파이에서 잘렸다(2026-12-22 15:44 서버는 4/4 완료 · 부스는 받지 못해 원본 인화). idol-generate 와 같은 방법.
 * 긴 변 · 품질은 컷 수로 — 한 컷은 인화지 한 면(1800 · 90), 여러 컷은 인화지 4분의 1 칸이라 1200 · 85(네 컷 2.2MB → 0.9MB).
 * 2026-12-22 저녁 운영: 2.2MB 응답이 와이파이에서 두 번 끊겨 다시 요청(+30~40초). 부스는 받은 그림을 찍은 컷 크기로 키워 확인한다(JimffApp fitShot)
 */
export const sendEdge = (cuts: number): { edge: number; quality: number } => (cuts >= 2 ? { edge: 1200, quality: 85 } : { edge: 1800, quality: 90 })

async function toJpeg(url: string, cuts: number): Promise<string> {
  if (!url.startsWith('data:')) return url
  const { edge, quality } = sendEdge(cuts)
  const jpeg = await sharp(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
    .resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality })
    .toBuffer()
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`
}

export async function dressOne(photo: string, refs: string[], season: JimffSeason, model: JimffAiModel, label: string, wide = false, face: string | null = null, cuts = 1): Promise<string | null> {
  try {
    const made = await generateWithModels({
      key: { value: key(), title: "AC'SCENT photobooth jimff" }, log: 'jimff-outfit',
      attempts: attemptsFor(model, cuts),
      // 옷만 바꾸기(editPrompt, 2026-12-23) — 사진 1 · 얼굴 확대. 배경은 사진 1 그대로라 포토존 판(refs)은 보내지 않는다.
      //   비율은 찍은 컷과 같게(세로 2:3 · 가로 3:2) — 사람 자리가 그대로여야 기기에서 원본 얼굴을 제자리에 덮는다
      prompt: editPrompt(season, Boolean(face)), photos: face ? [photo, face] : [photo], label: face ? `${label} 옷 얼굴참고` : `${label} 옷`, aspect: wide ? '3:2' : '2:3',
    })
    return await toJpeg(made.image, cuts)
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

export async function makeJimffAwards(photos: string[], season: JimffSeason, model: JimffAiModel, origin: string, wide = false, faces: (string | null)[] = []) {
  if (!jimffConfigured()) throw new IdolError('이 부스의 AI 키가 아직 설정되지 않았어요. 평상복 사진으로 인화해요.', 503)
  const started = Date.now()
  const refs: string[] = [] // 옷만 바꾸기(2026-12-23) — 포토존 판을 받지 않는다
  const [images, award] = await Promise.all([
    Promise.all(photos.map((p, i) => dressOne(p, refs, season, model, `${season} ${i + 1}/${photos.length}${wide ? ' 가로' : ''}`, wide, faces[i] ?? null, photos.length))),
    writeAward(photos[0], season),
  ])
  console.log('[jimff] 완료', season, `${images.filter(Boolean).length}/${photos.length}장`, `수상 ${award.ai ? 'AI' : '기본'}`, `${Math.round((Date.now() - started) / 1000)}s`, `응답 ${Math.round(images.reduce((n, i) => n + (i?.length ?? 0), 0) / 1024)}KB`)
  return { images, award: award.award, awardAi: award.ai }
}
