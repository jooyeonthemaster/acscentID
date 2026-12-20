// 샘플 인쇄 — 맥의 클로드 코드가 올린 인쇄 원판을 포토부스 · 키오스크 관리자 창에서 바로 뽑는다(2026-12-17 사용자 지시).
// 올리기는 scripts/print-samples.mjs, 목록은 /api/screen-backgrounds/samples, 화면은 components/screen/SamplePrint.tsx. 설명 docs/print-samples.md
// 저장: 비공개 버킷 print-samples/{묶음 id}/ — 그림을 다 올린 뒤 manifest.json 을 마지막에 올린다(manifest 가 없으면 아직 올리는 중).

export const SAMPLE_BUCKET = 'print-samples'
export const SAMPLE_MANIFEST = 'manifest.json'
/** 기기에 보이는 묶음 수 — 최근 것부터 */
export const SAMPLE_SET_LIMIT = 20

/** card = 4×6 인화지(포토부스), receipt = 영수증(키오스크) */
export type SampleKind = 'card' | 'receipt'

export interface SampleItem { title: string; kind: SampleKind; file: string; thumb: string }
/** device = 이 묶음을 보일 설치 기기 이름(별내 체험기 'funground-byeollae' 등, 2026-12-21). 없으면 공용 — 설치 기기 키가 없는 포토부스 · 키오스크에만 보인다 */
export interface SampleSet { id: string; name: string; createdAt: number; items: SampleItem[]; device?: string }

/** 기기로 보내는 모양 — 파일 이름 대신 1시간짜리 주소 */
export interface SampleItemView { title: string; kind: SampleKind; url: string; thumbUrl: string }
export interface SampleSetView { id: string; name: string; createdAt: number; items: SampleItemView[] }

export const SAMPLE_ID = /^s-\d{13}$/
const FILE = /^[a-z0-9-]{1,40}\.(jpg|png)$/
/** 설치 기기 이름(demo-clean-server.ts 설치 기기 키와 같은 모양) */
export const SAMPLE_DEVICE = /^[a-z0-9-]{2,24}$/

/** manifest 다듬기 — 모양이 틀린 것은 버린다. 쓸 그림이 없으면 null */
export function cleanSampleSet(id: string, raw: unknown): SampleSet | null {
  if (!SAMPLE_ID.test(id) || !raw || typeof raw !== 'object') return null
  const { name, items, device } = raw as { name?: unknown; items?: unknown; device?: unknown }
  if (!Array.isArray(items)) return null
  const clean = items.flatMap((item): SampleItem[] => {
    const i = item as Partial<SampleItem> | null
    if (!i || (i.kind !== 'card' && i.kind !== 'receipt') || !FILE.test(String(i.file)) || !FILE.test(String(i.thumb))) return []
    return [{ title: String(i.title || '샘플').slice(0, 60), kind: i.kind, file: String(i.file), thumb: String(i.thumb) }]
  })
  if (!clean.length) return null
  return {
    id, name: (typeof name === 'string' && name.trim().slice(0, 60)) || '샘플', createdAt: Number(id.slice(2)), items: clean,
    ...(typeof device === 'string' && SAMPLE_DEVICE.test(device) ? { device } : {}),
  }
}

/** 새로 받은 목록에 이미 받아 둔 묶음의 주소를 물려준다 — 주소는 받을 때마다 달라서 그대로 바꾸면 그림을 계속 다시 받는다 */
export function keepSampleUrls(previous: SampleSetView[], next: SampleSetView[]): SampleSetView[] {
  const known = new Map(previous.map((set) => [set.id, set]))
  return next.map((set) => known.get(set.id) ?? set)
}
