import { useState } from 'react'
import type { AccessKey } from '../lib/api'

interface LeadsViewProps {
  keys: AccessKey[]
  onToggleAI: (key: AccessKey) => void
  onOpenInbox: () => void
  onCreateKey: () => void
}

type LeadsTab = 'all' | 'ai' | 'standard'
type ViewMode = 'list' | 'pipeline'

export function LeadsView({
  keys,
  onToggleAI,
  onOpenInbox,
  onCreateKey,
}: LeadsViewProps) {
  const [showConfigCard, setShowConfigCard] = useState(true)
  const [selectedFormId, setSelectedFormId] = useState<string>('')
  const [tab, setTab] = useState<LeadsTab>('all')
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [search, setSearch] = useState('')

  const selectedForm =
    keys.find((k) => k.id === selectedFormId) ?? keys[0] ?? null

  const aiEnabledKeys = keys.filter((k) => k.ai_enabled)
  const standardKeys = keys.filter((k) => !k.ai_enabled)

  const filtered = keys.filter((k) => {
    if (tab === 'ai' && !k.ai_enabled) return false
    if (tab === 'standard' && k.ai_enabled) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      k.label.toLowerCase().includes(q) ||
      k.public_key.toLowerCase().includes(q) ||
      k.allowed_domains.some((d) => d.toLowerCase().includes(q))
    )
  })

  const enableAllDisabled = async () => {
    for (const k of standardKeys) {
      onToggleAI(k)
    }
  }

  return (
    <div className="flex min-h-[calc(100svh-8rem)] w-full flex-col space-y-5">
      {/* Top feature banner card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        <h2 className="text-base font-bold tracking-tight text-slate-900">
          AI Lead Triage is included free.
        </h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600">
          Automatically tag high-intent enquiries (
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 align-middle font-mono text-xs font-medium text-slate-800">
            <svg
              aria-hidden="true"
              className="h-3 w-3 text-slate-800"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
            </svg>
            Lead
          </span>
          ,{' '}
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 align-middle font-mono text-xs font-medium text-slate-800">
            <svg
              aria-hidden="true"
              className="h-3 w-3 text-slate-800"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            Support
          </span>
          ), silently drop spam without burning quota, and attach a one-click{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-800">
            mailto:
          </code>{' '}
          reply draft inside every email.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          {keys.length === 0 ? (
            <button
              type="button"
              onClick={onCreateKey}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 sm:text-sm"
            >
              Create a form first
            </button>
          ) : standardKeys.length > 0 ? (
            <button
              type="button"
              onClick={() => void enableAllDisabled()}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 sm:text-sm"
            >
              Enable AI on all forms ({standardKeys.length})
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowConfigCard(true)}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-slate-800 sm:text-sm"
            >
              All forms AI-enabled
            </button>
          )}
          <p className="text-xs text-slate-500">
            Strict 1.5s fail-open timeout · Stateless delivery · Never stores
            visitor payloads.
          </p>
        </div>
      </section>

      {/* Per-form configuration card */}
      {showConfigCard && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Configure lead triage by form
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Choose which forms run AI spam &amp; intent classification
                before emailing your inbox.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowConfigCard(false)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              Close
            </button>
          </div>

          {selectedForm ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="leads-form-select"
                    className="text-xs font-medium text-slate-600"
                  >
                    Form
                  </label>
                  <select
                    id="leads-form-select"
                    value={selectedForm.id}
                    onChange={(e) => setSelectedFormId(e.target.value)}
                    className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    {keys.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectedForm.ai_enabled}
                    onChange={() => onToggleAI(selectedForm)}
                    className="h-4 w-4 rounded border-slate-300 accent-slate-900"
                  />
                  Triage new enquiries automatically with AI
                </label>
              </div>

              <p className="text-xs text-slate-500">
                {selectedForm.ai_enabled ? (
                  <>
                    Active for <strong>{selectedForm.label}</strong> — incoming
                    leads will arrive in{' '}
                    <strong>{selectedForm.recipient_email}</strong> with intent
                    tags and draft replies.{' '}
                  </>
                ) : (
                  <>
                    Standard delivery for <strong>{selectedForm.label}</strong>{' '}
                    — check the box above to enable AI lead triage.{' '}
                  </>
                )}
                <button
                  type="button"
                  onClick={onOpenInbox}
                  className="font-semibold text-slate-800 underline decoration-slate-300 underline-offset-2 hover:text-slate-950"
                >
                  Browse Inbox
                </button>
              </p>
            </div>
          ) : (
            <div className="mt-4 flex items-center gap-3 text-xs text-slate-500">
              <span>No forms created yet.</span>
              <button
                type="button"
                onClick={onCreateKey}
                className="font-semibold text-slate-900 underline underline-offset-2"
              >
                Create your first form
              </button>
            </div>
          )}
        </section>
      )}

      {/* Filter tabs + List/Pipeline switcher + search */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Lead triage filter"
            className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1"
          >
            {(
              [
                { id: 'all', label: `All forms (${keys.length})` },
                { id: 'ai', label: `AI enabled (${aiEnabledKeys.length})` },
                {
                  id: 'standard',
                  label: `Standard (${standardKeys.length})`,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => setTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  tab === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'list'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => setViewMode('pipeline')}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'pipeline'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Pipeline
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Showing {filtered.length}{' '}
            {filtered.length === 1 ? 'form' : 'forms'}
          </p>
          <div className="flex items-center gap-2">
            <label htmlFor="leads-search" className="visually-hidden">
              Find by form or domain
            </label>
            <input
              id="leads-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find by form or domain"
              className="w-56 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none sm:w-64"
            />
          </div>
        </div>
      </div>

      {/* Main list / pipeline area */}
      {filtered.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <h3 className="text-sm font-bold text-slate-900">
            No matching forms yet
          </h3>
          <p className="mt-1 max-w-sm text-xs text-slate-500">
            {tab === 'ai'
              ? 'Enable AI triage on any form above to automatically tag leads and generate mailto: reply drafts.'
              : 'Create a form or clear your search filter to see your endpoints here.'}
          </p>
        </div>
      ) : viewMode === 'list' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <ul className="divide-y divide-slate-100">
            {filtered.map((key) => (
              <li
                key={key.id}
                className="flex flex-col justify-between gap-3 px-5 py-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">{key.label}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        key.ai_enabled
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {key.ai_enabled ? 'AI Triage On' : 'Standard'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-xs text-slate-500">
                    {key.public_key} · {key.monthly_count}/{key.monthly_limit}{' '}
                    this month
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleAI(key)}
                  className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                    key.ai_enabled
                      ? 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {key.ai_enabled ? 'Disable AI' : 'Enable AI'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[
            {
              title: 'AI Lead Triage Enabled',
              subtitle: 'Spam filtered · Intent tagged · Reply draft attached',
              items: filtered.filter((k) => k.ai_enabled),
            },
            {
              title: 'Standard Delivery',
              subtitle: 'Direct HTML email delivery without AI classification',
              items: filtered.filter((k) => !k.ai_enabled),
            },
          ].map((col) => (
            <div
              key={col.title}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {col.title}
                  </h3>
                  <p className="text-[11px] text-slate-500">{col.subtitle}</p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {col.items.length}
                </span>
              </div>

              {col.items.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No forms in this stage.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {col.items.map((key) => (
                    <div
                      key={key.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {key.label}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {key.monthly_count}/{key.monthly_limit} deliveries
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleAI(key)}
                        className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        {key.ai_enabled ? 'Move to Standard' : 'Enable AI'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
