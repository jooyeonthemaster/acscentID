// SBS 로봇 쇼 결과 한 장 — 어떤 얼굴 · 손이 와도 일곱 줄 + 종합 + 바람이 나오고, 모든 열쇠에 녹음 원고가 있는가, 읽는 시간이 2분 안팎인가
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLOW_LINES, spokenOf } from '../lines'
import { allShowLines, MENT_ROUNDS, MENTS } from '../ments'
import { FACE_LOOK, LATER_YEAR_OF, PALM_LOOK } from '../lines'
import { type FaceHair, laterShow, faceShow, idolShow, palmShow, rowKeys, type ShowResult, type Told } from '../reading'
import { CLOSINGS, TELLINGS } from '../readings-more'
import { THEME_OF, THEMED } from '../themes'
import { sayKey } from '@/app/booth/programs/robot-say'
import NARRATION from '@/app/booth/programs/robot-narration.json'
import { FACE_NORMS } from '@/lib/booth/programs/face-norms'
import { PALM_NORMS } from '@/lib/booth/programs/palm-reading'
import type { Measures } from '@/lib/booth/programs/face-measure'
import type { PalmValues } from '@/lib/booth/programs/palm-measure'

// 관상 부위 문장은 원래 로봇판 결과 책 녹음(r-<열쇠>)
const LINES: Record<string, string> = { ...(NARRATION as Record<string, string>), ...allShowLines() }
const SHOW = allShowLines()
/** 녹음 빠르기 어림(Gemini TTS Puck 시험: 한글 4.5~4.7자/초) + 문장 사이 쉼 */
const CPS = 5.1 // 원래 로봇판 목소리(ElevenLabs v3) · 0.88배로 다듬은 뒤 잰 값(2026-12-12)
const hangul = (s: string) => (spokenOf(s).match(/[가-힣0-9]/g) ?? []).length
const HAIRS: FaceHair[] = ['bangs', 'seen', 'none']
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
/** 유형마다 아무 벌이나(기기마다 다른 자리에서 시작한다) */
const anyTold: Told = () => Math.floor(rnd() * 840)
const randomFace = (): Measures => Object.fromEntries(Object.entries(FACE_NORMS).map(([k, [lo, mid, hi]]) => [k, mid + (rnd() * 2 - 1) * (hi - lo) * 1.4]))
// 기준값 표에 없는 값 — 선이 진하게 이어진 몫(0~1, 운명선이 진하면 주인공이 될 수 있다)과 감정선 끝 자리 등(palm-scan.ts 가 재는 범위, 검토 2회차 gen.ts 와 같다).
// 감정선 끝이 없으면 늘 「검지 · 중지 사이」라 「중지 아래서 맺는 감정선」 종합을 시험하지 못한다(검토 S2-02)
const PALM_EXTRA: Record<string, [number, number]> = { indexMiddle: [0.85, 0.98], thumbLen: [0.55, 0.8], lifeReach: [0.4, 1], headCurve: [0, 0.2], heartEnd: [-1.1, 0.6], heartLen: [0.6, 1.1], joined: [0, 0.25], lifeClear: [0, 1], headClear: [0, 1], heartClear: [0, 1], fateClear: [0, 1] }
const randomPalm = (): PalmValues => ({
  ...Object.fromEntries(Object.entries(PALM_NORMS).map(([k, n]) => [k, n![1] + (rnd() * 2 - 1) * (n![2] - n![0]) * 1.4])),
  ...Object.fromEntries(Object.entries(PALM_EXTRA).filter(([k]) => !(k in PALM_NORMS)).map(([k, [lo, hi]]) => [k, lo + rnd() * (hi - lo)])),
})
const script = (r: ShowResult, kind: string) => [`${kind}-intro`, ...(r.first ? [r.first.key] : []), ...r.rows.flatMap(rowKeys), ...[r.sum, r.wish, r.fix].flatMap((x) => (x ? [x.key] : []))]
// 쉼 — 줄 사이 0.9초, 관상 · 손금 한 줄 안의 문장 사이 0.35초(RobotShowApp ResultSheet, 검토 S2-15)
const readSecs = (r: ShowResult, kind: string) => {
  const keys = script(r, kind), inner = r.rows.reduce((n, x) => n + rowKeys(x).length - 1, 0)
  return keys.reduce((s, k) => s + hangul(LINES[k]), 0) / CPS + (keys.length - 1 - inner) * 0.7 + inner * 0.3
}

