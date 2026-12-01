// 주거복지대전 HOME FIT! 나의 주거 처방전 — 처방 규칙 · 정책 표 · 금지어 · 그림 파일 · 등록.
// npm run test:housing-policy
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  allAnswerCombos, buildPolicyPrompt, HOME_TYPES, HOUSING_POLICIES, LOCAL_ADVICE, localPolicyText, parsePolicyText, POLICY_CHECKED,
  POLICY_NOTICE, POLICY_QUESTIONS, policyTextProblem, prescribe, PRESCRIPTION_SIZE, readPolicyAnswers, readPolicyIds, type PolicyAnswers,
} from '../housing-policy'
import { buildHomeScenePrompt, sceneOf } from '../housing-policy-scene'
import { buildProgramPrompt } from '../prompts'
import { findProgram, PROGRAMS } from '../catalog'
import { BOOTH_MODES } from '../../modes'
import { passRequiredFor } from '../../pass-policy'
import { BOOTH_DEMOS } from '../../demo'
import { MATE_PROFILES } from '../../../kiosk/expansion/housing'

const OFFICIAL = /^https:\/\/(www\.myhome\.go\.kr|nhuf\.molit\.go\.kr|www\.khug\.or\.kr|www\.lh\.or\.kr|www\.molit\.go\.kr|www\.bokjiro\.go\.kr|www\.korea\.kr)\//
const a = (age: string, household: string, concern: string, style = 'quiet') => ({ age, household, concern, style }) as PolicyAnswers

test('모든 답 조합이 정책을 2~3개(겹침 없이, 표에 있는 것만) 돌려준다', () => {
  const combos = allAnswerCombos()
  assert.equal(combos.length, 3 * 5 * 5 * 6)
  const used = new Map<string, number>()
  for (const combo of combos) {
    const ids = prescribe(combo)
    assert.ok(ids.length >= 2 && ids.length <= PRESCRIPTION_SIZE, `${JSON.stringify(combo)} → ${ids}`)
    assert.equal(new Set(ids).size, ids.length, `겹침 ${ids}`)
    for (const id of ids) { assert.ok(HOUSING_POLICIES.some((p) => p.id === id), id); used.set(id, (used.get(id) ?? 0) + 1) }
  }
  // 표의 정책이 모두 어딘가에서 처방된다(죽은 항목 없음)
  for (const p of HOUSING_POLICIES) assert.ok(used.has(p.id), `처방되지 않는 정책: ${p.id}`)
})

test('주거 성향(집에서 좋아하는 시간)은 정책을 바꾸지 않는다 — 정책은 나이대 · 가구 · 고민만으로', () => {
  for (const combo of allAnswerCombos()) assert.deepEqual(prescribe(combo), prescribe({ ...combo, style: 'lounge' }))
})

test('처방 규칙 — 대표 조합', () => {
  // 청년 혼자 · 전세사기 → 보증 · 피해 지원이 먼저, 청년 전세자금
  assert.deepEqual(prescribe(a('youth', 'single', 'jeonse')), ['jeonse-guarantee', 'jeonse-victim', 'youth-rent'])
  // 청년 혼자 · 주거비 → 청년월세가 먼저
  assert.equal(prescribe(a('youth', 'single', 'cost'))[0], 'youth-rent')
  // 부모와 함께 사는 청년에게는 청년월세(부모와 따로 사는 청년)를 고르지 않는다
  for (const concern of ['jeonse', 'cost', 'repair', 'buy', 'find']) assert.ok(!prescribe(a('youth', 'family', concern)).includes('youth-rent'))
  // 신혼 · 주거비 → 신혼부부 전세자금
  assert.ok(prescribe(a('middle', 'newlywed', 'cost')).includes('newlywed-jeonse'))
  // 신혼 · 내 집 마련 → 신혼희망타운
  assert.ok(prescribe(a('youth', 'newlywed', 'buy')).includes('newlywed-hope'))
  // 어르신 · 집수리 → 수선유지급여 + 고령자 복지주택
  assert.deepEqual(prescribe(a('senior', 'single', 'repair')).slice(0, 2), ['benefit-repair', 'senior-housing'])
  // 어르신은 어떤 고민이어도 고령자 복지주택이 들어간다
  for (const h of ['single', 'newlywed', 'family', 'other']) for (const c of ['jeonse', 'cost', 'repair', 'buy', 'find'])
    if (h !== 'newlywed') assert.ok(prescribe(a('senior', h, c)).includes('senior-housing'), `${h} ${c}`)
  // 아이와 함께 · 내 집 마련 → 신생아 특례 디딤돌
  assert.equal(prescribe(a('middle', 'kids', 'buy'))[0], 'newborn-didimdol')
  // 어르신 · 청년 전용 정책은 엇갈리지 않는다
  for (const combo of allAnswerCombos()) {
    const ids = prescribe(combo)
    if (combo.age !== 'youth') for (const id of ['youth-rent', 'youth-beotimmok', 'youth-dream', 'youth-buy-rental']) assert.ok(!ids.includes(id), `${JSON.stringify(combo)} ${id}`)
    if (combo.age !== 'senior') assert.ok(!ids.includes('senior-housing'), JSON.stringify(combo))
    if (combo.household !== 'newlywed') for (const id of ['newlywed-jeonse', 'newlywed-hope']) assert.ok(!ids.includes(id), `${JSON.stringify(combo)} ${id}`)
  }
})

