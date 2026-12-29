import { useEffect, useState } from 'react'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { ModalDialog } from '../components/ModalDialog'
import { Pagination } from '../components/Pagination'
import { StatCard, type StatCardData } from '../components/StatCard'
import { UserIdentity } from '../components/UserIdentity'
import { api, ApiError, type StorageUserRow } from '../lib/api'
import {
  formatPct,
  formatStorage,
  NEON_FREE_STORAGE_BYTES,
  pct,
} from '../lib/format'
import { Icon } from '../components/Icon'

const PAGE_SIZE = 20

const actionButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

function QuotaCell({ row }: { row: StorageUserRow }) {
  const quotaPct =
    row.quota_limit > 0
      ? Math.min(100, Math.round((row.quota_used / row.quota_limit) * 100))
      : 0
  return (
    <div className="min-w-[120px]">
      <p className="text-xs font-medium text-slate-700 tabular-nums">
        {row.quota_used.toLocaleString()} / {row.quota_limit.toLocaleString()}
      </p>
      <div
        role="progressbar"
        aria-label="Monthly quota used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={quotaPct}
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-slate-900"
          style={{ width: `${row.quota_used > 0 ? Math.max(2, quotaPct) : 0}%` }}
        />
      </div>
    </div>
  )
}

export function StoragePage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<StorageUserRow[]>([])
  const [total, setTotal] = useState(0)
  const [databaseBytes, setDatabaseBytes] = useState<number | null>(null)
  const [appBytes, setAppBytes] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [freeTarget, setFreeTarget] = useState<StorageUserRow | null>(null)
  const [freeBusy, setFreeBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .adminStorage({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        setRows(res.users)
        setTotal(res.total)
        setDatabaseBytes(res.database_bytes)
        setAppBytes(res.app_storage_bytes)
        setError(null)
        if (res.users.length === 0 && res.total > 0 && page > 1) {
          setPage(Math.max(1, Math.ceil(res.total / PAGE_SIZE)))
          return
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : 'Failed to load storage.',
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page, refreshKey])

  const reload = () => {
    setLoading(true)
    setRefreshKey((key) => key + 1)
  }

  const changePage = (next: number) => {
    if (next === page) return
    setLoading(true)
    setPage(next)
  }

  const handleFreeSpace = async () => {
    if (!freeTarget) return
    const target = freeTarget
    setFreeBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await api.freeUserSpace(target.id)
      setFreeTarget(null)
      setNotice(`${target.email}: ${res.message}`)
      reload()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to free up space.',
      )
    } finally {
      setFreeBusy(false)
    }
  }

  const appPct = appBytes === null ? 0 : pct(appBytes, NEON_FREE_STORAGE_BYTES)
  const dbPct =
    databaseBytes === null ? 0 : pct(databaseBytes, NEON_FREE_STORAGE_BYTES)
  const remainingBytes =
    databaseBytes === null
      ? null
      : Math.max(0, NEON_FREE_STORAGE_BYTES - databaseBytes)

  const summaryCards: StatCardData[] = [
    {
      label: 'Application data',
      display: formatStorage(appBytes ?? undefined),
      hint:
        appBytes === null
          ? 'User tables including indexes'
          : `${formatPct(appPct)}% of the 1 GiB Neon free tier · user tables incl. indexes`,
      progress: appBytes === null ? undefined : Math.min(100, appPct),
    },
    {
      label: 'Database size',
      display: formatStorage(databaseBytes ?? undefined),
      hint:
        databaseBytes === null
          ? 'Full Postgres database'
          : `${formatPct(dbPct)}% of the 1 GiB Neon free tier · includes Postgres catalogs`,
      progress: databaseBytes === null ? undefined : Math.min(100, dbPct),
    },
    {
      label: 'Free tier remaining',
      display: remainingBytes === null ? '—' : formatStorage(remainingBytes),
      hint: 'Headroom before the 1 GiB Neon free-tier limit',
    },
  ]

  const columns: DataTableColumn<StorageUserRow>[] = [
    {
      key: 'user',
      header: 'User',
      render: (row) => <UserIdentity user={row} />,
    },
    {
      key: 'forms',
      header: 'Forms',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <span className="tabular-nums">{row.forms_count.toLocaleString()}</span>
      ),
    },
    {
      key: 'submissions',
      header: 'Submissions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <span className="tabular-nums">
          {row.submissions_count.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'leads',
      header: 'Leads',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <span className="tabular-nums">{row.leads_count.toLocaleString()}</span>
      ),
    },
    {
      key: 'storage',
      header: 'Storage',
      headerClassName: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (row) => (
        <span className="font-medium tabular-nums text-slate-900">
          {formatStorage(row.storage_bytes)}
        </span>
      ),
    },
    {
      key: 'quota',
      header: 'Monthly quota',
      render: (row) => <QuotaCell row={row} />,
    },
    {
      key: 'actions',
      header: 'Actions',
      cellClassName: 'whitespace-nowrap',
      render: (row) => {
        const nothingToFree =
          row.submissions_count === 0 &&
          row.leads_count === 0 &&
          row.quota_used === 0
        return (
          <button
            type="button"
            disabled={freeBusy || nothingToFree}
            title={
              nothingToFree
                ? 'No stored submissions, leads, or quota usage to free'
                : undefined
            }
            onClick={() => setFreeTarget(row)}
            className={`${actionButtonClass} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
          >
            <Icon name="eraser" className="h-3.5 w-3.5" />
            Free up space
          </button>
        )
      },
    },
  ]

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <section aria-labelledby="storage-summary-heading">
        <h2
          id="storage-summary-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Storage overview
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Neon free-tier usage and the size of the Postgres database.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {summaryCards.map((stat) => (
            <StatCard key={stat.label} stat={stat} />
          ))}
        </div>
      </section>

      <section aria-labelledby="storage-users-heading" className="mt-10">
        <h2
          id="storage-users-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Per-user storage
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Approximate stored bytes for each user’s rows, plus their account
          monthly quota consumption. Free space clears all-time stored
          submissions and leads and resets the account quota so the database
          and the Resend-linked allowance are freed.
        </p>

        {notice && (
          <div
            role="status"
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:underline"
            >
              <Icon name="x" className="h-3.5 w-3.5" />
              Dismiss
            </button>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
            >
              <Icon name="x" className="h-3.5 w-3.5" />
              Dismiss
            </button>
          </div>
        )}

        <div className="mt-5 space-y-4">
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(row) => row.id}
            loading={loading}
            loadingLabel="Loading storage…"
            emptyMessage="No users found."
            ariaLabel="Per-user storage"
            minWidthClass="min-w-[940px]"
          />

          <Pagination
            page={page}
            pageCount={pageCount}
            onPageChange={changePage}
            totalItems={total}
            pageSize={PAGE_SIZE}
            disabled={loading}
            ariaLabel="Storage pagination"
            className="rounded-xl border"
          />
        </div>
      </section>

      <ModalDialog
        open={freeTarget !== null}
        onClose={() => {
          if (!freeBusy) setFreeTarget(null)
        }}
        maxWidthClass="max-w-md"
        title="Free up space for this user?"
        description={
          freeTarget
            ? `${freeTarget.email} has ${freeTarget.submissions_count.toLocaleString()} submission(s), ${freeTarget.leads_count.toLocaleString()} lead(s), and a monthly quota counter of ${freeTarget.quota_used.toLocaleString()} / ${freeTarget.quota_limit.toLocaleString()}.`
            : undefined
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            This permanently deletes all of their stored usage data — every
            submission and lead, across all time — and resets the account's
            monthly quota counter (and per-form display counters). Forms, API
            tokens, and the account itself are kept. Postgres pages are
            vacuumed for reuse and the monthly allowance that counts toward the
            shared Resend cap is freed (Resend’s own monthly counter is not
            reset).
          </p>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={freeBusy}
              onClick={() => setFreeTarget(null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <Icon name="x" className="h-4 w-4" />
              Cancel
            </button>
            <button
              type="button"
              disabled={freeBusy}
              onClick={() => void handleFreeSpace()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              <Icon name="eraser" className="h-4 w-4" />
              {freeBusy ? 'Freeing space…' : 'Free up space'}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  )
}
