// MAKEUP! 영상판 팔레트의 화장품 그림(2026-11-19 사용자 지시: 단계를 글자 대신 화장품 모양으로, 실제로 화장하는 느낌) — 고른 색이 제품에 그대로 묻는다.
// 얼굴형 = 컨투어 브러시, 눈썹 = 브로우 펜슬, 아이 = 섀도 팔레트, 아이라인 = 리퀴드 라이너, 속눈썹 = 마스카라, 블러셔 = 블러셔 콤팩트, 립 = 립스틱, 헤어 = 염색 브러시.
// 금속 · 거울 그라데이션은 CosmeticDefs 한 번만 그려 두고 id 로 쓴다.
import type { MakeupTool } from './text'

const CASE = '#221a1e'

/** 금빛 테 · 거울 그라데이션 — 팔레트 안에 한 번 */
export function CosmeticDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <linearGradient id="mkv-gold" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#b98a4f" /><stop offset=".35" stopColor="#f6e1b5" /><stop offset=".7" stopColor="#c89a5c" /><stop offset="1" stopColor="#8f6633" />
        </linearGradient>
        <linearGradient id="mkv-mirror" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#eee8f0" /><stop offset=".45" stopColor="#bfb3c4" /><stop offset=".55" stopColor="#d8cfdc" /><stop offset="1" stopColor="#9d90a3" />
        </linearGradient>
        <linearGradient id="mkv-shine" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity=".28" /><stop offset=".3" stopColor="#fff" stopOpacity=".32" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".3" />
        </linearGradient>
      </defs>
    </svg>
  )
}