test('모든 정책에 출처 · 확인 날짜 · 공식 주소가 있고, 카드 글에 숫자가 없다', () => {
  assert.equal(new Set(HOUSING_POLICIES.map((p) => p.id)).size, HOUSING_POLICIES.length)
  for (const p of HOUSING_POLICIES) {
    for (const key of ['name', 'operator', 'target', 'oneLine', 'basis'] as const) assert.ok(p[key].trim().length > 1, `${p.id} ${key}`)
    assert.match(p.url, OFFICIAL, `${p.id} 공식 안내 주소`)
    assert.match(p.source, OFFICIAL, `${p.id} 출처`)
    assert.match(p.checked, /^2026-12-\d\d$/, `${p.id} 확인 날짜`)
    assert.equal(p.checked, POLICY_CHECKED)
    // 카드에 찍히는 이름 · 한 줄 · 대상에는 숫자(금리 · 한도 · 소득 · 나이 기준)가 없다
    for (const text of [p.name, p.oneLine, p.target]) assert.doesNotMatch(text, /[0-9]/, `${p.id}: ${text}`)
    // 단정 표현 없음
    assert.doesNotMatch(p.oneLine, /받을 수 있|대상이에요|무조건|반드시/, p.id)
    // 카드 한 줄은 두 줄 안에 들어가게 짧게
    assert.ok(p.oneLine.length <= 36, `${p.id} 한 줄 ${p.oneLine.length}자`)
  }
})

test('미리 쓴 문장 · 안내는 금지어 검사를 통과한다', () => {
  for (const combo of allAnswerCombos().filter((_, i) => i % 7 === 0)) assert.equal(policyTextProblem(localPolicyText(combo)), null, JSON.stringify(combo))
  for (const advice of Object.values(LOCAL_ADVICE)) assert.equal(policyTextProblem({ typeLine: '창가에서 쉬는 집이 잘 어울려요', advice }), null, advice)
  for (const t of Object.values(HOME_TYPES)) assert.equal(policyTextProblem({ typeLine: t.tagline, advice: LOCAL_ADVICE.cost }), null, t.tagline)
  assert.match(POLICY_NOTICE, /대상이 될 수 있/)
  assert.match(POLICY_NOTICE, /마이홈포털/)
})

