#!/usr/bin/env node
// 설치 기기(별내 체험기 등)의 관리자 비밀번호 — 잊었을 때 맥에서 지워 공통 비밀번호로 되돌린다. src/lib/screen-backgrounds/device-pin.ts
//   node scripts/device-pin.mjs show funground-byeollae     (제 비밀번호가 있는지 · 언제 바꿨는지)
//   node scripts/device-pin.mjs reset funground-byeollae    (지움 → 공통 비밀번호로 열린다)
//   node scripts/device-pin.mjs set lotte-cine 2580          (이 기기 비밀번호를 맥에서 정함 — 4~6자리. 시네살롱 전용 앱은 4자리, 2026-12-29)
import { randomBytes, scryptSync } from 'node:crypto'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const env = path.join(ROOT, '.env.local')
if (existsSync(env)) process.loadEnvFile(env)
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env
const die = (m) => { console.error(`✗ ${m}`); process.exit(1) }
if (!url || !key) die('.env.local 에 Supabase 주소 · 서비스 키가 없습니다')
const [command, device, pin] = process.argv.slice(2)
if (!['show', 'reset', 'set'].includes(command) || !/^[a-z0-9-]{2,24}$/.test(device ?? '')) die('쓰는 법: show|reset <기기 이름> · set <기기 이름> <숫자 4~6자리>')
if (command === 'set' && !/^\d{4,6}$/.test(pin ?? '')) die('비밀번호는 숫자 4~6자리')
const bucket = createClient(url, key, { auth: { persistSession: false } }).storage.from('device-config')
const file = `${device}/admin-pin.json`
if (command === 'show') {
  const { data } = await bucket.download(file)
  if (!data) console.log(`${device}: 제 비밀번호 없음 — 공통 비밀번호로 열린다`)
  else console.log(`${device}: 제 비밀번호 있음 — ${new Date(JSON.parse(await data.text()).updatedAt).toLocaleString('ko-KR')} 에 바꿈`)
} else if (command === 'set') {
  // 서버(device-pin.ts writeDevicePin)와 같은 모양 — { salt, hash(scrypt 32), updatedAt }
  const storage = createClient(url, key, { auth: { persistSession: false } }).storage
  if (!(await storage.getBucket('device-config')).data) {
    const { error } = await storage.createBucket('device-config', { public: false, fileSizeLimit: 64 * 1024 })
    if (error && !/already exists/i.test(error.message)) die(error.message)
  }
  const salt = randomBytes(16).toString('base64')
  const hash = scryptSync(pin, Buffer.from(salt, 'base64'), 32).toString('base64')
  const { error } = await bucket.upload(file, Buffer.from(JSON.stringify({ salt, hash, updatedAt: Date.now() })), { contentType: 'application/json', upsert: true, cacheControl: '0' })
  if (error) die(error.message)
  console.log(`✓ ${device}: 제 비밀번호(${pin.length}자리)를 정함 — 이 기기 키를 단 앱은 이 비밀번호로만 열린다`)
} else {
  const { error } = await bucket.remove([file])
  if (error) die(error.message)
  console.log(`✓ ${device}: 지움 — 이제 공통 비밀번호로 열린다(기기가 인터넷이 끊긴 동안은 앱이 기억한 마지막 비밀번호)`)
}