function check(r: ShowResult) {
  // 시대여행은 10 · 20 · 30년 뒤 세 줄뿐, 관상은 여섯 줄(얼굴형 · 눈썹 · 눈 · 코 · 입 · 턱 — 턱을 못 재도 가운데 칸으로 채운다), 나머지는 일곱 줄
  assert.equal(r.rows.length, r.kind === 'face' ? 6 : r.kind === 'later' ? 3 : 7, r.kind)
  for (const x of r.rows) {
    if (x.say) {
      // 관상 · 손금 — 화면에 적힌 문장마다 원래 로봇판 녹음이 있다(없으면 그 문장을 건너뛰어 읽는 말과 화면이 어긋난다)
      for (const k of x.say) assert.ok(LINES[k], `${x.part} 녹음 없음: ${x.text}`)
      assert.ok(x.minus && LINES[x.minus.key], `${x.part} 아쉬운 점 녹음 없음`)
    } else assert.equal(SHOW[x.key], x.text, x.key)
  }
  if (r.kind === 'later') { assert.deepEqual(r.rows.map((x) => x.name), ['10년 뒤', '20년 뒤', '30년 뒤']); assert.ok(!r.first && !r.sum && !r.wish && !r.title); return }
  assert.equal(SHOW[r.sum!.key], r.sum!.text, r.sum!.key)
  assert.equal(SHOW[r.wish!.key], r.wish!.text, r.wish!.key)
  // 보완법은 관상만(2026-12-13 발주처)
  if (r.kind === 'face') assert.equal(SHOW[r.fix!.key], r.fix!.text, r.fix!.key)
  else assert.ok(!r.fix)
  // 첫인상 줄은 아이돌만(관상 · 손금은 원래 풀이라 첫 줄이 손 · 얼굴 모양)
  if (r.first) assert.equal(SHOW[r.first.key], r.first.text, r.first.key)
  else assert.ok(r.kind === 'face' || r.kind === 'palm', r.kind)
}

test('어떤 얼굴 · 손이든 일곱 줄 + 종합 + 바람, 모든 열쇠에 원고', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 20000; i++) {
    for (const r of [faceShow(randomFace(), i % 50 ? [] : ['smile'], HAIRS[i % 3], anyTold), idolShow(randomFace(), i), laterShow(randomFace(), i), palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7, anyTold)]) {
      check(r); r.rows.forEach((x) => { seen.add(x.key); rowKeys(x).forEach((k) => seen.add(k)) }); if (r.sum) seen.add(r.sum.key); if (r.wish) seen.add(r.wish.key); if (r.fix) seen.add(r.fix.key); if (r.first) seen.add(r.first.key)
    }
  }
  check(faceShow({})); check(idolShow({})); check(laterShow({})); check(palmShow({ values: {}, hand: null, count: 0 }, false))
  // 결과 원고가 하나도 안 쓰이고 남지 않는다(흐름 말 빼고)
  const unused = Object.keys(SHOW).filter((k) => !(k in FLOW_LINES) && !seen.has(k))
  assert.deepEqual(unused, [])
})

