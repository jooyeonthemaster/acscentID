// 운세 뽑기(studio-fortune · LUCKY!) — 막대 100개 · 등급 비율대로 뽑히는지 · 금지어 · 경품 · 설정 읽기 · AI 덕담 검사 · 막대 잡기 판정.
// npm run test:kiosk-fortune

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORTUNE_AREA_IDS, FORTUNE_BONUS_LINES, FORTUNE_CATCH, FORTUNE_CATCH_IDS, FORTUNE_GRADE_IDS, FORTUNE_LOCAL_BLESSINGS, FORTUNE_STICKS, FORTUNE_TOPIC_IDS, type FortuneGrade } from '../fortune-data'
import { CHARM_STAMP, needsCharm, CATCH_PEAK, CATCH_REACH, CATCH_SLOTS, DEFAULT_FORTUNE_SETTINGS, DEFAULT_WEIGHTS, bonusLine, catchBonus, catchPlan, judgeCatch, STICKS_BY_GRADE, WEIGHT_PRESETS, drawStick, effectiveWeights, gradeShares, isPrizeWin, localBlessing, prizeCode, prizeLeft, readFortuneSettings, rodNumbers, stickByNo } from '../fortune'
import { FORTUNE_LINE_MAX, buildFortuneLinePrompt, fortuneTextProblem, parseFortuneLine, readFortuneLineRequest } from '../fortune-ai'
import { EXPANSION_IDS, EXPANSION_META } from '../types'
import { PHOTO_PLANS } from '../photo'
import { NO_PHOTO_IDS } from '../housing'

/** 시험용 고정 난수(같은 결과가 나오게) */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

test('번호 막대 1~100 이 빠짐없이 한 번씩, 모든 칸이 차 있다', () => {
  assert.equal(FORTUNE_STICKS.length, 100)
  assert.deepEqual(FORTUNE_STICKS.map((s) => s.no), Array.from({ length: 100 }, (_, i) => i + 1))
  for (const s of FORTUNE_STICKS) {
    assert.ok(FORTUNE_GRADE_IDS.includes(s.grade), `${s.no} 등급`)
    assert.ok(s.summary.length >= 12 && s.summary.length <= 48, `${s.no} 총평 길이 ${s.summary.length}`)
    for (const a of FORTUNE_AREA_IDS) assert.ok(s.lines[a] && s.lines[a].length <= 34, `${s.no} ${a} 길이 ${s.lines[a]?.length}`)
    assert.ok(s.lucky.color && s.lucky.item, `${s.no} 행운`)
    assert.ok(Number.isInteger(s.lucky.number) && s.lucky.number >= 1 && s.lucky.number <= 99, `${s.no} 행운 숫자`)
  }
  // 총평은 번호마다 다르다(같은 번호는 늘 같은 운세, 다른 번호는 다른 운세)
  assert.equal(new Set(FORTUNE_STICKS.map((s) => s.summary)).size, 100)
  // 모든 등급에 막대가 있다(비율을 어떻게 바꿔도 그 등급을 뽑을 수 있게)
  for (const g of FORTUNE_GRADE_IDS) assert.ok(STICKS_BY_GRADE[g].length >= 5, g)
})

test('같은 번호는 늘 같은 운세 — 번호로 찾은 막대와 뽑힌 막대가 같은 내용', () => {
  const rnd = seeded(7)
  for (let i = 0; i < 200; i++) {
    const s = drawStick(DEFAULT_FORTUNE_SETTINGS, rnd)
    assert.deepEqual(stickByNo(s.no), s)
  }
})

