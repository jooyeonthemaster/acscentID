// 얼굴값 효과판의 셰이더. 디자인은 defines 로 갈린다(looks.ts): LOOK 0 형광 · 1 부적 · 2 탈 · 3 목판, LIGHT = 밝은 종이 바탕.
// 형광은 사진을 두 색 망점으로, 나머지 셋은 어두울수록 굵어지는 목판 물결선으로 그린다. 탈은 손님의 3D 얼굴에 깎은 나무 결을 입힌다.

const PICTURE = /* glsl */ `
uniform sampler2D uPic; uniform vec4 uCrop; uniform vec2 uLevels; uniform float uTime;
const vec3 INK = C_INK, PAPER = C_PAPER, PINK = C_PINK, YEL = C_YEL;
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
/* 사진 자리(왼쪽 위가 0,0 · 거울 좌표)의 밝기 */
float lumAt(vec2 p){ vec3 c = texture2D(uPic, vec2(uCrop.x + p.x*uCrop.z, 1. - (uCrop.y + p.y*uCrop.w))).rgb; return pow(clamp((dot(c, vec3(.299,.587,.114)) - uLevels.x)/max(.05,uLevels.y-uLevels.x),0.,1.),.9); }
vec3 ramp(float v){
  vec3 c = mix(INK, vec3(.27,.02,.24), smoothstep(0.,.26,v));
  c = mix(c, PINK, smoothstep(.2,.56,v));
  c = mix(c, vec3(1.,.62,.36), smoothstep(.54,.76,v));
  return mix(c, YEL, smoothstep(.72,.97,v));
}
/* 사진을 형광 두 색으로 — 살결이 노랑으로 날아가지 않게 가운데를 눌러 준다 */
vec3 hot(float v){ return ramp(pow(v,1.7)*.96); }
`
/** 목판 선 — 조각 셰이더에서만(fwidth) */
const CARVE = /* glsl */ `
#if LOOK > 0
/* 목판 선의 재료 — x: 부드럽게 뭉갠 밝기, y: 둘레보다 어두운 정도(이목구비의 윤곽) */
vec2 tone(vec2 p){
  const vec2 a = vec2(.0028,.0021), b = vec2(.017,.0128);
  float c = lumAt(p)*.36 + (lumAt(p+a)+lumAt(p-a)+lumAt(p+vec2(a.x,-a.y))+lumAt(p+vec2(-a.x,a.y)))*.16;
  float w = (lumAt(p+vec2(b.x,0.))+lumAt(p-vec2(b.x,0.))+lumAt(p+vec2(0.,b.y))+lumAt(p-vec2(0.,b.y)))*.25;
  return vec2(c, clamp((w-c-.045)*5.,0.,1.));
}
/* n = 사진 높이에 들어가는 선의 수. 어두울수록 선이 굵어지다가 먹으로 메워진다 */
float carve(vec2 p, float n, vec2 t){
  float k = n/196., y = (p.y*196. + 2.36*sin(p.x*10.8) + 26.5*p.x)*k, w = .5/max(fwidth(y),1e-4), v = t.x;
  float f = abs(fract(y + v*1.5)-.5)*2., d = max(pow(1.-v,1.15), t.y);
  return max(clamp((d*1.18-f-.1)*w+.5,0.,1.), 1.-smoothstep(.15,.22,v));
}
/* 탈 디자인의 사진색 — 위는 노랑, 아래로 분홍 */
vec3 dye(float y){ return mix(mix(YEL, PINK, smoothstep(.25,.62,y)), vec3(.16,.03,.12), smoothstep(.72,1.05,y)); }
#endif
`