// 12/13: 관상 · 손금 줄 = 생김새 + 그래서 + 아쉬운 점, 들어가는 말은 짧게, 맺는 말은 읽지 않는다 — 실제 녹음으로 관상 약 106초 · 손금 약 112초(2분 안쪽)
// 12/13 저녁(발주처 피드백): 관상에 보완법 한 문장, 손금 첫 문장이 조금 길어짐 — 실제 녹음으로 관상 가운데 115초 · 손금 117초(가장 긴 조합 122 · 126초). 어림은 실제보다 3초쯤 길다
test('결과를 읽는 데 2분 안팎(80~135초 — 글자 수 어림)', () => {
  for (let i = 0; i < 3000; i++) {
    for (const [kind, r] of [['face', faceShow(randomFace(), [], HAIRS[i % 3], anyTold)], ['idol', idolShow(randomFace(), i)], ['later', laterShow(randomFace(), i)], ['palm', palmShow({ values: randomPalm(), hand: null, count: 21 }, true, anyTold)]] as const) {
      const s = readSecs(r, kind)
      // 시대여행은 해마다 한 줄뿐이라 짧다
      assert.ok(kind === 'later' ? s > 25 && s < 55 : s > 80 && s < 135, `${kind} ${s.toFixed(0)}초`)
    }
  }
})

test('아이돌은 AI 사진 선택지를 주고, 시대여행은 줄마다 보여 줄 해가 정해져 있다', () => {
  const idol = idolShow(randomFace())
  assert.ok(['ending-fairy', 'album-jacket', 'stage-fancam', 'mv-still'].includes(idol.choices!.concept))
  for (const r of laterShow(randomFace()).rows) assert.ok(LATER_YEAR_OF[r.part] != null, r.part)
})

// 검토 S2-02 · S2-12 — 종합이 바로 위 줄 풀이와 반대로 말하지 않는다
test('손금 종합은 주인공 줄의 유형과 맞는다', () => {
  for (let i = 0; i < 3000; i++) {
    const p = palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7)
    // 「차분한 감정선」 줄 + 「마음을 쓰고 사람을 아끼는 힘」 종합, 「아끼는 생명선」 줄 + 「지치지 않고 밀고 나가는」 종합이 함께 나오지 않는다
    const tags = p.rows.map((x) => x.tag).join(' ')
    if (/^palm-sum-heart(-\d+)?$/.test(p.sum!.key)) assert.ok(!tags.includes('중지 아래서 맺는'), tags)
    if (/^palm-sum-life(-\d+)?$/.test(p.sum!.key)) assert.ok(!tags.includes('엄지 곁을 도는'), tags)
  }
})

test('관상 생김새 첫 문장은 모두 이 쇼의 말(FACE_LOOK)로 — 원래 풀이 글이 바뀌어 짝이 안 맞으면 걸린다', () => {
  // 웃어서 입 모양을 못 잰 줄(「웃는 얼굴이라 입 모양 대신 웃음을 봤어요」)만 원래 문장 그대로
  const looks = new Set([...Object.values(FACE_LOOK), '웃는 얼굴이라 입 모양 대신 웃음을 봤어요.'])
  for (let i = 0; i < 4000; i++) for (const x of faceShow(randomFace()).rows) assert.ok(looks.has(x.sayText![0]), `${x.part}: ${x.sayText![0]}`)
  for (const x of faceShow({}).rows) assert.ok(looks.has(x.sayText![0]), x.part)
})

