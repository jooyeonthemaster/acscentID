// 미래 직업 탐색(NEXT!)의 AI 분석 — 고른 활동·MBTI·상황 답·관상 사진(있으면)과 규칙이 고른 직업 셋을 AI 가 보고 손님에게 맞춘 풀이를 쓴다.
// 2026-10-26 주거복지대전 제안서("질문 여덟 개 → 나의 관상 찍기(AI 분석) → 사진 인화")에 맞춰 추가. 직업은 규칙(data.ts)이 고르고 AI 는 바꾸지 않는다.
// 관상은 재미로 보는 이야기 — 얼굴 생김새로 능력·성격·운명을 단정하지 않고 표정·분위기만 말한다(ai.ts FORBIDDEN 과 같은 금지어).
// 요청 검사·지시문·응답 검사만(DOM·네트워크 없음 · 시험 가능). 호출은 app/api/kiosk/experience/career.

import type { KioskLang } from './i18n'
import { FORBIDDEN } from './expansion/ai'
import { outputLanguageRule } from './program-core'

export interface CareerAiRequest {
  lang: KioskLang
  /** 관상 사진(긴 변 768 JPEG data:) — 건너뛰면 null */
  photo: string | null
  interests: string[]
  mbti: string | null
  answers: { label: string; value: string }[]
  /** 규칙이 고른 직업 셋(이름 · 설명) — 순서 그대로 */
  careers: { name: string; desc: string }[]
  /** 기기에서 읽은 인상(재미로 보는 관상 특징 이름 — 펀그라운드는 특징의 풀이 문장) */
  traits: string[]
  /**
   * 펀그라운드 별내 데모(요청 본문 site: 'funground', 9~19세) — 해요체만 · '당신' 없음 · 사진을 받지 않고 외모 · 옷 · 표정 묘사 없음 ·
   * 외모 평가 · 점수 · 순위 · 연애 · 돈 표현 금지(FG_CAREER_RULES). 어기면 한 번만 다시 받고, 또 어기면 화면이 규칙표 풀이(career-combos.ts)로 대신한다
   */
  funground: boolean
}
export interface CareerAiAnalysis { headline: string; insight: string; photo: string[]; tips: string[] }

/** 관상 사진에서 이목구비를 짚는 말 — 표정·분위기만 말한다(2026-10-26 실호출: '깊은 눈매에서 느껴지는 … 태도') */
const FACE_FEATURES: [RegExp, string][] = [[/눈매|이목구비|얼굴형|턱선|이마가|이마에서|콧날|코가|입매|눈썹이|광대/, '이목구비 언급']]