test('AI 글 금지어 — 숫자 · 자격 단정 · 정책 이름 · 기관 · 평가 · 상표', () => {
  const ok = { typeLine: '이웃과 차 한잔 나누는 집이 어울려요', advice: '보증금을 지키는 방법과 상담 창구를 미리 확인해 보세요.' }
  assert.deepEqual(parsePolicyText(ok), ok)
  const bad: [string, RegExp][] = [
    ['연 2% 낮은 금리로 빌릴 수 있는지 확인해 보세요.', /숫자/],
    ['이 지원은 꼭 받을 수 있어요. 지금 신청해 보세요.', /단정/],
    ['당신은 지원 대상이에요. 바로 확인해 보세요.', /단정/],
    ['버팀목 대출부터 차근차근 확인해 보세요.', /정책 이름/],
    ['국토부가 마련한 지원을 하나씩 확인해 보세요.', /기관/],
    ['가장 좋은 지원부터 골라서 확인해 보세요.', /평가/],
    ['다른 지원보다 유리한 조건인지 확인해 보세요.', /평가/],
  ]
  for (const [advice, why] of bad) assert.throws(() => parsePolicyText({ typeLine: ok.typeLine, advice }), why, advice)
  assert.throws(() => parsePolicyText({ typeLine: 'MBTI 로 보면 ENFP 같은 집', advice: ok.advice }), /상표/)
  assert.throws(() => parsePolicyText({ typeLine: '따뜻한 성향이 느껴지는 분', advice: ok.advice }), /성격/)
  assert.throws(() => parsePolicyText({ typeLine: '짧음', advice: ok.advice }), /typeLine/)
})

test('AI 지시문 — 정책은 한 줄만 주고 이름은 주지 않는다 · 금지 규칙이 들어 있다', () => {
  const combo = a('youth', 'single', 'jeonse', 'lounge')
  const prompt = buildPolicyPrompt(combo)
  for (const id of prescribe(combo)) {
    const p = HOUSING_POLICIES.find((x) => x.id === id)!
    assert.ok(prompt.includes(p.oneLine), p.oneLine)
    assert.ok(!prompt.includes(p.name), `지시문에 정책 이름: ${p.name}`)
  }
  for (const rule of ['숫자를 쓰지 않는다', '받을 수 있어요', '평가하거나 비교하지', '정책 이름 · 기관 이름을 쓰지 않는다']) assert.ok(prompt.includes(rule), rule)
})

test('「MBTI」라는 말은 이 프로그램의 화면 · 인화물 · 코드 어디에도 없다', () => {
  const files = [
    'src/lib/booth/programs/housing-policy.ts', 'src/lib/booth/programs/housing-policy-scene.ts', 'src/app/booth/programs/PolicyFlow.tsx',
    'src/app/booth/programs/policy-print.ts', 'src/app/api/photobooth/housing-policy/route.ts', 'src/app/api/photobooth/home-scene/route.ts',
    'src/app/booth/photo/[token]/PolicyLinks.tsx',
  ]
  for (const f of files) {
    const text = readFileSync(join(process.cwd(), f), 'utf8')
    // 금지어 표(정규식) 한 줄만 예외 — 그 말을 걸러 내는 검사 자체
    const lines = text.split('\n').filter((l) => /MBTI/i.test(l) && !l.includes('POLICY_FORBIDDEN') && !l.includes('/MBTI|'))
    assert.deepEqual(lines, [], f)
  }
  const program = findProgram('housing-policy')!
  assert.doesNotMatch(JSON.stringify(program), /MBTI/i)
  assert.doesNotMatch(JSON.stringify(POLICY_QUESTIONS), /MBTI/i)
})

test('선택지 · 유형 그림 파일이 모두 있다', () => {
  const pub = join(process.cwd(), 'public')
  for (const q of POLICY_QUESTIONS) {
    assert.ok(q.choices.length >= 3 && q.choices.length <= 6, q.key)
    for (const c of q.choices) {
      assert.ok(c.image || c.icon, `${q.key}.${c.id} 그림 또는 아이콘`)
      if (c.image) assert.ok(existsSync(join(pub, c.image)), c.image)
    }
  }
  for (const t of Object.values(HOME_TYPES)) assert.ok(existsSync(join(pub, t.image)), t.image)
  assert.ok(existsSync(join(pub, findProgram('housing-policy')!.intro)), '시작 화면 그림')
})

test('주거 성향 유형 6종은 키오스크 MATE! 와 같은 이름 · 한 줄', () => {
  for (const [id, t] of Object.entries(HOME_TYPES)) {
    const mate = MATE_PROFILES[id as keyof typeof MATE_PROFILES]
    assert.equal(t.name, mate.name)
    assert.equal(t.tagline, mate.tagline)
  }
})

