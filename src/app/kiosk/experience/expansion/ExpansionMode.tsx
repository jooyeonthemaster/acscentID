'use client'

import dynamic from 'next/dynamic'
import { useKx } from '../kx'
import type { PreferenceId } from '@/lib/kiosk/expansion/types'
import './expansion.css'

const PreferenceMode = dynamic(() => import('./PreferenceMode'), { ssr:false })
const CameraModes = dynamic(() => import('./CameraModes'), { ssr:false })
const ParticipantModes = dynamic(() => import('./ParticipantModes'), { ssr:false })
const InteractiveModes = dynamic(() => import('./InteractiveModes'), { ssr:false })
const HousingModes = dynamic(() => import('./HousingModes'), { ssr:false })
const SommelierNhMode = dynamic(() => import('./SommelierNhSwitch'), { ssr:false })
// 운세 뽑기(2026-12-09) — 통 흔들기 · 번호 막대 · 영수증 운세지. 스킨 두 개(RETRO · SANGTONG), docs/kiosk-fortune.md
const FortuneMode = dynamic(() => import('./fortune/FortuneMode'), { ssr:false })
// 얼굴값(2026-12-31) — 선 채로 재는 관상 · 1m 결과지, docs/kiosk-face-value.md
const FaceValueMode = dynamic(() => import('./face-value/FaceValueSwitch'), { ssr:false })
// 얼굴 놀이 다섯(2027-01-01 데모) — docs/kiosk-face-play.md
const FacePlayMode = dynamic(() => import('./face-play/FacePlaySwitch'), { ssr:false })

export default function ExpansionMode() {
  const { id } = useKx()
  return <div className="ex-shell">{id === 'fortune' ? <FortuneMode /> : id === 'face-value' ? <FaceValueMode /> : id === 'face-play' ? <FacePlayMode /> : id === 'sommelier-nh' ? <SommelierNhMode /> : id === 'housing-scent' || id === 'housing-mate' || id === 'housing-home' ? <HousingModes id={id} /> : id === 'lookalike' || id === 'palm' || id === 'face' ? <CameraModes id={id} /> : id === 'team' || id === 'couple' ? <ParticipantModes id={id} /> : id === 'science' || id === 'product' || id === 'vision-wall' || id === 'heritage' ? <InteractiveModes id={id} /> : <PreferenceMode id={id as PreferenceId} />}</div>
}
