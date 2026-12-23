// 사이니지 앱 업데이트 — 앱 코드(resources/app)만 바꾼다. Electron 런타임 · 올린 사진 · 영상(userdata)은 그대로. (2026-12-20)
//
// 원격 페이지(acscent-signage.vercel.app)의 /update/latest.json 을 보고, 지금보다 새 버전이면 묶음(app-<버전>.json)을 받아 파일을 바꾼다.
// 다시 켜는 것은 main.js 가 한다. 묶음은 tools/signage-app/publish.mjs 가 만든다.
//
// 안전장치
//   - latest.json 은 우리 배포 키(ed25519, 저장소 밖 ~/.config/acscent — 포토부스 앱과 같은 키)로 서명한 것만 믿는다
//   - 서명한 내용에 app: 'acscent-signage' 가 있어야 한다(포토부스 앱 묶음을 잘못 받지 않게)
//   - 묶음은 서명된 sha256 과 같아야 하고, 새 main.js 는 문법 검사(node --check)를 통과해야 깐다
//   - 바꾸기 전 파일은 resources/app.prev 에 둔다(바꾸다 실패하면 되돌린다)
'use strict'
const crypto = require('crypto')
const fs = require('fs')
const https = require('https')
const http = require('http')
const path = require('path')
const { spawnSync } = require('child_process')

