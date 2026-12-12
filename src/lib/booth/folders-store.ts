// 포토부스 프로그램 묶음 — 서버 저장(모든 부스 공통). 화면 배경 설정과 같은 비공개 저장소(screen-background-settings)의
// 다른 폴더(booth-folders-v1)에 파일 하나로 둔다 — 배경 설정 목록(config-v1)에 섞이지 않게. 표 · SQL 없이 바로 쓴다.
// 두 기기가 동시에 고치면 늦게 저장한 쪽을 막는다(version) — 화면은 새로 받아 다시 고친다.

import { createServiceRoleClient } from '@/lib/supabase/service'
import { BackgroundError } from '@/lib/screen-backgrounds/store'
import { cleanFolders, type BoothFolder, type BoothFolderList } from './folders'

const BUCKET = 'screen-background-settings'
const DIR = 'booth-folders-v1'
const FILE = 'folders.json'

interface Stored { folders: BoothFolder[]; version: string }

export async function readBoothFolders(): Promise<BoothFolderList> {
  const bucket = createServiceRoleClient().storage.from(BUCKET)
  const { data: list, error } = await bucket.list(DIR, { limit: 10, search: FILE })
  if (error) throw new BackgroundError('묶음 목록을 읽지 못했습니다.', 503)
  const entry = (list ?? []).find((item) => item.name === FILE)
  if (!entry) return { folders: [], version: '' }
  // 같은 주소를 덮어쓰면 CDN 이 한동안 옛 내용을 준다 — 목록의 eTag 를 주소에 붙인다(screen-backgrounds/store.ts 와 같은 방법)
  const tag = String(entry.metadata?.eTag ?? entry.updated_at ?? '')
  const { data, error: readError } = await bucket.download(`${DIR}/${FILE}${tag ? `?v=${encodeURIComponent(tag)}` : ''}`)
  if (readError || !data) throw new BackgroundError('묶음 목록을 읽지 못했습니다.', 503)
  try {
    const stored = JSON.parse(await data.text()) as Partial<Stored>
    return { folders: cleanFolders(stored.folders), version: typeof stored.version === 'string' ? stored.version : '' }
  } catch {
    throw new BackgroundError('묶음 목록이 손상되었습니다.', 503)
  }
}

/** 목록 통째로 바꾸기 — base 가 지금 서버 version 과 다르면 409 */
export async function saveBoothFolders(folders: unknown, base: unknown): Promise<BoothFolderList> {
  const current = await readBoothFolders()
  if ((typeof base === 'string' ? base : '') !== current.version) {
    throw new BackgroundError('다른 부스에서 묶음을 먼저 고쳤어요. 새로 불러온 목록에서 다시 해 주세요.', 409)
  }
  const next: Stored = { folders: cleanFolders(folders), version: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}` }
  const { error } = await createServiceRoleClient().storage.from(BUCKET).upload(`${DIR}/${FILE}`,
    Buffer.from(JSON.stringify(next)), { upsert: true, contentType: 'application/json', cacheControl: '0' })
  if (error) throw new BackgroundError('묶음을 저장하지 못했습니다. 바뀌지 않았어요.', 503)
  return next
}