/** 한 단계의 화장품. color = 지금 고른 색, shades = 섀도 팔레트의 다른 칸 */
export function Cosmetic({ id, color, shades = [] }: { id: MakeupTool; color: string; shades?: string[] }) {
  return (
    <svg viewBox="0 0 40 64" aria-hidden="true" data-kind={id}>
      {id === 'lip' && <>
        {/* 립스틱 — 비스듬히 깎인 색 끝 · 금빛 통 */}
        <path d="M14 31V19q0-3 3-4.2L26 10v21z" fill={color} />
        <path d="M15.6 30V19.5q0-2 1.6-2.8" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        <rect x="12.5" y="29" width="15" height="12" rx="1" fill="url(#mkv-gold)" />
        <rect x="10.5" y="40" width="19" height="22" rx="2" fill={CASE} />
        <rect x="10.5" y="40" width="19" height="22" rx="2" fill="url(#mkv-shine)" />
        <rect x="10.5" y="40" width="19" height="2.4" fill="url(#mkv-gold)" />
      </>}
      {id === 'lash' && <>
        {/* 마스카라 — 통에서 뽑아 든 솔 */}
        <rect x="19.2" y="15" width="1.6" height="21" fill="#a99f9b" />
        <rect x="16" y="3" width="8" height="14" rx="4" fill={color} />
        {[5, 7.5, 10, 12.5, 15].map((y) => <path key={y} d={`M13.5 ${y}h13`} stroke={color} strokeWidth="1.1" strokeLinecap="round" />)}
        <rect x="14.5" y="35" width="11" height="27" rx="3.5" fill={CASE} />
        <rect x="14.5" y="35" width="11" height="27" rx="3.5" fill="url(#mkv-shine)" />
        <rect x="14.5" y="35" width="11" height="3.4" rx="1" fill="url(#mkv-gold)" />
      </>}
      {id === 'liner' && <>
        {/* 리퀴드 아이라이너 — 가는 붓 끝 */}
        <path d="M17.2 22L20 5l2.8 17z" fill={color} />
        <rect x="16.5" y="21" width="7" height="4" fill="url(#mkv-gold)" />
        <rect x="16" y="24.5" width="8" height="37" rx="2" fill={CASE} />
        <rect x="16" y="24.5" width="8" height="37" rx="2" fill="url(#mkv-shine)" />
        <rect x="16" y="44" width="8" height="1.6" fill="url(#mkv-gold)" />
      </>}
      {id === 'brow' && <>
        {/* 브로우 펜슬 — 깎은 나무 · 심, 끝에 스풀리 */}
        <path d="M16.8 20L20 6l3.2 14z" fill="#e9d2b2" />
        <path d="M18.9 10.8L20 6l1.1 4.8z" fill={color} />
        <rect x="16.8" y="19.5" width="6.4" height="34" fill={color} />
        <rect x="16.8" y="19.5" width="6.4" height="34" fill="url(#mkv-shine)" />
        <rect x="16.8" y="53" width="6.4" height="3" fill="url(#mkv-gold)" />
        <rect x="19.3" y="56" width="1.4" height="3" fill="#8a7f7a" />
        <rect x="17.4" y="58.5" width="5.2" height="4.6" rx="2.3" fill="#3a3034" />
        {[59.6, 61, 62.4].map((y) => <path key={y} d={`M16.4 ${y}h7.2`} stroke="#3a3034" strokeWidth=".8" />)}
      </>}
      {id === 'eye' && <>
        {/* 아이섀도 팔레트 — 거울 뚜껑을 연 네 칸, 왼쪽 위가 고른 색 */}
        <rect x="4" y="6" width="32" height="25" rx="3.5" fill={CASE} />
        <rect x="6.6" y="8.6" width="26.8" height="19.8" rx="2" fill="url(#mkv-mirror)" />
        <rect x="4" y="31" width="32" height="30" rx="3.5" fill={CASE} />
        <rect x="4" y="31" width="32" height="30" rx="3.5" fill="url(#mkv-shine)" opacity=".6" />
        {[color, ...shades].slice(0, 4).map((hex, i) => (
          <g key={i}>
            <rect x={i % 2 ? 21.4 : 7.6} y={i < 2 ? 34.4 : 47.4} width="11" height="11" rx="1.6" fill={hex} />
            <rect x={i % 2 ? 22.6 : 8.8} y={i < 2 ? 35.4 : 48.4} width="4" height="2" rx="1" fill="#fff" opacity=".35" />
          </g>
        ))}
        <rect x="6.6" y="33.2" width="13.4" height="13.4" rx="2.4" fill="none" stroke="url(#mkv-gold)" strokeWidth="1.2" />
      </>}
      {id === 'blush' && <>
        {/* 블러셔 콤팩트 — 둥근 거울 뚜껑 · 꽃 무늬 압축 가루 */}
        <ellipse cx="20" cy="22" rx="16" ry="15.5" fill={CASE} />
        <ellipse cx="20" cy="22" rx="12.6" ry="12.2" fill="url(#mkv-mirror)" />
        <rect x="15" y="36" width="10" height="4" rx="1" fill="url(#mkv-gold)" />
        <ellipse cx="20" cy="50" rx="17" ry="11" fill={CASE} />
        <ellipse cx="20" cy="49" rx="13.4" ry="8" fill={color} />
        <ellipse cx="20" cy="49" rx="13.4" ry="8" fill="none" stroke="url(#mkv-gold)" strokeWidth="1.2" />
        <path d="M20 43.5c2.6 2 2.6 3.8 0 5.5-2.6-1.7-2.6-3.5 0-5.5zm-6 5.5c2.6-1.4 4.3-1 5.5.2-1.2 1.6-3 1.8-5.5-.2zm12 0c-2.6-1.4-4.3-1-5.5.2 1.2 1.6 3 1.8 5.5-.2z" fill="#fff" opacity=".28" />
        <ellipse cx="14.5" cy="46" rx="3.4" ry="1.4" fill="#fff" opacity=".3" />
      </>}
      {id === 'shape' && <>
        {/* 컨투어 브러시 — 끝에 셰이딩 가루 */}
        <path d="M15 31C9.6 26 9.8 12.4 20 7.6 30.2 12.4 30.4 26 25 31z" fill="#f1e5da" />
        <path d="M12.3 21C12.6 14 16 9.6 20 7.6 24 9.6 27.4 14 27.7 21q-7.7 3-15.4 0z" fill={color} opacity=".92" />
        <path d="M16 28c-2-4-2-9 0-13" stroke="#fff" strokeOpacity=".4" strokeWidth="1.2" fill="none" strokeLinecap="round" />
        <rect x="14.6" y="30" width="10.8" height="11" rx="1" fill="url(#mkv-gold)" />
        <path d="M15.6 41h8.8l-1.4 21h-6z" fill={CASE} />
        <path d="M15.6 41h8.8l-1.4 21h-6z" fill="url(#mkv-shine)" />
      </>}
      {id === 'hair' && <>
        {/* 염색 브러시 — 납작한 솔에 염색약 · 꼬리빗 손잡이 */}
        <rect x="11" y="5" width="18" height="15" rx="1.6" fill={color} />
        {[14, 17, 20, 23, 26].map((x) => <path key={x} d={`M${x} 6v13`} stroke="#fff" strokeOpacity=".22" strokeWidth=".9" />)}
        <path d="M11 9q9 3 18 0" stroke="#fff" strokeOpacity=".3" strokeWidth="1.4" fill="none" />
        <rect x="10" y="19" width="20" height="8" rx="2" fill={CASE} />
        <rect x="10" y="19" width="20" height="8" rx="2" fill="url(#mkv-shine)" />
        <path d="M18.6 27h2.8l-.4 35h-2z" fill={CASE} />
      </>}
    </svg>
  )
}
