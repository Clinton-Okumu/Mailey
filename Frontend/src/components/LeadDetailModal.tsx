import { useEffect, useState, type FormEvent } from 'react'
import type { Lead, LeadStage } from '../lib/api'
import { formatDateInput, LEAD_STAGES } from '../lib/leads'
import { formatFullTime, orderedSubmissionFields } from '../lib/submissions'
import { ModalDialog } from './ModalDialog'

export interface LeadDetailUpdates {
  stage: LeadStage
  notes: string
  next_follow_up: string
}

interface LeadDetailModalProps {
  lead: Lead | null
  error?: string | null
  onClose: () => void
  onSave: (lead: Lead, updates: LeadDetailUpdates) => Promise<boolean>
  onDelete: (lead: Lead) => Promise<boolean>
}

export function LeadDetailModal({
  lead,
  error,
  onClose,
  onSave,
  onDelete,
}: LeadDetailModalProps) {
  const [editStage, setEditStage] = useState<LeadStage>('new')
  const [editNotes, setEditNotes] = useState('')
  const [editFollowUp, setEditFollowUp] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!lead) return
    setEditStage(lead.stage)
    setEditNotes(lead.notes)
    setEditFollowUp(formatDateInput(lead.next_follow_up))
    setSaving(false)
    setDeleting(false)
  }, [lead])

  const busy = saving || deleting
  const leadFields = lead
    ? lead.fields && Object.keys(lead.fields).length > 0
      ? lead.fields
      : {
          ...(lead.name ? { name: lead.name } : {}),
          ...(lead.email ? { email: lead.email } : {}),
          ...(lead.message ? { message: lead.message } : {}),
        }
    : {}
  const fieldEntries = orderedSubmissionFields(leadFields)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!lead || busy) return
    setSaving(true)
    try {
      await onSave(lead, {
        stage: editStage,
        notes: editNotes,
        next_follow_up: editFollowUp,
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!lead || busy) return
    setDeleting(true)
    try {
      await onDelete(lead)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <ModalDialog
      open={lead !== null}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={lead?.name || lead?.email || 'Lead details'}
      description={
        lead
          ? `${lead.form_label}${lead.email ? ` · ${lead.email}` : ''}`
          : undefined
      }
    >
      {lead && (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {lead.ai_intent_tag && (
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {lead.ai_intent_tag}
              </span>
            )}
            {lead.subject && (
              <span className="font-medium text-slate-700">{lead.subject}</span>
            )}
            {lead.source_host && (
              <span className="font-mono text-slate-500">
                {lead.source_host}
              </span>
            )}
            <span className="w-full text-left text-[11px] text-slate-400 sm:ml-auto sm:w-auto sm:text-right">
              <span className="block">
                Submitted {formatFullTime(lead.submission_created_at ?? lead.created_at)}
              </span>
              {lead.submission_created_at &&
                lead.submission_created_at !== lead.created_at && (
                  <span className="block">
                    Tracked {formatFullTime(lead.created_at)}
                  </span>
                )}
            </span>
          </div>

          {(leadFields && fieldEntries.length > 0) && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dl className="space-y-4">
                {fieldEntries.map((field) => (
                  <div key={field.key}>
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {field.label}
                    </dt>
                    <dd className="mt-1 text-sm whitespace-pre-wrap break-words text-slate-900">
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {lead.ai_reply_draft && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Suggested reply
              </p>
              <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
                {lead.ai_reply_draft}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="lead-detail-stage"
                className="block text-xs font-medium text-slate-700"
              >
                Stage
              </label>
              <select
                id="lead-detail-stage"
                value={editStage}
                onChange={(e) => setEditStage(e.target.value as LeadStage)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900"
              >
                {LEAD_STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="lead-detail-followup"
                className="block text-xs font-medium text-slate-700"
              >
                Next follow-up
              </label>
              <input
                id="lead-detail-followup"
                type="date"
                value={editFollowUp}
                onChange={(e) => setEditFollowUp(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="lead-detail-notes"
              className="block text-xs font-medium text-slate-700"
            >
              Notes
            </label>
            <textarea
              id="lead-detail-notes"
              rows={3}
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              placeholder="Add follow-up context, budget, or next steps..."
              className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex items-center gap-2">
              {lead.email && (
                <a
                  href={`mailto:${encodeURIComponent(lead.email)}?subject=${encodeURIComponent(`Re: ${lead.subject || lead.form_label}`)}`}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Reply
                </a>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete()}
                className="rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save changes'}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  )
}