const HEAD = /* glsl */ `
uniform sampler2D uLm; uniform vec3 uC; uniform float uW, uDock, uSize, uCover, uCoverY, uDeep; uniform mat3 uRot; uniform vec3 uPos;
vec3 lm(float i){ return texelFetch(uLm, ivec2(int(i+.5),0),0).xyz; }
vec3 nm(float i){ return texelFetch(uLm, ivec2(int(i+.5),1),0).xyz; }
vec2 picOf(vec3 w){ return vec2(w.x+.5, .5-w.y*.75); }
vec3 place(vec3 h){
  vec3 a = vec3(uC.xy*uCover + vec2(0.,uCoverY), 0.) + h*vec3(1.,1.,uDeep)*uW*uCover;
  /* 거울에 붙은 얼굴은 깊이가 있어도 사진의 그 자리에 떨어지게(카메라 거리 2.4) */
  a.xy *= 1. - a.z/2.4;
  return mix(a, uPos + uRot*h*uSize, uDock);
}
mat3 spin(vec3 k, float a){ float c=cos(a),s=sin(a),t=1.-c; return mat3(t*k.x*k.x+c,t*k.x*k.y+s*k.z,t*k.x*k.z-s*k.y, t*k.x*k.y-s*k.z,t*k.y*k.y+c,t*k.y*k.z+s*k.x, t*k.x*k.z+s*k.y,t*k.y*k.z-s*k.x,t*k.z*k.z+c); }
`

// ── 네모 한 장(배경 거울 · 부위 칸). 자리는 화면 좌표(-1~1)로 바로 준다
export const QUAD_V = /* glsl */ `
uniform vec4 uRect; varying vec2 vUv;
void main(){ vUv = vec2(position.x, 1.-position.y); gl_Position = vec4(mix(uRect.xy, uRect.zw, position.xy), 0., 1.); }`
export const QUAD_F = PICTURE + CARVE + /* glsl */ `
uniform sampler2D uMask; uniform vec3 uFill; uniform vec4 uView; uniform vec2 uFocus, uCells; uniform float uLines, uHole, uAlpha, uHeat, uWipe, uDot, uPix, uCut, uGlitch, uGain, uFall; varying vec2 vUv;
void main(){
  vec2 q = vUv;
  float row = floor(q.y*46.), tick = floor(uTime*22.);
  q.x += (hash(row*1.7+tick)-.5)*uGlitch*step(.55, hash(row+tick*3.1));
  vec2 at = uView.xy + q*uView.zw;
  if (uPix > 0.) { vec2 n = vec2(uPix, uPix*uCells.y/uCells.x); at = uView.xy + (floor(q*n)+.5)/n*uView.zw; }
  float far = length((at-uFocus)*vec2(1.,1.3333)), edge = far - uWipe;
  float cut = texture2D(uMask, vec2(at.x, 1.-at.y)).a;
#if LOOK > 0
  /* 찍힌 사진 위로 목판 선이 번져 나간다(uWipe). uDot 이 1이면 처음부터 선 */
  vec2 t = tone(at); float fade = clamp(uFall*smoothstep(.2,.6,far),0.,1.), got = max(uDot, uHeat*(1.-smoothstep(-.02,.02,edge)));
  t = mix(t, vec2(1.,0.), fade); float k = mix(1.-t.x, carve(at, uLines, t), got), gone = smoothstep(.4,.6,cut)*uCut;
#if LIGHT
  vec3 col = mix(mix(uFill, C_BG, fade), INK, k*(1.-gone));
  col = mix(col, PINK, clamp(1.3*exp(-edge*edge*1600.),0.,1.)*uHeat*(1.-uDot)*smoothstep(.06,.2,uWipe)*step(uWipe,1.7));
#else
  vec3 col = mix(mix(INK, PAPER, t.x), mix(dye(at.y), INK, k), uHeat*got)*uGain*(1.-fade*step(uHeat,.5)) + YEL*1.5*exp(-edge*edge*900.)*uHeat*smoothstep(.06,.25,uWipe)*step(uWipe,1.7);
  col = mix(col, INK, fade*.85);
#endif
  gl_FragColor = vec4(col, uAlpha*(1.-gone*uHole));
#else
  float v; float ink = 1.;
  if (uDot > .01) {
    /* 45도로 기운 망점 — 밝을수록 점이 크다 */
    vec2 g = mat2(.7071,.7071,-.7071,.7071)*(q*uCells);
    vec2 c = floor(g)+.5, back = mat2(.7071,-.7071,.7071,.7071)*c/uCells;
    float d = lumAt(uView.xy + back*uView.zw), r = sqrt(d)*.72, e = length(g-c), w = fwidth(e)+.02;
    float dots = 1.-smoothstep(r-w, r+w, e);
    v = mix(lumAt(at), clamp(d*.96+.04,0.,1.), uDot); ink = mix(1., dots, uDot);
  } else v = lumAt(at);
  float warm = uHeat*(1.-smoothstep(-.03,.03,edge));
  vec3 col = mix(mix(INK, PAPER, v), hot(v), warm);
  col += PINK*1.4*exp(-edge*edge*900.)*uHeat*smoothstep(.06,.25,uWipe)*step(uWipe,1.7);
  col *= mix(1., 1.-smoothstep(.2,.62,far), uFall);
  float gone = uCut*cut*smoothstep(-.1,.1, uCut*1.9 - far - .2*hash2(floor(at*90.)));
  col = mix(INK, col*uGain, ink);
  gl_FragColor = vec4(mix(col, INK, clamp(gone,0.,1.)), uAlpha);
#endif
}`

