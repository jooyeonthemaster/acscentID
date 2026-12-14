'use client'

// 원격 조종 — 부스 화면을 노트북에 그대로 옮긴다(보내는 쪽).
//   화면 공유(getDisplayMedia)를 쓰지 않는 까닭: 켤 때마다 부스에서 허락을 눌러야 하고, 크롬이 「공유 중」 띠 · 테두리를 부스 화면에 그려 촬영에 잡힌다.
//   대신 화면의 마디(DOM)를 한 번 통째로 보내고, 그 뒤로는 바뀐 것만 보낸다. 사진(data: · blob:)은 줄여서 한 번씩만, 카메라는 작은 캔버스로 따로.
import type { BoothMsg, MirrorOp, SheetRef, VNode } from './protocol'

const SKIP_TAG = new Set(['SCRIPT', 'NOSCRIPT', 'TEMPLATE', 'NEXTJS-PORTAL', 'NEXT-ROUTE-ANNOUNCER', 'IFRAME', 'LINK', 'META', 'AUDIO'])
const URL_ATTR = new Set(['src', 'href', 'xlink:href', 'poster'])
const FLUSH_MS = 66
/** 카메라 중계 — 직접 연결은 15장/초 영상, 중계는 3장/초 낱장 */
const CAM_W = 640
const skip = (n: Node) => n.nodeType === 1 ? SKIP_TAG.has((n as Element).tagName) || (n as HTMLElement).dataset?.remoteSkip !== undefined || (n as Element).classList.contains('sh-print-area') : n.nodeType !== 3

export interface MirrorSender { snapshot: (to?: string) => void; css: (to?: string) => void; stream: () => MediaStream | null; close: () => void }

