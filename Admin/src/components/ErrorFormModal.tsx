import { useState, type FormEvent } from 'react'
import { api, ApiError, type ErrorPriority, type ErrorReport } from '../lib/api'
import { ModalDialog } from './ModalDialog'
import { Icon } from './Icon'

interface ErrorFormModalProps {
  mode: 'create' | 'edit'
  report?: ErrorReport
  onClose: () => void
  onSaved: (report: ErrorReport, message: string) => void
}

const fieldClass =
  'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-xs transition focus:border-slate-900'

export function ErrorFormModal({
  mode,
  report,
  onClose,
  onSaved,
}: ErrorFormModalProps) {
  const [title, setTitle] = useState(report?.title ?? '')
  const [description, setDescription] = useState(report?.description ?? '')
  const [priority, setPriority] = useState<ErrorPriority>(
    report?.priority ?? 'medium',
  )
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
        const res = await api.createError({
          title: title.trim(),
          description: description.trim(),
          priority,
        })
        onSaved(res.report, `Logged error “${res.report.title}”.`)
        return
      }
      if (!report) return
      const res = await api.updateError(report.id, {
        title: title.trim(),
        description: description.trim(),
        priority,
      })
      onSaved(res.report, `Updated error “${res.report.title}”.`)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Could not save the error. Try again.',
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
      title={isCreate ? 'Log new error' : 'Edit error'}
      description={
        isCreate
          ? 'Track a bug or incident for the Mailey team.'
          : 'Update the bug details. Its open/closed status is changed from the table.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="error-form-title"
            className="block text-sm font-medium text-slate-800"
          >
            Title
          </label>
          <input
            id="error-form-title"
            name="title"
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Short summary of the bug"
            className={fieldClass}
          />
        </div>

        <div>
          <label
            htmlFor="error-form-description"
            className="block text-sm font-medium text-slate-800"
          >
            Description
          </label>
          <textarea
            id="error-form-description"
            name="description"
            rows={4}
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What happened, where, and anything that helps reproduce it."
            className={`${fieldClass} resize-y`}
          />
        </div>

        <div>
          <label
            htmlFor="error-form-priority"
            className="block text-sm font-medium text-slate-800"
          >
            Priority
          </label>
          <select
            id="error-form-priority"
            name="priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as ErrorPriority)}
            className={fieldClass}
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </p>
        )}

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
                ? 'Logging…'
                : 'Saving…'
              : isCreate
                ? 'Log error'
                : 'Save changes'}
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}
