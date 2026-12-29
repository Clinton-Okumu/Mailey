import { useEffect, useState } from 'react'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { Pagination } from '../components/Pagination'
import { UsageDetailModal } from '../components/UsageDetailModal'
import { UserIdentity } from '../components/UserIdentity'
import { api, ApiError, type AdminUsageRow } from '../lib/api'
import { Icon } from '../components/Icon'

const PAGE_SIZE = 20

function QuotaCell({ row }: { row: AdminUsageRow }) {
  const pct =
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
        aria-valuenow={pct}
        className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
      >
        <div
          className="h-full rounded-full bg-slate-900"
          style={{ width: `${row.quota_used > 0 ? Math.max(2, pct) : 0}%` }}
        />
      </div>
    </div>
  )
}

export function UsagePage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<AdminUsageRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewTarget, setViewTarget] = useState<AdminUsageRow | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .adminUsage({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        setRows(res.users)
        setTotal(res.total)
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
          err instanceof ApiError ? err.message : 'Failed to load usage.',
        )
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [page])

  const changePage = (next: number) => {
    if (next === page) return
    setLoading(true)
    setPage(next)
  }

  const columns: DataTableColumn<AdminUsageRow>[] = [
    {
      key: 'user',
      header: 'User',
      render: (row) => <UserIdentity user={row} />,
    },
    {
      key: 'plan',
      header: 'Plan',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900 capitalize">{row.plan}</p>
          <p className="text-xs text-slate-500 capitalize">
            {row.account_type}
          </p>
        </div>
      ),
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
      key: 'quota',
      header: 'Monthly quota',
      render: (row) => <QuotaCell row={row} />,
    },
    {
      key: 'month',
      header: 'This month',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <span className="tabular-nums">
          {row.submissions_this_month.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Total submissions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <span className="tabular-nums">
          {row.submissions_total.toLocaleString()}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cellClassName: 'whitespace-nowrap',
      render: (row) => (
        <button
          type="button"
          onClick={() => setViewTarget(row)}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          <Icon name="chart" className="h-3.5 w-3.5" />
          View usage
        </button>
      ),
    },
  ]

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        loading={loading}
        loadingLabel="Loading usage…"
        emptyMessage="No usage to show yet."
        ariaLabel="Mailey user usage"
        minWidthClass="min-w-[860px]"
      />

      <Pagination
        page={page}
        pageCount={pageCount}
        onPageChange={changePage}
        totalItems={total}
        pageSize={PAGE_SIZE}
        disabled={loading}
        ariaLabel="Usage pagination"
        className="rounded-xl border"
      />

      {viewTarget && (
        <UsageDetailModal
          row={viewTarget}
          onClose={() => setViewTarget(null)}
        />
      )}
    </div>
  )
}