const LANGS: KioskLang[] = ['ko', 'en', 'ja', 'zh-Hans', 'zh-Hant']
const isPhotoUrl = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value) && value.length <= 1_500_000
const clean = (value: unknown, max: number) => typeof value === 'string' ? value.normalize('NFC').replace(/[\u0000-\u001f\u007f"`“”]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''
const cleanList = (value: unknown, n: number, max: number) => Array.isArray(value) ? value.slice(0, n).map((x) => clean(x, max)).filter(Boolean) : []

/** 요청 본문 검사 — 무인증 엔드포인트라 길이·개수를 모두 자른다. 틀리면 null */
export function readCareerAiRequest(body: unknown): CareerAiRequest | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const lang = LANGS.includes(b.lang as KioskLang) ? (b.lang as KioskLang) : 'ko'
  const funground = b.site === 'funground'
  if (b.photo != null && !isPhotoUrl(b.photo)) return null
  const careers = Array.isArray(b.careers) ? b.careers.slice(0, 3).map((c) => ({ name: clean((c as Record<string, unknown>)?.name, 40), desc: clean((c as Record<string, unknown>)?.desc, 160) })).filter((c) => c.name) : []
  if (!careers.length) return null
  const answers = Array.isArray(b.answers) ? b.answers.slice(0, 8).map((a) => ({ label: clean((a as Record<string, unknown>)?.label, 80), value: clean((a as Record<string, unknown>)?.value, 80) })).filter((a) => a.label) : []
  return {
    lang,
    // 펀그라운드는 사진을 AI 에 넘기지 않는다(사진 속 모습을 말하지 않게) — 관상은 기기가 읽은 단서만
    photo: !funground && isPhotoUrl(b.photo) ? b.photo : null,
    interests: cleanList(b.interests, 8, 30), mbti: /^[EI][SN][TF][JP]$/.test(String(b.mbti ?? '')) ? String(b.mbti) : null, answers, careers,
    traits: cleanList(b.traits, 6, funground ? 60 : 30),
    funground,
  }
}

/**
 * 펀그라운드 NEXT! 풀이에서 빼는 표현(한국어 응답) — 걸리면 validateCareerAi 가 오류를 내 한 번 다시 받는다.
 * 2026-12-07 사용자 지적: 「당신」 · 「잘 어우러집니다」 같은 합니다체가 해요체와 섞이고, 「사진 속 … 단정한 교복 차림 · 진지한 표정」처럼 외모 · 옷 · 표정을 묘사했다.
 */
export const FG_CAREER_RULES: [RegExp, string][] = [
  [/당신/, "'당신' 호칭"],
  [/[가-힣]니다|[가-힣]니까\s*[?？]|십시오/, '합니다체(해요체로만)'],
  [/사진|교복|옷차림|차림새|차림|복장|옷을|옷이|셔츠|후드티|안경|머리 ?모양|헤어|표정|미소|웃는 모습|눈빛|외모|생김새|얼굴|모습에서|분위기가 (느껴|보|풍)|분위기를 풍/, '사진 속 외모 · 옷 · 표정 · 분위기 묘사'],
  [/잘생|못생|미남|미녀|예쁜 얼굴|귀엽게 생|키가 (크|작)|날씬|뚱뚱/, '외모 평가'],
  // 능력 · 적성 단정(2026-12-07 실호출: '포스터나 공간을 꾸미는 일에도 재능이 있어요') — B안 규칙표 풀이와 같은 기준(career.test.ts)
  [/재능|소질|타고났|천재|적성에 (맞|딱)/, '능력 · 적성 단정'],
  [/점수|순위|등수|랭킹|일등|꼴등|상위 ?[0-9]|하위 ?[0-9]|[0-9]+ ?(점|등|위)(?=[\s.,!?)]|$)/, '점수 · 순위'],
  [/연애|애인|남자 ?친구|여자 ?친구|남친|여친|이성 ?친구|썸(?!네일)|결혼|커플|데이트/, '연애'],
  [/돈(?![가독])|연봉|월급|수입|수익|부자|재산|재물|억 ?원|만 ?원|고소득|몸값/, '돈'],
]

/** 반말 끝맺음(~한다 · ~이다 · ~해 보자) — 문장 끝에서만 본다 */
const FG_PLAIN_END = /(한다|된다|이다|있다|없다|했다|였다|겠다|는다|하자|보자|해라|하라|하니|이니|이야|거야)$/
/** 해요체 문장 끝 — 마침표 · 물음표로 끝난 한국어 문장은 「요」 · 「죠」로 끝나야 한다(명사로 끝나는 짧은 탐색 항목 · 「도전!」은 그대로 둔다) */
function plainEnding(sentence: string): string | null {
  const s = sentence.trim()
  const m = s.match(/([가-힣])\s*([.?？。]+)$/)
  if (m && !/[요죠]/.test(m[1])) return s.slice(-12)
  const bare = s.replace(/[\s.!?？。~…]+$/, '')
  return FG_PLAIN_END.test(bare) ? s.slice(-12) : null
}

/** 펀그라운드 규칙에 걸린 첫 표현 — [이유, 걸린 말] 또는 null. headline 은 명사로 끝나도 되므로 반말 끝맺음은 insight · tips 만 본다 */
export function fgCareerViolation(analysis: Pick<CareerAiAnalysis, 'headline' | 'insight' | 'tips'>): [string, string] | null {
  const all = [analysis.headline, analysis.insight, ...analysis.tips].join(' ')
  for (const [pattern, why] of FG_CAREER_RULES) {
    const hit = all.match(pattern)
    if (hit) return [why, hit[0]]
  }
  for (const line of [analysis.insight, ...analysis.tips]) {
    for (const sentence of line.split(/(?<=[.!?？。])\s+/)) {
      const hit = plainEnding(sentence)
      if (hit) return ['해요체가 아닌 끝맺음', hit]
    }
  }
  return null
}

