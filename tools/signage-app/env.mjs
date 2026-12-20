// 저장소 .env.local 에서 Supabase 주소 · 키를 읽는다(값은 찍지 않는다). 공개 키(anon)는 앱 · 원격 페이지에, 서비스 키는 Vercel 환경 변수에만.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const REMOTE_PAGE = 'https://acscent-signage.vercel.app'
export function readEnv() {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env.local')
  const env = {}
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim())
    if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '')
  }
  const out = { url: env.NEXT_PUBLIC_SUPABASE_URL, anon: env.NEXT_PUBLIC_SUPABASE_ANON_KEY, service: env.SUPABASE_SERVICE_ROLE_KEY }
  for (const [k, v] of Object.entries(out)) if (!v) throw new Error(`.env.local 에 ${k} 값이 없습니다`)
  return out
}
