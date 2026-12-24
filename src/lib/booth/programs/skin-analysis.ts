// SKIN! AI 스킨케어 분석 — 프롬프트 · 응답 읽기(서버 전용). 표 · 답으로 만드는 결과는 skin.ts.
// AI 는 사진에서 보이는 것(윤기 · 건조 · 모공 · 붉은기 · 톤)을 보고 다섯 항목 점수 · 루틴을 낸다. 점수는 답으로 정한 기준과 반씩 섞는다.

import { extractJsonObject, requireText } from '@/lib/kiosk/program-core'
import {
  SKIN_CONCERNS, SKIN_FEELS, SKIN_METRICS, SKIN_STEP_IDS, SKIN_STEPS, inStepOrder, ruleRoutine, ruleScores, skinTip,
  type SkinConcern, type SkinFeel, type SkinReport, type SkinRoutineStep, type SkinStepId,
} from './skin'

export function buildSkinPrompt(feel: SkinFeel, concerns: SkinConcern[]): string {
  const feelLabel = SKIN_FEELS.find((f) => f.id === feel)?.label ?? ''
  const concernLabels = concerns.map((c) => SKIN_CONCERNS.find((x) => x.id === c)?.label).filter(Boolean).join(', ') || '없음'
  return `당신은 스킨케어 연구소의 AI 피부 컨설턴트입니다. 포토부스에서 손님이 얼굴 사진 한 장을 찍고 질문 두 개에 답했습니다.

# 할 일
1) 사진에서 얼굴 피부를 관찰합니다: 윤기 · 번들거림(이마 · 코), 건조함 · 각질(볼 · 입가), 모공과 피부결, 붉은기, 톤의 균일함 · 칙칙함, 눈가.
2) 답과 합쳐 피부 컨디션을 정리합니다. 조명이 강하거나 사진이 흐리면 답의 비중을 높입니다.
3) 아침 · 저녁 루틴을 정합니다. 단계 id 는 아래 표에서만 고릅니다.

# 지킬 것
- 의학적 진단이 아닌 뷰티 체험입니다. 질환명 · 치료 · 처방 · 제품 이름 · 브랜드를 쓰지 않습니다.
- 외모 · 나이 · 얼굴 생김새를 깎아내리는 말을 쓰지 않습니다. 좋은 점부터 말합니다.
- 모든 문장은 "~해요", "~이에요", "~해 보세요"로 끝냅니다. "~합니다", "~입니다"는 쓰지 않습니다. 손님을 부르지 않습니다.
- 얼굴이 정면으로 보이지 않거나 사람 얼굴이 아닌 사진이면 faceFound 를 false 로만 답합니다.

# 손님 답
- 세안하고 10분 뒤 느낌: ${feelLabel}
- 요즘 신경 쓰이는 것: ${concernLabels}

# 루틴 단계 id
${SKIN_STEP_IDS.map((id) => `- ${id}: ${SKIN_STEPS[id]}`).join('\n')}

# 출력 JSON — 이 키만, 한국어
{
  "faceFound": true,
  "headline": "진단을 한 줄로 8~16자 (예: 볼은 목마르고 T존은 반짝)",
  "skinType": "피부 타입 4~10자 (예: 수분 부족 복합성)",
  "summary": "사진에서 본 것과 답을 엮은 두 문장, 90자 이내. 좋은 점 하나와 챙길 점 하나",
  "metrics": {
    ${SKIN_METRICS.map((m) => `"${m.id}": { "score": 30~96 정수, "note": "${m.label} 상태 4~10자" }`).join(',\n    ')}
  },
  "am": [ { "id": "단계 id", "tip": "이 손님에게 맞춘 바르는 법 한 문장 30자 이내" } ],
  "pm": [ { "id": "단계 id", "tip": "…" } ],
  "tip": "오늘부터 해 볼 한 가지, 한 문장 34자 이내"
}
- metrics 점수는 높을수록 좋은 상태입니다(유분 밸런스 = 알맞을수록 높음, 진정 = 붉은기가 적을수록 높음). 대부분 55~88 사이로 씁니다.
- am 은 3~5단계, cleanse 로 시작하고 sunscreen 으로 끝냅니다. pm 은 3~5단계, cleanse 로 시작하고 sunscreen 은 넣지 않습니다. 같은 단계를 두 번 넣지 않습니다.`
}

const num = (v: unknown, d: number) => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? n : d }
const text = (v: unknown, d: string, max: number) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max) : d)

function readSteps(v: unknown, when: 'am' | 'pm'): SkinRoutineStep[] | null {
  if (!Array.isArray(v)) return null
  const seen = new Set<SkinStepId>()
  const out: SkinRoutineStep[] = []
  for (const item of v) {
    const id = (item as { id?: unknown })?.id
    if (typeof id !== 'string' || !(SKIN_STEP_IDS as string[]).includes(id) || seen.has(id as SkinStepId)) continue
    if (when === 'pm' && id === 'sunscreen') continue
    seen.add(id as SkinStepId)
    out.push({ id: id as SkinStepId, tip: text((item as { tip?: unknown }).tip, skinTip(id as SkinStepId), 40) })
  }
  if (out.length < 3 || out[0].id !== 'cleanse') return null
  if (when === 'am' && out[out.length - 1].id !== 'sunscreen') return null
  // 다섯 단계까지 — 아침은 자외선 차단(끝)을 남기고 가운데를 줄인다. 고른 단계는 바르는 차례로(AI 가 크림 뒤에 에센스를 적어도 번호가 맞게)
  return inStepOrder(out.length <= 5 ? out : when === 'am' ? [...out.slice(0, 4), out[out.length - 1]] : out.slice(0, 5))
}

/** 응답 읽기 — 얼굴이 없으면 null, 꼭 필요한 칸이 비면 오류(generateParsed 가 다시 받는다) */
export function parseSkinResponse(responseText: string, feel: SkinFeel, concerns: SkinConcern[]): SkinReport | null {
  const raw = extractJsonObject(responseText)
  if (raw.faceFound === false || String(raw.faceFound).toLowerCase() === 'false') return null
  const headline = requireText(raw.headline, 'headline', 22)
  const summary = requireText(raw.summary, 'summary', 140)
  const rule = ruleScores(feel, concerns)
  const m = (raw.metrics ?? {}) as Record<string, { score?: unknown; note?: unknown }>
  const metrics = Object.fromEntries(SKIN_METRICS.map(({ id }) => {
    const ai = Math.min(96, Math.max(30, num(m[id]?.score, rule[id])))
    // 답과 사진이 반씩 — 「당겨요」라 답했는데 수분이 90점처럼 어긋나지 않게
    return [id, { score: Math.round((ai + rule[id]) / 2), note: text(m[id]?.note, '', 12) }]
  })) as SkinReport['metrics']
  const fallback = ruleRoutine(feel, concerns)
  const am = readSteps(raw.am, 'am') ?? fallback.am.map((id) => ({ id, tip: skinTip(id) }))
  const pm = readSteps(raw.pm, 'pm') ?? fallback.pm.map((id) => ({ id, tip: skinTip(id) }))
  const score = Math.round(Object.values(metrics).reduce((a, b) => a + b.score, 0) / SKIN_METRICS.length)
  return {
    headline, summary, score, metrics, am, pm,
    skinType: text(raw.skinType, '복합성', 12),
    tip: text(raw.tip, '세안 뒤 3분 안에 보습까지 마쳐 보세요.', 40),
    photo: true,
  }
}
