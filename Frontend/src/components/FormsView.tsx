import { useState, type MouseEvent as ReactMouseEvent } from 'react'
import type { AccessKey, User } from '../lib/api'
import { buildDashboardUrl } from '../lib/dashboardNav'
import { LoadingSpinner } from './Spinner'

interface FormsViewProps {
  user: User
  keys: AccessKey[]
  loading: boolean
  onCreateForm: () => void
  onEditForm: (key: AccessKey) => void
  onOpenSnippet: (key: AccessKey) => void
  onDeleteForm: (key: AccessKey) => void
  onOpenGuide: () => void
}

type SortOption = 'recent' | 'submissions' | 'name'

export function FormsView({
  user,
  keys,
  loading,
  onCreateForm,
  onEditForm,
  onOpenSnippet,
  onDeleteForm,
  onOpenGuide,
}: FormsViewProps) {
  const starStorageKey = `mailey:starred_forms:${user.id}`
  const [starredIds, setStarredIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(starStorageKey)
      return raw ? (JSON.parse(raw) as string[]) : []
    } catch {
      return []
    }
  })

  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('recent')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const toggleStar = (id: string) => {
    setStarredIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id]
      try {
        window.localStorage.setItem(starStorageKey, JSON.stringify(next))
      } catch {
        // storage unavailable
      }
      return next
    })
  }

  const copyKey = async (key: AccessKey) => {
    try {
      await navigator.clipboard.writeText(key.public_key)
      setCopiedId(key.id)
      setTimeout(
        () => setCopiedId((curr) => (curr === key.id ? null : curr)),
        1600,
      )
    } catch {
      // clipboard unavailable
    }
  }

  const handleFormLinkClick = (
    e: ReactMouseEvent<HTMLAnchorElement>,
    key: AccessKey,
  ) => {
    // Let modified clicks open the deep link in a new tab/window.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
    e.preventDefault()
    onEditForm(key)
  }

  const accountQuotaPct = Math.min(
    100,
    Math.round(
      ((user.monthly_count ?? 0) / Math.max(1, user.monthly_limit || 250)) *
        100,
    ),
  )
  const quotaResetLabel = (() => {
    const base = new Date(user.quota_reset_at)
    if (Number.isNaN(base.getTime())) return 'every 30 days'
    return new Date(base.getTime() + 30 * 24 * 60 * 60 * 1000).toLocaleDateString(
      undefined,
      { month: 'short', day: 'numeric', year: 'numeric' },
    )
  })()

  const filtered = keys
    .filter((k) => {
      const q = search.trim().toLowerCase()
      if (!q) return true
      return (
        k.label.toLowerCase().includes(q) ||
        k.public_key.toLowerCase().includes(q) ||
        k.recipient_email.toLowerCase().includes(q) ||
        k.allowed_domains.some((d) => d.toLowerCase().includes(q))
      )
    })
    .sort((a, b) => {
      const aStar = starredIds.includes(a.id) ? 1 : 0
      const bStar = starredIds.includes(b.id) ? 1 : 0
      if (aStar !== bStar) return bStar - aStar

      if (sortBy === 'name') return a.label.localeCompare(b.label)
      if (sortBy === 'submissions') return b.monthly_count - a.monthly_count
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    })

  return (
    <div className="w-full space-y-6">
      {/* Header count & subtitle */}
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {keys.length} {keys.length === 1 ? 'form' : 'forms'}
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Select a form to edit its endpoint, domain lock, and AI triage. Star
          the ones you use most so they pin to the top.
        </p>
      </div>

      {/* Account-wide 30-day submissions card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Submissions this period
          </h3>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
            Account-wide
          </span>
        </div>
        <p className="mt-2 text-sm font-medium text-slate-800">
          {(user.monthly_count ?? 0).toLocaleString()} /{' '}
          {(user.monthly_limit || 250).toLocaleString()} submissions used across{' '}
          {keys.length} {keys.length === 1 ? 'form' : 'forms'}
        </p>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all ${
              accountQuotaPct >= 90 ? 'bg-red-500' : 'bg-slate-900'
            }`}
            style={{ width: `${accountQuotaPct}%` }}
          />
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Resets {quotaResetLabel} · shared across all your forms.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Need help wiring your static HTML form? Check the{' '}
          <button
            type="button"
            onClick={onOpenGuide}
            className="font-medium text-slate-700 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
          >
            setup &amp; agent guide
          </button>
          .
        </p>
      </section>

      {/* Search + Sort bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <label htmlFor="forms-search" className="visually-hidden">
            Search by name or API key
          </label>
          <input
            id="forms-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or API key"
            className="block w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3.5 pl-10 text-sm text-slate-900 shadow-2xs focus:border-slate-900"
          />
        </div>

        <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
          <label
            htmlFor="forms-sort"
            className="shrink-0 text-xs font-medium text-slate-500"
          >
            Sort
          </label>
          <select
            id="forms-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 shadow-2xs focus:border-slate-900 sm:flex-none"
          >
            <option value="recent">Recently created</option>
            <option value="submissions">Most submissions</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Forms table */}
      {loading ? (
        <div
          role="status"
          aria-busy="true"
          className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500"
        >
          <LoadingSpinner label="Loading forms" />
          Loading forms...
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            {keys.length > 0 ? 'No matching forms' : 'No forms yet'}
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-500">
            {keys.length > 0
              ? 'Try clearing your search query.'
              : 'Create your first POST endpoint to start routing form submissions to your inbox.'}
          </p>
          {keys.length === 0 && (
            <button
              type="button"
              onClick={onCreateForm}
              className="mt-5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              + New form
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile card list */}
          <ul className="space-y-3 md:hidden">
            {filtered.map((key) => {
              const isStarred = starredIds.includes(key.id)
              const statusLabel = !key.is_active
                ? 'Paused'
                : key.monthly_count === 0
                  ? 'No traffic'
                  : `${key.monthly_count} ${key.monthly_count === 1 ? 'submission' : 'submissions'} this period`

              return (
                <li
                  key={key.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => toggleStar(key.id)}
                      aria-label={
                        isStarred ? `Unstar ${key.label}` : `Star ${key.label}`
                      }
                      aria-pressed={isStarred}
                      className={`shrink-0 rounded-md p-1 transition hover:bg-slate-200/60 ${
                        isStarred
                          ? 'text-slate-900'
                          : 'text-slate-300 hover:text-slate-500'
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        className="h-4 w-4"
                        viewBox="0 0 24 24"
                        fill={isStarred ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                      </svg>
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <a
                          href={buildDashboardUrl('forms', key.id)}
                          onClick={(e) => handleFormLinkClick(e, key)}
                          className="font-semibold break-words text-slate-900 underline-offset-4 hover:underline"
                        >
                          {key.label}
                        </a>
                        {key.ai_enabled && (
                          <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            AI
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {key.recipient_email}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                        !key.is_active
                          ? 'bg-slate-100 text-slate-500'
                          : key.monthly_count === 0
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          !key.is_active
                            ? 'bg-slate-400'
                            : key.monthly_count === 0
                              ? 'bg-slate-400'
                              : 'bg-emerald-500'
                        }`}
                      />
                      {statusLabel}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-700">
                      {key.public_key}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyKey(key)}
                      aria-label={`Copy ${key.label} access key`}
                      className="shrink-0 rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-800"
                    >
                      {copiedId === key.id ? (
                        <span
                          role="status"
                          aria-live="polite"
                          className="text-[11px] font-semibold text-emerald-700"
                        >
                          Copied
                        </span>
                      ) : (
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
                          <rect
                            width="14"
                            height="14"
                            x="8"
                            y="8"
                            rx="2"
                            ry="2"
                          />
                          <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                        </svg>
                      )}
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenSnippet(key)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                    >
                      Snippet
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteForm(key)}
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-2 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Desktop table */}
          <div
            role="region"
            aria-label="Forms list"
            tabIndex={0}
            className="hidden overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-2xs md:block"
          >
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className="visually-hidden">
              Forms with access keys, status, and actions
            </caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="py-3 pr-4 pl-5">Form</th>
                <th scope="col" className="px-4 py-3">Access Key</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="py-3 pr-5 pl-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((key) => {
                const isStarred = starredIds.includes(key.id)
                const statusLabel = !key.is_active
                  ? 'Paused'
                  : key.monthly_count === 0
                    ? 'No traffic'
                    : `${key.monthly_count} ${key.monthly_count === 1 ? 'submission' : 'submissions'} this period`

                return (
                  <tr
                    key={key.id}
                    className="transition hover:bg-slate-50/90"
                  >
                    <td className="py-3.5 pr-4 pl-4">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => toggleStar(key.id)}
                          aria-label={
                            isStarred ? `Unstar ${key.label}` : `Star ${key.label}`
                          }
                          aria-pressed={isStarred}
                          className={`rounded-md p-1 transition hover:bg-slate-200/60 ${
                            isStarred ? 'text-slate-900' : 'text-slate-300 hover:text-slate-500'
                          }`}
                        >
                          <svg
                            aria-hidden="true"
                            className="h-4 w-4"
                            viewBox="0 0 24 24"
                            fill={isStarred ? 'currentColor' : 'none'}
                            stroke="currentColor"
                            strokeWidth="1.75"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                          </svg>
                        </button>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <a
                              href={buildDashboardUrl('forms', key.id)}
                              onClick={(e) => handleFormLinkClick(e, key)}
                              className="truncate text-left font-semibold text-slate-900 underline-offset-4 hover:underline"
                            >
                              {key.label}
                            </a>
                            {key.ai_enabled && (
                              <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                                AI
                              </span>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500">
                            {key.recipient_email}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <code className="font-mono text-xs text-slate-700">
                          {key.public_key}
                        </code>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void copyKey(key)
                          }}
                          aria-label={`Copy ${key.label} access key`}
                          className="rounded-md p-1 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-800"
                        >
                          {copiedId === key.id ? (
                            <span
                              role="status"
                              aria-live="polite"
                              className="text-[11px] font-semibold text-emerald-700"
                            >
                              Copied
                            </span>
                          ) : (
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
                              <rect
                                width="14"
                                height="14"
                                x="8"
                                y="8"
                                rx="2"
                                ry="2"
                              />
                              <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                            </svg>
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                          !key.is_active
                            ? 'bg-slate-100 text-slate-500'
                            : key.monthly_count === 0
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            !key.is_active
                              ? 'bg-slate-400'
                              : key.monthly_count === 0
                                ? 'bg-slate-400'
                                : 'bg-emerald-500'
                          }`}
                        />
                        {statusLabel}
                      </span>
                    </td>

                    <td className="py-3.5 pr-5 pl-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenSnippet(key)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                          Snippet
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteForm(key)}
                          className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  )
}
