import type { ReactNode } from 'react'
import './booth-demo.css'

// 기기 그림 — 데모 모음집(components/demo/DemoCatalog.tsx)과 고객 랜딩(nh · housing)이 같이 쓴다

/**
 * 매장 포토부스를 정면에서 본 모양 — 그림 파일 없이 코드로 그린다(booth-demo.css 의 .bd-booth).
 * 실물(2026-10 사진)의 특징만 옮겼다: 흰 세로 몸체 · 위 가운데 둥근 구멍 안의 캐논 렌즈 · 가운데 가로 화면(16:9) ·
 * 그 아래 가로로 긴 인화물 출구(오른쪽에 회색 받침). 몸체는 바닥까지 이어지므로 아래로 흐려진다.
 * print 가 있으면 출구에서 인화물이 나오는 모습.
 */
export function Booth({ children, print, className }: { children: ReactNode; print?: string; className?: string }) {
  return (
    <span className={`bd-booth${className ? ` ${className}` : ''}`}>
      <span className="bd-booth-body">
        <span className="bd-booth-cam" aria-hidden="true"><i /></span>
        <span className="bd-booth-screen">{children}</span>
        <span className="bd-booth-slot" aria-hidden="true"><i /></span>
        {print && (
          <span className="bd-booth-print" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={print} alt="" width={600} height={900} loading="lazy" decoding="async" />
          </span>
        )}
      </span>
    </span>
  )
}