export function startMirror(o: { send: (msg: BoothMsg, to?: string) => void; active: () => boolean; relayed: () => boolean; busy: () => boolean }): MirrorSender {
  const ids = new WeakMap<Node, number>()
  const nodes = new Map<number, Node>()
  let last = 0, epoch = Math.floor(Math.random() * 1e6), n = 0
  let closed = false

  // ── 사진 — 같은 그림은 한 번만
  const pics = new Map<string, string>() // 주소 → 번호
  const data = new Map<string, string>() // 번호 → 줄인 그림
  const picture = (url: string): string => {
    const known = pics.get(url)
    if (known) return `rimg:${known}`
    const id = `p${pics.size + 1}-${epoch}`
    pics.set(url, id)
    void (async () => {
      try {
        const img = new Image(); img.src = url; await img.decode()
        const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight, 1))
        const c = document.createElement('canvas')
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
        c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
        const small = c.toDataURL('image/webp', 0.82)
        data.set(id, small)
        if (!closed) o.send({ k: 'img', id, data: small })
      } catch { /* 이미 사라진 그림 */ }
    })()
    return `rimg:${id}`
  }
  const value = (name: string, v: string) => (URL_ATTR.has(name) && (v.startsWith('blob:') || (v.startsWith('data:image/') && v.length > 3000)) ? picture(v) : v)

  const serialize = (node: Node): VNode => {
    const known = ids.get(node)
    if (known) return known
    const id = ++last
    ids.set(node, id); nodes.set(id, node)
    if (node.nodeType === 3) return [id, node.nodeValue ?? '']
    const el = node as Element
    const attrs: Record<string, string> = {}
    for (const a of Array.from(el.attributes)) if (!a.name.startsWith('on')) attrs[a.name] = value(a.name, a.value)
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) attrs['data-rv-value'] = shown(el)
    return [id, el.localName, attrs, kids(el), el.namespaceURI === 'http://www.w3.org/2000/svg' ? 1 : 0]
  }
  const kids = (el: Node) => Array.from(el.childNodes).filter((c) => !skip(c)).map(serialize)
  /** 비밀번호 칸은 글자 수만 */
  const shown = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement) => (el instanceof HTMLInputElement && el.type === 'password' ? '•'.repeat(el.value.length) : el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? '1' : '') : el.value)
  const forget = (node: Node) => { const id = ids.get(node); if (id) { ids.delete(node); nodes.delete(id) } node.childNodes.forEach(forget) }

  // ── 모양(CSS) — 주소로 보내고, 노트북이 못 받으면(배포가 바뀌어 옛 파일이 없을 때) 글로
  const sheets = (): SheetRef[] => Array.from(document.head.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style')).map((el) => (el instanceof HTMLLinkElement ? { href: el.href } : { css: el.textContent ?? '' }))
  const sheetText = (): SheetRef[] => Array.from(document.styleSheets).flatMap((s) => {
    try {
      const base = s.href ?? window.location.href
      return [{ css: Array.from(s.cssRules, (r) => r.cssText).join('\n').replace(/url\((["']?)(?!data:|#|blob:)([^"')]+)\1\)/g, (_, _q, u) => `url("${new URL(u, base).href}")`) }]
    } catch { return [] }
  })

  // ── 바뀐 것 모으기
  const attrs = new Map<Node, Set<string>>()
  const texts = new Set<Node>()
  const lists = new Set<Node>()
  const gone = new Set<Node>()
  let headDirty = false
  const clear = () => { attrs.clear(); texts.clear(); lists.clear(); gone.clear() }
  const watch = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') { lists.add(m.target); m.removedNodes.forEach((x) => gone.add(x)) }
      else if (m.type === 'characterData') texts.add(m.target)
      else { const s = attrs.get(m.target) ?? new Set(); s.add(m.attributeName!); attrs.set(m.target, s) }
    }
  })
  const head = new MutationObserver(() => { headDirty = true })
  const pending: MirrorOp[] = []
  const flush = () => {
    if (!o.active()) { clear(); pending.length = 0; return }
    if (o.busy()) return
    const ops: MirrorOp[] = pending.splice(0)
    for (const el of lists) { const id = el === document.body ? 0 : ids.get(el); if (id !== undefined && (el === document.body || el.isConnected)) ops.push(['k', id, kids(el)]) }
    for (const [el, names] of attrs) {
      const id = ids.get(el)
      if (!id) continue
      for (const name of names) { if (name.startsWith('on')) continue; const v = (el as Element).getAttribute(name); ops.push(['a', id, name, v === null ? null : value(name, v)]) }
    }
    for (const t of texts) { const id = ids.get(t); if (id) ops.push(['t', id, t.nodeValue ?? '']) }
    for (const g of gone) if (!g.isConnected) forget(g)
    clear()
    if (ops.length) o.send({ k: 'ops', epoch, n: ++n, ops })
    if (headDirty) { headDirty = false; o.send({ k: 'sheets', sheets: sheets() }) }
  }
  const onScroll = (e: Event) => { const el = e.target as Element, id = ids.get(el); if (id && o.active()) pending.push(['s', id, el.scrollLeft, el.scrollTop]) }
  const onInput = (e: Event) => { const el = e.target as HTMLInputElement, id = ids.get(el); if (id && o.active() && 'value' in el) pending.push(['v', id, shown(el)]) }
  const onSize = () => { if (o.active()) o.send({ k: 'size', w: window.innerWidth, h: window.innerHeight }) }
  watch.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
  head.observe(document.head, { childList: true, subtree: true })
  document.addEventListener('scroll', onScroll, true)
  document.addEventListener('input', onInput, true)
  document.addEventListener('change', onInput, true)
  window.addEventListener('resize', onSize)
  const beat = window.setInterval(flush, FLUSH_MS)

  // ── 카메라 — 화면에 떠 있는 카메라(웹캠 video · DSLR canvas)를 작은 캔버스에 옮겨 그린다. 촬영 · 얼굴 재기는 원래 카메라를 그대로 쓴다
  const cam = document.createElement('canvas')
  cam.width = CAM_W; cam.height = 360
  const g = cam.getContext('2d')!
  let stream: MediaStream | null = null
  let tick = 0, had = false
  const overlay = document.createElement('canvas')
  const camera = window.setInterval(() => {
    if (!o.active()) return
    tick++
    const el = Array.from(document.querySelectorAll<HTMLVideoElement | HTMLCanvasElement>('.pg-cam-video')).find((x) => !x.hidden)
    const w = el ? ('videoWidth' in el ? el.videoWidth : el.width) : 0, h = el ? ('videoHeight' in el ? el.videoHeight : el.height) : 0
    if (el && w && h) {
      const ch = Math.round((CAM_W * h) / w)
      if (cam.height !== ch) cam.height = ch
      g.drawImage(el, 0, 0, CAM_W, ch); had = true
      if (o.relayed() && tick % 5 === 0 && !o.busy()) {
        overlay.width = 360; overlay.height = Math.round((360 * h) / w)
        overlay.getContext('2d')!.drawImage(cam, 0, 0, overlay.width, overlay.height)
        o.send({ k: 'cam', data: overlay.toDataURL('image/jpeg', 0.55) })
      }
    } else if (had) { had = false; g.fillStyle = '#000'; g.fillRect(0, 0, cam.width, cam.height) }
    // 얼굴 · 손 안내선처럼 그 밖의 캔버스는 투명한 낱장으로(1초에 세 번)
    if (tick % 5 === 2 && !o.busy()) document.querySelectorAll<HTMLCanvasElement>('canvas:not(.pg-cam-video)').forEach((c) => {
      const id = ids.get(c)
      if (!id || !c.width || !c.height || !c.getClientRects().length) return
      const t = document.createElement('canvas'), k = Math.min(1, 480 / c.width)
      t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k))
      try { t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height); o.send({ k: 'cv', id, data: t.toDataURL('image/webp', 0.6) }) } catch { /* 못 읽는 캔버스 */ }
    })
  }, 66)

  return {
    snapshot(to) {
      // 모두에게 같은 번호 매김을 쓰므로 새 사진첩은 모두에게 보낸다(to 는 처음 붙은 노트북만 있을 때와 같다)
      void to
      watch.takeRecords(); clear(); pending.length = 0
      document.body.childNodes.forEach(forget)
      epoch++; n = 0
      o.send({ k: 'snap', epoch, w: window.innerWidth, h: window.innerHeight, root: { html: document.documentElement.className, body: document.body.className, bodyStyle: document.body.getAttribute('style') ?? '' }, sheets: sheets(), kids: kids(document.body) })
      const used = new Set<string>()
      document.querySelectorAll('img, image').forEach((el) => { for (const a of ['src', 'href']) { const p = pics.get(el.getAttribute(a) ?? ''); if (p) used.add(p) } })
      for (const id of used) { const d = data.get(id); if (d) o.send({ k: 'img', id, data: d }) }
      // 오래된 사진은 버린다(긴 촬영 동안 쌓이지 않게)
      for (const [url, id] of pics) if (!used.has(id) && data.has(id) && pics.size > 30) { pics.delete(url); data.delete(id) }
    },
    css(to) { o.send({ k: 'sheets', sheets: sheetText() }, to) },
    stream: () => (stream ??= typeof cam.captureStream === 'function' ? cam.captureStream(15) : null),
    close() {
      closed = true
      window.clearInterval(beat); window.clearInterval(camera); watch.disconnect(); head.disconnect()
      document.removeEventListener('scroll', onScroll, true); document.removeEventListener('input', onInput, true); document.removeEventListener('change', onInput, true); window.removeEventListener('resize', onSize)
      stream?.getTracks().forEach((t) => t.stop())
    },
  }
}
