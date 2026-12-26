import { useState, type FormEvent } from 'react'
import { api, ApiError, type AccessKey } from '../lib/api'

interface CreateFormViewProps {
  recipientEmail: string
  existingCount: number
  onBack: () => void
  onCreated: (key: AccessKey) => void
}

function parseDomains(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((d) => d.trim())
    .filter(Boolean)
}

export function CreateFormView({
  recipientEmail,
  existingCount,
  onBack,
  onCreated,
}: CreateFormViewProps) {
  const [label, setLabel] = useState('')
  const [domainsText, setDomainsText] = useState('')
  const [aiEnabled, setAiEnabled] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = label.trim()
    if (!trimmed) {
      setError('Form name is required.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const res = await api.createKey({
        label: trimmed,
        allowed_domains: parseDomains(domainsText),
        ai_enabled: aiEnabled,
      })
      onCreated(res.key)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to create form.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="w-full space-y-6">
      {/* Breadcrumb bar */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 font-medium text-slate-600 transition hover:text-slate-950"
        >
          <svg
            aria-hidden="true"
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          Forms
        </button>
        <span className="text-slate-300">/</span>
        <span className="font-semibold text-slate-900">New form</span>
        <span className="ml-1 text-slate-400">
          {existingCount} {existingCount === 1 ? 'form' : 'forms'}
        </span>
      </div>

      {/* 2-column Create + What happens next */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-8 lg:col-span-7">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Create a new form
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Each form is one POST endpoint. We&apos;ll deliver every submission
            to your verified recipient email below.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="new-form-name"
                className="block text-sm font-medium text-slate-800"
              >
                Form name
              </label>
              <span
                id="new-form-name-hint"
                className="mt-0.5 mb-1.5 block text-xs text-slate-500"
              >
                Shown to you in the dashboard and email headers. You can rename
                it later.
              </span>
              <input
                id="new-form-name"
                name="label"
                type="text"
                required
                autoFocus
                maxLength={100}
                aria-describedby="new-form-name-hint"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Contact form"
                className="mailey-input block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900"
              />
            </div>

            <div>
              <label
                htmlFor="new-form-recipient"
                className="block text-sm font-medium text-slate-800"
              >
                Recipient email
              </label>
              <span
                id="new-form-recipient-hint"
                className="mt-0.5 mb-1.5 block text-xs text-slate-500"
              >
                Locked to your account email on the free plan.
              </span>
              <input
                id="new-form-recipient"
                type="email"
                value={recipientEmail}
                readOnly
                aria-describedby="new-form-recipient-hint"
                className="block w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600"
              />
            </div>

            <div>
              <label
                htmlFor="new-form-domains"
                className="block text-sm font-medium text-slate-800"
              >
                Allowed domains{' '}
                <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <span
                id="new-form-domains-hint"
                className="mt-0.5 mb-1.5 block text-xs text-slate-500"
              >
                Restrict submissions by Origin/Referer (one per line, e.g.
                example.com or *.example.com). Leave blank to allow any domain.
              </span>
              <textarea
                id="new-form-domains"
                rows={2}
                spellCheck={false}
                aria-describedby="new-form-domains-hint"
                value={domainsText}
                onChange={(e) => setDomainsText(e.target.value)}
                placeholder="example.com"
                className="block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 focus:border-slate-900"
              />
            </div>

            <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <span className="block text-sm font-medium text-slate-900">
                  Enable AI Lead Triage
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Opt-in, fail-open (1.5s timeout). Silently drops spam without
                  burning quota and attaches a mailto: reply draft.
                </span>
              </div>
              <input
                type="checkbox"
                checked={aiEnabled}
                onChange={(e) => setAiEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-slate-900"
              />
            </label>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-slate-800 disabled:opacity-60"
              >
                {submitting ? 'Creating...' : 'Create form'}
                <span aria-hidden="true">&rarr;</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                Cancel
              </button>
            </div>
          </form>
        </section>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-8 lg:col-span-5">
          <h3 className="text-sm font-bold text-slate-900">
            What happens next
          </h3>
          <ol className="mt-4 space-y-3 text-sm leading-relaxed text-slate-600">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                1
              </span>
              <span>
                We mint a unique endpoint key, e.g.{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800">
                  ml_live_...
                </code>
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                2
              </span>
              <span>
                Submissions deliver straight to{' '}
                <strong className="font-medium text-slate-900">
                  {recipientEmail}
                </strong>{' '}
                — stateless, never stored in a database.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                3
              </span>
              <span>
                Your snippet and a ready-made &ldquo;Copy AI prompt&rdquo; open
                immediately — paste it into Cursor, Claude Code, or any coding
                agent to wire the form for you.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
                4
              </span>
              <span>
                Drop the form HTML into your static site and start receiving
                submissions.
              </span>
            </li>
          </ol>
        </aside>
      </div>
    </div>
  )
}
