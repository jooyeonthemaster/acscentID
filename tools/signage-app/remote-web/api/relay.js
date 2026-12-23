// 사이니지 원격 — 저장소 서명만 하는 작은 함수 (Vercel, 2026-12-20)
//   원격 페이지가 올릴 조각의 서명 주소를 받고, 사이니지 PC 가 받아 갈 서명 주소를 받고, 다 받으면 지운다.
//   서비스 키는 여기(Vercel 환경 변수)에만 있다. 경로는 늘 in/<방 sha256>/ 아래 — 방 이름(원격 코드의 sha256)을 모르면 남의 것을 못 건드린다.
// 우회 연결(2026-12-23) — 행사장 망이 실시간 연결(웹소켓)을 막으면 PC 는 여기로만 오간다(보통 HTTPS)
//   mb-put : 원격 페이지 → PC 쪽지 한 장(mb/<방>/ 에 넣음) · mb-take : PC 가 최대 20초 기다리며 쪽지를 가져가고 지움
//   diag   : PC 가 연결 상태를 남긴다(diag/<방>.json) — 현장에 못 갈 때 원인 보기
const U = process.env.SUPABASE_URL
const K = process.env.SUPABASE_SERVICE_ROLE_KEY
const B = 'signage-relay'
const EXT = /\.(jpe?g|png|webp|gif|avif|bmp|mp4|m4v|mov|webm|mkv)$/i
const H = { Authorization: `Bearer ${K}`, apikey: K }
const enc = (p) => p.split('/').map(encodeURIComponent).join('/')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const MB_MAX_AGE = 60e3 // 이보다 오래된 쪽지는 버린다(PC 가 다시 붙었을 때 지난 명령이 한꺼번에 돌지 않게)

async function putJson(p, obj) {
  const r = await fetch(`${U}/storage/v1/object/${B}/${enc(p)}`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', 'x-upsert': 'true', 'cache-control': 'max-age=0' }, body: JSON.stringify(obj) })
  if (!r.ok) throw new Error(`put ${r.status}`)
}
async function listDir(prefix, limit = 50) {
  const r = await fetch(`${U}/storage/v1/object/list/${B}`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix, limit, sortBy: { column: 'name', order: 'asc' } }) })
  if (!r.ok) throw new Error(`list ${r.status}`)
  return (await r.json()).filter((o) => o && o.id && o.name).map((o) => o.name)
}
async function removePaths(paths) {
  if (paths.length) await fetch(`${U}/storage/v1/object/${B}`, { method: 'DELETE', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) })
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST 만' })
  if (!U || !K) return res.status(500).json({ error: '서버 설정이 없습니다' })
  let b = req.body || {}
  if (typeof b === 'string') {
    try {
      b = JSON.parse(b)
    } catch {
      b = {}
    }
  }
  const room = String(b.room || '')
  if (!/^[a-f0-9]{64}$/.test(room)) return res.status(400).json({ error: '방 이름이 맞지 않습니다' })
  const pre = `in/${room}/`
  const okPath = (p) => typeof p === 'string' && p.startsWith(pre) && !p.includes('..') && /^[a-z0-9/._-]+$/i.test(p)
  try {
    if (b.action === 'sign-upload') {
      if (!EXT.test(String(b.name || ''))) return res.status(400).json({ error: '사진(jpg · png · webp · gif) · 영상(mp4 · mov · webm) 만 올릴 수 있습니다' })
      const uid = /^[a-z0-9]{8,40}$/.test(String(b.uid || '')) ? b.uid : Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
      const part = Math.max(0, Math.min(400, Number(b.part) | 0))
      const p = `${pre}${uid}/${String(part).padStart(3, '0')}.part`
      const r = await fetch(`${U}/storage/v1/object/upload/sign/${B}/${enc(p)}`, { method: 'POST', headers: { ...H, 'x-upsert': 'true' } })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.url) throw new Error(j.message || `sign ${r.status}`)
      return res.json({ path: p, uid, url: `${U}/storage/v1${j.url}` })
    }
    if (b.action === 'sign-get') {
      if (!okPath(b.path)) return res.status(400).json({ error: '경로가 맞지 않습니다' })
      const r = await fetch(`${U}/storage/v1/object/sign/${B}/${enc(b.path)}`, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 3600 }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.signedURL) throw new Error(j.message || `get ${r.status}`)
      return res.json({ url: `${U}/storage/v1${j.signedURL}` })
    }
    if (b.action === 'mb-put') {
      const body = JSON.stringify(b.msg || null)
      if (!b.msg || body.length > 64e3) return res.status(400).json({ error: '쪽지가 맞지 않습니다' })
      const name = `${String(Date.now()).padStart(14, '0')}-${Math.random().toString(36).slice(2, 10)}.json`
      await putJson(`mb/${room}/${name}`, { at: Date.now(), msg: b.msg })
      return res.json({ ok: true })
    }
    if (b.action === 'mb-take') {
      const until = Date.now() + Math.max(0, Math.min(20, Number(b.wait) || 0)) * 1000
      for (;;) {
        const names = await listDir(`mb/${room}/`)
        if (names.length) {
          const paths = names.map((n) => `mb/${room}/${n}`)
          const got = await Promise.all(paths.map((p) => fetch(`${U}/storage/v1/object/${B}/${enc(p)}`, { headers: H }).then((r) => (r.ok ? r.json() : null)).catch(() => null)))
          await removePaths(paths)
          const msgs = got.filter((g) => g && g.msg && Date.now() - (g.at || 0) < MB_MAX_AGE).map((g) => g.msg)
          if (msgs.length) return res.json({ msgs })
        }
        if (Date.now() + 1200 > until) return res.json({ msgs: [] })
        await sleep(1000)
      }
    }
    if (b.action === 'diag') {
      const d = b.diag && typeof b.diag === 'object' ? b.diag : {}
      const body = JSON.stringify(d)
      if (body.length > 8e3) return res.status(400).json({ error: '너무 깁니다' })
      await putJson(`diag/${room}.json`, { ...d, savedAt: new Date().toISOString(), ip: String(req.headers['x-forwarded-for'] || '').split(',')[0] })
      return res.json({ ok: true })
    }
    if (b.action === 'remove') {
      const paths = [].concat(b.paths || []).filter(okPath).slice(0, 500)
      if (paths.length) await fetch(`${U}/storage/v1/object/${B}`, { method: 'DELETE', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths }) })
      return res.json({ ok: true, removed: paths.length })
    }
    return res.status(400).json({ error: '모르는 일' })
  } catch (e) {
    return res.status(502).json({ error: '저장소 오류: ' + e.message })
  }
}