// ── 사람 판(형광 말고) — 배경을 오려 낸 사진 한 장을 얼굴 뒤에 세운다. 머리는 둥글게 휘어 3D 얼굴과 이어진다
export const PLATE_V = HEAD + /* glsl */ `
varying vec2 vPic; varying vec3 vH;
void main(){
  vPic = vec2(uv.x, 1.-uv.y); vec3 w = vec3(uv.x-.5, (uv.y-.5)*1.3333, 0.), h = (w-uC)/uW; vH = h;
  vec2 e = (h.xy-vec2(0.,.12))*vec2(1.25,1.); float r = dot(e,e);
  h.z = h.y < -.62 ? mix(-.2, -.42-.25*h.x*h.x, smoothstep(-.62,-1.,h.y)) : -.12-.42*min(r,1.6);
  gl_Position = projectionMatrix*viewMatrix*vec4(place(h),1.);
}`
export const PLATE_F = PICTURE + CARVE + /* glsl */ `
uniform sampler2D uMask; uniform float uAlpha, uLines; uniform vec4 uClip; varying vec2 vPic; varying vec3 vH;
void main(){
  if (gl_FragCoord.x < uClip.x || gl_FragCoord.y < uClip.y || gl_FragCoord.x > uClip.z || gl_FragCoord.y > uClip.w) discard;
#if LOOK > 0
  float here = 1.-smoothstep(.4,.6, texture2D(uMask, vec2(vPic.x,1.-vPic.y)).a); if (here < .01) discard;
  float k = carve(vPic, uLines, tone(vPic));
#if LIGHT
  vec3 c = mix(PAPER, INK, k);
#else
  vec3 c = mix(dye(vPic.y), INK, k)*(1.-smoothstep(-.9,-1.7,vH.y));
#endif
  gl_FragColor = vec4(c, here*uAlpha);
#endif
}`

// ── 얼굴 뒤의 무늬 — 부적 · 목판은 찍은 해, 탈은 피어나는 단청 꽃잎
export const HALO_V = /* glsl */ `
uniform vec4 uAt; uniform float uAspect; varying vec2 vP;
void main(){ vP = position.xy*2.; vec2 p = uAt.xy + vP*uAt.z; gl_Position = vec4(p.x*2., p.y*2.*uAspect, 0., 1.); }`
export const HALO_F = /* glsl */ `
uniform float uAlpha, uTime, uBloom, uCore; varying vec2 vP;
const vec3 INK = C_INK, PINK = C_PINK;
float petal(vec2 p, float rot, float r0, float len, float wd){
  float s = .392699, r = length(p), a = atan(p.y,p.x)+rot; a = mod(a+s*.5,s)-s*.5; len *= max(uBloom,.01);
  float t = (r-r0)/len; if (t < 0. || t > 1.) return 0.;
  float d = wd*.75*pow(sin(3.14159*t),.7) - abs(r*sin(a)); return smoothstep(0.,1.5*fwidth(r),d);
}
float ring(float r, float at, float w){ float d = abs(r-at); return 1.-smoothstep(w-fwidth(r)*1.5,w,d); }
void main(){
  float r = length(vP);
#if LIGHT
  float n = .006*sin(atan(vP.y,vP.x)*23.)*sin(atan(vP.y,vP.x)*7.+1.), a = 1.-smoothstep(.985-fwidth(r)*1.5,.985,r+n);
  gl_FragColor = vec4(PINK, a*uAlpha);
#else
  vec2 p = vP*300.; r *= 300.; float turn = uTime*.1, back = -uTime*.07+.19635; vec4 c = vec4(0.);
  #define LAY(col, m) { float q = m; c = vec4(mix(c.rgb,col,q), max(c.a,q)); }
  LAY(vec3(.17,.29,1.), petal(p,turn,212.,84.,30.)) LAY(INK, petal(p,turn,216.,64.,20.)) LAY(vec3(1.,.88,.23), petal(p,turn,218.,50.,14.))
  LAY(vec3(1.,.23,.13), petal(p,back,196.,66.,24.)) LAY(vec3(.96), petal(p,back,200.,46.,14.)) LAY(INK, petal(p,back,202.,30.,8.))
  LAY(INK, (1.-smoothstep(198.,200.,r))*uCore) LAY(vec3(0.,.71,.48), ring(r,197.,4.5)) LAY(vec3(.96), ring(r,184.,1.3))
  gl_FragColor = vec4(c.rgb, c.a*uAlpha);
#endif
}`

