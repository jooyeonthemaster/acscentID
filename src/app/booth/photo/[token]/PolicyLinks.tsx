import { ExternalLink, Phone } from 'lucide-react'
import { MYHOME_PORTAL, POLICY_NOTICE, type HousingPolicy } from '@/lib/booth/programs/housing-policy'

// HOME FIT! 나의 주거 처방전(주거복지대전 포토부스) — 인화물 · 저장 QR 로 연 폰 페이지의 정책 안내.
// 주소의 ?hp=정책 id(규칙이 고른 3개)만 받아 표(housing-policy.ts)의 이름 · 대상 · 한 줄 · 공식 안내 주소를 그대로 보여 준다(답은 주소에 없다).
// 사진 보관(7일)이 끝나도 이 안내는 남는다 — 인화물 QR 은 오래 쓰인다.
export default function PolicyLinks({ policies }: { policies: HousingPolicy[] }) {
  if (!policies.length) return null
  return (
    <section className="mt-8 w-full max-w-sm text-left" aria-label="맞춤 주거복지 정책">
      <h2 className="text-2xl font-bold break-keep">나에게 맞춘 주거복지 정책</h2>
      <p className="mt-1 text-[17px] text-white/80 break-keep">{POLICY_NOTICE}</p>
      <ol className="mt-4 grid gap-3">
        {policies.map((p, i) => (
          <li key={p.id} className="rounded-2xl bg-white/[0.07] p-4">
            <p className="text-[15px] font-bold text-emerald-300">{i + 1} · {p.operator}</p>
            <p className="mt-1 text-xl font-bold leading-snug break-keep">{p.name}</p>
            <p className="mt-1 text-[17px] text-white/90 leading-relaxed break-keep">{p.oneLine}</p>
            <p className="mt-1 text-[16px] text-white/70 break-keep">대상: {p.target}</p>
            {p.phoneNote && <p className="mt-2 rounded-xl bg-amber-300/15 px-3 py-2 text-[16px] font-bold text-amber-200 break-keep">{p.phoneNote}</p>}
            <a href={p.url} target="_blank" rel="noopener noreferrer" className="mt-3 flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-4 py-3 text-lg font-bold text-white">
              공식 안내 보기 <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ol>
      <a href={MYHOME_PORTAL.selfCheck} target="_blank" rel="noopener noreferrer" className="mt-4 flex items-center justify-center gap-2 rounded-full bg-white px-4 py-4 text-lg font-bold text-neutral-950">
        마이홈포털에서 자격 알아보기 <ExternalLink className="w-5 h-5" aria-hidden="true" />
      </a>
      <a href={`tel:${MYHOME_PORTAL.call}`} className="mt-3 flex items-center justify-center gap-2 rounded-full border border-white/30 px-4 py-3 text-lg font-bold">
        <Phone className="w-4 h-4" aria-hidden="true" /> {MYHOME_PORTAL.callName} {MYHOME_PORTAL.call}
      </a>
      <p className="mt-2 text-center text-[15px] text-white/65">{MYHOME_PORTAL.callHours}</p>
    </section>
  )
}
