// 운세 뽑기 AI 덕담 한 줄 — 지시문 · 응답 검사 · 글 금지 규칙(서버 · 시험 전용).
// 글 규칙은 토정비결(TOJEONG_RULES — 나쁜 운 · 겁주기 · 돈 · 당첨 · 숫자 · 기간 · 미신 · 정책 · 기관 · 단정)과
// 키오스크 공통 금지어(FORBIDDEN — 실존 인물 · 운명 · 외모 · 성격 판정)를 그대로 쓰고, 운세 뽑기만의 것(건강 · 돈 단정)을 더한다.
// 미리 쓴 문장(fortune-data.ts)도 시험에서 같은 검사를 지난다. 호출: app/api/kiosk/experience/fortune

import { TOJEONG_RULES } from '@/lib/booth/programs/housing-tojeong'
import { FORBIDDEN } from './ai'
import { FORTUNE_AREAS, FORTUNE_GRADES, FORTUNE_TOPICS, type FortuneStick, type FortuneTopic } from './fortune-data'
import { isFortuneTopic, stickByNo } from './fortune'

/** 덕담 길이(공백 포함) — 영수증 두 줄 · 화면 두 줄 안 */
export const FORTUNE_LINE_MAX = 48
export const FORTUNE_LINE_MIN = 16

/** 운세 뽑기만의 규칙 — 건강 · 돈을 단정하거나 약속하지 않는다(토정비결 규칙 위에 더한다) */
export const FORTUNE_EXTRA_RULES: { pattern: RegExp; why: string }[] = [
  { why: '건강 단정', pattern: /건강해질 거|건강이 (좋아|나빠)|병원|약을 |낫(는|을|게|겠)|회복(될|돼|됩)|살이 빠|체중/ },
  { why: '돈 약속', pattern: /수입이 (늘|오르)|이익을 (보|얻)|돈이 생|돈을 (얻|받)|월급이 오르|용돈이 (늘|생)|횡재|복권/ },
  { why: '겁주는 말', pattern: /위험|불길|재수 없|큰코다|후회하게|망치/ },
]

