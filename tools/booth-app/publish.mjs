// 포토부스 앱(윈도우) 새 버전 배포 — 자동 업데이트 묶음을 public/booth-app 에 만들고 설치 파일도 새로 만든다.
// 그다음 git commit · push(main) 하면 Vercel 배포 뒤, 기기들이 켤 때 · 켜져 있으면 30분 안에(손님이 없을 때) 스스로 업데이트한다.
//
//   node tools/booth-app/publish.mjs          버전을 하나 올려(1.1.0 → 1.1.1) 배포
//   node tools/booth-app/publish.mjs 1.2.0    버전을 정해서
//   node tools/booth-app/publish.mjs --keep   지금 버전(app/package.json) 그대로
//
// 서명 키(ed25519)는 저장소 밖 ~/.config/acscent/booth-app-update-ed25519.pem (ACSCENT_BOOTH_UPDATE_KEY 로 바꿀 수 있다).
// 기기는 app/updater.js 의 공개 키로 확인한다 — 키를 잃으면 기기마다 설치 파일을 다시 돌려야 한다(백업할 것).
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { APP_FILES } from './app-files.mjs'

// 롯데시네마 cine SALON 행사 중(2026-12-31 ~ 2027-01-10, 한국 시간)에는 새 앱을 내지 않는다 — 무인 부스가 밤에 스스로 업데이트한다(2026-12-30).
//   꼭 내야 하면 사용자에게 먼저 허락을 받고 LOTTE_PUSH_OK=1 node tools/booth-app/publish.mjs …
{
  const today = Number(new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).replaceAll('-', ''))
  if (today >= 20261231 && today <= 20270110 && process.env.LOTTE_PUSH_OK !== '1') {
    console.error('✋ 롯데시네마 cine SALON 행사 중(12/31~1/10)이라 새 앱을 내지 않아요. 꼭 필요하면 사용자 허락 뒤 LOTTE_PUSH_OK=1 로.')
    process.exit(1)
  }
}

const here = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(here, '../../public/booth-app')
const KEY = process.env.ACSCENT_BOOTH_UPDATE_KEY || path.join(os.homedir(), '.config/acscent/booth-app-update-ed25519.pem')

if (!fs.existsSync(KEY)) throw new Error(`서명 키가 없습니다: ${KEY}`)
const privateKey = crypto.createPrivateKey(fs.readFileSync(KEY))
const publicPem = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString().trim()
const updaterSrc = fs.readFileSync(path.join(here, 'app/updater.js'), 'utf8')
if (!updaterSrc.includes(publicPem)) throw new Error('서명 키와 app/updater.js 의 공개 키가 다릅니다 — 기기가 받지 않습니다')

// 버전
const pkgPath = path.join(here, 'app/package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const arg = process.argv[2]
if (arg !== '--keep') {
  const [a, b, c] = pkg.version.split('.').map(Number)
  pkg.version = arg && /^\d+\.\d+\.\d+$/.test(arg) ? arg : `${a}.${b}.${c + 1}`
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
}
const version = pkg.version

// 문법 검사 — 깨진 코드를 배포하지 않는다(기기도 한 번 더 본다)
for (const [name, rel] of APP_FILES) {
  if (/\.(c?js)$/.test(name)) execFileSync(process.execPath, ['--check', path.join(here, rel)])
}

// 묶음 · latest.json
const files = Object.fromEntries(APP_FILES.map(([name, rel]) => [name, fs.readFileSync(path.join(here, rel)).toString('base64')]))
const bundle = Buffer.from(JSON.stringify({ version, files }))
const bundleName = `app-${version}.json`
fs.mkdirSync(OUT, { recursive: true })
for (const f of fs.readdirSync(OUT)) if (/^app-.*\.json$/.test(f)) fs.rmSync(path.join(OUT, f))
fs.writeFileSync(path.join(OUT, bundleName), bundle)
const payload = JSON.stringify({
  version,
  bundle: `/booth-app/${bundleName}`,
  sha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  size: bundle.length,
  publishedAt: new Date().toISOString(),
})
const signature = crypto.sign(null, Buffer.from(payload), privateKey).toString('base64')
fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify({ payload, signature }, null, 2) + '\n')

// 설치 파일도 같은 버전으로
execFileSync(process.execPath, [path.join(here, 'build-installer.mjs')], { stdio: 'inherit' })
// 윈도우 키오스크 설치 파일(웹에서 받아 까는 것)도 — 공개 키 · 최소 버전이 들어 있다
execFileSync(process.execPath, [path.join(here, 'build-kiosk-setup.mjs')], { stdio: 'inherit' })

console.log(`v${version} 준비 완료 → public/booth-app/ (${(bundle.length / 1024).toFixed(0)} KB)`)
console.log('이제 git add tools/booth-app tools/booth-camera-bridge public/booth-app && git commit && git push')
