'use client'

// 원격 조종 — 노트북에서 누른 자리를 부스 화면에서 똑같이 누른다. 화면 코드는 손가락으로 누른 것과 구별하지 않는다.
//   브라우저 규칙상 이 누름으로는 「소리 허락」이 열리지 않는다 — 부스에서 한 번은 직접 눌러야 한다(부스 앱 · 키오스크 모드는 이미 허락돼 있다).
import type { InputMsg } from './protocol'

const ID = 987
let held: Element | null = null
let patched = false
/** 화면 코드가 setPointerCapture(가짜 손가락)를 부르면 브라우저는 오류를 낸다 — 그 손가락만 우리가 붙잡아 준다 */
function patch() {
  if (patched) return
  patched = true
  const p = Element.prototype, set = p.setPointerCapture, rel = p.releasePointerCapture, has = p.hasPointerCapture
  // eslint-disable-next-line @typescript-eslint/no-this-alias
  p.setPointerCapture = function (id) { if (id === ID) { held = this; return } set.call(this, id) }
  p.releasePointerCapture = function (id) { if (id === ID) { held = null; return } rel.call(this, id) }
  p.hasPointerCapture = function (id) { return id === ID ? held === this : has.call(this, id) }
}

let downOn: Element | null = null
const common = (a: Element | null, b: Element | null) => { let x = a; while (x && !x.contains(b)) x = x.parentElement; return x }

function write(el: HTMLInputElement | HTMLTextAreaElement, v: string) {
  Object.getOwnPropertyDescriptor(el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype, 'value')!.set!.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

export function playInput(m: InputMsg) {
  patch()
  if (m.k === 'key') {
    const el = (document.activeElement ?? document.body) as HTMLElement
    const go = el.dispatchEvent(new KeyboardEvent('keydown', { key: m.key, code: m.code, shiftKey: m.shift, bubbles: true, cancelable: true }))
    if (go && (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !/^(checkbox|radio|range|button|submit)$/.test(el.type)))) {
      if (m.key.length === 1) write(el, el.value + m.key)
      else if (m.key === 'Backspace') write(el, el.value.slice(0, -1))
      else if (m.key === 'Enter' && el instanceof HTMLInputElement) el.form?.requestSubmit()
    } else if (go && (m.key === 'Enter' || m.key === ' ') && el instanceof HTMLButtonElement) el.click()
    el.dispatchEvent(new KeyboardEvent('keyup', { key: m.key, code: m.code, bubbles: true }))
    return
  }
  const at = document.elementFromPoint(m.x, m.y) ?? document.body
  if (m.k === 'wheel') {
    const go = at.dispatchEvent(new WheelEvent('wheel', { clientX: m.x, clientY: m.y, deltaX: m.dx, deltaY: m.dy, bubbles: true, cancelable: true }))
    if (!go) return
    for (let x: Element | null = at; x; x = x.parentElement) if (x.scrollHeight > x.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(x).overflowY)) { x.scrollBy(m.dx, m.dy); break }
    return
  }
  const target = held ?? at
  const base = { clientX: m.x, clientY: m.y, bubbles: true, cancelable: true, composed: true, view: window }
  const ptr = (type: string, buttons: number) => target.dispatchEvent(new PointerEvent(type, { ...base, pointerId: ID, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons }))
  if (m.type === 'down') {
    downOn = at
    if (ptr('pointerdown', 1)) target.dispatchEvent(new MouseEvent('mousedown', { ...base, button: 0, buttons: 1 }))
    const f = at.closest<HTMLElement>('input, textarea, select, button, a[href], [tabindex]')
    if (f) f.focus({ preventScroll: true }); else (document.activeElement as HTMLElement | null)?.blur?.()
  } else if (m.type === 'move') ptr('pointermove', 1)
  else {
    ptr(m.type === 'up' ? 'pointerup' : 'pointercancel', 0)
    held = null
    if (m.type === 'up') {
      target.dispatchEvent(new MouseEvent('mouseup', { ...base, button: 0 }))
      const c = common(downOn, at)
      const b = c?.closest('button')
      if (c && !(b instanceof HTMLButtonElement && b.disabled)) c.dispatchEvent(new MouseEvent('click', { ...base, button: 0, detail: 1 }))
    }
    downOn = null
  }
}

/** 부스 터치 잠금 — 사람 손가락 · 마우스 · 키보드만 막고 원격 누르기는 지나간다 */
const TOUCHES = ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchend', 'wheel', 'contextmenu', 'keydown', 'keyup'] as const
export function lockTouches(locked: () => boolean): () => void {
  const stop = (e: Event) => {
    if (!e.isTrusted || !locked()) return
    if ((e.target as Element | null)?.closest?.('[data-remote-skip]')) return
    if (e instanceof KeyboardEvent && e.key === 'F2') return
    e.stopImmediatePropagation()
    if (e.cancelable) e.preventDefault()
  }
  TOUCHES.forEach((t) => window.addEventListener(t, stop, { capture: true, passive: false }))
  return () => TOUCHES.forEach((t) => window.removeEventListener(t, stop, { capture: true }))
}
