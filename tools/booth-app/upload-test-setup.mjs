// 「포토부스 테스트」 설치 파일(release/ACSCENT-Photobooth-Test-Setup.cmd)을 비공개 버킷에 올린다 — /boothtest 에서 비밀번호로 받는다.
// 2026-12-25 사용자 「USB 말고 웹에서 주소를 쳐서 cmd 를 받게」. 설치 파일에 캐논 EDSDK 가 들어 있어 public/ 에는 두지 않는다.
//   node tools/booth-app/upload-test-setup.mjs     (publish-test.mjs 가 설치 파일을 새로 만든 뒤 부른다)
// 키는 저장소 .env.local 의 NEXT_PUBLIC_SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY. 화면에 찍지 않는다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { readTestVersion } from './test-channel.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const BUCKET = 'booth-app-private' // src/lib/booth/test-setup-store.ts 와 같은 값
const KEY_PATH = 'photobooth-test/ACSCENT-Photobooth-Test-Setup.cmd'
const META_PATH = 'photobooth-test/meta.json'
const FILE = path.join(here, 'release/ACSCENT-Photobooth-Test-Setup.cmd')

function readEnv() {
  const env = { ...process.env }
  for (const p of [path.join(here, '../../.env.local')]) {
    if (!fs.existsSync(p)) continue
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^['"]|['"]$/g, '')
    }
  }
  return env
}

const env = readEnv()
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('.env.local 에 Supabase 주소 · 서비스 키가 없습니다')
if (!fs.existsSync(FILE)) throw new Error(`설치 파일이 없습니다: ${FILE} (node tools/booth-app/build-test-setup.mjs)`)
const buf = fs.readFileSync(FILE)
const builtAt = (buf.toString('utf8').match(/설치 \(v[\d.]+ · ([^)]+)\)/) || [])[1] || ''
const storage = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage

const { data: bucket } = await storage.getBucket(BUCKET)
if (!bucket) {
  const { error } = await storage.createBucket(BUCKET, { public: false, fileSizeLimit: 50 * 1024 * 1024 })
  if (error && !/already exists/i.test(error.message)) throw new Error(`버킷을 만들지 못했습니다: ${error.message}`)
} else if (bucket.public) throw new Error(`${BUCKET} 버킷이 공개로 되어 있습니다 — 비공개여야 합니다`)

const up = await storage.from(BUCKET).upload(KEY_PATH, buf, { upsert: true, contentType: 'application/octet-stream', cacheControl: '60' })
if (up.error) throw new Error(`올리기 실패: ${up.error.message}`)
const meta = { version: `v${readTestVersion()}`, builtAt, size: buf.length, uploadedAt: new Date().toISOString() }
const mu = await storage.from(BUCKET).upload(META_PATH, Buffer.from(JSON.stringify(meta)), { upsert: true, contentType: 'application/json', cacheControl: '60' })
if (mu.error) throw new Error(`판 정보 올리기 실패: ${mu.error.message}`)
console.log(`올림: ${BUCKET}/${KEY_PATH}  ${(buf.length / 1048576).toFixed(1)}MB  ${meta.version} · ${builtAt}`)
console.log('받기: https://www.acscent.co.kr/boothtest (관리자 비밀번호)')