test('관상 보완법은 그 얼굴의 풀이와 맞는다', () => {
  // 보완법이 짚은 생김새가 바로 위 풀이 줄에도 그렇게 나와 있다
  const row: Record<string, [string, string]> = { 'face-fix-brow-short': ['brow', '짧고 빼어난'], 'face-fix-nose-small': ['nose', '사슴의 코'], 'face-fix-mouth-small': ['mouth', '작고 단정한'], 'face-fix-mouth-down': ['mouth', '곧게 다문'], 'face-fix-chin-slim': ['chin', '갸름한'] }
  const count: Record<string, number> = {}
  for (let i = 0; i < 4000; i++) {
    const hair = HAIRS[i % 3], r = faceShow(randomFace(), [], hair), key = r.fix!.key
    count[key] = (count[key] ?? 0) + 1
    if (key === 'face-fix-forehead') assert.equal(hair, 'bangs')
    if (key === 'face-fix-yintang') assert.notEqual(hair, 'none')
    // 종합에서 칭찬한 부위를 바로 뒤에서 깎지 않는다(검토 S4-01)
    if (row[key]) assert.notEqual(r.sum!.key, `face-sum-${row[key][0]}`)
    if (row[key]) assert.ok(r.rows.find((x) => x.part === row[key][0])!.tag.includes(row[key][1]), key)
  }
  if (process.env.SHOW_FIX) console.log(count)
})

test('손금 생김새 첫 문장은 모두 이 쇼의 말(PALM_LOOK)로', () => {
  // 떨어져 시작하는 완만한 두뇌선은 원래 벌을 쓰지 않아 첫 벌부터 풀이 모음의 것
  const looks = new Set([...Object.values(PALM_LOOK), ...TELLINGS['head-gentle-apart'].map((t) => t.look)])
  for (let i = 0; i < 4000; i++) for (const x of palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7).rows) assert.ok(looks.has(x.sayText![0]), `${x.part}: ${x.sayText![0]}`)
})

// 2026-12-13 발주처 — 「적어도 세 번까지는 멘트 중복이 안 나오게」 → 사용자 「경우의 수를 확 늘려버려, 애초에 겹칠 일이 잘 없게」: 열 번.
// 글뿐 아니라 첫인상 · 종합의 말머리(첫 두 어절)도(검토 S4-02)
test('아이돌 · 시대여행은 이어지는 열 번 안에 같은 멘트 · 같은 말머리가 없다(같은 얼굴이든 다른 얼굴이든)', () => {
  const head = (t: string) => t.split(/\s+/).slice(0, 2).join(' ')
  for (const show of [idolShow, laterShow]) {
    const last: string[][] = [], same = randomFace()
    for (let i = 0; i < 6000; i++) {
      const r = show(i % 40 < 20 ? same : randomFace(), i)
      const now = [...r.rows, ...[r.first, r.sum, r.wish].flatMap((x) => (x ? [x] : []))].map((x) => x.text)
      for (const x of [r.first, r.sum]) if (x) now.push(head(x.text))
      for (const before of last) for (const t of now) assert.ok(!before.includes(t), t)
      last.push(now); if (last.length > MENT_ROUNDS - 1) last.shift()
      // 시대여행 한 판에 「~ 사람이 되는데」는 한 번까지(검토 S4-05)
      if (r.kind === 'later') assert.ok(r.rows.filter((x) => x.text.includes('사람이 되는데')).length <= 1, r.rows.map((x) => x.text).join(' / '))
    }
  }
})

