// 펀그라운드 B안 미래 직업 탐색 — 질문 여덟 개 점수(src/lib/funground/career.ts)와 축 조합 풀이 고르기(career-combos.ts)
// 키오스크 studio-career 의 결과(exploreCareers 기존 인자)가 그대로인지도 본다.
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { CAREER_AXES, CAREER_INTERESTS, exploreCareers, type CareerAxis, type CareerInterest } from '../../../app/kiosk/experience/career/data'
import { FG_CAREER_EXTRA_QUESTION, FG_CAREER_QUESTION_COUNT, FG_CAREER_TOTAL, exploreFgCareers } from '../career'
import { CAREER_COMBOS, pickCareerCombo } from '../career-combos'
import { CAREER_TEXT } from '../../../app/kiosk/experience/career/text'
import { buildCareerPrompt, fgCareerViolation, readCareerAiRequest, validateCareerAi } from '../../kiosk/career-ai'

const sentences = (body: string[]) => body.length

test('질문은 여덟 개 — 활동 · MBTI · 상황 질문 여섯', () => {
  assert.equal(FG_CAREER_TOTAL, 8)
  assert.equal(FG_CAREER_QUESTION_COUNT, 6)
})

test('새 상황 질문은 네 축에 보기 하나씩', () => {
  assert.deepEqual(FG_CAREER_EXTRA_QUESTION.options.map((o) => o.axis).sort(), [...CAREER_AXES].sort())
})

test('축 조합 풀이는 1위 × 2위 순서 있는 짝 12개 — 모두 있고 서너 문장', () => {
  assert.equal(CAREER_COMBOS.length, 12)
  const keys = new Set(CAREER_COMBOS.map((c) => c.key))
  assert.equal(keys.size, 12)
  for (const a of CAREER_AXES) for (const b of CAREER_AXES) if (a !== b) assert.ok(keys.has(`${a}-${b}`), `${a}-${b}`)
  for (const c of CAREER_COMBOS) {
    assert.ok(sentences(c.body) >= 3 && sentences(c.body) <= 4, c.key)
    // 체험 프로그램 · 능력 판정 없음
    assert.doesNotMatch(c.title + c.body.join(' '), /AI|적성|능력|재능|잘해요|타고났/, c.key)
  }
})

test('풀이는 점수 순서의 1위 · 2위 축으로 고른다', () => {
  assert.equal(pickCareerCombo(['talk', 'make', 'solve', 'help']).title, '아이디어 PD')
  assert.equal(pickCareerCombo(['make', 'talk', 'help', 'solve']).key, 'make-talk')
  assert.throws(() => pickCareerCombo(['make', 'make'] as CareerAxis[]))
})

test('같은 답이면 늘 같은 결과', () => {
  const run = () => exploreFgCareers(['story', 'craft'], 'ENFP', [2, 2, 0, 1, 0, 3])
  assert.deepEqual(run(), run())
  assert.deepEqual(run().axes.slice(0, 2), ['talk', 'make'])
  assert.equal(pickCareerCombo(run().axes).title, '아이디어 PD')
  assert.deepEqual(run().careers, ['content-planner', 'brand-designer', 'host'])
})

test('새 질문은 기존 상황 질문과 같은 2점 — 동점을 가른다', () => {
  // 만들기 활동 + 문제 풀기 활동, 상황 질문 다섯은 답 없음 → 만들기 · 문제 풀기 동점(먼저 고른 만들기가 앞)
  const none = [null, null, null, null, null]
  assert.equal(exploreFgCareers(['craft', 'puzzle'], null, [...none, null]).axes[0], 'make')
  assert.equal(exploreFgCareers(['craft', 'puzzle'], null, [...none, 1]).axes[0], 'solve')
  assert.deepEqual(exploreFgCareers(['craft', 'puzzle'], null, [...none, 1]).axes.slice(0, 2), ['solve', 'make'])
})

test('studio-career(기존 인자) 결과는 그대로 — extra 를 넘기지 않으면 바뀌지 않는다', () => {
  const cases: [CareerInterest[], number[]][] = [[['craft'], [0, 0, 0, 0, 0]], [['care', 'teach'], [1, 1, 2, 0, 1]], [['lead', 'explore'], [2, 0, 1, 1, 2]]]
  for (const [interests, answers] of cases) {
    assert.deepEqual(exploreCareers(interests, answers, 'ISTJ', ['eyes-big']), exploreCareers(interests, answers, 'ISTJ', ['eyes-big'], []))
  }
  // 고정값(고치기 전 data.ts 로 낸 값) — 바뀌면 키오스크 결과가 바뀐 것
  assert.deepEqual(exploreCareers(['craft'], [0, 0, 0, 0, 0]), { axes: ['make', 'solve', 'help', 'talk'], careers: ['product-designer', 'developer', 'space-designer'] })
  // 펀그라운드판은 앞 다섯 답이 같고 새 질문에 답이 없으면 키오스크(관상 · MBTI 없음)와 같은 결과
  assert.deepEqual(exploreFgCareers(['care', 'teach'], null, [1, 1, 2, 0, 1, null]), exploreCareers(['care', 'teach'], [1, 1, 2, 0, 1]))
})

