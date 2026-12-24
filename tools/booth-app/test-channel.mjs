// 「포토부스 테스트」 전용 업데이트 채널 — 보통 포토부스 앱(public/booth-app)과 따로 간다(2026-12-25 사용자 「자동 업데이트 붙여줘」).
//   주소 https://www.acscent.co.kr/booth-app-test/latest.json · 서명 키는 보통 앱과 같은 배포 키(app/updater.js 공개 키)
//   버전은 보통 앱과 다른 줄(2.x)로 센다 — 앱 코드 파일은 같고(app-files.mjs), package.json 의 version 만 이 값으로 바꿔 넣는다.
//   설치 파일(build-test-setup.mjs)과 배포(publish-test.mjs)가 같이 쓴다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_FILES } from './app-files.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
export const TEST_CHANNEL_DIR = 'booth-app-test'
export const TEST_UPDATE_URL = `https://www.acscent.co.kr/${TEST_CHANNEL_DIR}/latest.json`
const VERSION_FILE = path.join(here, 'test-version.json')

export function readTestVersion() {
  const v = JSON.parse(fs.readFileSync(VERSION_FILE, 'utf8')).version
  if (!/^\d+\.\d+\.\d+$/.test(v)) throw new Error(`test-version.json 버전이 이상함: ${v}`)
  return v
}
export function writeTestVersion(v) {
  fs.writeFileSync(VERSION_FILE, JSON.stringify({ version: v }, null, 2) + '\n')
}

/** 앱 코드 파일 [이름, Buffer] — package.json 은 테스트 채널 버전으로 */
export function testAppFiles(version) {
  return APP_FILES.map(([name, rel]) => {
    let buf = fs.readFileSync(path.join(here, rel))
    if (name === 'package.json') {
      const pkg = JSON.parse(buf.toString('utf8'))
      pkg.version = version
      buf = Buffer.from(JSON.stringify(pkg, null, 2) + '\n')
    }
    return [name, buf]
  })
}
