// 얼굴 놀이의 무대(WebGL) — 얼굴 자리가 뚫린 그림판(Board)과 그 구멍에 끼우는 손님 얼굴. 얼굴은 잘라 낸 그림과 478점이 한 벌이라 늘 맞붙는다.
// 좌표: 화면 폭 = 1, 가운데가 0, 위가 +. 그림체는 놀이마다 하나(STYLE).

import * as THREE from 'three'
import { LM, type Pt } from '@/lib/booth/programs/face-measure'
import { FACE_TRIS, MEAN_FACE } from '../face-value/fx/fx-face-data'
import { ART, type ArtId } from './fp-art'
import { Seat } from './fp-body'
import type { FaceCut, Seen } from './fp-faces'
import { warp, type Warp } from './fp-warp'

const N = 478
export const STYLE = { paint: 0, hwatu: 1, hell: 2, comic: 3, noir: 4 } as const
export type Style = keyof typeof STYLE
/** 그림마다 몸의 살색 — 손님 얼굴을 여기에 맞춘다 */
const BODY: Partial<Record<ArtId, [number, number, number]>> = {
  'act-hero': [0.72, 0.5, 0.38], 'act-wedding': [0.8, 0.53, 0.36], 'act-atm': [0.66, 0.5, 0.38], 'act-lotto': [0.84, 0.58, 0.4], 'act-extra': [0.66, 0.48, 0.35], 'act-spicy': [0.82, 0.54, 0.38], 'act-pudding': [0.74, 0.54, 0.41], 'act-train': [0.74, 0.5, 0.38],
  'duo-a': [0.97, 0.92, 0.81], 'duo-b': [0.97, 0.93, 0.84], 'duo-c': [0.96, 0.91, 0.83], 'duo-d': [0.98, 0.95, 0.87], 'yeom-court': [0.95, 0.62, 0.36], 'yeom-heaven': [0.95, 0.68, 0.5], 'yeom-wait': [0.94, 0.7, 0.53], 'yeom-hell': [0.96, 0.67, 0.5],
  'smile-ring': [0.93, 0.5, 0.31], 'smile-win': [0.9, 0.5, 0.3], 'smile-lose': [0.93, 0.54, 0.34], 'lie-room': [0.6, 0.6, 0.6],
}

