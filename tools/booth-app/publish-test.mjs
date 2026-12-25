// 「포토부스 테스트」 새 버전 배포 — 업데이트 묶음을 public/booth-app-test 에 만들고 설치 파일(release/)도 새로 만든다.
// 그다음 main 에 push(웹 배포)하면, 깔린 테스트 앱이 켤 때 · 켜져 있으면 30분 안에(손길이 없을 때) 스스로 바꾼다.
//
//   node tools/booth-app/publish-test.mjs          버전을 하나 올려(2.0.0 → 2.0.1)
//   node tools/booth-app/publish-test.mjs 2.1.0    버전을 정해서
//   node tools/booth-app/publish-test.mjs --keep   지금 버전(test-version.json) 그대로
//
// 보통 포토부스 앱 채널(publish.mjs → public/booth-app)은 건드리지 않는다. 서명 키도 같은 것(~/.config/acscent).
// 묶음에는 앱 코드만 — 캐논 EDSDK · 신포니아 드라이버는 넣지 않는다(공개 주소에 올라가므로).
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { TEST_CHANNEL_DIR, readTestVersion, writeTestVersion, testAppFiles } from './test-channel.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(here, '../../public', TEST_CHANNEL_DIR)
const KEY = process.env.ACSCENT_BOOTH_UPDATE_KEY || path.join(os.homedir(), '.config/acscent/booth-app-update-ed25519.pem')

if (!fs.existsSync(KEY)) throw new Error(`서명 키가 없습니다: ${KEY}`)
const privateKey = crypto.createPrivateKey(fs.readFileSync(KEY))
const publicPem = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString().trim()
if (!fs.readFileSync(path.join(here, 'app/updater.js'), 'utf8').includes(publicPem)) throw new Error('서명 키와 app/updater.js 의 공개 키가 다릅니다')

// 버전
let version = readTestVersion()
const arg = process.argv[2]
if (arg !== '--keep') {
  const [a, b, c] = version.split('.').map(Number)
  version = arg && /^\d+\.\d+\.\d+$/.test(arg) ? arg : `${a}.${b}.${c + 1}`
  writeTestVersion(version)
}

const files = testAppFiles(version)
// 문법 검사 — 깨진 코드를 배포하지 않는다(기기도 한 번 더 본다)
for (const [name] of files) {
  if (/\.(c?js)$/.test(name)) {
    const rel = name === 'bridge.cjs' ? '../booth-camera-bridge/bridge.cjs' : `app/${name}`
    execFileSync(process.execPath, ['--check', path.join(here, rel)])
  }
}
if (/[\\/]/.test(files.map(([n]) => n).join(''))) throw new Error('파일 이름에 경로가 들어 있음')
for (const [name, buf] of files) {
  if (/\.(dll|exe|zip)$/i.test(name)) throw new Error(`공개 묶음에 넣으면 안 되는 파일: ${name}`)
  if (buf.length > 4 * 1024 * 1024) throw new Error(`너무 큰 파일: ${name}`)
}

const bundle = Buffer.from(JSON.stringify({ version, files: Object.fromEntries(files.map(([n, b]) => [n, b.toString('base64')])) }))
const bundleName = `app-${version}.json`
fs.mkdirSync(OUT, { recursive: true })
for (const f of fs.readdirSync(OUT)) if (/^app-.*\.json$/.test(f)) fs.rmSync(path.join(OUT, f))
fs.writeFileSync(path.join(OUT, bundleName), bundle)
const payload = JSON.stringify({
  version,
  bundle: `/${TEST_CHANNEL_DIR}/${bundleName}`,
  sha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  size: bundle.length,
  publishedAt: new Date().toISOString(),
})
const signature = crypto.sign(null, Buffer.from(payload), privateKey).toString('base64')
fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify({ payload, signature }, null, 2) + '\n')

// 설치 파일도 같은 버전으로(release/, 공개 폴더 아님 — 캐논 EDSDK 가 들어 있다)
execFileSync(process.execPath, [path.join(here, 'build-test-setup.mjs')], { stdio: 'inherit' })
// 웹에서 받게(/boothtest — 비공개 버킷, 비밀번호). 실패해도 업데이트 묶음은 그대로 쓴다
try { execFileSync(process.execPath, [path.join(here, 'upload-test-setup.mjs')], { stdio: 'inherit' }) }
catch { console.warn('※ 설치 파일 올리기 실패 — node tools/booth-app/upload-test-setup.mjs 로 다시') }

console.log(`포토부스 테스트 v${version} 준비 완료 → public/${TEST_CHANNEL_DIR}/ (${(bundle.length / 1024).toFixed(0)} KB)`)
console.log(`이제 git add tools/booth-app public/${TEST_CHANNEL_DIR} && git commit && git push (main)`)
