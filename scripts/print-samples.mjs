#!/usr/bin/env node
// 샘플 인쇄 올리기 — 올리면 포토부스(4×6) · 키오스크(영수증) 관리자 창 「샘플 인쇄」에 바로 나타난다. 설명 docs/print-samples.md
//   node scripts/print-samples.mjs add "충주 연수원" --card a.jpg b.jpg --receipt c.png d.png
//   node scripts/print-samples.mjs add "별내 6종" --device funground-byeollae --card …   (그 설치 기기에만 보인다 — 다른 기기에는 안 보임)
//   node scripts/print-samples.mjs list
//   node scripts/print-samples.mjs rm "충주 연수원"        (이름이나 id)
// 같은 이름으로 다시 올리면 예전 것을 대신한다(새것을 다 올린 뒤 예전 것을 지운다). 제목은 파일 이름(밑줄은 빈칸).
// 저장소(비공개 버킷 print-samples)는 .env.local 의 Supabase 서비스 키로 쓴다.
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createClient } from '@supabase/supabase-js'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const BUCKET = 'print-samples'
const ID = /^s-\d{13}$/
const CARD = { width: 1200, height: 1800 } // 4×6 인치 300dpi
const RECEIPT_WIDTH = 512 // 키오스크 프린터(OKPOS K1) 헤드 폭

const die = (message) => { console.error(`✗ ${message}`); process.exit(1) }
const must = ({ data, error }, what) => { if (error) throw new Error(`${what}: ${error.message}`); return data }

const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
if (!url || !key) die('.env.local 에 Supabase 주소 · 서비스 키가 없습니다')
const storage = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }).storage
const bucket = storage.from(BUCKET)

async function sets() {
  const dirs = must(await bucket.list('', { limit: 1000 }), '목록').map((d) => d.name).filter((n) => ID.test(n)).sort().reverse()
  return Promise.all(dirs.map(async (id) => {
    const { data } = await bucket.download(`${id}/manifest.json`)
    return { id, ...(data ? await data.text().then(JSON.parse).catch(() => ({})) : {}) }
  }))
}
async function remove(id) {
  const files = must(await bucket.list(id, { limit: 1000 }), '파일 목록').map((f) => `${id}/${f.name}`)
  // manifest 를 먼저 지운다 — 지우는 중에 기기 목록에 반쪽이 보이지 않게
  files.sort((a, b) => Number(b.endsWith('manifest.json')) - Number(a.endsWith('manifest.json')))
  if (files.length) must(await bucket.remove([files[0]]), '지우기')
  if (files.length > 1) must(await bucket.remove(files.slice(1)), '지우기')
}

/** 4×6 원판 — 세로 1200×1800 JPEG. 가로 그림은 돌린다(내용은 그대로, 프린터에는 늘 세로로) */
async function card(file) {
  const upright = await sharp(file).rotate().flatten({ background: '#fff' }).toBuffer({ resolveWithObject: true })
  const { width, height } = upright.info
  const ratio = Math.max(width, height) / Math.min(width, height)
  if (Math.abs(ratio - 1.5) > 0.02) throw new Error(`${path.basename(file)} 는 4×6 비율이 아닙니다(${width}×${height})`)
  if (Math.max(width, height) < 1500) console.warn(`! ${path.basename(file)} 는 작아서 흐리게 나올 수 있습니다(${width}×${height})`)
  const print = await sharp(upright.data).rotate(width > height ? 90 : 0).toBuffer()
  return {
    ext: 'jpg', type: 'image/jpeg',
    print: await sharp(print).resize({ ...CARD, fit: 'fill' }).jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).withMetadata({ density: 300 }).toBuffer(),
    thumb: await sharp(upright.data).resize({ width: 480, height: 480, fit: 'inside' }).jpeg({ quality: 82 }).toBuffer(),
  }
}
/** 영수증 원판 — 폭 512 흰 바탕 PNG */
async function receipt(file) {
  const { width, height } = await sharp(file).metadata()
  if (width !== RECEIPT_WIDTH) console.warn(`! ${path.basename(file)} 폭 ${width} → ${RECEIPT_WIDTH} 로 줄이거나 늘립니다(글자가 흐려질 수 있음)`)
  if (height / width > 14) throw new Error(`${path.basename(file)} 가 너무 깁니다(${width}×${height})`)
  const flat = sharp(file).flatten({ background: '#fff' }).greyscale()
  if (width !== RECEIPT_WIDTH) flat.resize({ width: RECEIPT_WIDTH })
  const print = await flat.png().toBuffer()
  const size = await sharp(print).metadata()
  return {
    ext: 'png', type: 'image/png', print,
    thumb: await sharp(print).extract({ left: 0, top: 0, width: size.width, height: Math.min(size.height, 900) }).resize({ width: 400 }).jpeg({ quality: 82 }).toBuffer(),
  }
}

