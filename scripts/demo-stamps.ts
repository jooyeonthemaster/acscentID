// 데모 사이트(/booth-demo · /kiosk-demo) 카드마다 「마지막 작업」 시각 — git 기록에서 그 판(기본판 · 영상판)을 고친 마지막 커밋을 찾아
// src/lib/demo-stamps.json 에 적는다(2026-12-08 사용자 지시: 버전마다 마지막으로 작업한 시간을 KST 로).
//
// 커밋이 그 카드의 것인지는 두 가지로 본다.
//   1) 그 카드만의 파일을 고쳤다 — 카드 견본 그림 · 인화 견본 · 프로그램 그림 폴더 · 영상 폴더 · 아래 CODE 표의 코드 파일
//   2) 커밋 제목에 그 프로그램 표(FACE! · DREAM! …)가 있다 — 이 저장소의 커밋 제목은 늘 프로그램 표로 시작한다.
//      같은 표를 쓰는 카드가 여럿이면(키오스크 PALM! · 시상식 PALM! 등) 제목의 행사 말(펀그라운드 · 주거 · 시상식 · 안산)이나 파일로 가린다.
//      「영상판」이 든 제목은 영상판 카드만, 그 밖의 제목은 기본판 · 영상판 모두(같은 흐름을 쓴다). [DOCS] 커밋은 세지 않는다.
// 이미 적힌 시각보다 이른 값으로는 바꾸지 않는다 — Vercel 빌드처럼 기록이 얕아도(최근 커밋만) 이미 적힌 값을 지키고 새 커밋만 더한다.
//
// 돌리기: npm run demo:stamps (prebuild 에도 걸려 있다 — git 이 없으면 그냥 넘어간다)

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { LANDING_DEMOS } from '../src/app/booth-demo/landing-demos'
import { boothDemoCardHref, type BoothDemo } from '../src/lib/booth/demo'
import { KIOSK_DEMOS, type KioskDemo } from '../src/lib/kiosk/demo'

const OUT = 'src/lib/demo-stamps.json'

type Ctx = 'general' | 'funground' | 'housing' | 'nh' | 'ansan'
const CTX_WORDS: Record<Exclude<Ctx, 'general'>, RegExp> = {
  funground: /펀그라운드|별내/,
  housing: /주거/,
  nh: /시상식|NH|농협/,
  ansan: /안산/,
}

