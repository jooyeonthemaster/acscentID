// 앱 폴더(resources\app 에 들어갈 것) 만들기 — 설치 파일(build.mjs)과 업데이트 묶음(publish.mjs)이 같이 쓴다 (2026-12-20)
//   main.js 는 esbuild 로 한 파일로(server · remote · updater · qrcode · supabase-js 포함, electron 만 밖)
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readEnv, REMOTE_PAGE } from './env.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../..')

export function stageApp(app) {
  fs.mkdirSync(app, { recursive: true })
  execFileSync(path.join(repo, 'node_modules/.bin/esbuild'), [
    path.join(here, 'app/main.js'), '--bundle', '--platform=node', '--target=node20', '--format=cjs',
    '--external:electron', `--outfile=${path.join(app, 'main.js')}`, '--log-level=warning',
  ], { stdio: 'inherit' })
  for (const f of ['package.json', 'signage.ico', 'jimfflex-signage.ico']) fs.copyFileSync(path.join(here, 'app', f), path.join(app, f))
  fs.cpSync(path.join(here, 'app/web'), path.join(app, 'web'), { recursive: true })
  // 다른 와이파이에서 다루기 — 공개 키(anon)와 원격 페이지 주소만. 서비스 키는 넣지 않는다
  const env = readEnv()
  fs.writeFileSync(path.join(app, 'remote-config.json'), JSON.stringify({ url: env.url, anon: env.anon, page: REMOTE_PAGE }, null, 1))
  for (const must of ['main.js', 'web/control.html', 'web/player.html', 'web/thumb.html']) {
    if (!fs.existsSync(path.join(app, must))) throw new Error('묶음에 빠졌습니다: ' + must)
  }
  const bundled = fs.readFileSync(path.join(app, 'main.js'), 'utf8')
  if (/require\(["']\.\/(server|remote|updater)["']\)|require\(["']qrcode/.test(bundled)) throw new Error('main.js 가 한 파일로 묶이지 않았습니다')
  if (env.service && bundled.includes(env.service)) throw new Error('서비스 키가 앱에 들어갔습니다')
  execFileSync(process.execPath, ['--check', path.join(app, 'main.js')])
  return JSON.parse(fs.readFileSync(path.join(app, 'package.json'), 'utf8')).version
}

/** 앱 폴더 안 파일 목록(상대 경로, / 구분) */
export function listFiles(dir, base = dir) {
  const out = []
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) out.push(...listFiles(p, base))
    else out.push(path.relative(base, p).split(path.sep).join('/'))
  }
  return out.sort()
}