test('문장 금지어 — 총평 · 항목 · 행운 · 미리 쓴 덕담 모두 숫자 · 돈 약속 · 겁주기 · 건강 단정 · 성격 판정이 없다', () => {
  const texts: [string, string][] = []
  for (const s of FORTUNE_STICKS) {
    texts.push([`${s.no} 총평`, s.summary])
    for (const a of FORTUNE_AREA_IDS) texts.push([`${s.no} ${a}`, s.lines[a]])
    texts.push([`${s.no} 행운`, `${s.lucky.color} ${s.lucky.item}`])
  }
  for (const t of FORTUNE_TOPIC_IDS) for (const line of FORTUNE_LOCAL_BLESSINGS[t]) {
    texts.push([`덕담 ${t}`, line])
    assert.ok(line.length <= FORTUNE_LINE_MAX, `덕담 길이 ${line}`)
    assert.match(line, /(길 바라요|기를 빌어요)\.$/)
  }
  for (const [where, text] of texts) assert.equal(fortuneTextProblem(text), null, `${where}: ${text}`)
  // 「흉」 「재물」은 등급 · 항목 이름으로만 — 문장에는 없다(흉내 같은 낱말도 피한다)
  for (const [where, text] of texts) assert.doesNotMatch(text, /흉|재물/, where)
})

test('금지어 검사가 실제로 막는다', () => {
  for (const bad of ['올해는 큰돈이 들어올 거예요', '흉한 일이 생길 수 있어요', '병원에 가 보세요', '두 해 뒤에 이루어져요', '건강해질 거예요', '로또에 당첨되길 바라요', '조심하지 않으면 큰일 나요', '타고난 성격이 좋아요', '7월에 좋은 일이 있어요'])
    assert.ok(fortuneTextProblem(bad), bad)
})

test('등급 비율 — 기본 설정대로 뽑힌다(20만 번, 오차 1%p 안)', () => {
  const rnd = seeded(20261209)
  const N = 200_000
  const count = Object.fromEntries(FORTUNE_GRADE_IDS.map((g) => [g, 0])) as Record<FortuneGrade, number>
  for (let i = 0; i < N; i++) count[drawStick(DEFAULT_FORTUNE_SETTINGS, rnd).grade]++
  const share = gradeShares(DEFAULT_FORTUNE_SETTINGS)
  for (const g of FORTUNE_GRADE_IDS) assert.ok(Math.abs(count[g] / N - share[g]) < 0.01, `${g} ${count[g] / N} vs ${share[g]}`)
  // 좋은 운 위주, 흉은 아주 드물게
  assert.ok(share.hyung <= 0.03 && share.daegil + share.gil + share.junggil >= 0.65)
})

test('등급 비율 — 바꾼 비율 · 바로 고르기 · 흉 끄기가 그대로 반영된다', () => {
  const N = 100_000
  for (const weights of [...WEIGHT_PRESETS.map((p) => p.weights), { daegil: 100, gil: 0, junggil: 0, sogil: 0, malgil: 0, hyung: 0 }, { daegil: 1, gil: 1, junggil: 1, sogil: 1, malgil: 1, hyung: 5 }]) {
    for (const hyung of [true, false]) {
      const s = { weights, hyung }
      const rnd = seeded(11)
      const count = Object.fromEntries(FORTUNE_GRADE_IDS.map((g) => [g, 0])) as Record<FortuneGrade, number>
      for (let i = 0; i < N; i++) count[drawStick(s, rnd).grade]++
      const share = gradeShares(s)
      if (!hyung) assert.equal(count.hyung, 0, '흉을 끄면 흉은 한 번도 안 나온다')
      for (const g of FORTUNE_GRADE_IDS) {
        if (share[g] === 0) assert.equal(count[g], 0, `${g} 비율 0`)
        else assert.ok(Math.abs(count[g] / N - share[g]) < 0.012, `${JSON.stringify(weights)} ${g} ${count[g] / N} vs ${share[g]}`)
      }
    }
  }
  // 비율이 모두 0 이면 기본 비율로(뽑기가 멈추지 않게)
  const zero = Object.fromEntries(FORTUNE_GRADE_IDS.map((g) => [g, 0])) as Record<FortuneGrade, number>
  assert.deepEqual(effectiveWeights({ weights: zero, hyung: true }), DEFAULT_WEIGHTS)
  assert.equal(effectiveWeights({ weights: zero, hyung: false }).hyung, 0)
})