// ── 얼굴 겉면(삼각형 898개). uBurst 로 조각조각 날아갔다가 다시 붙는다
export const SKIN_V = HEAD + /* glsl */ `
attribute vec3 aTri; attribute float aAt; attribute vec4 aRnd; uniform float uBurst;
varying vec2 vPic; varying vec3 vH, vN; varying float vAway;
void main(){
  vec3 w = lm(aAt), mid = (lm(aTri.x)+lm(aTri.y)+lm(aTri.z))/3.;
  vec3 h = (w-uC)/uW, c = (mid-uC)/uW; vH = h; vPic = picOf(w);
  float a = clamp(uBurst*1.7 - aRnd.w*.7, 0., 1.); a = a*a*(3.-2.*a); vAway = a;
  vec3 k = normalize(aRnd.xyz-.5);
  h = c + spin(k, a*7.)*(h-c)*(1.+a*.6) + (normalize(c+vec3(0.,0.,.25)) + (aRnd.xyz-.5)*1.3)*a*vec3(1.5,1.9,1.3);
  vN = mat3(1.)*mix(nm(aAt), uRot*nm(aAt), uDock);
  gl_Position = projectionMatrix*viewMatrix*vec4(place(h),1.);
}`
export const SKIN_F = PICTURE + CARVE + /* glsl */ `
uniform float uAlpha, uPhoto, uHeat, uContour, uFill, uScan, uScanOn, uWood, uLines; uniform vec2 uBand; varying vec2 vPic; varying vec3 vH, vN; varying float vAway;
#if LOOK == 2
/* 깎은 나무 — 칼이 지나간 면마다 기울기가 다르고, 면 사이에 모서리가 선다 */
vec3 wood(vec3 n, float lum){
  vec2 q = vH.xy*vec2(12.,10.) + vH.z*4., c = floor(q); float d1 = 9., d2 = 9.; vec2 id = c;
  for (int j=-1;j<=1;j++) for (int i=-1;i<=1;i++) { vec2 o = c+vec2(float(i),float(j)), w = o+.5+.42*vec2(hash2(o)-.5,hash2(o+7.3)-.5)*2.; float d = dot(q-w,q-w); if (d<d1) { d2 = d1; d1 = d; id = o; } else if (d<d2) d2 = d; }
  vec3 m = normalize(n + .36*vec3(hash2(id+1.7)-.5, hash2(id+4.1)-.5, 0.)), l = normalize(vec3(-.5,.55,.72));
  float lit = max(0.,dot(m,l)), ridge = 1.-smoothstep(0.,.09,sqrt(d2)-sqrt(d1)), grain = sin(vH.y*120.+sin(vH.x*13.)*4.+vH.z*40.)*.5+.5;
  float v = (.16+.86*pow(lit,1.15))*mix(1., smoothstep(-.1,.6,lum), .8*uPhoto)*(1.-.1*grain) + ridge*.07*lit;
  vec3 k = mix(vec3(.045,.025,.03), vec3(.4,.08,.03), smoothstep(0.,.26,v)); k = mix(k, vec3(.86,.3,.1), smoothstep(.2,.56,v)); k = mix(k, vec3(1.,.8,.46), smoothstep(.56,.98,v));
  return k + vec3(1.,.82,.6)*pow(max(0.,dot(reflect(-l,m),vec3(0.,0.,1.))),26.)*.5 + vec3(.1,.16,.7)*pow(1.-abs(n.z),3.)*.5;
}
#endif
float rib(float d, float w){ float f = fract(d), e = min(f,1.-f); return 1.-smoothstep(0., fwidth(d)*w, e); }
void main(){
  vec3 n = normalize(vN); float sh = .1+.9*max(0.,dot(n,normalize(vec3(-.5,.45,.75))));
  float v = mix(sh*.85, lumAt(vPic)*.92+.04, uPhoto);
#if LOOK > 0
  /* 사진이 없을 때(첫 화면의 얼굴)는 빛과 그늘을 새긴다 */
  vec2 t = mix(vec2(clamp(sh*.84+.2,0.,1.), 0.), tone(vPic), uPhoto), at = mix(vec2(vH.x*.42+.5, .5-vH.y*.315), vPic, step(.5,uPhoto));
  float kk = carve(at, uLines, t), got = mix(1., smoothstep(uScan-.004,uScan+.004,vH.y), uScanOn), gl = vH.y-uScan;
  float on = smoothstep(uBand.x-.02,uBand.x,vH.y)*(1.-smoothstep(uBand.y,uBand.y+.02,vH.y))*uScanOn;
#if LIGHT
  kk = max(kk, smoothstep(.72,.92,1.-abs(n.z))*(1.-uPhoto));
  /* 아직 안 잰 곳은 흐린 밑그림, 재는 줄이 지나가면 먹이 찍힌다 */
  vec3 k = mix(PAPER, INK, kk*mix(.2,1.,got)); k = mix(k, k*PINK*1.02, on*got);
  k = mix(k, PINK, rib(vH.z*13.-uTime*.25, 1.6)*uContour*(1.-kk));
  k = mix(k, PINK, clamp(exp(-gl*gl*5000.)*1.6,0.,1.)*uScanOn);
  if (!gl_FrontFacing) k = PINK;
  gl_FragColor = vec4(mix(k, PINK, vAway*.5), uAlpha*(1.-vAway*.2));
#else
  vec3 k = mix(mix(dye(vPic.y), INK, kk), wood(n, lumAt(vPic)), uWood*got);
  k += YEL*on*got*.1 + vec3(1.,.93,.6)*uScanOn*(exp(-gl*gl*6000.)*1.9 + .5*exp(-gl*gl*260.)*step(0.,gl));
  if (!gl_FrontFacing) k = vec3(.3,.06,.03);
  gl_FragColor = vec4(k, uAlpha*(1.-vAway*.35));
#endif
#else
  vec3 c = mix(mix(INK,PAPER,v), hot(v), uHeat);
  float seen = mix(1., smoothstep(uScan-.004,uScan+.004,vH.y), uScanOn);
  float band = smoothstep(uBand.x-.02,uBand.x,vH.y)*(1.-smoothstep(uBand.y,uBand.y+.02,vH.y));
  c *= uFill*seen*mix(1., mix(.32,1.,band), uScanOn);
  float lines = rib(vH.z*17.-uTime*.35, 1.3);
  c += mix(PINK, YEL, band*uScanOn)*lines*uContour*(.55+.45*seen)*(.5+.6*sh);
  float g = (vH.y-uScan); c += YEL*uScanOn*(exp(-g*g*9000.)*1.2 + .22*exp(-g*g*260.)*step(0.,g));
  c += PINK*pow(1.-abs(n.z),3.)*.5*uFill;
  c = mix(c, c+PINK*.35, vAway);
  if (!gl_FrontFacing) c = mix(c, PINK*.35, .7);
  gl_FragColor = vec4(c + INK*(1.-uFill), uAlpha*(1.-vAway*.35));
#endif
}`