const APP_ID = 'acscent-signage'
const DEFAULT_UPDATE_URL = 'https://acscent-signage.vercel.app/update/latest.json'
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAtHyzRncabCqMN8d0EzQSRL+2s0s7yaLuIDWxTEoSHSo=
-----END PUBLIC KEY-----
`
// 묶음 안 파일 이름 — 앱 폴더 바로 아래 또는 web/ 아래만
const SAFE_NAME = /^(web\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/

function compareVersion(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0)
  const pb = String(b).split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0)
    if (d) return d
  }
  return 0
}

// main 이 크롬 네트워크(net.fetch)를 넣어 주면 그걸로 — 회사 · 행사장 망의 프록시 · 보안 인증서를 브라우저처럼 탄다 (2026-12-23)
let fetchImpl = null
function setFetch(f) {
  fetchImpl = f
}
async function getVia(url, timeoutMs) {
  let r
  try {
    r = await fetchImpl(url, { headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache', 'User-Agent': 'acscent-signage-app' }, signal: AbortSignal.timeout(timeoutMs) })
  } catch (e) {
    throw new Error(e && e.name === 'TimeoutError' ? '업데이트 서버가 답이 없습니다(인터넷 확인)' : '업데이트 서버에 닿지 못했습니다(인터넷 확인)')
  }
  if (r.status !== 200) throw new Error(r.status === 404 ? '업데이트 파일을 찾지 못했습니다(잠시 뒤 다시)' : `업데이트 서버가 지금 답을 못 합니다(${r.status})`)
  return Buffer.from(await r.arrayBuffer())
}

function get(url, timeoutMs, redirects = 3) {
  if (fetchImpl) return getVia(url, timeoutMs)
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http
    const req = mod.get(url, { headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache', 'User-Agent': 'acscent-signage-app' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects > 0) {
        res.resume()
        resolve(get(new URL(res.headers.location, url).toString(), timeoutMs, redirects - 1))
        return
      }
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(res.statusCode === 404 ? '업데이트 파일을 찾지 못했습니다(잠시 뒤 다시)' : `업데이트 서버가 지금 답을 못 합니다(${res.statusCode})`))
        return
      }
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
      res.on('error', reject)
    })
    req.setTimeout(timeoutMs, () => req.destroy(new Error('업데이트 서버가 답이 없습니다(인터넷 확인)')))
    req.on('error', (e) =>
      reject(
        ['ENOTFOUND', 'EAI_AGAIN', 'ENETUNREACH', 'EHOSTUNREACH'].includes(e.code) ? new Error('인터넷에 연결되어 있지 않습니다')
        : ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EPIPE'].includes(e.code) ? new Error('업데이트 서버에 닿지 못했습니다(잠시 뒤 다시)')
        : e,
      ),
    )
  })
}

/** 서명된 최신 버전 정보 — { version, bundle, sha256, size, publishedAt } */
async function latest({ updateUrl = DEFAULT_UPDATE_URL, timeoutMs = 8000 } = {}) {
  let j
  try {
    j = JSON.parse((await get(updateUrl + (updateUrl.includes('?') ? '&' : '?') + 't=' + Date.now(), timeoutMs)).toString('utf8'))
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error('업데이트 정보를 읽지 못했습니다(인터넷 로그인 화면에 걸렸을 수 있어요)')
    throw e
  }
  if (typeof j.payload !== 'string' || typeof j.signature !== 'string') throw new Error('업데이트 정보 형식이 다릅니다')
  const ok = crypto.verify(null, Buffer.from(j.payload, 'utf8'), crypto.createPublicKey(PUBLIC_KEY), Buffer.from(j.signature, 'base64'))
  if (!ok) throw new Error('업데이트 서명이 맞지 않아 받지 않습니다')
  const info = JSON.parse(j.payload)
  if (info.app !== APP_ID) throw new Error('다른 앱의 업데이트입니다')
  return info
}

/** 묶음을 받아 확인 — { version, files: { 'main.js': Buffer, 'web/player.html': Buffer, … } } */
async function download(info, { updateUrl = DEFAULT_UPDATE_URL, timeoutMs = 60000 } = {}) {
  const buf = await get(new URL(info.bundle, updateUrl).toString(), timeoutMs)
  const sha = crypto.createHash('sha256').update(buf).digest('hex')
  if (sha !== info.sha256) throw new Error('받은 파일이 깨졌습니다(다시 해 보세요)')
  let bundle
  try {
    bundle = JSON.parse(buf.toString('utf8'))
  } catch {
    throw new Error('받은 파일을 읽지 못했습니다(다시 해 보세요)')
  }
  if (bundle.app !== APP_ID || bundle.version !== info.version || !bundle.files || typeof bundle.files !== 'object') throw new Error('묶음 내용이 다릅니다')
  const files = {}
  for (const [name, b64] of Object.entries(bundle.files)) {
    if (!SAFE_NAME.test(name)) throw new Error(`이상한 파일 이름: ${name}`)
    files[name] = Buffer.from(b64, 'base64')
  }
  for (const must of ['main.js', 'package.json', 'web/player.html', 'web/control.html']) if (!files[must]) throw new Error(`묶음에 ${must} 이 없습니다`)
  if (JSON.parse(files['package.json'].toString('utf8')).version !== info.version) throw new Error('묶음 버전이 다릅니다')
  return { version: info.version, files }
}

function copyDir(src, dst) {
  fs.rmSync(dst, { recursive: true, force: true })
  fs.cpSync(src, dst, { recursive: true })
}

/** 받은 새 버전을 앱 폴더에 깐다 — 실패하면 예전 파일로 되돌리고 throw */
function apply(update, appDir) {
  const parent = path.dirname(appDir)
  const next = path.join(parent, 'app.next')
  const prev = path.join(parent, 'app.prev')
  fs.rmSync(next, { recursive: true, force: true })
  for (const [name, buf] of Object.entries(update.files)) {
    const p = path.join(next, name)
    fs.mkdirSync(path.dirname(p), { recursive: true })
    fs.writeFileSync(p, buf)
  }
  // 깨진 main.js 를 깔면 사이니지가 아예 안 뜬다
  const r = spawnSync(process.execPath, ['--check', path.join(next, 'main.js')], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    windowsHide: true,
    timeout: 30000,
  })
  if (r.status !== 0) throw new Error(`새 버전 문법 오류: ${String(r.stderr || r.error || '').slice(0, 200)}`)

  copyDir(appDir, prev)
  try {
    fs.cpSync(next, appDir, { recursive: true, force: true })
  } catch (e) {
    try {
      fs.cpSync(prev, appDir, { recursive: true, force: true })
    } catch {}
    throw e
  }
  fs.rmSync(next, { recursive: true, force: true })
}

module.exports = { latest, download, apply, compareVersion, setFetch, DEFAULT_UPDATE_URL, APP_ID }
