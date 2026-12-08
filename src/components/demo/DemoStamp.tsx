import stamps from '@/lib/demo-stamps.json'

// 데모 카드마다 그 판(기본판 · 영상판)을 마지막으로 고친 시각 — KST(2026-12-08 사용자 지시).
// 값은 git 기록에서 뽑아 src/lib/demo-stamps.json 에 적는다(scripts/demo-stamps.ts · npm run demo:stamps, 빌드 전에도 돈다).

const TABLE = stamps as Record<string, string>
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** 2026.12.08 22:09 — 서울 시각 */
export function kstText(iso: string): string {
  const p = Object.fromEntries(FMT.formatToParts(new Date(iso)).map((x) => [x.type, x.value]))
  return `${p.year}.${p.month}.${p.day} ${p.hour}:${p.minute}`
}

/** key — 'booth:<카드 id>' · 'kiosk:<카드 id>' */
export function DemoStamp({ stampKey, className }: { stampKey: string; className?: string }) {
  const iso = TABLE[stampKey]
  if (!iso) return null
  return (
    <time className={`demo-stamp${className ? ` ${className}` : ''}`} dateTime={iso} title="이 판을 마지막으로 고친 시각(한국 시간)">
      <small>LAST UPDATED</small>{kstText(iso)} KST
    </time>
  )
}
