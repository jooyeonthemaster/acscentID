// 주거복지대전 HOME FIT! 나의 주거 처방전 — 처방 규칙 · 정책 표 · 금지어 · 그림 파일 · 등록.
// npm run test:housing-policy
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import {
  allAnswerCombos, buildPolicyPrompt, HOME_TYPES, HOUSING_POLICIES, LOCAL_ADVICE, localPolicyText, parsePolicyText, POLICY_CHECKED,
  POLICY_CONSENT, POLICY_NOTICE, POLICY_PRIVACY, POLICY_QUESTIONS, policyTextProblem, prescribe, PRESCRIPTION_SIZE, readPolicyAnswers, readPolicyIds, TEXT_MAX, type PolicyAnswers,
} from '../housing-policy'
import { buildHomeScenePrompt, sceneOf } from '../housing-policy-scene'
import { buildProgramPrompt } from '../prompts'
import { findProgram, PROGRAMS } from '../catalog'
import { consentLine } from '../consent-line'
import { BOOTH_MODES } from '../../modes'
import { passRequiredFor } from '../../pass-policy'
import { BOOTH_DEMOS } from '../../demo'

const OFFICIAL = /^https:\/\/(www\.myhome\.go\.kr|nhuf\.molit\.go\.kr|www\.khug\.or\.kr|www\.lh\.or\.kr|www\.molit\.go\.kr|www\.bokjiro\.go\.kr|www\.korea\.kr)\//
const a = (age: string, household: string, concern: string, style = 'quiet') => ({ age, household, concern, style }) as PolicyAnswers

test('모든 답 조합이 정책을 2~3개(겹침 없이, 표에 있는 것만) 돌려준다', () => {
  const combos = allAnswerCombos()
  assert.equal(combos.length, 3 * 6 * 5 * 6)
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
  // 청년 혼자 · 전세사기 → 보증 · 피해 지원 · 청년 전세자금(가구 정책을 끼우지 않는다)
  assert.deepEqual(prescribe(a('youth', 'single', 'jeonse')), ['jeonse-guarantee', 'jeonse-victim', 'youth-beotimmok'])
  // 청년 혼자 · 집세 → 청년월세가 먼저
  assert.equal(prescribe(a('youth', 'single', 'cost'))[0], 'youth-rent')
  // 신혼 · 집세 → 신혼부부 전세자금 / 신혼 · 내 집 → 신혼희망타운
  assert.ok(prescribe(a('middle', 'newlywed', 'cost')).includes('newlywed-jeonse'))
  assert.ok(prescribe(a('youth', 'newlywed', 'buy')).includes('newlywed-hope'))
  // 어르신 · 집수리 → 수선유지급여 + 고령자복지주택 + 고령자 매입임대
  assert.deepEqual(prescribe(a('senior', 'single', 'repair')), ['benefit-repair', 'senior-housing', 'senior-buy-rental'])
  // 아기와 함께 · 내 집 → 신생아 특례 디딤돌 / 자녀와 함께(큰 아이) · 내 집 → 일반 디딤돌
  assert.equal(prescribe(a('middle', 'baby', 'buy'))[0], 'newborn-didimdol')
  assert.equal(prescribe(a('middle', 'kids', 'buy'))[0], 'didimdol')
  // 청년 혼자 · 그 밖 · 내 집 → 청약통장 · 행복주택 · 청년매입임대(디딤돌 아님 — 12-02 검토)
  assert.deepEqual(prescribe(a('youth', 'single', 'buy')), ['youth-dream', 'happy-house', 'youth-buy-rental'])
  assert.deepEqual(prescribe(a('youth', 'other', 'buy')), ['youth-dream', 'happy-house', 'youth-buy-rental'])
  // 중장년 혼자 · 내 집 → 디딤돌 + 주택청약종합저축
  assert.deepEqual(prescribe(a('middle', 'single', 'buy')).slice(0, 2), ['didimdol', 'housing-subscription'])
})

