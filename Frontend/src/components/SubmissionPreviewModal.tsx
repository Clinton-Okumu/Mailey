import type { Submission } from '../lib/api'
import {
  buildSubmissionReplyHref,
  formatFullTime,
  orderedSubmissionFields,
} from '../lib/submissions'
import { ModalDialog } from './ModalDialog'

interface SubmissionPreviewModalProps {
  submission: Submission | null
  onClose: () => void
  onTrack?: (submission: Submission) => void
  tracking?: boolean
  onOpenInbox?: () => void
}

export function SubmissionPreviewModal({
  submission,
  onClose,
  onTrack,
  tracking = false,
  onOpenInbox,
}: SubmissionPreviewModalProps) {
  const fields = submission ? orderedSubmissionFields(submission.fields) : []

  return (
    <ModalDialog
      open={submission !== null}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      title={
        submission?.subject ||
        (submission ? `Submission from ${submission.form_label}` : 'Submission preview')
      }
      description={
        submission
          ? `${submission.form_label}${submission.sender_email ? ` · ${submission.sender_email}` : ''}`
          : undefined
      }
    >
      {submission && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {submission.ai_intent_tag && (
              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {submission.ai_intent_tag}
              </span>
            )}
            {submission.is_spam && (
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                Spam
              </span>
            )}
            {submission.sender_email ? (
              <span className="text-slate-500">
                From:{' '}
                <strong className="font-semibold text-slate-800">
                  {submission.sender_email}
                </strong>
              </span>
            ) : (
              <span className="text-slate-500">No sender email</span>
            )}
            {submission.source_host && (
              <>
                <span className="text-slate-300">·</span>
                <span className="font-mono text-slate-500">
                  {submission.source_host}
                </span>
              </>
            )}
            <span className="text-slate-300">·</span>
            <span className="text-slate-500">
              {formatFullTime(submission.created_at)}
            </span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            {fields.length === 0 ? (
              <p className="text-xs text-slate-500">
                This submission has no form fields.
              </p>
            ) : (
              <dl className="space-y-4">
                {fields.map((field) => (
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
            )}
          </div>

          {submission.ai_reply_draft && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Suggested reply
              </p>
              <p className="mt-1.5 text-xs leading-relaxed whitespace-pre-wrap text-slate-700">
                {submission.ai_reply_draft}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {submission.sender_email && (
                <a
                  href={buildSubmissionReplyHref(submission)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Reply
                </a>
              )}
              {onOpenInbox && (
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Open in Inbox
                </button>
              )}
            </div>
            {onTrack && (
              <button
                type="button"
                disabled={tracking}
                onClick={() => onTrack(submission)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {tracking ? 'Tracking...' : 'Track as lead'}
              </button>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  )
}
