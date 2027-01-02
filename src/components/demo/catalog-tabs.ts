export type DemoTab = 'programs' | 'cases' | 'dev'
/** 탭마다 주소 끝 — 링크로 바로 열 수 있다(/kiosk-demo#dev) */
export const DEMO_TAB_HASH: Record<DemoTab, string> = { programs: '', cases: '#cases', dev: '#dev' }
export interface DemoFilterItem { id: string; label: string }
