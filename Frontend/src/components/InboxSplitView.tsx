import { useState } from 'react'
import type { AccessKey, Submission, SubmissionCounts } from '../lib/api'
import {
  buildSubmissionReplyHref,
  formatFullTime,
  formatShortTime,
  orderedSubmissionFields,
} from '../lib/submissions'
import { LoadingSpinner } from './Spinner'
import { Pagination } from './Pagination'

export type SubmissionTab = 'inbox' | 'spam' | 'all'

interface InboxSplitViewProps {
  keys: AccessKey[]
  submissions: Submission[]
  counts: SubmissionCounts
  totalSubmissions: number
  currentPage: number
  pageSize: number
  activeTab: SubmissionTab
  selectedFormFilter: string
  loading: boolean
  refreshing: boolean
  endpointCardDismissed: boolean
  onChangeTab: (tab: SubmissionTab) => void
  onChangeFormFilter: (keyId: string) => void
  onPageChange: (page: number) => void
  onRefresh: () => void
  onUpdateSubmission: (
    id: string,
    patch: { is_read?: boolean; is_spam?: boolean },
  ) => void
  onDeleteSubmission: (id: string) => void
  onShowEndpointCard: () => void
}

function exportSubmissionsCSV(submissions: Submission[]) {
  if (submissions.length === 0) return
  const headers = ['Date', 'Form', 'Subject', 'Sender Email', 'Spam', 'Fields']
  const escape = (val: string) => {
    // Neutralize spreadsheet formula injection from attacker-controlled fields.
    const safe = /^[=+\-@\t\r|%]/.test(val) ? `'${val}'` : val
    return `"${safe.replace(/"/g, '""')}"`
  }
  const rows = submissions.map((s) => [
    escape(s.created_at),
    escape(s.form_label),
    escape(s.subject),
    escape(s.sender_email),
    escape(s.is_spam ? 'yes' : 'no'),
    escape(JSON.stringify(s.fields)),
  ])
  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `mailey-submissions-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

export function InboxSplitView({
  keys,
  submissions,
  counts,
  totalSubmissions,
  currentPage,
  pageSize,
  activeTab,
  selectedFormFilter,
  loading,
  refreshing,
  endpointCardDismissed,
  onChangeTab,
  onChangeFormFilter,
  onPageChange,
  onRefresh,
  onUpdateSubmission,
  onDeleteSubmission,
  onShowEndpointCard,
}: InboxSplitViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const selectedSub =
    submissions.find((s) => s.id === selectedId) ?? null

  const safePageSize = Math.max(1, pageSize)
  const pageCount = Math.max(1, Math.ceil(totalSubmissions / safePageSize))
  const rangeStart =
    totalSubmissions === 0 ? 0 : (currentPage - 1) * safePageSize + 1
  const rangeEnd = Math.min(
    totalSubmissions,
    (currentPage - 1) * safePageSize + submissions.length,
  )

  const handleSelectSubmission = (sub: Submission) => {
    setSelectedId(sub.id)
    if (!sub.is_read) {
      onUpdateSubmission(sub.id, { is_read: true })
    }
  }

  const handleTabChange = (tab: SubmissionTab) => {
    setSelectedId(null)
    onChangeTab(tab)
  }

  const handleFormFilterChange = (keyId: string) => {
    setSelectedId(null)
    onChangeFormFilter(keyId)
  }

  const handlePageChange = (page: number) => {
    setSelectedId(null)
    onPageChange(page)
  }

  return (
    <section
      aria-label="Submissions inbox"
      className="flex min-h-[calc(100svh-4rem)] w-full flex-1 flex-col bg-white md:flex-row"
    >
      {/* Left pane: received submissions list */}
      <div
        className={`w-full shrink-0 flex-col border-b border-slate-200 bg-white md:flex md:w-80 md:border-r md:border-b-0 lg:w-96 ${
          selectedSub ? 'hidden' : 'flex'
        }`}
      >
        {/* Tabs + Export + Refresh */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3">
          <div
            role="group"
            aria-label="Submission folders"
            className="flex min-w-0 items-center gap-1 overflow-x-auto"
          >
            {(
              [
                { id: 'inbox', label: 'Inbox', count: counts.inbox },
                { id: 'spam', label: 'Spam', count: counts.spam },
                { id: 'all', label: 'All', count: counts.all },
              ] as const
            ).map((item) => {
              const isCurrent = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={isCurrent}
                  onClick={() => handleTabChange(item.id)}
                  className={`relative flex shrink-0 items-center gap-1.5 px-2.5 py-3 text-xs font-semibold transition ${
                    isCurrent
                      ? 'text-slate-900'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] ${
                      isCurrent
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.count}
                  </span>
                  {isCurrent && (
                    <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-slate-900" />
                  )}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={submissions.length === 0}
              onClick={() => exportSubmissionsCSV(submissions)}
              title="Export visible submissions as CSV"
              aria-label="Export submissions as CSV"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh inbox"
              aria-label="Refresh inbox"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
            >
              <svg
                aria-hidden="true"
                className={`h-4 w-4 motion-reduce:animate-none ${refreshing ? 'animate-spin' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
                <path d="M21 3v5h-5" />
              </svg>
            </button>
          </div>
        </div>

        {/* Form selector pill */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
          <div className="min-w-0">
            <label htmlFor="inbox-form-filter" className="visually-hidden">
              Filter by form
            </label>
            <select
              id="inbox-form-filter"
              value={selectedFormFilter}
              onChange={(e) => handleFormFilterChange(e.target.value)}
              className="max-w-[65vw] rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white sm:max-w-xs"
            >
              <option value="all">All forms</option>
              {keys.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>

          {endpointCardDismissed && keys.length > 0 && (
            <button
              type="button"
              onClick={onShowEndpointCard}
              className="text-[11px] font-medium text-slate-500 underline decoration-slate-300 underline-offset-2 transition hover:text-slate-900"
            >
              Show starter guide
            </button>
          )}
        </div>

        {/* Submission count */}
        <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-medium text-slate-500">
          {totalSubmissions}{' '}
          {totalSubmissions === 1 ? 'submission' : 'submissions'}
          {pageCount > 1 && (
            <span className="text-slate-400">
              {' '}
              · Showing {rangeStart}–{rangeEnd}
            </span>
          )}
        </div>

        {/* Received message list */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div
              role="status"
              aria-busy="true"
              className="flex items-center justify-center gap-2 p-8 text-center text-xs text-slate-500"
            >
              <LoadingSpinner label="Loading submissions" />
              Loading submissions...
            </div>
          ) : submissions.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs leading-relaxed text-slate-500">
                {activeTab === 'spam'
                  ? 'No spam submissions.'
                  : 'No submissions yet. Use the snippet above or click Test form to send your first one.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {submissions.map((sub) => {
                const isSelected = selectedSub?.id === sub.id
                const senderLabel =
                  sub.fields.name || sub.sender_email || 'Anonymous sender'
                const preview =
                  sub.fields.message ||
                  Object.values(sub.fields).find((v) => v.trim() !== '') ||
                  ''
                return (
                  <li key={sub.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectSubmission(sub)}
                      className={`flex w-full flex-col gap-1 px-4 py-3.5 text-left transition ${
                        isSelected ? 'bg-slate-100/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {!sub.is_read && (
                            <span
                              aria-label="Unread"
                              className="h-2 w-2 shrink-0 rounded-full bg-slate-900"
                            />
                          )}
                          <span
                            className={`truncate text-sm ${
                              sub.is_read
                                ? 'font-medium text-slate-700'
                                : 'font-bold text-slate-900'
                            }`}
                          >
                            {senderLabel}
                          </span>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {formatShortTime(sub.created_at)}
                        </span>
                      </div>

                      <p
                        className={`truncate text-xs ${
                          sub.is_read
                            ? 'text-slate-600'
                            : 'font-semibold text-slate-800'
                        }`}
                      >
                        {sub.subject || `Submission from ${sub.form_label}`}
                      </p>

                      {preview && (
                        <p className="line-clamp-1 text-xs text-slate-500">
                          {preview}
                        </p>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {sub.form_label}
                        </span>
                        {sub.ai_intent_tag && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            {sub.ai_intent_tag}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <Pagination
          page={currentPage}
          pageCount={pageCount}
          onPageChange={handlePageChange}
          compact
          disabled={loading || refreshing}
          ariaLabel="Inbox pagination"
          className="shrink-0"
        />
      </div>

      {/* Right pane: message reader */}
      <div
        className={`min-w-0 flex-1 flex-col bg-slate-50/40 ${
          selectedSub ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selectedSub ? (
          <div className="flex flex-1 items-center justify-center p-10 text-center">
            <p className="text-sm text-slate-500">Pick a submission.</p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col p-4 sm:p-6">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="mb-4 inline-flex items-center gap-1.5 self-start text-xs font-semibold text-slate-600 transition hover:text-slate-900 md:hidden"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m15 18-6-6 6-6" />
              </svg>
              Back to inbox
            </button>
            {/* Message header + actions */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold break-words text-slate-900 sm:text-lg">
                    {selectedSub.subject || `Submission from ${selectedSub.form_label}`}
                  </h3>
                  {selectedSub.ai_intent_tag && (
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      {selectedSub.ai_intent_tag}
                    </span>
                  )}
                  {selectedSub.is_spam && (
                    <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                      Spam
                    </span>
                  )}
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>
                    From:{' '}
                    <strong className="font-semibold text-slate-800">
                      {selectedSub.sender_email || 'No email provided'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>Form: {selectedSub.form_label}</span>
                  {selectedSub.source_host && (
                    <>
                      <span>·</span>
                      <span className="font-mono">{selectedSub.source_host}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>{formatFullTime(selectedSub.created_at)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedSub.sender_email && (
                  <a
                    href={buildSubmissionReplyHref(selectedSub)}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    Reply
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSubmission(selectedSub.id, {
                      is_spam: !selectedSub.is_spam,
                    })
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {selectedSub.is_spam ? 'Not spam' : 'Mark spam'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSubmission(selectedSub.id, {
                      is_read: !selectedSub.is_read,
                    })
                  }
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {selectedSub.is_read ? 'Mark unread' : 'Mark read'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteSubmission(selectedSub.id)
                    setSelectedId(null)
                  }}
                  className="rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            </div>

            {/* Submitted fields */}
            <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
              <dl className="divide-y divide-slate-100">
                {orderedSubmissionFields(selectedSub.fields).map(
                  (field) => (
                    <div
                      key={field.key}
                      className="grid grid-cols-1 gap-1 py-3 first:pt-0 last:pb-0 sm:grid-cols-12 sm:gap-4"
                    >
                      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500 sm:col-span-3">
                        {field.label}
                      </dt>
                      <dd className="whitespace-pre-wrap break-words text-sm text-slate-900 sm:col-span-9">
                        {field.value}
                      </dd>
                    </div>
                  ),
                )}
              </dl>
            </div>

            {/* AI Suggested Reply Draft */}
            {selectedSub.ai_reply_draft && (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Suggested Reply Draft
                  </h4>
                  {selectedSub.sender_email && (
                    <a
                      href={buildSubmissionReplyHref(selectedSub)}
                      className="text-xs font-semibold text-slate-900 underline decoration-slate-300 underline-offset-2 hover:decoration-slate-900"
                    >
                      Open draft in email client
                    </a>
                  )}
                </div>
                <p className="mt-2.5 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                  {selectedSub.ai_reply_draft}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