// ── 점 — 얼굴 위의 점과, 머리 · 어깨의 점(aKind 1). 흩어졌다가 모인다
export const DOTS_V = PICTURE + HEAD + /* glsl */ `
attribute vec3 aTri, aBary; attribute vec4 aRnd; attribute float aKind;
uniform sampler2D uMask; uniform float uScatter, uPx, uPhoto, uHeat, uBody, uDots, uScan, uScanOn; varying vec3 vCol; varying float vA;
void main(){
  vec3 w, n = vec3(0.,0.,1.); float on = uDots;
  if (aKind < .5) { w = lm(aTri.x)*aBary.x + lm(aTri.y)*aBary.y + lm(aTri.z)*aBary.z; n = nm(aTri.x)*aBary.x + nm(aTri.y)*aBary.y + nm(aTri.z)*aBary.z; }
  else w = vec3(aBary.x-.5, (.5-aBary.y)*1.3333, 0.);
  vec2 p = picOf(w); vec3 h = (w-uC)/uW;
  float v = mix(.1+.8*max(0.,dot(normalize(mix(n,uRot*n,uDock)),normalize(vec3(-.5,.45,.75)))), lumAt(p), uPhoto);
  if (aKind > .5) {
    /* 머리는 둥글게, 어깨는 뒤로 — 사진 한 장에서 만든 어림 깊이 */
    vec2 e = (h.xy-vec2(0.,.12))*vec2(1.25,1.); float r = dot(e,e);
    h.z = h.y < -.62 ? -.42-.25*abs(h.x)*abs(h.x) : -.02-.5*r;
    h.z += (v-.4)*.07;
    float face = 1.-smoothstep(.9,1.02,length((h.xy-vec2(0.,-.02))*vec2(2.05,1.62)));
    on = uBody*(1.-texture2D(uMask, vec2(p.x,1.-p.y)).a)*(1.-face)*smoothstep(-1.35,-.8,h.y);
  }
  float s = clamp(uScatter*1.9-aRnd.x*.9,0.,1.); s = s*s*(3.-2.*s);
  float ang = aRnd.y*6.2832+uTime*(.12+.3*aRnd.z), rad = .45+1.5*sqrt(aRnd.z);
  vec3 away = vec3(cos(ang)*rad, (aRnd.w-.5)*3.6+sin(uTime*.5+aRnd.y*9.)*.1, sin(ang)*rad*.9-.4);
  h = mix(h, away, s) + sin(s*3.1416)*vec3(sin(aRnd.y*40.),cos(aRnd.w*31.),sin(aRnd.z*23.))*.22;
  vec4 mv = viewMatrix*vec4(place(h),1.); gl_Position = projectionMatrix*mv;
  float below = mix(1., 1.-smoothstep(uScan-.01,uScan+.03,h.y), uScanOn*(1.-aKind));
  vCol = mix(PAPER*(.25+.9*v), mix(hot(clamp(v+.08,0.,1.)), ramp(.34+v*.4), aKind), uHeat); vCol += YEL*exp(-pow((h.y-uScan)*22.,2.))*uScanOn;
#if LIGHT
  vCol = aRnd.y > .72 ? PINK : INK;
#elif LOOK == 2
  vCol = mix(vec3(.9,.25,.08), vec3(1.,.8,.4), aRnd.y)*(.4+.8*v);
#endif
  vA = on*mix(1.,below,.9)*mix(.4+.6*v, .5, s);
  gl_PointSize = vA < .01 ? 0. : uPx*(.8+1.5*v+aRnd.z*.5)*(2.4/-mv.z)*mix(1.,1.3,s);
}`
export const DOTS_F = /* glsl */ `
varying vec3 vCol; varying float vA;
void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vCol, vA*(1.-smoothstep(.34,.5,d))); }`