test('여덟 질문으로 12개 풀이가 모두 나올 수 있고 한쪽으로 쏠리지 않는다', () => {
  // 활동 하나 또는 둘 × 상황 질문 여섯의 모든 답(3^5 × 4), MBTI 없음
  const ids = CAREER_INTERESTS.map((i) => i.id)
  const sets: CareerInterest[][] = [...ids.map((a) => [a]), ...ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b]))]
  const count = new Map<string, number>()
  const first = new Map<CareerAxis, number>()
  let total = 0
  for (const interests of sets) for (let n = 0; n < 243 * 4; n++) {
    const answers = [n % 3, Math.floor(n / 3) % 3, Math.floor(n / 9) % 3, Math.floor(n / 27) % 3, Math.floor(n / 81) % 3, Math.floor(n / 243)]
    const { axes } = exploreFgCareers(interests, null, answers)
    const key = pickCareerCombo(axes).key
    count.set(key, (count.get(key) ?? 0) + 1)
    first.set(axes[0], (first.get(axes[0]) ?? 0) + 1)
    total++
  }
  assert.equal(count.size, 12)
  // 1위 축 비율 — 네 축 모두 15~35% 안
  for (const axis of CAREER_AXES) {
    const share = (first.get(axis) ?? 0) / total
    assert.ok(share > 0.15 && share < 0.35, `${axis} ${share.toFixed(3)}`)
  }
  console.log('1위 축 비율', Object.fromEntries(CAREER_AXES.map((a) => [a, ((first.get(a) ?? 0) / total).toFixed(3)])))
  console.log('조합 비율', Object.fromEntries([...count].sort().map(([k, v]) => [k, (v / total).toFixed(3)])))
})

// ── NEXT! AI 풀이(펀그라운드 요청만) — 2026-12-07: 해요체만 · '당신' 없음 · 사진 속 외모 · 옷 · 표정 묘사 없음 · 금지어 ──
const PHOTO = 'data:image/jpeg;base64,' + 'A'.repeat(200)
const body = (extra: Record<string, unknown> = {}) => ({
  lang: 'ko', photo: PHOTO, mbti: 'ENFP', interests: ['이야기 만들기'], answers: [{ label: '쉬는 시간에', value: '친구와 수다' }],
  careers: [{ name: '콘텐츠 기획자', desc: '재미있는 이야기를 기획해요' }], traits: ['관찰력이 좋고 한 가지에 깊이 집중해요.'], ...extra,
})
const GOOD = {
  headline: '이야기를 짓는 기획자',
  insight: '이야기 만들기를 고르고 친구와 수다를 즐긴다고 답했어요. 재미로 보는 인상으로는 한 가지에 깊이 집중하는 편이래요. 콘텐츠 기획자를 먼저 탐색해 보면 어떨까요?',
  photo: [],
  tips: ['좋아하는 영상의 구성을 메모해 보세요.', '친구와 짧은 이야기를 같이 지어 봐요.'],
}

test('펀그라운드 표시(site) — 사진은 받지 않고 funground 로 읽는다. 표시가 없으면 예전 그대로', () => {
  const fg = readCareerAiRequest(body({ site: 'funground' }))!
  assert.equal(fg.funground, true)
  assert.equal(fg.photo, null)
  const plain = readCareerAiRequest(body())!
  assert.equal(plain.funground, false)
  assert.equal(plain.photo, PHOTO)
})

test('펀그라운드 지시문 — 해요체 · 당신 금지 · 외모 묘사 금지 · 재미로 보는 인상, 사진 지시 없음', () => {
  const prompt = buildCareerPrompt(readCareerAiRequest(body({ site: 'funground' }))!)
  assert.doesNotMatch(prompt, /당신은|당신에게/)
  assert.match(prompt, /해요체/)
  assert.match(prompt, /'당신'/)
  assert.match(prompt, /재미로 보는 인상/)
  assert.match(prompt, /옷차림\(교복 등\) · 표정/)
  assert.match(prompt, /점수 · 등수 · 순위, 연애 · 이성 친구, 돈/)
  assert.doesNotMatch(prompt, /실제로 보이는 것만 짚는다|사진에서 본 표정/)
  // 관상을 건너뛰면 인상 이야기를 하지 않는다
  assert.match(buildCareerPrompt(readCareerAiRequest(body({ site: 'funground', traits: [] }))!), /인상 이야기를 하지 않는다/)
})