test('경품 — 켠 등급만, 수량이 다 떨어지면 더는 당첨이 없다', () => {
  const off = { on: false, grades: ['daegil' as const], stock: 3, given: 0 }
  assert.equal(isPrizeWin(off, 'daegil'), false)
  const on = { ...off, on: true }
  assert.equal(isPrizeWin(on, 'daegil'), true)
  assert.equal(isPrizeWin(on, 'gil'), false)
  assert.equal(prizeLeft(on), 3)
  assert.equal(isPrizeWin({ ...on, given: 3 }, 'daegil'), false)
  assert.equal(isPrizeWin({ ...on, stock: null, given: 999 }, 'daegil'), true, '수량을 안 넣으면 끝없이')
  assert.equal(isPrizeWin({ ...on, grades: ['daegil', 'gil'] }, 'gil'), true)
  // 수량만큼만 나간다 — 뽑기 1만 번
  let prize = { on: true, grades: ['daegil' as const, 'gil' as const] as FortuneGrade[], stock: 25, given: 0 }
  const rnd = seeded(3)
  let wins = 0
  for (let i = 0; i < 10_000; i++) { const s = drawStick(DEFAULT_FORTUNE_SETTINGS, rnd); if (isPrizeWin(prize, s.grade)) { wins++; prize = { ...prize, given: prize.given + 1 } } }
  assert.equal(wins, 25)
  assert.match(prizeCode(37, seeded(1)), /^L037-[A-HJ-NP-Z2-9]{4}$/)
})

test('설정 읽기 — 모르는 값 · 빠진 값은 기본값, 범위를 자른다', () => {
  assert.deepEqual(readFortuneSettings(null), DEFAULT_FORTUNE_SETTINGS)
  const s = readFortuneSettings({ skin: 'sangtong', weights: { daegil: 500, hyung: -3, gil: 'x' }, hyung: false, wave: true, prize: { on: true, grades: ['gil', 'nope'], stock: '12', given: 4 } })
  assert.equal(s.skin, 'sangtong')
  assert.equal(s.weights.daegil, 100)
  assert.equal(s.weights.hyung, 0)
  assert.equal(s.weights.gil, DEFAULT_WEIGHTS.gil)
  assert.equal(s.hyung, false)
  assert.equal(s.wave, true)
  assert.equal(s.game, true, '막대 잡기는 기본으로 켜짐')
  assert.equal(readFortuneSettings({ game: false }).game, false)
  assert.equal(s.charm, true, '흉 액막이는 기본으로 켜짐')
  assert.equal(readFortuneSettings({ charm: false }).charm, false)
  assert.deepEqual(s.prize, { on: true, grades: ['gil'], stock: 12, given: 4 })
  assert.equal(readFortuneSettings({ skin: 'neon' }).skin, 'retro')
})

test('AI 덕담 — 요청은 번호 · 주제만, 응답은 길이 · 금지어 검사, 미리 쓴 덕담은 번호마다 고정', () => {
  assert.equal(readFortuneLineRequest({ no: 0, topic: 'love' }), null)
  assert.equal(readFortuneLineRequest({ no: 37, topic: '아무거나' }), null)
  const req = readFortuneLineRequest({ no: 37, topic: 'money' })!
  assert.equal(req.stick.no, 37)
  const prompt = buildFortuneLinePrompt(req)
  assert.match(prompt, /37번/)
  assert.match(prompt, /돈/)
  assert.match(prompt, /숫자를 쓰지 않는다/)
  assert.equal(parseFortuneLine({ line: '꼭 필요한 곳에 알맞게 쓰는 여유로운 한 해가 되길 바라요.' }), '꼭 필요한 곳에 알맞게 쓰는 여유로운 한 해가 되길 바라요.')
  assert.throws(() => parseFortuneLine({ line: '올해는 큰돈이 들어와 부자가 되길 바라요.' }), /돈/)
  assert.throws(() => parseFortuneLine({ line: '짧아요' }), /자여야/)
  assert.throws(() => parseFortuneLine({ line: '大吉한 한 해가 되시길 바라요 늘 행복하세요.' }), /한자/)
  const hyung = FORTUNE_STICKS.find((s) => s.grade === 'hyung')!
  assert.match(buildFortuneLinePrompt({ stick: hyung, topic: 'any' }), /겁주지 말고/)
  assert.equal(localBlessing({ no: 37 }, 'love'), localBlessing({ no: 37 }, 'love'))
})

