import { useEffect, useState } from 'react'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { ErrorExportModal } from '../components/ErrorExportModal'
import { ErrorFormModal } from '../components/ErrorFormModal'
import { ModalDialog } from '../components/ModalDialog'
import { Pagination } from '../components/Pagination'
import {
  api,
  ApiError,
  type ErrorPriority,
  type ErrorReport,
  type ErrorStatus,
} from '../lib/api'
import { Icon } from '../components/Icon'

const PAGE_SIZE = 20

type FormState =
  | { mode: 'create' }
  | { mode: 'edit'; report: ErrorReport }
  | null

const priorityBadge: Record<ErrorPriority, { pill: string; dot: string }> = {
  high: {
    pill: 'border-red-200 bg-red-50 text-red-700',
    dot: 'bg-red-700',
  },
  medium: {
    pill: 'border-amber-500 bg-slate-50 text-amber-500',
    dot: 'bg-amber-500',
  },
  low: {
    pill: 'border-slate-200 bg-slate-50 text-slate-600',
    dot: 'bg-slate-400',
  },
}

const actionButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

function PriorityBadge({ priority }: { priority: ErrorPriority }) {
  const tone = priorityBadge[priority] ?? priorityBadge.medium
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold capitalize ${tone.pill}`}
    >
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {priority}
    </span>
  )
}

export function ErrorTrackingPage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<ErrorReport[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [formState, setFormState] = useState<FormState>(null)
  const [deleteTarget, setDeleteTarget] = useState<ErrorReport | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [statusPendingId, setStatusPendingId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set())
  const [exportBusy, setExportBusy] = useState<string | null>(null)
  const [exportData, setExportData] = useState<{
    title: string
    errors: ErrorReport[]
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .adminErrors({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        setRows(res.errors)
        setTotal(res.total)
        setError(null)
        if (res.errors.length === 0 && res.total > 0 && page > 1) {
          setPage(Math.max(1, Math.ceil(res.total / PAGE_SIZE)))
          return
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : 'Failed to load errors.',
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
    setSelectedIds(new Set())
    setPage(next)
  }

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      const allSelected =
        rows.length > 0 && rows.every((row) => prev.has(row.id))
      if (allSelected) {
        rows.forEach((row) => next.delete(row.id))
      } else {
        rows.forEach((row) => next.add(row.id))
      }
      return next
    })
  }

  const runExport = async (
    key: string,
    ids: string[] | undefined,
    title: string,
  ) => {
    setExportBusy(key)
    setError(null)
    try {
      const res = await api.exportErrors(ids)
      setExportData({ title, errors: res.errors })
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to export errors.',
      )
    } finally {
      setExportBusy(null)
    }
  }

  const handleSaved = (_saved: ErrorReport, message: string) => {
    setFormState(null)
    setNotice(message)
    setError(null)
    // New/edited items may re-sort by priority, so refetch (first page for creates).
    if (formState?.mode === 'create' && page !== 1) {
      changePage(1)
      return
    }
    reload()
  }

  const handleStatusChange = async (
    row: ErrorReport,
    status: ErrorStatus,
  ) => {
    if (status === row.status) return
    setStatusPendingId(row.id)
    setError(null)
    setNotice(null)
    try {
      const res = await api.updateError(row.id, { status })
      setRows((prev) =>
        prev.map((item) => (item.id === res.report.id ? res.report : item)),
      )
      setNotice(
        `Marked “${res.report.title}” as ${res.report.status === 'open' ? 'open' : 'closed'}.`,
      )
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update status.',
      )
    } finally {
      setStatusPendingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteBusy(true)
    setError(null)
    setNotice(null)
    try {
      await api.deleteError(target.id)
      setDeleteTarget(null)
      setSelectedIds((prev) => {
        if (!prev.has(target.id)) return prev
        const next = new Set(prev)
        next.delete(target.id)
        return next
      })
      setNotice(`Deleted error “${target.title}”.`)
      if (rows.length === 1 && page > 1) {
        setLoading(true)
        setPage(page - 1)
      } else {
        reload()
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete error.',
      )
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns: DataTableColumn<ErrorReport>[] = [
    {
      key: 'title',
      header: 'Title',
      cellClassName: 'max-w-[220px]',
      render: (row) => (
        <p className="font-medium break-words text-slate-900">{row.title}</p>
      ),
    },
    {
      key: 'description',
      header: 'Description',
      cellClassName: 'max-w-[340px]',
      render: (row) =>
        row.description ? (
          <p className="line-clamp-2 text-sm break-words text-slate-600">
            {row.description}
          </p>
        ) : (
          <span className="text-sm text-slate-400">—</span>
        ),
    },
    {
      key: 'priority',
      header: 'Priority',
      render: (row) => <PriorityBadge priority={row.priority} />,
    },
    {
      key: 'status',
      header: 'Status',
      cellClassName: 'whitespace-nowrap',
      render: (row) => (
        <select
          aria-label={`Status for ${row.title}`}
          value={row.status}
          disabled={statusPendingId === row.id}
          onChange={(e) =>
            void handleStatusChange(row, e.target.value as ErrorStatus)
          }
          className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition focus:border-slate-900 disabled:opacity-60 ${
            row.status === 'open'
              ? 'border-amber-500 bg-slate-50 text-amber-500'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          <option value="open">Open</option>
          <option value="closed">Closed</option>
        </select>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cellClassName: 'whitespace-nowrap',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={exportBusy !== null}
            onClick={() =>
              void runExport(
                `row:${row.id}`,
                [row.id],
                `Export error — ${row.title}`,
              )
            }
            className={`${actionButtonClass} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
          >
            <Icon name="download" className="h-3.5 w-3.5" />
            {exportBusy === `row:${row.id}` ? 'Preparing…' : 'Export for AI'}
          </button>
          <button
            type="button"
            onClick={() => setFormState({ mode: 'edit', report: row })}
            className={`${actionButtonClass} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
          >
            <Icon name="pencil" className="h-3.5 w-3.5" />
            Edit error
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(row)}
            className={`${actionButtonClass} border-red-200 bg-white text-red-700 hover:bg-red-50`}
          >
            <Icon name="trash" className="h-3.5 w-3.5" />
            Delete error
          </button>
        </div>
      ),
    },
  ]

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {total} tracked {total === 1 ? 'error' : 'errors'} — high priority
          first.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size > 0 && (
            <button
              type="button"
              disabled={exportBusy !== null}
              onClick={() =>
                void runExport(
                  'selected',
                  Array.from(selectedIds),
                  `Export selected errors (${selectedIds.size})`,
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
            >
              <Icon name="download" className="h-4 w-4" />
              {exportBusy === 'selected'
                ? 'Preparing…'
                : `Export selected (${selectedIds.size})`}
            </button>
          )}
          <button
            type="button"
            disabled={exportBusy !== null || total === 0}
            onClick={() => void runExport('all', undefined, 'Export all errors')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Icon name="download" className="h-4 w-4" />
            {exportBusy === 'all' ? 'Preparing…' : 'Export all'}
          </button>
          <button
            type="button"
            onClick={() => setFormState({ mode: 'create' })}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800"
          >
            <Icon name="plus" className="h-4 w-4" />
            Log error
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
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
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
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

      <DataTable
        columns={columns}
        rows={rows}
        getRowId={(row) => row.id}
        loading={loading}
        loadingLabel="Loading errors…"
        emptyMessage="No tracked errors yet. Log the first one to get started."
        ariaLabel="Tracked errors"
        minWidthClass="min-w-[820px]"
        selectedIds={selectedIds}
        onToggleRow={toggleRow}
        onToggleAll={toggleAllOnPage}
      />

      <Pagination
        page={page}
        pageCount={pageCount}
        onPageChange={changePage}
        totalItems={total}
        pageSize={PAGE_SIZE}
        disabled={loading}
        ariaLabel="Errors pagination"
        className="rounded-xl border"
      />

      {formState && (
        <ErrorFormModal
          mode={formState.mode}
          report={formState.mode === 'edit' ? formState.report : undefined}
          onClose={() => setFormState(null)}
          onSaved={handleSaved}
        />
      )}

      {exportData && (
        <ErrorExportModal
          title={exportData.title}
          errors={exportData.errors}
          onClose={() => setExportData(null)}
        />
      )}

      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null)
        }}
        maxWidthClass="max-w-md"
        title="Delete error?"
        description={
          deleteTarget
            ? `This permanently removes “${deleteTarget.title}” from error tracking. This cannot be undone.`
            : undefined
        }
      >
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={deleteBusy}
            onClick={() => setDeleteTarget(null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Icon name="x" className="h-4 w-4" />
            Cancel
          </button>
          <button
            type="button"
            disabled={deleteBusy}
            onClick={() => void handleConfirmDelete()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            <Icon name="trash" className="h-4 w-4" />
            {deleteBusy ? 'Deleting…' : 'Delete error'}
          </button>
        </div>
      </ModalDialog>
    </div>
  )
}