function parse(argv) {
  const [name, ...rest] = argv
  if (!name || name.startsWith('--')) die('묶음 이름을 적어 주세요: add "이름" --card … --receipt …')
  const files = []
  let kind = null
  let device = null
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]
    if (arg === '--device') { device = rest[++i]; if (!/^[a-z0-9-]{2,24}$/.test(device ?? '')) die('--device 뒤에 기기 이름(영문 소문자 · 숫자 · -)'); continue }
    if (arg === '--card' || arg === '--receipt') kind = arg.slice(2)
    else if (arg.startsWith('--')) die(`모르는 옵션 ${arg}`)
    else if (!kind) die(`--card 나 --receipt 뒤에 파일을 적어 주세요: ${arg}`)
    else if (!existsSync(arg)) die(`파일이 없습니다: ${arg}`)
    else files.push({ kind, file: arg })
  }
  if (!files.length) die('올릴 파일이 없습니다')
  return { name: name.trim().slice(0, 60), files, device }
}

async function add(argv) {
  const { name, files, device } = parse(argv)
  // 그림을 모두 만들어 본 뒤에 올린다 — 하나라도 틀리면 아무것도 올리지 않는다
  const made = []
  for (const { kind, file } of files) made.push({ kind, title: path.parse(file).name.normalize('NFC').replace(/_/g, ' ').slice(0, 60), ...(await (kind === 'card' ? card : receipt)(file)) })
  if (!(await storage.getBucket(BUCKET)).data) must(await storage.createBucket(BUCKET, { public: false, fileSizeLimit: 20 * 1024 * 1024 }), '버킷 만들기')
  const old = (await sets()).filter((set) => set.name === name && (set.device ?? null) === device)
  const id = `s-${Date.now()}`
  const put = async (file, body, contentType) => must(await bucket.upload(`${id}/${file}`, body, { contentType, cacheControl: '3600' }), file)
  const items = []
  try {
    for (const [i, m] of made.entries()) {
      const n = String(i + 1).padStart(2, '0')
      await put(`${n}.${m.ext}`, m.print, m.type)
      await put(`${n}-t.jpg`, m.thumb, 'image/jpeg')
      items.push({ title: m.title, kind: m.kind, file: `${n}.${m.ext}`, thumb: `${n}-t.jpg` })
    }
    await put('manifest.json', Buffer.from(JSON.stringify({ name, items, ...(device ? { device } : {}) })), 'application/json')
  } catch (error) {
    await remove(id).catch(() => {})
    throw error
  }
  for (const set of old) await remove(set.id)
  const count = (kind) => items.filter((i) => i.kind === kind).length
  console.log(`✓ 「${name}」 올림${device ? `(${device} 전용)` : ''} — 포토부스 4×6 ${count('card')}장 · 키오스크 영수증 ${count('receipt')}장${old.length ? ' (예전 것을 대신함)' : ''}`)
}

const [command, ...argv] = process.argv.slice(2)
try {
  if (command === 'add') await add(argv)
  else if (command === 'list') {
    const all = await sets()
    if (!all.length) console.log('올린 샘플이 없습니다')
    for (const s of all) console.log(`${s.id}  ${new Date(Number(s.id.slice(2))).toLocaleString('ko-KR')}  ${s.name ?? '(올리다 만 것)'}${s.device ? ` [${s.device} 전용]` : ''}  ${(s.items ?? []).map((i) => i.title).join(' · ')}`)
  } else if (command === 'rm' && argv[0]) {
    const hit = (await sets()).filter((s) => s.id === argv[0] || s.name === argv[0])
    if (!hit.length) die('그런 샘플이 없습니다')
    for (const s of hit) { await remove(s.id); console.log(`✓ 지움: ${s.name ?? s.id}`) }
  } else die('쓰는 법: add "이름" [--device 기기이름] --card a.jpg … --receipt b.png … | list | rm "이름"')
} catch (error) { die(error.message) }
