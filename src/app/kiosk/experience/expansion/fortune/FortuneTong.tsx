'use client'

// 운세 뽑기 통 그림 — 코드로 그린다(흔들고 막대가 튀어나오는 움직임 때문에 한 장 그림이 아니라 부품으로).
//   RETRO: 70년대 문방구 뽑기 자판기의 둥근 통 — 크림 몸통 · 체리레드 띠 · 민트 이름판 · 크롬 뚜껑과 받침
//   SANGTONG: 전통 산통(육각 통) — 붉은 옻칠 · 황동 테 · 단청풍 띠(초록 바탕 · 붉은 · 노랑 · 쪽빛 꽃무늬)
// 특정 업체의 실제 운세 기계 모양을 본뜨지 않았고, 도리이 · 신사 · 일본어 글자는 넣지 않는다.

import type { FortuneSkin } from '@/lib/kiosk/expansion/fortune'

const STICK_TIPS = [-16, -9, -3, 4, 10, 16]

function RetroTong() {
  return <svg viewBox="0 0 260 390" className="ft-tong-svg" aria-hidden="true">
    <defs>
      <linearGradient id="ftr-body" x1="0" x2="1">
        <stop offset="0" stopColor="#d9c9a6" /><stop offset=".18" stopColor="#fbf1da" /><stop offset=".5" stopColor="#fff8ea" /><stop offset=".82" stopColor="#efe1c0" /><stop offset="1" stopColor="#cbb790" />
      </linearGradient>
      <linearGradient id="ftr-red" x1="0" x2="1">
        <stop offset="0" stopColor="#8f1720" /><stop offset=".25" stopColor="#d8323d" /><stop offset=".55" stopColor="#c4232f" /><stop offset="1" stopColor="#7d121b" />
      </linearGradient>
      <linearGradient id="ftr-chrome" x1="0" x2="1">
        <stop offset="0" stopColor="#7d8288" /><stop offset=".2" stopColor="#f4f6f8" /><stop offset=".42" stopColor="#a9afb5" /><stop offset=".62" stopColor="#ffffff" /><stop offset=".85" stopColor="#9aa0a6" /><stop offset="1" stopColor="#62676c" />
      </linearGradient>
      <linearGradient id="ftr-wood" x1="0" x2="1"><stop offset="0" stopColor="#c99a5b" /><stop offset=".5" stopColor="#efd3a1" /><stop offset="1" stopColor="#b88545" /></linearGradient>
    </defs>
    <ellipse cx="130" cy="374" rx="104" ry="12" fill="rgba(60,20,20,.22)" />
    {/* 받침 — 크롬 */}
    <rect x="34" y="330" width="192" height="36" rx="10" fill="url(#ftr-chrome)" stroke="#5b6066" strokeWidth="1.5" />
    <rect x="44" y="352" width="172" height="5" rx="2.5" fill="rgba(255,255,255,.55)" />
    {/* 몸통 */}
    <rect x="44" y="96" width="172" height="240" fill="url(#ftr-body)" stroke="#a58e66" strokeWidth="1.5" />
    <rect x="44" y="112" width="172" height="22" fill="url(#ftr-red)" />
    <rect x="44" y="300" width="172" height="22" fill="url(#ftr-red)" />
    {[118, 128, 306, 316].map((y) => <rect key={y} x="44" y={y} width="172" height="1.4" fill="rgba(255,255,255,.35)" />)}
    {/* 민트 이름판 */}
    <rect x="70" y="150" width="120" height="134" rx="14" fill="#83d3bd" stroke="#fdf3dc" strokeWidth="5" />
    <rect x="70" y="150" width="120" height="134" rx="14" fill="none" stroke="#2f7f6c" strokeWidth="1.5" />
    <text x="130" y="206" textAnchor="middle" className="ft-tong-mark">LUCKY!</text>
    <text x="130" y="236" textAnchor="middle" className="ft-tong-sub">운세 뽑기</text>
    {[[86, 166], [174, 166], [86, 268], [174, 268]].map(([x, y]) => <path key={`${x}${y}`} d={`M${x} ${y - 6}l1.8 4.2 4.2 1.8-4.2 1.8-1.8 4.2-1.8-4.2-4.2-1.8 4.2-1.8z`} fill="#fff7e2" />)}
    {/* 동전 넣는 곳처럼 보이는 크롬 단추(장식) */}
    <circle cx="130" cy="264" r="7" fill="url(#ftr-chrome)" stroke="#5b6066" />
    {/* 뚜껑 — 크롬, 가운데 구멍 */}
    <path d="M38 96 Q130 66 222 96 L222 104 Q130 78 38 104z" fill="url(#ftr-chrome)" stroke="#5b6066" strokeWidth="1.2" />
    <ellipse cx="130" cy="96" rx="92" ry="20" fill="url(#ftr-chrome)" stroke="#5b6066" strokeWidth="1.5" />
    <ellipse cx="130" cy="93" rx="40" ry="9" fill="#2a1c18" />
    {/* 구멍에서 비죽 나온 막대들 */}
    <g className="ft-tong-sticks">
      {STICK_TIPS.map((dx, i) => <g key={dx} transform={`translate(${130 + dx * 1.6} 92) rotate(${dx * 0.9})`}>
        <rect x="-4" y={-34 - (i % 3) * 7} width="8" height={40 + (i % 3) * 7} rx="3" fill="url(#ftr-wood)" stroke="#8a6432" strokeWidth=".8" />
        <rect x="-4" y={-34 - (i % 3) * 7} width="8" height="9" rx="3" fill="#c4232f" />
      </g>)}
    </g>
    <ellipse cx="130" cy="96" rx="40" ry="9" fill="none" stroke="#3b3f44" strokeWidth="2" />
  </svg>
}