test('처방 규칙 — 대상이 어긋나는 정책은 어떤 조합에서도 고르지 않는다', () => {
  for (const combo of allAnswerCombos()) {
    const ids = prescribe(combo)
    const at = JSON.stringify(combo)
    const alone = combo.household === 'single' || combo.household === 'other'
    // 청년월세 — 집세가 부담되는, 따로 사는 청년에게만(2026 신청 마감 · 행사 당일 안내는 검수 회신에 따른다)
    if (ids.includes('youth-rent')) assert.ok(combo.age === 'youth' && alone && combo.concern === 'cost', at)
    if (combo.age !== 'youth') for (const id of ['youth-rent', 'youth-beotimmok', 'youth-dream', 'youth-buy-rental']) assert.ok(!ids.includes(id), `${at} ${id}`)
    if (combo.age !== 'senior') for (const id of ['senior-housing', 'senior-buy-rental']) assert.ok(!ids.includes(id), `${at} ${id}`)
    if (combo.household !== 'newlywed') for (const id of ['newlywed-jeonse', 'newlywed-hope']) assert.ok(!ids.includes(id), `${at} ${id}`)
    // 신생아 특례는 최근 출산(아기와 함께) · 어르신 아님에만
    for (const id of ['newborn-beotimmok', 'newborn-didimdol']) if (ids.includes(id)) assert.ok(combo.household === 'baby' && combo.age !== 'senior', `${at} ${id}`)
    if (ids.includes('newlywed-buy-rental')) assert.ok(combo.household === 'newlywed' || (combo.household === 'baby' && combo.age !== 'senior'), at)
    // 신혼 · 아기 가구가 아닌 청년의 내 집 마련은 청년 주택드림 청약통장부터(디딤돌은 만 30세 미만 단독 · 미혼 세대주 제외)
    if (combo.age === 'youth' && combo.concern === 'buy' && !['newlywed', 'baby'].includes(combo.household)) assert.equal(ids[0], 'youth-dream', at)
    // 어르신은 전세 고민이 아니면 고령자복지주택이 들어간다
    if (combo.age === 'senior' && combo.concern !== 'jeonse') assert.ok(ids.includes('senior-housing'), at)
    // 전세 고민은 보증 · 피해 지원이 앞 둘
    if (combo.concern === 'jeonse') assert.deepEqual(ids.slice(0, 2), ['jeonse-guarantee', 'jeonse-victim'], at)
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
  // 손님이 누르는 주소는 손님용 안내(공모 기사 아님 — 12-02 검토)
  assert.ok(!HOUSING_POLICIES.some((p) => p.url.includes('policyNewsView')), '정책브리핑 기사로 연결하지 않는다')
})

test('미리 쓴 문장 · 안내는 금지어 검사를 통과한다', () => {
  for (const combo of allAnswerCombos().filter((_, i) => i % 7 === 0)) assert.equal(policyTextProblem(localPolicyText(combo)), null, JSON.stringify(combo))
  for (const advice of Object.values(LOCAL_ADVICE)) {
    assert.equal(policyTextProblem({ typeLine: '창가에서 쉬는 집이 잘 어울려요', advice }), null, advice)
    assert.ok(advice.length <= TEXT_MAX.advice, `${advice} ${advice.length}자`)
  }
  for (const t of Object.values(HOME_TYPES)) assert.equal(policyTextProblem({ typeLine: t.tagline, advice: LOCAL_ADVICE.cost }), null, t.tagline)
  assert.match(POLICY_NOTICE, /대상이 될 수 있/)
  assert.match(POLICY_NOTICE, /마이홈포털/)
  // 실제 동작과 같은 개인정보 안내(12-02 검토): 결과 사진은 QR 을 찍든 안 찍든 7일 보관, 사진은 외부 AI 로 보낸다
  assert.match(POLICY_PRIVACY, /7일 보관/)
  assert.match(POLICY_PRIVACY, /외부 AI/)
  assert.doesNotMatch(POLICY_PRIVACY, /QR로 받을 때만|저장하지 않아요\. 결과/)
  // 동의 — 받는 곳(서비스 · 나라) · 쓰는 곳 · 보관 7일(12-02 검토)
  const consent = POLICY_CONSENT.map(([k, v]) => `${k} ${v}`).join(' ')
  for (const word of ['OpenRouter', '미국', 'Seedream', 'Gemini', '7일', '합성']) assert.ok(consent.includes(word), word)
  // 청년월세 — 폰 카드에만 신청 마감 안내(인화물 한 줄은 그대로)
  const youthRent = HOUSING_POLICIES.find((p) => p.id === 'youth-rent')!
  assert.match(youthRent.phoneNote ?? '', /2026년 신청은 마감/)
  assert.doesNotMatch(youthRent.oneLine, /마감/)
  // 전세보증금반환보증 — 「책임지는」 같은 단정 대신 대비하는 보증
  assert.doesNotMatch(HOUSING_POLICIES.find((p) => p.id === 'jeonse-guarantee')!.oneLine, /책임/)
})

test('AI 글 금지어 — 숫자 · 자격 단정 · 정책 이름 · 기관 · 평가 · 상표 · 운세(12-02 검토의 우회 표현 포함)', () => {
  const ok = { typeLine: '이웃과 차 한잔 나누는 집이 어울려요', advice: '보증금을 지키는 방법과 상담 창구를 미리 확인해 보세요.' }
  assert.deepEqual(parsePolicyText(ok), ok)
  const T = String.fromCharCode(77, 66, 84, 73)
  const bad: [string, RegExp][] = [
    ['연 2% 낮은 금리로 빌릴 수 있는지 확인해 보세요.', /숫자/],
    ['최대 일억까지 빌려주는 제도를 알아보세요.', /숫자/],
    ['만 서른넷까지 쓸 수 있는 지원을 알아보세요.', /숫자/],
    ['낮은 이자로 빌려주는 제도를 알아보세요.', /숫자/],
    ['이 지원은 꼭 받을 수 있어요. 지금 확인해 보세요.', /단정/],
    ['지원 대상자예요. 바로 확인해 보세요.', /단정/],
    ['여러 지원에 해당되세요. 하나씩 확인해 보세요.', /단정/],
    ['월세 도움을 받아 보실 수 있어요. 확인해 보세요.', /단정/],
    ['넉넉한 지원을 누리실 거예요. 알아보세요.', /단정/],
    ['집세 부담이 확 줄어드는 방법을 알아보세요.', /단정/],
    ['버팀목 대출부터 차근차근 확인해 보세요.', /정책 이름/],
    ['버 팀 목 같은 대출을 확인해 보세요.', /정책 이름/],
    ['두 사람을 위한 공공 임대 주택을 알아보세요.', /정책 이름/],
    ['주거 급여가 맞는지 확인해 보세요.', /정책 이름/],
    ['반환 보증부터 꼭 알아보세요.', /정책 이름/],
    ['청년 월세 도움을 알아보세요.', /정책 이름/],
    ['국토부가 마련한 지원을 하나씩 확인해 보세요.', /기관/],
    ['lh · hug 의 지원을 확인해 보세요.', /기관/],
    ['주택도시기금 상품을 알아보세요.', /기관/],
    ['토지주택공사의 집을 알아보세요.', /기관/],
    ['나라에서 주는 도움을 알아보세요.', /기관/],
    ['민주당과 국민의힘이 함께 만든 지원을 알아보세요.', /기관/],
    ['가장 좋은 지원부터 골라서 확인해 보세요.', /평가/],
    ['든든하고 알찬 지원을 확인해 보세요.', /평가/],
    ['다른 것보다 더 나은 조건을 확인해 보세요.', /평가/],
    ['혜택이 큰 지원부터 확인해 보세요.', /평가/],
  ]
  for (const [advice, why] of bad) assert.throws(() => parsePolicyText({ typeLine: ok.typeLine, advice }), why, advice)
  assert.throws(() => parsePolicyText({ typeLine: `${T} 로 보면 ENFP 같은 집`, advice: ok.advice }), /상표/)
  assert.throws(() => parsePolicyText({ typeLine: `${T.split('').join(' ')} 같은 우리 집`, advice: ok.advice }), /상표/)
  assert.throws(() => parsePolicyText({ typeLine: '복이 들어오는 길한 집', advice: ok.advice }), /운세/)
  assert.throws(() => parsePolicyText({ typeLine: '따뜻한 마음씨가 느껴지는 분', advice: ok.advice }), /성격/)
  assert.throws(() => parsePolicyText({ typeLine: '짧음', advice: ok.advice }), /typeLine/)
  // 정상 문장은 막지 않는다(12-02 검토의 오탐)
  const good: [string, string][] = [
    ['조용한 성향이 머무는 집이에요', '계약 전에 확정일자를 챙기고 상담 창구를 알아보세요.'],
    ['창가에서 쉬는 이 원룸 같은 집', '조건을 비교하며 반드시 마이홈포털에서 확인해 보세요.'],
    ['동네의 일원이 되는 우리 집', '전문 상담 받으세요. 집세 지원 제도도 알아보세요.'],
    ['든든한 우리 집이에요', '회사원도 쓸 수 있는 전세 자금 제도를 알아보세요.'],
  ]
  for (const [typeLine, advice] of good) assert.doesNotThrow(() => parsePolicyText({ typeLine, advice }), `${typeLine} / ${advice}`)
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

test('성격 유형 검사 상표 낱말은 이 프로그램의 화면 · 인화물 · 코드 · 문서 어디에도 그대로 없다', () => {
  const word = new RegExp(String.fromCharCode(77, 66, 84, 73), 'i')
  const files = [
    'src/lib/booth/programs/housing-policy.ts', 'src/lib/booth/programs/housing-policy-scene.ts', 'src/app/booth/programs/PolicyFlow.tsx',
    'src/app/booth/programs/policy-print.ts', 'src/app/api/photobooth/housing-policy/route.ts', 'src/app/api/photobooth/home-scene/route.ts',
    'src/app/booth/photo/[token]/PolicyLinks.tsx', 'src/lib/booth/programs/__tests__/housing-policy.test.ts', 'docs/housing-policy-booth.md',
  ]
  for (const f of files) assert.doesNotMatch(readFileSync(join(process.cwd(), f), 'utf8'), word, f)
  assert.doesNotMatch(JSON.stringify(findProgram('housing-policy')), word)
  assert.doesNotMatch(JSON.stringify(POLICY_QUESTIONS), word)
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

test('주거 성향 유형 6종 — 가구 형태가 들어간 이름이 없다(어느 가구가 골라도 어색하지 않게, 12-02 검토)', () => {
  for (const t of Object.values(HOME_TYPES)) {
    assert.doesNotMatch(`${t.name} ${t.tagline}`, /혼자|1인|육아|아이|아기|신혼|부부|자녀|가족/, t.name)
    assert.match(t.image, /booth-housing-policy-style-/)
  }
  assert.equal(new Set(Object.values(HOME_TYPES).map((t) => t.name)).size, 6)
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
  assert.equal(sceneOf({ age: 'middle', household: 'baby' }), 'baby')
  const movein = PROGRAMS.find((p) => p.id === 'housing-movein')!
  const future = PROGRAMS.find((p) => p.id === 'housing-2046')!
  const moveinPrompt = buildProgramPrompt(movein, { home: 'first' }, 1)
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
  assert.equal(PROGRAMS.filter((p) => p.kind === 'reading' && !p.reading?.combo).length, 3)
})

test('행사 이름 · 기관 로고를 인화물 코드에 넣지 않았다', () => {
  const print = readFileSync(join(process.cwd(), 'src/app/booth/programs/policy-print.ts'), 'utf8').split('\n').filter((l) => !l.trim().startsWith('//'))
  assert.deepEqual(print.filter((l) => /주거복지대전|국토교통부|국토부|LH|HUG|logo|로고/.test(l)), [])
  // 폰 페이지 · 정책 표 외의 화면 파일에도 기관 로고 그림은 없다
  const imgs = readdirSync(join(process.cwd(), 'public/assets/booth-programs')).filter((f) => statSync(join(process.cwd(), 'public/assets/booth-programs', f)).isFile())
  assert.ok(!imgs.some((f) => /molit|lh-|hug-|logo/i.test(f) && f.includes('housing')))
})

// ───────────────────────── 주거복지대전 행사 5종(운영계획(안) 2026-11-27) · 데모 사이트 ─────────────────────────

test('미래가족 상상(housing-family) — 행사 모드 · 이용권 없음 · 동의 · 10년 뒤 우리 집 장면', async () => {
  const { buildStepPrompt } = await import('../timecapsule-prompt')
  const program = findProgram('housing-family')!
  assert.equal(program.kind, 'family')
  assert.equal(program.event, true)
  assert.equal(program.capture.group, true)
  assert.ok(BOOTH_MODES.some((m) => m.id === 'housing-family' && m.label.startsWith('주거복지대전')))
  assert.equal(passRequiredFor('housing-family'), false)
  const consent = (program.consent ?? []).map(([k, v]) => `${k} ${v}`).join(' ')
  for (const word of ['OpenRouter', 'Google Gemini', '7일']) assert.ok(consent.includes(word), word)
  const people = [{ box: [0, 0, 1, 1], age: 40, presentation: 'woman', look: 'green cardigan' }] as unknown as Parameters<typeof buildStepPrompt>[1]
  const home = buildStepPrompt(10, people, true, 'home')
  assert.match(home, /living room of their own Korean apartment/)
  assert.doesNotMatch(home, /science museum|science festival/)
  // ANSAN · LATER! 는 그대로(과학관 장면)
  assert.match(buildStepPrompt(10, people, true), /science museum/)
  assert.ok(existsSync(join(process.cwd(), 'public', program.intro)), '시작 화면 그림')
})

test('주거복지대전 사진 프로그램은 작은 설명 글 없이(quiet) · 「동의하고 촬영」', () => {
  for (const id of ['housing-policy', 'housing-movein', 'housing-2046', 'housing-family']) {
    const p = findProgram(id)!
    assert.equal(p.quiet, true, id)
    if (id !== 'housing-policy') assert.ok(p.consent?.length === 3, `${id} 동의 세 줄`)
  }
})

test('주거복지대전 촬영 화면 동의 안내 한 줄 — consent 데이터에서, 해외 AI · 받는 곳 · 7일 보관(검수본과 같게)', () => {
  const homefit = consentLine(POLICY_CONSENT)!
  for (const word of ['해외 AI', 'OpenRouter(미국)', 'Seedream(중국)', 'Google Gemini(미국)', '7일']) assert.ok(homefit.includes(word), word)
  for (const id of ['housing-movein', 'housing-2046', 'housing-family']) {
    const line = consentLine(findProgram(id)!.consent)!
    for (const word of ['해외 AI', 'OpenRouter(미국)', 'Google Gemini(미국)', '7일']) assert.ok(line.includes(word), `${id} ${word}`)
    assert.ok(!line.includes('Seedream'), `${id} 는 Gemini 만`)
  }
  // MOVE IN!(2026-12-07 사용자 결정 1안) — 그림을 새로 만들지 않고 기기 안에서 사람을 오려 집 배경에 얹는다
  assert.match(readFileSync(join(process.cwd(), 'src/app/api/photobooth/program/route.ts'), 'utf8'), /const COMPOSITE_PROGRAMS = new Set\(\['housing-movein'\]\)/)
  assert.match(readFileSync(join(process.cwd(), 'src/app/booth/programs/PhotoFlow.tsx'), 'utf8'), /program\.id === 'housing-movein'\s*\n\s*\? \[await composeMoveIn\(/)
  // 2026-12-07 「손에 들 것」 삭제 · 집 6가지 — 고르기 그림과 오려 붙일 배경이 모두 있다
  // FAMILY!(2026-12-07 사용자 결정) — 어른 얼굴에 원본 얼굴 75% 섞기, 짝짓기는 SFace 특징값(자리가 바뀌어도), 서버는 머리 상자 · 나이를 내려 준다
  const blend = readFileSync(join(process.cwd(), 'src/app/booth/programs/family-faceblend.ts'), 'utf8')
  assert.match(blend, /export const FACE_BLEND_RATIO = 0\.75/)
  assert.match(blend, /const ADULT_AGE = 18/)
  assert.ok(existsSync(join(process.cwd(), 'public/models/face_recognition_sface_2021dec.onnx')))
  assert.match(readFileSync(join(process.cwd(), 'src/app/booth/programs/FamilyFlow.tsx'), 'utf8'), /blendAdultFaces\(aiImg, nowImg, heads\)/)
  assert.match(readFileSync(join(process.cwd(), 'src/app/api/photobooth/timecapsule/route.ts'), 'utf8'), /family \? \{ heads: /)
  const movein = findProgram('housing-movein')!
  assert.deepEqual(movein.options.groups.map((g) => g.id), ['home'])
  const homes = movein.options.groups[0].options.map((o) => o.id)
  assert.deepEqual(homes, ['apartment', 'house', 'first', 'hanok', 'country', 'villa'])
  for (const home of homes) for (const kind of ['home', 'bg']) assert.ok(existsSync(join(process.cwd(), `public/assets/booth-programs/housing/booth-housing-movein-${kind}-${home}.webp`)), `${kind} ${home}`)
  assert.match(readFileSync(join(process.cwd(), 'src/app/booth/programs/movein-composite.ts'), 'utf8'), new RegExp(`const HOMES = \\[${homes.map((h) => `'${h}'`).join(', ')}\\]`))
  assert.equal(consentLine(undefined), null)
})

test('주거복지대전 데모 사이트 — 최종 견적(16판) 4종 · 배치 순서 · 노트북 웹캠 주소 · 카드 그림 파일', async () => {
  const { HOUSING_DEMOS, housingDemoHref } = await import('../../housing-demo')
  // 2026-12-07: 2046! 은 카드에서 빠졌다(프로그램 · 주소는 그대로). 로봇 부스는 토정비결(HOME FIT! 은 주소로만)
  assert.deepEqual(HOUSING_DEMOS.map((d) => d.mode), ['housing-tojeong', 'housing-movein', 'housing-family', 'studio-housing-scent', 'studio-housing-scent'])
  for (const id of ['housing-2046', 'housing-policy']) assert.ok(findProgram(id), `${id} 프로그램은 남아 있다`)
  for (const d of HOUSING_DEMOS) {
    const href = housingDemoHref(d)
    if (d.device === 'booth') assert.match(href, /^\/booth\?mode=[\w-]+&demo=1&camera=webcam$/, href)
    else assert.match(href, d.lab ? /^\/kiosk\?mode=studio-housing-scent&demo=1&lab=video$/ : /^\/kiosk\?mode=studio-housing-scent&demo=1$/, href)
    for (const f of [d.screen, d.print].filter(Boolean) as string[]) assert.ok(existsSync(join(process.cwd(), 'public', f)), f)
  }
  assert.match(housingDemoHref(HOUSING_DEMOS[0], 'k123'), /demo=clean&k=k123&camera=webcam/)
})
