import { useEffect, useState } from 'react'
import { AdminFormModal } from '../components/AdminFormModal'
import { DataTable, type DataTableColumn } from '../components/DataTable'
import { ModalDialog } from '../components/ModalDialog'
import { Pagination } from '../components/Pagination'
import { UserIdentity } from '../components/UserIdentity'
import { api, ApiError, type AdminAccount, type AdminUser } from '../lib/api'
import { formatDate } from '../lib/format'
import { Icon } from '../components/Icon'

const PAGE_SIZE = 20

type FormState =
  | { mode: 'create' }
  | { mode: 'edit'; account: AdminAccount }
  | null

const actionButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50'

interface AdminUsersPageProps {
  admin: AdminUser
}

export function AdminUsersPage({ admin }: AdminUsersPageProps) {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState<AdminAccount[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [formState, setFormState] = useState<FormState>(null)
  const [deleteTarget, setDeleteTarget] = useState<AdminAccount | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .adminAdmins({ limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE })
      .then((res) => {
        if (cancelled) return
        setRows(res.admins)
        setTotal(res.total)
        setError(null)
        if (res.admins.length === 0 && res.total > 0 && page > 1) {
          setPage(Math.max(1, Math.ceil(res.total / PAGE_SIZE)))
          return
        }
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(
          err instanceof ApiError ? err.message : 'Failed to load admin users.',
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

  const handleSaved = (saved: AdminAccount, message: string) => {
    setFormState(null)
    setNotice(message)
    setError(null)
    // Editing your own email/password bumps your token version server-side.
    if (saved.id === admin.id && saved.email !== admin.email) {
      setNotice(`${message} You will need to sign in again.`)
    }
    reload()
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    const target = deleteTarget
    setDeleteBusy(true)
    setError(null)
    setNotice(null)
    try {
      await api.deleteAdmin(target.id)
      setDeleteTarget(null)
      setNotice(`Deleted admin user ${target.email}.`)
      if (rows.length === 1 && page > 1) {
        setLoading(true)
        setPage(page - 1)
      } else {
        reload()
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to delete admin user.',
      )
    } finally {
      setDeleteBusy(false)
    }
  }

  const columns: DataTableColumn<AdminAccount>[] = [
    {
      key: 'admin',
      header: 'Admin',
      render: (row) => (
        <div className="flex items-center gap-2">
          <UserIdentity
            user={{
              full_name: row.full_name,
              email: row.email,
              is_admin: true,
            }}
          />
          {row.id === admin.id && (
            <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
              You
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'verified',
      header: 'Email',
      render: (row) => (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
            row.email_verified
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          }`}
        >
          {row.email_verified ? 'Verified' : 'Unverified'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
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
      ),
    },
    {
      key: 'joined',
      header: 'Added',
      cellClassName: 'whitespace-nowrap',
      render: (row) => (
        <span className="text-slate-600">{formatDate(row.created_at)}</span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cellClassName: 'whitespace-nowrap',
      render: (row) => {
        const isSelf = row.id === admin.id
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFormState({ mode: 'edit', account: row })}
              className={`${actionButtonClass} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`}
            >
              <Icon name="pencil" className="h-3.5 w-3.5" />
              Edit admin
            </button>
            <button
              type="button"
              disabled={isSelf}
              title={
                isSelf
                  ? 'You cannot delete your own admin account'
                  : undefined
              }
              onClick={() => setDeleteTarget(row)}
              className={`${actionButtonClass} border-red-200 bg-white text-red-700 hover:bg-red-50`}
            >
              <Icon name="trash" className="h-3.5 w-3.5" />
              Delete admin
            </button>
          </div>
        )
      },
    },
  ]

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          {total} admin {total === 1 ? 'user' : 'users'} with access to this
          console.
        </p>
        <button
          type="button"
          onClick={() => setFormState({ mode: 'create' })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800"
        >
          <Icon name="plus" className="h-4 w-4" />
          New admin
        </button>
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
        loadingLabel="Loading admin users…"
        emptyMessage="No admin users found."
        ariaLabel="Mailey admin users"
        minWidthClass="min-w-[720px]"
      />

      <Pagination
        page={page}
        pageCount={pageCount}
        onPageChange={changePage}
        totalItems={total}
        pageSize={PAGE_SIZE}
        disabled={loading}
        ariaLabel="Admin users pagination"
        className="rounded-xl border"
      />

      {formState && (
        <AdminFormModal
          mode={formState.mode}
          admin={formState.mode === 'edit' ? formState.account : undefined}
          onClose={() => setFormState(null)}
          onSaved={handleSaved}
        />
      )}

      <ModalDialog
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleteBusy) setDeleteTarget(null)
        }}
        maxWidthClass="max-w-md"
        title="Delete admin user?"
        description={
          deleteTarget
            ? `This permanently deletes the admin account ${deleteTarget.email} and any data it owns. This cannot be undone.`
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
            {deleteBusy ? 'Deleting…' : 'Delete admin'}
          </button>
        </div>
      </ModalDialog>
    </div>
  )
}
