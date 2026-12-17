import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanSampleSet, keepSampleUrls, type SampleSetView } from '../samples'

const ID = 's-1797500000000'
const item = { title: '로즈', kind: 'receipt', file: '01.png', thumb: '01-t.jpg' }

test('manifest: 모양이 맞는 그림만 남긴다', () => {
  const set = cleanSampleSet(ID, { name: ' 충주 ', items: [item, { ...item, kind: 'poster' }, { ...item, file: '../x.png' }, null] })
  assert.deepEqual(set, { id: ID, name: '충주', createdAt: 1797500000000, items: [item] })
})
test('manifest: 쓸 것이 없으면 null', () => {
  for (const raw of [null, 'x', {}, { items: [] }, { items: [{ kind: 'card' }] }]) assert.equal(cleanSampleSet(ID, raw), null)
  assert.equal(cleanSampleSet('folder', { items: [item] }), null)
})
test('목록을 다시 받아도 있던 묶음은 주소를 그대로, 지운 것은 빠지고 새것은 들어온다', () => {
  const view = (id: string, url: string): SampleSetView => ({ id, name: id, createdAt: 0, items: [{ title: 'a', kind: 'card', url, thumbUrl: url }] })
  const out = keepSampleUrls([view('a', 'old'), view('gone', 'old')], [view('new', 'n'), view('a', 'fresh')])
  assert.deepEqual(out.map((s) => [s.id, s.items[0].url]), [['new', 'n'], ['a', 'old']])
})
