// 샘플 인쇄 목록 읽기(서버) — 올리기 · 지우기는 맥의 scripts/print-samples.mjs 만 한다
import { createServiceRoleClient } from '@/lib/supabase/service'
import { BackgroundError } from '@/lib/screen-backgrounds/store'
import { cleanSampleSet, SAMPLE_BUCKET, SAMPLE_ID, SAMPLE_MANIFEST, SAMPLE_SET_LIMIT, type SampleSet, type SampleSetView } from './samples'

const URL_SECONDS = 3600
/** 묶음은 한 번 올리면 바뀌지 않는다(고치면 새 id) — 기기가 몇 초마다 물어도 manifest 를 다시 받지 않게 */
const seen = new Map<string, SampleSet>()

/** device = 설치 기기 이름이면 그 기기 몫만, null 이면 공용 몫만(설치 기기 몫은 다른 기기에 보이지 않는다) */
export async function readSampleSets(device: string | null = null): Promise<SampleSetView[]> {
  const bucket = createServiceRoleClient().storage.from(SAMPLE_BUCKET)
  const { data: dirs, error } = await bucket.list('', { limit: 200, sortBy: { column: 'name', order: 'desc' } })
  // 아직 한 번도 올리지 않아 버킷이 없으면 빈 목록
  if (error) {
    if (/not found|does not exist/i.test(error.message)) return []
    throw new BackgroundError('샘플 목록을 읽지 못했습니다.', 503)
  }
  const ids = (dirs ?? []).map((d) => d.name).filter((name) => SAMPLE_ID.test(name)).sort().reverse().slice(0, SAMPLE_SET_LIMIT)
  for (const id of seen.keys()) if (!ids.includes(id)) seen.delete(id)
  const sets = (await Promise.all(ids.map(async (id) => {
    const known = seen.get(id)
    if (known) return known
    const { data } = await bucket.download(`${id}/${SAMPLE_MANIFEST}`)
    if (!data) return null
    const set = cleanSampleSet(id, await data.text().then(JSON.parse).catch(() => null))
    if (set) seen.set(id, set)
    return set
  }))).filter((set): set is SampleSet => !!set && (set.device ?? null) === device)
  const paths = sets.flatMap((set) => set.items.flatMap((item) => [`${set.id}/${item.file}`, `${set.id}/${item.thumb}`]))
  if (!paths.length) return []
  const { data: signed, error: signError } = await bucket.createSignedUrls(paths, URL_SECONDS)
  if (signError || !signed) throw new BackgroundError('샘플 그림 주소를 만들지 못했습니다.', 503)
  const urls = new Map(paths.map((path, i) => [path, signed[i]?.signedUrl ?? '']))
  return sets.map(({ id, name, createdAt, items }) => ({
    id, name, createdAt,
    items: items
      .map(({ title, kind, file, thumb }) => ({ title, kind, url: urls.get(`${id}/${file}`) ?? '', thumbUrl: urls.get(`${id}/${thumb}`) ?? '' }))
      .filter((item) => item.url),
  })).filter((set) => set.items.length)
}