/** 금지 표현이 있으면 이유, 없으면 null — AI 덕담과 미리 쓴 문장(총평 · 항목 · 덕담)이 같은 검사를 지난다 */
export function fortuneTextProblem(text: string): string | null {
  if (!/[가-힣]/.test(text)) return '한국어로 써야 합니다.'
  const compact = text.replace(/[\s·ㆍ.,\-_/]+/g, '')
  for (const rule of TOJEONG_RULES) {
    const m = (rule.compact ? compact : text).match(rule.pattern)
    if (m) return `규칙 위반(${rule.why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  for (const rule of FORTUNE_EXTRA_RULES) {
    const m = text.match(rule.pattern)
    if (m) return `규칙 위반(${rule.why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  for (const [pattern, why] of FORBIDDEN) {
    const m = text.match(pattern)
    if (m) return `규칙 위반(${why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  return null
}

export interface FortuneLineRequest { stick: FortuneStick; topic: FortuneTopic }

/** 요청 본문 — 막대 번호와 주제만 받는다(자유 입력 없음). 틀리면 null */
export function readFortuneLineRequest(body: unknown): FortuneLineRequest | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const stick = typeof b.no === 'number' && Number.isInteger(b.no) ? stickByNo(b.no) : undefined
  if (!stick || !isFortuneTopic(b.topic)) return null
  return { stick, topic: b.topic }
}

export function buildFortuneLinePrompt({ stick, topic }: FortuneLineRequest): string {
  const grade = FORTUNE_GRADES[stick.grade], t = FORTUNE_TOPICS[topic]
  return [
    '당신은 행사장 키오스크 「운세 뽑기」에서 막대를 뽑은 손님에게 운세지 맨 끝에 붙일 덕담 한 줄을 쓰는 사람입니다. 재미로 보는 운세이고, 손님이 웃으며 들고 갈 따뜻한 말이면 됩니다.',
    '',
    '# 손님이 뽑은 막대',
    `- ${stick.no}번 · 등급 ${grade.label}(${grade.note})`,
    `- 총평: ${stick.summary}`,
    `- ${FORTUNE_AREAS.wish}: ${stick.lines.wish} / ${FORTUNE_AREAS.love}: ${stick.lines.love} / ${FORTUNE_AREAS.work}: ${stick.lines.work}`,
    `- 손님이 고른 올해 가장 궁금한 것: ${t.label} — ${t.hint}`,
    '',
    '# 쓸 것',
    `- line: 「${t.label}」 쪽으로 건네는 덕담 한 문장. 총평의 그림(물 · 바람 · 햇살 · 꽃 같은 비유)을 살짝 이어도 좋다. 총평 문장을 그대로 되풀이하지 않는다.`,
    `- 공백 포함 ${FORTUNE_LINE_MIN + 6}~${FORTUNE_LINE_MAX - 6}자(${FORTUNE_LINE_MAX}자를 넘으면 다시 받는다). 「~길 바라요」 또는 「~기를 빌어요」로 끝낸다.`,
    stick.grade === 'hyung' ? '- 이 손님은 「흉」을 뽑았다. 겁주지 말고, 조심하면 금세 지나간다는 다정한 응원으로 쓴다.' : '',
    '',
    '# 규칙(꼭 지킨다)',
    '- 존댓말. 쉬운 낱말로 짧게. 한자 · 영어 · 이모지 · 따옴표를 쓰지 않는다.',
    '- 좋은 말만: 흉 · 재앙 · 사고 · 병 · 아프다 · 이별 · 위험 · 조심하지 않으면 같은 나쁜 운이나 겁주는 말 금지.',
    '- 돈: 부자 · 대박 · 재물 · 횡재 · 당첨 · 투자 · 돈이 들어온다 · 수입이 는다 같은 약속 금지. 돈 이야기는 알맞게 쓰는 여유 · 아끼는 재미로만.',
    '- 건강: 몸 상태를 판정하거나 낫는다 · 건강해진다고 단정하지 않는다. 푹 쉬기 · 가볍게 걷기 같은 다정한 바람으로만.',
    '- 숫자를 쓰지 않는다(나이 · 기간 · 몇 월 · 금액 모두). 「두 해 · 세 달」 같은 기간도 쓰지 않는다.',
    '- 최고 · 가장 좋은 · 든든한 · 알찬 같은 말, 부적 · 굿 같은 미신, 정치 · 기관 · 회사 이름을 쓰지 않는다.',
    '- 사람의 성격 · 외모 · 타고난 팔자 · 궁합을 판정하지 않는다.',
    '',
    '# 출력 — JSON 하나만',
    '{"line": "…"}',
  ].filter((line, i, all) => line !== '' || all[i - 1] !== '').join('\n')
}

/** AI 응답 검사 — 어긋나면 이유를 던진다(generateParsed 가 이유를 붙여 다시 받는다) */
export function parseFortuneLine(value: unknown): string {
  if (!value || typeof value !== 'object') throw new Error('응답 최상위가 JSON 객체가 아닙니다.')
  const raw = (value as Record<string, unknown>).line
  // 끝맺음은 미리 쓴 덕담처럼 마침표 하나로 맞춘다(모델마다 찍기도 하고 안 찍기도 한다)
  const line = typeof raw === 'string' ? raw.normalize('NFC').replace(/["“”'`#*]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!~…\s]*$/, '.') : ''
  if (line.length < FORTUNE_LINE_MIN || line.length > FORTUNE_LINE_MAX) throw new Error(`line 은 공백 포함 ${FORTUNE_LINE_MIN}~${FORTUNE_LINE_MAX}자여야 합니다(지금 ${line.length}자).`)
  if (/[A-Za-z一-龥]/.test(line)) throw new Error('한자 · 영어를 빼고 한국어로만 쓰십시오.')
  const problem = fortuneTextProblem(line)
  if (problem) throw new Error(problem)
  return line
}
