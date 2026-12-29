import { useEffect, useState } from 'react'
import { api, ApiError, type AdminTotals } from './api'

export type CheckState = 'checking' | 'ok' | 'down'

export interface AdminOverviewState {
  totals: AdminTotals | null
  loadError: string | null
  backendState: CheckState
  dbState: CheckState
  latencyMs: number | null
  online: boolean
}

/**
 * Loads /api/v1/admin/overview and derives health states for the backend,
 * database, and device connectivity for the overview page.
 */
export function useAdminOverview(): AdminOverviewState {
  const [totals, setTotals] = useState<AdminTotals | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [backendState, setBackendState] = useState<CheckState>('checking')
  const [dbState, setDbState] = useState<CheckState>('checking')
  const [latencyMs, setLatencyMs] = useState<number | null>(null)
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const started = performance.now()

    api
      .adminOverview()
      .then((res) => {
        if (cancelled) return
        setLatencyMs(Math.round(performance.now() - started))
        setTotals(res.totals)
        setBackendState(res.health.backend === 'ok' ? 'ok' : 'down')
        setDbState(res.health.database === 'ok' ? 'ok' : 'down')
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLatencyMs(Math.round(performance.now() - started))
        if (err instanceof ApiError) {
          // The API answered, so the backend is up; the totals query failed.
          setBackendState('ok')
          setDbState('down')
          setLoadError(err.message)
          return
        }
        setBackendState('down')
        setDbState('down')
        setLoadError('Could not reach the Mailey API.')
      })

    return () => {
      cancelled = true
    }
  }, [])

  return { totals, loadError, backendState, dbState, latencyMs, online }
}
