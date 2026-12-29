import { useEffect, useState } from 'react'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { ModalDialog } from '../components/ModalDialog'
import { Pagination } from '../components/Pagination'
import { UserIdentity } from '../components/UserIdentity'
import { api, ApiError, type AdminUserRow } from '../lib/api'
import { formatDate } from '../lib/format'
import { Icon } from '../components/Icon'

const PAGE_SIZE = 20

function UsageCell({ value }: { value: number }) {
  return <span className="tabular-nums">{value.toLocaleString()}</span>
}

interface RowActionState {
  pending: { id: string; action: 'stop' | 'migrate' | 'delete' } | null
  onToggleSuspend: (row: AdminUserRow) => void
  onMigrate: (row: AdminUserRow) => void
  onAskDelete: (row: AdminUserRow) => void
}

const actionButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

function rowActions(
  row: AdminUserRow,
  { pending, onToggleSuspend, onMigrate, onAskDelete }: RowActionState,
) {
  const rowBusy = pending?.id === row.id
  const anyBusy = pending !== null
  const stopBusy = rowBusy && pending?.action === 'stop'
  const migrateBusy = rowBusy && pending?.action === 'migrate'

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        disabled={anyBusy}
        onClick={() => onToggleSuspend(row)}
        className={
          row.is_suspended
            ? `${actionButtonClass} border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100`
            : `${actionButtonClass} border-red-200 bg-red-50 text-red-700 hover:bg-red-100`
        }
      >
        <Icon
          name={row.is_suspended ? 'rotate' : 'ban'}
          className="h-3.5 w-3.5"
        />
        {stopBusy
          ? row.is_suspended
            ? 'Restoring…'
            : 'Stopping…'
          : row.is_suspended
            ? 'Restore access'
            : 'Stop access'}
      </button>
      <button
        type="button"
        disabled={anyBusy}
        onClick={() => onMigrate(row)}
        className={`${actionButtonClass} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
      >
        <Icon name="send" className="h-3.5 w-3.5" />
        {migrateBusy ? 'Sending…' : 'Migrate data'}
      </button>
      <button
        type="button"
        disabled={anyBusy}
        onClick={() => onAskDelete(row)}
        className={`${actionButtonClass} border-red-200 bg-white text-red-700 hover:bg-red-50`}
      >
        <Icon name="trash" className="h-3.5 w-3.5" />
        Delete user
      </button>
    </div>
  )
}

export function UsersPage() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<AdminUserRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [pending, setPending] = useState<RowActionState['pending']>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRow | null>(null)

  useEffect(() => {
    let cancelled = false
    api
      .adminUsers({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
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
          err instanceof ApiError ? err.message : 'Failed to load users.',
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

  const handleToggleSuspend = async (row: AdminUserRow) => {
    setPending({ id: row.id, action: 'stop' })
    setNotice(null)
    setError(null)
    try {
      await api.setUserSuspended(row.id, !row.is_suspended)
      setNotice(
        row.is_suspended
          ? `Reactivated ${row.email}.`
          : `Stopped ${row.email} from accessing Mailey.`,
      )
      reload()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to update user access.',
      )
    } finally {
      setPending(null)
    }
  }

  const handleMigrate = async (row: AdminUserRow) => {
    setPending({ id: row.id, action: 'migrate' })
    setNotice(null)
    setError(null)
    try {
      const res = await api.migrateUser(row.id)
      setNotice(res.message)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Failed to send the data export.',
      )
    } finally {
      setPending(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setPending({ id: target.id, action: 'delete' })
    setError(null)
    setNotice(null)
    try {
      await api.deleteUser(target.id)
      setDeleteTarget(null)
      setNotice(`Deleted ${target.email} and all their data.`)
      if (rows.length === 1 && page > 1) {
        setLoading(true)
        setPage(page - 1)
      } else {
        reload()
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete user.',
      )
    } finally {
      setPending(null)
    }
  }

  const columns: DataTableColumn<AdminUserRow>[] = [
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
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex flex-col gap-1">
          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              row.is_suspended
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${
                row.is_suspended ? 'bg-red-700' : 'bg-emerald-700'
              }`}
            />
            {row.is_suspended ? 'Stopped' : 'Active'}
          </span>
          <span className="text-[11px] text-slate-500">
            {row.email_verified ? 'Verified' : 'Unverified'}
          </span>
        </div>
      ),
    },
    {
      key: 'forms',
      header: 'Forms',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => <UsageCell value={row.forms_count} />,
    },
    {
      key: 'submissions',
      header: 'Submissions',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => <UsageCell value={row.submissions_count} />,
    },
    {
      key: 'leads',
      header: 'Leads',
      headerClassName: 'text-right',
      cellClassName: 'text-right',
      render: (row) => <UsageCell value={row.leads_count} />,
    },
    {
      key: 'joined',
      header: 'Joined',
      cellClassName: 'whitespace-nowrap',
      render: (row) => (
        <span className="text-slate-600">{formatDate(row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (row) =>
        rowActions(row, {
          pending,
          onToggleSuspend: (r) => void handleToggleSuspend(r),
          onMigrate: (r) => void handleMigrate(r),
          onAskDelete: setDeleteTarget,
        }),
    },
  ]

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const deleteBusy = pending?.action === 'delete'

  return (
    <div className="space-y-4">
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
        loadingLabel="Loading users…"
        emptyMessage="No users found yet."
        ariaLabel="Mailey users"
        minWidthClass="min-w-[980px]"
      />

      <Pagination
        page={page}
        pageCount={pageCount}
        onPageChange={changePage}
        totalItems={total}
        pageSize={PAGE_SIZE}
        disabled={loading}
        ariaLabel="Users pagination"
        className="rounded-xl border"
      />

      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null)
        }}
        maxWidthClass="max-w-md"
        title="Delete user and all data?"
        description={
          deleteTarget
            ? `This permanently deletes ${deleteTarget.email}, including their forms, submissions, leads, and API tokens. This cannot be undone.`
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
            {deleteBusy ? 'Deleting…' : 'Delete user'}
          </button>
        </div>
      </ModalDialog>
    </div>
  )
}
