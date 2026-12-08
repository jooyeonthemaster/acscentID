// 주거복지 AI 토정비결(주거복지대전 로봇 부스) — 문항 · 괘사 · 금지어 · 장면 · 등록 · 그림 파일.
// 2026-12-07(최종 견적 16판): 정책 · QR · 마이홈포털 이야기를 전부 뺐다 — 흐름 · 서버 · 인화 · 화면에 정책이 남지 않았는지도 본다.
// npm run test:housing-tojeong
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  allTojeongCombos, buildTojeongPrompt, CONCERN_VERSE, LOCAL_FORTUNE, LOCAL_TOJEONG_ADVICE, LUCKY, localTojeongText, parseTojeongText,
  readTojeongAnswers, SITES, TOJEONG_MAX, TOJEONG_QUESTIONS, tojeongTextProblem, verseOf, ZODIACS, zodiacArt, type TojeongAnswers, type Zodiac,
} from '../housing-tojeong'
import { HOUSING_POLICIES, POLICY_CONSENT, POLICY_QUESTIONS } from '../housing-policy'
import { buildTojeongScenePrompt } from '../housing-tojeong-scene'
import { buildHomeScenePrompt } from '../housing-policy-scene'
import { findProgram, PROGRAMS } from '../catalog'
import { consentLine } from '../consent-line'
import { BOOTH_MODES } from '../../modes'
import { passRequiredFor } from '../../pass-policy'
import { NO_WATERMARK_MODES } from '../../../no-watermark'

const ROOT = process.cwd()
const a = (over: Partial<TojeongAnswers> = {}): TojeongAnswers => ({ zodiac: 'goat', age: 'middle', household: 'single', concern: 'cost', site: 'baesan', ...over })

test('문항 다섯 — 띠 12 · 나이대 · 가구 · 고민은 HOME FIT! 과 같은 선택지 · 명당 6', () => {
  assert.deepEqual(TOJEONG_QUESTIONS.map((q) => q.key), ['zodiac', 'age', 'household', 'concern', 'site'])
  assert.equal(TOJEONG_QUESTIONS[0].choices.length, 12)
  for (const key of ['age', 'household', 'concern'] as const) {
    assert.deepEqual(TOJEONG_QUESTIONS.find((q) => q.key === key)!.choices.map((c) => c.id), POLICY_QUESTIONS.find((q) => q.key === key)!.choices.map((c) => c.id), key)
  }
  assert.equal(TOJEONG_QUESTIONS[4].choices.length, 6)
  assert.match(TOJEONG_QUESTIONS[0].sub, /생년월일은 묻지 않아요/)
})