test('문항은 4개를 넘지 않고, 개인을 알아볼 수 있는 것은 묻지 않는다', () => {
  assert.ok(POLICY_QUESTIONS.length <= 4)
  assert.doesNotMatch(JSON.stringify(POLICY_QUESTIONS), /생년월일을|이름을|전화번호|주소를/)
  assert.equal(readPolicyAnswers({ age: 'youth', household: 'single', concern: 'cost' }), null)
  assert.equal(readPolicyAnswers({ age: 'youth', household: 'single', concern: 'cost', style: 'x' }), null)
  assert.deepEqual(readPolicyAnswers({ age: 'youth', household: 'single', concern: 'cost', style: 'quiet', extra: 1 }), { age: 'youth', household: 'single', concern: 'cost', style: 'quiet' })
})

test('폰 주소의 정책 칸은 표에 있는 id 만, 최대 3개', () => {
  assert.deepEqual(readPolicyIds('youth-rent,nope,jeonse-guarantee,youth-rent'), ['youth-rent', 'jeonse-guarantee'])
  assert.deepEqual(readPolicyIds(['a,b']), [])
  assert.deepEqual(readPolicyIds('beotimmok,didimdol,happy-house,national-rental'), ['beotimmok', 'didimdol', 'happy-house'])
  assert.deepEqual(readPolicyIds(undefined), [])
})

test('합성 장면 — 가구 · 나이대로 고르고, 옆 부스(MOVE IN! · 2046!)와 다르다', () => {
  assert.equal(sceneOf({ age: 'youth', household: 'single' }), 'studio')
  assert.equal(sceneOf({ age: 'middle', household: 'newlywed' }), 'newlywed')
  assert.equal(sceneOf({ age: 'senior', household: 'single' }), 'senior')
  assert.equal(sceneOf({ age: 'senior', household: 'kids' }), 'kids')
  const movein = PROGRAMS.find((p) => p.id === 'housing-movein')!
  const future = PROGRAMS.find((p) => p.id === 'housing-2046')!
  const moveinPrompt = buildProgramPrompt(movein, { home: 'first', prop: 'box' }, 1)
  const futurePrompt = buildProgramPrompt(future, { city: 'forest', time: 'day' }, 1)
  for (const combo of allAnswerCombos().filter((_, i) => i % 11 === 0)) {
    const prompt = buildHomeScenePrompt(combo, 1)
    assert.match(prompt, /NOT moving day/)
    assert.match(prompt, /nothing futuristic/)
    assert.match(prompt, /IDENTITY LOCK/)
    assert.match(prompt, /DO NOT add any text/)
    assert.notEqual(prompt, moveinPrompt)
    assert.notEqual(prompt, futurePrompt)
  }
  assert.match(buildHomeScenePrompt(a('youth', 'single', 'cost'), 3), /all 3 real people/)
})

test('운영 모드 · 이용권 · 데모 랜딩', () => {
  const program = findProgram('housing-policy')!
  assert.equal(program.kind, 'policy')
  assert.equal(program.event, true)
  assert.equal(program.wordmark, 'HOME FIT!')
  assert.equal(program.designs.length, 2)
  const mode = BOOTH_MODES.find((m) => m.id === 'housing-policy')
  assert.ok(mode && mode.program === 'housing-policy' && mode.label.startsWith('주거복지대전'))
  assert.equal(passRequiredFor('housing-policy'), false)
  // 사용자 결정(2026-12-01): 영업용 데모 랜딩에는 넣지 않는다 — 주소로만
  assert.ok(!BOOTH_DEMOS.some((d) => d.mode === 'housing-policy'))
  // 연말 시상식 모드(reading)와 섞이지 않는다
  assert.equal(PROGRAMS.filter((p) => p.kind === 'reading').length, 3)
})

test('행사 이름 · 기관 로고를 인화물 코드에 넣지 않았다', () => {
  const print = readFileSync(join(process.cwd(), 'src/app/booth/programs/policy-print.ts'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//'))
  assert.deepEqual(print.filter((l) => /주거복지대전|국토교통부|국토부|LH|HUG|logo|로고/.test(l)), [])
  // 폰 페이지 · 정책 표 외의 화면 파일에도 기관 로고 그림은 없다
  const imgs = readdirSync(join(process.cwd(), 'public/assets/booth-programs')).filter((f) => statSync(join(process.cwd(), 'public/assets/booth-programs', f)).isFile())
  assert.ok(!imgs.some((f) => /molit|lh-|hug-|logo/i.test(f) && f.includes('housing')))
})
