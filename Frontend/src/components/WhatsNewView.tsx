import { useState } from 'react'

type EntryStatus = 'shipped' | 'upcoming'
type FilterType = 'all' | EntryStatus

interface ChangelogEntry {
  id: string
  date: string
  version: string
  status: EntryStatus
  title: string
  summary: string
  highlights: string[]
}

const ENTRIES: ChangelogEntry[] = [
  {
    id: 'account-and-agent-access',
    date: 'Dec 2026',
    version: 'v0.6',
    status: 'shipped',
    title: 'Personal account settings, GDPR export & Agent access',
    summary:
      'Manage your profile, timezone, email preferences, password, and coding-agent onboarding from dedicated workspace views.',
    highlights: [
      'Editable full name with auto-generated initials, timezone selector, and granular email notification switches.',
      'One-click JSON data export (account, forms, submissions, and leads) and permanent account deletion.',
      'Ready-to-copy coding agent prompt for Cursor, Claude Code, Windsurf, and Gemini CLI.',
    ],
  },
  {
    id: 'leads-pipeline',
    date: 'Dec 2026',
    version: 'v0.5',
    status: 'shipped',
    title: 'Leads pipeline & automatic enquiry tracking',
    summary:
      'Turn incoming website enquiries into tracked leads with stages, notes, follow-up dates, and CSV export.',
    highlights: [
      'Five pipeline stages (New, Contacted, Qualified, Won, Lost) in both List and 5-column Pipeline views.',
      'Per-form "Track new enquiries automatically" toggle plus one-click promotion from untracked submissions.',
      'Filter by Needs attention (new leads or due follow-ups), stage, or email/name search.',
    ],
  },
  {
    id: 'inbox-and-form-editor',
    date: 'Dec 2026',
    version: 'v0.4',
    status: 'shipped',
    title: 'Two-pane Inbox reader & Form editor with key rotation',
    summary:
      'Read received submissions directly in Mailey alongside your email inbox, and manage each form endpoint from a dedicated editor.',
    highlights: [
      'Full-bleed Inbox / Spam / All mail reader with unread badges, CSV export, Reply mailto links, and spam toggles.',
      'Authenticated live test endpoint (POST /api/v1/keys/{id}/test) that works even when Origin domain locks are enabled.',
      'Instant ml_live_ public key rotation and HTML / fetch() / cURL snippets inside the Form editor.',
    ],
  },
  {
    id: 'core-submit-pipeline',
    date: 'Dec 2026',
    version: 'v0.3',
    status: 'shipped',
    title: 'Core Go API, 10-step /submit pipeline & AI triage',
    summary:
      'Lightweight single-binary Go backend engineered for $0/month free-tier hosting with PostgreSQL and Resend.',
    highlights: [
      '128 KB body size cap, form/multipart/JSON parsing, honeypot silent pass, and strict open-redirect validation.',
      'Opt-in fail-open Gemini Flash triage (1.5s timeout) for spam filtering, intent tags, and mailto: reply drafts.',
      'Atomic 30-day quota commits with automatic rollback on transient mail provider errors.',
    ],
  },
  {
    id: 'custom-domains-and-oauth',
    date: 'Upcoming',
    version: 'Roadmap',
    status: 'upcoming',
    title: 'Custom sending domains, OAuth agents & webhooks',
    summary:
      'Planned Pro & Agency features while keeping the core personal tier permanently free.',
    highlights: [
      'Custom verified sending domains (forms@yourdomain.com) with SPF/DKIM/DMARC setup.',
      'One-click OAuth & MCP workspace connections for ChatGPT and Claude.',
      'Outbound webhooks for Zapier, Make, and Slack notifications.',
    ],
  },
]

export function WhatsNewView() {
  const [filter, setFilter] = useState<FilterType>('all')

  const visible = ENTRIES.filter(
    (entry) => filter === 'all' || entry.status === filter,
  )

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            What&apos;s new
          </h2>
          <p className="mt-1 max-w-xl text-sm text-slate-500">
            Product updates, shipped improvements, and upcoming milestones for
            Mailey.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter updates"
          className="inline-flex shrink-0 rounded-xl border border-slate-200 bg-white p-1"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'shipped', label: 'Shipped' },
              { id: 'upcoming', label: 'Roadmap' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                filter === item.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Changelog timeline */}
      <div className="space-y-5">
        {visible.map((entry) => (
          <article
            key={entry.id}
            className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs lg:grid-cols-12"
          >
            <div className="flex flex-row items-center gap-2.5 lg:col-span-3 lg:flex-col lg:items-start lg:gap-1.5">
              <span className="font-mono text-xs font-semibold text-slate-900">
                {entry.date}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                  {entry.version}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                    entry.status === 'shipped'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {entry.status === 'shipped' ? 'Shipped' : 'Planned'}
                </span>
              </div>
            </div>

            <div className="lg:col-span-9">
              <h3 className="text-base font-bold text-slate-900">
                {entry.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {entry.summary}
              </p>
              <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-600">
                {entry.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-900" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