// 정책 · QR · 마이홈포털 낱말 — 흐름 · 서버 · 인화 · 화면 · 등록 문구 어디에도 남지 않는다(주석은 빼고 본다)
const POLICY_WORDS = /정책|마이홈|myhome|콜센터|1600-1004|prescribe|findPolicy|HousingPolicy|policies|hp=|QRCode|MYHOME_PORTAL|POLICY_NOTICE|처방/
const code = (rel: string) => readFileSync(join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"`])\/\/.*$/, '$1')).join('\n')

test('정책 없음 — 흐름 · 서버 · 인화 · 화면 코드와 프로그램 문구에 정책 · QR 안내 · 마이홈포털이 없다', () => {
  for (const rel of ['src/app/booth/programs/TojeongFlow.tsx', 'src/app/booth/programs/tojeong-print.ts', 'src/app/api/photobooth/housing-tojeong/route.ts', 'src/app/booth/programs/housing-tojeong.css']) {
    const m = code(rel).match(POLICY_WORDS)
    assert.equal(m, null, `${rel}: ${m?.[0]}`)
  }
  // 계산 파일은 HOME FIT! 의 문항 · 금지 규칙만 빌린다(정책 고르기 · 목록은 안 씀)
  assert.doesNotMatch(code('src/lib/booth/programs/housing-tojeong.ts'), /prescribe|findPolicy|HousingPolicy|HOUSING_POLICIES|마이홈|myhome/)
  const program = findProgram('housing-tojeong')!
  const words = [program.name, program.headline, program.lead, program.generating.sub, program.save.title, program.save.sub, program.creative, program.card?.desc, ...(program.card?.badges ?? [])].join(' ')
  assert.doesNotMatch(words, /정책|마이홈|처방|공식 안내/)
  // 인화물에 QR 이 없다 — 저장 단계는 MOVE IN! · FAMILY! 와 같은 인화 화면(HousingSave — 인화 원판 → 폰 저장 QR, 2026-12-08 3차)
  assert.match(code('src/app/booth/programs/TojeongFlow.tsx'), /<HousingSave ctx=\{ctx\} image=\{made\.print\} \/>/)
  assert.doesNotMatch(code('src/app/booth/programs/tojeong-print.ts'), /qr/i)
})

test('조합 — 12 × 3 × 6 × 5 × 6 = 6,480', () => {
  assert.equal(allTojeongCombos().length, 12 * 3 * 6 * 5 * 6)
})

test('답 검사 — 목록 밖 값 · 빠진 칸은 거절', () => {
  assert.deepEqual(readTojeongAnswers(a()), a())
  assert.equal(readTojeongAnswers({ ...a(), zodiac: 'cat' }), null)
  assert.equal(readTojeongAnswers({ ...a(), site: undefined }), null)
  assert.equal(readTojeongAnswers({ ...a(), style: 'quiet', site: 'x' }), null)
  assert.equal(readTojeongAnswers(null), null)
  assert.equal(readTojeongAnswers([a()]), null)
})

test('괘사 — 윗구(명당) · 아랫구(고민) 모두 한자 넉 자 · 읽기 넉 자 · 뜻, 30괘가 모두 다르다', () => {
  const seen = new Set<string>()
  for (const site of Object.keys(SITES)) for (const concern of Object.keys(CONCERN_VERSE)) {
    const v = verseOf({ site, concern } as TojeongAnswers)
    const [up, down] = v.hanja.split(' ')
    assert.equal([...up].length, 4, v.hanja); assert.equal([...down].length, 4, v.hanja)
    assert.match(v.hanja, /^[一-鿿]{4} [一-鿿]{4}$/)
    assert.match(v.reading, /^[가-힣]{4} [가-힣]{4}$/)
    assert.ok(v.meaning.length > 8)
    seen.add(v.hanja)
  }
  assert.equal(seen.size, 30)
  // 배산임수는 꼭 들어간다(발주처 쪽 제안 낱말)
  assert.equal(SITES.baesan.hanja, '背山臨水')
})

test('띠 · 길한 것 — 12띠 모두 오행 · 수묵담채 그림이 있고, 띠 풀이는 좋은 말만', () => {
  assert.equal(Object.keys(ZODIACS).length, 12)
  for (const [id, z] of Object.entries(ZODIACS)) {
    assert.ok(LUCKY[z.element], z.label)
    assert.doesNotMatch(z.line, /흉|삼재|충|재앙|조심|사고|병|이별|재물|돈/, z.line)
    assert.ok(existsSync(join(ROOT, 'public', zodiacArt(id as Zodiac))), zodiacArt(id as Zodiac))
  }
})

test('미리 쓴 풀이는 금지어 검사 · 길이를 통과한다', () => {
  for (const c of allTojeongCombos().filter((_, i) => i % 11 === 0)) assert.equal(tojeongTextProblem(localTojeongText(c)), null, JSON.stringify(c))
  for (const f of Object.values(LOCAL_FORTUNE)) assert.ok(f.length >= 15 && f.length <= TOJEONG_MAX.fortune, `${f} ${f.length}자`)
  for (const v of Object.values(LOCAL_TOJEONG_ADVICE)) assert.ok(v.length >= 15 && v.length <= TOJEONG_MAX.advice, `${v} ${v.length}자`)
  for (const site of Object.keys(LOCAL_FORTUNE)) for (const concern of Object.keys(LOCAL_TOJEONG_ADVICE)) {
    const t = localTojeongText({ site, concern } as TojeongAnswers)
    assert.deepEqual(parseTojeongText(t), t)
  }
})

test('AI 글 금지어 — 나쁜 운 · 돈 · 집값 · 당첨 · 미신 · 이사 강요 + HOME FIT! 정부 행사 규칙', () => {
  const fortune = '산이 뒤를 받치고 물이 앞을 적시니 올해는 마음이 편안해지겠어요.'
  const advice = '새해에는 마음 놓고 머무를 수 있는 따뜻한 보금자리가 함께하길 바라요.'
  assert.deepEqual(parseTojeongText({ fortune, advice }), { fortune, advice })
  const bad: [string, RegExp][] = [
    ['올해는 흉한 일이 물러가고 집이 편안해지겠어요.', /나쁜 운/],
    ['삼재가 지나가니 올해는 집이 편안해지겠어요.', /나쁜 운/],
    ['조심하지 않으면 집에 탈이 날 수 있겠어요.', /나쁜 운/],
    ['명당의 기운으로 재물이 쌓이고 집이 넉넉해지겠어요.', /돈|운명/],
    ['명당 덕분에 집값이 크게 뛰는 해가 되겠어요.', /돈/],
    ['청약에 당첨되는 기쁜 소식이 들려오겠어요.', /돈/],
    ['부자가 되는 기운이 집 안에 가득하겠어요.', /돈/],
    ['현관에 부적을 붙이면 집이 편안해지겠어요.', /미신/],
    ['올해는 꼭 이사해야 집 운이 열리겠어요.', /이사/],
    ['이삼 년 안에 집 운이 활짝 피어나겠어요.', /숫자/],
    ['두 해 뒤에는 집 운이 활짝 피어나겠어요.', /숫자/],
    ['버팀목 대출이 길을 열어 주니 편안해지겠어요.', /정책 이름/],
    ['올해는 지원 대상이에요. 마음이 편안해지겠어요.', /단정/],
    ['정부가 집 운을 열어 주니 마음이 편안해지겠어요.', /기관/],
  ]
  for (const [text, why] of bad) {
    const problem = tojeongTextProblem({ fortune: text, advice })
    assert.ok(problem, `막혀야 함: ${text}`)
    assert.match(problem!, why, `${text} → ${problem}`)
  }
  // 좋은 운세 말 · 평범한 문장은 막지 않는다(떠오르는 해 · 명당 · 기운 · 귀인 · 복)
  for (const text of ['떠오르는 해처럼 새 기운이 집 안 가득 들겠어요.', '이 해에는 한 해 내내 집이 따뜻하고 이달부터 웃음이 늘겠어요.', '명당의 기운이 집을 감싸 웃음이 늘겠어요.', '문을 여니 복이 들고 이웃과 정이 깊어지겠어요.']) {
    assert.equal(tojeongTextProblem({ fortune: text, advice }), null, text)
  }
  // 새해 덕담에도 정책 이름 · 기관 · 숫자 · 단정 · 평가를 막는다(TOJEONG_RULES 그대로)
  for (const [text, why] of [
    ['주거급여로 집세 걱정을 덜어 내는 한 해가 되길 바라요.', /정책 이름/],
    ['국토부가 마련한 길로 보금자리가 생기길 바라요.', /기관/],
    ['새해에는 3월에 좋은 소식이 들어오길 바라요.', /숫자/],
    ['새해에는 지원 대상이에요. 웃음 가득하길 바라요.', /단정/],
    ['가장 좋은 지원과 함께 웃음 가득한 해가 되길 바라요.', /평가/],
  ] as [string, RegExp][]) assert.match(tojeongTextProblem({ fortune, advice: text }) ?? '', why, text)
  // 길이
  assert.throws(() => parseTojeongText({ fortune: '가'.repeat(TOJEONG_MAX.fortune + 1), advice }), /fortune/)
})

test('AI 지시문 — 답 · 괘 · 길한 것이 들어가고, 정책 이름 · 정책 목록 · 마이홈포털은 넣지 않는다', () => {
  for (const c of allTojeongCombos().filter((_, i) => i % 97 === 0)) {
    const prompt = buildTojeongPrompt(c)
    assert.ok(prompt.includes(ZODIACS[c.zodiac].label))
    assert.ok(prompt.includes(verseOf(c).hanja))
    assert.ok(prompt.includes(SITES[c.site].label))
    for (const p of HOUSING_POLICIES) {
      assert.ok(!prompt.includes(p.name), `${p.name} 이 지시문에 있다`)
      assert.ok(!prompt.includes(p.oneLine), `${p.oneLine} 이 지시문에 있다`)
    }
    assert.doesNotMatch(prompt, /마이홈|알아보세요|확인해 보세요|처방/)
    assert.match(prompt, /새해 덕담/)
    assert.match(prompt, /JSON/)
  }
})

test('합성 장면 — 명당마다 다르고, HOME FIT!(실내) 장면과 다르며, 글자 · 소품 금지', () => {
  const prompts = Object.keys(SITES).map((site) => buildTojeongScenePrompt({ household: 'single', site } as TojeongAnswers))
  assert.equal(new Set(prompts).size, prompts.length)
  for (const p of prompts) {
    assert.match(p, /IDENTITY LOCK/)
    assert.match(p, /No text/)
    assert.match(p, /no talismans/)
    assert.match(p, /in Korea/)
  }
  assert.match(prompts[0], /mountain ridge rises right behind/)
  // 12-07 사용자 지시 — 명당 둘레가 잘 보이는 넓은 풍경(사람은 화면 높이 절반쯤), 사통팔달도 도시 길가가 아니라 사방으로 트인 길이 내려다보이게
  for (const p of prompts) { assert.match(p, /wide establishing shot/); assert.match(p, /40–50% of the picture height/) }
  assert.doesNotMatch(prompts[2], /bus stop|boulevard|crosswalk/)
  assert.match(prompts[2], /spread out in every direction/)
  assert.match(prompts[0], /stream flows in front/)
  assert.notEqual(prompts[0], buildHomeScenePrompt({ age: 'youth', household: 'single', concern: 'cost', style: 'quiet' }))
  assert.match(buildTojeongScenePrompt(a(), 3), /all 3 real people/)
})

test('등록 — 프로그램 · 운영 모드 · 이용권 · 워터마크 · 동의 문구 · 그림 파일', () => {
  const program = findProgram('housing-tojeong')!
  assert.ok(program)
  assert.equal(program.kind, 'tojeong')
  assert.equal(program.name, '주거복지 AI 토정비결')
  assert.ok(program.event && program.quiet)
  assert.equal(PROGRAMS.filter((p) => p.kind === 'tojeong').length, 1)
  assert.ok(BOOTH_MODES.some((m) => m.id === 'housing-tojeong' && m.program === 'housing-tojeong'))
  assert.equal(passRequiredFor('housing-tojeong', {}), false)
  assert.ok(NO_WATERMARK_MODES.has('housing-tojeong'))
  // 받는 곳은 HOME FIT! 과 같은 모델 — 같은 문구
  assert.equal(program.consent?.find(([k]) => k === '받는 곳')?.[1], POLICY_CONSENT.find(([k]) => k === '받는 곳')?.[1])
  assert.match(consentLine(program.consent) ?? '', /Seedream/)
  // 그림 파일
  for (const c of TOJEONG_QUESTIONS.flatMap((q) => q.choices)) if (c.image) assert.ok(existsSync(join(ROOT, 'public', c.image)), c.image)
  assert.ok(existsSync(join(ROOT, 'public', program.intro)), program.intro)
  // A안 「옛 책 토정비결」 — 부스는 목판본 하나만(12-07: 디자인 고르기 · 합성 표기 · 「재미로 보는 풀이」 한 줄 · 촬영 화면 동의 한 줄 없음)
  assert.deepEqual(program.designs, ['목판본', '산가지 괘'])
  const flow = code('src/app/booth/programs/TojeongFlow.tsx')
  assert.doesNotMatch(flow, /pg-designs|renderTojeongPrint\(program, 1|<Creative/)
  assert.equal(program.creative, undefined)
  const print = code('src/app/booth/programs/tojeong-print.ts')
  assert.doesNotMatch(print, /AI가 만든 합성 사진|재미로 보는 풀이/)
  assert.doesNotMatch(code('src/app/booth/programs/PhotoFlow.tsx'), /pg-consent-line|consentLine\(/)
  assert.ok(existsSync(join(ROOT, 'public/fonts/housing/chiron-sung-hk-tojeong.woff2')))
  // 화면이 이 프로그램을 연다
  const app = readFileSync(join(ROOT, 'src/app/booth/programs/ProgramApp.tsx'), 'utf8')
  assert.match(app, /program\.kind === 'tojeong' \? <TojeongFlow/)
})