test('멘트 모음 — 자리마다 열 벌(주제가 둘이면 다섯 벌씩), 같은 글 없음, 작은따옴표 · 빈칸 실수 없음', () => {
  const texts = new Set<string>()
  for (const [key, list] of Object.entries(MENTS)) {
    assert.equal(list.length, /-(pos|first|sum|wish)-/.test(key) ? MENT_ROUNDS : MENT_ROUNDS / 2, key)
    for (const m of list) {
      assert.ok(!texts.has(m.text), m.text); texts.add(m.text)
      assert.ok(!/undefined|['‘’]| {2}/.test(m.text), m.text)
      if (!/-(first|sum|wish)-/.test(key)) assert.ok(m.tag, m.key)
      if (key.startsWith('idol-sum')) assert.ok(m.name && m.text.includes(m.name), m.text)
    }
  }
  // 나이 · 성별을 단정하는 말은 쓰지 않는다(2026-12-13 사용자: 「56살이 왜 어르신이야」)
  for (const t of texts) assert.ok(!/어르신|손주|할머니|할아버지|아줌마|아저씨|아주머니|형님|언니|오빠|맏형|미남|미녀/.test(t), t)
})

// 2026-12-14 사용자: 「관상과 손금, 여러 명이 했을 때 중복으로 나오는 게 있다 — 다양성을 대폭 늘려줘」
/** 한 기기에서 손님이 이어서 오는 것처럼 — 결과를 보여 줄 때마다 쓴 유형을 센다(RobotShowApp markTold) */
function device() {
  const n: Record<string, number> = {}, recent: Record<string, number[]> = {}
  const told: Told = Object.assign((id: string) => (n[id] ??= Math.floor(rnd() * 840)), { recent: (id: string) => recent[id] ?? [] })
  return { told, mark: (r: ShowResult) => { r.told!.forEach((id) => { n[id] = told(id) + 1 }); for (const [id, at] of Object.entries(r.toldAt ?? {})) recent[id] = [...(recent[id] ?? []), at].slice(-9) } }
}
const textsOf = (r: ShowResult) => [...r.rows.flatMap((x) => [...x.sayText!, x.minus!.text]), ...[r.sum, r.wish, r.fix].flatMap((x) => (x ? [x.text] : []))]

test('관상 · 손금 — 똑같은 얼굴 · 손이 이어서 와도 네 번까지는 겹치는 문장이 없고, 유형은 같다', () => {
  for (let t = 0; t < 400; t++) {
    const face = randomFace(), hand = randomPalm(), d = device()
    for (const show of [() => faceShow(face, [], 'seen', d.told), () => palmShow({ values: hand, hand: null, count: 21 }, true, d.told)]) {
      const seen = new Set<string>(), tags = new Set<string>()
      // 가장 적은 유형도 다섯 벌 — 한 바퀴 돌 때 생김새가 한 칸 일찍 와서 네 번까지가 반드시
      for (let i = 0; i < 4; i++) { const r = show(); for (const x of textsOf(r)) { assert.ok(!seen.has(x), x); seen.add(x) } tags.add(r.rows.map((x) => x.tag).join()); d.mark(r) }
      assert.equal(tags.size, 1)
    }
  }
})

test('관상 · 손금 — 서로 다른 손님 열 명이 이어서 와도 열째 손님 문장의 5% 아래만 앞사람과 같다(예전 82 · 93%)', () => {
  for (const [name, show] of [['관상', (d: Told) => faceShow(randomFace(), [], HAIRS[Math.floor(rnd() * 3)], d)], ['손금', (d: Told) => palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7, d)]] as const) {
    let same = 0, all = 0
    for (let t = 0; t < 800; t++) {
      const d = device(), seen = new Set<string>()
      for (let i = 0; i < 10; i++) { const r = show(d.told), now = textsOf(r); if (i === 9) { all += now.length; same += now.filter((x) => seen.has(x)).length } now.forEach((x) => seen.add(x)); d.mark(r) }
    }
    if (process.env.SHOW_FIX) console.log(name, (same / all * 100).toFixed(1) + '%')
    assert.ok(same / all < 0.05, `${name} ${(same / all * 100).toFixed(1)}%`)
  }
})

test('풀이 모음 — 꼴이 맞고, 같은 문장 · 작은따옴표 · 나이와 성별을 단정하는 말 · 겁주는 말이 없다', () => {
  const texts = new Set<string>()
  const add = (t: string) => {
    assert.ok(t && !texts.has(t), t); texts.add(t)
    assert.ok(/(요|죠)\.$/.test(t) && !/undefined|['‘’"]| {2}|\|/.test(t), t)
    assert.ok(!/어르신|손주|할머니|할아버지|아줌마|아저씨|아주머니|형님|언니|오빠|맏형|미남|미녀|남편|(?<![가-힣])아내|젊|늙|수명|이혼|사고(가|를|로) |질병|병에|죽(고|는|을|었|어)/.test(t), t)
  }
  for (const [id, list] of Object.entries(TELLINGS)) for (const t of list) {
    assert.ok(t.look && t.so && t.minus, id)
    assert.ok(/^(그래서|대신) /.test(t.so) && !/^(그래서|대신|다만) /.test(t.minus), t.so)
    // 한 문장씩이어야 화면 줄 · 녹음이 하나씩 맞는다
    for (const x of [t.look, t.so, t.minus]) { assert.equal(x.split(/(?<=[.?!])\s+/).length, 1, x); add(x) }
  }
  for (const list of Object.values(CLOSINGS)) list.forEach(add)
})

// 2026-12-15 SBS 작가: 「관상에서 약간 서로 비슷한 말이 있더라구요」 — 글자는 달라도 같은 뜻(속마음을 말 못 해요 · 믿음을 얻어요 …)이 한 장에 두세 번(예전 관상 86% · 손금 96% 결과)
test('관상 · 손금 — 한 장 안에서 「그래서」와 아쉬운 점의 뜻 갈래가 겹치지 않고, 모든 풀이 문장에 갈래가 있다', () => {
  const seen = new Set<string>()
  let clash = 0, all = 0
  for (let t = 0; t < 600; t++) {
    const d = device()
    for (let i = 0; i < 6; i++) {
      for (const r of [faceShow(randomFace(), [], HAIRS[i % 3], d.told), palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7, d.told)]) {
        const so = r.rows.map((x) => THEME_OF[x.say![1]]).filter(Boolean), mi = r.rows.map((x) => THEME_OF[x.minus!.key]).filter(Boolean)
        r.rows.forEach((x) => { seen.add(x.say![1]); seen.add(x.minus!.key) })
        all++; if (new Set(so).size < so.length || new Set(mi).size < mi.length) clash++
        d.mark(r)
      }
    }
  }
  assert.ok(clash / all < 0.01, `겹친 장 ${(clash / all * 100).toFixed(1)}%`)
  // 새 문장을 쓰고 갈래를 안 넣으면 걸린다
  const all2 = Object.entries(TELLINGS).flatMap(([, l]) => l.flatMap((x) => [x.so, x.minus]))
  for (const t of all2) assert.ok(THEMED.has(sayKey(t)), t)
  for (const k of seen) assert.ok(THEMED.has(k), k)
})

// 2026-12-15 사용자: 「여러 번 다른 사람으로 넣어서 중복되는 결과가 많이 나오는지 — 10명으로」 → 별명이 관상 25종 · 손금 12종뿐, 종합 첫마디가 주인공이 달라도 같은 차례,
// 흔한 유형은 최근 셋만 피해 같은 문장이 돌아왔다. 촬영은 출연자 서넛 — 다른 손님 넷이 이어 와도 별명 · 문장이 하나도 겹치지 않는다
test('관상 · 손금 — 서로 다른 손님 넷이 이어 와도 별명 · 문장이 하나도 겹치지 않고, 열 명이어도 겹친 문장이 1% 아래다', () => {
  const text = (r: ShowResult) => [r.title!, ...textsOf(r)]
  for (const make of [(d: Told) => faceShow(randomFace(), [], HAIRS[Math.floor(rnd() * 3)], d), (d: Told) => palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7, d)]) {
    let same = 0, all = 0
    for (let t = 0; t < 400; t++) {
      const d = device(), seen = new Set<string>()
      for (let i = 0; i < 10; i++) {
        const r = make(d.told)
        for (const x of text(r)) { if (i < 4) assert.ok(!seen.has(x), `${i + 1}번째 손님: ${x}`); all++; if (seen.has(x)) same++; seen.add(x) }
        d.mark(r)
      }
    }
    assert.ok(same / all < 0.01, `${(same / all * 100).toFixed(2)}%`)
  }
})
