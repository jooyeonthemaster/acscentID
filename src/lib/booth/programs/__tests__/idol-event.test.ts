import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import sharp from 'sharp'
import { findProgram } from '../catalog'
import { generateIdolEvent, idolEventPrompt } from '../idol-event'

// AI 는 부르지 않는다 — fetch 를 가로채 무엇을 어떤 모델에 맡겼는지만 본다
interface Call { url: string; model: string; prompt: string; photo: string; aspect: string }
let calls: Call[] = []
/** 나이를 묻는 모델의 답 — null 이면 오류 */
let ages: (string | null)[] = []
let picture = ''

globalThis.fetch = (async (url: string, init: { body: string }) => {
  const b = JSON.parse(init.body), parts = b.messages?.[0]?.content as { type: string; text?: string; image_url?: { url: string } }[] | undefined
  calls.push({
    url, model: b.model, aspect: b.aspect_ratio ?? b.image_config?.aspect_ratio ?? '',
    prompt: b.prompt ?? parts?.find((p) => p.type === 'text')?.text ?? '', photo: b.input_references?.[0]?.image_url.url ?? parts?.find((p) => p.type === 'image_url')?.image_url?.url ?? '',
  })
  if (b.response_format) { const age = ages.shift(); return age === undefined || age === null ? new Response('{}', { status: 500 }) : Response.json({ choices: [{ message: { content: age } }] }) }
  return url.endsWith('/images') ? Response.json({ data: [{ b64_json: picture.split(',')[1] }] }) : Response.json({ choices: [{ message: { images: [{ image_url: { url: picture } }] } }] })
}) as unknown as typeof fetch

const jpeg = async (width: number, height: number) => `data:image/jpeg;base64,${(await sharp({ create: { width, height, channels: 3, background: '#888' } }).jpeg().toBuffer()).toString('base64')}`
const program = findProgram('idol-makeup')!
const make = async (saysAdult: boolean, concept = 'stage-fancam') => generateIdolEvent(program, { concept, intensity: 'sparkle' }, await jpeg(1042, 894), { adult: saysAdult }, 'test-key')
const CLOTHES = /leather stage jacket/, OWN = /exactly the clothes of IMAGE 1/, MAKEUP = /MAKEUP|retoucher|lip tint/

beforeEach(async () => { calls = []; ages = []; picture = await jpeg(400, 600) })

test('19세 미만을 고른 손님 — 나이를 묻지 않고, 2:3 으로 자른 사진의 배경 · 조명만', async () => {
  await make(false)
  assert.equal(calls.length, 1)
  assert.match(calls[0].model, /seedream/)
  assert.equal(calls[0].aspect, '2:3')
  assert.doesNotMatch(calls[0].prompt, MAKEUP); assert.doesNotMatch(calls[0].prompt, CLOTHES)
  assert.match(calls[0].prompt, /no makeup, no retouching/)
  const { width = 0, height = 1 } = await sharp(Buffer.from(calls[0].photo.split(',')[1], 'base64')).metadata()
  assert.ok(Math.abs(width / height - 2 / 3) < 0.005, `${width}x${height}`)
})

test('19세 미만 — 얼굴이 옆에 있으면 자르는 자리도 옆으로, 자리를 모르거나 이상하면 가운데', async () => {
  // 왼쪽 3분의 1 은 빨강, 나머지는 파랑인 가로 사진(1200×600 → 400×600 으로 자른다)
  const red = await sharp({ create: { width: 400, height: 600, channels: 3, background: '#f00' } }).png().toBuffer()
  const wide = `data:image/jpeg;base64,${(await sharp({ create: { width: 1200, height: 600, channels: 3, background: '#00f' } }).composite([{ input: red, left: 0, top: 0 }]).jpeg().toBuffer()).toString('base64')}`
  for (const [faceX, reds] of [[0.05, 1], [0.95, 0], [undefined, 0], [Number.NaN, 0], ['0.05', 0], [-3, 0]] as const) {
    calls = []
    await generateIdolEvent(program, { concept: 'album-jacket', intensity: 'soft' }, wide, { adult: false, faceX }, 'test-key')
    const { channels: [r, , b] } = await sharp(Buffer.from(calls[0].photo.split(',')[1], 'base64')).stats()
    assert.equal(r.mean > b.mean ? 1 : 0, reds, String(faceX))
  }
})

test('19세 이상 — 사진의 나이에 따라 무대 옷 · 입고 온 옷 · 배경만', async () => {
  for (const [age, clothes, makeup] of [[27, true, true], [18, true, true], [17, false, true], [15, false, true], [14, false, false], [8, false, false]] as const) {
    calls = []; ages = [`{"age": ${age}}`]
    await make(true)
    const last = calls.at(-1)!
    assert.equal(calls.length, 2, `${age}`)
    assert.equal(CLOTHES.test(last.prompt), clothes, `${age} 무대 옷`)
    assert.equal(MAKEUP.test(last.prompt), makeup, `${age} 메이크업`)
    if (makeup && !clothes) assert.match(last.prompt, OWN)
    assert.match(last.model, makeup ? /gemini-3-pro-image/ : /seedream/)
  }
})

test('나이를 못 읽으면 옷은 갈아입히지 않는다', async () => {
  for (const answers of [[null, null], ['모르겠어요', '{"age": "young"}'], ['{"age": 0}', null]]) {
    calls = []; ages = answers
    await make(true)
    assert.equal(calls.length, 3)
    assert.doesNotMatch(calls[2].prompt, CLOTHES); assert.match(calls[2].prompt, OWN)
  }
})

test('지시문 — 콘셉트 넷 모두 만들 수 있고, 어른 것에만 무대 옷이 있다', () => {
  for (const c of program.options.groups.find((g) => g.id === 'concept')!.options) for (const level of ['soft', 'sparkle'] as const) {
    const [adult, young, minor] = (['adult', 'young', 'minor'] as const).map((guest) => idolEventPrompt(c.id, level, guest))
    assert.match(adult, /CLOTHES: on a woman/); assert.match(young, OWN); assert.doesNotMatch(young, /CLOTHES: on a woman/); assert.doesNotMatch(minor, MAKEUP)
    for (const p of [adult, young, minor]) { assert.doesNotMatch(p, /undefined|\[object/); assert.ok(p.length < 5000) }
  }
})