function SangtongTong() {
  // 단청풍 꽃무늬 한 칸 — 초록 바탕에 붉은 꽃 · 노란 꽃술 · 쪽빛 테
  const flower = (cx: number, cy: number, r: number, key: string) => <g key={key}>
    <circle cx={cx} cy={cy} r={r} fill="#24527f" />
    {[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx={cx + Math.cos(a * Math.PI / 180) * r * 0.55} cy={cy + Math.sin(a * Math.PI / 180) * r * 0.55} rx={r * 0.42} ry={r * 0.26} transform={`rotate(${a} ${cx + Math.cos(a * Math.PI / 180) * r * 0.55} ${cy + Math.sin(a * Math.PI / 180) * r * 0.55})`} fill="#d23b2e" />)}
    <circle cx={cx} cy={cy} r={r * 0.28} fill="#f2c94c" />
    <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f4ecd8" strokeWidth="1.4" />
  </g>
  return <svg viewBox="0 0 260 390" className="ft-tong-svg" aria-hidden="true">
    <defs>
      <linearGradient id="fts-red" x1="0" x2="1">
        <stop offset="0" stopColor="#5a0c10" /><stop offset=".3" stopColor="#9c1a1d" /><stop offset=".48" stopColor="#c9393a" /><stop offset=".62" stopColor="#a11f22" /><stop offset="1" stopColor="#5f0d11" />
      </linearGradient>
      <linearGradient id="fts-side-l" x1="0" x2="1"><stop offset="0" stopColor="#3e070a" /><stop offset="1" stopColor="#7a1418" /></linearGradient>
      <linearGradient id="fts-side-r" x1="0" x2="1"><stop offset="0" stopColor="#7a1418" /><stop offset="1" stopColor="#3a0609" /></linearGradient>
      <linearGradient id="fts-brass" x1="0" x2="1">
        <stop offset="0" stopColor="#7c5a22" /><stop offset=".25" stopColor="#e9c46e" /><stop offset=".45" stopColor="#b8892f" /><stop offset=".65" stopColor="#f6dc93" /><stop offset="1" stopColor="#6f4f1c" />
      </linearGradient>
      <linearGradient id="fts-bamboo" x1="0" x2="1"><stop offset="0" stopColor="#b89254" /><stop offset=".5" stopColor="#ecd8a4" /><stop offset="1" stopColor="#a47c3c" /></linearGradient>
    </defs>
    <ellipse cx="130" cy="376" rx="100" ry="11" fill="rgba(40,10,10,.28)" />
    {/* 받침 — 황동 */}
    <path d="M40 336 L220 336 L230 362 L30 362z" fill="url(#fts-brass)" stroke="#5a3f14" strokeWidth="1.2" />
    <rect x="26" y="360" width="208" height="8" rx="2" fill="#6f4f1c" />
    {/* 육각 몸통 — 왼쪽 · 가운데 · 오른쪽 면 */}
    <path d="M44 104 L80 112 L80 340 L44 332z" fill="url(#fts-side-l)" />
    <path d="M180 112 L216 104 L216 332 L180 340z" fill="url(#fts-side-r)" />
    <rect x="80" y="112" width="100" height="228" fill="url(#fts-red)" />
    {/* 옻칠 윤 */}
    <rect x="112" y="112" width="9" height="228" fill="rgba(255,220,210,.16)" />
    {/* 단청풍 띠 — 가운데 면 */}
    <rect x="80" y="150" width="100" height="74" fill="#1f6b55" />
    <rect x="80" y="150" width="100" height="6" fill="#d23b2e" /><rect x="80" y="218" width="100" height="6" fill="#d23b2e" />
    <rect x="80" y="156" width="100" height="3" fill="#f2c94c" /><rect x="80" y="215" width="100" height="3" fill="#f2c94c" />
    {flower(130, 187, 22, 'c')}
    {[[94, 172], [166, 172], [94, 202], [166, 202]].map(([x, y]) => <g key={`${x}-${y}`}><path d={`M${x} ${y - 8} L${x + 8} ${y} L${x} ${y + 8} L${x - 8} ${y}z`} fill="#24527f" stroke="#f4ecd8" strokeWidth="1" /><circle cx={x} cy={y} r="2.6" fill="#f2c94c" /></g>)}
    {/* 옆면 띠 — 줄무늬 */}
    <path d="M44 142 L80 150 L80 224 L44 216z" fill="#174f40" /><path d="M180 150 L216 142 L216 216 L180 224z" fill="#174f40" />
    {[0, 1, 2, 3].map((i) => <g key={i}><path d={`M44 ${152 + i * 16} L80 ${160 + i * 16} L80 ${166 + i * 16} L44 ${158 + i * 16}z`} fill={i % 2 ? '#24527f' : '#d23b2e'} /><path d={`M180 ${160 + i * 16} L216 ${152 + i * 16} L216 ${158 + i * 16} L180 ${166 + i * 16}z`} fill={i % 2 ? '#24527f' : '#d23b2e'} /></g>)}
    {/* 아래 둥근 꽃 장식(금) */}
    <circle cx="130" cy="282" r="20" fill="none" stroke="url(#fts-brass)" strokeWidth="3" />
    {[0, 90, 180, 270].map((a) => <ellipse key={a} cx={130 + Math.cos(a * Math.PI / 180) * 9} cy={282 + Math.sin(a * Math.PI / 180) * 9} rx="7" ry="4" transform={`rotate(${a} ${130 + Math.cos(a * Math.PI / 180) * 9} ${282 + Math.sin(a * Math.PI / 180) * 9})`} fill="#e9c46e" />)}
    <circle cx="130" cy="282" r="3.5" fill="#9c1a1d" />
    {/* 황동 테 — 위 · 아래, 징 */}
    {[118, 310].map((y) => <g key={y}>
      <path d={`M44 ${y - 6} L80 ${y + 2} L180 ${y + 2} L216 ${y - 6} L216 ${y + 10} L180 ${y + 18} L80 ${y + 18} L44 ${y + 10}z`} fill="url(#fts-brass)" stroke="#5a3f14" strokeWidth=".8" />
      {[96, 130, 164].map((x) => <circle key={x} cx={x} cy={y + 10} r="2.6" fill="#f6dc93" stroke="#5a3f14" strokeWidth=".6" />)}
    </g>)}
    {/* 아가리 — 육각 황동 테 + 어둠 */}
    <path d="M44 104 L80 88 L180 88 L216 104 L180 116 L80 116z" fill="url(#fts-brass)" stroke="#5a3f14" strokeWidth="1.2" />
    <path d="M62 103 L88 93 L172 93 L198 103 L172 111 L88 111z" fill="#1c0c0a" />
    <g className="ft-tong-sticks">
      {STICK_TIPS.map((dx, i) => <g key={dx} transform={`translate(${130 + dx * 2.6} 104) rotate(${dx * 0.7})`}>
        <rect x="-3.5" y={-46 - (i % 3) * 8} width="7" height={52 + (i % 3) * 8} rx="2" fill="url(#fts-bamboo)" stroke="#7d5a28" strokeWidth=".7" />
        <rect x="-3.5" y={-46 - (i % 3) * 8 + 14} width="7" height="1.6" fill="#7d5a28" />
        <rect x="-3.5" y={-46 - (i % 3) * 8} width="7" height="6" rx="2" fill="#b3261e" />
      </g>)}
    </g>
    <path d="M62 103 L88 93 L172 93 L198 103" fill="none" stroke="#3a2610" strokeWidth="1.5" />
  </svg>
}

export function FortuneTong({ skin }: { skin: FortuneSkin }) {
  return skin === 'sangtong' ? <SangtongTong /> : <RetroTong />
}
