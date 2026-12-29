import { HealthCard, type HealthCardData } from '../components/HealthCard'
import { StatCard, type StatCardData } from '../components/StatCard'
import {
  formatPct,
  formatStorage,
  NEON_FREE_STORAGE_BYTES,
  pct,
} from '../lib/format'
import { useAdminOverview } from '../lib/useAdminOverview'

export function OverviewPage() {
  const { totals, loadError, backendState, dbState, latencyMs, online } =
    useAdminOverview()

  const healthCards: HealthCardData[] = [
    {
      key: 'admin',
      title: 'Admin',
      state: 'ok',
      okLabel: 'Operational',
      downLabel: 'Unavailable',
      detail: 'Session verified and the admin API accepted this account.',
    },
    {
      key: 'database',
      title: 'Database',
      state: dbState,
      okLabel: 'Operational',
      downLabel: 'Unavailable',
      detail:
        dbState === 'ok'
          ? 'Postgres is responding to health checks.'
          : dbState === 'checking'
            ? 'Checking Postgres connectivity…'
            : 'Could not reach Postgres.',
    },
    {
      key: 'frontend',
      title: 'Frontend',
      state: online ? 'ok' : 'down',
      okLabel: 'Operational',
      downLabel: 'Offline',
      detail: online
        ? 'Admin console is loaded and the device is online.'
        : 'This device reports no network connection.',
    },
    {
      key: 'backend',
      title: 'Backend',
      state: backendState,
      okLabel: 'Operational',
      downLabel: 'Unavailable',
      detail:
        backendState === 'ok'
          ? latencyMs !== null
            ? `Mailey API responding in ${latencyMs} ms.`
            : 'Mailey API is responding.'
          : backendState === 'checking'
            ? 'Checking the Mailey API…'
            : 'Could not reach the Mailey API.',
    },
  ]

  const inactiveForms = totals
    ? Math.max(0, totals.forms - totals.active_forms)
    : undefined
  const inboxCount = totals
    ? totals.submissions - totals.spam_submissions
    : undefined
  const spamRate =
    totals && totals.submissions > 0
      ? pct(totals.spam_submissions, totals.submissions)
      : 0
  const verifiedRate =
    totals && totals.users > 0 ? pct(totals.verified_users, totals.users) : 0

  const statCards: StatCardData[] = [
    {
      label: 'Total users',
      display: totals ? totals.users.toLocaleString() : '—',
      hint: 'Registered Mailey accounts',
    },
    {
      label: 'Total forms',
      display: totals ? totals.forms.toLocaleString() : '—',
      hint:
        totals && inactiveForms !== undefined
          ? `${totals.active_forms.toLocaleString()} active · ${inactiveForms.toLocaleString()} inactive`
          : 'Form access keys created',
    },
    {
      label: 'Total submissions',
      display: totals ? totals.submissions.toLocaleString() : '—',
      hint: 'Stored across every form',
    },
    {
      label: 'Submissions this month',
      display: totals ? totals.submissions_this_month.toLocaleString() : '—',
      hint: 'Received since the 1st of the month',
    },
    {
      label: 'Total leads',
      display: totals ? totals.leads.toLocaleString() : '—',
      hint: 'Tracked in the leads pipeline',
    },
    {
      label: 'Application data',
      display: formatStorage(totals?.app_storage_bytes),
      hint: totals
        ? `App tables · ${formatStorage(totals.storage_bytes)} total database (${formatPct(pct(totals.storage_bytes, NEON_FREE_STORAGE_BYTES))} of 1 GB free tier)`
        : 'Stored in your application tables',
      progress:
        totals === null
          ? undefined
          : Math.min(
              100,
              (totals.app_storage_bytes / NEON_FREE_STORAGE_BYTES) * 100,
            ),
    },
    {
      label: 'Spam filtered',
      display: totals ? totals.spam_submissions.toLocaleString() : '—',
      hint: totals
        ? `${formatPct(spamRate)}% of all submissions flagged spam`
        : 'Submissions flagged by spam filtering',
    },
    {
      label: 'Inbox vs spam',
      display:
        totals && inboxCount !== undefined
          ? `${inboxCount.toLocaleString()} / ${totals.spam_submissions.toLocaleString()}`
          : '—',
      hint: 'Inbox / spam split',
      split: totals
        ? [
            {
              label: 'Inbox',
              value: inboxCount ?? 0,
              barClass: 'bg-slate-900',
            },
            {
              label: 'Spam',
              value: totals.spam_submissions,
              barClass: 'bg-red-700',
            },
          ]
        : undefined,
    },
    {
      label: 'Verified vs unverified users',
      display: totals
        ? `${totals.verified_users.toLocaleString()} / ${totals.unverified_users.toLocaleString()}`
        : '—',
      hint: totals
        ? `${formatPct(verifiedRate)}% verified · verified / unverified`
        : 'Verified / unverified accounts',
      split: totals
        ? [
            {
              label: 'Verified',
              value: totals.verified_users,
              barClass: 'bg-emerald-700',
            },
            {
              label: 'Unverified',
              value: totals.unverified_users,
              barClass: 'bg-amber-500',
            },
          ]
        : undefined,
    },
    {
      label: 'New signups',
      display: totals
        ? `${totals.new_users_7d.toLocaleString()} / ${totals.new_users_30d.toLocaleString()}`
        : '—',
      hint: 'Last 7 days / last 30 days',
    },
    {
      label: 'Plans (free vs paid)',
      display: totals
        ? `${totals.free_users.toLocaleString()} / ${totals.paid_users.toLocaleString()}`
        : '—',
      hint: totals
        ? `free / paid · ${formatPct(pct(totals.free_users, totals.users))} free`
        : 'Free / paid accounts',
      split: totals
        ? [
            {
              label: 'Free',
              value: totals.free_users,
              barClass: 'bg-slate-900',
            },
            {
              label: 'Paid',
              value: totals.paid_users,
              barClass: 'bg-emerald-700',
            },
          ]
        : undefined,
    },
    {
      label: 'Account types',
      display: totals
        ? `${totals.personal_accounts.toLocaleString()} / ${totals.organization_accounts.toLocaleString()}`
        : '—',
      hint: 'personal / organization',
      split: totals
        ? [
            {
              label: 'Personal',
              value: totals.personal_accounts,
              barClass: 'bg-slate-900',
            },
            {
              label: 'Organization',
              value: totals.organization_accounts,
              barClass: 'bg-amber-500',
            },
          ]
        : undefined,
    },
  ]

  return (
    <>
      <section aria-labelledby="health-heading">
        <h2
          id="health-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          Health status
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Live status of the admin console and the services behind it.
        </p>
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {healthCards.map((card) => (
            <HealthCard key={card.key} card={card} />
          ))}
        </div>
      </section>

      <section aria-labelledby="general-heading" className="mt-10">
        <h2
          id="general-heading"
          className="text-lg font-bold tracking-tight text-slate-900"
        >
          General overview
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Workspace-wide counts across every Mailey account.
        </p>
        {loadError && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            Could not load overview totals: {loadError}
          </p>
        )}
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {statCards.map((stat) => (
            <StatCard key={stat.label} stat={stat} />
          ))}
        </div>
      </section>
    </>
  )
}