/** 프로그램(모드)만의 코드 — 파일 경로 앞부분. 기본판 · 영상판 모두에 센다 */
const CODE: Record<string, string[]> = {
  'nh-face': ['src/app/booth/programs/face-', 'src/app/booth/programs/Face', 'src/lib/booth/programs/face-', 'src/app/booth/programs/portrait-print'],
  'nh-palm': ['src/app/booth/programs/palm', 'src/app/booth/programs/Palm', 'src/app/booth/programs/hand-track', 'src/lib/booth/programs/palm-'],
  'nh-saju': ['src/app/booth/programs/saju-print'],
  'housing-tojeong': ['src/app/booth/programs/TojeongFlow', 'src/app/booth/programs/tojeong-', 'src/app/booth/programs/housing-tojeong', 'src/lib/booth/programs/housing-tojeong', 'public/assets/booth-programs/housing/tojeong'],
  'housing-family': ['src/app/booth/programs/FamilyFlow', 'src/app/booth/programs/family-', 'src/app/booth/programs/housing-family', 'public/assets/booth-programs/housing/family'],
  'housing-policy': ['src/app/booth/programs/PolicyFlow', 'src/app/booth/programs/policy-', 'src/lib/booth/programs/housing-policy', 'public/assets/booth-programs/housing/policy'],
  'housing-movein': ['src/app/booth/programs/movein-', 'src/app/booth/programs/housing-movein', 'public/assets/booth-programs/housing/movein'],
  'housing-2046': ['src/app/booth/programs/h2046-', 'src/app/booth/programs/housing-2046'],
  cheese: ['src/app/booth/programs/CheeseFlow', 'src/app/booth/programs/cheese'],
  later: ['src/app/booth/programs/LaterFlow', 'src/app/booth/programs/later.css'],
  'music-video': ['src/app/booth/programs/MvFlow'],
  'memory-movie': ['src/app/booth/programs/MovieFlow'],
  'ansan-2026': ['src/app/booth/programs/StripFlow', 'src/app/booth/programs/strip-count', 'public/assets/booth-programs/ansan'],
  dream: ['src/app/booth/programs/dream-print'],
  'funground-saju': ['src/app/booth-demo/funground/saju/', 'src/lib/funground/fortune-', 'src/lib/funground/saju', 'src/app/api/funground/fortune-'],
  'funground-news': ['src/app/booth-demo/funground/news/', 'src/lib/funground/news', 'src/app/api/funground/news'],
  'funground-color': ['src/lib/funground/color', 'src/app/api/funground/color-portrait', 'src/app/kiosk/pc/color'],
  'funground-career': ['src/app/kiosk/experience/career/Fg', 'src/lib/funground/career', 'src/app/api/funground/career', 'src/app/booth-demo/funground/career/'],
  'funground-start': ['src/app/booth-demo/funground/start/', 'src/components/funground/'],
  'funground-theme': ['src/app/booth-demo/funground/theme/', 'public/assets/booth-programs/funground-theme'],
  'funground-later': ['src/app/booth-demo/funground/later/', 'public/assets/booth-programs/funground-later'],
  'lotte-cine-saju-palm': ['src/app/booth/programs/lotte-', 'src/app/booth/programs/Lotte', 'src/app/booth/programs/SajuPalmFlow', 'src/app/booth/programs/saju-palm-print', 'src/app/booth/programs/cine-', 'src/app/booth/programs/Cine', 'src/lib/booth/lotte-cine/', 'public/assets/booth-programs/lotte-cine/', 'public/assets/booth-programs/lotte-cine-video/'],
  'jimff-cinema': ['src/app/booth/jimff/', 'src/lib/booth/jimff/', 'public/assets/booth-programs/jimff/'],
  'robot-show': ['src/app/booth/robot-show/', 'src/lib/booth/robot-show/', 'public/assets/booth-programs/robot-show/'],
  'pick-beauty': ['src/app/booth/programs/PickApp', 'src/app/booth/programs/pick.css'],
  'nh-saju-robot': ['src/app/booth/programs/robot', 'public/assets/booth-programs/robot/'],
  'nh-face-robot': ['src/app/booth/programs/robot', 'public/assets/booth-programs/robot/'],
  'nh-palm-robot': ['src/app/booth/programs/robot', 'public/assets/booth-programs/robot/'],
  'ai-perfumer': ['src/app/kiosk/perfumer/'],
  'ai-perfumer-harin': ['src/app/kiosk/perfumer/date/', 'public/assets/kiosk-programs/perfumer/date/'],
  'kwave-2026': ['src/app/kiosk/Saju', 'src/app/kiosk/saju-'],
  'studio-career': ['src/app/kiosk/experience/career/CareerMode', 'src/app/kiosk/experience/career/CareerVideo'],
  'ai-tarot': ['src/app/kiosk/video/tarot-', 'src/app/kiosk/video/TarotVideo', 'src/app/kiosk/Tarot', 'src/app/kiosk/tarot-', 'src/app/kiosk/moonlit-tarot'],
  'ai-color': ['src/app/kiosk/ColorReport', 'src/app/kiosk/color-archive'],
}
/** 영상판만의 코드 */
const VIDEO_CODE: Record<string, string[]> = {
  'ai-perfumer': ['src/app/kiosk/perfumer/video/', 'public/assets/kiosk-programs/perfumer/video/'],
  'studio-makeup': ['src/app/kiosk/experience/makeup/MakeupVideo', 'src/app/kiosk/experience/makeup/Cosmetic'],
}

/** 제목에서 프로그램 표 말고도 그 카드로 볼 말 */
const ALIAS: Record<string, string[]> = {
  'housing-tojeong': ['토정비결'],
  'kwave-2026': ['AI 아이돌'],
}

interface Card {
  key: string
  words: string[]
  video: boolean
  ctx: Ctx
  paths: string[]
}

