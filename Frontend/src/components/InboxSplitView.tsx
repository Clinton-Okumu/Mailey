import { useState } from 'react'
import { API_BASE_URL, type AccessKey } from '../lib/api'

interface InboxSplitViewProps {
  keys: AccessKey[]
  loading: boolean
  refreshing: boolean
  sendingTest: boolean
  onRefresh: () => void
  onSendTest: (key: AccessKey) => void
  onOpenSnippet: (key: AccessKey) => void
  onEditKey: (key: AccessKey) => void
  onToggleField: (key: AccessKey, field: 'is_active' | 'ai_enabled') => void
  onCreateKey: () => void
}

type InboxTab = 'active' | 'paused' | 'all'

export function InboxSplitView({
  keys,
  loading,
  refreshing,
  sendingTest,
  onRefresh,
  onSendTest,
  onOpenSnippet,
  onEditKey,
  onToggleField,
  onCreateKey,
}: InboxSplitViewProps) {
  const [tab, setTab] = useState<InboxTab>('all')
  const [filterFormId, setFilterFormId] = useState<string>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState(false)

  const activeKeys = keys.filter((k) => k.is_active)
  const pausedKeys = keys.filter((k) => !k.is_active)

  const visibleKeys = keys.filter((k) => {
    if (tab === 'active' && !k.is_active) return false
    if (tab === 'paused' && k.is_active) return false
    if (filterFormId !== 'all' && k.id !== filterFormId) return false
    return true
  })

  const selectedKey =
    visibleKeys.find((k) => k.id === selectedId) ?? null

  const totalDeliveries = visibleKeys.reduce(
    (sum, k) => sum + k.monthly_count,
    0,
  )

  const copyPublicKey = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedKey(true)
      setTimeout(() => setCopiedKey(false), 1600)
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <section
      aria-label="Stateless inbox view"
      className="flex min-h-[calc(100svh-4rem)] w-full flex-1 flex-col bg-white md:flex-row"
    >
      {/* Left master pane */}
      <div className="flex w-full shrink-0 flex-col border-b border-slate-200 bg-white md:w-80 md:border-r md:border-b-0 lg:w-96">
        {/* Tabs + Refresh bar */}
        <div className="flex items-center justify-between border-b border-slate-200 px-3">
          <div role="tablist" aria-label="Form status tabs" className="flex items-center gap-1">
            {(
              [
                { id: 'all', label: 'Inbox', count: keys.length },
                { id: 'active', label: 'Active', count: activeKeys.length },
                { id: 'paused', label: 'Paused', count: pausedKeys.length },
              ] as const
            ).map((item) => {
              const isCurrent = tab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isCurrent}
                  onClick={() => setTab(item.id)}
                  className={`relative flex items-center gap-1.5 px-2.5 py-3 text-xs font-semibold transition ${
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

          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            title="Refresh delivery counts"
            aria-label="Refresh delivery counts"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <svg
              aria-hidden="true"
              className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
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

        {/* Form selector pill */}
        <div className="border-b border-slate-100 px-3 py-2.5">
          <label htmlFor="inbox-form-filter" className="visually-hidden">
            Filter by form
          </label>
          <select
            id="inbox-form-filter"
            value={filterFormId}
            onChange={(e) => setFilterFormId(e.target.value)}
            className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white focus:outline-none"
          >
            <option value="all">All forms</option>
            {keys.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label}
              </option>
            ))}
          </select>
        </div>

        {/* Count bar */}
        <div className="border-b border-slate-100 px-3.5 py-2 text-[11px] font-medium text-slate-500">
          {totalDeliveries}{' '}
          {totalDeliveries === 1 ? 'submission' : 'submissions'} delivered this
          month
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Loading forms...
            </div>
          ) : visibleKeys.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs leading-relaxed text-slate-500">
                No forms in this view yet. Create a form or use the snippet
                above to send your first submission.
              </p>
              {keys.length === 0 && (
                <button
                  type="button"
                  onClick={onCreateKey}
                  className="mt-4 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                >
                  Create form
                </button>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {visibleKeys.map((key) => {
                const isSelected = selectedKey?.id === key.id
                return (
                  <li key={key.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(key.id)}
                      className={`flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition ${
                        isSelected
                          ? 'bg-slate-100/90'
                          : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              key.is_active ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          />
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {key.label}
                          </p>
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                          {key.public_key}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {key.monthly_count}/{key.monthly_limit}
                        </span>
                        {key.ai_enabled && (
                          <p className="mt-1 text-[10px] font-medium text-slate-500">
                            AI on
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Right detail pane */}
      <div className="flex min-w-0 flex-1 flex-col bg-slate-50/50">
        {!selectedKey ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <p className="text-sm font-medium text-slate-500">
              Pick a form to inspect delivery &amp; test.
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              Mailey is stateless — visitor messages go straight to your email
              inbox and are never stored in a database.
            </p>
          </div>
        ) : (
          <div className="flex flex-1 flex-col p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900">
                    {selectedKey.label}
                  </h3>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      selectedKey.is_active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {selectedKey.is_active ? 'Active' : 'Paused'}
                  </span>
                  {selectedKey.ai_enabled && (
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                      AI Triage
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Delivering directly to{' '}
                  <strong className="font-semibold text-slate-800">
                    {selectedKey.recipient_email}
                  </strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sendingTest}
                  onClick={() => onSendTest(selectedKey)}
                  className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                >
                  {sendingTest ? 'Sending...' : 'Send test'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSnippet(selectedKey)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Snippet
                </button>
                <button
                  type="button"
                  onClick={() => onEditKey(selectedKey)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Settings
                </button>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Endpoint URL
                </p>
                <code className="mt-1.5 block truncate font-mono text-xs text-slate-900">
                  POST {API_BASE_URL}/submit
                </code>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Public Access Key
                  </p>
                  <code className="mt-1.5 block truncate font-mono text-xs text-slate-900">
                    {selectedKey.public_key}
                  </code>
                </div>
                <button
                  type="button"
                  onClick={() => copyPublicKey(selectedKey.public_key)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {copiedKey ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  30-Day Delivery Quota
                </span>
                <span className="font-mono text-slate-700">
                  {selectedKey.monthly_count} / {selectedKey.monthly_limit}
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-900 transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (selectedKey.monthly_count /
                          Math.max(1, selectedKey.monthly_limit)) *
                          100,
                      ),
                    )}%`,
                  }}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-slate-500">Allowed domains:</span>
                  {selectedKey.allowed_domains.length === 0 ? (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-slate-600">
                      Any domain
                    </span>
                  ) : (
                    selectedKey.allowed_domains.map((d) => (
                      <span
                        key={d}
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono text-slate-700"
                      >
                        {d}
                      </span>
                    ))
                  )}
                </div>

                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleField(selectedKey, 'is_active')}
                    className="font-semibold text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                  >
                    {selectedKey.is_active ? 'Pause form' : 'Resume form'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleField(selectedKey, 'ai_enabled')}
                    className="font-semibold text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline"
                  >
                    {selectedKey.ai_enabled ? 'Disable AI' : 'Enable AI'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
