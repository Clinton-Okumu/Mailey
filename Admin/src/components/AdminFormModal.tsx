import { useState, type FormEvent } from 'react'
import { api, ApiError, type AdminAccount } from '../lib/api'
import { ModalDialog } from './ModalDialog'
import { Icon } from './Icon'

interface AdminFormModalProps {
  mode: 'create' | 'edit'
  admin?: AdminAccount
  onClose: () => void
  onSaved: (admin: AdminAccount, message: string) => void
}

const fieldClass =
  'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition focus:border-slate-900'

export function AdminFormModal({
  mode,
  admin,
  onClose,
  onSaved,
}: AdminFormModalProps) {
  const [fullName, setFullName] = useState(admin?.full_name ?? '')
  const [email, setEmail] = useState(admin?.email ?? '')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const isCreate = mode === 'create'

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      if (isCreate) {
        const res = await api.createAdmin({
          email: email.trim(),
          full_name: fullName.trim(),
          password,
        })
        onSaved(res.admin, `Created admin user ${res.admin.email}.`)
        return
      }
      if (!admin) return
      const res = await api.updateAdmin(admin.id, {
        email: email.trim(),
        full_name: fullName.trim(),
        ...(password ? { password } : {}),
      })
      onSaved(res.admin, `Updated admin user ${res.admin.email}.`)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not save the admin user. Try again.',
      )
      setSubmitting(false)
    }
  }

  return (
    <ModalDialog
      open
      onClose={() => {
        if (!submitting) onClose()
      }}
      maxWidthClass="max-w-lg"
      title={isCreate ? 'New admin user' : 'Edit admin user'}
      description={
        isCreate
          ? 'Create a staff account that can sign in to this admin console.'
          : 'Update this admin’s name, email, or password.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="admin-form-name"
            className="block text-sm font-medium text-slate-800"
          >
            Full name
          </label>
          <input
            id="admin-form-name"
            name="full_name"
            type="text"
            autoComplete="name"
            maxLength={100}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Jane Doe"
            className={fieldClass}
          />
        </div>

        <div>
          <label
            htmlFor="admin-form-email"
            className="block text-sm font-medium text-slate-800"
          >
            Email address
          </label>
          <input
            id="admin-form-email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="jane@example.com"
            className={fieldClass}
          />
        </div>

        <div>
          <label
            htmlFor="admin-form-password"
            className="block text-sm font-medium text-slate-800"
          >
            Password
          </label>
          {!isCreate && (
            <span className="mt-0.5 block text-xs text-slate-500">
              Leave blank to keep the current password.
            </span>
          )}
          <input
            id="admin-form-password"
            name="password"
            type="password"
            autoComplete={isCreate ? 'new-password' : 'off'}
            required={isCreate}
            minLength={password ? 8 : undefined}
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={isCreate ? 'At least 8 characters' : 'Unchanged'}
            className={fieldClass}
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </p>
        )}

        <p className="text-xs text-slate-500">
          Changing an admin’s email or password signs them out of all active
          sessions.
        </p>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <Icon name="x" className="h-4 w-4" />
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            <Icon name={isCreate ? 'plus' : 'check'} className="h-4 w-4" />
            {submitting
              ? isCreate
                ? 'Creating…'
                : 'Saving…'
              : isCreate
                ? 'Create admin'
                : 'Save changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}