// ── 선 — 그물과 이목구비. 굵기는 화면 픽셀로
export const LINE_V = HEAD + /* glsl */ `
attribute vec4 aEnds; attribute vec2 aPart, aCorner; attribute float aFeat, aRnd; uniform vec2 uView2; uniform float uDraw, uDrawFeat, uWide, uTime; varying float vSide, vFeat, vGlow;
void main(){
  float grow = clamp((aFeat > .5 ? uDrawFeat : uDraw)*1.6-aRnd*.6,0.,1.);
  /* 앞뒤 점까지 보고 곡선으로 잇는다 */
  vec3 p0 = lm(aEnds.x), p1 = lm(aEnds.y), p2 = lm(aEnds.z), p3 = lm(aEnds.w);
  vec3 c1 = .5*(p2-p0), c2 = p0-2.5*p1+2.*p2-.5*p3, c3 = .5*(p3-p0)+1.5*(p1-p2);
  float s = aPart.x, e = mix(aPart.x, aPart.y, grow);
  vec3 a = p1+s*(c1+s*(c2+s*c3)), b = p1+e*(c1+e*(c2+e*c3));
  vec4 p = projectionMatrix*viewMatrix*vec4(place((a-uC)/uW),1.), q = projectionMatrix*viewMatrix*vec4(place((b-uC)/uW),1.);
  vec2 d = normalize((q.xy/q.w-p.xy/p.w)*uView2+vec2(1e-5,0.)), o = vec2(-d.y,d.x);
  vec4 c = mix(p,q,aCorner.x); float w = (aFeat > .5 ? 2.6 : 1.1)*uWide;
  c.xy += o*aCorner.y*w/uView2*c.w; c.z -= .004*c.w;
  vSide = aCorner.y; vFeat = aFeat; vGlow = step(.001,grow)*(.45+.55*pow(.5+.5*sin(uTime*2.2+aRnd*40.),3.));
  gl_Position = c;
}`
export const LINE_F = /* glsl */ `
uniform vec3 uLine, uLineFeat; uniform float uAlpha; varying float vSide, vFeat, vGlow;
void main(){ float a = 1.-smoothstep(.45,1.,abs(vSide)); gl_FragColor = vec4(vFeat > .5 ? uLineFeat : uLine, a*uAlpha*(vFeat > .5 ? step(.001,vGlow) : vGlow*.62)); }`

