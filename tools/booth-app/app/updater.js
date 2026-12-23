/**
 * 포토부스 앱 자동 업데이트 — 앱 코드(resources/app)만 바꾼다. Electron 런타임 · 캐논 EDSDK 는 그대로.
 *
 * 우리 사이트의 latest.json(tools/booth-app/publish.mjs 가 public/booth-app 에 올린다)을 보고,
 * 지금보다 새 버전이면 묶음(app-<버전>.json)을 받아 파일을 바꾼다. 그다음 앱을 다시 켜는 것은 main.js 가 한다.
 *
 * 안전장치
 *   - latest.json 은 우리 배포 키(ed25519, 저장소 밖 ~/.config/acscent)로 서명한 것만 믿는다 → 사이트 파일이 바뀌어도 남의 코드가 돌지 않는다
 *   - 묶음은 서명된 sha256 과 같아야 한다
 *   - 새 코드는 문법 검사(node --check)를 통과해야 깐다. 바꾸기 전 파일은 app.prev 에 둔다(바꾸다 실패하면 되돌린다)
 *
 * Electron 버전에 기대지 않게 Node 기본 모듈(https · crypto)만 쓴다 — NEANDER 런타임이 오래된 것일 수 있다.
 */
const crypto = require('crypto')
const fs = require('fs')
const https = require('https')
const http = require('http')
const path = require('path')
const { spawnSync } = require('child_process')

const DEFAULT_UPDATE_URL = 'https://www.acscent.co.kr/booth-app/latest.json'

/** 배포 키의 공개 키 — publish.mjs 가 서명할 때 이 값과 맞는지 확인한다 */
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAtHyzRncabCqMN8d0EzQSRL+2s0s7yaLuIDWxTEoSHSo=
-----END PUBLIC KEY-----
`

/** 1.2.3 비교 — a 가 크면 양수 */
function compareVersion(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0)
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}

/** 주소에서 바이트를 받는다(리다이렉트 3번까지 · 캐시 안 씀) */
function get(url, timeoutMs, redirects = 3) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http
    const req = mod.get(url, { headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache', 'User-Agent': 'acscent-booth-app' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume()
        resolve(get(new URL(res.headers.location, url).toString(), timeoutMs, redirects - 1))
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`HTTP ${res.statusCode} ${url}`))
        return
      }
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
      res.on('error', reject)
    })
    req.setTimeout(timeoutMs, () => req.destroy(new Error(`시간 초과 ${url}`)))
    req.on('error', reject)
  })
}

/**
 * 새 버전이 있으면 받아 둔다 — { version, files: { 이름: Buffer } } · 없으면 null
 * latest.json = { payload: "<JSON 문자열>", signature: "<base64>" }
 * payload = { version, bundle: "/booth-app/app-<버전>.json", sha256, size, publishedAt }
 */
async function check({ currentVersion, updateUrl = DEFAULT_UPDATE_URL, timeoutMs = 8000 }) {
  const latest = JSON.parse((await get(updateUrl, timeoutMs)).toString('utf8'))
  if (typeof latest.payload !== 'string' || typeof latest.signature !== 'string') throw new Error('latest.json 형식이 다름')
  const ok = crypto.verify(null, Buffer.from(latest.payload, 'utf8'), crypto.createPublicKey(PUBLIC_KEY), Buffer.from(latest.signature, 'base64'))
  if (!ok) throw new Error('latest.json 서명이 맞지 않음 — 받지 않음')
  const info = JSON.parse(latest.payload)
  if (compareVersion(info.version, currentVersion) <= 0) return null

  const bundleBuf = await get(new URL(info.bundle, updateUrl).toString(), Math.max(timeoutMs, 30000))
  const sha = crypto.createHash('sha256').update(bundleBuf).digest('hex')
  if (sha !== info.sha256) throw new Error(`묶음 sha256 이 다름 (${sha.slice(0, 12)}…)`)
  const bundle = JSON.parse(bundleBuf.toString('utf8'))
  if (bundle.version !== info.version || !bundle.files || typeof bundle.files !== 'object') throw new Error('묶음 내용이 다름')
  const files = {}
  for (const [name, b64] of Object.entries(bundle.files)) {
    if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.')) throw new Error(`이상한 파일 이름: ${name}`)
    files[name] = Buffer.from(b64, 'base64')
  }
  if (!files['main.js'] || !files['package.json']) throw new Error('묶음에 main.js · package.json 이 없음')
  return { version: info.version, files }
}

/** 받아 둔 새 버전을 resources/app 에 깐다 — 실패하면 예전 파일로 되돌리고 throw */
function apply(update, appDir) {
  const parent = path.dirname(appDir)
  const next = path.join(parent, 'app.next')
  const prev = path.join(parent, 'app.prev')
  fs.rmSync(next, { recursive: true, force: true })
  fs.mkdirSync(next, { recursive: true })
  for (const [name, buf] of Object.entries(update.files)) fs.writeFileSync(path.join(next, name), buf)

  // 새 코드 문법 검사 — 깨진 main.js 를 깔면 부스가 아예 안 뜬다
  for (const name of Object.keys(update.files)) {
    if (!/\.(c?js)$/.test(name)) continue
    const r = spawnSync(process.execPath, ['--check', path.join(next, name)], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      windowsHide: true,
      timeout: 20000,
    })
    if (r.status !== 0) throw new Error(`새 버전 ${name} 문법 오류: ${String(r.stderr || r.error || '').slice(0, 200)}`)
  }
  JSON.parse(update.files['package.json'].toString('utf8'))

  // 지금 파일을 app.prev 로 — 되돌릴 때 쓴다
  fs.rmSync(prev, { recursive: true, force: true })
  fs.mkdirSync(prev, { recursive: true })
  for (const name of fs.readdirSync(appDir)) {
    const src = path.join(appDir, name)
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(prev, name))
  }
  try {
    for (const name of Object.keys(update.files)) fs.copyFileSync(path.join(next, name), path.join(appDir, name))
  } catch (e) {
    for (const name of fs.readdirSync(prev)) {
      try {
        fs.copyFileSync(path.join(prev, name), path.join(appDir, name))
      } catch {
        /* 되돌리기 — 할 수 있는 만큼 */
      }
    }
    throw e
  }
  fs.rmSync(next, { recursive: true, force: true })
}

/** 지금 화면 주소의 배포 번호(Vercel ?dpl=dpl_…) — 없으면(개발 서버) '' */
async function deployIdOf(url, timeoutMs = 8000) {
  const html = (await get(url, timeoutMs)).toString('utf8')
  return (html.match(/dpl=(dpl_[A-Za-z0-9]+)/) || [])[1] || ''
}

module.exports = { check, apply, deployIdOf, compareVersion, DEFAULT_UPDATE_URL }
