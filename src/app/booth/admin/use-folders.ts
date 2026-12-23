'use client'

// 프로그램 묶음 — 서버(모든 부스 공통)에서 받고 저장한다. src/lib/booth/folders.ts · /api/screen-backgrounds/folders
import { useCallback, useEffect, useRef, useState } from 'react'
import { cleanFolders, type BoothFolder } from '@/lib/booth/folders'

const CACHE = 'acscent-booth-folders-cache-v1'

function cached(): BoothFolder[] {
  try { return cleanFolders(JSON.parse(localStorage.getItem(CACHE) || '[]')) } catch { return [] }
}

export function useBoothFolders() {
  // 인터넷이 끊겨도 마지막으로 받은 묶음은 보이게(누르면 모드 바꾸기는 세션이 있어야 하지만 보기는 된다)
  const [folders, setFolders] = useState<BoothFolder[]>(cached)
  const version = useRef<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loadedAt, setLoadedAt] = useState<number | null>(null)

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const response = await fetch('/api/screen-backgrounds/folders', { cache: 'no-store', signal: AbortSignal.timeout(12000) })
      const data = await response.json().catch(() => null) as { folders?: unknown; version?: unknown; error?: unknown } | null
      if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : '묶음 목록을 불러오지 못했어요.')
      const next = cleanFolders(data?.folders)
      version.current = typeof data?.version === 'string' ? data.version : ''
      setFolders(next)
      setLoadedAt(Date.now())
      setError('')
      try { localStorage.setItem(CACHE, JSON.stringify(next)) } catch { /* 캐시는 없어도 된다 */ }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '묶음 목록을 불러오지 못했어요.')
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { void reload() }, [reload])

  /** 목록 통째로 저장 — 다른 부스가 먼저 고쳤으면 새로 받고 false */
  const save = useCallback(async (next: BoothFolder[]): Promise<boolean> => {
    if (version.current === null) { setError('묶음 목록을 아직 불러오지 못했어요. 새로고침을 눌러 주세요.'); return false }
    setSaving(true)
    try {
      const response = await fetch('/api/screen-backgrounds/folders', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folders: next, version: version.current }),
        signal: AbortSignal.timeout(12000),
      })
      const data = await response.json().catch(() => null) as { folders?: unknown; version?: unknown; error?: unknown } | null
      if (!response.ok) {
        setError(typeof data?.error === 'string' ? data.error : '묶음을 저장하지 못했어요.')
        if (response.status === 409) await reload()
        return false
      }
      const saved = cleanFolders(data?.folders)
      version.current = typeof data?.version === 'string' ? data.version : ''
      setFolders(saved)
      setLoadedAt(Date.now())
      setError('')
      try { localStorage.setItem(CACHE, JSON.stringify(saved)) } catch { /* 캐시는 없어도 된다 */ }
      return true
    } catch {
      setError('묶음을 저장하지 못했어요. 인터넷을 확인해 주세요.')
      return false
    } finally { setSaving(false) }
  }, [reload])

  return { folders, loading, saving, error, loadedAt, reload, save, clearError: () => setError('') }
}

export type BoothFolders = ReturnType<typeof useBoothFolders>
