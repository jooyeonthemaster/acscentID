'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { DEMO_CASES_HASH, type DemoFilterItem } from './catalog-tabs'

// 데모 모음집의 위 탭(프로그램 · 행사 사례)과 분류 단추. 카드는 서버에서 그려 받고, 여기서는 보이고 숨기기만 한다.

export function DemoCatalogTabs({ filters, counts, programs, cases }: { filters: DemoFilterItem[]; counts: { programs: number; cases: number }; programs: ReactNode; cases: ReactNode }) {
  const [tab, setTab] = useState<'programs' | 'cases'>('programs')
  const [group, setGroup] = useState('all')
  useEffect(() => {
    const read = () => setTab(window.location.hash === DEMO_CASES_HASH ? 'cases' : 'programs')
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const pick = (next: 'programs' | 'cases') => {
    setTab(next)
    window.history.replaceState(null, '', next === 'cases' ? DEMO_CASES_HASH : window.location.pathname + window.location.search)
  }
  return (
    <>
      <div className="dc-bar">
        <div className="dc-tabs" role="tablist" aria-label="모음집 보기">
          <button type="button" role="tab" id="dc-tab-programs" aria-controls="dc-programs" aria-selected={tab === 'programs'} onClick={() => pick('programs')}>프로그램<span>{counts.programs}</span></button>
          <button type="button" role="tab" id="dc-tab-cases" aria-controls="dc-cases" aria-selected={tab === 'cases'} onClick={() => pick('cases')}>행사 사례<span>{counts.cases}</span></button>
        </div>
        {tab === 'programs' && (
          <div className="dc-filters" role="group" aria-label="분류">
            {filters.map((f) => <button key={f.id} type="button" aria-pressed={group === f.id} onClick={() => setGroup(f.id)}>{f.label}</button>)}
          </div>
        )}
      </div>
      <div id="dc-programs" role="tabpanel" aria-labelledby="dc-tab-programs" hidden={tab !== 'programs'} data-group={group} className="dc-panel">{programs}</div>
      <div id="dc-cases" role="tabpanel" aria-labelledby="dc-tab-cases" hidden={tab !== 'cases'} className="dc-panel">{cases}</div>
    </>
  )
}
