import { useState, type FormEvent } from 'react'
import {
  api,
  ApiError,
  type AccessKey,
  type CreateKeyPayload,
  type UpdateKeyPayload,
} from '../lib/api'
import { ModalDialog } from './ModalDialog'

interface KeyFormDialogProps {
  open: boolean
  editingKey: AccessKey | null
  recipientEmail: string
  onClose: () => void
  onSaved: (key: AccessKey, isEdit: boolean) => void
}

function parseDomains(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((d) => d.trim())
    .filter(Boolean)
}

export function KeyFormDialog({
  open,
  editingKey,
  recipientEmail,
  onClose,
  onSaved,
}: KeyFormDialogProps) {
  const isEdit = editingKey !== null
  const [label, setLabel] = useState(editingKey?.label ?? '')
  const [domainsText, setDomainsText] = useState(
    editingKey ? editingKey.allowed_domains.join('\n') : '',
  )
  const [aiEnabled, setAiEnabled] = useState(editingKey?.ai_enabled ?? false)
  const [isActive, setIsActive] = useState(editingKey?.is_active ?? true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = label.trim()
    if (!trimmed) {
      setError('Label is required.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      const allowed_domains = parseDomains(domainsText)
      if (isEdit && editingKey) {
        const payload: UpdateKeyPayload = {
          label: trimmed,
          allowed_domains,
          ai_enabled: aiEnabled,
          is_active: isActive,
        }
        const res = await api.updateKey(editingKey.id, payload)
        onSaved(res.key, true)
      } else {
        const payload: CreateKeyPayload = {
          label: trimmed,
          allowed_domains,
          ai_enabled: aiEnabled,
        }
        const res = await api.createKey(payload)
        onSaved(res.key, false)
      }
      onClose()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to save access key.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Access Key' : 'Create Access Key'}
      description={
        isEdit
          ? 'Update form label, domain restrictions, or AI triage settings.'
          : `Submissions will be delivered to ${recipientEmail}.`
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div>
          <label
            htmlFor="key-label"
            className="block text-sm font-medium text-slate-800"
          >
            Form label
          </label>
          <span
            id="key-label-hint"
            className="mt-0.5 mb-1.5 block text-xs text-slate-500"
          >
            Shown in notification email headers (e.g. Portfolio Contact Form).
          </span>
          <input
            id="key-label"
            name="label"
            type="text"
            required
            maxLength={100}
            aria-describedby="key-label-hint"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Portfolio Contact Form"
            className="mailey-input block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="key-domains"
            className="block text-sm font-medium text-slate-800"
          >
            Allowed domains <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <span
            id="key-domains-hint"
            className="mt-0.5 mb-1.5 block text-xs text-slate-500"
          >
            One per line or comma-separated (supports wildcards like *.example.com). Leave empty to accept from any domain.
          </span>
          <textarea
            id="key-domains"
            name="allowed_domains"
            rows={3}
            spellCheck={false}
            aria-describedby="key-domains-hint"
            value={domainsText}
            onChange={(e) => setDomainsText(e.target.value)}
            placeholder={'example.com\n*.example.com'}
            className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="flex cursor-pointer items-start justify-between gap-4">
            <div>
              <span className="block text-sm font-medium text-slate-900">
                AI Spam &amp; Intent Triage
              </span>
              <span className="mt-0.5 block text-xs text-slate-500">
                Opt-in, fail-open (1.5s timeout). Silently drops spam without burning quota, tags leads, and adds a mailto: reply draft.
              </span>
            </div>
            <input
              type="checkbox"
              checked={aiEnabled}
              onChange={(e) => setAiEnabled(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-slate-300 accent-slate-900"
            />
          </label>

          {isEdit && (
            <label className="flex cursor-pointer items-start justify-between gap-4 border-t border-slate-200 pt-3">
              <div>
                <span className="block text-sm font-medium text-slate-900">
                  Key active
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Disable temporarily to pause all incoming submissions for this key.
                </span>
              </div>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 accent-slate-900"
              />
            </label>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving
              ? 'Saving...'
              : isEdit
                ? 'Save changes'
                : 'Create key'}
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}