// ── 결과지 — 아래 틈에서 나와 위로 올라가다 뒤로 말려 넘어간다
export const PAPER_V = /* glsl */ `
uniform float uOut, uLen, uWide, uBase, uTop, uTime; varying vec2 vUv; varying float vQ, vShade;
vec3 path(float q){
  float up = uTop-uBase, r = .34;
  vec3 p;
  if (q < up) p = vec3(0., uBase+q, .1*sin(3.1416*clamp(q/up,0.,1.)));
  else { float a = (q-up)/r; if (a < 3.1416) p = vec3(.05*a, uTop+r*sin(a), -r*(1.-cos(a))); else p = vec3(.157+.05*(a-3.1416), uTop-(q-up-3.1416*r), -2.*r-.1*(a-3.1416)); }
  float loose = smoothstep(0.,up,q);
  p.z += loose*.045*sin(q*5.-uTime*2.1); p.x += loose*.02*sin(q*2.3-uTime*1.3);
  return p;
}
void main(){
  float s = (1.-uv.y)*uLen, q = uOut-s; vQ = q; vUv = uv;
  vec3 p = path(max(q,0.)), n = path(max(q,0.)+.02);
  vec3 t = normalize(n-p); vShade = .62+.38*abs(t.y)+.25*t.z;
  p.x += (uv.x-.5)*uWide; p.z += (uv.x-.5)*.1;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.);
}`
export const PAPER_F = /* glsl */ `
uniform sampler2D uStrip; uniform float uAlpha; varying vec2 vUv; varying float vQ, vShade;
void main(){
  if (vQ < 0.) discard;
  vec3 c = gl_FrontFacing ? texture2D(uStrip, vUv).rgb : vec3(.86,.85,.83);
  c *= C_SHEET*min(1.,vShade); c = mix(c, c*mix(C_PINK,vec3(1.),.32), exp(-vQ*4.)*.9);
  gl_FragColor = vec4(c, uAlpha);
}`