const PICTURE = /* glsl */ `
precision highp float; varying vec3 vDome;
uniform sampler2D uPic; uniform vec3 uSkin, uBody; uniform int uStyle; uniform float uTime, uAlpha, uDim; uniform vec3 uLamp; uniform vec2 uPix; uniform vec4 uLight; uniform float uRim;
float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 raw(vec2 p){ return texture2D(uPic, vec2(p.x, 1.-p.y)).rgb; }
/* 손님 살색 → 그림 속 몸의 살색 */
/* 얼굴에 이미 떨어진 옆빛을 고르게 펴고, 안경 반사 · 번들거림은 눌러 하얗게 날아가지 않게 */
float knee(float r){ return r < 1.06 ? r : 1.06+.14*(1.-exp(-(r-1.06)/.14)); }
vec3 even(vec2 p){ vec3 c = raw(p)*exp(clamp(-dot(uLight.xy, p-uLight.zw)*.85, -.7, .8)); float r = lum(c)/max(.06,lum(uSkin)); c *= knee(r)/max(.001,r);
  /* 그림 머리 아래로 손님 앞머리가 조각조각 비치지 않게, 눈썹 위 이마와 미간의 어두운 곳은 살색으로 덮는다(거울은 머리까지 비추니 그대로) */
  float brow = vDome.z > 1.5 ? 0. : max(smoothstep(.5,.58, vDome.y + .1*vDome.x*vDome.x), smoothstep(.18,.13,abs(vDome.x))*smoothstep(.34,.42,vDome.y)); return mix(c, uSkin*(.94+.04*min(r,1.)), brow*smoothstep(.97,.82,r)); }
vec3 pic(vec2 p){ vec3 c = even(p); return clamp(c*mix(vec3(lum(uBody)/max(.06,lum(uSkin))), uBody/max(vec3(.06),uSkin), .8), 0., 1.3); }
/* 붓으로 뭉갠 색 — 네 쪽 중 가장 고른 쪽의 평균 */
vec3 brush(vec2 p, float s){
  vec3 best = vec3(0.); float low = 9.;
  for (int q=0;q<4;q++){ vec2 d = vec2(q==0||q==2 ? -1. : 1., q<2 ? -1. : 1.)*s; vec3 m = vec3(0.), v = vec3(0.);
    for (int i=0;i<4;i++) for (int j=0;j<4;j++){ vec3 c = pic(p+d*vec2(float(i),float(j))); m += c; v += c*c; }
    m /= 16.; v = abs(v/16.-m*m); float e = v.r+v.g+v.b; if (e<low){ low = e; best = m; } }
  return best;
}
/* 둘레보다 어두운 곳 — 이목구비의 윤곽 */
float line(vec2 p, float s){ float c = lum(pic(p))*.4+(lum(pic(p+vec2(s*.4,0.)))+lum(pic(p-vec2(s*.4,0.)))+lum(pic(p+vec2(0.,s*.4)))+lum(pic(p-vec2(0.,s*.4))))*.15;
  float w = 0.; for (int i=0;i<8;i++){ float a = float(i)*.7854; w += lum(pic(p+vec2(cos(a),sin(a))*s*2.6)); } return clamp((w/8.-c-.035)*7.,0.,1.); }
/* 눈 흰자 · 이 — 살색보다 훨씬 색이 옅고 밝은 곳 */
float chroma(vec3 c){ float a = max(c.r,max(c.g,c.b)); return (a-min(c.r,min(c.g,c.b)))/max(.05,a); }
/* 이마의 번들거림까지 희게 칠하지 않게 눈 · 입 둘레에서만(거울은 자리를 몰라 전부) */
float spot(vec2 c, vec2 r){ vec2 d = (vec2(abs(vDome.x), vDome.y)-c)/r; return smoothstep(1.,.75,length(d)); }
float white(vec2 p){ vec3 c = raw(p); float where = vDome.z > 1.5 ? 1. : max(spot(vec2(.385,.26), vec2(.24,.11)), spot(vec2(0.,-.374), vec2(.38,.2))); return where*smoothstep(.62,.4,chroma(c)/max(.12,chroma(uSkin)))*smoothstep(.42,.62,lum(c)/max(.1,lum(uSkin)))*smoothstep(1.5,1.2,lum(c)/max(.1,lum(uSkin))); }
/* 볼 · 눈 밑 · 입가의 잔선은 반만 — 나이 든 얼굴의 주름이 먹선으로 굵어지지 않게 */
float soft(){ return vDome.z > 1.5 ? 1. : 1.-.55*max(spot(vec2(.4,-.02), vec2(.3,.2)), spot(vec2(.36,-.28), vec2(.17,.2))); }
vec3 sat(vec3 c, float k){ return mix(vec3(lum(c)), c, k); }
vec3 look(vec2 p, vec3 n, float edge){
  const float T = 1./640.; vec3 o; float thin = soft();
  if (uStyle == 0) {
    vec3 c = brush(p, T*2.1); float l = lum(c); float st = floor(l*8.+.5)/8.; c *= mix(1., st/max(.05,l), .55);
    c = mix(c*vec3(.56,.7,1.02), c, smoothstep(.1,.5,l)); c = mix(c, c*vec3(1.16,1.05,.86), smoothstep(.5,.85,l));
    c *= 1.-.55*thin*line(p, T*3.2)*vec3(.8,.95,1.); c *= .95+.1*hash(floor(vec2(p.x*90.+p.y*30., p.y*420.))); o = sat(c, 1.28);
  } else if (uStyle == 1) {
    float l = lum(brush(p, T*2.4))/max(.3,lum(uBody)), k = max(line(p, T*3.6)*1.5*thin, 1.-smoothstep(.3,.36,l));
    o = uBody; o = mix(o, vec3(.94,.66,.16), (1.-smoothstep(.66,.69,l))*.9); o = mix(o, vec3(.86,.16,.1), 1.-smoothstep(.47,.5,l)); o = mix(o, vec3(.06,.05,.05), smoothstep(.42,.58,k));
  } else if (uStyle == 2) {
    /* 색을 몇 칸으로 뭉개면 누구 얼굴인지 모른다(2027-01-02 사용자) — 실제 명암을 그대로 두고 물감 색만 입힌다 */
    vec3 c = mix(pic(p), brush(p, T*1.3), vDome.z > 1.5 ? .15 : .4); float l = lum(c)/max(.3,lum(uBody)); l = pow(l, 1.3);
    if (vDome.z > 1.5) { vec3 r = raw(p)*(.62/max(.16,lum(uSkin))); float w = lum(r); o = mix(vec3(w), r, 1.12)*vec3(1.1,.97,.82); o = mix(o*vec3(.9,.62,.66)+vec3(.05,.0,.04), o, smoothstep(.04,.45,w)); o = o/(1.+max(0.,w-.62)*.9); }
    else { o = c*pow(max(.02,l),.35); o = mix(o*vec3(.92,.62,.62), o, smoothstep(.25,.7,l)); o = mix(o, vec3(.1,.05,.1), .5*smoothstep(.3,.8,line(p, T*2.6)*1.2*thin)); o = sat(o, 1.12); o += vec3(.8,.2,.4)*pow(1.-abs(n.z),3.)*.16; }
  } else if (uStyle == 3) {
    vec3 c = brush(p, T*1.8); float l = lum(c)/max(.3,lum(uBody)); vec2 g = mat2(.7071,.7071,-.7071,.7071)*(gl_FragCoord.xy/uPix.x*128.), f = fract(g)-.5; float d = length(f);
    o = mix(uBody*vec3(.78,.5,.42), uBody, smoothstep(.55,.72,l)); o = mix(o, vec3(1.,.83,.5), smoothstep(1.1,1.2,l));
    o = mix(o, vec3(.55,.1,.06), step(d, clamp((.86-l)*.95,0.,.46))*.75); o = mix(o, vec3(1.,.98,.92), white(p)*.95); o = mix(o, vec3(.05,.03,.04), max(smoothstep(.3,.55,line(p, T*3.)*1.4*thin), 1.-smoothstep(.26,.34,l)));
  } else {
    /* 전등 — 얼굴 굴곡을 그대로 쓰면 눈썹 · 코 밑 · 입가에 검은 띠가 생긴다. 둥근 머리 모양(vDome)에 빛을 얹고 굴곡은 조금만 */
    float l = lum(pic(p))/max(.2,lum(uBody)); vec3 L = normalize(uLamp); float lit = .13+.9*pow(clamp((dot(normalize(mix(vDome, normalize(n), .3)), L)+.15)/1.15,0.,1.),1.9);
    l = pow(clamp(l,0.,1.3),1.3)*lit; l *= 1.-.15*thin*line(p, T*3.); o = vec3(.95*(1.-exp(-pow(l*2.,1.3)))) + (hash(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.075;
  }
  /* 그림 간판은 얼굴 둘레를 몸의 살색으로 이어 붙인다 — 어둡게만 하면 가면 테두리가 된다 */
  if (uStyle == 0) return mix(mix(uBody*.86, o*.8, .35), o, smoothstep(.02,.24,edge));
  /* 해와 달 — 둥근 판에 얼굴만 그려진 것처럼, 턱 · 볼 가장자리의 선을 판 색으로 지운다 */
  if (uRim > .99) return mix(uBody, o, smoothstep(.0,mix(.3,.06,smoothstep(0.,.25,vDome.y)),edge));
  return o*mix(uRim,1.,smoothstep(0.,.2,edge));
}`
const FACE_V = /* glsl */ `attribute float aEdge; attribute vec3 aDome; varying vec3 vDome; varying vec2 vUv; varying vec3 vN; varying float vEdge; void main(){ vUv = uv; vN = normal; vDome = aDome; vEdge = aEdge; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const FACE_F = PICTURE + /* glsl */ `varying vec2 vUv; varying vec3 vN; varying float vEdge; void main(){ gl_FragColor = vec4(look(vUv, vN, vEdge)*uDim, uAlpha); }`
/** 거울(업경대) — 얼굴 둘레까지 보인다. 불길처럼 일렁인다 */
const GLASS_F = PICTURE + /* glsl */ `varying vec2 vUv; varying vec3 vN; varying float vEdge; uniform vec4 uWin; uniform float uHeat;
void main(){ vec2 q = vUv*2.-1.; vec2 p = uWin.xy + q*uWin.zw*.5; /* 일렁임은 거울 테두리에서만 — 얼굴이 일그러지면 내 얼굴 같지 않다 */ p += uHeat*mix(.0012,.012,smoothstep(.55,1.,length(q)))*vec2(sin(q.y*9.+uTime*3.), cos(q.x*8.+uTime*2.4)); vec2 e = min(p, 1.-p); float in_ = smoothstep(0.,.06,min(e.x,e.y)); float r = length(q);
  vec3 n = vec3(q*.35, .9); vec3 c = mix(vec3(.16,.03,.1), look(clamp(p,0.,1.), n, 1.), in_); c = mix(c, vec3(.9,.2,.08), smoothstep(.62,1.02,r)*(.55+.25*sin(uTime*5.+q.x*6.))*uHeat); gl_FragColor = vec4(c*uDim*(1.-.35*smoothstep(.7,1.,r)), uAlpha); }`
const ART_V = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const ART_F = /* glsl */ `precision highp float; uniform sampler2D uArt; uniform float uAlpha, uDim, uTime, uHeat, uGrain, uSwing; uniform vec3 uMul; uniform vec4 uNear; uniform float uRatio; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){ vec2 near_ = (abs(vUv-uNear.xy)-uNear.zw)*vec2(1.,uRatio); float rim = max(near_.x, near_.y); if (uNear.z < .499 && rim > 0.) discard; vec2 p = vUv; float d = uHeat*.0022; p += d*vec2(sin(p.y*46.+uTime*3.1), cos(p.x*38.+uTime*2.3)); vec4 c = texture2D(uArt, p);
  float cone = 1.; if (uSwing > -5.) { vec2 q = (p-vec2(.5,.79))*vec2(1.,1.778); float a = atan(q.x, -q.y)-uSwing; cone = .3+1.15*exp(-a*a*3.2)*smoothstep(.1,-.12,q.y)*smoothstep(.02,.2,length(q)) + .95*exp(-dot(q,q)*22.); }
  gl_FragColor = vec4(c.rgb*uMul*uDim*cone + (hash(gl_FragCoord.xy+fract(uTime)*77.)-.5)*uGrain, c.a*uAlpha);
  /* 당겨 본 카드의 테두리 — 바깥 먹선, 안쪽 종이색 */
  if (uNear.z < .499) { float e = -rim/uNear.z; if (e < .09) gl_FragColor = vec4((e < .03 ? vec3(.08,.06,.06) : vec3(.97,.93,.84))*uDim, uAlpha); } }`
const FILL_F = /* glsl */ `uniform vec3 uBody; uniform float uAlpha, uDim, uBack; void main(){ gl_FragColor = vec4(uBody*uBack*uDim, uAlpha); }`
const BIT_V = /* glsl */ `attribute vec4 aLook; attribute vec3 aCol; uniform float uPx; varying vec4 vLook; varying vec3 vCol; void main(){ vLook = aLook; vCol = aCol; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize = aLook.x*uPx; }`
const BIT_F = /* glsl */ `precision highp float; varying vec4 vLook; varying vec3 vCol;
void main(){ vec2 q = gl_PointCoord*2.-1.; float c = cos(vLook.y), s = sin(vLook.y); q = mat2(c,-s,s,c)*q; float a = 0.; int k = int(vLook.z+.5); vec3 col = vCol;
  if (k==0) a = step(abs(q.x),.62)*step(abs(q.y),.3*max(.15,abs(cos(vLook.y*3.))));
  else if (k==1) { float r = length(q*vec2(1.,1.45)-vec2(0.,.1)); a = smoothstep(.8,.72,r+.18*abs(q.x)); col *= 1.-.25*step(abs(q.x),.05); }
  else if (k==2) { float r = length(q); a = pow(max(0.,1.-r),2.2)*1.4; }
  else if (k==3) a = step(abs(q.x),.045)*.55;
  else { float r = length(q); a = smoothstep(.9,.82,r); col = mix(col*.6, col, smoothstep(.85,.7,r)); }
  if (a < .02) discard; gl_FragColor = vec4(col, a*vLook.w); }`

const u = <T,>(value: T) => ({ value })
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const STRETCH = 1.16
const ROUND: ArtId[] = ['duo-c', 'duo-d']
/** 사람을 통째로 앉히는 그림 — 책상 끝이 그림의 어디쯤인가(0~1) */
const TABLE: Partial<Record<ArtId, number>> = { 'lie-room': 0.733 }
const TEX = new Map<ArtId, THREE.Texture>()

/** 평균 얼굴에서 가장자리까지의 거리 — 구멍 둘레에 그늘을 준다 */
const EDGE = (() => { const e = new Float32Array(N); for (let i = 0; i < N; i++) e[i] = Math.max(0, 1 - Math.hypot(MEAN_FACE[i * 3] / 500, (MEAN_FACE[i * 3 + 1] + 20) / 640)); return e })()

/** 이목구비가 없는 매끈한 머리 모양의 법선 */
const DOME = (() => { const d = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const x = MEAN_FACE[i * 3] / 560, y = -MEAN_FACE[i * 3 + 1] / 800 /* 평균 얼굴은 아래가 + */; d.set([x, y, Math.sqrt(Math.max(0.05, 1 - x * x - y * y))], i * 3) } return d })()

export class Board {
  group = new THREE.Group()
  x = 0; y = 0; w = 1; rot = 0; alpha = 1; dim = 1; flip = 0; heat = 0; swing = -9
  /** 가까이 다가가기(1 = 꽉 채움) — 구멍을 화면의 (fx, fy) 로 */
  zoom = 1; fx = 0; fy = 0
  /** 화투처럼 틀은 그대로 두고 얼굴 둘레만 당겨 보기(1 = 그림 전체). cover 가 아닐 때만 */
  near = 1
  cover = true
  slot = 0
  live = true
  warp: Warp = {}
  lamp = new THREE.Vector3(0, 0.8, 0.6)
  cut: FaceCut | null = null
  private pos = new Float32Array(N * 3)
  private geo = new THREE.BufferGeometry()
  private size = 0
  private tallness = 0
  private faceMesh: THREE.Mesh
  private fill: THREE.Mesh
  private art: THREE.Mesh
  private faceMat: THREE.ShaderMaterial
  private artMat: THREE.ShaderMaterial
  private fillMat: THREE.ShaderMaterial
  private tex: THREE.CanvasTexture | null = null
  private seat: Seat | null = null
  readonly ratio: number
  readonly hole: readonly [number, number, number, number] | null

  constructor(private stage: Stage, readonly id: ArtId, style: Style, readonly order: number, readonly glass = false) {
    const a = ART[id] as { w: number; h: number; hole?: readonly [number, number, number, number] }; this.ratio = a.h / a.w; this.hole = a.hole ?? null
    const body = new THREE.Vector3(...(BODY[id] ?? [0.9, 0.7, 0.55])), opt = { transparent: true, depthTest: false, depthWrite: false }
    this.faceMat = new THREE.ShaderMaterial({ vertexShader: FACE_V, fragmentShader: glass ? GLASS_F : FACE_F, transparent: true, side: THREE.DoubleSide, depthTest: !glass, depthWrite: !glass, uniforms: { uPic: u(null), uSkin: u(new THREE.Vector3(0.7, 0.55, 0.45)), uBody: u(body), uStyle: u(STYLE[style]), uTime: stage.time, uAlpha: u(1), uDim: u(1), /* 해와 달은 둥근 판 위의 얼굴 — 둘레에 그늘이 지면 구멍처럼 보인다 */ uRim: u(ROUND.includes(id) ? 1 : 0.58), uLamp: u(this.lamp), uLight: u(new THREE.Vector4(0, 0, 0.5, 0.5)), uPix: stage.pix, uWin: u(new THREE.Vector4(0.5, 0.5, 1, 1)), uHeat: u(0) } })
    this.artMat = new THREE.ShaderMaterial({ vertexShader: ART_V, fragmentShader: ART_F, ...opt, uniforms: { uArt: u(stage.texture(id)), uAlpha: u(1), uDim: u(1), uTime: stage.time, uHeat: u(0), uGrain: u(style === 'noir' ? 0.07 : 0.02), uSwing: u(-9), uMul: u(new THREE.Vector3(1, 1, 1)), uNear: u(new THREE.Vector4(0.5, 0.5, 0.5, 0.5)), uRatio: u(this.ratio) } })
    this.fillMat = new THREE.ShaderMaterial({ vertexShader: ART_V, fragmentShader: FILL_F, ...opt, uniforms: { uBody: u(body), uAlpha: u(1), uDim: u(1), /* 콩알 얼굴 뒤는 맨살로 보이게 */ uBack: u(ROUND.includes(id) ? 1 : style === 'comic' ? 0.97 : 0.62) } })
    if (glass) { this.geo.dispose(); this.geo = new THREE.PlaneGeometry(1, 1); this.geo.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(4).fill(1), 1)); this.geo.setAttribute('aDome', new THREE.BufferAttribute(new Float32Array(12).map((_, i) => (i % 3 === 2 ? 2 : 0)), 3)) }
    else {
      this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)); this.geo.setAttribute('aEdge', new THREE.BufferAttribute(EDGE, 1)); this.geo.setAttribute('aDome', new THREE.BufferAttribute(DOME, 3)); this.geo.setIndex(FACE_TRIS.slice())
    }
    this.faceMesh = new THREE.Mesh(this.geo, this.faceMat); this.fill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.fillMat); this.art = new THREE.Mesh(new THREE.PlaneGeometry(1, this.ratio), this.artMat)
    // 깊이 쓰기가 꺼진 채로는 지워지지 않는다 — 켜고 지운다
    this.faceMesh.onBeforeRender = (r) => { r.state.buffers.depth.setMask(true); r.clearDepth() };
    [this.fill, this.faceMesh, this.art].forEach((m, i) => { m.frustumCulled = false; m.renderOrder = order * 10 + i; this.group.add(m) })
    this.faceMesh.visible = this.fill.visible = false
    const table = TABLE[id]; if (table && this.hole) { this.seat = new Seat(this.hole, this.ratio, table, stage.time, this.lamp); this.seat.mesh.renderOrder = order * 10 + 3; this.group.add(this.seat.mesh) }
    if (this.hole) { const [hx, hy, hw, hh] = this.hole; this.fill.position.set(hx - 0.5, (0.5 - hy) * this.ratio, 0); this.fill.scale.set(hw * 1.1, hh * 1.1, 1) }
    stage.scene.add(this.group)
  }
  set(v: Partial<Pick<Board, 'x' | 'y' | 'w' | 'rot' | 'alpha' | 'dim' | 'flip' | 'heat' | 'swing' | 'zoom' | 'fx' | 'fy' | 'cover' | 'slot' | 'live' | 'warp' | 'near'>>) { Object.assign(this, v); return this }
  /** 얼굴을 끼운다 */
  put(cut: FaceCut | null) {
    if (!cut || !this.hole) return
    const again = this.live && !!this.cut
    if (this.seat) { if (this.seat.put(cut, again)) this.cut = cut; return }
    this.cut = cut
    if (!this.tex || this.tex.image !== cut.canvas) { this.tex?.dispose(); this.tex = new THREE.CanvasTexture(cut.canvas); this.tex.colorSpace = THREE.NoColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; this.faceMat.uniforms.uPic.value = this.tex }
    this.tex.needsUpdate = true; 
    // 살색 · 빛은 한 장마다 조금씩 흔들린다 — 이어 볼 때는 부드럽게 따라간다
    const k = again ? 0.25 : 1, { uSkin, uLight } = this.faceMat.uniforms, [bx, by, cx, cy] = cut.light; uSkin.value.lerp(new THREE.Vector3(...cut.skin), k); uLight.value.set(mix(uLight.value.x, bx, k), mix(uLight.value.y, by, k), cx, cy)
    this.faceMesh.visible = true; this.fill.visible = !this.glass; this.fresh = true
  }
  private fresh = false
  private shape(t: number) {
    const m = this.cut!.marks, [hx, hy, hw, hh] = this.hole!
    const wide = Math.hypot(m[LM.cheekL].x - m[LM.cheekR].x, m[LM.cheekL].y - m[LM.cheekR].y, (m[LM.cheekL].z ?? 0) - (m[LM.cheekR].z ?? 0)); this.size = this.size && Math.abs(wide / this.size - 1) < 0.35 ? mix(this.size, wide, 0.25) : wide
    const cx = (m[LM.cheekL].x + m[LM.cheekR].x) / 2 * 0.6 + m[LM.noseTip].x * 0.2 + m[168].x * 0.2, top = m[10], chin = m[LM.chin], cy = (top.y + chin.y) / 2
    if (this.glass) { this.faceMesh.position.set(hx - 0.5, (0.5 - hy) * this.ratio, 0); this.faceMesh.scale.set(hw * 1.03, hh * 1.03, 1); const s = Math.min(0.98, this.size * 2.25); this.faceMat.uniforms.uWin.value.set(cx, cy - this.size * 0.06, s, -s); return }
    const p = this.pos, l = m[33].x < m[263].x ? m[33] : m[263], r = l === m[33] ? m[263] : m[33], roll = Math.atan2(r.y - l.y, r.x - l.x) * 0.55, c = Math.cos(roll), d = Math.sin(roll), uv = this.geo.attributes.uv.array as Float32Array
    for (let i = 0; i < N; i++) { const x = (m[i].x - cx) / this.size, y = (cy - m[i].y) / this.size; p[i * 3] = x * c - y * d; p[i * 3 + 1] = x * d + y * c; p[i * 3 + 2] = -(m[i].z ?? 0) / this.size; uv[i * 2] = m[i].x; uv[i * 2 + 1] = m[i].y }
    // 법선은 바꾸기 전 얼굴에서 — 조명이 살아 있게
    if (this.fresh) { this.geo.computeVertexNormals(); const q = this.geo.attributes.normal.array as Float32Array; for (let i = 0; i < N; i++) if (q[i * 3 + 2] < 0) { q[i * 3] *= -1; q[i * 3 + 1] *= -1; q[i * 3 + 2] *= -1 } }
    const tall = Math.hypot(p[30] - p[LM.chin * 3], p[31] - p[LM.chin * 3 + 1]), at = (i: number): [number, number] => [p[i * 3], p[i * 3 + 1]], mid = (a: number, b: number): [number, number] => [(p[a * 3] + p[b * 3]) / 2, (p[a * 3 + 1] + p[b * 3 + 1]) / 2]
    warp(p, N, this.warp, { eyeL: mid(33, 133), eyeR: mid(263, 362), nose: at(LM.noseTip), mouth: mid(13, 14) }, t)
    
    // 카메라가 낮거나 높으면 얼굴이 짧게 잡힌다 — 통째로 키우면 넓적해지니 가로 · 세로를 따로(차이는 STRETCH 까지만) 맞춘다
    this.tallness = this.tallness && Math.abs(tall / this.tallness - 1) < 0.35 ? mix(this.tallness, tall, 0.25) : tall
    const fitX = hw * 1.1, fitY = (hh * 1.07) / this.tallness, kx = Math.max(fitX, fitY / STRETCH), ky = Math.max(fitY, fitX / STRETCH), ox = hx - 0.5, oy = (0.5 - hy) * this.ratio
    for (let i = 0; i < N; i++) { p[i * 3] = p[i * 3] * kx + ox; p[i * 3 + 1] = p[i * 3 + 1] * ky + oy; p[i * 3 + 2] = p[i * 3 + 2] * kx * 0.5 }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true; this.geo.attributes.normal.needsUpdate = true
  }
  step(t: number, H: number) {
    // 그림이 아직 없으면 얼굴만 떠 보이지 않게 통째로 감춘다
    const on = this.alpha > 0.003 && !!this.artMat.uniforms.uArt.value?.image; this.group.visible = on; if (!on) return
    if (this.cut && (this.fresh || Object.values(this.warp).some(Boolean))) { this.shape(t); this.fresh = false }
    let x = this.x, y = this.y, s = this.w
    if (this.cover) {
      s = Math.max(1, H / this.ratio) * this.zoom; const hx = this.hole ? this.hole[0] - 0.5 : 0, hy = this.hole ? (0.5 - this.hole[1]) * this.ratio : 0, k = Math.min(1, Math.max(0, (this.zoom - 1) * 3))
      // 다가갈수록 얼굴을 정한 자리로 옮긴다. 화면 밖이 드러나지 않는 만큼만
      const mx = Math.max(0, (s - 1) / 2), my = Math.max(0, (s * this.ratio - H) / 2); x += Math.max(-mx, Math.min(mx, (this.fx - hx * s) * k)); y += Math.max(-my, Math.min(my, (this.fy - hy * s) * k))
    }
    if (!this.cover) {
      const half = 0.5 / this.near, mid = (v: number) => Math.max(half, Math.min(1 - half, v)), u0 = mid(this.hole?.[0] ?? 0.5), v0 = mid(1 - (this.hole?.[1] ?? 0.5)); s *= this.near; this.artMat.uniforms.uNear.value.set(u0, v0, half, half)
      if (this.near > 1) { const a = (u0 - 0.5) * s, b = (v0 - 0.5) * this.ratio * s, c = Math.cos(this.rot), d = Math.sin(this.rot); x -= a * c - b * d; y -= a * d + b * c }
    }
    this.group.position.set(x + this.stage.shakeX, y + this.stage.shakeY, 0); this.group.rotation.z = this.rot; this.group.scale.set(s * Math.max(0.001, Math.cos(this.flip * Math.PI * 0.5)), s, 1)
    for (const m of [this.faceMat, this.artMat, this.fillMat, ...(this.seat ? [this.seat.mat] : [])]) { m.uniforms.uAlpha.value = this.alpha; m.uniforms.uDim.value = this.dim }
    if (this.seat) this.seat.mat.uniforms.uSwing.value = Math.max(-1, this.swing < -5 ? 0 : this.swing)
    this.artMat.uniforms.uHeat.value = this.heat; this.artMat.uniforms.uSwing.value = this.swing; if (this.glass) this.faceMat.uniforms.uHeat.value = this.heat
  }
  /** 구멍 가운데가 화면 어디에 있나(0~1, 왼쪽 위에서) — 글 · 표시를 얼굴 옆에 붙일 때 */
  spot(H: number) { const p = new THREE.Vector3(this.hole ? this.hole[0] - 0.5 : 0, this.hole ? (0.5 - this.hole[1]) * this.ratio : 0, 0).multiplyScalar(this.group.scale.y).add(this.group.position); return { x: p.x + 0.5, y: 0.5 - p.y / H, w: (this.hole?.[2] ?? 0.3) * this.group.scale.y } }
  dispose() { this.stage.scene.remove(this.group); this.tex?.dispose(); this.seat?.dispose(); this.geo.dispose(); for (const m of [this.faceMat, this.artMat, this.fillMat]) m.dispose(); this.fill.geometry.dispose(); this.art.geometry.dispose() }
}

interface Bit { x: number; y: number; vx: number; vy: number; g: number; spin: number; turn: number; size: number; kind: number; col: [number, number, number]; life: number; sway: number }
const BITS = 220
const hex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as [number, number, number]
type Tween = { o: Record<string, unknown>; from: Record<string, number>; to: Record<string, number>; at: number; ms: number; ease: (t: number) => number; done: () => void }
export const EASE = { out: (t: number) => 1 - (1 - t) ** 3, inOut: (t: number) => t * t * (3 - 2 * t), in: (t: number) => t ** 3, back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2, line: (t: number) => t }

export class Stage {
  scene = new THREE.Scene()
  time = { value: 0 }
  pix = { value: new THREE.Vector2(560, 996) }
  boards: Board[] = []
  H = 996 / 560
  fps = 60
  shakeX = 0; shakeY = 0
  onFrame: ((dt: number, t: number) => void) | null = null
  private shake = 0
  private renderer: THREE.WebGLRenderer
  private cam = new THREE.OrthographicCamera(-0.5, 0.5, 1, -1, -10, 10)
  private bits: Bit[] = []
  private points: THREE.Points
  private tweens: Tween[] = []
  private raf = 0
  private last = 0
  private dpr = Math.min(1.5, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)
  private slow = 0
  constructor(readonly canvas: HTMLCanvasElement, bg: string) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; this.renderer.setClearColor(new THREE.Color().setRGB(...hex(bg)), 1); this.renderer.sortObjects = true
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BITS * 3), 3)); g.setAttribute('aLook', new THREE.BufferAttribute(new Float32Array(BITS * 4), 4)); g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(BITS * 3), 3))
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: BIT_V, fragmentShader: BIT_F, transparent: true, depthTest: false, depthWrite: false, uniforms: { uPx: u(560) } })); this.points.frustumCulled = false; this.points.renderOrder = 900; this.scene.add(this.points)
    this.resize(); this.raf = requestAnimationFrame(this.loop)
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __fp?: Stage }).__fp = this
  }
  /** 그림 — 못 받으면 받을 때까지 다시 받는다(인터넷이 잠깐 끊긴 사이 배경이 비지 않게) */
  texture(id: ArtId) {
    const kept = TEX.get(id); if (kept) return kept
    const t = new THREE.Texture(); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.premultiplyAlpha = false; TEX.set(id, t)
    const pull = (n: number) => {
      const img = new Image(); let over = false
      const fail = () => { if (over) return; over = true; window.clearTimeout(slow); img.onload = img.onerror = null; img.src = ''; if (TEX.get(id) !== t) return; console.warn('[face-play] 그림을 다시 받습니다:', id, n + 1); window.setTimeout(() => { if (TEX.get(id) === t) pull(n + 1) }, Math.min(5000, 500 * 2 ** n)) }
      const slow = window.setTimeout(fail, 20000)
      img.onerror = fail; img.onload = () => { if (over) return; over = true; window.clearTimeout(slow); t.image = img; t.needsUpdate = true }; img.src = `/assets/kiosk-expansion/face-play/art/${id}.webp`
    }
    pull(0); return t
  }
  /** 부른 그림이 다 왔나 — 오래 걸리면 max 만큼만 기다린다 */
  async ready(max: number) { const end = performance.now() + max; while ([...TEX.values()].some((t) => !t.image) && performance.now() < end) await new Promise((r) => setTimeout(r, 60)) }
  /** 그림을 미리 받는다 — 장면이 바뀔 때 빈 판이 안 보이게 */
  warm(ids: ArtId[]) { ids.forEach((id) => this.texture(id)) }
  board(id: ArtId, style: Style, order = 1, glass = false) { const b = new Board(this, id, style, order, glass); this.boards.push(b); return b }
  drop(b: Board) { this.boards = this.boards.filter((x) => x !== b); b.dispose() }
  feed(faces: Seen[]) { for (const b of this.boards) if (b.live) { const f = faces.find((x) => x.slot === b.slot); if (f) b.put(f) } }
  to<T extends object>(o: T, to: Partial<Record<keyof T, number>>, ms: number, ease: keyof typeof EASE = 'out') {
    const from: Record<string, number> = {}; for (const k in to) from[k] = (o as Record<string, number>)[k]
    this.tweens = this.tweens.filter((w) => w.o !== (o as unknown) || !Object.keys(to).some((k) => k in w.to))
    return new Promise<void>((done) => this.tweens.push({ o: o as Record<string, unknown>, from, to: to as Record<string, number>, at: performance.now(), ms, ease: EASE[ease], done }))
  }
  jolt(k = 1) { this.shake = Math.max(this.shake, k) }
  /** 흩날리기 — kind: 0 색종이 · 1 꽃잎 · 2 불티 · 3 비 · 4 동전 */
  burst(kind: 0 | 1 | 2 | 3 | 4, n: number, cols: string[], from: { x?: number; y?: number; spread?: number; up?: number; fall?: number; size?: number; life?: number } = {}) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.random(), s = from.spread ?? 0.5; this.bits.push({ x: (from.x ?? 0) + Math.cos(a) * r * 0.05 * s, y: (from.y ?? 0) + Math.sin(a) * r * 0.05, vx: Math.cos(a) * r * s, vy: Math.sin(a) * r * s * 0.7 + (from.up ?? 0), g: from.fall ?? 0.5, spin: (Math.random() - 0.5) * 8, turn: a, size: (from.size ?? 0.03) * (0.6 + Math.random() * 0.8), kind, col: hex(cols[i % cols.length]), life: (from.life ?? 4) * (0.7 + Math.random() * 0.5), sway: Math.random() * 6 }) }
    if (this.bits.length > BITS) this.bits.splice(0, this.bits.length - BITS)
  }
  /** 화면 어디선가 천천히 — 1초에 rate 개 */
  drift(dt: number, kind: 1 | 2 | 3, rate: number, cols: string[]) {
    if (Math.random() > rate * dt) return
    const up = kind === 2, c = hex(cols[Math.floor(Math.random() * cols.length)]), H = this.H / 2
    this.bits.push({ x: Math.random() * 1.1 - 0.55, y: up ? -H - 0.02 : H + 0.04, vx: kind === 3 ? -0.12 : (Math.random() - 0.5) * 0.06, vy: up ? 0.14 + Math.random() * 0.2 : kind === 3 ? -2.6 : -0.12 - Math.random() * 0.1, g: 0, spin: kind === 3 ? 0 : (Math.random() - 0.5) * 2, turn: kind === 3 ? 0.05 : Math.random() * 6, size: kind === 3 ? 0.12 : up ? 0.012 + Math.random() * 0.02 : 0.028 + Math.random() * 0.024, kind, col: c, life: kind === 3 ? 1 : 9, sway: kind === 3 ? 0 : Math.random() * 6 + 0.1 })
    if (this.bits.length > BITS) this.bits.shift()
  }
  clearBits() { this.bits = [] }
  resize() { const w = this.canvas.clientWidth || 560, h = this.canvas.clientHeight || 996; this.H = h / w; this.renderer.setPixelRatio(this.dpr * Math.min(2, Math.max(0.5, this.scale))); this.renderer.setSize(w, h, false); this.cam.top = this.H / 2; this.cam.bottom = -this.H / 2; this.cam.updateProjectionMatrix(); this.pix.value.set(this.canvas.width, this.canvas.height); (this.points.material as THREE.ShaderMaterial).uniforms.uPx.value = this.canvas.width }
  /** 창에 맞춰 통째로 키운 만큼(fv-fit) 더 촘촘히 그린다 */
  private scale = 1
  setScale(k: number) { this.scale = k; this.resize() }
  private loop = (ms: number) => {
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, (ms - this.last) / 1000 || 0.016); if (this.last) this.fps += (1000 / Math.max(1, ms - this.last) - this.fps) * 0.05; this.last = ms; this.time.value = (ms / 1000) % 1000
    // 느린 기기는 해상도를 낮춘다
    if (this.fps < 34) { this.slow += dt; if (this.slow > 2.5 && this.dpr > 0.7) { this.dpr *= 0.8; this.slow = 0; this.resize() } } else this.slow = 0
    const t = performance.now(), live: Tween[] = []
    for (const w of this.tweens) { const k = Math.min(1, (t - w.at) / w.ms), e = w.ease(k); for (const key in w.to) w.o[key] = mix(w.from[key], w.to[key], e); if (k < 1) live.push(w); else w.done() }
    this.tweens = live.concat(this.tweens.filter((w) => w.at > t))
    this.shake *= Math.exp(-dt * 7); this.shakeX = Math.sin(t * 0.09) * this.shake * 0.02; this.shakeY = Math.cos(t * 0.11) * this.shake * 0.02
    this.onFrame?.(dt, ms / 1000); this.draw(dt)
  }
  private draw(dt: number) {
    for (const b of this.boards) b.step(this.time.value, this.H)
    const g = this.points.geometry, p = g.attributes.position.array as Float32Array, l = g.attributes.aLook.array as Float32Array, c = g.attributes.aCol.array as Float32Array; this.bits = this.bits.filter((b) => (b.life -= dt) > 0 && b.y > -this.H)
    for (let i = 0; i < BITS; i++) { const b = this.bits[i]; if (!b) { l[i * 4] = 0; continue } b.vy -= b.g * dt; b.vx *= 1 - dt * 0.6; b.x += (b.vx + (b.sway ? Math.sin(b.life * 1.7 + b.sway) * 0.05 : 0)) * dt; b.y += b.vy * dt; b.turn += b.spin * dt; p.set([b.x, b.y, 0], i * 3); l.set([b.size, b.turn, b.kind, Math.min(1, b.life * 1.5)], i * 4); c.set(b.col, i * 3) }
    g.attributes.position.needsUpdate = g.attributes.aLook.needsUpdate = g.attributes.aCol.needsUpdate = true; this.renderer.render(this.scene, this.cam)
  }
  /** 그림에 얼굴을 끼워 따로 한 장 뽑는다(결과지 · 결과 화면). box 는 그림 안의 네모 [x, y, 폭, 높이] 0~1 */
  async compose(id: ArtId, style: Style, cut: FaceCut, width: number, box: readonly [number, number, number, number] = [0, 0, 1, 1], more: { warp?: Warp; lamp?: [number, number, number] } = {}): Promise<HTMLCanvasElement> {
    const tex = this.texture(id); for (let i = 0; i < 240 && !tex.image; i++) await new Promise((r) => setTimeout(r, 50))
    const keep = this.scene, side = new THREE.Scene(); this.scene = side
    const b = new Board(this, id, style, 1); this.scene = keep; b.cover = false; b.warp = more.warp ?? {}; if (more.lamp) b.lamp.set(...more.lamp); b.put(cut); const sx = this.shakeX, sy = this.shakeY; this.shakeX = this.shakeY = 0; b.step(this.time.value, 1); this.shakeX = sx; this.shakeY = sy
    const w = Math.round(width), h = Math.round((width * box[3] * b.ratio) / box[2]), rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 }), cam = new THREE.OrthographicCamera(box[0] - 0.5, box[0] + box[2] - 0.5, (0.5 - box[1]) * b.ratio, (0.5 - box[1] - box[3]) * b.ratio, -10, 10), was = this.pix.value.clone()
    this.pix.value.set(w, h); this.renderer.setRenderTarget(rt); this.renderer.clear(); this.renderer.render(side, cam); const px = new Uint8Array(w * h * 4); this.renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); this.renderer.setRenderTarget(null); this.pix.value.copy(was)
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!, im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; g.putImageData(im, 0, 0)
    rt.dispose(); b.dispose(); side.clear(); return c
  }
  dispose() { cancelAnimationFrame(this.raf); this.boards.forEach((b) => b.dispose()); this.boards = []; TEX.forEach((t) => t.dispose()); TEX.clear(); this.points.geometry.dispose(); this.renderer.dispose() }
}
export type { Pt }