const asset = (url: string | undefined) => (url ? [`public${url}`] : [])
/** 그림이 프로그램 전용 폴더(부스 프로그램 · 키오스크 영상 장면)에 있으면 그 폴더 — 랜딩 견본 폴더(booth-demo/funground 등)는 여럿이 같이 써서 뺀다 */
const assetDir = (url: string | undefined) => {
  if (!url) return []
  const dir = url.slice(0, url.lastIndexOf('/') + 1)
  return /^\/assets\/(booth-programs|kiosk-video|kiosk-programs)\/.+\//.test(dir) ? [`public${dir}`] : []
}

function boothCtx(d: BoothDemo): Ctx {
  if (d.group === 'funground') return 'funground'
  if (d.mode.startsWith('housing-')) return 'housing'
  if (d.mode.startsWith('nh-')) return 'nh'
  if (d.mode === 'ansan-2026') return 'ansan'
  return 'general'
}

function boothCard(d: BoothDemo): Card {
  const video = /영상판/.test(d.tag)
  const href = boothDemoCardHref(d)
  // 펀그라운드 화면은 주소의 화면 이름(saju · news · color · career …)으로 코드 표를 찾는다
  const fg = href.match(/\/booth-demo\/funground\/([a-z-]+)/)?.[1] ?? href.match(/\/kiosk\/pc\/([a-z-]+)/)?.[1]
  const mode = d.group === 'funground' && fg ? `funground-${fg}` : d.mode
  return {
    key: `booth:${d.id}`, words: [d.tag.split(' · ')[0].trim(), ...(ALIAS[d.mode] ?? [])], video, ctx: boothCtx(d),
    paths: [
      ...asset(d.screen), ...asset(d.print), ...assetDir(d.screen),
      ...(d.group === 'funground' ? [] : [`public/assets/booth-programs/${d.mode}.webp`, `public/assets/booth-programs/${d.mode}/`, `public/assets/booth-demo/program-${d.mode}.webp`]),
      ...(video ? [`public/assets/booth-programs/${d.mode}-video/`] : []),
      ...(CODE[mode] ?? []),
    ],
  }
}

function kioskCtx(d: KioskDemo): Ctx {
  if (d.mode.includes('sommelier-nh')) return 'nh'
  if (['studio-housing-scent', 'studio-housing-home', 'studio-housing-mate', 'studio-product', 'studio-vision-wall'].includes(d.mode)) return 'housing'
  return 'general'
}

function kioskCard(d: KioskDemo): Card {
  const video = d.lab === 'video'
  const x = d.mode.replace(/^(studio|ai)-/, '')
  return {
    key: `kiosk:${d.id ?? d.mode}`, words: [d.tag.split(' · ')[0].trim()], video, ctx: kioskCtx(d),
    paths: [
      ...asset(d.screen ?? `/assets/kiosk-demo/screen-${d.mode}.webp`), ...assetDir(d.screen),
      `src/app/kiosk/experience/${x}/`, `src/lib/kiosk/expansion/${x}`,
      ...(video ? [`public/assets/kiosk-video/${x}/`, ...(VIDEO_CODE[d.mode] ?? [])] : []),
      ...(d.id === 'ai-perfumer-harin' ? CODE['ai-perfumer-harin'] : CODE[d.mode] ?? []),
    ],
  }
}

/** 제목에 표가 낱말로 들어 있는지(「FACE!」 · 「(FACE!)」 · 「FACE! 영상판」) */
function hasWord(subject: string, word: string): boolean {
  const i = subject.indexOf(word)
  if (i < 0) return false
  const before = i === 0 ? ' ' : subject[i - 1]
  const after = subject[i + word.length] ?? ' '
  return /[\s(「·,/[\]]/.test(before) && (word.endsWith('!') || /[\s)」·,/—:\-]/.test(after))
}

interface Commit { at: string; subject: string; files: string[] }