// ── 마무리 — 번짐(1/4 크기) · 색 갈라짐 · 번쩍
export const FULL_V = /* glsl */ `varying vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy,0.,1.); }`
export const BLUR_F = /* glsl */ `
uniform sampler2D uSrc; uniform vec2 uStep; uniform float uCutoff; varying vec2 vUv;
vec3 t(vec2 o){ vec3 c = texture2D(uSrc, vUv+o*uStep).rgb; return c*(uCutoff<=0. ? 1. : smoothstep(uCutoff, uCutoff+.4, dot(c,vec3(.3,.5,.2)))); }
void main(){ gl_FragColor = vec4(t(vec2(0.))*.227 + (t(vec2(1.385))+t(vec2(-1.385)))*.316 + (t(vec2(3.231))+t(vec2(-3.231)))*.0703, 1.); }`
export const MIX_F = /* glsl */ `
uniform sampler2D uSrc, uGlowTex; uniform float uSplit, uFlash, uGlow, uTime, uShake; uniform vec3 uFlashCol; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 u = vUv; float row = floor(u.y*60.), k = floor(uTime*24.);
  u.x += (h(vec2(row,k))-.5)*uShake*step(.6,h(vec2(k,row)));
  vec2 o = vec2(uSplit,0.);
  vec3 c = vec3(texture2D(uSrc,u+o).r, texture2D(uSrc,u).g, texture2D(uSrc,u-o).b);
  c += texture2D(uGlowTex,u).rgb*uGlow;
  float vig = length((vUv-.5)*vec2(.9,1.)); c *= 1.-.45*smoothstep(.35,.85,vig)*(1.-float(LIGHT));
#if LIGHT
  c *= 1.-.028*(h(floor(gl_FragCoord.xy*vec2(.16,.5)))*.6+h(floor(gl_FragCoord.xy*vec2(.5,.12)))*.4);
#else
  c += (h(vUv*917.+fract(uTime))-.5)*.035;
#endif
  gl_FragColor = vec4(mix(c, uFlashCol, uFlash), 1.);
}`

// ── 둥글게 말린 결과지 — 가로로 누운 두루마리가 돌면서 글이 아래에서 위로 올라온다. 안쪽 겹은 오른쪽으로 조금씩 밀려 나와 말린 결이 보인다
export const ROLL_V = /* glsl */ `
uniform float uOff, uLen, uWide, uR, uTurns, uShow; uniform mat3 uRot; uniform vec3 uPos; varying vec2 vUv; varying vec3 vN; varying float vIn;
void main(){
  float a = -3.14159 + uv.y*6.28318*uTurns, lap = (a+3.14159)/6.28318, r = uR - .02*lap;
  vIn = lap; vUv = vec2(uv.x, 1. - (uOff - a*uR)/uLen);
  vec3 p = vec3((uv.x-.5)*uWide + .016*lap, r*sin(a), r*cos(a));
  vN = uRot*vec3(0., sin(a), cos(a));
  gl_Position = projectionMatrix*viewMatrix*vec4(uRot*p*uShow + uPos, 1.);
}`
export const ROLL_F = /* glsl */ `
uniform sampler2D uStrip; uniform float uAlpha, uFlat; varying vec2 vUv; varying vec3 vN; varying float vIn;
void main(){
  if (uFlat > .5) { gl_FragColor = vec4(LOOK == 3 ? C_INK : C_PINK, uAlpha); return; }
  vec3 n = normalize(vN); bool front = gl_FrontFacing;
  float d = front ? n.z : -n.z;
  vec3 c = front ? texture2D(uStrip, vUv).rgb : vec3(.8,.78,.77);
  c *= C_SHEET;
  // 가운데는 읽히게 밝고, 위아래로 넘어가며 형광 분홍이 스민다
  float lit = front ? smoothstep(-.1,.95,d) : .16+.34*max(0.,d);
  c = mix(c*C_SHADE*(.25+.75*max(0.,d)), c, lit);
  c *= 1. - .1*step(1.,vIn);
  float edge = min(vUv.x, 1.-vUv.x); c = mix(vec3(1.,.92,.95)*C_SHEET*(front ? max(.3,d) : .55), c, smoothstep(0.,.006,edge));
  gl_FragColor = vec4(c, uAlpha);
}`