test('산가지 괘 수 — 토정비결 칸 범위(1~8 · 1~6 · 1~3) 안', () => {
  for (const s of FORTUNE_STICKS) {
    const [a, b, c] = rodNumbers(s.no)
    assert.ok(a >= 1 && a <= 8 && b >= 1 && b <= 6 && c >= 1 && c <= 3)
  }
})

test('등록 — 체험 목록 · 사진 없이 하는 체험 · 운영 모드 이름', () => {
  assert.ok((EXPANSION_IDS as readonly string[]).includes('fortune'))
  assert.equal(EXPANSION_META.fortune.tag, 'LUCKY!')
  assert.ok((NO_PHOTO_IDS as readonly string[]).includes('fortune'))
  assert.equal(PHOTO_PLANS.fortune.reads.length, 0)
})

test('막대 잡기 — 올라오는 차례: 첫 막대는 보통, 보통은 둘까지만 이어지고, 같은 자리는 잇달아 안 나오며, 갈수록 빨라진다', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const plan = catchPlan(seeded(seed))
    assert.equal(plan.length, 24)
    assert.equal(plan[0].golden, false)
    let plain = 0
    plan.forEach((r, i) => {
      assert.ok(Number.isInteger(r.slot) && r.slot >= 0 && r.slot < CATCH_SLOTS)
      if (i > 0) { assert.notEqual(r.slot, plan[i - 1].slot); assert.ok(r.up <= plan[i - 1].up) }
      assert.ok(r.up >= 460 && r.up <= 920)
      plain = r.golden ? 0 : plain + 1
      assert.ok(plain <= 3, '금빛 막대가 너무 오래 안 나오면 안 된다')
    })
    assert.ok(plan.slice(0, 4).some((r) => r.golden), '처음 네 막대 안에 금빛이 하나는 있다')
  }
})

test('막대 잡기 — 판정: 금빛을 다 올라온 때 PERFECT, 금빛 GREAT, 보통 GOOD, 닿지 않으면 헛손질', () => {
  const gold = { golden: true, up: 1000 }, plain = { golden: false, up: 1000 }
  assert.equal(judgeCatch(gold, 500), 'perfect')
  assert.equal(judgeCatch(gold, CATCH_PEAK[0] * 1000), 'perfect')
  assert.equal(judgeCatch(gold, CATCH_PEAK[1] * 1000), 'perfect')
  assert.equal(judgeCatch(gold, 200), 'great')
  assert.equal(judgeCatch(gold, 850), 'great')
  assert.equal(judgeCatch(plain, 500), 'good')
  for (const t of [-5, 0, CATCH_REACH[0] * 1000 - 1, CATCH_REACH[1] * 1000 + 1, 1000, 1400, Number.NaN]) {
    assert.equal(judgeCatch(gold, t), null, `${t}ms 는 헛손질`)
  }
  assert.deepEqual(FORTUNE_CATCH_IDS.map((c) => FORTUNE_CATCH[c].stars), [3, 2, 1])
})

test('막대 잡기 — 덤 행운은 금빛일 때만, 번호마다 고정, 금지어 없음', () => {
  assert.equal(catchBonus('perfect'), true)
  assert.equal(catchBonus('great'), true)
  assert.equal(catchBonus('good'), false)
  assert.equal(catchBonus(null), false)
  for (const line of FORTUNE_BONUS_LINES) {
    assert.equal(fortuneTextProblem(line), null, line)
    assert.match(line, /요\.$/)
  }
  assert.equal(bonusLine({ no: 37 }), bonusLine({ no: 37 }))
  assert.ok(new Set(FORTUNE_STICKS.map(bonusLine)).size === FORTUNE_BONUS_LINES.length, '모든 덤 행운이 어느 번호에선가 나온다')
})

test('흉 액막이 — 흉에만, 끄면 없음, 도장 문구에 금지어 없음', () => {
  for (const g of FORTUNE_GRADE_IDS) assert.equal(needsCharm({ charm: true }, g), g === 'hyung', g)
  assert.equal(needsCharm({ charm: false }, 'hyung'), false)
  assert.equal(fortuneTextProblem(CHARM_STAMP.line), null)
  assert.equal(fortuneTextProblem('먹구름을 걷어 냈어요 조심하면 지나가는 운 — 웃으며 지나가요'), null)
})
