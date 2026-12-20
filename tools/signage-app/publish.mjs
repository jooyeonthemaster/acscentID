// 사이니지 앱 새 버전 배포 — 업데이트 묶음을 만들어 원격 페이지(acscent-signage.vercel.app/update)에 올리고 설치 파일도 새로 만든다 (2026-12-20)
//
//   node tools/signage-app/publish.mjs                  버전 하나 올려(1.2.0 → 1.2.1) 묶음 · 설치 파일만 만듦
//   node tools/signage-app/publish.mjs 1.3.0            버전을 정해서
//   node tools/signage-app/publish.mjs --keep           지금 버전(app/package.json) 그대로
//   … --deploy                                          원격 페이지까지 운영 배포(이때부터 기기가 받아 감)
//   … --out <폴더>                                      설치 파일을 그 폴더에도 복사
//
// 기기는 켤 때 · 새벽 3~5시에 스스로, 관리자 창 「최신 버전으로 업데이트」는 바로 받는다.
// 서명 키(ed25519)는 포토부스 앱과 같은 ~/.config/acscent/booth-app-update-ed25519.pem (ACSCENT_BOOTH_UPDATE_KEY 로 바꿀 수 있다).
// 기기는 app/updater.js 의 공개 키로 확인한다 — 키를 잃으면 기기마다 설치 파일을 다시 돌려야 한다(백업할 것).
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { stageApp, listFiles } from './stage-app.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(here, 'remote-web/update')
const KEY = process.env.ACSCENT_BOOTH_UPDATE_KEY || path.join(os.homedir(), '.config/acscent/booth-app-update-ed25519.pem')
const argv = process.argv.slice(2)
const opt = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined }

if (!fs.existsSync(KEY)) throw new Error(`서명 키가 없습니다: ${KEY}`)
const privateKey = crypto.createPrivateKey(fs.readFileSync(KEY))
const publicPem = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }).toString().trim()
if (!fs.readFileSync(path.join(here, 'app/updater.js'), 'utf8').includes(publicPem)) throw new Error('서명 키와 app/updater.js 의 공개 키가 다릅니다 — 기기가 받지 않습니다')

// 버전
const pkgPath = path.join(here, 'app/package.json')
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
const want = argv.find((a) => /^\d+\.\d+\.\d+$/.test(a))
if (!argv.includes('--keep')) {
  const [a, b, c] = pkg.version.split('.').map(Number)
  pkg.version = want || `${a}.${b}.${c + 1}`
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
}
const version = pkg.version

// 묶음 — 설치 파일에 들어가는 앱 폴더와 같은 것
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'acscent-signage-pub-'))
const appDir = path.join(stage, 'app')
if (stageApp(appDir) !== version) throw new Error('버전이 맞지 않습니다')
const files = Object.fromEntries(listFiles(appDir).map((rel) => [rel, fs.readFileSync(path.join(appDir, rel)).toString('base64')]))
const bundle = Buffer.from(JSON.stringify({ app: 'acscent-signage', version, files }))
const bundleName = `app-${version}.json`
fs.mkdirSync(OUT, { recursive: true })
for (const f of fs.readdirSync(OUT)) if (/^app-.*\.json$/.test(f)) fs.rmSync(path.join(OUT, f))
fs.writeFileSync(path.join(OUT, bundleName), bundle)
const payload = JSON.stringify({
  app: 'acscent-signage',
  version,
  bundle: `/update/${bundleName}`,
  sha256: crypto.createHash('sha256').update(bundle).digest('hex'),
  size: bundle.length,
  publishedAt: new Date().toISOString(),
})
const signature = crypto.sign(null, Buffer.from(payload), privateKey).toString('base64')
fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify({ payload, signature }, null, 2) + '\n')
fs.rmSync(stage, { recursive: true, force: true })
console.log(`업데이트 묶음 v${version} → remote-web/update/ (${(bundle.length / 1024).toFixed(0)} KB · 파일 ${Object.keys(files).length}개)`)

// 설치 파일도 같은 버전으로
execFileSync(process.execPath, [path.join(here, 'build.mjs'), ...(opt('--out') ? ['--out', opt('--out')] : [])], { stdio: 'inherit' })
if (argv.includes('--deploy')) execFileSync(process.execPath, [path.join(here, 'build-remote.mjs'), '--deploy'], { stdio: 'inherit' })
else console.log('기기에 내보내려면: node tools/signage-app/build-remote.mjs --deploy (또는 이 명령에 --deploy)')