/** 펀그라운드 별내(9~19세) NEXT! 지시문 — 사진은 받지 않고, 관상은 기기가 읽은 「재미로 보는 인상」 문장만 곁들인다 */
function buildFgCareerPrompt(req: CareerAiRequest): string {
  const lines = [
    "역할: 펀그라운드 별내(9~19세 청소년 체험 공간)의 체험 'NEXT! AI 미래 직업 탐색' 진로 탐색 안내. 손님이 고른 활동과 답, MBTI(있으면), 재미로 보는 인상(있으면)을 엮어, 규칙이 이미 고른 직업 셋을 왜 탐색해 볼 만한지 친근하게 풀어 준다. 읽는 사람은 9~19세 청소년이다.",
    '',
    '# 입력',
    '- 사진: 받지 않았다. 사진 · 얼굴 · 옷 · 표정 · 분위기 이야기를 지어내지 않는다.',
    req.interests.length ? `- 마음이 가는 활동: ${req.interests.join(', ')}` : '',
    req.mbti ? `- MBTI(손님이 고름): ${req.mbti}` : '- MBTI: 고르지 않음',
    req.answers.length ? `- 상황 질문 답: ${req.answers.map((a) => `${a.label}=${a.value}`).join(' / ')}` : '',
    req.traits.length ? `- 재미로 보는 인상(기기가 읽은 관상 단서, 재미로만): ${req.traits.join(' / ')}` : '- 재미로 보는 인상: 없음(관상을 건너뜀). 인상 이야기를 하지 않는다.',
    `- 탐색해 볼 직업(이 순서·이름 그대로, 바꾸거나 더하지 않는다): ${req.careers.map((c, i) => `${i + 1}. ${c.name}(${c.desc})`).join(' ')}`,
    '',
    '# 말투',
    '- 모든 문장을 해요체(~해요 · ~예요 · ~이에요 · ~볼까요? · ~해 보세요)로 끝낸다. 합니다체(~합니다 · ~입니다 · ~됩니다 · ~어우러집니다)와 반말(~한다 · ~이다)을 한 글자도 섞지 않는다.',
    "- 손님을 '당신' · '너' · '여러분'으로 부르지 않는다. 부르는 말 없이 바로 말한다.",
    '- 쉬운 낱말로, 한 문장은 짧게.',
    '',
    '# 내용',
    '- 외모 · 얼굴 · 옷차림(교복 등) · 표정 · 분위기를 묘사하지 않는다. 이목구비(눈매 · 코 · 입매 · 이마 · 턱선 · 얼굴형)도 말하지 않는다.',
    req.traits.length ? "- 관상은 '재미로 보는 인상'이라는 말로만, 입력의 인상 문장 하나를 가볍게 곁들인다(예: '재미로 보는 인상으로는 ~하는 편이래요'). 그것으로 성격 · 능력을 판정하지 않는다." : '',
    '- 적성 · 능력 · 미래를 단정하지 않는다("~하게 될 거예요" 금지, "~를 탐색해 보세요"). 재미로 보는 탐색이다.',
    '- 외모 평가, 점수 · 등수 · 순위, 연애 · 이성 친구, 돈 · 연봉 · 수입 · 부자 이야기를 하지 않는다.',
    '- 실존 인물 · 연예인을 말하지 않는다. 시설 · 부스를 지어내지 않는다.',
    '',
    '# 출력 — JSON 하나만',
    '{"headline": "한 줄 제목(20자 이내, 명사로 끝나도 됨)", "insight": "고른 활동 · 답 · MBTI(있으면) · 재미로 보는 인상(있으면)을 엮어 첫 직업을 중심으로 왜 탐색해 볼 만한지 2~3문장(90~220자, 해요체)", "photo": [], "tips": ["이번 주에 해 볼 작은 탐색 1(해요체, 50자 이내)", "작은 탐색 2(해요체)"]}',
  ]
  return lines.filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n') + outputLanguageRule(req.lang)
}