test('기존(펀그라운드 아님) 지시문은 그대로', () => {
  const prompt = buildCareerPrompt(readCareerAiRequest(body())!)
  assert.match(prompt, /^당신은 키오스크 체험 '미래 직업 탐색\(NEXT!\)'의 진로 탐색 안내자입니다/)
  assert.match(prompt, /표정·분위기·옷차림처럼 실제로 보이는 것만 짚는다/)
})

test('펀그라운드 후처리 — 지적받은 문장 · 금지어는 걸리고, 해요체 풀이는 통과', () => {
  assert.equal(fgCareerViolation(GOOD), null)
  const bad: [string, Partial<typeof GOOD>][] = [
    ["'당신' 호칭", { insight: '당신의 꼼꼼함이 콘텐츠 기획자와 잘 어울려요. 먼저 탐색해 보세요.' }],
    ['합니다체(해요체로만)', { insight: '이야기 만들기와 기획이 잘 어우러집니다. 콘텐츠 기획자를 탐색해 보세요.' }],
    ['사진 속 외모 · 옷 · 표정 · 분위기 묘사', { insight: '사진 속 단정한 교복 차림 · 진지한 표정이 기획자와 닮았어요. 탐색해 보세요.' }],
    ['사진 속 외모 · 옷 · 표정 · 분위기 묘사', { tips: ['밝은 미소로 친구에게 인사해 보세요.', '메모해 봐요.'] }],
    ['외모 평가', { insight: '잘생긴 기획자가 되어 봐요. 콘텐츠 기획자를 탐색해 보세요.' }],
    ['점수 · 순위', { insight: '기획 점수가 높아요. 콘텐츠 기획자를 탐색해 보세요.' }],
    ['점수 · 순위', { headline: '반에서 1등 기획자' }],
    ['연애', { tips: ['남자친구와 영화를 보고 이야기해 봐요.', '메모해 봐요.'] }],
    ['돈', { insight: '연봉이 높은 일을 찾아봐요. 콘텐츠 기획자를 탐색해 보세요.' }],
    // 실호출(2026-12-07)에서 나온 능력 단정
    ['능력 · 적성 단정', { insight: 'ISTJ 유형답게 포스터나 공간을 꾸미는 일에도 재능이 있어요. 제품 디자이너를 탐색해 보세요.' }],
    ['돈', { tips: ['용돈으로 재료를 사서 만들어 봐요.', '메모해 봐요.'] }],
    ['해요체가 아닌 끝맺음', { insight: '이야기 만들기를 좋아한다. 콘텐츠 기획자를 탐색해 보세요.' }],
    ['해요체가 아닌 끝맺음', { tips: ['좋아하는 영상의 구성을 메모해 보자', '메모해 봐요.'] }],
  ]
  for (const [why, patch] of bad) assert.equal(fgCareerViolation({ ...GOOD, ...patch })?.[0], why, JSON.stringify(patch))
  // 명사로 끝나는 짧은 탐색 항목 · 썸네일 · 돈독은 괜찮다
  assert.equal(fgCareerViolation({ ...GOOD, tips: ['좋아하는 영상 썸네일 따라 그려 보기', '친구와 돈독하게 같이 기획해 봐요.'] }), null)
})

test('펀그라운드 검사 — validateCareerAi 가 오류를 내(→ 한 번 다시 받음) photo 는 늘 비운다. 펀그라운드가 아니면 예전 검사만', () => {
  const fg = readCareerAiRequest(body({ site: 'funground' }))!
  assert.deepEqual(validateCareerAi({ ...GOOD, photo: ['차분한 표정'] }, fg).photo, [])
  assert.throws(() => validateCareerAi({ ...GOOD, insight: '당신의 이야기가 기획자와 잘 어우러집니다. 콘텐츠 기획자를 탐색해 보세요.' }, fg), /규칙 위반/)
  const plain = readCareerAiRequest(body())!
  const ok = validateCareerAi({ ...GOOD, insight: '당신의 이야기가 기획자와 잘 어우러집니다. 콘텐츠 기획자를 탐색해 보세요.', photo: ['밝은 표정이 보여요'] }, plain)
  assert.deepEqual(ok.photo, ['밝은 표정이 보여요'])
})

test('질문 안내 문구 띄어쓰기 — 「골라 주세요」', () => {
  assert.equal(CAREER_TEXT.ko.qSub, '가장 끌리는 하나를 골라 주세요')
})