function readCommits(): Commit[] | null {
  try {
    const raw = execFileSync('git', ['log', '--no-merges', '--format=%x1e%aI%x1f%s', '--name-only'], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] })
    return raw.split('\x1e').filter(Boolean).map((chunk) => {
      const [head, ...rest] = chunk.split('\n')
      const [at, subject] = head.split('\x1f')
      return { at, subject, files: rest.map((l) => l.trim()).filter(Boolean) }
    })
  } catch {
    return null
  }
}

function stampsFrom(commits: Commit[], cards: Card[]): Map<string, string> {
  const out = new Map<string, string>()
  /** 카드마다 파일로 걸린 마지막 커밋 시각 — 제목만으로 못 가르는 커밋은 그즈음 손대던 카드로 */
  const active = new Map<Card, number>()
  const byWord = new Map<string, Card[]>()
  for (const c of cards) for (const w of c.words) byWord.set(w, [...(byWord.get(w) ?? []), c])
  // 오래된 커밋부터
  for (const commit of [...commits].reverse()) {
    if (/^\[DOCS\]/.test(commit.subject)) continue
    const ctxIn = (Object.keys(CTX_WORDS) as Exclude<Ctx, 'general'>[]).filter((k) => CTX_WORDS[k].test(commit.subject))
    const videoSubject = /영상판/.test(commit.subject)
    const fileHit = (c: Card) => commit.files.some((f) => c.paths.some((p) => f === p || (p.endsWith('/') ? f.startsWith(p) : f.startsWith(p))))
    const hits = new Set<Card>()
    for (const c of cards) if (fileHit(c)) hits.add(c)
    for (const c of hits) active.set(c, Date.parse(commit.at))
    for (const [word, all] of byWord) {
      if (!hasWord(commit.subject, word)) continue
      const group = all.filter((c) => !videoSubject || c.video)
      if (!group.length) continue
      if (all.length === 1) {
        // 이 표를 쓰는 카드가 하나 — 일반 카드는 다른 행사 말이 없을 때만
        const c = group[0]
        if (c.ctx !== 'general' || ctxIn.length === 0) hits.add(c)
        continue
      }
      // 같은 표를 쓰는 카드가 여럿 — ① 파일로 걸린 것 ② 제목의 행사 말 ③ 그즈음 파일로 손대던 것 ④ 일반 카드
      if (all.some((c) => hits.has(c))) continue
      const byCtx = ctxIn.length ? group.filter((c) => (ctxIn as Ctx[]).includes(c.ctx)) : []
      if (byCtx.length) { byCtx.forEach((c) => hits.add(c)); continue }
      if (ctxIn.length) continue
      const recent = Math.max(...group.map((c) => active.get(c) ?? 0))
      const picked = recent > 0 ? group.filter((c) => active.get(c) === recent) : group.filter((c) => c.ctx === 'general')
      picked.forEach((c) => hits.add(c))
    }
    for (const c of hits) {
      const prev = out.get(c.key)
      if (!prev || Date.parse(commit.at) > Date.parse(prev)) out.set(c.key, commit.at)
    }
  }
  return out
}

function main() {
  const cards = [
    ...LANDING_DEMOS.filter((d) => !d.soon).map(boothCard),
    ...KIOSK_DEMOS.filter((d) => !d.soon).map(kioskCard),
  ]
  const prev: Record<string, string> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}
  const commits = readCommits()
  if (!commits) { console.log('demo-stamps: git 기록이 없어 적힌 값 그대로'); return }
  const found = stampsFrom(commits, cards)
  const next: Record<string, string> = {}
  for (const c of [...cards].sort((a, b) => a.key.localeCompare(b.key))) {
    const a = prev[c.key], b = found.get(c.key)
    const at = !a ? b : !b ? a : Date.parse(b) > Date.parse(a) ? b : a
    if (at) next[c.key] = at
  }
  const missing = cards.filter((c) => !next[c.key]).map((c) => c.key)
  writeFileSync(OUT, `${JSON.stringify(next, null, 2)}\n`)
  console.log(`demo-stamps: 커밋 ${commits.length}개 · 카드 ${cards.length}장 중 ${Object.keys(next).length}장${missing.length ? ` · 못 찾음 ${missing.join(', ')}` : ''}`)
}

main()