export function buildCareerPrompt(req: CareerAiRequest): string {
  if (req.funground) return buildFgCareerPrompt(req)
  const lines = [
    "당신은 키오스크 체험 '미래 직업 탐색(NEXT!)'의 진로 탐색 안내자입니다. 손님이 고른 활동과 답, 재미로 보는 관상(사진이 있으면)을 엮어, 규칙이 이미 고른 직업 셋을 왜 탐색해 볼 만한지 다정하게 풀어 줍니다.",
    '',
    '# 입력',
    req.photo ? '- 첨부 사진: 손님이 방금 찍은 관상 사진. 표정·분위기·옷차림처럼 실제로 보이는 것만 짚는다.' : '- 사진 없음: 관상을 건너뛰었다. 사진 이야기를 지어내지 않는다.',
    req.interests.length ? `- 마음이 가는 활동: ${req.interests.join(', ')}` : '',
    req.mbti ? `- MBTI(손님이 고름): ${req.mbti}` : '- MBTI: 고르지 않음',
    req.answers.length ? `- 상황 질문 답: ${req.answers.map((a) => `${a.label}=${a.value}`).join(' / ')}` : '',
    req.traits.length ? `- 기기가 읽은 인상(재미로 보는 관상 단서): ${req.traits.join(', ')}` : '',
    `- 탐색해 볼 직업(이 순서·이름 그대로, 바꾸거나 더하지 않는다): ${req.careers.map((c, i) => `${i + 1}. ${c.name}(${c.desc})`).join(' ')}`,
    '',
    '# 규칙',
    '- 존댓말(~요). 손님에게 직접 말하듯 다정하고 구체적으로.',
    '- 적성·능력·미래를 단정하지 않는다("~하게 될 거예요" 금지, "~를 탐색해 보세요"). 재미로 보는 탐색이다.',
    '- 관상은 재미로 곁들이는 이야기: 이목구비(눈매·코·입매·이마·턱선·얼굴형)를 말하지 않는다. 표정(미소 등)과 옷차림·분위기만 짚고, 그것으로 성격·태도·능력을 판정하지 않는다. 외모 평가(예쁨·잘생김·체형·나이·피부)를 하지 않는다.',
    '- 실존 인물·연예인을 말하지 않는다. 행사장 부스·시설을 지어내지 않는다.',
    '',
    '# 출력 — JSON 하나만',
    `{"headline": "한 줄 제목(30자 이내)", "insight": "고른 활동·답·MBTI(있으면)·관상(있으면)을 엮어 첫 직업을 중심으로 왜 탐색해 볼 만한지 2~3문장(90~260자)", "photo": ${req.photo ? '["사진에서 본 표정·분위기 1(50자 이내)"]' : '[]'}, "tips": ["이번 주에 해 볼 작은 탐색 1(50자 이내)", "작은 탐색 2"]}`,
  ]
  return lines.filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n') + outputLanguageRule(req.lang)
}

const text = (value: unknown, path: string, max: number, min: number) => {
  if (typeof value !== 'string' || value.trim().length < min) throw new Error(`${path} 필드가 비었거나 너무 짧습니다(${min}자 이상).`)
  return value.trim().slice(0, max)
}
const list = (value: unknown, path: string, min: number, max: number, itemMax: number) => {
  const items = Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string' && Boolean(x.trim())).map((x) => x.trim().slice(0, itemMax)) : []
  if (items.length < min) throw new Error(`${path} 는 ${min}개 이상이어야 합니다.`)
  return items.slice(0, max)
}

export function validateCareerAi(value: unknown, req: CareerAiRequest): CareerAiAnalysis {
  if (!value || typeof value !== 'object') throw new Error('응답 최상위가 JSON 객체가 아닙니다.')
  const v = value as Record<string, unknown>
  const out: CareerAiAnalysis = {
    headline: text(v.headline, 'headline', 60, 4),
    insight: text(v.insight, 'insight', 360, 30),
    photo: req.photo && !req.funground ? list(v.photo, 'photo', 1, 2, 90) : [],
    tips: list(v.tips, 'tips', 2, 3, 90),
  }
  if (req.lang === 'ko') {
    const all = [out.headline, out.insight, ...out.photo, ...out.tips].join(' ')
    if (!/[가-힣]/.test(all)) throw new Error('한국어로 써야 합니다.')
    for (const [pattern, why] of [...FORBIDDEN, ...FACE_FEATURES]) if (pattern.test(all)) throw new Error(`규칙 위반(${why}): "${all.match(pattern)?.[0]}" 같은 표현을 빼고 다시 쓰십시오.`)
    const fg = req.funground ? fgCareerViolation(out) : null
    if (fg) throw new Error(`규칙 위반(${fg[0]}): "${fg[1]}" 같은 표현을 빼고, 모든 문장을 해요체로 다시 쓰십시오.`)
  }
  return out
}
