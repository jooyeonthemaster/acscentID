// 사이니지 원격 페이지 만들기 · 올리기 (2026-12-20)
//   node tools/signage-app/build-remote.mjs            →  tools/signage-app/remote-web/dist (정적 페이지 + /api/relay 함수)
//   node tools/signage-app/build-remote.mjs --deploy   →  위 폴더를 Vercel 프로젝트 acscent-signage 로 운영 배포
//   remote-web/update(publish.mjs 가 만든 앱 업데이트 묶음)도 /update 로 같이 올라간다
//
// 화면은 사이니지 앱의 제어판(app/web/control.html)을 그대로 쓰고, window.SG_REMOTE 만 넣어 실시간 채널로 오가게 한다.
// 공개 키(anon)만 페이지에 들어간다. 서비스 키는 Vercel 환경 변수 SUPABASE_SERVICE_ROLE_KEY(relay 함수)에만.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readEnv } from './env.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../..')
const dist = path.join(here, 'remote-web/dist')
const env = readEnv()

fs.rmSync(dist, { recursive: true, force: true })
fs.mkdirSync(path.join(dist, 'api'), { recursive: true })
// supabase-js 를 브라우저용 한 파일로(window.supabase)
fs.writeFileSync(path.join(dist, '_sb-entry.js'), "export { createClient } from '@supabase/supabase-js'\n")
execFileSync(path.join(repo, 'node_modules/.bin/esbuild'), [
  path.join(dist, '_sb-entry.js'), '--bundle', '--minify', '--format=iife', '--global-name=supabase', '--platform=browser', '--target=es2020',
  `--outfile=${path.join(dist, 'sb.js')}`, '--log-level=warning',
], { stdio: 'inherit', cwd: repo, env: { ...process.env, NODE_PATH: path.join(repo, 'node_modules') } })
fs.rmSync(path.join(dist, '_sb-entry.js'))

// 상대 경로 — jimfflex.vercel.app/signage/ 처럼 앞에 경로가 붙어 프록시돼도 돈다(끝 슬래시 필요)
const cfg = { url: env.url, anon: env.anon, relay: 'api/relay' }
let html = fs.readFileSync(path.join(here, 'app/web/control.html'), 'utf8')
const inject = `<script src="sb.js"></script>\n<script>window.SG_REMOTE = ${JSON.stringify(cfg)}</script>\n<script>`
if (html.split('<script>').length !== 2) throw new Error('control.html 의 <script> 가 하나가 아닙니다')
html = html.replace('<script>', inject).replace('<title>ACSCENT 사이니지 제어</title>', '<title>ACSCENT 사이니지 원격</title>')
fs.writeFileSync(path.join(dist, 'index.html'), html)
fs.copyFileSync(path.join(here, 'remote-web/api/relay.js'), path.join(dist, 'api/relay.js'))
// 앱 업데이트 묶음(publish.mjs 가 만든 것) — 기기가 /update/latest.json 을 본다
if (fs.existsSync(path.join(here, 'remote-web/update/latest.json'))) fs.cpSync(path.join(here, 'remote-web/update'), path.join(dist, 'update'), { recursive: true })
else console.log('주의: remote-web/update 가 없습니다 — 기기 업데이트가 「서버 답 404」가 됩니다(publish.mjs 먼저)')
// 설치 파일 내려받기 — /download/ACSCENT-Signage-Setup.cmd (build.mjs · publish.mjs 가 만든 것. Electron 런타임은 설치 때 인터넷으로)
if (fs.existsSync(path.join(here, 'release/ACSCENT-Signage-Setup.cmd'))) {
  fs.mkdirSync(path.join(dist, 'download'), { recursive: true })
  fs.copyFileSync(path.join(here, 'release/ACSCENT-Signage-Setup.cmd'), path.join(dist, 'download/ACSCENT-Signage-Setup.cmd'))
}
fs.writeFileSync(path.join(dist, 'package.json'), JSON.stringify({ name: 'acscent-signage', private: true }, null, 2))
fs.writeFileSync(
  path.join(dist, 'vercel.json'),
  JSON.stringify({
    // 우회 연결 — PC 가 쪽지를 최대 20초 기다렸다 가져간다
    functions: { 'api/relay.js': { maxDuration: 30 } },
    headers: [
      // 액자(iframe)는 같은 출처와 JIMFFLEX 관리자 페이지(jimfflex.vercel.app/admin, /signage/ 로 프록시)에서만
      { source: '/(.*)', headers: [{ key: 'Cache-Control', value: 'no-cache' }, { key: 'X-Frame-Options', value: 'SAMEORIGIN' }, { key: 'Content-Security-Policy', value: "frame-ancestors 'self' https://jimfflex.vercel.app" }, { key: 'Referrer-Policy', value: 'no-referrer' }] },
      { source: '/download/(.*)', headers: [{ key: 'Content-Type', value: 'application/octet-stream' }, { key: 'Content-Disposition', value: 'attachment; filename="ACSCENT-Signage-Setup.cmd"' }] },
    ],
  }, null, 2),
)
console.log('원격 페이지 →', dist)

if (process.argv.includes('--deploy')) {
  const vercel = fs.existsSync(path.join(process.env.HOME, '.npm-global/bin/vercel')) ? path.join(process.env.HOME, '.npm-global/bin/vercel') : 'vercel'
  // 처음 한 번: 프로젝트 잇기 + 환경 변수(서비스 키는 화면에 찍지 않고 표준 입력으로)
  const linked = fs.existsSync(path.join(here, 'remote-web/.vercel/project.json'))
  if (linked) fs.cpSync(path.join(here, 'remote-web/.vercel'), path.join(dist, '.vercel'), { recursive: true })
  else {
    execFileSync(vercel, ['link', '--yes', '--project', 'acscent-signage'], { cwd: dist, stdio: 'inherit' })
    for (const [k, v] of [['SUPABASE_URL', env.url], ['SUPABASE_SERVICE_ROLE_KEY', env.service]]) {
      execFileSync(vercel, ['env', 'add', k, 'production'], { cwd: dist, input: v, stdio: ['pipe', 'ignore', 'inherit'] })
    }
    fs.cpSync(path.join(dist, '.vercel'), path.join(here, 'remote-web/.vercel'), { recursive: true })
  }
  execFileSync(vercel, ['deploy', '--prod', '--yes'], { cwd: dist, stdio: 'inherit' })
}
