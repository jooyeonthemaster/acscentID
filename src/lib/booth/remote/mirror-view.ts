'use client'

// 원격 조종 — 부스 화면을 노트북에 다시 그린다(받는 쪽). 글 상자(iframe) 안에 부스 화면 크기 그대로 짓고, 노트북 칸에 맞춰 통째로 줄인다.
//   받은 마디는 그림일 뿐 아무것도 실행하지 않는다 — script · on* 은 버리고, 글 상자에 스크립트 금지 규칙(CSP)을 먼저 건다.
//   (sandbox 로 막으면 크롬이 캔버스를 아예 그리지 않아 카메라 · 안내선이 검게 나온다)
import type { BoothMsg, MirrorOp, SheetRef, VNode } from './protocol'

export interface MirrorView { message: (msg: BoothMsg) => void; stream: (s: MediaStream | null) => void; close: () => void }

const SVG = 'http://www.w3.org/2000/svg'
export function createMirrorView(frame: HTMLIFrameElement, on: { size: (w: number, h: number) => void; resync: () => void; css: () => void; ready: () => void }): MirrorView {
  const doc = () => frame.contentDocument!
  let nodes = new Map<number, Node>()
  let epoch = -1, n = 0, asked = 0
  const pics = new Map<string, string>()
  const waiting = new Map<string, { el: Element; name: string }[]>()

  // 카메라 — 부스의 video 자리마다 캔버스를 두고 여기에 그린다
  const video = document.createElement('video')
  video.muted = true; video.playsInline = true; video.autoplay = true
  let cams: HTMLCanvasElement[] = [], still: HTMLImageElement | null = null, live = false, raf = 0
  const paint = () => {
    raf = requestAnimationFrame(paint)
    const src = live && video.videoWidth ? video : still
    if (!src || !cams.length) return
    const w = src instanceof HTMLVideoElement ? src.videoWidth : src.naturalWidth, h = src instanceof HTMLVideoElement ? src.videoHeight : src.naturalHeight
    if (!w || !h) return
    cams = cams.filter((c) => c.isConnected)
    for (const c of cams) { if (c.hidden) continue; if (c.width !== w || c.height !== h) { c.width = w; c.height = h } c.getContext('2d')!.drawImage(src, 0, 0) }
  }
  raf = requestAnimationFrame(paint)

  const attr = (el: Element, name: string, v: string | null) => {
    if (/^on/i.test(name)) return
    if (name === 'data-rv-value') { val(el, v ?? ''); return }
    if (v === null) { if (name === 'href' && el.hasAttributeNS('http://www.w3.org/1999/xlink', 'href')) el.removeAttributeNS('http://www.w3.org/1999/xlink', 'href'); el.removeAttribute(name); return }
    if (v.startsWith('rimg:')) {
      const id = v.slice(5), url = pics.get(id)
      if (url) { el.setAttribute(name, url); return }
      waiting.set(id, [...(waiting.get(id) ?? []), { el, name }]); el.setAttribute(`data-rimg-${name}`, id); return
    }
    if (/^\s*javascript:/i.test(v)) return
    try { el.setAttribute(name, v) } catch { /* 이상한 이름 */ }
  }
  const val = (el: Element, v: string) => {
    if (el.localName === 'input' && /^(checkbox|radio)$/.test(el.getAttribute('type') ?? '')) (el as HTMLInputElement).checked = !!v
    else if ('value' in el) (el as HTMLInputElement).value = v
  }
  const build = (v: VNode): Node | null => {
    if (typeof v === 'number') return nodes.get(v) ?? null
    if (v.length === 2) { const t = doc().createTextNode(v[1]); nodes.set(v[0], t); return t }
    const [id, tag, attrs, kids, svg] = v
    const isCam = tag === 'video' || (tag === 'canvas' && /\bpg-cam-video\b/.test(attrs.class ?? ''))
    const el = svg ? doc().createElementNS(SVG, tag) : doc().createElement(isCam ? 'canvas' : tag)
    for (const [k, x] of Object.entries(attrs)) attr(el, k, x)
    if (isCam) {
      // 웹캠은 부스에서 CSS 로 뒤집어 보인다 — 여기는 캔버스라 그 규칙이 안 먹으니 직접(DSLR 은 이미 뒤집힌 그림)
      if (tag === 'video') (el as HTMLElement).style.transform = 'scaleX(-1)'
      cams.push(el as HTMLCanvasElement)
    }
    for (const k of kids) { const c = build(k); if (c) el.appendChild(c) }
    nodes.set(id, el)
    if (attrs['data-rv-value'] !== undefined) val(el, attrs['data-rv-value'])
    return el
  }
  const place = (parent: Node, kids: VNode[]) => {
    const want = kids.map(build).filter((x): x is Node => !!x)
    const keep = new Set(want)
    for (const c of Array.from(parent.childNodes)) if (!keep.has(c)) parent.removeChild(c)
    want.forEach((c, i) => { if (parent.childNodes[i] !== c) parent.insertBefore(c, parent.childNodes[i] ?? null) })
  }
  const style = (list: SheetRef[]) => {
    const d = doc()
    let failed = false
    const old = Array.from(d.head.querySelectorAll('[data-sheet]'))
    const fresh = list.map((s) => {
      if ('css' in s) { const el = d.createElement('style'); el.textContent = s.css; el.dataset.sheet = ''; return el }
      const same = old.find((x) => x.localName === 'link' && (x as HTMLLinkElement).href === s.href)
      if (same) return same
      const el = d.createElement('link'); el.rel = 'stylesheet'; el.href = s.href; el.dataset.sheet = ''
      el.onerror = () => { if (!failed) { failed = true; on.css() } }
      return el
    })
    // 이미 붙은 것은 건드리지 않는다 — 옮기면 파일을 다시 받느라 화면이 잠깐 맨몸이 된다
    fresh.forEach((el) => { if (!el.isConnected) d.head.appendChild(el) })
    old.filter((x) => !fresh.includes(x as HTMLLinkElement)).forEach((x) => x.remove())
  }
  const apply = (ops: MirrorOp[]) => {
    for (const op of ops) {
      const el = op[1] === 0 && op[0] === 'k' ? doc().body : nodes.get(op[1])
      if (!el) continue
      if (op[0] === 'k') place(el, op[2])
      else if (op[0] === 'a') attr(el as Element, op[2], op[3])
      else if (op[0] === 't') el.nodeValue = op[2]
      else if (op[0] === 's') { (el as Element).scrollLeft = op[2]; (el as Element).scrollTop = op[3] }
      else val(el as Element, op[2])
    }
    if (ops.some((o) => o[0] === 'k')) for (const [id, node] of nodes) if (!node.isConnected) nodes.delete(id)
  }
  const resync = () => { if (Date.now() - asked < 1500) return; asked = Date.now(); on.resync() }
  return {
    message(msg) {
      if (msg.k === 'snap') {
        const d = doc()
        if (!d.head.querySelector('meta[data-guard]')) {
          const guard = d.createElement('meta')
          guard.httpEquiv = 'Content-Security-Policy'; guard.content = "script-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'"; guard.dataset.guard = ''
          d.head.prepend(guard)
        }
        nodes = new Map(); cams = []; waiting.clear()
        epoch = msg.epoch; n = 0
        d.documentElement.className = msg.root.html; d.documentElement.lang = 'ko'
        d.body.className = msg.root.body; d.body.setAttribute('style', msg.root.bodyStyle)
        style(msg.sheets)
        d.body.replaceChildren()
        place(d.body, msg.kids)
        // 통째로 다시 받으면 모든 요소가 새로 생겨 나타나기 애니메이션이 처음부터 돈다 — 대기화면(0.6초 페이드)이면 그 아래 로비가 비친다.
        // 부스에서는 이미 끝난 애니메이션이니 끝난 모습으로(끝없이 도는 것은 그대로)
        for (const a of d.getAnimations?.() ?? []) { try { if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish() } catch { /* 못 끝내는 애니메이션 */ } }
        on.size(msg.w, msg.h); on.ready()
      } else if (msg.k === 'ops') {
        if (msg.epoch !== epoch) { if (epoch < 0 || msg.epoch > epoch) resync(); return }
        if (msg.n !== n + 1) { resync(); return }
        n = msg.n
        apply(msg.ops)
      } else if (msg.k === 'size') on.size(msg.w, msg.h)
      else if (msg.k === 'sheets') style(msg.sheets)
      else if (msg.k === 'img') {
        const url = pics.get(msg.id) ?? msg.data
        pics.set(msg.id, url)
        if (pics.size > 60) pics.delete(pics.keys().next().value!)
        for (const { el, name } of waiting.get(msg.id) ?? []) if (el.getAttribute(`data-rimg-${name}`) === msg.id) el.setAttribute(name, url)
        waiting.delete(msg.id)
      } else if (msg.k === 'cam') { const i = new Image(); i.onload = () => { still = i }; i.src = msg.data }
      else if (msg.k === 'cv') {
        const c = nodes.get(msg.id) as HTMLCanvasElement | undefined
        if (!c || c.localName !== 'canvas') return
        const i = new Image()
        i.onload = () => { c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d')!.drawImage(i, 0, 0) }
        i.src = msg.data
      }
    },
    stream(s) { live = !!s; video.srcObject = s; if (s) void video.play().catch(() => {}) },
    close() { cancelAnimationFrame(raf); video.srcObject = null },
  }
}
