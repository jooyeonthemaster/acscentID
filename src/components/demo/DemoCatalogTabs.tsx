'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { DEMO_TAB_HASH, type DemoFilterItem, type DemoTab } from './catalog-tabs'

// 데모 모음집의 위 탭(프로그램 · 행사 사례 · 개발중)과 분류 단추. 카드는 서버에서 그려 받고, 여기서는 보이고 숨기기만 한다.

const TABS: { id: DemoTab; label: string }[] = [{ id: 'programs', label: '프로그램' }, { id: 'cases', label: '행사 사례' }, { id: 'dev', label: '개발중' }]

export function DemoCatalogTabs({ filters, counts, programs, cases, dev }: { filters: DemoFilterItem[]; counts: Record<DemoTab, number>; programs: ReactNode; cases: ReactNode; dev: ReactNode }) {
  const [tab, setTab] = useState<DemoTab>('programs')
  const [group, setGroup] = useState('all')
  useEffect(() => {
    const read = () => setTab(TABS.find((t) => t.id !== 'programs' && window.location.hash === DEMO_TAB_HASH[t.id])?.id ?? 'programs')
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const pick = (next: DemoTab) => {
    setTab(next)
    window.history.replaceState(null, '', DEMO_TAB_HASH[next] || window.location.pathname + window.location.search)
  }
  return (
    <>
      <div className="dc-bar">
        <div className="dc-tabs" role="tablist" aria-label="모음집 보기">
          {TABS.map((t) => <button key={t.id} type="button" role="tab" id={`dc-tab-${t.id}`} aria-controls={`dc-${t.id}`} aria-selected={tab === t.id} onClick={() => pick(t.id)}>{t.label}<span>{counts[t.id]}</span></button>)}
        </div>
        {tab === 'programs' && (
          <div className="dc-filters" role="group" aria-label="분류">
            {filters.map((f) => <button key={f.id} type="button" aria-pressed={group === f.id} onClick={() => setGroup(f.id)}>{f.label}</button>)}
          </div>
        )}
      </div>
      <div id="dc-programs" role="tabpanel" aria-labelledby="dc-tab-programs" hidden={tab !== 'programs'} data-group={group} className="dc-panel">{programs}</div>
      <div id="dc-cases" role="tabpanel" aria-labelledby="dc-tab-cases" hidden={tab !== 'cases'} className="dc-panel">{cases}</div>
      <div id="dc-dev" role="tabpanel" aria-labelledby="dc-tab-dev" hidden={tab !== 'dev'} className="dc-panel">{dev}</div>
    </>
  )
}
